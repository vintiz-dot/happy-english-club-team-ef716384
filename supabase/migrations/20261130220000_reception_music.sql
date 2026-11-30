-- Reception TV background music (owner, 30 Nov 2026).
--
-- Kids' music plays in reception whenever no lesson is running. The songs are
-- files in the public reception-video bucket under music/ (name = "title --
-- artist -- licence.ext", read by reception-music); this migration lets an
-- admin upload MP3 and M4A there and adds the on/off switch and the volume.
-- Until it is pasted, songs uploaded as video/mp4 (AAC in MP4) still play,
-- music is on and the volume is 35 %.

BEGIN;

ALTER TABLE public.reception_settings
  ADD COLUMN IF NOT EXISTS music_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS music_volume  integer NOT NULL DEFAULT 35;
ALTER TABLE public.reception_settings DROP CONSTRAINT IF EXISTS reception_settings_music_volume_check;
ALTER TABLE public.reception_settings ADD CONSTRAINT reception_settings_music_volume_check
  CHECK (music_volume BETWEEN 0 AND 100);

-- Audio types next to the video ones already allowed (kept whatever they are now).
UPDATE storage.buckets
   SET allowed_mime_types = ARRAY(
         SELECT DISTINCT t FROM unnest(
           coalesce(allowed_mime_types, ARRAY['video/mp4', 'video/quicktime', 'video/webm'])
           || ARRAY['audio/mpeg', 'audio/mp3', 'audio/mp4', 'audio/x-m4a', 'audio/aac']) AS t
         ORDER BY t)
 WHERE id = 'reception-video';

-- Removing a song from Admin > Reception: Storage deletes only rows the caller
-- can also SELECT, and the bucket had no SELECT policy (its files are public
-- by URL), so an admin's delete removed nothing. Admins only, this bucket only.
DROP POLICY IF EXISTS reception_video_select_admin ON storage.objects;
CREATE POLICY reception_video_select_admin ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'reception-video' AND public.has_role(auth.uid(), 'admin'::public.app_role));

COMMIT;
