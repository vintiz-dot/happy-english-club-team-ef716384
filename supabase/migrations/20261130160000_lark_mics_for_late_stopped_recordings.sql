-- Lark microphones can be added to a recording that was stopped late but holds the lesson (owner, 30 Nov 2026).
--
-- Why: Sun Class (29 Nov 2026) was stopped at 15:21 UTC, after its capture window (14:10). The recorder marks a Stop
-- that late `abandoned` (on purpose: never evidence the lesson ran; terminal, abandoned -> complete is forbidden), so
-- recorder_lark_begin / _chunk / _confirm / _finish (status = 'complete' only) refused the four transmitters even
-- though 94 minutes of room and teacher audio were safe and the lesson monitor already transcribes such a recording
-- (20261130140000).
--
-- What changes: ONE rule, recorder__mic_target_ok(recording), says which recordings take microphones:
--   * 'complete', audio kept, no deletion asked for  (as before); or
--   * 'abandoned' for a LATE STOP (abandon_reason 'stopped after the lesson window'), audio kept, no deletion
--     requested, whose CONFIRMED room chunks AND confirmed teacher chunks each cover at least 60 % of the lesson.
--     switch_off, session_canceled, deletion requested, never finished, and a short failed start never qualify.
-- recorder_lark_begin and recorder__mic_import_open (used by chunk, confirm, finish and the upload policy) call it.
-- Every other check is untouched (consent, teacher of the lesson or admin, the mic's length, the sticker numbers,
-- already added, too soon after the lesson). The recorder state machine is not touched; the recording stays
-- abandoned, so it still counts for nothing as proof the lesson ran.
--
-- Retention, unchanged and checked: recorder_retention_due takes status IN ('complete','abandoned') once
-- delete_after passes, and deletes the whole prefix {class}/{recording}/ (mic files included). Early deletion after
-- a report (recorder_transcribed_audio_deletable) is for 'complete' only, so a late-stopped recording keeps its audio
-- until delete_after; nothing is deleted while a mic import runs (recorder_mic_import_in_progress has no status test).
--
-- The two functions are patched in their INSTALLED text at one marker each, found exactly once (as 20261130140000
-- did); nothing is installed if a marker is not found as expected.
--
-- PASTE: in the Supabase SQL editor, after 20261130140000. Idempotent. No edge function to deploy.

BEGIN;

CREATE OR REPLACE FUNCTION public.recorder__mic_target_ok(p_recording uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.class_recordings r
    WHERE r.id = p_recording
      AND r.audio_deleted_at IS NULL
      AND r.deletion_requested_at IS NULL
      AND (
        r.status = 'complete'
        OR (
          r.status = 'abandoned'
          AND lower(btrim(COALESCE(r.abandon_reason, ''))) = 'stopped after the lesson window'
          AND (SELECT COALESCE(sum(c.t_end_ms - c.t_start_ms), 0) FROM public.class_recording_chunks c
                WHERE c.recording_id = r.id AND c.track = 'room' AND c.confirmed_at IS NOT NULL) * 10
              >= floor(extract(epoch FROM (r.scheduled_end - r.scheduled_start)) * 1000)::bigint * 6
          AND (SELECT COALESCE(sum(c.t_end_ms - c.t_start_ms), 0) FROM public.class_recording_chunks c
                WHERE c.recording_id = r.id AND c.track = 'teacher' AND c.confirmed_at IS NOT NULL) * 10
              >= floor(extract(epoch FROM (r.scheduled_end - r.scheduled_start)) * 1000)::bigint * 6
        )
      ));
$function$;
REVOKE ALL ON FUNCTION public.recorder__mic_target_ok(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.recorder__mic_target_ok(uuid) TO service_role;

-- The page asks this to show "Add Lark mics" (same rule as the server). Takes a recording id; answers only for a
-- teacher of the lesson or an admin.
CREATE OR REPLACE FUNCTION public.recorder_can_add_mics(p_recording uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $function$
  SELECT auth.uid() IS NOT NULL
     AND EXISTS (SELECT 1 FROM public.class_recordings r
                  WHERE r.id = p_recording
                    AND public.recorder__may_record(auth.uid(), r.armed_session_id, r.class_id))
     AND public.recorder__mic_target_ok(p_recording);
$function$;
REVOKE ALL ON FUNCTION public.recorder_can_add_mics(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.recorder_can_add_mics(uuid) TO authenticated, service_role;

DO $patch$
DECLARE
  v_def text;
  v_n integer;
  v_new text;
  rec record;
BEGIN
  FOR rec IN
    SELECT * FROM (VALUES
      ('public.recorder_lark_begin(uuid,integer,bigint,jsonb)'::text,
       'v_rec.status <> ''complete'' OR v_rec.audio_deleted_at IS NOT NULL'::text,
       'NOT public.recorder__mic_target_ok(v_rec.id)'::text),
      ('public.recorder__mic_import_open(uuid,text,uuid)',
       'AND r.status = ''complete'' AND r.audio_deleted_at IS NULL AND r.deletion_requested_at IS NULL',
       'AND public.recorder__mic_target_ok(r.id)')
    ) AS t(fn, marker, repl)
  LOOP
    v_def := pg_get_functiondef(rec.fn::regprocedure);
    IF position(rec.repl IN v_def) > 0 THEN
      CONTINUE;  -- already patched
    END IF;
    v_n := (length(v_def) - length(replace(v_def, rec.marker, ''))) / length(rec.marker);
    IF v_n <> 1 THEN
      RAISE EXCEPTION 'Refusing to install: % has the marker % % time(s), not once', rec.fn, rec.marker, v_n;
    END IF;
    EXECUTE replace(v_def, rec.marker, rec.repl);
  END LOOP;
END
$patch$;

DO $post$
BEGIN
  IF pg_get_functiondef('public.recorder_lark_begin(uuid,integer,bigint,jsonb)'::regprocedure) NOT LIKE '%recorder__mic_target_ok%'
     OR pg_get_functiondef('public.recorder__mic_import_open(uuid,text,uuid)'::regprocedure) NOT LIKE '%recorder__mic_target_ok%' THEN
    RAISE EXCEPTION 'The Lark functions were not patched as expected: nothing installed';
  END IF;
END
$post$;

COMMIT;
