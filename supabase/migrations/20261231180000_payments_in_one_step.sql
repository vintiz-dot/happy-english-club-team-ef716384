-- Three places where money figures were changed in two steps (the bug audit of 12 Dec 2026, build B of the master
-- prompt). None has done harm yet: on 1 Jan 2027 there were 0 bank transfers and 0 month-close snapshots on record.
--
--   1. record_family_payment: exactly 20261121130000's, plus one check. The split between the children is worked out by
--      the edge function from what the bills held a moment before. Two payments for one family at the same moment were
--      both split from the same figures: the totals were right, but one child could be paid twice over while the other
--      still owed. Each share may now say recorded_before (what the bill held when it was read); if the locked bill
--      holds anything else, FP412 and nothing is recorded. A caller that does not say it is served as before.
--      Two payments that both make a missing bill now share it (and the second is then refused by the same check).
--   2. bank_transfer__paid: a payment recorded under a bank transfer's id marks the transfer recorded in the same
--      transaction. It used to be a second call from the screen, so a closed tab left a paid transfer in the list.
--      bank_transfer_recorded still answers as before, and fills in the month.
--   3. replace_finance_snapshots: closing a month again replaces a child's saved figures in one transaction. It was two
--      separate writes, so a failure between them left the child with no active figures.
--
-- Changes no rows. Safe to run twice. Tests: scripts/pgtest/family-payment-tx.test.mjs, bank-inflow.test.mjs,
-- finance-snapshots-one-step.test.mjs.

BEGIN;

-- ================================================================ 1. the family split
CREATE OR REPLACE FUNCTION public.record_family_payment(
  p_payment_id uuid,
  p_actor uuid,
  p_family_id uuid,
  p_primary_student_id uuid,
  p_amount integer,
  p_method text,
  p_occurred_at timestamptz,
  p_memo text,
  p_month text,
  p_key_prefix text,
  p_allocations jsonb,
  p_audit jsonb DEFAULT '[]'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_method text := btrim(coalesce(p_method, ''));
  v_code   text;
  v_sum    bigint;
  v_n      integer;
  a        record;
  v_bill   record;
  v_cash   uuid;
  v_ar     uuid;
  v_tx     uuid;
  v_after  bigint;
  v_label  public.invoice_status;
  v_bills  jsonb := '[]'::jsonb;
  au       jsonb;
BEGIN
  -- Who.
  IF p_actor IS NULL OR NOT public.has_role(p_actor, 'admin') THEN
    RAISE EXCEPTION 'Only an admin can record a family payment. Nothing was recorded.' USING ERRCODE = 'FP403';
  END IF;

  -- What.
  IF p_payment_id IS NULL OR p_primary_student_id IS NULL OR p_occurred_at IS NULL THEN
    RAISE EXCEPTION 'The payment key, the first student and the receipt date are required. Nothing was recorded.' USING ERRCODE = '22023';
  END IF;
  IF p_month IS NULL OR p_month !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' THEN
    RAISE EXCEPTION 'The month must be YYYY-MM. Nothing was recorded.' USING ERRCODE = '22023';
  END IF;
  IF p_amount IS NULL OR p_amount < 1 OR p_amount > 500000000 THEN
    RAISE EXCEPTION 'The amount must be a whole number of dong from 1 to 500,000,000. Nothing was recorded.' USING ERRCODE = '22023';
  END IF;
  IF v_method = '' OR length(v_method) > 50 THEN
    RAISE EXCEPTION 'The method is required (at most 50 characters). Nothing was recorded.' USING ERRCODE = '22023';
  END IF;
  IF p_key_prefix IS NULL OR p_key_prefix NOT IN ('family-payment', 'smart-family') THEN
    RAISE EXCEPTION 'Unknown family payment kind %. Nothing was recorded.', p_key_prefix USING ERRCODE = '22023';
  END IF;
  IF jsonb_typeof(p_allocations) IS DISTINCT FROM 'array' OR jsonb_array_length(p_allocations) = 0 THEN
    RAISE EXCEPTION 'A family payment needs at least one child to put it on. Nothing was recorded.' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(p_allocations) e
              WHERE (e ->> 'student_id') IS NULL OR (e ->> 'amount') IS NULL
                 OR (e ->> 'amount') !~ '^[0-9]+$' OR (e ->> 'amount')::bigint < 1) THEN
    RAISE EXCEPTION 'Every child''s share must be a whole number of dong above 0. Nothing was recorded.' USING ERRCODE = '22023';
  END IF;
  SELECT sum((e ->> 'amount')::bigint) INTO v_sum FROM jsonb_array_elements(p_allocations) e;
  IF (SELECT count(DISTINCT e ->> 'student_id') FROM jsonb_array_elements(p_allocations) e) <> jsonb_array_length(p_allocations) THEN
    RAISE EXCEPTION 'A child appears twice in the split. Nothing was recorded.' USING ERRCODE = '22023';
  END IF;
  IF v_sum <> p_amount THEN
    RAISE EXCEPTION 'The children''s shares add up to %, not the payment of %. Nothing was recorded.', v_sum, p_amount USING ERRCODE = 'FP422';
  END IF;
  v_code := CASE WHEN lower(v_method) = 'cash' THEN 'CASH' ELSE 'BANK' END;

  -- Not twice.
  IF EXISTS (SELECT 1 FROM public.payments p WHERE p.id = p_payment_id) THEN
    RAISE EXCEPTION 'This payment was already recorded. Nothing more was recorded: reload to see it.' USING ERRCODE = 'FP409';
  END IF;

  -- The bills, locked, children in id order: one writer of a bill at a time,
  -- and two family payments lock in the same order. A missing bill is made
  -- only from figures the caller sends.
  FOR a IN SELECT (e ->> 'student_id')::uuid AS student_id, e -> 'new_bill' AS new_bill,
                  (e ->> 'recorded_before')::bigint AS recorded_before
             FROM jsonb_array_elements(p_allocations) e ORDER BY (e ->> 'student_id')
  LOOP
    PERFORM 1 FROM public.invoices i WHERE i.student_id = a.student_id AND i.month = p_month FOR UPDATE;
    IF NOT FOUND THEN
      IF a.new_bill IS NULL OR jsonb_typeof(a.new_bill) <> 'object' THEN
        RAISE EXCEPTION 'A child in this payment has no % bill to put it on. Nothing was recorded: open their tuition for that month first.', p_month
          USING ERRCODE = 'FP424';
      END IF;
      INSERT INTO public.invoices (student_id, month, base_amount, discount_amount, total_amount)
      VALUES (a.student_id, p_month,
              coalesce((a.new_bill ->> 'base_amount')::numeric, 0)::integer,
              coalesce((a.new_bill ->> 'discount_amount')::numeric, 0)::integer,
              coalesce((a.new_bill ->> 'total_amount')::numeric, 0)::integer)
      ON CONFLICT (student_id, month) DO NOTHING;   -- another payment made it a moment ago: its bill is used, and checked below
      PERFORM 1 FROM public.invoices i WHERE i.student_id = a.student_id AND i.month = p_month FOR UPDATE;
    END IF;
    -- The split was worked out from what the bills held when the caller read them. If a payment has gone on one of
    -- them since, the split is out of date: it would put too much on this child and too little on another.
    IF a.recorded_before IS NOT NULL AND a.recorded_before IS DISTINCT FROM (
         SELECT coalesce(i.recorded_payment, 0)::bigint FROM public.invoices i WHERE i.student_id = a.student_id AND i.month = p_month) THEN
      RAISE EXCEPTION 'Another payment for this family went in at the same moment, so what each child owes has changed. Nothing was recorded: reload, check it is not the same payment, and post it again if it is not.'
        USING ERRCODE = 'FP412';
    END IF;
  END LOOP;

  -- 1. The payments row: a receipt, the whole amount, on the first child.
  BEGIN
    INSERT INTO public.payments (id, student_id, amount, method, occurred_at, memo, created_by, family_id)
    VALUES (p_payment_id, p_primary_student_id, p_amount, v_method, p_occurred_at,
            nullif(btrim(coalesce(p_memo, '')), ''), p_actor, p_family_id);
  EXCEPTION WHEN unique_violation THEN
    RAISE EXCEPTION 'This payment was already recorded. Nothing more was recorded: reload to see it.' USING ERRCODE = 'FP409';
  END;

  PERFORM set_config('hec.payment_writer', 'record_family_payment', true);

  FOR a IN SELECT (e ->> 'student_id')::uuid AS student_id, (e ->> 'amount')::bigint AS amount,
                  coalesce((e ->> 'order')::integer, ord::integer) AS alloc_order,
                  nullif(e ->> 'leg_memo', '') AS leg_memo, nullif(e ->> 'ar_memo', '') AS ar_memo
             FROM jsonb_array_elements(p_allocations) WITH ORDINALITY AS x(e, ord) ORDER BY ord
  LOOP
    -- 2. The allocation, the accounts, the ledger pair.
    INSERT INTO public.payment_allocations (parent_payment_id, student_id, allocated_amount, allocation_order, created_by)
    VALUES (p_payment_id, a.student_id, a.amount::integer, a.alloc_order, p_actor);

    INSERT INTO public.ledger_accounts (student_id, code)
    SELECT a.student_id, c::public.account_code FROM unnest(ARRAY['AR', 'CASH', 'BANK', 'REVENUE', 'CREDIT']) AS c
    ON CONFLICT (student_id, code) DO NOTHING;
    SELECT la.id INTO v_cash FROM public.ledger_accounts la WHERE la.student_id = a.student_id AND la.code::text = v_code;
    SELECT la.id INTO v_ar   FROM public.ledger_accounts la WHERE la.student_id = a.student_id AND la.code::text = 'AR';
    IF v_cash IS NULL OR v_ar IS NULL THEN
      RAISE EXCEPTION 'A child''s ledger accounts could not be read. Nothing was recorded.';
    END IF;
    v_tx := gen_random_uuid();
    INSERT INTO public.ledger_entries (tx_id, tx_key, account_id, debit, credit, occurred_at, memo, month, created_by)
    VALUES
      (v_tx, p_key_prefix || '-' || p_payment_id::text || '-' || a.student_id::text, v_cash, a.amount::integer, 0,
       p_occurred_at, coalesce(a.leg_memo, 'Family payment allocation'), p_month, p_actor),
      (v_tx, NULL, v_ar, 0, a.amount::integer,
       p_occurred_at, coalesce(a.ar_memo, 'Family payment allocation'), p_month, p_actor);

    -- 3. The bill (locked above).
    SELECT i.* INTO v_bill FROM public.invoices i WHERE i.student_id = a.student_id AND i.month = p_month;
    v_after := coalesce(v_bill.recorded_payment, 0)::bigint + a.amount;
    v_label := CASE WHEN v_bill.status::text = 'credit' THEN NULL
                    ELSE public.invoice_paid_label(
                           v_after,
                           coalesce(v_bill.total_amount, 0)::bigint + coalesce(v_bill.carry_in_debt, 0) - coalesce(v_bill.carry_in_credit, 0),
                           coalesce(v_bill.base_amount, 0)::bigint,
                           coalesce(v_bill.total_amount, 0)::bigint) END;
    UPDATE public.invoices i
       SET recorded_payment = v_after,
           paid_amount = coalesce(i.paid_amount, 0) + a.amount,
           status = coalesce(v_label, i.status),
           updated_at = now(),
           updated_by = p_actor
     WHERE i.id = v_bill.id;
    v_bills := v_bills || jsonb_build_object('studentId', a.student_id, 'invoiceId', v_bill.id, 'amount', a.amount,
                                             'recordedBefore', coalesce(v_bill.recorded_payment, 0), 'recordedAfter', v_after,
                                             'status', coalesce(v_label::text, v_bill.status::text));
  END LOOP;

  PERFORM set_config('hec.payment_writer', '', true);

  -- 4. The caller's audit rows.
  IF jsonb_typeof(p_audit) = 'array' THEN
    FOR au IN SELECT * FROM jsonb_array_elements(p_audit) LOOP
      INSERT INTO public.audit_log (entity, entity_id, action, actor_user_id, diff)
      VALUES (coalesce(au ->> 'entity', 'family_payment'), coalesce(au ->> 'entity_id', p_payment_id::text),
              coalesce(au ->> 'action', 'family_payment'), p_actor, coalesce(au -> 'diff', '{}'::jsonb));
    END LOOP;
  END IF;

  RETURN jsonb_build_object('success', true, 'paymentId', p_payment_id, 'month', p_month, 'amount', p_amount, 'bills', v_bills);
END
$function$;

REVOKE ALL ON FUNCTION public.record_family_payment(uuid, uuid, uuid, uuid, integer, text, timestamptz, text, text, text, jsonb, jsonb)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_family_payment(uuid, uuid, uuid, uuid, integer, text, timestamptz, text, text, text, jsonb, jsonb)
  TO service_role;

-- ================================================================ 2. a transfer and its payment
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
  IF t.state = 'recorded' THEN
    -- marked by the payment itself (bank_transfer__paid), which does not know the month
    UPDATE public.bank_transfers SET paid_month = p_month WHERE id = p_id AND paid_month IS NULL;
    RETURN jsonb_build_object('ok', true, 'already', true);
  END IF;
  UPDATE public.bank_transfers
     SET state = 'recorded', paid_family_id = p_family, paid_student_id = p_student, paid_month = p_month,
         decided_by = auth.uid(), decided_at = now()
   WHERE id = p_id;
  RETURN jsonb_build_object('ok', true);
END
$f$;
REVOKE ALL ON FUNCTION public.bank_transfer_recorded(uuid, uuid, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.bank_transfer_recorded(uuid, uuid, uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.bank_transfer__paid()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
BEGIN
  IF COALESCE(NEW.source, 'receipt') = 'historical' THEN RETURN NULL; END IF;
  UPDATE public.bank_transfers
     SET state = 'recorded', paid_family_id = NEW.family_id,
         paid_student_id = CASE WHEN NEW.family_id IS NULL THEN NEW.student_id END,
         decided_by = NEW.created_by, decided_at = now()
   WHERE id = NEW.id AND state <> 'recorded';
  RETURN NULL;
END
$f$;
REVOKE ALL ON FUNCTION public.bank_transfer__paid() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS bank_transfer__paid ON public.payments;
CREATE TRIGGER bank_transfer__paid AFTER INSERT ON public.payments
  FOR EACH ROW EXECUTE FUNCTION public.bank_transfer__paid();

-- ================================================================ 3. a month closed again
-- p_rows: the snapshot rows without a version. Without a reason a child who already has active figures is skipped.
CREATE OR REPLACE FUNCTION public.replace_finance_snapshots(p_month text, p_rows jsonb, p_actor uuid, p_reason text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $f$
DECLARE
  r record;
  v_active uuid;
  v_version integer;
  v_inserted integer := 0; v_superseded integer := 0; v_skipped jsonb := '[]'::jsonb;
BEGIN
  IF p_actor IS NULL OR NOT public.has_role(p_actor, 'admin') THEN
    RAISE EXCEPTION 'Only an admin can close a month' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_month IS NULL OR p_month !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' THEN RAISE EXCEPTION 'The month must be YYYY-MM' USING ERRCODE = '22023'; END IF;
  IF jsonb_typeof(p_rows) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'The rows are a list' USING ERRCODE = '22023'; END IF;
  -- one close of a month at a time
  PERFORM pg_advisory_xact_lock(hashtextextended('monthly_finance_snapshots:' || p_month, 0));
  FOR r IN SELECT * FROM jsonb_to_recordset(p_rows) AS x(student_id uuid, final_payable bigint, base_amount bigint,
             total_discount bigint, total_amount bigint, recorded_payment bigint, carry_in_credit bigint, carry_in_debt bigint,
             carry_out_credit bigint, carry_out_debt bigint, session_count integer, source_payload jsonb, close_reason text)
  LOOP
    SELECT s.id INTO v_active FROM public.monthly_finance_snapshots s
     WHERE s.student_id = r.student_id AND s.month = p_month AND s.superseded_at IS NULL FOR UPDATE;
    IF v_active IS NOT NULL AND p_reason IS NULL THEN
      v_skipped := v_skipped || to_jsonb(r.student_id);
      CONTINUE;
    END IF;
    SELECT coalesce(max(s.version), 0) + 1 INTO v_version FROM public.monthly_finance_snapshots s
     WHERE s.student_id = r.student_id AND s.month = p_month;
    IF v_active IS NOT NULL THEN
      UPDATE public.monthly_finance_snapshots SET superseded_at = now(), superseded_by = p_actor, supersede_reason = p_reason WHERE id = v_active;
      v_superseded := v_superseded + 1;
    END IF;
    INSERT INTO public.monthly_finance_snapshots (student_id, month, version, final_payable, base_amount, total_discount, total_amount,
      recorded_payment, carry_in_credit, carry_in_debt, carry_out_credit, carry_out_debt, session_count, source_payload, closed_by, close_reason)
    VALUES (r.student_id, p_month, v_version, r.final_payable, coalesce(r.base_amount, 0), coalesce(r.total_discount, 0), coalesce(r.total_amount, 0),
      coalesce(r.recorded_payment, 0), coalesce(r.carry_in_credit, 0), coalesce(r.carry_in_debt, 0), coalesce(r.carry_out_credit, 0),
      coalesce(r.carry_out_debt, 0), coalesce(r.session_count, 0), r.source_payload, p_actor, r.close_reason);
    v_inserted := v_inserted + 1;
  END LOOP;
  RETURN jsonb_build_object('inserted', v_inserted, 'superseded', v_superseded, 'skipped', v_skipped);
END
$f$;
REVOKE ALL ON FUNCTION public.replace_finance_snapshots(text, jsonb, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.replace_finance_snapshots(text, jsonb, uuid, text) TO service_role;

COMMIT;
