-- The class recorder records on the laptop first (owner, 8 Dec 2026, Jupiter).
--
-- Why: on 8 Dec 2026 the database froze from 19:18 to 19:39 (the free Nano server ran out of
-- memory). Jupiter (19:30-21:00) could not be armed, because arming needed the server's answer
-- before a single sample was kept, and the first 67 minutes were never recorded. From now on the
-- laptop chooses the recording's id and records at lesson time whatever the server says; the row
-- is made with that id as soon as the server answers (the normal insert, which already accepts a
-- client id), and the audio before the server's start is stated as pre_start_ms, as before.
--
-- What this file adds is the one case the normal path cannot take: the server answered only
-- AFTER the lesson (the insert says "Too late", the start says "The lesson window is over").
-- recorder_late_begin lets the lesson's own teacher send that audio afterwards, as the admin
-- import does (20261125090000), with the same checks as recording in the app:
--   * the caller may record this lesson (recorder__may_record), signed in, never the service role;
--   * the lesson is real, not cancelled, has a time, and ended at most 7 days ago;
--   * recording is switched on for the class, confirmed under the current wording, and every
--     child enrolled that day has recording consent;
--   * the audio lies within the lesson's recording time (pre-roll to grace, plus 10 minutes),
--     is at most 4 hours long and does not end in the future.
-- The row gets the laptop's id, status 'uploading' (already stopped), imported_at and a note:
-- like every import it is NEVER evidence that the lesson ran. Its tracks are described here.
-- The laptop then registers, uploads and confirms its chunks and finishes with its manifest
-- through the recorder's normal functions and trigger, unchanged.
-- A row the caller armed earlier with that id (the server answered the arm, never the start) is
-- taken up instead of a new one: the update trigger lets this function's own write through,
-- flagged transaction-locally as recorder.server_write = 'import:<that recording>' (an API
-- caller cannot set it), for an ARMED row only. Patched in the installed function text at one
-- marker, found exactly once, as 20261125090000 did.
--
-- Applied automatically on merge (deploy workflow). Idempotent.

BEGIN;

DO $pre$
BEGIN
  IF to_regprocedure('public.recorder__recording_before_update()') IS NULL
     OR to_regprocedure('public.recorder__may_record(uuid,uuid,uuid)') IS NULL
     OR to_regprocedure('public.recorder__children_without_consent(uuid,date)') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install: the class recorder (20261112100000) is not installed';
  END IF;
  IF to_regprocedure('public.recorder_import_begin(uuid,timestamptz,bigint,text,text)') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install: the recording import (20261125090000) is not installed';
  END IF;
END
$pre$;

-- ================================================================ 1. the update trigger
DO $patch$
DECLARE
  v_upd text := pg_get_functiondef('public.recorder__recording_before_update()'::regprocedure);
  v_old text := 'IF v_flag = ''import:'' || OLD.id::text AND OLD.imported_at IS NOT NULL AND NEW.id = OLD.id THEN';
  v_new text := 'IF v_flag = ''import:'' || OLD.id::text AND (OLD.imported_at IS NOT NULL OR (OLD.status = ''armed'' AND NEW.imported_at IS NOT NULL)) AND NEW.id = OLD.id THEN';
BEGIN
  IF position(v_new IN v_upd) > 0 THEN
    NULL;   -- installed already
  ELSIF (length(v_upd) - length(replace(v_upd, v_old, ''))) / length(v_old) <> 1 THEN
    RAISE EXCEPTION 'Refusing to install: the recording update trigger is not the one this file was written against';
  ELSE
    EXECUTE replace(v_upd, v_old, v_new);
  END IF;
END
$patch$;

-- ================================================================ 2. the late send
CREATE OR REPLACE FUNCTION public.recorder_late_begin(
  p_recording uuid, p_session uuid, p_format text, p_chunk_ms integer,
  p_started_at timestamptz, p_duration_ms bigint, p_tracks jsonb,
  p_device_profile uuid DEFAULT NULL, p_client_info jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_now timestamptz := now();
  v_set public.recorder_settings%ROWTYPE;
  v_sess record;
  v_switch public.class_recording_settings%ROWTYPE;
  v_missing integer;
  v_start timestamptz;
  v_end timestamptz;
  v_opens timestamptz;
  v_closes timestamptz;
  v_file_end timestamptz;
  v_old public.class_recordings%ROWTYPE;
  v_t jsonb;
  v_note text := 'recorded on the laptop while the school server did not answer; sent after the lesson';
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in first: audio is sent by the teacher who recorded it' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_recording IS NULL OR p_session IS NULL OR p_started_at IS NULL OR p_duration_ms IS NULL THEN
    RAISE EXCEPTION 'Say which recording, which lesson, when the audio started and how long it is';
  END IF;
  IF p_format IS NULL OR p_format NOT IN ('flac', 'pcm-wav') THEN
    RAISE EXCEPTION 'Only FLAC or WAV audio recorded on the laptop can be sent late';
  END IF;
  IF p_duration_ms <= 0 OR p_duration_ms > 4 * 3600000 THEN
    RAISE EXCEPTION 'A lesson recording is at most 4 hours long (this one is % s)', p_duration_ms / 1000;
  END IF;

  SELECT * INTO v_set FROM public.recorder_settings WHERE id = 1;
  IF NOT FOUND OR v_set.consent_wording_version IS NULL THEN
    RAISE EXCEPTION 'Recorder settings are missing: recording is refused';
  END IF;
  SELECT s.id, s.class_id, s.date, s.start_time, s.end_time, s.status
    INTO v_sess FROM public.sessions s WHERE s.id = p_session FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'No such session'; END IF;
  IF v_sess.status = 'Canceled'::public.session_status THEN
    RAISE EXCEPTION 'This lesson is cancelled: it cannot be recorded';
  END IF;
  IF v_sess.date IS NULL OR v_sess.start_time IS NULL OR v_sess.end_time IS NULL THEN
    RAISE EXCEPTION 'This lesson has no time: it cannot be recorded';
  END IF;
  v_start := (v_sess.date + v_sess.start_time) AT TIME ZONE 'Asia/Ho_Chi_Minh';
  v_end := (v_sess.date + v_sess.end_time) AT TIME ZONE 'Asia/Ho_Chi_Minh';
  IF v_end <= v_start THEN v_end := v_end + INTERVAL '1 day'; END IF;
  v_opens := v_start - make_interval(mins => v_set.pre_roll_minutes);
  v_closes := v_end + make_interval(mins => v_set.grace_minutes);

  IF NOT public.recorder__may_record(v_uid, v_sess.id, v_sess.class_id) THEN
    RAISE EXCEPTION 'Only a teacher of this class can record it' USING ERRCODE = 'insufficient_privilege';
  END IF;
  SELECT * INTO v_switch FROM public.class_recording_settings WHERE class_id = v_sess.class_id FOR SHARE;
  IF NOT FOUND OR v_switch.recording_enabled IS NOT TRUE THEN
    RAISE EXCEPTION 'Recording is switched off for this class' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF v_switch.consent_confirmed_by IS NULL OR v_switch.consent_confirmed_at IS NULL
     OR v_switch.consent_wording_version IS DISTINCT FROM v_set.consent_wording_version THEN
    RAISE EXCEPTION 'Recording is refused: no parental consent confirmation under the current wording is on record for this class'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  v_missing := public.recorder__children_without_consent(v_sess.class_id, v_sess.date);
  IF v_missing IS NULL OR v_missing > 0 THEN
    RAISE EXCEPTION 'Recording is refused: % child(ren) in this class have no consent on record under wording %',
      COALESCE(v_missing, -1), v_set.consent_wording_version USING ERRCODE = 'insufficient_privilege';
  END IF;

  v_file_end := p_started_at + p_duration_ms * INTERVAL '1 millisecond';
  IF v_file_end > v_now + make_interval(secs => v_set.clock_tolerance_seconds) THEN
    RAISE EXCEPTION 'The audio cannot end in the future';
  END IF;
  IF p_started_at < v_opens - make_interval(secs => v_set.clock_tolerance_seconds)
     OR v_file_end > v_closes + INTERVAL '10 minutes' THEN
    RAISE EXCEPTION 'This audio (% to %) is not from the lesson''s recording time (% to %)', p_started_at, v_file_end, v_opens, v_closes;
  END IF;
  IF v_end + INTERVAL '7 days' < v_now THEN
    RAISE EXCEPTION 'This lesson ended more than 7 days ago: ask an admin to import the audio';
  END IF;

  SELECT * INTO v_old FROM public.class_recordings WHERE id = p_recording FOR UPDATE;
  IF FOUND THEN
    IF v_old.started_by IS DISTINCT FROM v_uid OR v_old.armed_session_id IS DISTINCT FROM v_sess.id THEN
      RAISE EXCEPTION 'Not your recording' USING ERRCODE = 'insufficient_privilege';
    END IF;
    IF v_old.imported_at IS NOT NULL AND v_old.status IN ('uploading', 'complete') THEN
      -- Sent already (an answer that was lost): carry on with it.
      RETURN jsonb_build_object('recording_id', v_old.id, 'resumed', true);
    END IF;
    IF v_old.status <> 'armed' THEN
      RAISE EXCEPTION 'This recording is % and takes no more audio', v_old.status;
    END IF;
    PERFORM set_config('recorder.server_write', 'import:' || p_recording::text, true);
    UPDATE public.class_recordings SET
      status = 'uploading', started_at = p_started_at, ended_at = v_file_end, stopped_by = v_uid, stop_reason = 'manual',
      pre_start_ms = 0, client_started_at = p_started_at, client_ended_at = v_file_end,
      capture_opens_at = LEAST(capture_opens_at, p_started_at), capture_closes_at = GREATEST(capture_closes_at, v_file_end),
      max_duration_ms = floor(extract(epoch FROM (GREATEST(capture_closes_at, v_file_end) - LEAST(capture_opens_at, p_started_at))) * 1000)::bigint,
      imported_at = v_now, import_note = v_note,
      client_info = COALESCE(client_info, '{}'::jsonb) || jsonb_build_object('sent_late', true)
    WHERE id = p_recording;
    PERFORM set_config('recorder.server_write', '', true);
  ELSE
    IF p_device_profile IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM public.recorder_device_profiles d WHERE d.id = p_device_profile AND d.user_id = v_uid) THEN
      p_device_profile := NULL;
    END IF;
    PERFORM set_config('recorder.server_write', 'import:' || p_recording::text, true);
    INSERT INTO public.class_recordings (
      id, class_id, session_id, armed_session_id, session_date, scheduled_start, scheduled_end,
      capture_opens_at, capture_closes_at, purpose, status, format, chunk_ms, max_duration_ms,
      min_bytes_per_sec, clock_tolerance_ms, late_after_ms, evidence_min_fraction, started_by,
      device_profile_id, client_info, armed_at, started_at, ended_at, client_started_at, client_ended_at,
      stopped_by, stop_reason, pre_start_ms, delete_after, created_at, updated_at, imported_at, import_note)
    VALUES (
      p_recording, v_sess.class_id, v_sess.id, v_sess.id, v_sess.date, v_start, v_end,
      LEAST(v_opens, p_started_at), GREATEST(v_closes, v_file_end), 'lesson', 'uploading', p_format,
      LEAST(60000, GREATEST(10000, COALESCE(p_chunk_ms, 30000))),
      floor(extract(epoch FROM (GREATEST(v_closes, v_file_end) - LEAST(v_opens, p_started_at))) * 1000)::bigint,
      CASE p_format WHEN 'flac' THEN v_set.min_bytes_per_sec_flac ELSE v_set.min_bytes_per_sec_wav END,
      v_set.clock_tolerance_seconds * 1000, v_set.late_after_minutes * 60000, v_set.evidence_min_fraction, v_uid,
      p_device_profile, COALESCE(p_client_info, '{}'::jsonb) || jsonb_build_object('sent_late', true),
      v_now, p_started_at, v_file_end, p_started_at, v_file_end, v_uid, 'manual', 0,
      v_end + make_interval(days => v_set.retention_days), v_now, v_now, v_now, v_note);
    PERFORM set_config('recorder.server_write', '', true);
  END IF;

  FOR v_t IN SELECT * FROM jsonb_array_elements(COALESCE(p_tracks, '[]'::jsonb)) LOOP
    IF v_t ->> 'track' NOT IN ('teacher', 'room') THEN
      RAISE EXCEPTION 'The track is teacher or room';
    END IF;
    INSERT INTO public.class_recording_tracks (recording_id, track, device_label, device_hash, sample_rate, channel_count, codec, applied_settings)
    VALUES (p_recording, v_t ->> 'track', v_t ->> 'device_label', v_t ->> 'device_hash',
            COALESCE((v_t ->> 'sample_rate')::int, 16000), 1,
            CASE p_format WHEN 'flac' THEN 'flac' ELSE 'pcm_s16le' END, jsonb_build_object('sent_late', true))
    ON CONFLICT (recording_id, track) DO NOTHING;
  END LOOP;

  PERFORM public.recorder__audit('imported', v_sess.class_id, v_sess.id, p_recording, NULL,
    jsonb_build_object('sent_late', true, 'audio_started_at', p_started_at, 'audio_ended_at', v_file_end, 'note', v_note));
  RETURN jsonb_build_object('recording_id', p_recording, 'resumed', false);
END;
$$;

REVOKE ALL ON FUNCTION public.recorder_late_begin(uuid, uuid, text, integer, timestamptz, bigint, jsonb, uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.recorder_late_begin(uuid, uuid, text, integer, timestamptz, bigint, jsonb, uuid, jsonb) TO authenticated;

DO $post$
BEGIN
  IF pg_get_functiondef('public.recorder__recording_before_update()'::regprocedure) NOT LIKE '%OLD.status = ''armed'' AND NEW.imported_at IS NOT NULL%' THEN
    RAISE EXCEPTION 'The recording update trigger was not patched as expected: nothing installed';
  END IF;
END
$post$;

COMMIT;
