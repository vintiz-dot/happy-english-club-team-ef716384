-- Before the voice roll call: is the lesson's recording really carrying sound? (owner, 11 Dec 2026, the outside
-- review of the voice work: recording health first, a check BEFORE the lesson's voice work and not only after it.)
--
-- Why. On 10 Dec 2026 (Venus) the teacher's microphone sent digital silence for the whole lesson: 124 of its 124
-- half-minute pieces were under the byte floor. Nobody saw it in class. Eight children did the roll call; without a
-- teacher's track the teacher's prompts counted as the child's voice and three were refused "not one voice". The
-- server already knows, piece by piece, while the lesson runs: class_recording_chunks.below_floor (ruling (a) of the
-- recorder: a silent microphone's piece is accepted and flagged). This function lets the lesson's staff read that,
-- from any device, on the roll-call page.
--
-- What it returns, for the lesson's recording (the one lesson_speaker_recording picks): its status, how long it has
-- run, and for the teacher's and the room's track the newest pieces (at most 4, about two minutes): how many there
-- are, how many are quiet, whether the newest is quiet, and how long ago the newest arrived. Counts and seconds only:
-- no audio, no path, no name. The children's Lark transmitters record on themselves and arrive after the lesson, so
-- nothing here can see them; the page asks the teacher instead.
--
-- Adds one function. Changes no table, no rule, no data.
BEGIN;

CREATE OR REPLACE FUNCTION public.lesson_recording_live_check(p_session uuid)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_now  timestamptz := now();
  v_rec  record;
  v_tracks jsonb;
BEGIN
  IF NOT public.lesson_report_staff_can(p_session) THEN
    RAISE EXCEPTION 'Only the staff of this lesson can see its recording';
  END IF;

  SELECT r.id, r.status, r.started_at INTO v_rec
  FROM public.class_recordings r
  WHERE COALESCE(r.session_id, r.armed_session_id) = p_session AND r.status <> 'deleted'
  ORDER BY (r.status = 'recording') DESC, r.armed_at DESC LIMIT 1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', NULL, 'running_s', NULL, 'window', 4, 'tracks', '{}'::jsonb);
  END IF;

  SELECT COALESCE(jsonb_object_agg(w.track, jsonb_build_object(
           'pieces', w.n, 'quiet', w.quiet, 'newest_quiet', w.newest_quiet,
           'last_s_ago', GREATEST(0, floor(extract(epoch FROM v_now - w.newest_at))::bigint))), '{}'::jsonb)
  INTO v_tracks
  FROM (
    SELECT k.track, count(*) AS n, count(*) FILTER (WHERE k.below_floor) AS quiet,
           bool_or(k.below_floor) FILTER (WHERE k.rn = 1) AS newest_quiet, max(k.registered_at) AS newest_at
    FROM (
      SELECT c.track, c.below_floor, c.registered_at,
             row_number() OVER (PARTITION BY c.track ORDER BY c.seq DESC) AS rn
      FROM public.class_recording_chunks c
      WHERE c.recording_id = v_rec.id AND c.track IN ('teacher', 'room')
    ) k
    WHERE k.rn <= 4
    GROUP BY k.track
  ) w;

  RETURN jsonb_build_object(
    'status', v_rec.status,
    'running_s', CASE WHEN v_rec.status = 'recording' AND v_rec.started_at IS NOT NULL
                      THEN GREATEST(0, floor(extract(epoch FROM v_now - v_rec.started_at))::bigint) END,
    'window', 4,
    'tracks', v_tracks);
END
$$;
REVOKE ALL ON FUNCTION public.lesson_recording_live_check(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lesson_recording_live_check(uuid) TO authenticated, service_role;

COMMENT ON FUNCTION public.lesson_recording_live_check(uuid) IS
  'For the lesson''s staff, before a voice roll call: the recording''s status and, for the teacher''s and the room''s track, how many of the newest 4 pieces are quiet (below the byte floor). Counts and seconds only.';

COMMIT;
