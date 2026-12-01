-- ONE FILE TO PASTE (2 Dec 2026): the two migrations not yet in the live database.
-- Checked against production on 2 Dec 2026: every migration up to 20261201180000 is already applied.
-- Paste the whole file into the Supabase SQL editor and run it once. Both parts are idempotent (safe to re-run).
-- Order:
--   1. 20261202130000_lesson_report_approval_guard          (a new guarded approval function; the old one is untouched)
--   2. 20261202130100_journal_invitation_names_its_journal   (the invitation trigger adds class, student and kind)
-- Neither changes an existing function's signature, a price, a payment or a permission. No edge function to deploy.

-- ====================================================================== 1 of 2: 20261202130000_lesson_report_approval_guard.sql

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

-- ====================================================================== 2 of 2: 20261202130100_journal_invitation_names_its_journal.sql

-- A journal invitation says which journal, class and kind it is about (Project Aurelia KNOWN_ISSUES A42; 2 Dec 2026).
-- PASTE: in the Supabase SQL editor, after 20261202130000. Idempotent. No edge function to deploy.
--
-- Why: the bell's "Journal Collaboration Invitation" opened the Journal page with nothing chosen, because the
-- notification carried only the journal's id, the role and who invited. The journal row knows its class, its
-- student and its kind; the invitation now carries them, so the bell can open the right class's journals.
--
-- What:
--   1. notify_journal_collaboration() (the AFTER INSERT trigger on journal_members) adds class_id, student_id and
--      journal_type to the notification's metadata. Everything it wrote before is unchanged: the same user, type,
--      title, message, journal_id, role and invited_by. Only editor and viewer invitations notify, as before.
--   2. Earlier invitations get the same three keys from their journal, only where they are missing (re-running
--      this file changes nothing). No other notification is touched.
-- Tested in scripts/pgtest/journal-invitation.test.mjs.

CREATE OR REPLACE FUNCTION public.notify_journal_collaboration()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  journal_title text;
  journal_owner_id uuid;
  journal_class uuid;
  journal_student uuid;
  journal_kind text;
BEGIN
  SELECT title, owner_user_id, class_id, student_id, type::text
    INTO journal_title, journal_owner_id, journal_class, journal_student, journal_kind
    FROM journals WHERE id = NEW.journal_id;
  IF NEW.role IN ('editor', 'viewer') THEN
    INSERT INTO notifications (user_id, type, title, message, journal_id, metadata)
    VALUES (NEW.user_id, 'journal_collaboration', 'Journal Collaboration Invitation',
      'You have been invited to collaborate on journal: ' || journal_title,
      NEW.journal_id,
      jsonb_build_object('role', NEW.role, 'invited_by', journal_owner_id,
                         'class_id', journal_class, 'student_id', journal_student, 'journal_type', journal_kind));
  END IF;
  RETURN NEW;
END;
$function$;

-- The invitations already sent: the same three keys, from their journal, where they are missing.
UPDATE public.notifications n
   SET metadata = coalesce(n.metadata, '{}'::jsonb)
                  || jsonb_build_object('class_id', j.class_id, 'student_id', j.student_id, 'journal_type', j.type::text)
  FROM public.journals j
 WHERE n.type = 'journal_collaboration'
   AND n.journal_id = j.id
   AND NOT (coalesce(n.metadata, '{}'::jsonb) ? 'journal_type');
