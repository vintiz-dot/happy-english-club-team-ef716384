-- Reading the lessons was slow for staff (0.3 s for 624 lessons, several times on one page, 1 Jan 2027).
--
-- Cause: two read rules on public.sessions asked the same questions again for every lesson row:
--   family_read_sessions_while_enrolled       family_sees_session(class_id, date, auth.uid())
--   Enrolled or teaching users view sessions  has_role, is_teacher_of_class, is_student_enrolled_in_class
-- Now each question is asked once per query. Who sees which lesson is exactly as before:
--   my_family_class_periods()  the caller's own children's classes, each with its first and last day;
--   my_lesson_class_ids()      the classes the caller teaches, assists or has a child in now (the same two checks,
--                              once per class).
-- Neither function takes a user: each reads auth.uid() itself, so nobody can ask about somebody else.
-- family_sees_session stays for other callers. The writing rules are not touched.
--
-- scripts/pgtest/sessions-read-fast.test.mjs compares every kind of account before and after. Idempotent.

CREATE OR REPLACE FUNCTION public.my_family_class_periods()
RETURNS TABLE (class_id uuid, first_day date, last_day date)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  WITH mine AS MATERIALIZED (
    SELECT s.id FROM public.students s
     WHERE auth.uid() IS NOT NULL AND public.is_family_student(s.id, auth.uid())
  )
  SELECT e.class_id, e.start_date, COALESCE(e.end_date, 'infinity'::date)
    FROM public.enrollments e JOIN mine ON mine.id = e.student_id;
$$;

CREATE OR REPLACE FUNCTION public.my_lesson_class_ids()
RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT c.id FROM public.classes c
   WHERE auth.uid() IS NOT NULL
     AND (public.is_teacher_of_class(auth.uid(), c.id) OR public.is_student_enrolled_in_class(auth.uid(), c.id));
$$;

REVOKE ALL ON FUNCTION public.my_family_class_periods() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.my_lesson_class_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_family_class_periods() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.my_lesson_class_ids() TO authenticated, service_role;

ALTER POLICY "family_read_sessions_while_enrolled" ON public.sessions
  USING (EXISTS (SELECT 1 FROM public.my_family_class_periods() p
                  WHERE p.class_id = sessions.class_id
                    AND sessions.date >= p.first_day AND sessions.date <= p.last_day));

ALTER POLICY "Enrolled or teaching users view sessions" ON public.sessions
  USING ((SELECT public.has_role(auth.uid(), 'admin'::public.app_role))
         OR class_id IN (SELECT public.my_lesson_class_ids()));
