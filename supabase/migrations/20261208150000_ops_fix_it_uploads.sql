-- Admin > Fix it, uploads part (owner, 8 Dec 2026: "a failed upload needs a reason and a solution on the app").
--
-- Three admin-only buttons for a Lark mic's whole-file upload (lark_raw_uploads), a log of every press, and a way for
-- the page to log the presses of the buttons that already existed. Each function checks everything again when
-- pressed and, when its button no longer fits, changes nothing and answers a reason the page says in words. None
-- touches a transmitter, a lesson's report, its audio or a mic track, and no function that already exists changes.
--
--   ops_lark_tidy(upload)    The mic's track is COMPLETE, but its upload row was left 'uploading' or 'failed', or
--                            its original WAV files are still kept (8 Dec 2026: 5 such rows, from 5 Dec 5623947a
--                            mics 3-4, 7 Dec Venus mics 2-3 and Mars mic 3, about 4 GB of files). Marks the row
--                            done and answers the paths of its files still recorded in file_objects; the page then
--                            deletes those through the files Worker (op delete: an admin may delete in lark-raw), as
--                            the lesson monitor does after it makes a track (lark_raw.delete_raw). A row's error and
--                            processed_at are kept as they were.
--   ops_lark_resend(upload)  Files counted as sent are not in storage (Venus, 7 Dec 2026: "HTTP 404: No such file":
--                            the records were someone else's, with no file behind them). The row goes back to
--                            'uploading', open to any account that may record the lesson (updated_at 31 min back:
--                            lark_raw_begin hands over a row untouched for 30 min), and the files' records are given
--                            to the row's uploader. When the transmitter is plugged into the classroom laptop, the
--                            HEC Classroom app sends the row again: the Worker re-signs a file whose record is the
--                            caller's own with nothing behind it, and skips a file that is there. (The transmitter
--                            still holds its files: the app clears only files of a complete track.)
--   ops_lark_retry(upload)   The server refused the mic, and the reason is gone now (a child's recording consent was
--                            missing; a dropped line): back in the server's queue ('uploaded'). Only when every file
--                            is recorded at its size, recording is on for the class with current wording, and every
--                            child enrolled that day has recording consent: recorder_lark_begin's own checks.
--   ops_fix_note(...)        The page logs a press of a button that already existed (start now, make again, consent,
--                            try again, deleting a tidied upload's files) with the answer it got.
--   ops_fix_log              Every press: who, when, which lesson and mic, what, the answer. Admins read it.
--
-- Safe to paste twice. Needs the recorder (20261112100000), the Lark tracks (20261128120000) and the whole-file
-- uploads (20261205170000). Independent of 20261208140000 (the lessons part).

DO $pre$
BEGIN
  IF to_regclass('public.lark_raw_uploads') IS NULL
     OR to_regclass('public.file_objects') IS NULL
     OR to_regprocedure('public.recorder__children_without_consent(uuid,date)') IS NULL
     OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public'
                    AND table_name = 'class_recording_tracks' AND column_name = 'import_state') THEN
    RAISE EXCEPTION 'Refusing to install: the recorder, its Lark tracks (20261128120000) and whole-file uploads (20261205170000) come first';
  END IF;
END
$pre$;

BEGIN;

CREATE TABLE IF NOT EXISTS public.ops_fix_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  at timestamptz NOT NULL DEFAULT now(),
  by_user uuid,
  action text NOT NULL,
  recording_id uuid,
  mic integer CHECK (mic IS NULL OR mic BETWEEN 1 AND 4),
  ok boolean NOT NULL,
  detail jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS ops_fix_log_at ON public.ops_fix_log (at DESC);
ALTER TABLE public.ops_fix_log ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ops_fix_log_admin_read ON public.ops_fix_log;
CREATE POLICY ops_fix_log_admin_read ON public.ops_fix_log FOR SELECT TO authenticated
  USING (COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false));
-- Rows are added only by the functions below (no write policy: a direct write is refused even with this grant).
GRANT SELECT ON public.ops_fix_log TO authenticated;
GRANT ALL ON public.ops_fix_log TO service_role;

CREATE OR REPLACE FUNCTION public.ops_fix__admin() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $f$
  SELECT auth.uid() IS NOT NULL AND COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false);
$f$;
REVOKE ALL ON FUNCTION public.ops_fix__admin() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.ops_fix__log(p_action text, p_recording uuid, p_mic integer, p_answer jsonb, p_detail jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
BEGIN
  INSERT INTO public.ops_fix_log (by_user, action, recording_id, mic, ok, detail)
  VALUES (auth.uid(), p_action, p_recording, p_mic, COALESCE((p_answer ->> 'ok')::boolean, false),
          COALESCE(p_detail, '{}'::jsonb) || p_answer);
  RETURN p_answer;
END
$f$;
REVOKE ALL ON FUNCTION public.ops_fix__log(text, uuid, integer, jsonb, jsonb) FROM PUBLIC, anon, authenticated;

-- A complete track's leftover upload: row done, and the paths of its files still recorded, for the page to delete.
CREATE OR REPLACE FUNCTION public.ops_lark_tidy(p_upload uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public SET row_security = off AS $f$
DECLARE
  u public.lark_raw_uploads%ROWTYPE;
  v_paths jsonb;
  v_bytes bigint;
BEGIN
  IF NOT public.ops_fix__admin() THEN
    RAISE EXCEPTION 'Only an admin can tidy an upload' USING ERRCODE = 'insufficient_privilege';
  END IF;
  SELECT * INTO u FROM public.lark_raw_uploads WHERE id = p_upload FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'reason', 'not_found'); END IF;
  IF NOT EXISTS (SELECT 1 FROM public.class_recording_tracks t WHERE t.recording_id = u.recording_id
                 AND t.track = 'mic' || u.transmitter AND t.import_state = 'complete') THEN
    RETURN public.ops_fix__log('lark_tidy', u.recording_id, u.transmitter,
      jsonb_build_object('ok', false, 'reason', 'track_not_complete'));
  END IF;
  IF u.state = 'processing' AND u.updated_at > now() - interval '2 hours' THEN
    RETURN public.ops_fix__log('lark_tidy', u.recording_id, u.transmitter, jsonb_build_object('ok', false, 'reason', 'busy'));
  END IF;
  SELECT COALESCE(jsonb_agg(o.path ORDER BY o.path), '[]'::jsonb), COALESCE(sum(o.size_bytes), 0)
    INTO v_paths, v_bytes
    FROM public.file_objects o
   WHERE o.bucket_id = 'lark-raw'
     AND o.path IN (SELECT f ->> 'path' FROM jsonb_array_elements(u.layout -> 'files') f);
  IF u.state <> 'done' THEN
    UPDATE public.lark_raw_uploads SET state = 'done', updated_at = now() WHERE id = u.id;
  END IF;
  RETURN public.ops_fix__log('lark_tidy', u.recording_id, u.transmitter,
    jsonb_build_object('ok', true, 'was', u.state, 'paths', v_paths, 'bytes', v_bytes),
    jsonb_build_object('error_was', u.error));
END
$f$;
REVOKE ALL ON FUNCTION public.ops_lark_tidy(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ops_lark_tidy(uuid) TO authenticated;

-- Files counted as sent but not in storage: the laptop sends the row again.
CREATE OR REPLACE FUNCTION public.ops_lark_resend(p_upload uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public SET row_security = off AS $f$
DECLARE
  u public.lark_raw_uploads%ROWTYPE;
  r public.class_recordings%ROWTYPE;
  v_given integer;
BEGIN
  IF NOT public.ops_fix__admin() THEN
    RAISE EXCEPTION 'Only an admin can ask for an upload again' USING ERRCODE = 'insufficient_privilege';
  END IF;
  SELECT * INTO u FROM public.lark_raw_uploads WHERE id = p_upload FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'reason', 'not_found'); END IF;
  SELECT * INTO r FROM public.class_recordings WHERE id = u.recording_id;
  IF r.audio_deleted_at IS NOT NULL OR r.deletion_requested_at IS NOT NULL THEN
    RETURN public.ops_fix__log('lark_resend', u.recording_id, u.transmitter, jsonb_build_object('ok', false, 'reason', 'audio_gone'));
  END IF;
  IF EXISTS (SELECT 1 FROM public.class_recording_tracks t WHERE t.recording_id = u.recording_id
             AND t.track = 'mic' || u.transmitter AND t.import_state = 'complete') THEN
    RETURN public.ops_fix__log('lark_resend', u.recording_id, u.transmitter, jsonb_build_object('ok', false, 'reason', 'track_complete'));
  END IF;
  IF u.state = 'uploading' THEN
    RETURN public.ops_fix__log('lark_resend', u.recording_id, u.transmitter, jsonb_build_object('ok', false, 'reason', 'already_waiting'));
  END IF;
  IF u.state = 'processing' AND u.updated_at > now() - interval '2 hours' THEN
    RETURN public.ops_fix__log('lark_resend', u.recording_id, u.transmitter, jsonb_build_object('ok', false, 'reason', 'busy'));
  END IF;
  IF u.state = 'uploaded' AND u.error IS NULL THEN
    RETURN public.ops_fix__log('lark_resend', u.recording_id, u.transmitter, jsonb_build_object('ok', false, 'reason', 'waiting_for_server'));
  END IF;
  IF u.state = 'done' THEN
    RETURN public.ops_fix__log('lark_resend', u.recording_id, u.transmitter, jsonb_build_object('ok', false, 'reason', 'done'));
  END IF;

  UPDATE public.file_objects o SET owner = u.uploaded_by
   WHERE o.bucket_id = 'lark-raw' AND o.owner IS DISTINCT FROM u.uploaded_by
     AND o.path IN (SELECT f ->> 'path' FROM jsonb_array_elements(u.layout -> 'files') f);
  GET DIAGNOSTICS v_given = ROW_COUNT;
  UPDATE public.lark_raw_uploads
     SET state = 'uploading', error = NULL, uploaded_at = NULL, processed_at = NULL,
         updated_at = now() - interval '31 minutes'
   WHERE id = u.id;
  RETURN public.ops_fix__log('lark_resend', u.recording_id, u.transmitter,
    jsonb_build_object('ok', true, 'was', u.state, 'records_given', v_given),
    jsonb_build_object('error_was', u.error));
END
$f$;
REVOKE ALL ON FUNCTION public.ops_lark_resend(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ops_lark_resend(uuid) TO authenticated;

-- A refusal whose reason is gone: back in the server's queue.
CREATE OR REPLACE FUNCTION public.ops_lark_retry(p_upload uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public SET row_security = off AS $f$
DECLARE
  u public.lark_raw_uploads%ROWTYPE;
  r public.class_recordings%ROWTYPE;
  v_missing integer;
  v_on boolean;
BEGIN
  IF NOT public.ops_fix__admin() THEN
    RAISE EXCEPTION 'Only an admin can put an upload back in the queue' USING ERRCODE = 'insufficient_privilege';
  END IF;
  SELECT * INTO u FROM public.lark_raw_uploads WHERE id = p_upload FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'reason', 'not_found'); END IF;
  IF u.state <> 'failed' THEN
    RETURN public.ops_fix__log('lark_retry', u.recording_id, u.transmitter, jsonb_build_object('ok', false, 'reason', 'not_failed', 'state', u.state));
  END IF;
  SELECT * INTO r FROM public.class_recordings WHERE id = u.recording_id;
  IF r.audio_deleted_at IS NOT NULL OR r.deletion_requested_at IS NOT NULL THEN
    RETURN public.ops_fix__log('lark_retry', u.recording_id, u.transmitter, jsonb_build_object('ok', false, 'reason', 'audio_gone'));
  END IF;
  IF EXISTS (SELECT 1 FROM public.class_recording_tracks t WHERE t.recording_id = u.recording_id
             AND t.track = 'mic' || u.transmitter AND t.import_state = 'complete') THEN
    RETURN public.ops_fix__log('lark_retry', u.recording_id, u.transmitter, jsonb_build_object('ok', false, 'reason', 'track_complete'));
  END IF;
  SELECT count(*) INTO v_missing FROM jsonb_array_elements(u.layout -> 'files') f
   WHERE NOT EXISTS (SELECT 1 FROM public.file_objects o WHERE o.bucket_id = 'lark-raw' AND o.path = f ->> 'path'
                     AND o.size_bytes = (f ->> 'bytes')::bigint);
  IF v_missing > 0 THEN
    RETURN public.ops_fix__log('lark_retry', u.recording_id, u.transmitter, jsonb_build_object('ok', false, 'reason', 'files_missing', 'missing', v_missing));
  END IF;
  SELECT (s.recording_enabled IS TRUE AND s.consent_wording_version IS NOT DISTINCT FROM
          (SELECT rs.consent_wording_version FROM public.recorder_settings rs WHERE rs.id = 1))
    INTO v_on FROM public.class_recording_settings s WHERE s.class_id = r.class_id;
  IF v_on IS NOT TRUE THEN
    RETURN public.ops_fix__log('lark_retry', u.recording_id, u.transmitter, jsonb_build_object('ok', false, 'reason', 'recording_off'));
  END IF;
  v_missing := public.recorder__children_without_consent(r.class_id, r.session_date);
  IF v_missing IS NULL OR v_missing > 0 THEN
    RETURN public.ops_fix__log('lark_retry', u.recording_id, u.transmitter, jsonb_build_object('ok', false, 'reason', 'consent_missing', 'missing', v_missing));
  END IF;

  UPDATE public.lark_raw_uploads
     SET state = 'uploaded', error = NULL, processed_at = NULL, uploaded_at = COALESCE(uploaded_at, now()), updated_at = now()
   WHERE id = u.id;
  RETURN public.ops_fix__log('lark_retry', u.recording_id, u.transmitter, jsonb_build_object('ok', true),
    jsonb_build_object('error_was', u.error));
END
$f$;
REVOKE ALL ON FUNCTION public.ops_lark_retry(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ops_lark_retry(uuid) TO authenticated;

-- The page logs a press of a button that already existed, with the answer it got.
CREATE OR REPLACE FUNCTION public.ops_fix_note(p_action text, p_recording uuid, p_mic integer, p_answer jsonb)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
BEGIN
  IF NOT public.ops_fix__admin() THEN
    RAISE EXCEPTION 'Only an admin can add to the Fix it log' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_action IS NULL OR p_action NOT IN ('start_now', 'remake', 'retry_run', 'consent', 'retry_refused', 'lark_tidy_files') THEN
    RAISE EXCEPTION 'Not a Fix it button: %', p_action;
  END IF;
  IF p_mic IS NOT NULL AND p_mic NOT BETWEEN 1 AND 4 THEN RAISE EXCEPTION 'A mic is 1 to 4'; END IF;
  IF p_answer IS NULL OR jsonb_typeof(p_answer) <> 'object' OR pg_column_size(p_answer) > 4096 THEN
    RAISE EXCEPTION 'The answer is a small object';
  END IF;
  PERFORM public.ops_fix__log(p_action, p_recording, p_mic,
    jsonb_build_object('ok', COALESCE((p_answer ->> 'ok')::boolean, false)) || (p_answer - 'ok'));
END
$f$;
REVOKE ALL ON FUNCTION public.ops_fix_note(text, uuid, integer, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ops_fix_note(text, uuid, integer, jsonb) TO authenticated;

COMMIT;
