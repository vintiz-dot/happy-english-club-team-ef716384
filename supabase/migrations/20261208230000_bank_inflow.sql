-- Money coming in by bank transfer, and bills paid short (owner, 8 Dec 2026: "I talk to the parents on Zalo and I
-- forget to set the right settings on the app ... if I give a student a discount I forget to set it", and "My bank
-- account is Techcombank. Can you automate inflow?").
--
-- SePay (sepay.vn) reads the owner's Techcombank balance messages and sends each incoming transfer to the edge
-- function bank-inflow. The function keeps it here, guesses who paid (_lib/bank-match.ts), and Admin > Fix it lists
-- it with one button that records it through the usual payment functions (record-payment for one child,
-- smart-family-payment for a family), using THIS ROW'S id as the payment's key: a transfer can never be recorded
-- twice, and the payment it became is the payments row with the same id.
--
--   bank_feed_key            One row: the hash of the code SePay sends (the code itself is shown once, when made).
--   bank_feed_make_key()     Admin: a new code (the old one stops working). Returns the code.
--   bank_feed_status()       Admin: whether a code exists, when it was made, when SePay last sent something, and how
--                            many transfers wait.
--   bank_transfers           One row per incoming transfer. Written by bank-inflow (service role) and the RPCs below.
--   bank_transfer_recorded(id, family, student, month)  Admin, after the payment function answered: the payments row
--                            with this id must exist; the transfer is marked recorded, with who paid (learned for
--                            the next guess).
--   bank_transfer_set_aside(id, not_tuition)  Admin: "Not school fees" (or back to waiting). A recorded one is refused.
--   bill_gap_answers         Admin's "They still owe it" on a bill paid short, for the gap it had then: Fix it stops
--                            asking until the gap changes.
--   bill_gap_answer(student, month, gap)  Admin: that answer.
--
-- Nothing here writes a payment, a bill or a discount: those go through their own checked paths.

BEGIN;

CREATE TABLE IF NOT EXISTS public.bank_feed_key (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  key_hash text NOT NULL CHECK (key_hash ~ '^[0-9a-f]{64}$'),
  made_by uuid,
  made_at timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz
);
ALTER TABLE public.bank_feed_key ENABLE ROW LEVEL SECURITY;
-- No policy: the hash is read only by the service role (bank-inflow) and bank_feed_status.
REVOKE ALL ON public.bank_feed_key FROM anon, authenticated;
GRANT ALL ON public.bank_feed_key TO service_role;

CREATE TABLE IF NOT EXISTS public.bank_transfers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text NOT NULL DEFAULT 'sepay' CHECK (provider ~ '^[a-z]{2,20}$'),
  provider_id text NOT NULL CHECK (length(provider_id) BETWEEN 1 AND 80),
  bank text CHECK (bank IS NULL OR length(bank) <= 60),
  account_tail text CHECK (account_tail IS NULL OR account_tail ~ '^[0-9]{1,4}$'),
  happened_at timestamptz NOT NULL,
  amount bigint NOT NULL CHECK (amount > 0),
  content text CHECK (content IS NULL OR length(content) <= 500),
  reference text CHECK (reference IS NULL OR length(reference) <= 80),
  received_at timestamptz NOT NULL DEFAULT now(),
  state text NOT NULL DEFAULT 'new' CHECK (state IN ('new', 'recorded', 'not_tuition')),
  suggest_family_id uuid,
  suggest_student_id uuid,
  suggest_month text CHECK (suggest_month IS NULL OR suggest_month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  suggest_why text CHECK (suggest_why IS NULL OR length(suggest_why) <= 300),
  paid_family_id uuid,
  paid_student_id uuid,
  paid_month text CHECK (paid_month IS NULL OR paid_month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  decided_by uuid,
  decided_at timestamptz,
  CONSTRAINT bank_transfers_provider_id_key UNIQUE (provider, provider_id)
);
CREATE INDEX IF NOT EXISTS bank_transfers_state_idx ON public.bank_transfers (state, happened_at DESC);
ALTER TABLE public.bank_transfers ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS bank_transfers_admin_read ON public.bank_transfers;
CREATE POLICY bank_transfers_admin_read ON public.bank_transfers FOR SELECT TO authenticated
  USING (COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false));
-- Written by bank-inflow (service role) and the admin functions below; no write policy.
GRANT SELECT ON public.bank_transfers TO authenticated;
GRANT ALL ON public.bank_transfers TO service_role;

CREATE TABLE IF NOT EXISTS public.bill_gap_answers (
  student_id uuid NOT NULL,
  month text NOT NULL CHECK (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  gap bigint NOT NULL CHECK (gap > 0),
  answer text NOT NULL DEFAULT 'still_owes' CHECK (answer IN ('still_owes')),
  answered_by uuid,
  answered_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (student_id, month)
);
ALTER TABLE public.bill_gap_answers ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS bill_gap_answers_admin_read ON public.bill_gap_answers;
CREATE POLICY bill_gap_answers_admin_read ON public.bill_gap_answers FOR SELECT TO authenticated
  USING (COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false));
GRANT SELECT ON public.bill_gap_answers TO authenticated;
GRANT ALL ON public.bill_gap_answers TO service_role;

CREATE OR REPLACE FUNCTION public.bank_feed__admin()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
$f$ SELECT COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false) $f$;
REVOKE ALL ON FUNCTION public.bank_feed__admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.bank_feed__admin() TO authenticated;

CREATE OR REPLACE FUNCTION public.bank_feed_make_key()
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE
  v_key text;
BEGIN
  IF NOT public.bank_feed__admin() THEN
    RAISE EXCEPTION 'Only an admin can make the bank code' USING ERRCODE = 'insufficient_privilege';
  END IF;
  -- 244 random bits, letters and digits only, so it pastes cleanly into SePay.
  v_key := 'hec' || replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  INSERT INTO public.bank_feed_key (id, key_hash, made_by, made_at, last_used_at)
  VALUES (1, encode(sha256(convert_to(v_key, 'UTF8')), 'hex'), auth.uid(), now(), NULL)
  ON CONFLICT (id) DO UPDATE SET key_hash = EXCLUDED.key_hash, made_by = EXCLUDED.made_by,
    made_at = EXCLUDED.made_at, last_used_at = NULL;
  RETURN v_key;
END
$f$;
REVOKE ALL ON FUNCTION public.bank_feed_make_key() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.bank_feed_make_key() TO authenticated;

CREATE OR REPLACE FUNCTION public.bank_feed_status()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $f$
DECLARE
  k public.bank_feed_key%ROWTYPE;
BEGIN
  IF NOT public.bank_feed__admin() THEN
    RAISE EXCEPTION 'Only an admin can see the bank connection' USING ERRCODE = 'insufficient_privilege';
  END IF;
  SELECT * INTO k FROM public.bank_feed_key WHERE id = 1;
  RETURN jsonb_build_object(
    'connected', FOUND,
    'made_at', k.made_at,
    'last_used_at', k.last_used_at,
    'last_transfer_at', (SELECT max(received_at) FROM public.bank_transfers),
    'waiting', (SELECT count(*) FROM public.bank_transfers WHERE state = 'new'));
END
$f$;
REVOKE ALL ON FUNCTION public.bank_feed_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.bank_feed_status() TO authenticated;

CREATE OR REPLACE FUNCTION public.bank_transfer_recorded(p_id uuid, p_family uuid, p_student uuid, p_month text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE
  t public.bank_transfers%ROWTYPE;
BEGIN
  IF NOT public.bank_feed__admin() THEN
    RAISE EXCEPTION 'Only an admin can record a bank transfer' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF (p_family IS NULL) = (p_student IS NULL) THEN RAISE EXCEPTION 'Name the family or the child, not both'; END IF;
  IF p_month IS NULL OR p_month !~ '^\d{4}-(0[1-9]|1[0-2])$' THEN RAISE EXCEPTION 'Name the month as YYYY-MM'; END IF;
  SELECT * INTO t FROM public.bank_transfers WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'reason', 'not_found'); END IF;
  -- The payment functions were sent this transfer's id as the payment's key: that payment must exist.
  -- (A historical opening balance never carries a transfer's id.)
  IF NOT EXISTS (SELECT 1 FROM public.payments p WHERE p.id = p_id AND COALESCE(p.source, 'receipt') <> 'historical') THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'no_payment');
  END IF;
  IF t.state = 'recorded' THEN RETURN jsonb_build_object('ok', true, 'already', true); END IF;
  UPDATE public.bank_transfers
     SET state = 'recorded', paid_family_id = p_family, paid_student_id = p_student, paid_month = p_month,
         decided_by = auth.uid(), decided_at = now()
   WHERE id = p_id;
  RETURN jsonb_build_object('ok', true);
END
$f$;
REVOKE ALL ON FUNCTION public.bank_transfer_recorded(uuid, uuid, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.bank_transfer_recorded(uuid, uuid, uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.bank_transfer_set_aside(p_id uuid, p_not_tuition boolean)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE
  t public.bank_transfers%ROWTYPE;
BEGIN
  IF NOT public.bank_feed__admin() THEN
    RAISE EXCEPTION 'Only an admin can sort bank transfers' USING ERRCODE = 'insufficient_privilege';
  END IF;
  SELECT * INTO t FROM public.bank_transfers WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'reason', 'not_found'); END IF;
  IF t.state = 'recorded' THEN RETURN jsonb_build_object('ok', false, 'reason', 'recorded'); END IF;
  UPDATE public.bank_transfers
     SET state = CASE WHEN p_not_tuition THEN 'not_tuition' ELSE 'new' END,
         decided_by = auth.uid(), decided_at = now()
   WHERE id = p_id;
  RETURN jsonb_build_object('ok', true);
END
$f$;
REVOKE ALL ON FUNCTION public.bank_transfer_set_aside(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.bank_transfer_set_aside(uuid, boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.bill_gap_answer(p_student uuid, p_month text, p_gap bigint)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
BEGIN
  IF NOT public.bank_feed__admin() THEN
    RAISE EXCEPTION 'Only an admin can answer for a bill' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_student IS NULL OR p_month IS NULL OR p_month !~ '^\d{4}-(0[1-9]|1[0-2])$' THEN
    RAISE EXCEPTION 'Name the child and the month as YYYY-MM';
  END IF;
  IF p_gap IS NULL OR p_gap <= 0 THEN RAISE EXCEPTION 'The amount still owed is above 0'; END IF;
  INSERT INTO public.bill_gap_answers (student_id, month, gap, answer, answered_by, answered_at)
  VALUES (p_student, p_month, p_gap, 'still_owes', auth.uid(), now())
  ON CONFLICT (student_id, month) DO UPDATE
    SET gap = EXCLUDED.gap, answer = EXCLUDED.answer, answered_by = EXCLUDED.answered_by, answered_at = EXCLUDED.answered_at;
  RETURN jsonb_build_object('ok', true);
END
$f$;
REVOKE ALL ON FUNCTION public.bill_gap_answer(uuid, text, bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.bill_gap_answer(uuid, text, bigint) TO authenticated;

COMMIT;
