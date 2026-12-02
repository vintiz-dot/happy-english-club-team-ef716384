-- ONE FILE TO PASTE (2 Dec 2026, second batch): one migration.
-- Checked against production on 2 Dec 2026: 20261202130000 and 20261202130100 (the first batch) are live.
-- Paste the whole file into the Supabase SQL editor and run it once. It is idempotent (safe to re-run).
--   20261202160000_lesson_report_approval_closes_the_old_door
--     - a stale lesson report approval answers 409 Conflict instead of 500;
--     - approve_lesson_report (the old, unguarded approval) can no longer be called by signed-in accounts: an old
--       tab now gets a refusal instead of silently overwriting a newer approval. The page uses the guarded one.
-- No price, payment or edge function changes.

-- ====================================================================== 1 of 1: 20261202160000_lesson_report_approval_closes_the_old_door.sql

-- Lesson report approval: a conflict answers 409, and the unguarded approval is closed to signed-in callers
-- (Project Aurelia, R12-LI-AUTH Minor 1; 2 Dec 2026).
-- PASTE: in the Supabase SQL editor, after 20261202130000 (which is live). Idempotent. No edge function to deploy.
--
-- Why:
--   1. approve_lesson_report_if_unchanged refused a stale approval with SQLSTATE 40001, which PostgREST answers as
--      HTTP 500 (a server fault in every log). PT409 makes PostgREST answer 409 Conflict. The page recognises the
--      refusal by its message, "APPROVAL_CHANGED: ..." (src/lib/lessonReportApproval.ts isApprovalChanged), so it
--      reads both the old and the new code the same way.
--   2. approve_lesson_report stayed callable by every signed-in account, with no check: a tab still running the
--      page from before checkpoint 11 (the app has no update prompt) could still overwrite a newer approval. The
--      page has called the guarded function since checkpoint 11 and falls back to the old one ONLY when the
--      guarded one does not exist (PGRST202), which is no longer the case. So EXECUTE is revoked from
--      `authenticated`; an old tab now gets a refusal instead of a silent overwrite. The guarded function is
--      SECURITY DEFINER and keeps calling approve_lesson_report as its owner; service_role keeps it too.
-- Tested in scripts/pgtest/lesson-reports.test.mjs, section G.

CREATE OR REPLACE FUNCTION public.approve_lesson_report_if_unchanged(
  p_session uuid,
  p_class_part jsonb,
  p_staff_part jsonb,
  p_students jsonb,
  p_photo_ids uuid[],
  p_quiz jsonb DEFAULT NULL::jsonb,
  p_expected_approved_at timestamptz DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_held timestamptz;
  v_answer jsonb;
  v_approved_at timestamptz;
BEGIN
  IF NOT public.lesson_report_teacher_can(p_session) THEN
    RAISE EXCEPTION 'Only a teacher of this class or an admin can approve its lesson report' USING ERRCODE = '42501';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('approve_lesson_report:' || p_session::text, 0));

  SELECT r.approved_at INTO v_held FROM public.lesson_reports r WHERE r.session_id = p_session;
  IF v_held IS DISTINCT FROM p_expected_approved_at THEN
    IF v_held IS NULL THEN
      RAISE EXCEPTION 'APPROVAL_CHANGED: the approval this page read is no longer there; read the report again before approving'
        USING ERRCODE = 'PT409';
    END IF;
    RAISE EXCEPTION 'APPROVAL_CHANGED: this report was approved at % since this page read it; read it again before approving',
      to_char(v_held AT TIME ZONE 'Asia/Ho_Chi_Minh', 'HH24:MI, DD/MM/YYYY')
      USING ERRCODE = 'PT409';
  END IF;

  v_answer := public.approve_lesson_report(p_session, p_class_part, p_staff_part, p_students, p_photo_ids, p_quiz);
  SELECT r.approved_at INTO v_approved_at FROM public.lesson_reports r WHERE r.session_id = p_session;
  RETURN coalesce(v_answer, '{}'::jsonb) || jsonb_build_object('approved_at', v_approved_at);
END
$function$;

REVOKE ALL ON FUNCTION public.approve_lesson_report_if_unchanged(uuid, jsonb, jsonb, jsonb, uuid[], jsonb, timestamptz) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.approve_lesson_report_if_unchanged(uuid, jsonb, jsonb, jsonb, uuid[], jsonb, timestamptz) FROM anon;
GRANT EXECUTE ON FUNCTION public.approve_lesson_report_if_unchanged(uuid, jsonb, jsonb, jsonb, uuid[], jsonb, timestamptz) TO authenticated, service_role;

-- The old door: only the guarded function (as its owner) and the service role may call it now.
REVOKE EXECUTE ON FUNCTION public.approve_lesson_report(uuid, jsonb, jsonb, jsonb, uuid[], jsonb) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.approve_lesson_report(uuid, jsonb, jsonb, jsonb, uuid[], jsonb) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.approve_lesson_report(uuid, jsonb, jsonb, jsonb, uuid[], jsonb) FROM anon;
GRANT EXECUTE ON FUNCTION public.approve_lesson_report(uuid, jsonb, jsonb, jsonb, uuid[], jsonb) TO service_role;
