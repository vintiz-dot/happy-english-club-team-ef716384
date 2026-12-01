-- Lesson report approval guard (Project Aurelia, R11-LI-AUTH Major 1; 2 Dec 2026).
-- PASTE: in the Supabase SQL editor, after 20261201180000. Idempotent. No edge function to deploy.
--
-- Why: the lesson report page reads the report's approval once, when it opens. If someone else (an admin, a
-- co-teacher, the same teacher on a phone) approves a corrected report while that page stays open, the page still
-- believes nothing is approved, and its Approve calls approve_lesson_report, which overwrites the newer approval
-- without a word: families then see the older draft, the corrections lost.
--
-- What: a NEW function beside approve_lesson_report, approve_lesson_report_if_unchanged. The page sends the
-- approval time it last read (NULL = it saw no approval). Under a per-lesson lock the function reads the approval
-- now held; if it is not the one the page saw, it refuses with ERRCODE 40001 and a sentence starting
-- "APPROVAL_CHANGED", and writes nothing. Otherwise it calls approve_lesson_report with the same arguments and
-- returns its answer plus the new approved_at.
--
-- approve_lesson_report itself is NOT changed (same signature, same body, same grants), so every caller that
-- exists keeps working and no overload is created. The page moves to the new function in its own change, falling
-- back to the old one while this migration is not yet live (PostgREST answers PGRST202 for a missing function).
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
  -- The same gate as the approval itself, first: a caller who may not approve learns nothing about the report.
  IF NOT public.lesson_report_teacher_can(p_session) THEN
    RAISE EXCEPTION 'Only a teacher of this class or an admin can approve its lesson report' USING ERRCODE = '42501';
  END IF;

  -- One guarded approval of a lesson at a time: the check and the write below cannot interleave with another one.
  PERFORM pg_advisory_xact_lock(hashtextextended('approve_lesson_report:' || p_session::text, 0));

  SELECT r.approved_at INTO v_held FROM public.lesson_reports r WHERE r.session_id = p_session;
  IF v_held IS DISTINCT FROM p_expected_approved_at THEN
    IF v_held IS NULL THEN
      RAISE EXCEPTION 'APPROVAL_CHANGED: the approval this page read is no longer there; read the report again before approving'
        USING ERRCODE = '40001';
    END IF;
    RAISE EXCEPTION 'APPROVAL_CHANGED: this report was approved at % since this page read it; read it again before approving',
      to_char(v_held AT TIME ZONE 'Asia/Ho_Chi_Minh', 'HH24:MI, DD/MM/YYYY')
      USING ERRCODE = '40001';
  END IF;

  v_answer := public.approve_lesson_report(p_session, p_class_part, p_staff_part, p_students, p_photo_ids, p_quiz);
  SELECT r.approved_at INTO v_approved_at FROM public.lesson_reports r WHERE r.session_id = p_session;
  RETURN coalesce(v_answer, '{}'::jsonb) || jsonb_build_object('approved_at', v_approved_at);
END
$function$;

REVOKE ALL ON FUNCTION public.approve_lesson_report_if_unchanged(uuid, jsonb, jsonb, jsonb, uuid[], jsonb, timestamptz) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.approve_lesson_report_if_unchanged(uuid, jsonb, jsonb, jsonb, uuid[], jsonb, timestamptz) FROM anon;
GRANT EXECUTE ON FUNCTION public.approve_lesson_report_if_unchanged(uuid, jsonb, jsonb, jsonb, uuid[], jsonb, timestamptz) TO authenticated, service_role;

COMMENT ON FUNCTION public.approve_lesson_report_if_unchanged(uuid, jsonb, jsonb, jsonb, uuid[], jsonb, timestamptz) IS
  'Approve a lesson report only if its approval is still the one the page read (p_expected_approved_at; NULL = none). Refuses with 40001 APPROVAL_CHANGED otherwise. 20261202130000.';
