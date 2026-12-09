-- Class nicknames (owner, 9 Dec 2026): "use the students full names. allow teacher to add nicknames used in
-- class for the students. the app remembers these names, but it doesn't replace the official admin created names."
--
-- A nickname is extra: the name a child answers to in class ("Little Baby", "Sushi", "Ten"). It is kept here,
-- beside the child, and never written into students.full_name, which stays the admin's official name. The app
-- uses nicknames only to RECOGNISE a child (voice points, lesson transcripts, work feedback); every text a child
-- or family reads names the child by students.full_name.
--
-- Who: an admin, or a teacher of a class the child is enrolled in now, may read, add and remove a child's
-- nicknames. Families and children read none (they are staff notes about how a child is called).

CREATE TABLE IF NOT EXISTS public.student_nicknames (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  nickname text NOT NULL,
  class_id uuid REFERENCES public.classes(id) ON DELETE SET NULL,
  added_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT student_nicknames_shape CHECK (
    nickname = btrim(nickname) AND char_length(nickname) BETWEEN 1 AND 40 AND nickname !~ '[\r\n\t]'
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS student_nicknames_one_each ON public.student_nicknames (student_id, lower(nickname));

CREATE OR REPLACE FUNCTION public.can_manage_student_nicknames(_student_id uuid, _uid uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT _uid IS NOT NULL AND (
    public.has_role(_uid, 'admin'::app_role)
    OR EXISTS (
      SELECT 1 FROM public.enrollments e
      WHERE e.student_id = _student_id
        AND (e.end_date IS NULL OR e.end_date >= CURRENT_DATE)
        AND public.is_teacher_of_class(_uid, e.class_id)
    )
  )
$$;
REVOKE EXECUTE ON FUNCTION public.can_manage_student_nicknames(uuid, uuid) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.can_manage_student_nicknames(uuid, uuid) TO authenticated, service_role;

ALTER TABLE public.student_nicknames ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Nicknames: staff of the child read" ON public.student_nicknames;
CREATE POLICY "Nicknames: staff of the child read" ON public.student_nicknames
  FOR SELECT TO authenticated USING (public.can_manage_student_nicknames(student_id, auth.uid()));

DROP POLICY IF EXISTS "Nicknames: staff of the child add" ON public.student_nicknames;
CREATE POLICY "Nicknames: staff of the child add" ON public.student_nicknames
  FOR INSERT TO authenticated WITH CHECK (
    public.can_manage_student_nicknames(student_id, auth.uid()) AND added_by = auth.uid()
  );

DROP POLICY IF EXISTS "Nicknames: staff of the child remove" ON public.student_nicknames;
CREATE POLICY "Nicknames: staff of the child remove" ON public.student_nicknames
  FOR DELETE TO authenticated USING (public.can_manage_student_nicknames(student_id, auth.uid()));

-- No UPDATE: a wrong nickname is removed and the right one added.
REVOKE ALL ON public.student_nicknames FROM anon, public;
GRANT SELECT, INSERT, DELETE ON public.student_nicknames TO authenticated;
GRANT ALL ON public.student_nicknames TO service_role;
