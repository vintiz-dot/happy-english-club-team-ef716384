-- Generated audio files for Defend My Level listening questions.
--
-- Before: CatTestRunner spoke `audio_script` using window.speechSynthesis, so
-- every student heard a different browser/OS voice (or none at all on devices
-- without English voices). Now cefr-defense synthesizes each listening item's
-- script once into an MP3 stored in the private `defense-audio` bucket and
-- serves a short-lived signed URL only for the student's active question.
--
-- Storage access (evaluated by Storage and file_access_can):
--   read:  admin or teacher (staff previewing the question bank)
--   write: admin only (edge function writes via service_role)
--   students & families: no direct bucket access; cefr-defense signs only
--   the active_item's URL so no child can browse other questions in the bank.

BEGIN;
SET LOCAL lock_timeout = '5s';

DO $preflight$
BEGIN
  IF to_regclass('public.defense_items') IS NULL
     OR to_regprocedure('public.has_role(uuid, public.app_role)') IS NULL THEN
    RAISE EXCEPTION 'defense audio: needs defense_items (20261205150000) and has_role installed first';
  END IF;
END
$preflight$;

ALTER TABLE public.defense_items
  ADD COLUMN IF NOT EXISTS audio_path text,
  ADD COLUMN IF NOT EXISTS audio_hash text,
  ADD COLUMN IF NOT EXISTS audio_generated_at timestamptz;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('defense-audio', 'defense-audio', false, 10485760, ARRAY['audio/mpeg'])
ON CONFLICT (id) DO UPDATE
  SET public = false,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS defense_audio_staff_read ON storage.objects;
CREATE POLICY defense_audio_staff_read ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'defense-audio'
         AND (public.has_role(auth.uid(), 'admin'::public.app_role)
              OR public.has_role(auth.uid(), 'teacher'::public.app_role)));

DROP POLICY IF EXISTS defense_audio_admin_all ON storage.objects;
CREATE POLICY defense_audio_admin_all ON storage.objects
  FOR ALL TO authenticated
  USING (bucket_id = 'defense-audio' AND public.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (bucket_id = 'defense-audio' AND public.has_role(auth.uid(), 'admin'::public.app_role));

DO $postflight$
DECLARE
  _odd text;
BEGIN
  SELECT string_agg(policyname, ', ') INTO _odd
    FROM pg_policies
   WHERE schemaname = 'storage' AND tablename = 'objects'
     AND policyname NOT IN ('defense_audio_staff_read', 'defense_audio_admin_all')
     AND (coalesce(qual, '') LIKE '%defense-audio%' OR coalesce(with_check, '') LIKE '%defense-audio%');
  IF _odd IS NOT NULL THEN
    RAISE EXCEPTION 'defense audio: other storage policies name the bucket (%); they would widen who may read it', _odd;
  END IF;
END
$postflight$;

COMMIT;
