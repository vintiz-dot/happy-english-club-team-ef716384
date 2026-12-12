-- A child's own reward rows pay only what was earned (security review, 12 Dec 2026).
--
-- THE HOLE. Three rows a child's (or a family's) login writes in the browser decide points by their own columns:
--   1. daily_login_rewards: the trigger from 20261130090000 pays COALESCE(xp_awarded, 1) on reward_date. The browser
--      sends 1 and today, but the row is the child's to write: xp_awarded 100000, or one row for every day of the year,
--      each paid into that day's month.
--   2. early_submission_rewards: the same migration's trigger pays points_awarded (the browser sends 5).
--   3. economy_transactions (class cash): the browser works out points_impact from the cash asked for. The teacher's
--      approval card shows only the cash ("asks to deposit 2 cash units"), and economy_process pays the row's own
--      points_impact: a request for 2 cash with points_impact 1000000 is approved as "2 cash units". A deposit also
--      paid points for cash the child did not have (cash_on_hand is floored at 0).
-- 20261116096000 left the first two open because they fed no point row then; 20261130090000 made them pay.
-- Live on 12 Dec 2026 nothing was abused: 550 check-ins all worth 1, none ahead of the day; 12 early rewards all 5;
-- no class-cash request yet.
--
-- WHAT THIS DOES. Before each insert by anyone but an admin or the server itself (no signed-in person; for class cash,
-- also not a teacher of the class):
--   1. a check-in is worth 1 and is for the school's today (Hanoi), whatever the browser sent;
--   2. an early reward is worth 5, with no points row, reversal or time of its own;
--   3. a class-cash request is only "points into cash" or "cash back into points", in a class that has class cash
--      switched on, priced at the class's own points_to_cash_rate from the cash asked for, pending, handled by nobody
--      yet. Spending cash stays a teacher's entry (an admin's insert, as today).
--   economy_process (20261117140000, otherwise unchanged) refuses to approve a deposit of more cash than the child holds.
-- The browser sends exactly these values already, so no screen changes. Rows already written are not touched.
-- scripts/pgtest/points-as-earned.test.mjs runs this after 20261023090000, 20261130090000 and 20261207020000.
-- Idempotent.

-- ---------------------------------------------------------------- 1. the daily check-in
CREATE OR REPLACE FUNCTION public.daily_checkin_as_earned()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
BEGIN
  IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin') THEN
    RETURN NEW;
  END IF;
  NEW.xp_awarded  := 1;
  NEW.reward_date := public.hanoi_today();
  NEW.created_at  := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS daily_checkin_as_earned ON public.daily_login_rewards;
CREATE TRIGGER daily_checkin_as_earned
  BEFORE INSERT ON public.daily_login_rewards
  FOR EACH ROW EXECUTE FUNCTION public.daily_checkin_as_earned();

-- ---------------------------------------------------------------- 2. the early hand-in bonus
CREATE OR REPLACE FUNCTION public.early_reward_as_earned()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
BEGIN
  IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin') THEN
    RETURN NEW;
  END IF;
  NEW.points_awarded       := 5;
  NEW.point_transaction_id := NULL;   -- the paying trigger fills it
  NEW.reversed_at          := NULL;   -- only a teacher reverses (an update)
  NEW.reversed_by          := NULL;
  NEW.awarded_at           := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS early_reward_as_earned ON public.early_submission_rewards;
CREATE TRIGGER early_reward_as_earned
  BEFORE INSERT ON public.early_submission_rewards
  FOR EACH ROW EXECUTE FUNCTION public.early_reward_as_earned();

-- ---------------------------------------------------------------- 3. a class-cash request
CREATE OR REPLACE FUNCTION public.economy_request_as_priced()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
DECLARE
  v_rate integer;
  v_on   boolean;
  v_cash bigint;
BEGIN
  -- Staff are left to the table's own rules (today only an admin may insert; a teacher's spend entry is refused there).
  IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin') OR public.is_teacher_of_class(auth.uid(), NEW.class_id) THEN
    RETURN NEW;
  END IF;
  IF NEW.type::text NOT IN ('convert_to_cash', 'deposit_cash') THEN
    RAISE EXCEPTION 'Only a teacher records class cash being spent' USING ERRCODE = '42501';
  END IF;
  SELECT c.points_to_cash_rate, c.economy_mode INTO v_rate, v_on FROM public.classes c WHERE c.id = NEW.class_id;
  IF v_rate IS NULL OR v_rate < 1 OR v_on IS NOT TRUE THEN
    RAISE EXCEPTION 'This class does not change points into cash' USING ERRCODE = '22023';
  END IF;
  v_cash := abs(COALESCE(NEW.cash_impact, 0)::bigint);
  IF v_cash < 1 OR v_cash * v_rate > 2147483647 THEN
    RAISE EXCEPTION 'Ask for a whole number of cash units, at least 1' USING ERRCODE = '22023';
  END IF;
  IF NEW.type::text = 'convert_to_cash' THEN
    NEW.cash_impact   := v_cash;
    NEW.points_impact := -(v_cash * v_rate);
  ELSE
    NEW.cash_impact   := -v_cash;
    NEW.points_impact := v_cash * v_rate;
  END IF;
  NEW.status       := 'pending';
  NEW.processed_by := NULL;
  NEW.created_at   := now();
  NEW.updated_at   := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS economy_request_as_priced ON public.economy_transactions;
CREATE TRIGGER economy_request_as_priced
  BEFORE INSERT ON public.economy_transactions
  FOR EACH ROW EXECUTE FUNCTION public.economy_request_as_priced();

-- ---------------------------------------------------------------- 4. approving a deposit
-- 20261117140000's economy_process, with one check added: a deposit gives back cash the child holds.
CREATE OR REPLACE FUNCTION public.economy_process(p_tx uuid, p_status text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE
  tx record;
  today date := public.hanoi_today();
  month_total bigint;
  new_cash int;
  held int;
BEGIN
  IF p_status NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Status must be approved or rejected' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO tx FROM public.economy_transactions WHERE id = p_tx FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No such request' USING ERRCODE = 'P0002';
  END IF;
  IF auth.uid() IS NULL
     OR NOT (public.has_role(auth.uid(), 'admin') OR public.is_teacher_of_class(auth.uid(), tx.class_id)) THEN
    RAISE EXCEPTION 'Not allowed to handle this request' USING ERRCODE = '42501';
  END IF;
  IF tx.status::text <> 'pending' THEN
    RAISE EXCEPTION 'This request was already handled' USING ERRCODE = 'P0001';
  END IF;
  -- Two different requests of one child approved at the same moment would
  -- each lock only their own row and both pass the month check (re-check
  -- M-2): approvals for one child, class and month take turns.
  PERFORM pg_advisory_xact_lock(
    hashtextextended(tx.student_id::text || '/' || tx.class_id::text || '/' || to_char(today, 'YYYY-MM'), 0));

  UPDATE public.economy_transactions
     SET status = p_status::public.economy_tx_status, processed_by = auth.uid(), updated_at = now()
   WHERE id = p_tx;

  IF p_status = 'approved' THEN
    IF tx.type::text = 'convert_to_cash' AND tx.points_impact < 0 THEN
      SELECT COALESCE(SUM(sp.total_points), 0) INTO month_total FROM public.student_points sp
       WHERE sp.student_id = tx.student_id AND sp.class_id = tx.class_id AND sp.month = to_char(today, 'YYYY-MM');
      IF month_total + tx.points_impact < 0 THEN
        RAISE EXCEPTION 'Not enough points this month (has %, needs %)', month_total, -tx.points_impact
          USING ERRCODE = 'P0001';
      END IF;
      INSERT INTO public.point_transactions (student_id, class_id, type, points, date, month, notes, created_by)
      VALUES (tx.student_id, tx.class_id, 'adjustment', tx.points_impact, today, to_char(today, 'YYYY-MM'),
              'Class cash: points changed into cash', auth.uid());
    ELSIF tx.type::text = 'deposit_cash' AND tx.points_impact > 0 THEN
      -- Security review, 12 Dec 2026: points come back only for cash the child really holds.
      SELECT COALESCE(s.cash_on_hand, 0) INTO held FROM public.students s WHERE s.id = tx.student_id FOR UPDATE;
      IF COALESCE(held, 0) + COALESCE(tx.cash_impact, 0) < 0 THEN
        RAISE EXCEPTION 'Not enough class cash (has %, gives back %)', COALESCE(held, 0), -COALESCE(tx.cash_impact, 0)
          USING ERRCODE = 'P0001';
      END IF;
      INSERT INTO public.point_transactions (student_id, class_id, type, points, date, month, notes, created_by)
      VALUES (tx.student_id, tx.class_id, 'adjustment', tx.points_impact, today, to_char(today, 'YYYY-MM'),
              'Class cash: cash changed back into points', auth.uid());
    END IF;
    UPDATE public.students
       SET cash_on_hand = GREATEST(0, COALESCE(cash_on_hand, 0) + COALESCE(tx.cash_impact, 0))
     WHERE id = tx.student_id
     RETURNING cash_on_hand INTO new_cash;
  END IF;

  RETURN jsonb_build_object('status', p_status, 'cash_on_hand', new_cash);
END $f$;

REVOKE ALL ON FUNCTION public.economy_process(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.economy_process(uuid, text) TO authenticated, service_role;
