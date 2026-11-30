-- The teacher says when the lesson monitor starts a lesson that gets Lark mics (owner, 30 Nov 2026: "it should do it as
-- soon as it gets a file, and not wait for midnight. add a start now button or something that lets the vm know i'm
-- done uploading so it starts").
--
-- Why: the monitor (the VM, nightly.py --watch --remote) takes a lesson within 3 minutes of its recording being
-- complete. Without a mic board it started before the teacher had added the Lark mics, and making the report again
-- with the mics needed the owner to paste SQL that deleted the report and set the run to 'failed'.
--
-- What it adds:
--   lesson_monitor_holds               one row per recording: a HOLD, set when the teacher opens "Add Lark mics" (or a
--                                      mic import starts), released by "Done, transcribe now". A hold LAPSES by itself
--                                      6 hours after it was set, so a forgotten one never blocks a lesson for good.
--   lesson_monitor_hold(rec)           sets (or renews) the hold. The lesson's teacher or an admin (recorder_can_listen).
--   lesson_monitor_start_now(rec, replace_report)
--                                      releases the hold. With no report yet the monitor takes the lesson at its next
--                                      poll (a failed run is marked 'rerun_requested' so the VM tries it again now).
--                                      With a report, only when replace_report is true (the page asks first): the
--                                      report is deleted as lesson_monitor_delete_report does (its teacher or an
--                                      admin; audited 'report_deleted', reason rerun_requested; its voice groups go
--                                      with it) and the run is set to 'failed', reason 'rerun_requested' (audited
--                                      'run_recorded'), so the monitor makes it again. Refused while the monitor is
--                                      working on the lesson, once the audio is deleted, and for a lesson the monitor
--                                      would not take (class switched off, recording not readable).
--   lesson_monitor_on_hold(rec)        the VM asks it before downloading (multimic.should_wait): wait while true.
--   lesson_monitor_recording_states(recs)
--                                      for "Recorded in class": per recording the caller may listen to, the hold's end,
--                                      whether the monitor is working on it now, whether a report exists, how many
--                                      mic tracks it used and how many are complete, whether a mic import runs, and
--                                      whether the monitor is switched on for the class on that date.
--                                      Nothing about other teachers' lessons, no run outcomes (those stay admin-only).
--   recorder_transcribed_audio_deletable also waits while a hold is open (patched in place at one marker, as
--                                      20261130140000 did), so the audio is not deleted under a teacher who is adding
--                                      mics to a lesson whose report is already made.
--
-- "Working on it now" (no marker existed): the latest 'audio_download' audit row for the recording (written by
-- lesson_monitor_begin) is newer than every 'report_saved' / 'run_recorded' row and less than 4 hours old (the longest
-- run so far took 2 h 10 min; a run killed by a restart stops counting after 4 h).
--
-- The audit CHECK is not widened (another migration may widen it too, and the later paste would drop the other's
-- actions): a rerun is audited with the existing 'report_deleted' and 'run_recorded' actions; the holds table itself
-- says who set or released a hold, and when.
--
-- PASTE: in the Supabase SQL editor, after 20261130170000. Needs 20261117090000, 20261128120000 and 20261130140000.
-- Idempotent. No edge function to deploy.

BEGIN;

DO $pre$
BEGIN
  IF to_regclass('public.lesson_monitor_reports') IS NULL
     OR to_regclass('public.class_recording_tracks') IS NULL
     OR to_regprocedure('public.lesson_monitor__readable(uuid)') IS NULL
     OR to_regprocedure('public.recorder_mic_import_in_progress(uuid,timestamptz)') IS NULL
     OR to_regprocedure('public.recorder_transcribed_audio_deletable(uuid,timestamptz)') IS NULL
     OR to_regprocedure('public.lesson_monitor__audit(text,uuid,uuid,uuid,uuid,jsonb)') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install: paste 20261117090000, 20261128120000 and 20261130140000 first';
  END IF;
END
$pre$;

-- ================================================================ the hold
CREATE TABLE IF NOT EXISTS public.lesson_monitor_holds (
  recording_id uuid PRIMARY KEY REFERENCES public.class_recordings(id) ON DELETE CASCADE,
  class_id     uuid NOT NULL,
  source       text NOT NULL CHECK (source IN ('teacher', 'import')),
  set_by       uuid,
  set_at       timestamptz NOT NULL DEFAULT now(),
  released_by  uuid,
  released_at  timestamptz
);
ALTER TABLE public.lesson_monitor_holds ENABLE ROW LEVEL SECURITY;
-- Written only by the functions below. Read: whoever may listen to the recording.
DROP POLICY IF EXISTS lesson_monitor_holds_read ON public.lesson_monitor_holds;
CREATE POLICY lesson_monitor_holds_read ON public.lesson_monitor_holds FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.class_recordings r
                  WHERE r.id = lesson_monitor_holds.recording_id AND public.recorder_can_listen(r.class_id, r.session_id)));
-- 20260712023825 revoked the defaults on public: grant explicitly (RLS still refuses every direct write).
GRANT SELECT, INSERT, UPDATE, DELETE ON public.lesson_monitor_holds TO authenticated;
GRANT ALL ON public.lesson_monitor_holds TO service_role;
REVOKE ALL ON public.lesson_monitor_holds FROM anon;

-- "Is the monitor working on this lesson now?" reads the audit by recording.
CREATE INDEX IF NOT EXISTS lesson_monitor_audit_recording_idx
  ON public.lesson_monitor_audit (recording_id, at) WHERE recording_id IS NOT NULL;

-- When an open hold ends (set_at + 6 h); NULL when there is none, it was released, or it lapsed.
CREATE OR REPLACE FUNCTION public.lesson_monitor__hold_until(p_recording uuid, p_now timestamptz DEFAULT now())
RETURNS timestamptz
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $function$
  SELECT h.set_at + interval '6 hours'
    FROM public.lesson_monitor_holds h
   WHERE h.recording_id = p_recording AND h.released_at IS NULL AND h.set_at > p_now - interval '6 hours';
$function$;
-- Granted like recorder_mic_import_in_progress: the deletion rule below calls it from triggers run as the caller. It
-- answers only a time for a recording id.
REVOKE ALL ON FUNCTION public.lesson_monitor__hold_until(uuid, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lesson_monitor__hold_until(uuid, timestamptz) TO authenticated, service_role;

-- The monitor began this lesson (audio_download) and has not yet saved a report or recorded a run since, within 4 h.
CREATE OR REPLACE FUNCTION public.lesson_monitor__running(p_recording uuid, p_now timestamptz DEFAULT now())
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $function$
  SELECT COALESCE((
    SELECT d.at > p_now - interval '4 hours'
           AND NOT EXISTS (SELECT 1 FROM public.lesson_monitor_audit e
                            WHERE e.recording_id = p_recording AND e.action IN ('report_saved', 'run_recorded')
                              AND e.at >= d.at)
      FROM public.lesson_monitor_audit d
     WHERE d.recording_id = p_recording AND d.action = 'audio_download'
     ORDER BY d.at DESC
     LIMIT 1), false);
$function$;
REVOKE ALL ON FUNCTION public.lesson_monitor__running(uuid, timestamptz) FROM PUBLIC, anon, authenticated;

-- ================================================================ the teacher's buttons
CREATE OR REPLACE FUNCTION public.lesson_monitor_hold(p_recording uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  r public.class_recordings%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Sign in first' USING ERRCODE = 'insufficient_privilege'; END IF;
  SELECT * INTO r FROM public.class_recordings WHERE id = p_recording;
  IF NOT FOUND OR NOT public.recorder_can_listen(r.class_id, r.session_id) THEN
    RAISE EXCEPTION 'Only the lesson''s teacher or an admin can hold this lesson' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF r.purpose <> 'lesson' THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_a_lesson');
  END IF;
  IF r.status = 'deleted' OR r.audio_deleted_at IS NOT NULL OR r.deletion_requested_at IS NOT NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'audio_gone');
  END IF;
  INSERT INTO public.lesson_monitor_holds AS h (recording_id, class_id, source, set_by, set_at)
  VALUES (r.id, r.class_id, 'teacher', v_uid, now())
  ON CONFLICT (recording_id) DO UPDATE
    SET source = 'teacher', set_by = v_uid, set_at = now(), released_by = NULL, released_at = NULL;
  RETURN jsonb_build_object('ok', true, 'until', now() + interval '6 hours',
                            'running', public.lesson_monitor__running(r.id));
END;
$$;
REVOKE ALL ON FUNCTION public.lesson_monitor_hold(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lesson_monitor_hold(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.lesson_monitor_start_now(p_recording uuid, p_replace_report boolean DEFAULT false)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_admin boolean;
  r public.class_recordings%ROWTYPE;
  rep public.lesson_monitor_reports%ROWTYPE;
  v_has_report boolean;
  v_run public.lesson_monitor_runs%ROWTYPE;
  v_has_run boolean;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Sign in first' USING ERRCODE = 'insufficient_privilege'; END IF;
  SELECT * INTO r FROM public.class_recordings WHERE id = p_recording;
  IF NOT FOUND OR NOT public.recorder_can_listen(r.class_id, r.session_id) THEN
    RAISE EXCEPTION 'Only the lesson''s teacher or an admin can start this lesson' USING ERRCODE = 'insufficient_privilege';
  END IF;
  v_admin := COALESCE(public.has_role(v_uid, 'admin'::public.app_role), false);
  -- One request at a time per recording (a double tap, two devices).
  PERFORM pg_advisory_xact_lock(hashtextextended('lesson_monitor_start_now:' || r.id::text, 0));

  IF r.purpose <> 'lesson' THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_a_lesson');
  END IF;
  IF r.status = 'deleted' OR r.audio_deleted_at IS NOT NULL OR r.deletion_requested_at IS NOT NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'audio_gone');
  END IF;
  IF public.lesson_monitor__running(r.id) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'running');
  END IF;

  SELECT * INTO rep FROM public.lesson_monitor_reports WHERE recording_id = r.id;
  v_has_report := FOUND;
  SELECT * INTO v_run FROM public.lesson_monitor_runs WHERE recording_id = r.id FOR UPDATE;
  v_has_run := FOUND;

  IF v_has_report OR (v_has_run AND v_run.outcome = 'report_made') THEN
    -- Making it again replaces the report: only after the page has asked.
    IF NOT COALESCE(p_replace_report, false) THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'has_report');
    END IF;
    IF v_has_report AND NOT (rep.teacher_user_id = v_uid OR v_admin) THEN
      RAISE EXCEPTION 'Only the lesson''s teacher or an admin can replace this report' USING ERRCODE = 'insufficient_privilege';
    END IF;
    IF NOT v_has_report AND NOT (public.lesson_monitor__lesson_teacher(r.class_id, r.session_id) = v_uid OR v_admin) THEN
      RAISE EXCEPTION 'Only the lesson''s teacher or an admin can have this lesson transcribed again' USING ERRCODE = 'insufficient_privilege';
    END IF;
    -- Nothing is deleted for a lesson the monitor would not take again.
    IF NOT public.lesson_monitor__readable(r.id) THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'not_readable');
    END IF;
    IF NOT public.lesson_monitor__class_on(r.class_id, r.session_date) THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'class_off');
    END IF;
    IF v_has_report THEN
      DELETE FROM public.lesson_monitor_reports WHERE id = rep.id;
      PERFORM public.lesson_monitor__audit('report_deleted', rep.class_id, rep.recording_id, rep.id, NULL,
        jsonb_build_object('reports', 1, 'reason', 'rerun_requested'));
    END IF;
  ELSIF v_has_run AND v_run.outcome = 'refused' THEN
    -- A refusal (consent missing, no teacher ...) is final: nothing to start.
    UPDATE public.lesson_monitor_holds SET released_by = v_uid, released_at = now()
     WHERE recording_id = r.id AND released_at IS NULL;
    RETURN jsonb_build_object('ok', false, 'reason', 'refused');
  END IF;

  -- A report replaced, or a failed run: the monitor tries again now (its watch loop looks for this reason).
  IF v_has_report OR v_has_run THEN
    INSERT INTO public.lesson_monitor_runs (recording_id, class_id, outcome, reason, by_user, at)
    VALUES (r.id, r.class_id, 'failed', 'rerun_requested', v_uid, now())
    ON CONFLICT (recording_id) DO UPDATE
      SET outcome = 'failed', reason = 'rerun_requested', by_user = EXCLUDED.by_user, at = EXCLUDED.at,
          audio_seconds = NULL, processing_seconds = NULL;
    PERFORM public.lesson_monitor__audit('run_recorded', r.class_id, r.id, NULL, NULL,
      jsonb_build_object('outcome', 'failed', 'reason', 'rerun_requested'));
  END IF;
  UPDATE public.lesson_monitor_holds SET released_by = v_uid, released_at = now()
   WHERE recording_id = r.id AND released_at IS NULL;
  RETURN jsonb_build_object('ok', true, 'replaced', v_has_report);
END;
$$;
REVOKE ALL ON FUNCTION public.lesson_monitor_start_now(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lesson_monitor_start_now(uuid, boolean) TO authenticated;

-- ================================================================ the VM and the page
CREATE OR REPLACE FUNCTION public.lesson_monitor_on_hold(p_recording uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $function$
  SELECT auth.uid() IS NOT NULL
     AND EXISTS (SELECT 1 FROM public.class_recordings r
                  WHERE r.id = p_recording AND public.recorder_can_listen(r.class_id, r.session_id))
     AND public.lesson_monitor__hold_until(p_recording) IS NOT NULL;
$function$;
REVOKE ALL ON FUNCTION public.lesson_monitor_on_hold(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lesson_monitor_on_hold(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.lesson_monitor_recording_states(p_recordings uuid[])
RETURNS TABLE (recording_id uuid, hold_until timestamptz, running boolean, has_report boolean,
               report_mic_tracks integer, mic_tracks integer, importing boolean, monitor_on boolean)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $function$
  SELECT r.id,
         public.lesson_monitor__hold_until(r.id),
         public.lesson_monitor__running(r.id),
         rep.id IS NOT NULL,
         CASE WHEN jsonb_typeof(rep.body -> 'mics' -> 'tracks') = 'array'
              THEN jsonb_array_length(rep.body -> 'mics' -> 'tracks') ELSE 0 END,
         (SELECT count(*)::int FROM public.class_recording_tracks t
           WHERE t.recording_id = r.id AND t.track IN ('mic1', 'mic2', 'mic3', 'mic4') AND t.import_state = 'complete'),
         public.recorder_mic_import_in_progress(r.id),
         public.lesson_monitor__class_on(r.class_id, r.session_date)
    FROM public.class_recordings r
    LEFT JOIN public.lesson_monitor_reports rep ON rep.recording_id = r.id
   WHERE auth.uid() IS NOT NULL
     AND r.id = ANY ((p_recordings)[1:100])
     AND public.recorder_can_listen(r.class_id, r.session_id);
$function$;
REVOKE ALL ON FUNCTION public.lesson_monitor_recording_states(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lesson_monitor_recording_states(uuid[]) TO authenticated;

-- ================================================================ a mic import starting holds the lesson too
CREATE OR REPLACE FUNCTION public.lesson_monitor__hold_on_mic_import()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  BEGIN
    INSERT INTO public.lesson_monitor_holds AS h (recording_id, class_id, source, set_by, set_at)
    SELECT r.id, r.class_id, 'import', auth.uid(), now() FROM public.class_recordings r WHERE r.id = NEW.recording_id
    ON CONFLICT (recording_id) DO UPDATE
      SET source = 'import', set_by = EXCLUDED.set_by, set_at = now(), released_by = NULL, released_at = NULL;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'lesson_monitor__hold_on_mic_import: % (the import goes on)', SQLSTATE;  -- never stops an import
  END;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.lesson_monitor__hold_on_mic_import() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS zz_lesson_monitor_hold_on_mic_import ON public.class_recording_tracks;
CREATE TRIGGER zz_lesson_monitor_hold_on_mic_import
  AFTER INSERT OR UPDATE OF import_state ON public.class_recording_tracks
  FOR EACH ROW
  WHEN (NEW.track IN ('mic1', 'mic2', 'mic3', 'mic4') AND NEW.import_state = 'importing')
  EXECUTE FUNCTION public.lesson_monitor__hold_on_mic_import();

-- ================================================================ no early deletion under a hold
DO $patch$
DECLARE
  v_fn constant text := 'public.recorder_transcribed_audio_deletable(uuid,timestamptz)';
  v_marker constant text := 'AND NOT public.recorder_mic_import_in_progress(r.id, p_now)';
  v_def text;
  v_n integer;
BEGIN
  v_def := pg_get_functiondef(v_fn::regprocedure);
  IF v_def LIKE '%lesson_monitor__hold_until%' THEN
    RETURN;  -- already patched
  END IF;
  v_n := (length(v_def) - length(replace(v_def, v_marker, ''))) / length(v_marker);
  IF v_n <> 1 THEN
    RAISE EXCEPTION 'Refusing to install: % has the marker % % time(s), not once', v_fn, v_marker, v_n;
  END IF;
  EXECUTE replace(v_def, v_marker, v_marker || E'\n      AND public.lesson_monitor__hold_until(r.id, p_now) IS NULL');
END
$patch$;

DO $post$
BEGIN
  IF pg_get_functiondef('public.recorder_transcribed_audio_deletable(uuid,timestamptz)'::regprocedure) NOT LIKE '%lesson_monitor__hold_until%' THEN
    RAISE EXCEPTION 'The deletion rule was not patched as expected: nothing installed';
  END IF;
END
$post$;

COMMIT;
