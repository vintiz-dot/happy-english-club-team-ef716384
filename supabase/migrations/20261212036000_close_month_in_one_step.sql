-- Closing a month writes its closing copies in ONE transaction (12 Dec 2026,
-- code review H3).
--
-- WHY. snapshot-monthly-finance marked the month's old closing copies
-- superseded in one call and inserted the new ones in a second call, and it
-- numbered a new copy from the ACTIVE copy only. When the insert failed after
-- the supersede (a timeout, a dropped connection), the month was left with no
-- active copy; every try after that numbered its copy 1 again and was refused
-- by UNIQUE (student_id, month, version) (20260507120000), so the month could
-- never be closed again from the screen. And everything that reads "an active
-- closing copy exists" as "this month is closed" (ai_action_apply,
-- 20261117150000) stopped protecting that month.
--
-- WHAT. public.close_month_snapshots(month, snapshots, closed_by,
-- close_reason, supersede_reason) does both steps, one close of a month at a
-- time. For each student in the list:
--   - an active copy and no supersede reason: left as it is, and the student
--     is answered under "skipped" (what the function did before);
--   - an active copy and a supersede reason: marked superseded (when, by
--     whom, why);
--   - the new copy is inserted with version = the highest version that
--     student has for the month, superseded copies INCLUDED, plus 1.
-- So a month already left with only superseded copies closes again (its new
-- copy takes the next number), and anything that fails undoes the whole
-- call: the old copies stay active.
--
-- It prices nothing. The figures are the ones snapshot-monthly-finance
-- derives from calculate-tuition-bulk's answer, as before; `snapshots` is a
-- list of { student_id, final_payable, base_amount, total_discount,
-- total_amount, recorded_payment, carry_in_credit, carry_in_debt,
-- carry_out_credit, carry_out_debt, session_count, source_payload }.
-- It answers { inserted, superseded, skipped: [student ids] }.
--
-- WHO. SECURITY INVOKER, EXECUTE for service_role only, like
-- record_family_payment (20261121130000): snapshot-monthly-finance checks
-- that the caller is an admin and then writes with the service key, exactly
-- as it did. A signed-in account cannot call it.
--
-- Updates no row when installed. Rollback: deploy the previous
-- snapshot-monthly-finance, then
-- DROP FUNCTION public.close_month_snapshots(text, jsonb, uuid, text, text);

DO $preflight$
BEGIN
  IF to_regclass('public.monthly_finance_snapshots') IS NULL THEN
    RAISE EXCEPTION 'H3: public.monthly_finance_snapshots is missing (20260507120000). Nothing was changed.';
  END IF;
END
$preflight$;

CREATE OR REPLACE FUNCTION public.close_month_snapshots(
  p_month            text,
  p_snapshots        jsonb,
  p_closed_by        uuid,
  p_close_reason     text DEFAULT NULL,
  p_supersede_reason text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $function$
DECLARE
  -- A blank reason is no reason: the month is not closed again without one.
  v_reason     text := NULLIF(btrim(COALESCE(p_supersede_reason, '')), '');
  r            record;
  v_active     uuid;
  v_next       integer;
  v_inserted   integer := 0;
  v_superseded integer := 0;
  v_skipped    uuid[] := '{}';
BEGIN
  IF p_month IS NULL OR p_month !~ '^\d{4}-\d{2}$' THEN
    RAISE EXCEPTION 'Month must be YYYY-MM' USING ERRCODE = '22023';
  END IF;
  IF p_snapshots IS NULL OR jsonb_typeof(p_snapshots) <> 'array' THEN
    RAISE EXCEPTION 'The closing copies must be a list' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(p_snapshots) e
              WHERE jsonb_typeof(e) <> 'object' OR NULLIF(e->>'student_id', '') IS NULL) THEN
    RAISE EXCEPTION 'A closing copy names no student. Nothing was saved.' USING ERRCODE = '22023';
  END IF;
  -- The same student twice would close the month twice for that student in one call.
  IF (SELECT count(*) <> count(DISTINCT lower(e->>'student_id')) FROM jsonb_array_elements(p_snapshots) e) THEN
    RAISE EXCEPTION 'A student is in the list twice. Nothing was saved.' USING ERRCODE = '22023';
  END IF;

  -- One close of a month at a time: each version is read and written under this lock.
  PERFORM pg_advisory_xact_lock(hashtextextended('close_month_snapshots:' || p_month, 0));

  FOR r IN
    SELECT x.*
      FROM jsonb_to_recordset(p_snapshots) AS x(
             student_id uuid, final_payable bigint, base_amount bigint, total_discount bigint,
             total_amount bigint, recorded_payment bigint, carry_in_credit bigint, carry_in_debt bigint,
             carry_out_credit bigint, carry_out_debt bigint, session_count integer, source_payload jsonb)
     ORDER BY x.student_id
  LOOP
    SELECT s.id INTO v_active
      FROM public.monthly_finance_snapshots s
     WHERE s.student_id = r.student_id AND s.month = p_month AND s.superseded_at IS NULL
       FOR UPDATE;

    IF v_active IS NOT NULL THEN
      IF v_reason IS NULL THEN
        v_skipped := v_skipped || r.student_id;
        CONTINUE;
      END IF;
      UPDATE public.monthly_finance_snapshots
         SET superseded_at = now(), superseded_by = p_closed_by, supersede_reason = v_reason
       WHERE id = v_active;
      v_superseded := v_superseded + 1;
    END IF;

    -- Over EVERY copy, superseded ones included: numbering from the active copy
    -- alone gave 1 again after a failed close, and the month could not be closed.
    SELECT COALESCE(max(s.version), 0) + 1 INTO v_next
      FROM public.monthly_finance_snapshots s
     WHERE s.student_id = r.student_id AND s.month = p_month;

    INSERT INTO public.monthly_finance_snapshots (
      student_id, month, version, final_payable, base_amount, total_discount, total_amount,
      recorded_payment, carry_in_credit, carry_in_debt, carry_out_credit, carry_out_debt,
      session_count, source_payload, closed_by, close_reason)
    VALUES (
      r.student_id, p_month, v_next, r.final_payable, COALESCE(r.base_amount, 0), COALESCE(r.total_discount, 0),
      COALESCE(r.total_amount, 0), COALESCE(r.recorded_payment, 0), COALESCE(r.carry_in_credit, 0),
      COALESCE(r.carry_in_debt, 0), COALESCE(r.carry_out_credit, 0), COALESCE(r.carry_out_debt, 0),
      COALESCE(r.session_count, 0), r.source_payload, p_closed_by, p_close_reason);
    v_inserted := v_inserted + 1;
  END LOOP;

  RETURN jsonb_build_object('inserted', v_inserted, 'superseded', v_superseded, 'skipped', to_jsonb(v_skipped));
END
$function$;

REVOKE ALL ON FUNCTION public.close_month_snapshots(text, jsonb, uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.close_month_snapshots(text, jsonb, uuid, text, text) TO service_role;

COMMENT ON FUNCTION public.close_month_snapshots(text, jsonb, uuid, text, text) IS
  'Closing a month in one transaction (20261212036000, code review H3): supersedes each student''s active closing copy (only with a reason) and inserts the new one with version = highest version for (student, month) + 1, superseded copies included. All or nothing. service_role only: snapshot-monthly-finance checks the admin and calls it. Prices nothing.';
