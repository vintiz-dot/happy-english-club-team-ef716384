-- A recording stopped after its lesson window is transcribed, not thrown away (owner, 30 Nov 2026).
--
-- Why: a lesson with 94 minutes of confirmed audio showed "The recording failed (stopped after the lesson
-- window)". The server marks a Stop that comes later than the window + late_after as `abandoned` (on purpose:
-- it is never EVIDENCE that the lesson ran), but the lesson monitor only picked up `complete` recordings, so
-- the audio sat there and was never transcribed.
--
-- What changes: the lesson monitor (lesson_monitor_pending / _begin / _save_report) also takes an `abandoned`
-- LESSON recording that holds confirmed audio, unless it was abandoned for a reason that withdraws it:
-- switch_off, session_canceled, deletion requested. Every other check (class switched on, every child's
-- monitor consent, the pilot teacher, audio not deleted, no deletion request) is untouched. Evidence is
-- untouched too: the recording stays abandoned, so it still counts for nothing as proof the lesson ran.
-- The audio is kept until its normal deletion date (it is only deleted early after a REPORT of a COMPLETE
-- recording, as before).
--
-- The three functions are patched in their INSTALLED text at one marker each (they have been patched by
-- earlier migrations), found exactly once, as 20261125090000 did. Nothing is installed if a marker is not
-- found as expected.
--
-- PASTE: in the Supabase SQL editor, after 20261130130000. Idempotent. No edge function to deploy.

BEGIN;

CREATE OR REPLACE FUNCTION public.lesson_monitor__readable(p_recording uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.class_recordings r
     WHERE r.id = p_recording
       AND (
         r.status = 'complete'
         OR (r.status = 'abandoned'
             AND COALESCE(r.abandon_reason, '') NOT IN ('switch_off', 'session_canceled', 'deletion requested')
             AND EXISTS (SELECT 1 FROM public.class_recording_chunks c
                          WHERE c.recording_id = r.id AND c.track = 'room' AND c.confirmed_at IS NOT NULL))
       ));
$function$;
REVOKE ALL ON FUNCTION public.lesson_monitor__readable(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lesson_monitor__readable(uuid) TO authenticated, service_role;

DO $patch$
DECLARE
  v_def text;
  v_n integer;
  v_new text;
  rec record;
BEGIN
  FOR rec IN
    SELECT * FROM (VALUES
      ('public.lesson_monitor_pending(integer)'::text,   'r.status = ''complete'''::text,   'public.lesson_monitor__readable(r.id)'::text),
      ('public.lesson_monitor_begin(uuid)',               'r.status <> ''complete''',       'NOT public.lesson_monitor__readable(r.id)'),
      ('public.lesson_monitor_save_report(uuid,text,jsonb,integer,integer)', 'r.status <> ''complete''', 'NOT public.lesson_monitor__readable(r.id)')
    ) AS t(fn, marker, repl)
  LOOP
    v_def := pg_get_functiondef(rec.fn::regprocedure);
    IF v_def LIKE '%lesson_monitor__readable%' THEN
      CONTINUE;  -- already patched
    END IF;
    v_n := (length(v_def) - length(replace(v_def, rec.marker, ''))) / length(rec.marker);
    IF v_n <> 1 THEN
      RAISE EXCEPTION 'Refusing to install: % has the marker % % time(s), not once', rec.fn, rec.marker, v_n;
    END IF;
    v_new := replace(v_def, rec.marker, rec.repl);
    EXECUTE v_new;
  END LOOP;
END
$patch$;

DO $post$
BEGIN
  IF pg_get_functiondef('public.lesson_monitor_pending(integer)'::regprocedure) NOT LIKE '%lesson_monitor__readable%'
     OR pg_get_functiondef('public.lesson_monitor_begin(uuid)'::regprocedure) NOT LIKE '%lesson_monitor__readable%'
     OR pg_get_functiondef('public.lesson_monitor_save_report(uuid,text,jsonb,integer,integer)'::regprocedure) NOT LIKE '%lesson_monitor__readable%' THEN
    RAISE EXCEPTION 'The lesson monitor functions were not patched as expected: nothing installed';
  END IF;
END
$post$;

COMMIT;
