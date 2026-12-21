-- Student Game Avatars & Classroom Privacy Controls (21 Dec 2026)
--
-- Lets every student (both with and without an uploaded profile picture):
--   1. Create and save their own handcrafted custom game avatar without losing their uploaded photo.
--   2. Choose at the student level what appears in games ('auto', 'photo', 'custom', 'preset', 'initials').
--   3. Opt out of showing their real uploaded photo on the classroom projector ('hide_photo_on_class_screen'),
--      while still allowing teachers to toggle classroom-wide face modes and Home Missions to show only the child.
--
-- Security (S1 rules):
--   - A student or family login reads/writes ONLY their own child's row via public.can_view_student(student_id, auth.uid()).
--   - Classmates can NEVER read another classmate's row from this table.
--   - Teachers of a class (scoped by public.is_teacher_of_class via enrollments) and admins read rows for their classes
--     so the classroom screen honors each child's chosen avatar and privacy flag.

CREATE TABLE IF NOT EXISTS public.student_game_profiles (
  student_id                 uuid PRIMARY KEY REFERENCES public.students(id) ON DELETE CASCADE,
  custom_avatar              jsonb,
  display_mode               text NOT NULL DEFAULT 'auto'
                               CHECK (display_mode IN ('auto', 'photo', 'custom', 'preset', 'initials')),
  hide_photo_on_class_screen boolean NOT NULL DEFAULT false,
  updated_at                 timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT student_game_profiles_custom_avatar_obj
    CHECK (custom_avatar IS NULL OR jsonb_typeof(custom_avatar) = 'object')
);

CREATE OR REPLACE FUNCTION public.can_staff_read_student_game_profile(_student_id uuid, _user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT _student_id IS NOT NULL AND _user_id IS NOT NULL AND (
    public.has_role(_user_id, 'admin')
    OR EXISTS (
      SELECT 1
        FROM public.enrollments e
       WHERE e.student_id = _student_id
         AND public.is_teacher_of_class(_user_id, e.class_id)
    )
  )
$$;

REVOKE ALL ON FUNCTION public.can_staff_read_student_game_profile(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_staff_read_student_game_profile(uuid, uuid) TO authenticated, service_role;

ALTER TABLE public.student_game_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS student_game_profiles_self_read ON public.student_game_profiles;
CREATE POLICY student_game_profiles_self_read ON public.student_game_profiles
  FOR SELECT TO authenticated
  USING (public.can_view_student(student_id, auth.uid()));

DROP POLICY IF EXISTS student_game_profiles_staff_read ON public.student_game_profiles;
CREATE POLICY student_game_profiles_staff_read ON public.student_game_profiles
  FOR SELECT TO authenticated
  USING (public.can_staff_read_student_game_profile(student_id, auth.uid()));

DROP POLICY IF EXISTS student_game_profiles_self_insert ON public.student_game_profiles;
CREATE POLICY student_game_profiles_self_insert ON public.student_game_profiles
  FOR INSERT TO authenticated
  WITH CHECK (
    public.can_view_student(student_id, auth.uid())
    OR public.has_role(auth.uid(), 'admin')
  );

DROP POLICY IF EXISTS student_game_profiles_self_update ON public.student_game_profiles;
CREATE POLICY student_game_profiles_self_update ON public.student_game_profiles
  FOR UPDATE TO authenticated
  USING (
    public.can_view_student(student_id, auth.uid())
    OR public.has_role(auth.uid(), 'admin')
  )
  WITH CHECK (
    public.can_view_student(student_id, auth.uid())
    OR public.has_role(auth.uid(), 'admin')
  );

DROP POLICY IF EXISTS student_game_profiles_self_delete ON public.student_game_profiles;
CREATE POLICY student_game_profiles_self_delete ON public.student_game_profiles
  FOR DELETE TO authenticated
  USING (
    public.can_view_student(student_id, auth.uid())
    OR public.has_role(auth.uid(), 'admin')
  );

REVOKE ALL ON public.student_game_profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.student_game_profiles TO authenticated;
GRANT ALL ON public.student_game_profiles TO service_role;
