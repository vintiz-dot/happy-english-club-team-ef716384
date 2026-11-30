-- A Lark file the voice engine left out waits for the teacher's decision (owner, 30 Nov 2026).
--
-- Why: since 0cce513d the lesson monitor lines up each FILE of a transmitter on its own and leaves out a file that
-- does not line up, with a line in the report (body.mics.alignment.tracks.<mic>.files[], or
-- body.settings.lark.files.<mic> when every mic was rejected): {file, ok, reason, room_from_s, room_to_s, copy_of?}.
-- Sun Class's mic1 held a byte-for-byte copy of the 28 Nov pilot's mic4 file. The owner's rule: the engine leaves a
-- wrong file out and says so; the recording is KEPT until the teacher decides; "Delete it" really deletes that
-- file's audio; "Use it anyway" makes the engine include it.
--
-- THE CHUNK RULE (one rule, here; scripts/lesson-monitor mirrors the arithmetic exactly)
--   File F of track T = the FIRST entry of T's source.files whose name = F: off = offset_ms, dur = duration_ms
--   (numbers, no rounding). Chunk c of T OVERLAPS F when c.t_start_ms < off + dur AND c.t_end_ms > off; it lies
--   WHOLLY inside F when c.t_start_ms >= off AND c.t_end_ms <= off + dur. Only wholly-inside chunks are ever
--   deleted; a chunk F only partly covers also holds another file's good audio and is KEPT.
--
-- What changes:
--   1. public.recorder_lark_file_decisions: one row per (recording, track, file): 'delete' or 'use', who, when, and
--      once the audio is gone deleted_at / deleted_seqs / kept_seqs. RLS: read by whoever may listen to the
--      recording (recorder_can_listen); no write policy (the functions below write). A deletion is final (trigger).
--   2. recorder_lark_file_chunks(recording, track, file): the chunk rule. Service role only.
--   3. recorder_lark_file_decide(recording, track, file, 'delete'|'use'): the lesson's teacher or an admin.
--      Errors are 'LARK_FILE: <code>' (not_signed_in, unknown_recording, not_allowed, bad_decision, unknown_track,
--      unknown_file, import_not_finished, audio_already_deleted, already_deleted). For 'delete' it answers the
--      overlapping chunks; the edge function recorder-lark-file-delete removes the wholly-inside objects.
--   4. recorder_lark_file_mark_deleted(...): service role only, after the edge function removed the objects; fails
--      closed (false) unless the decision is 'delete' and the seqs given are EXACTLY the file's wholly-inside chunks
--      (deleted) and its partly covered ones (kept); raises object_still_present while any wholly-inside object is in
--      R2 or Supabase. Logged as 'audio_deleted' (kind lark_file) in recorder_audit_log.
--   5. recorder_lark_left_out_files(session): for the lesson report page, each recording's left-out files (not ok,
--      forced by the teacher, or decided), with the other lesson a copy came from (class name, date).
--   6. The audio is kept while a file waits: recorder__lark_files_waiting(recording) is true when the latest report
--      has a line that needs a decision, or a 'use' decision is newer than that report (the file goes in only when
--      the lesson is made again). recorder_transcribed_audio_deletable (the 3-hour early deletion) gets
--      "AND NOT public.recorder__lark_files_waiting(r.id)", patched in its INSTALLED text on a new line right after
--      the mic-import line, found exactly once; that line itself stays as it was, once (20261130190000 patches at
--      it next). delete_after, a deletion request and a consent withdrawal are unchanged and still delete.
--   A line needs a decision when it is not ok, its reason is not one of outside_the_room_recording,
--   mostly_outside_the_room_recording, track_too_short, not_in_track, deleted_by_teacher, and no decision exists.
--   Reports saved before the engine knew "mostly outside" carry windows_disagree / too_few_shared_windows and no
--   room_from_s for good files past the end of the room recording: recorder__lark_report_lines places such a file
--   after its nearest lined-up neighbour on the same track (shift 0) and judges it against the room's end (the
--   room_missing flag's t, else lesson.duration_s): under 60 s inside -> outside_the_room_recording, under half
--   inside -> mostly_outside_the_room_recording ("reason_derived": true). A line WITH room_from_s is never
--   re-derived. That helper is the one reader of the lines, for the page and for the deletion rule alike.
--
-- Checked, unchanged: recorder__recording_before_update re-checks chunk objects only on the move TO 'complete'
-- (and for nothing but "no file left" on the move to 'deleted'), so a complete recording with some mic objects
-- removed still takes ordinary updates; recorder_lark_finish answers already_complete without recounting; the
-- retention list and recorder_mark_audio_deleted count objects under the prefix, never chunk rows.
--
-- PASTE: in the Supabase SQL editor, after 20261130190000_lesson_monitor_hold_and_start_now.sql (either order works). Idempotent. It refuses
-- to install (nothing changed) when the class recorder, the R2 helpers (20261127090000), the Lark tracks
-- (20261128120000) or the lesson monitor pilot is missing, or when recorder_transcribed_audio_deletable is not the
-- function this file was written against. Then deploy the edge function recorder-lark-file-delete.

BEGIN;

DO $pre$
DECLARE
  v_def text;
  v_marker constant text := 'AND NOT public.recorder_mic_import_in_progress(r.id, p_now)';
BEGIN
  IF to_regclass('public.class_recordings') IS NULL OR to_regclass('public.class_recording_chunks') IS NULL
     OR to_regprocedure('public.recorder_can_listen(uuid,uuid)') IS NULL
     OR to_regprocedure('public.recorder__audit(text,uuid,uuid,uuid,uuid,jsonb)') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install: the class recorder (20261112100000) is not installed';
  END IF;
  IF to_regprocedure('public.recorder__object_present(text)') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install: the recorder audio in R2 (20261127090000) is not installed';
  END IF;
  IF to_regprocedure('public.recorder_mic_import_in_progress(uuid,timestamptz)') IS NULL
     OR NOT EXISTS (SELECT 1 FROM information_schema.columns
                     WHERE table_schema = 'public' AND table_name = 'class_recording_tracks' AND column_name = 'source') THEN
    RAISE EXCEPTION 'Refusing to install: the Lark tracks (20261128120000) are not installed';
  END IF;
  IF to_regclass('public.lesson_monitor_reports') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install: the lesson monitor pilot (20261117090000) is not installed';
  END IF;
  IF to_regprocedure('public.recorder_transcribed_audio_deletable(uuid,timestamptz)') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install: recorder_transcribed_audio_deletable (20261124140000) is not installed';
  END IF;
  v_def := pg_get_functiondef('public.recorder_transcribed_audio_deletable(uuid,timestamptz)'::regprocedure);
  IF position('recorder__lark_files_waiting' IN v_def) = 0
     AND (length(v_def) - length(replace(v_def, v_marker, ''))) / length(v_marker) <> 1 THEN
    RAISE EXCEPTION 'Refusing to install: recorder_transcribed_audio_deletable is not the function this file was written against (its mic-import line is not there exactly once)';
  END IF;
END
$pre$;

-- ================================================================ 1. the decisions
CREATE TABLE IF NOT EXISTS public.recorder_lark_file_decisions (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recording_id  uuid NOT NULL REFERENCES public.class_recordings(id) ON DELETE CASCADE,
  -- Copied from the recording at insert (the read policy asks recorder_can_listen of them).
  class_id      uuid NOT NULL,
  session_id    uuid,
  track         text NOT NULL CHECK (track IN ('mic1', 'mic2', 'mic3', 'mic4')),
  file_name     text NOT NULL CHECK (char_length(file_name) BETWEEN 1 AND 200),
  decision      text NOT NULL CHECK (decision IN ('delete', 'use')),
  decided_by    uuid NOT NULL,
  decided_at    timestamptz NOT NULL DEFAULT now(),
  deleted_at    timestamptz,
  deleted_seqs  integer[],
  kept_seqs     integer[],
  -- Plain UNIQUE: the ON CONFLICT target of recorder_lark_file_decide.
  CONSTRAINT recorder_lark_file_decisions_once UNIQUE (recording_id, track, file_name),
  CONSTRAINT recorder_lark_file_decisions_deleted_is_delete CHECK (deleted_at IS NULL OR decision = 'delete')
);

-- A deletion is final; a decision stays about its one file.
CREATE OR REPLACE FUNCTION public.recorder__lark_file_decision_before_update()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.deleted_at IS NOT NULL THEN
    RAISE EXCEPTION 'LARK_FILE: already_deleted';
  END IF;
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.recording_id IS DISTINCT FROM OLD.recording_id
     OR NEW.class_id IS DISTINCT FROM OLD.class_id OR NEW.session_id IS DISTINCT FROM OLD.session_id
     OR NEW.track IS DISTINCT FROM OLD.track OR NEW.file_name IS DISTINCT FROM OLD.file_name THEN
    RAISE EXCEPTION 'LARK_FILE: a decision stays about its own file';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.recorder__lark_file_decision_before_update() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS recorder_lark_file_decisions_before_update ON public.recorder_lark_file_decisions;
CREATE TRIGGER recorder_lark_file_decisions_before_update
  BEFORE UPDATE ON public.recorder_lark_file_decisions
  FOR EACH ROW EXECUTE FUNCTION public.recorder__lark_file_decision_before_update();

ALTER TABLE public.recorder_lark_file_decisions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS recorder_lark_file_decisions_read ON public.recorder_lark_file_decisions;
CREATE POLICY recorder_lark_file_decisions_read ON public.recorder_lark_file_decisions
  FOR SELECT TO authenticated
  USING (public.recorder_can_listen(class_id, session_id));

-- 20260712023825 revoked the defaults on public: without these PostgREST calls the table missing.
GRANT SELECT, INSERT, UPDATE, DELETE ON public.recorder_lark_file_decisions TO authenticated;
GRANT ALL ON public.recorder_lark_file_decisions TO service_role;

-- ================================================================ 2. the chunk rule
-- The file's place on its track's own timeline: the first source.files entry of that name. No row = no such file.
-- Internal.
CREATE OR REPLACE FUNCTION public.recorder__lark_file_span(p_recording uuid, p_track text, p_file text)
RETURNS TABLE (off numeric, dur numeric)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $function$
  SELECT CASE WHEN jsonb_typeof(x.e -> 'offset_ms') = 'number' THEN (x.e ->> 'offset_ms')::numeric END,
         CASE WHEN jsonb_typeof(x.e -> 'duration_ms') = 'number' THEN (x.e ->> 'duration_ms')::numeric END
  FROM public.class_recording_tracks t
  CROSS JOIN LATERAL jsonb_array_elements(
    CASE WHEN jsonb_typeof(t.source -> 'files') = 'array' THEN t.source -> 'files' ELSE '[]'::jsonb END)
    WITH ORDINALITY AS x(e, o)
  WHERE t.recording_id = p_recording AND t.track = p_track AND t.track IN ('mic1', 'mic2', 'mic3', 'mic4')
    AND jsonb_typeof(x.e) = 'object' AND x.e ->> 'name' = p_file
  ORDER BY x.o
  LIMIT 1;
$function$;
REVOKE ALL ON FUNCTION public.recorder__lark_file_span(uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.recorder__lark_file_span(uuid, text, text) TO service_role;

CREATE OR REPLACE FUNCTION public.recorder_lark_file_chunks(p_recording uuid, p_track text, p_file text)
RETURNS TABLE (seq integer, storage_path text, t_start_ms bigint, t_end_ms bigint, wholly boolean)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $function$
  SELECT c.seq, c.storage_path, c.t_start_ms, c.t_end_ms,
         (c.t_start_ms >= f.off AND c.t_end_ms <= f.off + f.dur)
  FROM public.recorder__lark_file_span(p_recording, p_track, p_file) f
  JOIN public.class_recording_chunks c ON c.recording_id = p_recording AND c.track = p_track
  WHERE f.off IS NOT NULL AND f.dur IS NOT NULL AND f.dur > 0
    AND c.t_start_ms < f.off + f.dur AND c.t_end_ms > f.off
  ORDER BY c.seq;
$function$;
REVOKE ALL ON FUNCTION public.recorder_lark_file_chunks(uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.recorder_lark_file_chunks(uuid, text, text) TO service_role;

-- ================================================================ 3. the report's lines (the one reader)
-- Every per-file line of one report body, one per (track, file) (the first), with the reason the page and the
-- deletion rule go by: the engine's own, or, for a line without room_from_s that failed to line up, the position
-- that follows its nearest lined-up neighbour (see the header). needs_decision includes "no decision yet".
-- Internal.
CREATE OR REPLACE FUNCTION public.recorder__lark_report_lines(p_recording uuid, p_body jsonb)
RETURNS TABLE (track text, ord bigint, file text, ok boolean, forced_by_teacher boolean, reason text,
               room_from_s jsonb, room_to_s jsonb, reason_derived boolean, line jsonb, needs_decision boolean)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $function$
  WITH raw AS (
    SELECT DISTINCT ON (m.track, x.e ->> 'file')
           m.track, x.o AS ord, x.e ->> 'file' AS file, x.e AS line,
           COALESCE(x.e -> 'ok' = 'true'::jsonb, false) AS ok,
           COALESCE(x.e -> 'forced_by_teacher' = 'true'::jsonb, false) AS forced,
           CASE WHEN jsonb_typeof(x.e -> 'reason') = 'string' THEN x.e ->> 'reason' END AS reason
    FROM unnest(ARRAY['mic1', 'mic2', 'mic3', 'mic4']) AS m(track)
    CROSS JOIN LATERAL jsonb_array_elements(COALESCE(
      CASE WHEN jsonb_typeof(p_body #> ARRAY['mics', 'alignment', 'tracks', m.track, 'files']) = 'array'
           THEN p_body #> ARRAY['mics', 'alignment', 'tracks', m.track, 'files'] END,
      CASE WHEN jsonb_typeof(p_body #> ARRAY['settings', 'lark', 'files', m.track]) = 'array'
           THEN p_body #> ARRAY['settings', 'lark', 'files', m.track] END,
      '[]'::jsonb)) WITH ORDINALITY AS x(e, o)
    WHERE jsonb_typeof(x.e) = 'object' AND jsonb_typeof(x.e -> 'file') = 'string'
    ORDER BY m.track, x.e ->> 'file', x.o
  ),
  pos AS (
    SELECT raw.*, s.off, s.dur
    FROM raw
    LEFT JOIN LATERAL public.recorder__lark_file_span(p_recording, raw.track, raw.file) s ON true
  ),
  room AS (
    SELECT COALESCE(
      (SELECT (g.f ->> 't')::numeric
         FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_body -> 'flags') = 'array' THEN p_body -> 'flags' ELSE '[]'::jsonb END)
              WITH ORDINALITY AS g(f, o)
        WHERE jsonb_typeof(g.f) = 'object' AND g.f ->> 'kind' = 'room_missing' AND jsonb_typeof(g.f -> 't') = 'number'
        ORDER BY g.o LIMIT 1),
      CASE WHEN jsonb_typeof(p_body #> ARRAY['lesson', 'duration_s']) = 'number'
           THEN (p_body #>> ARRAY['lesson', 'duration_s'])::numeric END) AS r_end
  ),
  guess AS (
    SELECT p.*, n.n_from, n.n_off
    FROM pos p
    LEFT JOIN LATERAL (
      SELECT (q.line ->> 'room_from_s')::numeric AS n_from, q.off AS n_off
      FROM pos q
      WHERE q.track = p.track AND q.ok AND jsonb_typeof(q.line -> 'room_from_s') = 'number' AND q.off IS NOT NULL
      ORDER BY abs(q.off - p.off), q.off
      LIMIT 1
    ) n ON NOT p.ok AND p.reason IS NOT NULL
         AND p.reason NOT IN ('copy_of_another_lesson', 'deleted_by_teacher', 'not_in_track', 'track_too_short',
                              'overlaps_another_file')
         AND left(p.reason, 7) <> 'outside' AND left(p.reason, 14) <> 'mostly_outside'
         AND jsonb_typeof(p.line -> 'room_from_s') IS DISTINCT FROM 'number'
         AND p.off IS NOT NULL AND p.dur IS NOT NULL AND p.dur > 0
  ),
  span AS (
    SELECT g.*, room.r_end,
           g.n_from + (g.off - g.n_off) / 1000.0 AS ra,
           g.n_from + (g.off - g.n_off) / 1000.0 + g.dur / 1000.0 AS rb
    FROM guess g CROSS JOIN room
  ),
  judged AS (
    SELECT s.*,
           CASE WHEN s.n_from IS NULL OR s.r_end IS NULL THEN NULL
                WHEN greatest(0, least(s.rb, s.r_end) - greatest(s.ra, 0)) < 60 THEN 'outside_the_room_recording'
                WHEN greatest(0, least(s.rb, s.r_end) - greatest(s.ra, 0)) < (s.rb - s.ra) / 2
                  THEN 'mostly_outside_the_room_recording'
           END AS derived
    FROM span s
  )
  SELECT j.track, j.ord, j.file, j.ok, j.forced,
         COALESCE(j.derived, j.reason),
         CASE WHEN j.derived IS NOT NULL THEN to_jsonb(round(j.ra, 1)) ELSE j.line -> 'room_from_s' END,
         CASE WHEN j.derived IS NOT NULL THEN to_jsonb(round(j.rb, 1)) ELSE j.line -> 'room_to_s' END,
         j.derived IS NOT NULL,
         j.line,
         NOT j.ok
           AND COALESCE(COALESCE(j.derived, j.reason), '') NOT IN
               ('outside_the_room_recording', 'mostly_outside_the_room_recording', 'track_too_short', 'not_in_track',
                'deleted_by_teacher')
           AND NOT EXISTS (SELECT 1 FROM public.recorder_lark_file_decisions d
                            WHERE d.recording_id = p_recording AND d.track = j.track AND d.file_name = j.file)
  FROM judged j
  ORDER BY j.track, j.ord;
$function$;
REVOKE ALL ON FUNCTION public.recorder__lark_report_lines(uuid, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.recorder__lark_report_lines(uuid, jsonb) TO service_role;

-- ================================================================ 4. the decision
CREATE OR REPLACE FUNCTION public.recorder_lark_file_decide(p_recording uuid, p_track text, p_file text, p_decision text)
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
  v_off numeric;
  v_dur numeric;
  v_old public.recorder_lark_file_decisions%ROWTYPE;
  v_row public.recorder_lark_file_decisions%ROWTYPE;
  v_chunks jsonb := '[]'::jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'LARK_FILE: not_signed_in' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO v_rec FROM public.class_recordings WHERE id = p_recording FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'LARK_FILE: unknown_recording';
  END IF;
  IF NOT public.recorder_can_listen(v_rec.class_id, v_rec.session_id) THEN
    RAISE EXCEPTION 'LARK_FILE: not_allowed' USING ERRCODE = '42501';
  END IF;
  IF p_decision IS NULL OR p_decision NOT IN ('delete', 'use') THEN
    RAISE EXCEPTION 'LARK_FILE: bad_decision';
  END IF;
  IF p_track IS NULL OR p_track NOT IN ('mic1', 'mic2', 'mic3', 'mic4') THEN
    RAISE EXCEPTION 'LARK_FILE: unknown_track';
  END IF;
  SELECT * INTO v_trk FROM public.class_recording_tracks WHERE recording_id = p_recording AND track = p_track;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'LARK_FILE: unknown_track';
  END IF;
  IF p_file IS NULL OR char_length(p_file) NOT BETWEEN 1 AND 200 THEN
    RAISE EXCEPTION 'LARK_FILE: unknown_file';
  END IF;
  SELECT s.off, s.dur INTO v_off, v_dur FROM public.recorder__lark_file_span(p_recording, p_track, p_file) s;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'LARK_FILE: unknown_file';
  END IF;
  IF v_trk.import_state IS NOT NULL AND v_trk.import_state <> 'complete' THEN
    RAISE EXCEPTION 'LARK_FILE: import_not_finished';
  END IF;
  IF v_rec.status = 'deleted' OR v_rec.audio_deleted_at IS NOT NULL THEN
    RAISE EXCEPTION 'LARK_FILE: audio_already_deleted';
  END IF;
  SELECT * INTO v_old FROM public.recorder_lark_file_decisions
   WHERE recording_id = p_recording AND track = p_track AND file_name = p_file FOR UPDATE;
  IF FOUND AND v_old.deleted_at IS NOT NULL THEN
    RAISE EXCEPTION 'LARK_FILE: already_deleted';
  END IF;

  INSERT INTO public.recorder_lark_file_decisions
    (recording_id, class_id, session_id, track, file_name, decision, decided_by, decided_at)
  VALUES (v_rec.id, v_rec.class_id, v_rec.session_id, p_track, p_file, p_decision, v_uid, now())
  ON CONFLICT (recording_id, track, file_name) DO UPDATE
    SET decision = EXCLUDED.decision, decided_by = EXCLUDED.decided_by, decided_at = EXCLUDED.decided_at,
        deleted_seqs = NULL, kept_seqs = NULL
  RETURNING * INTO v_row;

  IF p_decision = 'delete' THEN
    SELECT COALESCE(jsonb_agg(jsonb_build_object('seq', c.seq, 'path', c.storage_path, 'wholly', c.wholly) ORDER BY c.seq),
                    '[]'::jsonb)
      INTO v_chunks
      FROM public.recorder_lark_file_chunks(p_recording, p_track, p_file) c;
  END IF;
  RETURN jsonb_build_object('ok', true, 'recording_id', v_rec.id, 'class_id', v_rec.class_id, 'track', p_track,
                            'file', p_file, 'decision', v_row.decision, 'decided_at', v_row.decided_at,
                            'offset_ms', v_off, 'duration_ms', v_dur, 'chunks', v_chunks);
END;
$$;
REVOKE ALL ON FUNCTION public.recorder_lark_file_decide(uuid, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.recorder_lark_file_decide(uuid, text, text, text) TO authenticated, service_role;

-- ================================================================ 5. the deletion done
CREATE OR REPLACE FUNCTION public.recorder_lark_file_mark_deleted(
  p_recording uuid, p_track text, p_file text, p_deleted integer[], p_kept integer[])
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
DECLARE
  v_row public.recorder_lark_file_decisions%ROWTYPE;
  v_wholly integer[];
  v_partly integer[];
  v_left text;
BEGIN
  SELECT * INTO v_row FROM public.recorder_lark_file_decisions
   WHERE recording_id = p_recording AND track = p_track AND file_name = p_file FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  IF v_row.deleted_at IS NOT NULL THEN RETURN true; END IF;   -- already marked: nothing changes
  IF v_row.decision <> 'delete' THEN RETURN false; END IF;

  SELECT COALESCE(array_agg(c.seq ORDER BY c.seq) FILTER (WHERE c.wholly), '{}'::integer[]),
         COALESCE(array_agg(c.seq ORDER BY c.seq) FILTER (WHERE NOT c.wholly), '{}'::integer[])
    INTO v_wholly, v_partly
    FROM public.recorder_lark_file_chunks(p_recording, p_track, p_file) c;
  -- Exactly the file's own chunks as deleted and its shared ones as kept (as sets), or nothing is recorded.
  IF (SELECT COALESCE(array_agg(DISTINCT s.v ORDER BY s.v), '{}'::integer[]) FROM unnest(COALESCE(p_deleted, '{}'::integer[])) AS s(v))
       IS DISTINCT FROM v_wholly
     OR (SELECT COALESCE(array_agg(DISTINCT s.v ORDER BY s.v), '{}'::integer[]) FROM unnest(COALESCE(p_kept, '{}'::integer[])) AS s(v))
       IS DISTINCT FROM v_partly THEN
    RETURN false;
  END IF;
  SELECT c.storage_path INTO v_left
    FROM public.recorder_lark_file_chunks(p_recording, p_track, p_file) c
   WHERE c.wholly AND public.recorder__object_present(c.storage_path)
   ORDER BY c.seq LIMIT 1;
  IF v_left IS NOT NULL THEN
    RAISE EXCEPTION 'LARK_FILE: object_still_present' USING DETAIL = v_left;
  END IF;

  UPDATE public.recorder_lark_file_decisions
     SET deleted_at = now(), deleted_seqs = v_wholly, kept_seqs = v_partly
   WHERE id = v_row.id;
  BEGIN
    PERFORM public.recorder__audit('audio_deleted', v_row.class_id, v_row.session_id, p_recording, NULL,
      jsonb_build_object('kind', 'lark_file', 'track', p_track, 'file', p_file, 'chunks', cardinality(v_wholly)));
  EXCEPTION WHEN check_violation THEN
    NULL;  -- the log's action list does not take 'audio_deleted' here: no audit row, the deletion stands
  END;
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.recorder_lark_file_mark_deleted(uuid, text, text, integer[], integer[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.recorder_lark_file_mark_deleted(uuid, text, text, integer[], integer[]) TO service_role;

-- ================================================================ 6. the page's list
CREATE OR REPLACE FUNCTION public.recorder_lark_left_out_files(p_session uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $function$
  WITH recs AS (
    SELECT r.id, r.class_id, r.status, r.audio_deleted_at, r.created_at
    FROM public.class_recordings r
    WHERE p_session IS NOT NULL AND auth.uid() IS NOT NULL
      AND (r.session_id = p_session OR r.armed_session_id = p_session)
      AND public.recorder_can_listen(r.class_id, r.session_id)
  ),
  rep AS (
    SELECT rc.*, l.made_at, l.body
    FROM recs rc
    LEFT JOIN LATERAL (SELECT x.made_at, x.body FROM public.lesson_monitor_reports x
                        WHERE x.recording_id = rc.id ORDER BY x.made_at DESC LIMIT 1) l ON true
  ),
  lines AS (
    SELECT rep.id AS recording_id, l.*
    FROM rep CROSS JOIN LATERAL public.recorder__lark_report_lines(rep.id, rep.body) l
  ),
  decided AS (
    SELECT d.* FROM public.recorder_lark_file_decisions d JOIN recs ON recs.id = d.recording_id
  ),
  items AS (
    SELECT COALESCE(l.recording_id, d.recording_id) AS recording_id,
           COALESCE(l.track, d.track) AS track,
           COALESCE(l.file, d.file_name) AS file,
           l.ord, l.ok, l.forced_by_teacher, l.reason, l.room_from_s, l.room_to_s, l.reason_derived, l.line,
           l.needs_decision, d.id AS decision_id, d.decision, d.decided_at, d.deleted_at, d.deleted_seqs, d.kept_seqs
    FROM lines l
    FULL JOIN decided d ON d.recording_id = l.recording_id AND d.track = l.track AND d.file_name = l.file
    WHERE (l.file IS NOT NULL AND (NOT l.ok OR l.forced_by_teacher)) OR d.id IS NOT NULL
  ),
  shown AS (
    SELECT i.*,
           CASE WHEN c.id IS NULL THEN NULL
                ELSE jsonb_build_object('class_name', cl.name, 'session_date', c.session_date) END AS copy_of
    FROM items i
    LEFT JOIN public.class_recordings c
      ON c.id = CASE WHEN (i.line #>> ARRAY['copy_of', 'recording'])
                          ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
                     THEN (i.line #>> ARRAY['copy_of', 'recording'])::uuid END
    LEFT JOIN public.classes cl ON cl.id = c.class_id
  )
  SELECT jsonb_build_object('recordings', COALESCE(jsonb_agg(jsonb_build_object(
           'recording_id', rep.id,
           'report_made_at', rep.made_at,
           'lesson_s', rep.body #> ARRAY['lesson', 'duration_s'],
           'audio_deleted', rep.status = 'deleted' OR rep.audio_deleted_at IS NOT NULL,
           'files', f.files) ORDER BY rep.created_at, rep.id), '[]'::jsonb))
  FROM rep
  JOIN LATERAL (
    SELECT jsonb_agg(jsonb_build_object(
             'track', s.track,
             'file', s.file,
             'ok', s.ok,
             'reason', s.reason,
             'reason_derived', COALESCE(s.reason_derived, false),
             'room_from_s', COALESCE(s.room_from_s, 'null'::jsonb),
             'room_to_s', COALESCE(s.room_to_s, 'null'::jsonb),
             'forced_by_teacher', COALESCE(s.forced_by_teacher, false),
             'copy_of', s.copy_of,
             'decision', s.decision,
             'decided_at', s.decided_at,
             'deleted_at', s.deleted_at,
             'deleted_chunks', COALESCE(cardinality(s.deleted_seqs), 0),
             'kept_chunks', COALESCE(cardinality(s.kept_seqs), 0),
             'needs_decision', COALESCE(s.needs_decision, false))
           ORDER BY s.track, s.ord NULLS LAST, s.file) AS files
    FROM shown s WHERE s.recording_id = rep.id
  ) f ON f.files IS NOT NULL;
$function$;
REVOKE ALL ON FUNCTION public.recorder_lark_left_out_files(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.recorder_lark_left_out_files(uuid) TO authenticated;

-- ================================================================ 7. the audio is kept while a file waits
CREATE OR REPLACE FUNCTION public.recorder__lark_files_waiting(p_recording uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $function$
  WITH rep AS (
    SELECT x.made_at, x.body FROM public.lesson_monitor_reports x
     WHERE x.recording_id = p_recording ORDER BY x.made_at DESC LIMIT 1
  )
  SELECT EXISTS (SELECT 1 FROM rep CROSS JOIN LATERAL public.recorder__lark_report_lines(p_recording, rep.body) l
                  WHERE l.needs_decision)
      OR EXISTS (SELECT 1 FROM public.recorder_lark_file_decisions d
                  WHERE d.recording_id = p_recording AND d.decision = 'use'
                    AND d.decided_at > COALESCE((SELECT rep.made_at FROM rep), '-infinity'::timestamptz));
$function$;
-- recorder_transcribed_audio_deletable is SECURITY INVOKER and is asked by the retention list as whoever calls it.
REVOKE ALL ON FUNCTION public.recorder__lark_files_waiting(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.recorder__lark_files_waiting(uuid) TO authenticated, service_role;

DO $patch$
DECLARE
  v_def text := pg_get_functiondef('public.recorder_transcribed_audio_deletable(uuid,timestamptz)'::regprocedure);
  v_marker constant text := 'AND NOT public.recorder_mic_import_in_progress(r.id, p_now)';
BEGIN
  IF position('recorder__lark_files_waiting' IN v_def) > 0 THEN
    RETURN;  -- already patched
  END IF;
  -- The same function (language, volatility, SECURITY INVOKER, as installed), with one condition added.
  EXECUTE replace(v_def, v_marker, v_marker || E'\n      AND NOT public.recorder__lark_files_waiting(r.id)');
END
$patch$;

DO $post$
DECLARE
  v_def text := pg_get_functiondef('public.recorder_transcribed_audio_deletable(uuid,timestamptz)'::regprocedure);
  v_call constant text := 'recorder__lark_files_waiting(r.id)';
  -- Left exactly as it was, once: a later migration patches the function at this same line.
  v_marker constant text := 'AND NOT public.recorder_mic_import_in_progress(r.id, p_now)';
BEGIN
  IF (length(v_def) - length(replace(v_def, v_call, ''))) / length(v_call) <> 1
     OR (length(v_def) - length(replace(v_def, v_marker, ''))) / length(v_marker) <> 1
     OR v_def NOT LIKE '%recorder__voice_groups_waiting%' THEN
    RAISE EXCEPTION 'recorder_transcribed_audio_deletable was not patched as expected: nothing installed';
  END IF;
  IF (SELECT prosecdef FROM pg_proc WHERE oid = 'public.recorder_transcribed_audio_deletable(uuid,timestamptz)'::regprocedure)
     OR (SELECT prosecdef FROM pg_proc WHERE oid = 'public.recorder_retention_due(timestamptz)'::regprocedure) THEN
    RAISE EXCEPTION 'The deletion rule and the retention list must stay SECURITY INVOKER: nothing installed';
  END IF;
END
$post$;

COMMIT;
