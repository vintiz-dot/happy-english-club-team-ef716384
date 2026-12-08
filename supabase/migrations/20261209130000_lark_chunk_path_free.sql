-- Lark mic parts: a stored path already used by another track no longer stops a transmitter's upload.
--
-- Jupiter, 8 Dec 2026 (recording c7986840): 20261209020000 moved the students' mic from mic4 to mic5, and its parts
-- kept their .../mic4/000000.flac ... names. Robot's Lark transmitter 4 then went up whole (23:32Z) and the lesson
-- server, making the mic4 track, stopped at part 0 with "duplicate key value violates unique constraint
-- class_recording_chunks_storage_path_key". recorder_lark_chunk now gives such a part a path of its own.
-- Same function as 20261128120000 otherwise; grants unchanged (CREATE OR REPLACE keeps them).

CREATE OR REPLACE FUNCTION public.recorder_lark_chunk(
  p_recording uuid, p_transmitter integer, p_seq integer, p_byte_size bigint, p_sha256 text,
  p_t_start_ms bigint, p_t_end_ms bigint)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_track text := 'mic' || COALESCE(p_transmitter, 0)::text;
  v_rec public.class_recordings%ROWTYPE;
  v_trk public.class_recording_tracks%ROWTYPE;
  v_path text;
  v_new uuid;
  v_row public.class_recording_chunks%ROWTYPE;
BEGIN
  SELECT * INTO v_rec FROM public.class_recordings WHERE id = p_recording FOR SHARE;
  IF NOT FOUND OR NOT public.recorder__mic_import_open(p_recording, v_track, v_uid) THEN
    RAISE EXCEPTION 'Not a microphone import of yours that is still open' USING ERRCODE = 'insufficient_privilege';
  END IF;
  SELECT * INTO v_trk FROM public.class_recording_tracks WHERE recording_id = p_recording AND track = v_track;
  IF p_seq IS NULL OR p_seq < 0 OR p_seq > 99999 OR p_byte_size IS NULL OR p_byte_size < 40
     OR p_byte_size > 8388608
     OR p_sha256 IS NULL OR p_sha256 !~ '^[0-9a-f]{64}$'
     OR p_t_start_ms IS NULL OR p_t_end_ms IS NULL OR p_t_start_ms < 0 OR p_t_end_ms <= p_t_start_ms THEN
    RAISE EXCEPTION 'A chunk needs a number, a size (at most 8 MB), a SHA-256 and a time span';
  END IF;
  IF p_t_end_ms - p_t_start_ms > 240000 THEN
    RAISE EXCEPTION 'A microphone chunk is at most 4 minutes of audio';
  END IF;
  IF p_t_start_ms <> p_seq::bigint * 240000 THEN
    RAISE EXCEPTION 'Chunk % starts at % ms, not where its number says', p_seq, p_t_start_ms;
  END IF;
  IF p_t_end_ms > v_trk.expected_ms + 1000 THEN
    RAISE EXCEPTION 'This chunk ends after the transmitter''s recording does (% ms)', v_trk.expected_ms;
  END IF;
  -- Never evidence: a mic chunk must be "late" in the evidence view's own terms.
  IF clock_timestamp() <= v_rec.started_at - (v_rec.pre_start_ms * INTERVAL '1 millisecond')
                         + ((p_t_end_ms + v_rec.late_after_ms) * INTERVAL '1 millisecond') THEN
    RAISE EXCEPTION 'Too soon after the lesson to add this part: try again in a few minutes';
  END IF;
  v_path := v_rec.class_id::text || '/' || v_rec.id::text || '/' || v_track || '/' || lpad(p_seq::text, 6, '0') || '.flac';
  -- A part's stored path is taken by another track's part (Jupiter 8 Dec 2026: the students' mic moved from mic4 to
  -- mic5 kept its .../mic4/... files): this part gets a path of its own. A part is found by its stored path, never by
  -- its folder, so the name does not matter; a retry of the same part finds its row below and keeps its path.
  IF EXISTS (SELECT 1 FROM public.class_recording_chunks c WHERE c.storage_path = v_path
              AND NOT (c.recording_id = p_recording AND c.track = v_track AND c.seq = p_seq)) THEN
    v_path := v_rec.class_id::text || '/' || v_rec.id::text || '/' || v_track || '/' || lpad(p_seq::text, 6, '0')
              || '-' || left(replace(gen_random_uuid()::text, '-', ''), 8) || '.flac';
  END IF;
  INSERT INTO public.class_recording_chunks
    (recording_id, track, seq, storage_path, byte_size, sha256, t_start_ms, t_end_ms, registered_by, registered_at, below_floor)
  VALUES (p_recording, v_track, p_seq, v_path, p_byte_size, lower(p_sha256), p_t_start_ms, p_t_end_ms, v_uid,
          clock_timestamp(), p_byte_size * 1000 < v_rec.min_bytes_per_sec::bigint * (p_t_end_ms - p_t_start_ms))
  ON CONFLICT (recording_id, track, seq) DO NOTHING
  RETURNING id INTO v_new;
  SELECT * INTO v_row FROM public.class_recording_chunks WHERE recording_id = p_recording AND track = v_track AND seq = p_seq;
  IF v_new IS NULL AND (v_row.sha256 <> lower(p_sha256) OR v_row.byte_size <> p_byte_size
                        OR v_row.t_start_ms <> p_t_start_ms OR v_row.t_end_ms <> p_t_end_ms) THEN
    RAISE EXCEPTION 'Chunk % of transmitter % is already registered with different audio', p_seq, p_transmitter;
  END IF;
  UPDATE public.class_recording_tracks SET import_updated_at = now() WHERE recording_id = p_recording AND track = v_track;
  RETURN jsonb_build_object('chunk_id', v_row.id, 'storage_path', v_row.storage_path,
                            'already_registered', v_new IS NULL, 'confirmed', v_row.confirmed_at IS NOT NULL);
END;
$$;

