-- A backup for each class highlight clip, shown by the reception TV when the
-- clip itself will not play (owner, 10 Dec 2026: "if a video doesn't play ...
-- find a nice thumbnail from the video, hold it still and use nice audio
-- animation and subtitles ... then also play the audio").
--
-- The lesson monitor server makes it between lessons
-- (scripts/lesson-monitor/highlight_backup.py) as the job account (admin):
-- a still picture and the cleaned sound in the clip's own bucket under
-- <class>/backup/<clip>/, and on the row:
--   backup        {v, poster, audio, bg, level, lines, secs, poster_at, portrait}
--   backup_state  null (not made) | working | ready | failed
--   backup_at     when the state last changed (a claim older than an hour is taken again)
--   backup_error  a short code when it failed
-- Only an admin updates class_highlights (existing policy), so nothing new opens.
BEGIN;

ALTER TABLE public.class_highlights
  ADD COLUMN IF NOT EXISTS backup       jsonb NULL,
  ADD COLUMN IF NOT EXISTS backup_state text  NULL,
  ADD COLUMN IF NOT EXISTS backup_at    timestamptz NULL,
  ADD COLUMN IF NOT EXISTS backup_error text  NULL;

ALTER TABLE public.class_highlights DROP CONSTRAINT IF EXISTS class_highlights_backup_state_check;
ALTER TABLE public.class_highlights ADD CONSTRAINT class_highlights_backup_state_check
  CHECK (backup_state IS NULL OR backup_state IN ('working', 'ready', 'failed'));
ALTER TABLE public.class_highlights DROP CONSTRAINT IF EXISTS class_highlights_backup_size_check;
ALTER TABLE public.class_highlights ADD CONSTRAINT class_highlights_backup_size_check
  CHECK (backup IS NULL OR pg_column_size(backup) <= 262144);

CREATE INDEX IF NOT EXISTS idx_class_highlights_backup_todo
  ON public.class_highlights (approved_at DESC) WHERE status = 'approved' AND backup_state IS DISTINCT FROM 'ready';

-- The still and the sound live beside the clip: the bucket takes them too.
UPDATE storage.buckets
   SET allowed_mime_types = ARRAY['video/mp4', 'video/quicktime', 'video/webm', 'image/jpeg', 'audio/mp4']
 WHERE id = 'class-highlights';

-- May the clip's sound go to the transcription engine for subtitles? The
-- lesson monitor's own rule for the clip's class (class switched on, every
-- child with consent), not a second copy of it. 'ok' or why not. Admin only.
CREATE OR REPLACE FUNCTION public.class_highlight_backup_may_transcribe(p_highlight uuid)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE h public.class_highlights%ROWTYPE; v_day date; v_missing integer;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'Admins only' USING ERRCODE = 'insufficient_privilege';
  END IF;
  SELECT * INTO h FROM public.class_highlights WHERE id = p_highlight;
  IF NOT FOUND OR h.status <> 'approved' THEN RETURN 'gone'; END IF;
  SELECT s.date INTO v_day FROM public.sessions s WHERE s.id = h.session_id;
  v_day := coalesce(v_day, (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date);
  IF NOT public.lesson_monitor__class_on(h.class_id, v_day) THEN RETURN 'class_off'; END IF;
  v_missing := public.lesson_monitor__children_without_consent(h.class_id, v_day);
  IF v_missing IS NULL OR v_missing > 0 THEN RETURN 'consent_missing'; END IF;
  RETURN 'ok';
END;
$$;
REVOKE ALL ON FUNCTION public.class_highlight_backup_may_transcribe(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.class_highlight_backup_may_transcribe(uuid) TO authenticated;

COMMIT;
