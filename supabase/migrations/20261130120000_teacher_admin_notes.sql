-- Private admin notes about a teacher (owner, 29 Nov 2026): the "Files & notes" tab had a Save button with no table behind it.
-- Admin only, one row per teacher. Paste into the Supabase SQL editor. Idempotent.
CREATE TABLE IF NOT EXISTS public.teacher_admin_notes (
  teacher_id uuid PRIMARY KEY REFERENCES public.teachers(id) ON DELETE CASCADE,
  notes text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid
);
ALTER TABLE public.teacher_admin_notes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "admins manage teacher notes" ON public.teacher_admin_notes;
CREATE POLICY "admins manage teacher notes" ON public.teacher_admin_notes
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.teacher_admin_notes TO authenticated;
GRANT ALL ON public.teacher_admin_notes TO service_role;
