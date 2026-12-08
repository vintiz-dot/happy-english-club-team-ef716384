-- Admin > Fix it, "Update the server" (owner, 8 Dec 2026: "Yes" to an update button, so the lesson server never
-- again needs Victor for an update). It must refuse while a lesson is being processed.
--
-- The lesson monitor cannot replace its own code (its service may write only /var/lib/hec-monitor). So the page only
-- ASKS, the server takes the ask when it is between lessons, and a separate root updater on the server
-- (hec-monitor-update, scripts/lesson-monitor/server/self_update.sh) installs main's newest code and restarts it:
--
--   ops_server_updates                One row per ask: who asked and when, and how it went ('waiting' for the server
--                                     to be between lessons, 'taken' while it updates, then 'done', 'failed' or
--                                     'expired'). At most one open ask per server. Admins read it.
--   ops_server_update_request(server) An admin's press. Refused (with a reason the page says in words) while the
--                                     server works on a lesson ('busy'), is stopped by its kill switch ('stopped'),
--                                     has not reported for 20 minutes ('not_reporting'), never reported
--                                     ('never_checked_in'), or has no updater yet ('no_updater': it says so in its
--                                     check-in, detail.updater). A second press while one is open answers that one.
--                                     Logged (ops_fix_log, 'server_update').
--   ops_server_update_take(server)    The server's own call, between lessons, as the account it checks in with: the
--                                     waiting ask becomes 'taken' and its id is answered (null when none).
--   ops_server_update_done(id, ok, note, version)  The server's own call after the update (or after its updater
--                                     failed): 'done' or 'failed', the note a short code, the version it runs now.
--                                     Logged ('server_update_done').
-- Asks left alone are settled on the next call: waiting for 4 hours (a lesson takes up to 2) is 'expired'; taken
-- for 30 minutes is 'done' when the server has started again since (it said so in its check-in), else 'failed'.
--
-- Safe to run twice. Needs the server check-in (20261208160000).

DO $pre$
BEGIN
  IF to_regclass('public.ops_server_checkins') IS NULL
     OR to_regprocedure('public.ops_server_checkin(text,text,timestamptz,text,jsonb)') IS NULL
     OR to_regprocedure('public.ops_fix__log(text,uuid,integer,jsonb,jsonb)') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install: 20261208160000_ops_server_checkin.sql first';
  END IF;
END
$pre$;

BEGIN;

CREATE TABLE IF NOT EXISTS public.ops_server_updates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  server text NOT NULL,
  asked_by uuid,
  asked_at timestamptz NOT NULL DEFAULT now(),
  state text NOT NULL DEFAULT 'waiting' CHECK (state IN ('waiting', 'taken', 'done', 'failed', 'expired')),
  taken_at timestamptz,
  finished_at timestamptz,
  from_version text,
  to_version text,
  note text
);
CREATE UNIQUE INDEX IF NOT EXISTS ops_server_updates_one_open ON public.ops_server_updates (server)
  WHERE state IN ('waiting', 'taken');
CREATE INDEX IF NOT EXISTS ops_server_updates_newest ON public.ops_server_updates (server, asked_at DESC);
ALTER TABLE public.ops_server_updates ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ops_server_updates_admin_read ON public.ops_server_updates;
CREATE POLICY ops_server_updates_admin_read ON public.ops_server_updates FOR SELECT TO authenticated
  USING (COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false));
-- Rows are written only by the functions below (no write policy: a direct write is refused even with this grant).
GRANT SELECT ON public.ops_server_updates TO authenticated;
GRANT ALL ON public.ops_server_updates TO service_role;

-- Asks nobody finished: waiting 4 hours is expired; taken 30 minutes is done if the server started again since.
CREATE OR REPLACE FUNCTION public.ops__server_update_settle(p_server text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE
  c public.ops_server_checkins%ROWTYPE;
BEGIN
  UPDATE public.ops_server_updates SET state = 'expired', finished_at = now(), note = 'not_taken'
   WHERE server = p_server AND state = 'waiting' AND asked_at < now() - interval '4 hours';
  SELECT * INTO c FROM public.ops_server_checkins WHERE server = p_server;
  UPDATE public.ops_server_updates u
     SET state = CASE WHEN c.started_at IS NOT NULL AND c.started_at > u.taken_at THEN 'done' ELSE 'failed' END,
         finished_at = now(),
         to_version = CASE WHEN c.started_at IS NOT NULL AND c.started_at > u.taken_at THEN c.version ELSE NULL END,
         note = CASE WHEN c.started_at IS NOT NULL AND c.started_at > u.taken_at THEN 'came_back' ELSE 'no_answer' END
   WHERE u.server = p_server AND u.state = 'taken' AND u.taken_at < now() - interval '30 minutes';
END
$f$;
REVOKE ALL ON FUNCTION public.ops__server_update_settle(text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.ops_server_update_request(p_server text DEFAULT 'lesson-monitor')
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE
  c public.ops_server_checkins%ROWTYPE;
  u public.ops_server_updates%ROWTYPE;
  v_id uuid;
BEGIN
  IF NOT public.ops_fix__admin() THEN
    RAISE EXCEPTION 'Only an admin can update the server' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_server IS NULL OR p_server !~ '^[a-z][a-z0-9-]{1,39}$' THEN RAISE EXCEPTION 'Name the server'; END IF;
  -- One press at a time per server, so two quick presses cannot both insert.
  PERFORM pg_advisory_xact_lock(hashtext('ops_server_update:' || p_server));
  PERFORM public.ops__server_update_settle(p_server);
  SELECT * INTO u FROM public.ops_server_updates WHERE server = p_server AND state IN ('waiting', 'taken');
  IF FOUND THEN
    RETURN jsonb_build_object('ok', true, 'already', true, 'id', u.id, 'state', u.state);
  END IF;
  SELECT * INTO c FROM public.ops_server_checkins WHERE server = p_server;
  IF NOT FOUND THEN
    RETURN public.ops_fix__log('server_update', NULL, NULL, jsonb_build_object('ok', false, 'reason', 'never_checked_in'));
  END IF;
  IF c.state = 'stopping' THEN
    RETURN public.ops_fix__log('server_update', NULL, NULL, jsonb_build_object('ok', false, 'reason', 'stopped'));
  END IF;
  IF c.state = 'working' THEN
    RETURN public.ops_fix__log('server_update', NULL, NULL,
      jsonb_build_object('ok', false, 'reason', 'busy', 'doing', COALESCE(c.detail ->> 'doing', 'lesson')));
  END IF;
  IF c.last_seen < now() - interval '20 minutes' THEN
    RETURN public.ops_fix__log('server_update', NULL, NULL, jsonb_build_object('ok', false, 'reason', 'not_reporting'));
  END IF;
  IF COALESCE(c.detail -> 'updater', 'false'::jsonb) <> 'true'::jsonb THEN
    RETURN public.ops_fix__log('server_update', NULL, NULL, jsonb_build_object('ok', false, 'reason', 'no_updater'));
  END IF;
  INSERT INTO public.ops_server_updates (server, asked_by, from_version)
  VALUES (p_server, auth.uid(), c.version)
  RETURNING id INTO v_id;
  RETURN public.ops_fix__log('server_update', NULL, NULL, jsonb_build_object('ok', true, 'id', v_id),
    jsonb_build_object('from', c.version));
END
$f$;
REVOKE ALL ON FUNCTION public.ops_server_update_request(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ops_server_update_request(text) TO authenticated;

-- The server's own account only: the one its check-in row names.
CREATE OR REPLACE FUNCTION public.ops__server_update_is_server(p_server text)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $f$
  SELECT public.ops_fix__admin()
     AND EXISTS (SELECT 1 FROM public.ops_server_checkins c WHERE c.server = p_server AND c.user_id = auth.uid());
$f$;
REVOKE ALL ON FUNCTION public.ops__server_update_is_server(text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.ops_server_update_take(p_server text)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE
  v_id uuid;
BEGIN
  IF NOT public.ops__server_update_is_server(p_server) THEN
    RAISE EXCEPTION 'Only the server takes its own update' USING ERRCODE = 'insufficient_privilege';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('ops_server_update:' || p_server));
  PERFORM public.ops__server_update_settle(p_server);
  UPDATE public.ops_server_updates u
     SET state = 'taken', taken_at = now(),
         from_version = COALESCE((SELECT c.version FROM public.ops_server_checkins c WHERE c.server = p_server), u.from_version)
   WHERE u.server = p_server AND u.state = 'waiting'
  RETURNING u.id INTO v_id;
  RETURN v_id;
END
$f$;
REVOKE ALL ON FUNCTION public.ops_server_update_take(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ops_server_update_take(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.ops_server_update_done(p_id uuid, p_ok boolean, p_note text, p_version text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE
  u public.ops_server_updates%ROWTYPE;
  v_note text := NULLIF(left(regexp_replace(lower(COALESCE(p_note, '')), '[^a-z0-9_]', '', 'g'), 40), '');
BEGIN
  SELECT * INTO u FROM public.ops_server_updates WHERE id = p_id;
  IF NOT FOUND OR NOT public.ops__server_update_is_server(u.server) THEN
    RAISE EXCEPTION 'Only the server says how its update went' USING ERRCODE = 'insufficient_privilege';
  END IF;
  -- A taken ask; or one settled as failed for want of an answer, which the server's late answer corrects.
  IF NOT (u.state = 'taken' OR (u.state = 'failed' AND u.note = 'no_answer')) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_taken', 'state', u.state);
  END IF;
  UPDATE public.ops_server_updates
     SET state = CASE WHEN p_ok THEN 'done' ELSE 'failed' END, finished_at = now(),
         to_version = left(p_version, 80), note = v_note
   WHERE id = p_id;
  RETURN public.ops_fix__log('server_update_done', NULL, NULL,
    jsonb_build_object('ok', COALESCE(p_ok, false), 'reason', v_note),
    jsonb_build_object('id', p_id, 'to', left(p_version, 80)));
END
$f$;
REVOKE ALL ON FUNCTION public.ops_server_update_done(uuid, boolean, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ops_server_update_done(uuid, boolean, text, text) TO authenticated;

COMMIT;
