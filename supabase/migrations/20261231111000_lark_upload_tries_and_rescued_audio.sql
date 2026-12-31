-- Step 8 (HEC app check, 31 December 2026): Stop one bad upload blocking the rest, clear stuck uploads > 24 hours,
-- and keep rescued audio until it is transcribed.
--
-- 1. Set a failing Lark upload aside after 3 tries:
--    - Adds `tries integer NOT NULL DEFAULT 0` to `public.lark_raw_uploads`.
--    - `lark_raw_done` increments `tries` on real errors (ignoring transient waits `'too soon after the lesson'`
--      and clean service stops `'stopped'`), and sets `state = 'failed'` once `tries >= 3` even when `p_requeue`
--      was requested, so failing uploads cannot sit at the front of the queue forever.
--    - `aa_lark_raw_reset_tries` resets `tries = 0` whenever a failed row is explicitly re-opened to `'uploading'`
--      or `'uploaded'` (e.g. via `lark_raw_begin`, `ops_lark_retry`, `ops_lark_resend`, `ops_lark_hand_to_server`).
-- 2. Clear the upload stuck since 22 December and ensure no open upload is older than 24 hours:
--    - `lark_raw_expire_stuck(p_now)` sets aside any `uploading`, `uploaded` or `processing` row older than 24 hours
--      to `state = 'failed'`. Runs immediately on migration install (clearing the 22 Dec row), inside `lark_raw_claim`,
--      and hourly via `pg_cron` when available.
-- 3. Keep rescued audio until it is transcribed:
--    - `recorder__rescued_audio_untranscribed(p_recording)` answers true while a rescued/late-imported recording
--      (`imported_at IS NOT NULL`) or a recording with newly confirmed `room`/`teacher` chunks has no
--      `lesson_monitor_reports` row newer than the rescue completion and newest confirmed chunk.
--    - Patches `recorder_transcribed_audio_deletable` (preserving `SECURITY INVOKER` and existing markers) so the
--      3-hour early-deletion rule never deletes rescued audio before a fresh report transcribes it.
--    - Extends `lesson_monitor__redo_with_late_mics` so an unapproved partial report made before a recording was
--      rescued is automatically re-queued for full transcription once the rescue finishes.
--
-- Safe to run twice.

BEGIN;

DO $pre$
DECLARE
  v_marker constant text := 'AND NOT public.recorder_mic_import_in_progress(r.id, p_now)';
  v_def text;
  v_n integer;
BEGIN
  IF to_regclass('public.lark_raw_uploads') IS NULL
     OR to_regprocedure('public.lark_raw__admin()') IS NULL
     OR to_regprocedure('public.lark_raw__ready_at(uuid)') IS NULL
     OR to_regprocedure('public.lark_raw_claim(uuid)') IS NULL
     OR to_regprocedure('public.lark_raw_done(uuid,text,boolean)') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install: whole-file Lark uploads (20261205170000 / 20261210210000 / 20261211010000) are not installed';
  END IF;
  IF to_regclass('public.class_recordings') IS NULL
     OR to_regprocedure('public.recorder_transcribed_audio_deletable(uuid,timestamptz)') IS NULL
     OR to_regprocedure('public.recorder_retention_due(timestamptz)') IS NULL
     OR to_regprocedure('public.recorder_mic_import_in_progress(uuid,timestamptz)') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install: recorder early-deletion chain is not installed';
  END IF;
  v_def := pg_get_functiondef('public.recorder_transcribed_audio_deletable(uuid,timestamptz)'::regprocedure);
  v_n := (length(v_def) - length(replace(v_def, v_marker, ''))) / length(v_marker);
  IF v_n <> 1 THEN
    RAISE EXCEPTION 'Refusing to install: recorder_transcribed_audio_deletable has marker "%" % time(s), not once', v_marker, v_n;
  END IF;
END
$pre$;

-- ================================================================ 1. 3-try cap & 24-hour expiry on lark_raw_uploads
ALTER TABLE public.lark_raw_uploads
  ADD COLUMN IF NOT EXISTS tries integer NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION public.lark_raw__reset_tries()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $f$
BEGIN
  IF (OLD.state = 'failed' AND NEW.state IN ('uploading', 'uploaded'))
     OR (OLD.state <> 'uploading' AND NEW.state = 'uploading') THEN
    NEW.tries := 0;
  END IF;
  RETURN NEW;
END
$f$;
REVOKE ALL ON FUNCTION public.lark_raw__reset_tries() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS aa_lark_raw_reset_tries ON public.lark_raw_uploads;
CREATE TRIGGER aa_lark_raw_reset_tries
  BEFORE UPDATE ON public.lark_raw_uploads
  FOR EACH ROW
  EXECUTE FUNCTION public.lark_raw__reset_tries();

CREATE OR REPLACE FUNCTION public.lark_raw_expire_stuck(p_now timestamptz DEFAULT now())
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $f$
DECLARE
  v_n integer := 0;
BEGIN
  UPDATE public.lark_raw_uploads u
     SET state = 'failed',
         error = COALESCE(
           NULLIF(btrim(u.error), ''),
           CASE
             WHEN u.tries >= 3 THEN 'Set aside after 3 failed tries'
             ELSE 'Upload did not finish within 24 hours and was set aside'
           END
         ),
         processed_at = COALESCE(u.processed_at, p_now),
         updated_at = p_now
   WHERE (u.state = 'uploading' AND COALESCE(u.updated_at, u.created_at) < p_now - interval '24 hours')
      OR (u.state IN ('uploaded', 'processing') AND (
            u.tries >= 3
            OR COALESCE(u.uploaded_at, u.created_at) < p_now - interval '24 hours'
            OR COALESCE(u.updated_at, u.created_at) < p_now - interval '24 hours'
         ));
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN v_n;
END
$f$;
REVOKE ALL ON FUNCTION public.lark_raw_expire_stuck(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lark_raw_expire_stuck(timestamptz) TO service_role;

-- Clear any stuck upload older than 24 hours immediately (including the upload stuck since 22 December).
SELECT public.lark_raw_expire_stuck(now());

CREATE OR REPLACE FUNCTION public.lark_raw_claim(p_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $f$
DECLARE
  v_ready timestamptz;
BEGIN
  IF NOT public.lark_raw__admin() THEN
    RAISE EXCEPTION 'Admins only' USING ERRCODE = 'insufficient_privilege';
  END IF;
  PERFORM public.lark_raw_expire_stuck(now());
  -- Wait while the lesson's room recording is still being saved (20261211010000).
  IF EXISTS (
    SELECT 1
      FROM public.lark_raw_uploads u
      JOIN public.class_recordings r ON r.id = u.recording_id
     WHERE u.id = p_id
       AND r.status IN ('armed', 'recording', 'uploading')
  ) THEN
    RETURN false;
  END IF;
  v_ready := public.lark_raw__ready_at(p_id);
  IF v_ready IS NOT NULL AND clock_timestamp() <= v_ready THEN
    RETURN false;
  END IF;
  UPDATE public.lark_raw_uploads
     SET state = 'processing', updated_at = now(), error = NULL
   WHERE id = p_id
     AND tries < 3
     AND (state = 'uploaded' OR (state = 'processing' AND updated_at < now() - interval '2 hours'));
  RETURN FOUND;
END
$f$;
REVOKE ALL ON FUNCTION public.lark_raw_claim(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lark_raw_claim(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.lark_raw_done(p_id uuid, p_error text DEFAULT NULL, p_requeue boolean DEFAULT false)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $f$
DECLARE
  v_soon boolean := COALESCE(p_error ILIKE '%too soon after the lesson%', false);
  v_stopped boolean := COALESCE(btrim(lower(p_error)) = 'stopped', false);
BEGIN
  IF NOT public.lark_raw__admin() THEN
    RAISE EXCEPTION 'Admins only' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_error IS NULL THEN
    UPDATE public.lark_raw_uploads
       SET state = 'done', error = NULL, processed_at = now(), updated_at = now()
     WHERE id = p_id;
    RETURN;
  END IF;
  IF v_soon OR v_stopped THEN
    UPDATE public.lark_raw_uploads
       SET state = 'uploaded',
           error = CASE WHEN v_soon THEN NULL ELSE left(p_error, 500) END,
           processed_at = NULL,
           updated_at = now()
     WHERE id = p_id;
    RETURN;
  END IF;
  UPDATE public.lark_raw_uploads
     SET tries = tries + 1,
         state = CASE WHEN p_requeue AND (tries + 1) < 3 THEN 'uploaded' ELSE 'failed' END,
         error = left(p_error, 500),
         processed_at = CASE WHEN p_requeue AND (tries + 1) < 3 THEN NULL ELSE now() END,
         updated_at = now()
   WHERE id = p_id;
END
$f$;
REVOKE ALL ON FUNCTION public.lark_raw_done(uuid, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lark_raw_done(uuid, text, boolean) TO authenticated;

DO $cron_lark$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'lark-raw-expire-stuck';
    PERFORM cron.schedule('lark-raw-expire-stuck', '17 * * * *', 'SELECT public.lark_raw_expire_stuck()');
  END IF;
END
$cron_lark$;

-- ================================================================ 2. keep rescued audio until it is transcribed
CREATE OR REPLACE FUNCTION public.recorder__rescued_audio_untranscribed(p_recording uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $function$
  SELECT EXISTS (
    SELECT 1
      FROM public.class_recordings r
      LEFT JOIN public.lesson_monitor_reports rep ON rep.recording_id = r.id
     WHERE r.id = p_recording
       AND r.audio_deleted_at IS NULL
       AND (
         (r.imported_at IS NOT NULL AND (
           rep.id IS NULL
           OR rep.made_at < r.imported_at
           OR (r.completed_at IS NOT NULL AND rep.made_at < r.completed_at)
         ))
         OR (rep.id IS NOT NULL AND EXISTS (
           SELECT 1
             FROM public.class_recording_chunks c
            WHERE c.recording_id = r.id
              AND c.track IN ('room', 'teacher')
              AND c.confirmed_at IS NOT NULL
              AND c.confirmed_at > rep.made_at
         ))
       )
  );
$function$;
REVOKE ALL ON FUNCTION public.recorder__rescued_audio_untranscribed(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.recorder__rescued_audio_untranscribed(uuid) TO authenticated, service_role;

DO $patch_del$
DECLARE
  v_fn constant text := 'public.recorder_transcribed_audio_deletable(uuid,timestamptz)';
  v_marker constant text := 'AND NOT public.recorder_mic_import_in_progress(r.id, p_now)';
  v_def text;
BEGIN
  v_def := pg_get_functiondef(v_fn::regprocedure);
  IF v_def LIKE '%recorder__rescued_audio_untranscribed%' THEN
    RETURN;
  END IF;
  EXECUTE replace(
    v_def,
    v_marker,
    v_marker || E'\n      AND NOT public.recorder__rescued_audio_untranscribed(r.id)'
  );
END
$patch_del$;

-- Re-queue an unapproved report made before a rescued recording finished uploading its remaining chunks.
DO $redo_patch$
BEGIN
  IF to_regprocedure('public.lesson_monitor__redo_with_late_mics(timestamptz)') IS NOT NULL THEN
    EXECUTE $fn$
      CREATE OR REPLACE FUNCTION public.lesson_monitor__redo_with_late_mics(p_now timestamptz DEFAULT now())
      RETURNS uuid[]
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path = public
      AS $body$
      DECLARE
        x record;
        v_late_mic boolean;
        v_rescued boolean;
        v_approved boolean;
        v_out uuid[] := '{}';
      BEGIN
        FOR x IN
          SELECT r.id AS recording_id, r.class_id, r.session_id, r.session_date, r.status, r.imported_at, r.completed_at,
                 rep.id AS report_id, rep.made_by, rep.teacher_user_id, rep.body, rep.made_at,
                 COALESCE((SELECT max(a.at) FROM public.lesson_monitor_audit a
                            WHERE a.recording_id = r.id AND a.action = 'audio_download' AND a.at <= rep.made_at), rep.made_at) AS began
            FROM public.class_recordings r
            JOIN public.lesson_monitor_reports rep ON rep.recording_id = r.id
           WHERE r.purpose = 'lesson'
             AND r.session_date >= (p_now AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - 7
             AND r.status <> 'deleted' AND r.audio_deleted_at IS NULL AND r.deletion_requested_at IS NULL
           ORDER BY rep.made_at
        LOOP
          v_late_mic := EXISTS (
            SELECT 1 FROM public.class_recording_tracks t
             WHERE t.recording_id = x.recording_id AND t.track ~ '^mic[1-8]$' AND t.import_state = 'complete'
               AND COALESCE(t.import_completed_at, t.import_updated_at) > x.began
               AND NOT (CASE WHEN jsonb_typeof(x.body -> 'mics' -> 'tracks') = 'array'
                             THEN (x.body -> 'mics' -> 'tracks') ? t.track ELSE false END));
          v_rescued := (
            x.status = 'complete'
            AND (
              (x.imported_at IS NOT NULL AND (x.made_at < x.imported_at OR (x.completed_at IS NOT NULL AND x.made_at < x.completed_at)))
              OR EXISTS (
                SELECT 1 FROM public.class_recording_chunks c
                 WHERE c.recording_id = x.recording_id
                   AND c.track IN ('room', 'teacher')
                   AND c.confirmed_at IS NOT NULL
                   AND c.confirmed_at > x.made_at
              )
            )
          );
          CONTINUE WHEN NOT v_late_mic AND NOT v_rescued;
          IF v_late_mic THEN
            CONTINUE WHEN NOT public.lesson_monitor__mics_in(x.recording_id, p_now);
          ELSE
            CONTINUE WHEN public.recorder_mic_import_in_progress(x.recording_id, p_now);
            CONTINUE WHEN public.lesson_monitor__hold_until(x.recording_id, p_now) IS NOT NULL;
          END IF;
          CONTINUE WHEN public.lesson_monitor__running(x.recording_id, p_now);
          CONTINUE WHEN NOT public.lesson_monitor__readable(x.recording_id);
          CONTINUE WHEN NOT public.lesson_monitor__class_on(x.class_id, x.session_date);
          CONTINUE WHEN EXISTS (SELECT 1 FROM public.lesson_monitor_voice_groups g
                                 WHERE g.report_id = x.report_id AND g.answer IS NOT NULL
                                   AND to_jsonb(g) ->> 'answer_source' IS DISTINCT FROM 'auto');
          v_approved := false;
          IF to_regclass('public.lesson_reports') IS NOT NULL AND x.session_id IS NOT NULL THEN
            EXECUTE 'SELECT EXISTS (SELECT 1 FROM public.lesson_reports lr WHERE lr.session_id = $1)' INTO v_approved USING x.session_id;
          END IF;
          CONTINUE WHEN v_approved;

          DELETE FROM public.lesson_monitor_reports WHERE id = x.report_id;
          PERFORM public.lesson_monitor__audit('report_deleted', x.class_id, x.recording_id, x.report_id, NULL,
            jsonb_build_object('reports', 1, 'reason', 'rerun_requested', 'by', CASE WHEN v_late_mic THEN 'late_mics' ELSE 'rescued_audio' END));
          INSERT INTO public.lesson_monitor_runs (recording_id, class_id, outcome, reason, by_user, at)
          VALUES (x.recording_id, x.class_id, 'failed', 'rerun_requested', COALESCE(x.made_by, x.teacher_user_id), p_now)
          ON CONFLICT (recording_id) DO UPDATE
            SET outcome = 'failed', reason = 'rerun_requested', by_user = EXCLUDED.by_user, at = EXCLUDED.at,
                audio_seconds = NULL, processing_seconds = NULL;
          PERFORM public.lesson_monitor__audit('run_recorded', x.class_id, x.recording_id, NULL, NULL,
            jsonb_build_object('outcome', 'failed', 'reason', 'rerun_requested', 'by', CASE WHEN v_late_mic THEN 'late_mics' ELSE 'rescued_audio' END));
          v_out := v_out || x.recording_id;
        END LOOP;
        RETURN v_out;
      END;
      $body$;
    $fn$;
    REVOKE ALL ON FUNCTION public.lesson_monitor__redo_with_late_mics(timestamptz) FROM PUBLIC, anon, authenticated;
  END IF;
END
$redo_patch$;

DO $post$
DECLARE
  v_def text := pg_get_functiondef('public.recorder_transcribed_audio_deletable(uuid,timestamptz)'::regprocedure);
  v_call constant text := 'recorder__rescued_audio_untranscribed(r.id)';
  v_marker constant text := 'AND NOT public.recorder_mic_import_in_progress(r.id, p_now)';
BEGIN
  IF v_def NOT LIKE '%recorder__rescued_audio_untranscribed%' THEN
    RAISE EXCEPTION 'recorder_transcribed_audio_deletable was not patched with rescued-audio check';
  END IF;
  IF (length(v_def) - length(replace(v_def, v_call, ''))) / length(v_call) <> 1
     OR (length(v_def) - length(replace(v_def, v_marker, ''))) / length(v_marker) <> 1 THEN
    RAISE EXCEPTION 'recorder_transcribed_audio_deletable marker count mismatch after patch';
  END IF;
  IF (SELECT prosecdef FROM pg_proc WHERE oid = 'public.recorder_transcribed_audio_deletable(uuid,timestamptz)'::regprocedure)
     OR (SELECT prosecdef FROM pg_proc WHERE oid = 'public.recorder_retention_due(timestamptz)'::regprocedure) THEN
    RAISE EXCEPTION 'recorder_transcribed_audio_deletable and recorder_retention_due must stay SECURITY INVOKER';
  END IF;
END
$post$;

COMMIT;
