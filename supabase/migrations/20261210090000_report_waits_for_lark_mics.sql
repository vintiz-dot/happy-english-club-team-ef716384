-- The lesson report waits for the Lark mics by itself, starts by itself once they are in, and is made again by itself
-- when they arrive after it (10 Dec 2026, the audit of the recording chain).
--
-- Why: on each of the last seven lessons with Lark mics (5-9 Dec 2026) the monitor took the lesson two minutes after
-- its recording finished, long before a transmitter was plugged in (Mars, 9 Dec: recording complete 21:08, first
-- transmitter 22:01). It spent 90 minutes on a report without the mics, the transmitters' files waited behind that
-- run, and the report with the mics was made only after a person pressed "Transcribe again with the mics" (23:32 that
-- night; the day after on four lessons). The wait that existed needs the seating chart saved BEFORE the lesson ends
-- (multimic.should_wait, 'lark_import_expected'); it is nearly always saved afterwards, on "Add Lark mics". And a hold
-- set by a mic import ended only on "Done, transcribe now", on the laptop's own release (all FOUR mics, page still
-- open), or after 6 hours (Jupiter, 8 Dec: mics in at 23:09, report at 05:34).
--
-- What changes (the database decides; the lesson server already asks lesson_monitor_on_hold and already honours a
-- 'rerun_requested' run, so it needs no update):
--   1. A lesson whose class used Lark mics in one of its two previous recorded lessons (21 days) is HELD from the
--      moment its recording finishes: lesson_monitor_holds.source 'expected', set by a trigger on class_recordings.
--      It lapses after 6 hours like every hold, and "Done, transcribe now" releases it (no mics today).
--   2. A hold is over, whoever set it, 10 minutes after the last mic is in: at least one transmitter's track is
--      complete, nothing is being sent or made into a track, and both the newest track and the hold are 10 minutes
--      old (lesson_monitor__mics_in, lesson_monitor__hold_until). Nobody presses anything. The students' mic of the
--      two-channel kit (file students-mic-*.wav, sent by the laptop a minute after the lesson) does not count as a
--      transmitter while Lark mics are expected.
--   3. A report made before a mic was in is made again by itself: lesson_monitor__redo_with_late_mics, every 5
--      minutes (pg_cron). Only when nobody has worked on it: no voice question answered by a person, the parents'
--      lesson report not approved, the audio kept, the class on, nothing in progress. It does what "Transcribe again
--      with the mics" does (report deleted and audited, run failed / rerun_requested), with detail.by 'late_mics'.
--      A mic counts only when it is not in the report AND was finished after that run began, so a mic the engine
--      left out on purpose never makes it loop.
--
-- Applied by the automatic deploy. Safe to run twice. No edge function. Test: scripts/pgtest/report-waits-for-mics.test.mjs.

BEGIN;

DO $pre$
BEGIN
  IF to_regclass('public.lesson_monitor_holds') IS NULL
     OR to_regclass('public.lark_raw_uploads') IS NULL
     OR to_regclass('public.lesson_monitor_voice_groups') IS NULL
     OR to_regprocedure('public.lesson_monitor__hold_until(uuid,timestamptz)') IS NULL
     OR to_regprocedure('public.lesson_monitor__running(uuid,timestamptz)') IS NULL
     OR to_regprocedure('public.lesson_monitor__readable(uuid)') IS NULL
     OR to_regprocedure('public.recorder_mic_import_in_progress(uuid,timestamptz)') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install: needs 20261130190000 (the hold), 20261205170000 (files sent whole) and 20261127110000 (voice groups)';
  END IF;
END
$pre$;

-- ================================================================ 1. a third kind of hold
ALTER TABLE public.lesson_monitor_holds DROP CONSTRAINT IF EXISTS lesson_monitor_holds_source_check;
ALTER TABLE public.lesson_monitor_holds ADD CONSTRAINT lesson_monitor_holds_source_check
  CHECK (source IN ('teacher', 'import', 'expected'));

-- The students' mic of the two-channel kit is sent as a Lark track by the laptop itself (src/lib/studentChannel.ts);
-- its one file is named by studentWavName (src/lib/recorder/twoChannel.ts). 20261209020000 tells it the same way.
CREATE OR REPLACE FUNCTION public.lesson_monitor__students_mic(p_source jsonb)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $function$
  SELECT COALESCE(p_source #>> '{files,0,name}', '') LIKE 'students-mic-%';
$function$;
REVOKE ALL ON FUNCTION public.lesson_monitor__students_mic(jsonb) FROM PUBLIC, anon, authenticated;

-- A Lark transmitter was added to this lesson, or is on its way (a track of any state, or files sent whole).
CREATE OR REPLACE FUNCTION public.lesson_monitor__lark_used(p_recording uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $function$
  SELECT EXISTS (SELECT 1 FROM public.class_recording_tracks t
                  WHERE t.recording_id = p_recording AND t.track ~ '^mic[1-8]$'
                    AND NOT public.lesson_monitor__students_mic(t.source))
      OR EXISTS (SELECT 1 FROM public.lark_raw_uploads u
                  WHERE u.recording_id = p_recording AND u.state <> 'failed'
                    AND NOT public.lesson_monitor__students_mic(u.source));
$function$;
REVOKE ALL ON FUNCTION public.lesson_monitor__lark_used(uuid) FROM PUBLIC, anon, authenticated;

-- The class used Lark mics in one of its two previous recorded lessons, at most 21 days back: they are expected again.
CREATE OR REPLACE FUNCTION public.lesson_monitor__lark_expected(p_recording uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $function$
  SELECT EXISTS (
    SELECT 1
      FROM (SELECT p.id
              FROM public.class_recordings r
              JOIN public.class_recordings p
                ON p.class_id = r.class_id AND p.id <> r.id AND p.purpose = 'lesson'
               AND p.started_at IS NOT NULL
               AND p.scheduled_start < r.scheduled_start
               AND p.session_date >= r.session_date - 21
             WHERE r.id = p_recording
             ORDER BY p.scheduled_start DESC
             LIMIT 2) prev
     WHERE public.lesson_monitor__lark_used(prev.id));
$function$;
REVOKE ALL ON FUNCTION public.lesson_monitor__lark_expected(uuid) FROM PUBLIC, anon, authenticated;

-- ================================================================ 2. "the mics are in"
-- At least one mic track is complete (a transmitter's; the students' mic alone only when no Lark mics are expected),
-- nothing is importing, no file sent whole is on its way or waiting for the server, and the newest complete track is
-- 10 minutes old. The wait for files sent whole is the lesson server's own rule (lark_raw.in_progress): a row whose
-- track already exists is the import's business, and an upload nobody touched for 6 hours is given up on.
CREATE OR REPLACE FUNCTION public.lesson_monitor__mics_in(p_recording uuid, p_now timestamptz DEFAULT now())
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $function$
  SELECT EXISTS (SELECT 1 FROM public.class_recording_tracks t
                  WHERE t.recording_id = p_recording AND t.track ~ '^mic[1-8]$' AND t.import_state = 'complete'
                    AND (NOT public.lesson_monitor__students_mic(t.source)
                         OR NOT public.lesson_monitor__lark_expected(p_recording)))
     AND NOT public.recorder_mic_import_in_progress(p_recording, p_now)
     AND NOT EXISTS (SELECT 1 FROM public.lark_raw_uploads u
                      WHERE u.recording_id = p_recording
                        AND (u.state IN ('uploaded', 'processing')
                             OR (u.state = 'uploading' AND u.updated_at > p_now - interval '6 hours'))
                        AND NOT EXISTS (SELECT 1 FROM public.class_recording_tracks t
                                         WHERE t.recording_id = u.recording_id AND t.track = 'mic' || u.transmitter))
     AND NOT EXISTS (SELECT 1 FROM public.class_recording_tracks t
                      WHERE t.recording_id = p_recording AND t.track ~ '^mic[1-8]$' AND t.import_state = 'complete'
                        AND COALESCE(t.import_completed_at, t.import_updated_at) > p_now - interval '10 minutes');
$function$;
REVOKE ALL ON FUNCTION public.lesson_monitor__mics_in(uuid, timestamptz) FROM PUBLIC, anon, authenticated;

-- When an open hold ends by itself (set_at + 6 h); NULL when there is none, it was released, it lapsed, or the mics
-- are in and the hold is 10 minutes old (a hold set while everything is already in gives 10 minutes to add another).
-- Same grants as before: the deletion rule calls it from triggers run as the caller; it answers only a time.
CREATE OR REPLACE FUNCTION public.lesson_monitor__hold_until(p_recording uuid, p_now timestamptz DEFAULT now())
RETURNS timestamptz
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $function$
  SELECT h.set_at + interval '6 hours'
    FROM public.lesson_monitor_holds h
   WHERE h.recording_id = p_recording AND h.released_at IS NULL AND h.set_at > p_now - interval '6 hours'
     AND NOT (h.set_at <= p_now - interval '10 minutes' AND public.lesson_monitor__mics_in(p_recording, p_now));
$function$;
REVOKE ALL ON FUNCTION public.lesson_monitor__hold_until(uuid, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lesson_monitor__hold_until(uuid, timestamptz) TO authenticated, service_role;

-- ================================================================ 1b. held from the moment the recording finishes
CREATE OR REPLACE FUNCTION public.lesson_monitor__hold_for_expected_mics()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  BEGIN
    IF NEW.purpose = 'lesson'
       AND NEW.audio_deleted_at IS NULL AND NEW.deletion_requested_at IS NULL
       AND public.lesson_monitor__readable(NEW.id)
       AND public.lesson_monitor__class_on(NEW.class_id, NEW.session_date)
       AND public.lesson_monitor__lark_expected(NEW.id) THEN
      -- A hold that is there already (the teacher's, an import's, one released on purpose) stands as it is.
      INSERT INTO public.lesson_monitor_holds (recording_id, class_id, source, set_by, set_at)
      VALUES (NEW.id, NEW.class_id, 'expected', NULL, now())
      ON CONFLICT (recording_id) DO NOTHING;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'lesson_monitor__hold_for_expected_mics: % (the recording goes on)', SQLSTATE;  -- never stops a recording
  END;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.lesson_monitor__hold_for_expected_mics() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS zz_lesson_monitor_expect_lark ON public.class_recordings;
CREATE TRIGGER zz_lesson_monitor_expect_lark
  AFTER UPDATE OF status ON public.class_recordings
  FOR EACH ROW
  WHEN (NEW.status IN ('complete', 'abandoned') AND OLD.status IS DISTINCT FROM NEW.status)
  EXECUTE FUNCTION public.lesson_monitor__hold_for_expected_mics();

-- ================================================================ 3. a report made before its mics is made again
-- What "Transcribe again with the mics" does (lesson_monitor_start_now with replace), for the lessons where nobody
-- has to be asked. Returns the recordings it put back. Called by pg_cron; nobody else may call it.
CREATE OR REPLACE FUNCTION public.lesson_monitor__redo_with_late_mics(p_now timestamptz DEFAULT now())
RETURNS uuid[]
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  x record;
  v_approved boolean;
  v_out uuid[] := '{}';
BEGIN
  FOR x IN
    SELECT r.id AS recording_id, r.class_id, r.session_id, r.session_date, rep.id AS report_id, rep.made_by, rep.teacher_user_id, rep.body,
           COALESCE((SELECT max(a.at) FROM public.lesson_monitor_audit a
                      WHERE a.recording_id = r.id AND a.action = 'audio_download' AND a.at <= rep.made_at), rep.made_at) AS began
      FROM public.class_recordings r
      JOIN public.lesson_monitor_reports rep ON rep.recording_id = r.id
     WHERE r.purpose = 'lesson'
       AND r.session_date >= (p_now AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - 7
       AND r.status <> 'deleted' AND r.audio_deleted_at IS NULL AND r.deletion_requested_at IS NULL
     ORDER BY rep.made_at
  LOOP
    -- A mic that is not in the report and was finished after the run that made the report began.
    CONTINUE WHEN NOT EXISTS (
      SELECT 1 FROM public.class_recording_tracks t
       WHERE t.recording_id = x.recording_id AND t.track ~ '^mic[1-8]$' AND t.import_state = 'complete'
         AND COALESCE(t.import_completed_at, t.import_updated_at) > x.began
         AND NOT (CASE WHEN jsonb_typeof(x.body -> 'mics' -> 'tracks') = 'array'
                       THEN (x.body -> 'mics' -> 'tracks') ? t.track ELSE false END));
    CONTINUE WHEN NOT public.lesson_monitor__mics_in(x.recording_id, p_now);
    CONTINUE WHEN public.lesson_monitor__running(x.recording_id, p_now);
    CONTINUE WHEN NOT public.lesson_monitor__readable(x.recording_id);
    CONTINUE WHEN NOT public.lesson_monitor__class_on(x.class_id, x.session_date);
    -- Nobody has worked on it: a person's answer to a voice question would go with the report.
    CONTINUE WHEN EXISTS (SELECT 1 FROM public.lesson_monitor_voice_groups g
                           WHERE g.report_id = x.report_id AND g.answer IS NOT NULL
                             AND to_jsonb(g) ->> 'answer_source' IS DISTINCT FROM 'auto');
    -- The parents' lesson report is approved: the lesson is finished business; the button stays for the teacher.
    v_approved := false;
    IF to_regclass('public.lesson_reports') IS NOT NULL AND x.session_id IS NOT NULL THEN
      EXECUTE 'SELECT EXISTS (SELECT 1 FROM public.lesson_reports lr WHERE lr.session_id = $1)' INTO v_approved USING x.session_id;
    END IF;
    CONTINUE WHEN v_approved;

    DELETE FROM public.lesson_monitor_reports WHERE id = x.report_id;
    PERFORM public.lesson_monitor__audit('report_deleted', x.class_id, x.recording_id, x.report_id, NULL,
      jsonb_build_object('reports', 1, 'reason', 'rerun_requested', 'by', 'late_mics'));
    INSERT INTO public.lesson_monitor_runs (recording_id, class_id, outcome, reason, by_user, at)
    VALUES (x.recording_id, x.class_id, 'failed', 'rerun_requested', COALESCE(x.made_by, x.teacher_user_id), p_now)
    ON CONFLICT (recording_id) DO UPDATE
      SET outcome = 'failed', reason = 'rerun_requested', by_user = EXCLUDED.by_user, at = EXCLUDED.at,
          audio_seconds = NULL, processing_seconds = NULL;
    PERFORM public.lesson_monitor__audit('run_recorded', x.class_id, x.recording_id, NULL, NULL,
      jsonb_build_object('outcome', 'failed', 'reason', 'rerun_requested', 'by', 'late_mics'));
    v_out := v_out || x.recording_id;
  END LOOP;
  RETURN v_out;
END;
$$;
REVOKE ALL ON FUNCTION public.lesson_monitor__redo_with_late_mics(timestamptz) FROM PUBLIC, anon, authenticated;

DO $do$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'lesson-monitor-late-mics';
    PERFORM cron.schedule('lesson-monitor-late-mics', '2-59/5 * * * *', 'SELECT public.lesson_monitor__redo_with_late_mics()');
  END IF;
END
$do$;

COMMIT;
