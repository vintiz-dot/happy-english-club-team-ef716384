-- Lark mics: an import nobody has touched for 15 minutes is handed to the next teacher, admin or lesson server
-- that carries it on, instead of refusing "Someone else is adding transmitter N to this lesson" for ever.
--
-- Jupiter 8 Dec 2026 mic 4: the lesson server began the track signed in as one account; the database restart
-- signed it out and it was signed in again as another (an admin). From then on recorder_lark_begin refused it,
-- and the whole-file upload row went to 'failed' with nothing anyone could press to fix it.
--
-- The rule, in recorder_lark_begin only: when the track is still importing, its importer is someone else and
-- import_updated_at is older than 15 minutes (begin, chunk and confirm all move it, so a live import is never
-- taken), the caller (already checked: a teacher of this lesson or an admin, consent current, the same files)
-- becomes the importer. Its parts that were never confirmed in storage move with it (registered_by), so it can
-- store and confirm them; confirmed parts stay as they are (finish counts them whoever sent them). The handover is
-- written to the audit log (a 'mic_import_started' entry with handed_over_from, so the log's action list is unchanged). Everything else in the function is unchanged from what
-- is installed (20261209010000: transmitters 1 to 8, recorder__mic_target_ok).
--
-- Then the whole-file rows that failed only for this reason go back to 'uploaded', so the lesson server makes
-- them again by itself (Jupiter 8 Dec mic 4 is one).

CREATE OR REPLACE FUNCTION public.recorder_lark_begin(
  p_recording uuid, p_transmitter integer, p_duration_ms bigint, p_source jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_now timestamptz := now();
  v_rec public.class_recordings%ROWTYPE;
  v_set public.recorder_settings%ROWTYPE;
  v_switch public.class_recording_settings%ROWTYPE;
  v_track text;
  v_old public.class_recording_tracks%ROWTYPE;
  v_lesson_ms bigint;
  v_missing integer;
  v_done jsonb;
  v_moved integer;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'A transmitter is added by a signed-in teacher or admin' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_transmitter IS NULL OR p_transmitter NOT BETWEEN 1 AND 8 THEN
    RAISE EXCEPTION 'The transmitter is number 1 to 8 (the sticker on it)';
  END IF;
  v_track := 'mic' || p_transmitter::text;
  SELECT * INTO v_rec FROM public.class_recordings WHERE id = p_recording FOR SHARE;
  IF NOT FOUND OR NOT public.recorder__may_record(v_uid, v_rec.armed_session_id, v_rec.class_id) THEN
    RAISE EXCEPTION 'Only a teacher of this lesson or an admin can add its microphones' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF NOT public.recorder__mic_target_ok(v_rec.id) THEN
    RAISE EXCEPTION 'The lesson''s recording is % : microphones are added to a complete recording whose audio is still kept', v_rec.status;
  END IF;
  IF v_rec.deletion_requested_at IS NOT NULL THEN
    RAISE EXCEPTION 'Someone asked for this recording to be deleted: nothing more is added to it';
  END IF;

  SELECT * INTO v_set FROM public.recorder_settings WHERE id = 1;
  SELECT * INTO v_switch FROM public.class_recording_settings WHERE class_id = v_rec.class_id FOR SHARE;
  IF NOT FOUND OR v_switch.recording_enabled IS NOT TRUE
     OR v_switch.consent_wording_version IS DISTINCT FROM v_set.consent_wording_version THEN
    RAISE EXCEPTION 'Recording is switched off for this class (or its consent is not current): nothing is added'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  v_missing := public.recorder__children_without_consent(v_rec.class_id, v_rec.session_date);
  IF v_missing IS NULL OR v_missing > 0 THEN
    RAISE EXCEPTION '% child(ren) enrolled that day have no recording consent on record', COALESCE(v_missing, -1)
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  v_lesson_ms := floor(extract(epoch FROM (v_rec.scheduled_end - v_rec.scheduled_start)) * 1000)::bigint;
  IF p_duration_ms IS NULL OR p_duration_ms < 60000 OR p_duration_ms > v_lesson_ms + 90 * 60000 THEN
    RAISE EXCEPTION 'Transmitter % holds % min of audio; this lesson is % min: these files are not this lesson',
      p_transmitter, COALESCE(p_duration_ms / 60000, 0), v_lesson_ms / 60000;
  END IF;
  IF p_duration_ms * 4 < v_lesson_ms THEN
    RAISE EXCEPTION 'Transmitter % holds only % min of a % min lesson: these files are not the whole lesson',
      p_transmitter, p_duration_ms / 60000, v_lesson_ms / 60000;
  END IF;
  IF p_source IS NULL OR jsonb_typeof(p_source) <> 'object' OR jsonb_typeof(p_source -> 'files') <> 'array'
     OR jsonb_array_length(p_source -> 'files') NOT BETWEEN 1 AND 50 OR pg_column_size(p_source) > 65536 THEN
    RAISE EXCEPTION 'Describe the transmitter''s files (1 to 50 of them)';
  END IF;

  SELECT * INTO v_old FROM public.class_recording_tracks WHERE recording_id = p_recording AND track = v_track FOR UPDATE;
  IF FOUND THEN
    IF v_old.import_state = 'complete' THEN
      RAISE EXCEPTION 'Transmitter % is already added to this lesson', p_transmitter;
    END IF;
    IF v_old.expected_ms IS DISTINCT FROM p_duration_ms
       OR (SELECT array_agg(f ->> 'name' || '|' || (f ->> 'bytes') ORDER BY o) FROM jsonb_array_elements(v_old.source -> 'files') WITH ORDINALITY AS x(f, o))
          IS DISTINCT FROM
          (SELECT array_agg(f ->> 'name' || '|' || (f ->> 'bytes') ORDER BY o) FROM jsonb_array_elements(p_source -> 'files') WITH ORDINALITY AS x(f, o)) THEN
      IF v_old.import_by IS DISTINCT FROM v_uid THEN
        RAISE EXCEPTION 'Someone else is adding transmitter % to this lesson', p_transmitter;
      END IF;
      RAISE EXCEPTION 'Transmitter % is being added from other files: carry on with those, or ask an admin', p_transmitter;
    END IF;
    IF v_old.import_by IS DISTINCT FROM v_uid THEN
      IF v_old.import_updated_at IS NOT NULL AND v_old.import_updated_at > v_now - interval '15 minutes' THEN
        RAISE EXCEPTION 'Someone else is adding transmitter % to this lesson', p_transmitter;
      END IF;
      -- Nobody has moved it for 15 minutes: the caller carries it on.
      UPDATE public.class_recording_chunks SET registered_by = v_uid
       WHERE recording_id = p_recording AND track = v_track AND confirmed_at IS NULL;
      GET DIAGNOSTICS v_moved = ROW_COUNT;
      UPDATE public.class_recording_tracks SET import_by = v_uid WHERE recording_id = p_recording AND track = v_track;
      PERFORM public.recorder__audit('mic_import_started', v_rec.class_id, v_rec.session_id, p_recording, NULL,
        jsonb_build_object('track', v_track, 'handed_over_from', v_old.import_by, 'idle_since', v_old.import_updated_at,
                           'unconfirmed_parts', v_moved));
    END IF;
    UPDATE public.class_recording_tracks SET import_updated_at = v_now WHERE recording_id = p_recording AND track = v_track;
    SELECT COALESCE(jsonb_agg(jsonb_build_object('seq', c.seq, 'sha256', c.sha256, 'byte_size', c.byte_size,
                                                 'confirmed', c.confirmed_at IS NOT NULL) ORDER BY c.seq), '[]'::jsonb)
      INTO v_done FROM public.class_recording_chunks c WHERE c.recording_id = p_recording AND c.track = v_track;
    RETURN jsonb_build_object('recording_id', p_recording, 'track', v_track, 'resumed', true, 'chunk_ms', 240000,
                              'chunks', v_done);
  END IF;

  INSERT INTO public.class_recording_tracks (recording_id, track, sample_rate, channel_count, codec, applied_settings,
                                             source, import_state, import_by, import_started_at, import_updated_at, expected_ms)
  VALUES (p_recording, v_track, 16000, 1, 'flac', jsonb_build_object('lark', true),
          p_source, 'importing', v_uid, v_now, v_now, p_duration_ms);
  PERFORM public.recorder__audit('mic_import_started', v_rec.class_id, v_rec.session_id, p_recording, NULL,
    jsonb_build_object('track', v_track, 'duration_ms', p_duration_ms,
                       'files', (SELECT jsonb_agg(f ->> 'name') FROM jsonb_array_elements(p_source -> 'files') f)));
  RETURN jsonb_build_object('recording_id', p_recording, 'track', v_track, 'resumed', false, 'chunk_ms', 240000,
                            'chunks', '[]'::jsonb);
END;
$$;
REVOKE ALL ON FUNCTION public.recorder_lark_begin(uuid, integer, bigint, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.recorder_lark_begin(uuid, integer, bigint, jsonb) TO authenticated;

-- Whole-file rows refused only because another account had begun the track: made again by the lesson server.
DO $$
BEGIN
  IF to_regclass('public.lark_raw_uploads') IS NOT NULL THEN
    UPDATE public.lark_raw_uploads
       SET state = 'uploaded', error = NULL, processed_at = NULL, updated_at = now()
     WHERE state = 'failed' AND error LIKE '%Someone else is adding transmitter%';
  END IF;
END;
$$;
