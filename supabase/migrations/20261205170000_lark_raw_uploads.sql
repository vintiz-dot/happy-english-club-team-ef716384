-- Lark mics: the laptop sends the transmitters' raw files whole; the server makes the mic track (owner, 5 Dec 2026:
-- "upload everything immediately to cloud ... then do the checks remotely").
--
-- Before: the laptop read each transmitter's 32-bit float WAVs, made 4-minute 16 kHz FLAC parts, and registered,
-- uploaded, read back and confirmed each part (recorder_lark_begin / _chunk / _confirm / _finish). Now:
--   1. the laptop calls lark_raw_begin (one row per lesson and transmitter, with the files and how they lie on the
--      timeline, laid out on the laptop as before), and uploads each file as it is into the R2 bucket `lark-raw`
--      (multipart, through the hec-files Worker), path {recording}/{transmitter}/{file name};
--   2. lark_raw_uploaded marks the row 'uploaded' once every file is in;
--   3. the lesson monitor (Oracle VM, lark_raw.py, signed in as an admin) claims the row (lark_raw_claim), makes the
--      FLAC parts and adds them through the SAME recorder_lark_* functions as an admin, so every server check stays
--      as it was (consent, the lesson's length, byte counts, recorder_lark_finish), then lark_raw_done;
--   4. the raw files are deleted once the track is complete (the uploader or an admin may delete them).
-- Nothing else changes. Safe to run twice.

BEGIN;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('lark-raw', 'lark-raw', false, 4294967296, ARRAY['audio/wav', 'audio/x-wav', 'application/octet-stream'])
ON CONFLICT (id) DO UPDATE SET file_size_limit = EXCLUDED.file_size_limit, allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE TABLE IF NOT EXISTS public.lark_raw_uploads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recording_id uuid NOT NULL REFERENCES public.class_recordings(id) ON DELETE CASCADE,
  transmitter integer NOT NULL CHECK (transmitter BETWEEN 1 AND 4),
  uploaded_by uuid NOT NULL,
  duration_ms bigint NOT NULL,
  source jsonb NOT NULL,          -- what recorder_lark_begin takes (sourceForServer on the laptop)
  layout jsonb NOT NULL,          -- the encode plan: files (path, offsetFrames, frames, dataOffset, ...), rates
  state text NOT NULL DEFAULT 'uploading' CHECK (state IN ('uploading', 'uploaded', 'processing', 'done', 'failed')),
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  uploaded_at timestamptz,
  processed_at timestamptz,
  UNIQUE (recording_id, transmitter)
);
ALTER TABLE public.lark_raw_uploads ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS lark_raw_uploads_select ON public.lark_raw_uploads;
CREATE POLICY lark_raw_uploads_select ON public.lark_raw_uploads FOR SELECT TO authenticated
  USING (uploaded_by = auth.uid() OR COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false));
-- Writes go through the functions below; RLS has no write policy, so a
-- direct insert/update/delete is refused even with these grants.
GRANT SELECT, INSERT, UPDATE, DELETE ON public.lark_raw_uploads TO authenticated;
GRANT ALL ON public.lark_raw_uploads TO service_role;

CREATE OR REPLACE FUNCTION public.lark_raw__admin() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $f$
  SELECT auth.uid() IS NOT NULL AND COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false);
$f$;
REVOKE ALL ON FUNCTION public.lark_raw__admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lark_raw__admin() TO authenticated;

-- Start (or carry on) sending one transmitter's raw files for a lesson. Returns the row.
CREATE OR REPLACE FUNCTION public.lark_raw_begin(
  p_recording uuid, p_transmitter integer, p_duration_ms bigint, p_source jsonb, p_layout jsonb)
RETURNS public.lark_raw_uploads
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public SET row_security = off AS $f$
DECLARE
  v_uid uuid := auth.uid();
  v_rec public.class_recordings%ROWTYPE;
  v_row public.lark_raw_uploads%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Please sign in again' USING ERRCODE = 'insufficient_privilege'; END IF;
  IF p_transmitter IS NULL OR p_transmitter NOT BETWEEN 1 AND 4 THEN
    RAISE EXCEPTION 'The transmitter is number 1, 2, 3 or 4 (the sticker on it)';
  END IF;
  SELECT * INTO v_rec FROM public.class_recordings WHERE id = p_recording;
  IF NOT FOUND OR NOT public.recorder__may_record(v_uid, v_rec.armed_session_id, v_rec.class_id) THEN
    RAISE EXCEPTION 'Only a teacher of this lesson or an admin can add its microphones' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF v_rec.audio_deleted_at IS NOT NULL OR v_rec.deletion_requested_at IS NOT NULL THEN
    RAISE EXCEPTION 'This recording''s audio is deleted, or its deletion was asked for: nothing more is added to it';
  END IF;
  IF EXISTS (SELECT 1 FROM public.class_recording_tracks t WHERE t.recording_id = p_recording
             AND t.track = 'mic' || p_transmitter AND t.import_state = 'complete') THEN
    RAISE EXCEPTION 'Transmitter % is already added to this lesson', p_transmitter;
  END IF;
  IF p_duration_ms IS NULL OR p_duration_ms < 60000 OR p_source IS NULL OR jsonb_typeof(p_source -> 'files') <> 'array'
     OR p_layout IS NULL OR jsonb_typeof(p_layout -> 'files') <> 'array'
     OR jsonb_array_length(p_layout -> 'files') NOT BETWEEN 1 AND 50
     OR pg_column_size(p_source) > 65536 OR pg_column_size(p_layout) > 65536 THEN
    RAISE EXCEPTION 'Describe the transmitter''s files (1 to 50 of them)';
  END IF;

  SELECT * INTO v_row FROM public.lark_raw_uploads WHERE recording_id = p_recording AND transmitter = p_transmitter FOR UPDATE;
  IF FOUND THEN
    -- Already sent whole (the transmitter plugged in again, the page reloaded): nothing to send again; the
    -- laptop reads the state and says so.
    IF v_row.state IN ('uploaded', 'processing', 'done') THEN RETURN v_row; END IF;
    IF v_row.uploaded_by <> v_uid AND v_row.state = 'uploading' AND v_row.updated_at > now() - interval '30 minutes' THEN
      RAISE EXCEPTION 'Someone else is sending transmitter % for this lesson', p_transmitter;
    END IF;
    UPDATE public.lark_raw_uploads SET uploaded_by = v_uid, duration_ms = p_duration_ms, source = p_source,
      layout = p_layout, state = 'uploading', error = NULL, updated_at = now(), uploaded_at = NULL
      WHERE id = v_row.id RETURNING * INTO v_row;
    RETURN v_row;
  END IF;
  INSERT INTO public.lark_raw_uploads (recording_id, transmitter, uploaded_by, duration_ms, source, layout)
  VALUES (p_recording, p_transmitter, v_uid, p_duration_ms, p_source, p_layout) RETURNING * INTO v_row;
  RETURN v_row;
END
$f$;
REVOKE ALL ON FUNCTION public.lark_raw_begin(uuid, integer, bigint, jsonb, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lark_raw_begin(uuid, integer, bigint, jsonb, jsonb) TO authenticated;

-- Every file is in R2: the server may start. Checked against file_objects (the Worker's record of each file).
CREATE OR REPLACE FUNCTION public.lark_raw_uploaded(p_id uuid)
RETURNS public.lark_raw_uploads
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public SET row_security = off AS $f$
DECLARE
  v_row public.lark_raw_uploads%ROWTYPE;
  v_missing integer;
BEGIN
  SELECT * INTO v_row FROM public.lark_raw_uploads WHERE id = p_id FOR UPDATE;
  IF NOT FOUND OR (v_row.uploaded_by <> auth.uid() AND NOT public.lark_raw__admin()) THEN
    RAISE EXCEPTION 'Not your upload' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF v_row.state <> 'uploading' THEN RETURN v_row; END IF;
  SELECT count(*) INTO v_missing FROM jsonb_array_elements(v_row.layout -> 'files') f
   WHERE NOT EXISTS (SELECT 1 FROM public.file_objects o WHERE o.bucket_id = 'lark-raw' AND o.path = f ->> 'path'
                     AND o.size_bytes = (f ->> 'bytes')::bigint);
  IF v_missing > 0 THEN
    RAISE EXCEPTION '% file(s) of transmitter % are not all on the server yet', v_missing, v_row.transmitter;
  END IF;
  UPDATE public.lark_raw_uploads SET state = 'uploaded', uploaded_at = now(), updated_at = now()
   WHERE id = p_id RETURNING * INTO v_row;
  RETURN v_row;
END
$f$;
REVOKE ALL ON FUNCTION public.lark_raw_uploaded(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lark_raw_uploaded(uuid) TO authenticated;

-- The lesson monitor (an admin) takes one uploaded row; a second run finds nothing to take.
CREATE OR REPLACE FUNCTION public.lark_raw_claim(p_id uuid)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public SET row_security = off AS $f$
BEGIN
  IF NOT public.lark_raw__admin() THEN RAISE EXCEPTION 'Admins only' USING ERRCODE = 'insufficient_privilege'; END IF;
  UPDATE public.lark_raw_uploads SET state = 'processing', updated_at = now(), error = NULL
   WHERE id = p_id AND (state = 'uploaded' OR (state = 'processing' AND updated_at < now() - interval '2 hours'));
  RETURN FOUND;
END
$f$;
REVOKE ALL ON FUNCTION public.lark_raw_claim(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lark_raw_claim(uuid) TO authenticated;

-- Done (p_error NULL) or failed (the reason, said on the teacher's panel); 'requeue' puts it back.
CREATE OR REPLACE FUNCTION public.lark_raw_done(p_id uuid, p_error text DEFAULT NULL, p_requeue boolean DEFAULT false)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public SET row_security = off AS $f$
BEGIN
  IF NOT public.lark_raw__admin() THEN RAISE EXCEPTION 'Admins only' USING ERRCODE = 'insufficient_privilege'; END IF;
  UPDATE public.lark_raw_uploads
     SET state = CASE WHEN p_requeue THEN 'uploaded' WHEN p_error IS NULL THEN 'done' ELSE 'failed' END,
         error = left(p_error, 500), processed_at = CASE WHEN p_requeue THEN NULL ELSE now() END, updated_at = now()
   WHERE id = p_id;
END
$f$;
REVOKE ALL ON FUNCTION public.lark_raw_done(uuid, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lark_raw_done(uuid, text, boolean) TO authenticated;

-- Storage rules for the bucket (the hec-files Worker asks file_access_can, which evaluates these).
-- {recording}/{transmitter}/{file}: written by the row's uploader while it is uploading; read and deleted by the
-- uploader or an admin.
CREATE OR REPLACE FUNCTION public.lark_raw_can(p_name text, p_op text)
RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public SET row_security = off AS $f$
DECLARE
  v_parts text[];
  v_rec uuid;
  v_tx integer;
BEGIN
  v_parts := string_to_array(p_name, '/');
  IF auth.uid() IS NULL OR array_length(v_parts, 1) <> 3 OR v_parts[2] !~ '^[1-4]$'
     OR v_parts[1] !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RETURN false;
  END IF;
  v_rec := v_parts[1]::uuid;
  v_tx := v_parts[2]::integer;
  IF p_op = 'write' THEN
    RETURN EXISTS (SELECT 1 FROM public.lark_raw_uploads u WHERE u.recording_id = v_rec AND u.transmitter = v_tx
                   AND u.uploaded_by = auth.uid() AND u.state = 'uploading'
                   AND EXISTS (SELECT 1 FROM jsonb_array_elements(u.layout -> 'files') f WHERE f ->> 'path' = p_name));
  END IF;
  RETURN public.lark_raw__admin() OR EXISTS (
    SELECT 1 FROM public.lark_raw_uploads u WHERE u.recording_id = v_rec AND u.transmitter = v_tx AND u.uploaded_by = auth.uid());
END
$f$;
REVOKE ALL ON FUNCTION public.lark_raw_can(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lark_raw_can(text, text) TO authenticated;

DROP POLICY IF EXISTS lark_raw_insert ON storage.objects;
CREATE POLICY lark_raw_insert ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'lark-raw' AND public.lark_raw_can(name, 'write'));
DROP POLICY IF EXISTS lark_raw_select ON storage.objects;
CREATE POLICY lark_raw_select ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'lark-raw' AND public.lark_raw_can(name, 'read'));
DROP POLICY IF EXISTS lark_raw_delete ON storage.objects;
CREATE POLICY lark_raw_delete ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'lark-raw' AND public.lark_raw_can(name, 'delete'));

COMMIT;
