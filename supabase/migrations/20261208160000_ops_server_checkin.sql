-- Admin > Fix it, the lesson server part (owner, 8 Dec 2026: "i need every fix available through the app").
--
-- The page could not tell a stopped lesson server (the Oracle VM) from a slow one, nor which code it runs, so the
-- owner had to ask. And when the laptop had begun a Lark mic in 4-minute parts and the server, making it from the
-- whole files, heard "Someone else is adding transmitter N" (Mars, 7 Dec 2026), only a hand-written fix moved the
-- mic to the server's account, because nothing recorded which account that is.
--
--   ops_server_checkins       One row per server ('lesson-monitor'): the account it signs in with, the code it runs
--                             ('<commit> <time>', stamped by git archive), when this run began, when it last said
--                             anything, and what it is doing ('idle' between looks, 'working' on a lesson / Lark mics
--                             / phone recordings, 'stopping' at the kill switch). Admins read it.
--   ops_server_checkin(...)   The server's own call (checkin.py), as its admin account: the row above, replaced.
--   ops_lark_hand_to_server(upload)  The mic's track was begun in parts by another account and is not complete, and
--                             the row failed: the track (its parts kept) goes to the account the server checked in
--                             with in the last day, and the row goes back in the server's queue. The server carries on
--                             from the parts already there (recorder_lark_begin resumes for the same account and the
--                             same files; other files are refused there as before). Refused while the track was added
--                             to in the last 30 minutes, or a file is not recorded at its size. Logged (ops_fix_log).
--
-- Safe to paste twice. Needs the Fix it uploads part (20261208150000) for its log.

DO $pre$
BEGIN
  IF to_regclass('public.ops_fix_log') IS NULL
     OR to_regprocedure('public.ops_fix__log(text,uuid,integer,jsonb,jsonb)') IS NULL
     OR to_regclass('public.lark_raw_uploads') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install: paste 20261208150000_ops_fix_it_uploads.sql first';
  END IF;
END
$pre$;

BEGIN;

CREATE TABLE IF NOT EXISTS public.ops_server_checkins (
  server text PRIMARY KEY CHECK (server ~ '^[a-z][a-z0-9-]{1,39}$'),
  user_id uuid NOT NULL,
  version text CHECK (version IS NULL OR length(version) <= 80),
  started_at timestamptz,
  last_seen timestamptz NOT NULL DEFAULT now(),
  state text NOT NULL CHECK (state IN ('idle', 'working', 'stopping')),
  detail jsonb NOT NULL DEFAULT '{}'::jsonb
);
ALTER TABLE public.ops_server_checkins ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ops_server_checkins_admin_read ON public.ops_server_checkins;
CREATE POLICY ops_server_checkins_admin_read ON public.ops_server_checkins FOR SELECT TO authenticated
  USING (COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false));
-- Written only by ops_server_checkin (no write policy).
GRANT SELECT ON public.ops_server_checkins TO authenticated;
GRANT ALL ON public.ops_server_checkins TO service_role;

CREATE OR REPLACE FUNCTION public.ops_server_checkin(
  p_server text, p_version text, p_started_at timestamptz, p_state text, p_detail jsonb)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
BEGIN
  IF NOT public.ops_fix__admin() THEN
    RAISE EXCEPTION 'Only the lesson server (an admin account) checks in' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_server IS NULL OR p_server !~ '^[a-z][a-z0-9-]{1,39}$' THEN RAISE EXCEPTION 'Name the server'; END IF;
  IF p_state IS NULL OR p_state NOT IN ('idle', 'working', 'stopping') THEN RAISE EXCEPTION 'State is idle, working or stopping'; END IF;
  IF p_detail IS NOT NULL AND (jsonb_typeof(p_detail) <> 'object' OR pg_column_size(p_detail) > 2048) THEN
    RAISE EXCEPTION 'Detail is a small object';
  END IF;
  INSERT INTO public.ops_server_checkins (server, user_id, version, started_at, last_seen, state, detail)
  VALUES (p_server, auth.uid(), left(p_version, 80), p_started_at, now(), p_state, COALESCE(p_detail, '{}'::jsonb))
  ON CONFLICT (server) DO UPDATE
    SET user_id = EXCLUDED.user_id, version = EXCLUDED.version, started_at = EXCLUDED.started_at,
        last_seen = EXCLUDED.last_seen, state = EXCLUDED.state, detail = EXCLUDED.detail;
END
$f$;
REVOKE ALL ON FUNCTION public.ops_server_checkin(text, text, timestamptz, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ops_server_checkin(text, text, timestamptz, text, jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.ops_lark_hand_to_server(p_upload uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public SET row_security = off AS $f$
DECLARE
  u public.lark_raw_uploads%ROWTYPE;
  r public.class_recordings%ROWTYPE;
  t public.class_recording_tracks%ROWTYPE;
  v_server uuid;
  v_missing integer;
BEGIN
  IF NOT public.ops_fix__admin() THEN
    RAISE EXCEPTION 'Only an admin can hand a mic to the server' USING ERRCODE = 'insufficient_privilege';
  END IF;
  SELECT * INTO u FROM public.lark_raw_uploads WHERE id = p_upload FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'reason', 'not_found'); END IF;
  IF u.state <> 'failed' THEN
    RETURN public.ops_fix__log('lark_hand_to_server', u.recording_id, u.transmitter, jsonb_build_object('ok', false, 'reason', 'not_failed', 'state', u.state));
  END IF;
  SELECT * INTO r FROM public.class_recordings WHERE id = u.recording_id;
  IF r.audio_deleted_at IS NOT NULL OR r.deletion_requested_at IS NOT NULL THEN
    RETURN public.ops_fix__log('lark_hand_to_server', u.recording_id, u.transmitter, jsonb_build_object('ok', false, 'reason', 'audio_gone'));
  END IF;
  SELECT * INTO t FROM public.class_recording_tracks
   WHERE recording_id = u.recording_id AND track = 'mic' || u.transmitter FOR UPDATE;
  IF NOT FOUND THEN
    RETURN public.ops_fix__log('lark_hand_to_server', u.recording_id, u.transmitter, jsonb_build_object('ok', false, 'reason', 'no_track'));
  END IF;
  IF t.import_state = 'complete' THEN
    RETURN public.ops_fix__log('lark_hand_to_server', u.recording_id, u.transmitter, jsonb_build_object('ok', false, 'reason', 'track_complete'));
  END IF;
  SELECT c.user_id INTO v_server FROM public.ops_server_checkins c
   WHERE c.server = 'lesson-monitor' AND c.last_seen > now() - interval '1 day'
     AND COALESCE(public.has_role(c.user_id, 'admin'::public.app_role), false);
  IF v_server IS NULL THEN
    RETURN public.ops_fix__log('lark_hand_to_server', u.recording_id, u.transmitter, jsonb_build_object('ok', false, 'reason', 'no_server'));
  END IF;
  IF t.import_by = v_server THEN
    RETURN public.ops_fix__log('lark_hand_to_server', u.recording_id, u.transmitter, jsonb_build_object('ok', false, 'reason', 'already_server'));
  END IF;
  IF t.import_updated_at > now() - interval '30 minutes' THEN
    RETURN public.ops_fix__log('lark_hand_to_server', u.recording_id, u.transmitter, jsonb_build_object('ok', false, 'reason', 'busy'));
  END IF;
  SELECT count(*) INTO v_missing FROM jsonb_array_elements(u.layout -> 'files') f
   WHERE NOT EXISTS (SELECT 1 FROM public.file_objects o WHERE o.bucket_id = 'lark-raw' AND o.path = f ->> 'path'
                     AND o.size_bytes = (f ->> 'bytes')::bigint);
  IF v_missing > 0 THEN
    RETURN public.ops_fix__log('lark_hand_to_server', u.recording_id, u.transmitter, jsonb_build_object('ok', false, 'reason', 'files_missing', 'missing', v_missing));
  END IF;

  UPDATE public.class_recording_tracks SET import_by = v_server, import_updated_at = now()
   WHERE recording_id = t.recording_id AND track = t.track;
  UPDATE public.lark_raw_uploads
     SET state = 'uploaded', error = NULL, processed_at = NULL, uploaded_at = COALESCE(uploaded_at, now()), updated_at = now()
   WHERE id = u.id;
  RETURN public.ops_fix__log('lark_hand_to_server', u.recording_id, u.transmitter, jsonb_build_object('ok', true),
    jsonb_build_object('from', t.import_by, 'to', v_server, 'error_was', u.error));
END
$f$;
REVOKE ALL ON FUNCTION public.ops_lark_hand_to_server(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ops_lark_hand_to_server(uuid) TO authenticated;

COMMIT;
