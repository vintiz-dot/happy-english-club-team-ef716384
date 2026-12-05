-- Student Resources: "This week's lesson" on the lesson-slides shelf (owner, 5 Dec
-- 2026: "share all lesson slides, student facing version, with all the enrolled
-- students in the resources part. make it very obvious").
--
-- The slides themselves ship with the app (src/content/lessonDecks) and are shown
-- to a child only as the student copy (audience.ts). The one thing the page cannot
-- read is WHERE the class is: class_deck_state is staff-only (20261122092000) and
-- stays so. This function returns just the deck id the teacher last presented, for
-- each class the child is enrolled in NOW, to anyone who may see that child
-- (can_view_student: the child's own login, a second login, the family).
-- No names, no interests, no flipbook, no slide index.
--
-- The page works without this function (no "This week" marker), so the app and
-- this file can ship in either order. Safe to run twice.

CREATE OR REPLACE FUNCTION public.student_class_deck_now(p_student_id uuid)
RETURNS TABLE (class_id uuid, deck_id text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT DISTINCT s.class_id, s.deck_id
  FROM public.class_deck_state s
  JOIN public.enrollments e
    ON e.class_id = s.class_id
   AND e.student_id = p_student_id
   AND e.start_date <= CURRENT_DATE
   AND (e.end_date IS NULL OR e.end_date >= CURRENT_DATE)
  WHERE s.deck_id IS NOT NULL
    AND public.can_view_student(p_student_id, auth.uid());
$$;

REVOKE ALL ON FUNCTION public.student_class_deck_now(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.student_class_deck_now(uuid) TO authenticated, service_role;
