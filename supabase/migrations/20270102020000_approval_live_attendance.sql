-- Approval with today's register (20270102020000).
--
-- Compare each child in p_students with the lesson's live public.attendance rows inside
-- public.approve_lesson_report_if_unchanged under the existing per-lesson transaction advisory lock,
-- locking both public.sessions and the lesson's public.attendance rows so no mark can change in between.
--
-- Comparison is by canonical attendance meaning ('present', 'late', 'absent', 'excused'), not spelling.
-- An absent child on the register may either be omitted from p_students (as the review screen leaves out
-- absent children by default so no family part or message is sent) or included with an 'absent' mark.
-- A child the teacher leaves out on purpose (the page's own tick box) is named in p_staff_part.left_out, so a missing
-- child is refused only when nobody decided to leave them out. Only children enrolled on the lesson's day are compared:
-- a visitor on the register can have no part (approve_lesson_report refuses one), so they must not block the class.
-- Any differing mark, missing child, extra child, duplicate child, or unmarked entry refuses with
-- ERRCODE = 'PT409' and 'ATTENDANCE_CHANGED: ...' stating how many children differ, without child names.

DO $preflight$
BEGIN
  IF to_regclass('public.attendance') IS NULL
     OR to_regclass('public.sessions') IS NULL
     OR to_regclass('public.lesson_reports') IS NULL
     OR to_regprocedure('public.approve_lesson_report_if_unchanged(uuid, jsonb, jsonb, jsonb, uuid[], jsonb, timestamptz)') IS NULL
     OR to_regprocedure('public.approve_lesson_report(uuid, jsonb, jsonb, jsonb, uuid[], jsonb)') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install 20270102020000_approval_live_attendance: required lesson report approval objects are missing';
  END IF;
END
$preflight$;

CREATE OR REPLACE FUNCTION public.lesson_report__canonical_attendance(
  p_raw text,
  p_present jsonb DEFAULT NULL)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path TO 'public'
AS $function$
DECLARE
  v_clean text;
BEGIN
  v_clean := trim(regexp_replace(lower(coalesce(p_raw, '')), '[^a-z]+', ' ', 'g'));
  IF v_clean IN ('present', 'in class', 'attended', 'here') THEN
    RETURN 'present';
  ELSIF v_clean IN ('late', 'tardy', 'came late', 'came a little late') THEN
    RETURN 'late';
  ELSIF v_clean IN ('excused', 'absent excused', 'excused absence', 'excused absent') THEN
    RETURN 'excused';
  ELSIF v_clean IN ('absent', 'unexcused', 'absent unexcused', 'unexcused absence', 'unexcused absent') THEN
    RETURN 'absent';
  ELSIF v_clean <> '' THEN
    RETURN NULL;
  END IF;

  IF p_present IS NOT NULL AND jsonb_typeof(p_present) = 'boolean' THEN
    IF (p_present)::boolean THEN
      RETURN 'present';
    END IF;
    RETURN 'absent';
  END IF;

  RETURN NULL;
END
$function$;

REVOKE ALL ON FUNCTION public.lesson_report__canonical_attendance(text, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.lesson_report__canonical_attendance(text, jsonb) FROM anon;
GRANT EXECUTE ON FUNCTION public.lesson_report__canonical_attendance(text, jsonb) TO authenticated, service_role;

COMMENT ON FUNCTION public.lesson_report__canonical_attendance(text, jsonb) IS
  'Canonical attendance meaning (present, late, excused, absent, or NULL) across draft, p_students, and public.attendance spellings. 20270102020000.';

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
  v_session_status public.session_status;
  v_held timestamptz;
  v_diff_count integer;
  v_class uuid;
  v_date date;
  v_left_out text[] := '{}';
  v_answer jsonb;
  v_approved_at timestamptz;
BEGIN
  IF NOT public.lesson_report_teacher_can(p_session) THEN
    RAISE EXCEPTION 'Only a teacher of this class or an admin can approve its lesson report'
      USING ERRCODE = '42501';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('approve_lesson_report:' || p_session::text, 0));

  SELECT s.status, s.class_id, s.date
    INTO v_session_status, v_class, v_date
    FROM public.sessions s
   WHERE s.id = p_session
     FOR UPDATE;
  IF v_session_status IS NULL THEN
    RAISE EXCEPTION 'Lesson not found' USING ERRCODE = 'P0002';
  END IF;
  IF v_session_status <> 'Held'::public.session_status THEN
    RAISE EXCEPTION 'REGISTER_NOT_SAVED: save the attendance register for this lesson before approving its report'
      USING ERRCODE = 'PT409';
  END IF;

  SELECT r.approved_at
    INTO v_held
    FROM public.lesson_reports r
   WHERE r.session_id = p_session
     FOR UPDATE;
  IF v_held IS DISTINCT FROM p_expected_approved_at THEN
    IF v_held IS NULL THEN
      RAISE EXCEPTION 'APPROVAL_CHANGED: the approval this page read is no longer there; read the report again before approving'
        USING ERRCODE = 'PT409';
    END IF;
    RAISE EXCEPTION 'APPROVAL_CHANGED: this report was approved at % since this page read it; read it again before approving',
      to_char(v_held AT TIME ZONE 'Asia/Ho_Chi_Minh', 'HH24:MI, DD/MM/YYYY')
      USING ERRCODE = 'PT409';
  END IF;

  IF p_students IS NULL OR jsonb_typeof(p_students) <> 'array' THEN
    RAISE EXCEPTION 'Students is a JSON array' USING ERRCODE = '22023';
  END IF;

  IF jsonb_typeof(p_staff_part -> 'left_out') = 'array' THEN
    SELECT coalesce(array_agg(lower(x)), '{}') INTO v_left_out
      FROM jsonb_array_elements_text(p_staff_part -> 'left_out') AS x;
  END IF;

  PERFORM 1
     FROM public.attendance a
    WHERE a.session_id = p_session
    ORDER BY a.student_id
      FOR UPDATE;

  WITH raw_elems AS (
    SELECT
      e.ord,
      CASE
        WHEN jsonb_typeof(e.elem) = 'object'
         AND coalesce(e.elem ->> 'student_id', '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        THEN (e.elem ->> 'student_id')::uuid
        ELSE NULL
      END AS student_id,
      CASE
        WHEN jsonb_typeof(e.elem) = 'object' THEN
          public.lesson_report__canonical_attendance(
            coalesce(
              e.elem #>> '{part,attendance}',
              e.elem ->> 'attendance',
              e.elem #>> '{part,status}',
              e.elem ->> 'status'
            ),
            coalesce(
              e.elem #> '{part,present}',
              e.elem -> 'present'
            )
          )
        ELSE NULL
      END AS sub_mark
    FROM jsonb_array_elements(p_students) WITH ORDINALITY AS e(elem, ord)
  ),
  malformed AS (
    SELECT count(*)::integer AS n
      FROM raw_elems
     WHERE student_id IS NULL
  ),
  sub_grouped AS (
    SELECT
      student_id,
      count(*)::integer AS sub_entries,
      min(sub_mark) AS sub_mark
    FROM raw_elems
    WHERE student_id IS NOT NULL
    GROUP BY student_id
  ),
  reg AS (
    SELECT
      a.student_id,
      public.lesson_report__canonical_attendance(a.status, NULL) AS reg_mark
    FROM public.attendance a
    WHERE a.session_id = p_session
      AND EXISTS (
        SELECT 1 FROM public.enrollments en
         WHERE en.class_id = v_class AND en.student_id = a.student_id
           AND en.start_date <= v_date AND (en.end_date IS NULL OR en.end_date >= v_date))
  ),
  compared AS (
    SELECT
      coalesce(reg.student_id, sub_grouped.student_id) AS student_id,
      coalesce(
        CASE
          WHEN reg.student_id IS NULL THEN false
          WHEN sub_grouped.student_id IS NULL AND reg.student_id::text = ANY (v_left_out) THEN true
          WHEN reg.reg_mark = 'absent' THEN
            coalesce(sub_grouped.sub_entries, 0) = 0
            OR (sub_grouped.sub_entries = 1 AND sub_grouped.sub_mark = 'absent')
          WHEN reg.reg_mark IN ('present', 'late', 'excused') THEN
            coalesce(sub_grouped.sub_entries, 0) = 1
            AND sub_grouped.sub_mark = reg.reg_mark
          ELSE false
        END,
        false
      ) AS matches
    FROM reg
    FULL OUTER JOIN sub_grouped ON sub_grouped.student_id = reg.student_id
  )
  SELECT
    coalesce((SELECT count(*)::integer FROM compared WHERE matches IS DISTINCT FROM true), 0)
    + coalesce((SELECT n FROM malformed), 0)
    INTO v_diff_count;

  IF v_diff_count > 0 THEN
    IF v_diff_count = 1 THEN
      RAISE EXCEPTION 'ATTENDANCE_CHANGED: 1 child differs from the attendance register for this lesson'
        USING ERRCODE = 'PT409';
    END IF;
    RAISE EXCEPTION 'ATTENDANCE_CHANGED: % children differ from the attendance register for this lesson',
      v_diff_count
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

COMMENT ON FUNCTION public.approve_lesson_report_if_unchanged(uuid, jsonb, jsonb, jsonb, uuid[], jsonb, timestamptz) IS
  'Approve a lesson report only if the attendance register is saved (Held), its approval is still p_expected_approved_at, and p_students matches the live attendance rows by canonical meaning. Refuses with PT409 REGISTER_NOT_SAVED, APPROVAL_CHANGED, or ATTENDANCE_CHANGED otherwise. 20270102020000.';
