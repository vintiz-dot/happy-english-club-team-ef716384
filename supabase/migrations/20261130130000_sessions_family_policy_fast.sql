-- Teachers could not open or save a register: the lesson and register reads
-- took about 9.5 s for a teacher with ~190 lessons, past the 8 s limit of the
-- `authenticated` role, so Postgres cancelled them ("canceling statement due to
-- statement timeout", seen all day on 29 Nov 2026; the Class highlights page
-- reads the same `sessions` rows and was slow for the same reason).
--
-- Cause: the sessions policy `family_read_sessions_while_enrolled` ran an
-- inline `EXISTS (SELECT ... FROM enrollments ...)` for EVERY lesson row. The
-- enrollments policies (can_view_enrollment, is_teacher_of_class) then ran on
-- every enrollment of that class, so one teacher read made thousands of
-- function calls. The attendance policy `teacher_attendance_select` reads the
-- teacher's lessons through the same policy, which repeated it.
--
-- Fix: the same test, as one SECURITY DEFINER lookup that reads `enrollments`
-- without the nested policies. It answers true for exactly the same rows: a
-- family member sees a lesson when one of their own children was enrolled in
-- the class on the lesson's date (is_family_student). No access is added.

CREATE OR REPLACE FUNCTION public.family_sees_session(_class_id uuid, _date date, _uid uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT _uid IS NOT NULL AND EXISTS (
    SELECT 1
      FROM public.enrollments e
     WHERE e.class_id = _class_id
       AND _date >= e.start_date
       AND _date <= COALESCE(e.end_date, 'infinity'::date)
       AND public.is_family_student(e.student_id, _uid)
  );
$$;

REVOKE ALL ON FUNCTION public.family_sees_session(uuid, date, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.family_sees_session(uuid, date, uuid) TO authenticated, service_role;

DROP POLICY IF EXISTS "family_read_sessions_while_enrolled" ON public.sessions;
CREATE POLICY "family_read_sessions_while_enrolled" ON public.sessions
  FOR SELECT TO authenticated
  USING (public.family_sees_session(class_id, date, auth.uid()));
