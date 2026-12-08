-- Jupiter, 8 Dec 2026 (recording c7986840): the BOYA students' mic is mic 5, not mic 4 (owner, 8 Dec 2026: "I just
-- have one new mic that's streamed live alongside the teacher's ... it's student mic 5", worn by Robot).
--
-- The laptop's two-channel setup still said mic 4 (the old default), so the students' side went up as mic 4 and the
-- real Lark transmitter 4 was then refused ("already added to this lesson"); its files are still on it. This moves
-- the students' mic to mic 5 so transmitter 4 can be added as mic 4:
--   * the mic4 track whose only file is the students' mic WAV becomes mic5, with its parts (the stored objects keep
--     their .../mic4/... names: a part is found by its stored path, never by its folder);
--   * its whole-file upload row (lark_raw_uploads, transmitter 4, done) becomes transmitter 5, or lark_raw_begin
--     would answer transmitter 4 with that finished row and send nothing;
--   * Robot is seated at mic 5 for the lesson on the mic board (no seat was given for the students' mic).
-- Needs 20261209010000 (mic5 exists). Does nothing when the lesson is not as found on 8 Dec, so a second run, or a
-- database without this recording, changes nothing.

DO $$
DECLARE
  v_rec constant uuid := 'c7986840-84d0-41f7-8755-a89ec3d05366';
  v_robot constant uuid := '16144a9c-188c-4f49-bdb4-47d5598e36b4';
  r public.class_recordings%ROWTYPE;
  v_set_by uuid;
BEGIN
  SELECT * INTO r FROM public.class_recordings WHERE id = v_rec;
  IF NOT FOUND THEN RAISE NOTICE 'Jupiter 8 Dec recording not here: nothing to move'; RETURN; END IF;

  IF EXISTS (SELECT 1 FROM public.class_recording_tracks t
              WHERE t.recording_id = v_rec AND t.track = 'mic4' AND t.import_state = 'complete'
                AND jsonb_array_length(COALESCE(t.source -> 'files', '[]'::jsonb)) = 1
                AND t.source #>> '{files,0,name}' LIKE 'students-mic-%')
     AND NOT EXISTS (SELECT 1 FROM public.class_recording_tracks WHERE recording_id = v_rec AND track = 'mic5') THEN
    INSERT INTO public.class_recording_tracks
      SELECT (jsonb_populate_record(NULL::public.class_recording_tracks, to_jsonb(t) || '{"track": "mic5"}'::jsonb)).*
      FROM public.class_recording_tracks t WHERE t.recording_id = v_rec AND t.track = 'mic4';
    UPDATE public.class_recording_chunks SET track = 'mic5' WHERE recording_id = v_rec AND track = 'mic4';
    DELETE FROM public.class_recording_tracks WHERE recording_id = v_rec AND track = 'mic4';
  END IF;

  IF to_regclass('public.lark_raw_uploads') IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM public.lark_raw_uploads WHERE recording_id = v_rec AND transmitter = 5) THEN
    UPDATE public.lark_raw_uploads SET transmitter = 5, updated_at = now()
     WHERE recording_id = v_rec AND transmitter = 4 AND layout::text LIKE '%students-mic-%';
  END IF;

  IF to_regclass('public.lesson_mic_seats') IS NOT NULL AND r.session_id IS NOT NULL
     AND EXISTS (SELECT 1 FROM public.students WHERE id = v_robot)
     AND NOT EXISTS (SELECT 1 FROM public.lesson_mic_seats WHERE session_id = r.session_id AND student_id = v_robot) THEN
    SELECT set_by INTO v_set_by FROM public.lesson_mic_seats WHERE session_id = r.session_id ORDER BY at LIMIT 1;
    IF v_set_by IS NOT NULL THEN
      INSERT INTO public.lesson_mic_seats (session_id, class_id, student_id, mic, at, set_by)
      VALUES (r.session_id, r.class_id, v_robot, 5, COALESCE(LEAST(r.scheduled_start, r.started_at), r.started_at), v_set_by);
    END IF;
  END IF;
END $$;
