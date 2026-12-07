-- Cut a finished Lark mic track short (owner, 7 Dec 2026: "yes" to moving Mars's hour out of Venus mic 4).
--
-- On 7 Dec transmitter 4 recorded Venus AND Mars in one go and all of it became Venus's mic4 track (2 h 31 min).
-- scripts/lesson-monitor/split_lark_track.py first adds the Mars part to Mars as an ordinary mic import
-- (recorder_lark_begin / _chunk / _confirm / _finish), then calls this to end the Venus track where Mars begins:
--
--   * admin only, a complete mic track, and only shorter (at least 1 minute kept);
--   * chunk rows after the cut are removed; the chunk the cut falls in is replaced by a NEW row for the part
--     before the cut, at path .../micN/9NNNNN.flac (the old object cannot be overwritten, and this keeps the
--     six-digit name the upload policy reads), registered to the caller and not yet confirmed;
--   * the track goes back to 'importing' by the caller with expected_ms = the cut, so the lesson monitor waits
--     (zz_lesson_monitor_hold_on_mic_import) and the ordinary recorder_lark_confirm and recorder_lark_finish
--     check the new part and the whole timeline before the track is complete again;
--   * the source's file list keeps only the files that start before the cut.
-- The removed chunks' objects stay in R2 under the recording's folder until recorder-retention deletes the
-- recording's audio (it lists the folder). Calling it again with the same cut returns the same new row.
CREATE OR REPLACE FUNCTION public.recorder_lark_cut(
  p_recording uuid, p_track text, p_keep_ms bigint, p_last_byte_size bigint, p_last_sha256 text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_rec public.class_recordings%ROWTYPE;
  v_trk public.class_recording_tracks%ROWTYPE;
  v_last integer;
  v_cut boolean;
  v_path text;
  v_row public.class_recording_chunks%ROWTYPE;
  v_removed text[];
BEGIN
  IF v_uid IS NULL OR NOT COALESCE(public.has_role(v_uid, 'admin'::public.app_role), false) THEN
    RAISE EXCEPTION 'Only an admin can cut a microphone track' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_track NOT IN ('mic1', 'mic2', 'mic3', 'mic4') THEN RAISE EXCEPTION 'Only a Lark mic track (mic1 to mic4) is cut'; END IF;
  SELECT * INTO v_rec FROM public.class_recordings WHERE id = p_recording FOR SHARE;
  IF NOT FOUND OR v_rec.status <> 'complete' OR v_rec.audio_deleted_at IS NOT NULL OR v_rec.deletion_requested_at IS NOT NULL THEN
    RAISE EXCEPTION 'Not a complete recording whose audio is still kept';
  END IF;
  SELECT * INTO v_trk FROM public.class_recording_tracks WHERE recording_id = p_recording AND track = p_track FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'The recording has no % track', p_track; END IF;
  v_last := ((p_keep_ms - 1) / 240000)::integer;
  v_cut := p_keep_ms % 240000 <> 0;
  v_path := v_rec.class_id::text || '/' || v_rec.id::text || '/' || p_track || '/' || lpad((900000 + v_last)::text, 6, '0') || '.flac';

  -- Called again after a cut that did not finish: the same answer.
  IF v_trk.import_state = 'importing' AND v_trk.import_by = v_uid AND v_trk.expected_ms = p_keep_ms THEN
    SELECT * INTO v_row FROM public.class_recording_chunks WHERE recording_id = p_recording AND track = p_track AND seq = v_last;
    RETURN jsonb_build_object('chunk_id', CASE WHEN v_cut THEN v_row.id END, 'storage_path', CASE WHEN v_cut THEN v_row.storage_path END,
                              'confirmed', v_row.confirmed_at IS NOT NULL, 'again', true);
  END IF;

  IF v_trk.import_state IS DISTINCT FROM 'complete' THEN RAISE EXCEPTION 'Only a complete track is cut (this one is %)', v_trk.import_state; END IF;
  IF p_keep_ms IS NULL OR p_keep_ms < 60000 OR p_keep_ms >= COALESCE(v_trk.total_ms, v_trk.expected_ms) - 1000 THEN
    RAISE EXCEPTION 'Keep between 1 minute and the track''s length (% ms), not % ms', COALESCE(v_trk.total_ms, v_trk.expected_ms), p_keep_ms;
  END IF;
  IF v_cut AND (p_last_byte_size IS NULL OR p_last_byte_size < 40 OR p_last_byte_size > 8388608
                OR p_last_sha256 IS NULL OR p_last_sha256 !~ '^[0-9a-f]{64}$') THEN
    RAISE EXCEPTION 'The part before the cut needs its size (at most 8 MB) and SHA-256';
  END IF;

  SELECT array_agg(storage_path ORDER BY seq) INTO v_removed FROM public.class_recording_chunks
   WHERE recording_id = p_recording AND track = p_track AND (seq > v_last OR (v_cut AND seq = v_last));
  DELETE FROM public.class_recording_chunks
   WHERE recording_id = p_recording AND track = p_track AND (seq > v_last OR (v_cut AND seq = v_last));
  IF v_cut THEN
    INSERT INTO public.class_recording_chunks
      (recording_id, track, seq, storage_path, byte_size, sha256, t_start_ms, t_end_ms, registered_by, registered_at, below_floor)
    VALUES (p_recording, p_track, v_last, v_path, p_last_byte_size, lower(p_last_sha256), v_last::bigint * 240000, p_keep_ms,
            v_uid, clock_timestamp(), false)
    RETURNING * INTO v_row;
  END IF;
  UPDATE public.class_recording_tracks
     SET import_state = 'importing', import_by = v_uid, import_updated_at = now(), expected_ms = p_keep_ms,
         source = CASE WHEN jsonb_typeof(source -> 'files') = 'array' THEN
                   jsonb_set(jsonb_set(source, '{files}',
                     COALESCE((SELECT jsonb_agg(f ORDER BY o) FROM jsonb_array_elements(source -> 'files') WITH ORDINALITY x(f, o)
                                WHERE COALESCE((f ->> 'offset_ms')::bigint, 0) < p_keep_ms), '[]'::jsonb)),
                     '{duration_ms}', to_jsonb(p_keep_ms))
                   ELSE source END
   WHERE recording_id = p_recording AND track = p_track;
  PERFORM public.recorder__audit('mic_import_started', v_rec.class_id, v_rec.session_id, p_recording, NULL,
    jsonb_build_object('track', p_track, 'cut_at_ms', p_keep_ms, 'was_ms', COALESCE(v_trk.total_ms, v_trk.expected_ms),
                       'chunks_removed', COALESCE(cardinality(v_removed), 0)));
  RETURN jsonb_build_object('chunk_id', CASE WHEN v_cut THEN v_row.id END, 'storage_path', CASE WHEN v_cut THEN v_path END,
                            'confirmed', false, 'again', false, 'removed', to_jsonb(COALESCE(v_removed, '{}'::text[])));
END;
$$;
REVOKE ALL ON FUNCTION public.recorder_lark_cut(uuid, text, bigint, bigint, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.recorder_lark_cut(uuid, text, bigint, bigint, text) TO authenticated;
