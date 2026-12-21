-- Read-only state for the rebuilt parent lesson report flow (owner, 21 Dec 2026):
--   1. Dynamic onboarding order: knows whether the family has logged into the app before
--      (report_link_devices / parent_signup_pins), whether this browser is already known,
--      and whether push alerts or Zalo Bot are connected — without altering any existing table.
--   2. Top-priority homework status + last graded homework score, shared across /r/:token and
--      signed-in /student/lesson-reports. Only status, grade, title and dates are returned on
--      the parent link — never submission_text or teacher_feedback.
--
-- Purely additive & idempotent. Existing RPCs (parent_link_summary, parent_link_seen,
-- parent_link_zalo, lesson_reports_by_parent_link, get_lesson_reports_for_student) stay unchanged.

CREATE OR REPLACE FUNCTION public._student_report_homework_state(p_student uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $f$
DECLARE
  v_last jsonb := NULL;
  v_statuses jsonb := '{}'::jsonb;
BEGIN
  IF p_student IS NULL OR to_regclass('public.homework_submissions') IS NULL OR to_regclass('public.homeworks') IS NULL THEN
    RETURN jsonb_build_object('last_homework_score', NULL, 'homework_statuses', '{}'::jsonb);
  END IF;

  -- Most recent graded homework with a non-empty grade for this child (score + title + dates only).
  SELECT jsonb_build_object(
           'homework_id', hs.homework_id,
           'title', h.title,
           'grade', hs.grade,
           'graded_at', hs.graded_at,
           'due_date', h.due_date
         )
    INTO v_last
    FROM public.homework_submissions hs
    JOIN public.homeworks h ON h.id = hs.homework_id
   WHERE hs.student_id = p_student
     AND hs.status = 'graded'
     AND NULLIF(btrim(COALESCE(hs.grade, '')), '') IS NOT NULL
   ORDER BY COALESCE(hs.graded_at, hs.submitted_at, hs.updated_at, hs.created_at) DESC
   LIMIT 1;

  -- Status + grade map for homeworks attached to the child's recent reports (class_part.homework + review quiz)
  -- and any homework the child currently has in their enrolled classes.
  SELECT COALESCE(
           jsonb_object_agg(
             row_data.homework_id::text,
             jsonb_build_object(
               'status', row_data.status,
               'grade', row_data.grade,
               'submitted_at', row_data.submitted_at,
               'graded_at', row_data.graded_at,
               'due_date', row_data.due_date,
               'title', row_data.title
             )
           ),
           '{}'::jsonb
         )
    INTO v_statuses
    FROM (
      SELECT DISTINCT ON (h.id)
             h.id AS homework_id,
             COALESCE(hs.status, 'pending') AS status,
             hs.grade,
             hs.submitted_at,
             hs.graded_at,
             h.due_date,
             h.title
        FROM public.homeworks h
        LEFT JOIN public.homework_submissions hs
          ON hs.homework_id = h.id AND hs.student_id = p_student
       WHERE EXISTS (
               SELECT 1
                 FROM public.enrollments e
                WHERE e.student_id = p_student
                  AND e.class_id = h.class_id
                  AND (e.end_date IS NULL OR e.end_date >= (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - 120)
             )
          OR hs.id IS NOT NULL
       ORDER BY h.id, COALESCE(hs.updated_at, hs.created_at) DESC NULLS LAST
    ) row_data;

  RETURN jsonb_build_object(
    'last_homework_score', v_last,
    'homework_statuses', COALESCE(v_statuses, '{}'::jsonb)
  );
END $f$;
REVOKE ALL ON FUNCTION public._student_report_homework_state(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._student_report_homework_state(uuid) TO service_role;

-- Anon / link-based reader: exact onboarding flags + homework status & last score for /r/:token.
CREATE OR REPLACE FUNCTION public.parent_link_report_state(p_token text, p_device_hash text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $f$
DECLARE
  v_student uuid;
  v_user uuid;
  v_has_devices boolean := false;
  v_has_pin boolean := false;
  v_device_known boolean := false;
  v_push_phones integer := 0;
  v_zalo_connected integer := 0;
  v_hw jsonb;
BEGIN
  IF p_token IS NULL OR p_token !~ '^[0-9a-f]{32}$' THEN
    RETURN NULL;
  END IF;

  SELECT s.id, COALESCE(s.linked_user_id, f.primary_user_id)
    INTO v_student, v_user
    FROM public.report_parent_links l
    JOIN public.students s ON s.id = l.student_id
    LEFT JOIN public.families f ON f.id = s.family_id
   WHERE l.token = p_token;

  IF v_student IS NULL THEN
    RETURN NULL;
  END IF;

  IF to_regclass('public.report_link_devices') IS NOT NULL THEN
    SELECT EXISTS (SELECT 1 FROM public.report_link_devices d WHERE d.student_id = v_student)
      INTO v_has_devices;
    IF p_device_hash IS NOT NULL AND p_device_hash ~ '^[0-9a-f]{64}$' THEN
      SELECT EXISTS (
               SELECT 1 FROM public.report_link_devices d
                WHERE d.student_id = v_student AND d.device_hash = p_device_hash
             )
        INTO v_device_known;
    END IF;
  END IF;

  IF v_user IS NOT NULL AND to_regclass('public.parent_signup_pins') IS NOT NULL THEN
    SELECT EXISTS (SELECT 1 FROM public.parent_signup_pins p WHERE p.user_id = v_user)
      INTO v_has_pin;
  END IF;

  IF to_regclass('public.parent_push_subs') IS NOT NULL THEN
    SELECT count(*)::integer INTO v_push_phones
      FROM public.parent_push_subs ps
     WHERE ps.student_id = v_student;
  END IF;

  IF to_regclass('public.zalo_bot_links') IS NOT NULL AND to_regclass('public.zalo_bot_chats') IS NOT NULL THEN
    SELECT count(*)::integer INTO v_zalo_connected
      FROM public.zalo_bot_links zl
      JOIN public.zalo_bot_chats zc ON zc.id = zl.chat
     WHERE zl.student_id = v_student
       AND zc.blocked_at IS NULL;
  END IF;

  v_hw := public._student_report_homework_state(v_student);

  RETURN jsonb_build_object(
    'has_app_login', COALESCE(v_has_devices, false) OR COALESCE(v_has_pin, false),
    'this_device_known', COALESCE(v_device_known, false),
    'push_phones', COALESCE(v_push_phones, 0),
    'zalo_connected', COALESCE(v_zalo_connected, 0),
    'last_homework_score', v_hw -> 'last_homework_score',
    'homework_statuses', COALESCE(v_hw -> 'homework_statuses', '{}'::jsonb)
  );
END $f$;
REVOKE ALL ON FUNCTION public.parent_link_report_state(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.parent_link_report_state(text, text) TO anon, authenticated, service_role;

-- Signed-in twin for /student/lesson-reports (gated strictly by can_view_student).
CREATE OR REPLACE FUNCTION public.get_student_report_homework_state(p_student uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $f$
BEGIN
  IF auth.uid() IS NULL OR p_student IS NULL
     OR NOT COALESCE(public.can_view_student(p_student, auth.uid()), false) THEN
    RAISE EXCEPTION 'Not your child' USING ERRCODE = '42501';
  END IF;
  RETURN public._student_report_homework_state(p_student);
END $f$;
REVOKE ALL ON FUNCTION public.get_student_report_homework_state(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_student_report_homework_state(uuid) TO authenticated, service_role;
