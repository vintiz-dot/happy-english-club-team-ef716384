-- A family reads a lesson of its child's class for the days the child was enrolled, even after the child left (owner,
-- 29 Nov 2026). Before: sessions were readable through is_student_enrolled_in_class(), which needs end_date IS NULL, so
-- the family register silently lost every lesson of a class the child had left, and lesson summaries were readable for
-- ANY lesson of a class a child had ever been in. New policies are OR-ed with the existing ones; the lesson-summary policy
-- is replaced by the dated rule. Paste into the Supabase SQL editor. Idempotent.

DROP POLICY IF EXISTS "family_read_sessions_while_enrolled" ON public.sessions;
CREATE POLICY "family_read_sessions_while_enrolled" ON public.sessions
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.enrollments e
    WHERE e.class_id = sessions.class_id
      AND sessions.date >= e.start_date
      AND sessions.date <= COALESCE(e.end_date, 'infinity'::date)
      AND public.is_family_student(e.student_id, auth.uid())
  ));

DROP POLICY IF EXISTS "family_read_children_lesson_overviews" ON public.lesson_overviews;
CREATE POLICY "family_read_children_lesson_overviews" ON public.lesson_overviews
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.enrollments e
    WHERE e.class_id = lesson_overviews.class_id
      AND lesson_overviews.lesson_date >= e.start_date
      AND lesson_overviews.lesson_date <= COALESCE(e.end_date, 'infinity'::date)
      AND public.is_family_student(e.student_id, auth.uid())
  ));
