-- Who a journal may be opened for (2 Jan 2027).
--
-- A journal about a child: that child, or staff of a class the child is in. A journal shared with a teacher: a child or
-- family names their own child; staff may leave the child out, and a child they name is in a class of theirs. Admins as
-- before. After it is made, a journal keeps its kind, its child, its class and its owner.
--
-- Safe to run twice. Changes no existing row.

-- A shared journal could not name a child at all until now.
ALTER TABLE public.journals DROP CONSTRAINT IF EXISTS journal_type_check;
ALTER TABLE public.journals ADD CONSTRAINT journal_type_check CHECK (
  (type = 'personal' AND student_id IS NULL AND class_id IS NULL) OR
  (type = 'student' AND student_id IS NOT NULL AND class_id IS NULL) OR
  (type = 'class' AND class_id IS NOT NULL AND student_id IS NULL) OR
  (type = 'collab_student_teacher' AND class_id IS NULL)
);

DROP POLICY IF EXISTS "student_journal_insert" ON public.journals;
CREATE POLICY "student_journal_insert" ON public.journals
FOR INSERT TO authenticated
WITH CHECK (
  type = 'student'
  AND owner_user_id = auth.uid()
  AND (
    student_id IN (SELECT id FROM public.students WHERE linked_user_id = auth.uid())
    OR public.can_manage_student_nicknames(student_id, auth.uid()) -- an admin, or staff of a class the child is in
  )
);

DROP POLICY IF EXISTS "collab_journal_insert" ON public.journals;
CREATE POLICY "collab_journal_insert" ON public.journals
FOR INSERT TO authenticated
WITH CHECK (
  type = 'collab_student_teacher'
  AND owner_user_id = auth.uid()
  AND (
    public.can_view_student(student_id, auth.uid())
    OR public.can_manage_student_nicknames(student_id, auth.uid())
    OR (student_id IS NULL AND (public.has_role(auth.uid(), 'teacher'::public.app_role) OR public.has_role(auth.uid(), 'admin'::public.app_role)))
  )
);

CREATE OR REPLACE FUNCTION public.journals__stay()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
BEGIN
  -- the service role and the database's own work
  IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin'::public.app_role) THEN RETURN NEW; END IF;
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.type IS DISTINCT FROM OLD.type OR NEW.student_id IS DISTINCT FROM OLD.student_id
     OR NEW.class_id IS DISTINCT FROM OLD.class_id OR NEW.owner_user_id IS DISTINCT FROM OLD.owner_user_id THEN
    RAISE EXCEPTION 'A journal keeps its kind, its child, its class and its owner' USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN NEW;
END $f$;
REVOKE ALL ON FUNCTION public.journals__stay() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS journals_stay ON public.journals;
CREATE TRIGGER journals_stay BEFORE UPDATE ON public.journals
  FOR EACH ROW EXECUTE FUNCTION public.journals__stay();
