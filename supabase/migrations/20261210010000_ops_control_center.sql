-- Admin > Control center (owner, 9 Dec 2026: "build an intuitive interface that shows me and lets me control
-- superbase and oracle vm from the admin page ... i want a real control center").
--
-- Two parts, both for admins only:
--
--   ops_db_vitals()                       The main database's own figures, read when the page opens and every 30 s
--                                         while it is open: its size (the free plan allows 500 MB), connections in
--                                         use and allowed, queries running now and the app's longest, when the server
--                                         last started, how far the backup copy's slot is behind, and whether a
--                                         lesson is recording or a Lark upload is moving (the restart button warns
--                                         then: the same check as .github/workflows/db-restart.yml). Reads only.
--   ops__control_busy()                   That last check alone, for the edge function ops-control (service role
--                                         only), which asks it before it restarts the database.
--
--   ops_server_commands                   Buttons for the lesson server beside "Update the server"
--   ops_server_command_request(command)   (20261208220000), in the same shape: the page asks, the server takes the
--   ops_server_command_take(server)       ask between lessons, a root helper on the server does it
--   ops_server_command_done(id, ok, note) (scripts/lesson-monitor/server/control.sh), and the server says how it
--                                         went. Four commands and nothing else:
--                                           restart_monitor  restart the lesson monitor service
--                                           restart_backup   restart the backup copy (its database and its sync)
--                                           fresh_copy       make the backup copy again from the start
--                                           reboot           restart the whole server
--                                         A press is refused (with a reason the page says in words) while the server
--                                         works on a lesson ('busy'), is stopped by its kill switch ('stopped'), has
--                                         not reported for 20 minutes ('not_reporting'), never reported
--                                         ('never_checked_in'), has no helper yet ('no_control': it says so in its
--                                         check-in, detail.control), or is updating ('updating'). One open ask per
--                                         server; a second press answers the open one. Every press is logged
--                                         (ops_fix_log 'server_control', and 'server_control_done' for the answer).
-- Asks left alone are settled on the next call: waiting 30 minutes is 'expired' (not taken); taken 20 minutes with
-- no answer is 'done' for a restart or reboot when the server has started again since (its check-in says so), else
-- 'failed'. The server's late answer still corrects a 'failed'.
--
-- Safe to run twice. Needs the server check-in (20261208160000) and "Update the server" (20261208220000).

DO $pre$
BEGIN
  IF to_regclass('public.ops_server_checkins') IS NULL
     OR to_regclass('public.ops_server_updates') IS NULL
     OR to_regprocedure('public.ops__server_update_is_server(text)') IS NULL
     OR to_regprocedure('public.ops_fix__log(text,uuid,integer,jsonb,jsonb)') IS NULL
     OR to_regprocedure('public.ops_fix__admin()') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install: 20261208160000_ops_server_checkin.sql and 20261208220000_ops_server_update.sql first';
  END IF;
END
$pre$;

BEGIN;

-- ---------------------------------------------------------------------------------------------------------------
-- The main database's own figures.

-- Is a lesson recording now, or a Lark upload moving now? The same check as the nightly restart (db-restart.yml).
CREATE OR REPLACE FUNCTION public.ops__control_busy()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $f$
DECLARE
  v_rec integer := 0;
  v_up integer := 0;
BEGIN
  IF to_regclass('public.class_recordings') IS NOT NULL THEN
    EXECUTE $q$SELECT count(*)::int FROM public.class_recordings
                WHERE status IN ('recording', 'uploading')
                  AND COALESCE(updated_at, started_at) > now() - interval '2 hours'$q$ INTO v_rec;
  END IF;
  IF to_regclass('public.lark_raw_uploads') IS NOT NULL THEN
    EXECUTE $q$SELECT count(*)::int FROM public.lark_raw_uploads
                WHERE state IN ('uploading', 'processing') AND updated_at > now() - interval '30 minutes'$q$ INTO v_up;
  END IF;
  RETURN jsonb_build_object('recording', COALESCE(v_rec, 0), 'uploading', COALESCE(v_up, 0));
END
$f$;
REVOKE ALL ON FUNCTION public.ops__control_busy() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ops__control_busy() TO service_role;

CREATE OR REPLACE FUNCTION public.ops_db_vitals()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $f$
DECLARE
  v_conn integer;
  v_active integer;
  v_longest integer;
  v_slot bigint;
  v_slot_active boolean;
  v_busy jsonb;
BEGIN
  IF NOT public.ops_fix__admin() THEN
    RAISE EXCEPTION 'Only an admin reads the database figures' USING ERRCODE = 'insufficient_privilege';
  END IF;
  v_busy := public.ops__control_busy();
  -- "Longest" counts the app's own requests only (PostgREST signs in as authenticator), not Supabase's services,
  -- whose listeners stay active for hours by design.
  SELECT count(*)::int,
         count(*) FILTER (WHERE a.state = 'active' AND a.pid <> pg_backend_pid())::int,
         COALESCE(max(extract(epoch FROM now() - a.query_start))
                    FILTER (WHERE a.state = 'active' AND a.pid <> pg_backend_pid() AND a.usename = 'authenticator'), 0)::int
    INTO v_conn, v_active, v_longest
    FROM pg_stat_activity a
   WHERE a.backend_type = 'client backend';
  SELECT pg_wal_lsn_diff(pg_current_wal_lsn(), s.confirmed_flush_lsn)::bigint, s.active
    INTO v_slot, v_slot_active
    FROM pg_replication_slots s
   WHERE s.slot_name = 'hec_standby';
  RETURN jsonb_build_object(
    'at', now(),
    'size_bytes', pg_database_size(current_database()),
    'connections', v_conn,
    'max_connections', current_setting('max_connections')::int,
    'active', v_active,
    'longest_s', v_longest,
    'started_at', pg_postmaster_start_time(),
    'slot_behind_bytes', v_slot,
    'slot_active', v_slot_active,
    'recording', (v_busy ->> 'recording')::int,
    'uploading', (v_busy ->> 'uploading')::int);
END
$f$;
REVOKE ALL ON FUNCTION public.ops_db_vitals() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ops_db_vitals() TO authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- The lesson server's buttons.

CREATE TABLE IF NOT EXISTS public.ops_server_commands (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  server text NOT NULL,
  command text NOT NULL CHECK (command IN ('restart_monitor', 'restart_backup', 'fresh_copy', 'reboot')),
  asked_by uuid,
  asked_at timestamptz NOT NULL DEFAULT now(),
  state text NOT NULL DEFAULT 'waiting' CHECK (state IN ('waiting', 'taken', 'done', 'failed', 'expired')),
  taken_at timestamptz,
  finished_at timestamptz,
  note text
);
-- One open ask per server (a plain uniqueness rule: nothing upserts against it).
CREATE UNIQUE INDEX IF NOT EXISTS ops_server_commands_one_open ON public.ops_server_commands (server)
  WHERE state IN ('waiting', 'taken');
CREATE INDEX IF NOT EXISTS ops_server_commands_newest ON public.ops_server_commands (server, asked_at DESC);
ALTER TABLE public.ops_server_commands ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ops_server_commands_admin_read ON public.ops_server_commands;
CREATE POLICY ops_server_commands_admin_read ON public.ops_server_commands FOR SELECT TO authenticated
  USING (COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false));
-- Rows are written only by the functions below (no write policy: a direct write is refused even with this grant).
GRANT SELECT ON public.ops_server_commands TO authenticated;
GRANT ALL ON public.ops_server_commands TO service_role;

-- Asks nobody finished: waiting 30 minutes is expired; taken 20 minutes is done for a restart or reboot if the
-- server started again since, else failed.
CREATE OR REPLACE FUNCTION public.ops__server_command_settle(p_server text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE
  c public.ops_server_checkins%ROWTYPE;
BEGIN
  UPDATE public.ops_server_commands SET state = 'expired', finished_at = now(), note = 'not_taken'
   WHERE server = p_server AND state = 'waiting' AND asked_at < now() - interval '30 minutes';
  SELECT * INTO c FROM public.ops_server_checkins WHERE server = p_server;
  UPDATE public.ops_server_commands u
     SET state = CASE WHEN u.command IN ('restart_monitor', 'reboot') AND c.started_at IS NOT NULL
                       AND c.started_at > u.taken_at THEN 'done' ELSE 'failed' END,
         finished_at = now(),
         note = CASE WHEN u.command IN ('restart_monitor', 'reboot') AND c.started_at IS NOT NULL
                      AND c.started_at > u.taken_at THEN 'came_back' ELSE 'no_answer' END
   WHERE u.server = p_server AND u.state = 'taken' AND u.taken_at < now() - interval '20 minutes';
END
$f$;
REVOKE ALL ON FUNCTION public.ops__server_command_settle(text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.ops_server_command_request(p_command text, p_server text DEFAULT 'lesson-monitor')
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE
  c public.ops_server_checkins%ROWTYPE;
  o public.ops_server_commands%ROWTYPE;
  v_id uuid;
  v_cmd jsonb := jsonb_build_object('command', p_command);
BEGIN
  IF NOT public.ops_fix__admin() THEN
    RAISE EXCEPTION 'Only an admin can control the server' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_server IS NULL OR p_server !~ '^[a-z][a-z0-9-]{1,39}$' THEN RAISE EXCEPTION 'Name the server'; END IF;
  IF p_command IS NULL OR p_command NOT IN ('restart_monitor', 'restart_backup', 'fresh_copy', 'reboot') THEN
    RAISE EXCEPTION 'Unknown command';
  END IF;
  -- One press at a time per server, so two quick presses cannot both insert.
  PERFORM pg_advisory_xact_lock(hashtext('ops_server_command:' || p_server));
  PERFORM public.ops__server_command_settle(p_server);
  SELECT * INTO o FROM public.ops_server_commands WHERE server = p_server AND state IN ('waiting', 'taken');
  IF FOUND THEN
    RETURN jsonb_build_object('ok', o.command = p_command, 'already', true, 'id', o.id, 'state', o.state,
      'command', o.command, 'reason', CASE WHEN o.command = p_command THEN NULL ELSE 'other_open' END);
  END IF;
  IF EXISTS (SELECT 1 FROM public.ops_server_updates WHERE server = p_server AND state IN ('waiting', 'taken')) THEN
    RETURN public.ops_fix__log('server_control', NULL, NULL, jsonb_build_object('ok', false, 'reason', 'updating'), v_cmd);
  END IF;
  SELECT * INTO c FROM public.ops_server_checkins WHERE server = p_server;
  IF NOT FOUND THEN
    RETURN public.ops_fix__log('server_control', NULL, NULL, jsonb_build_object('ok', false, 'reason', 'never_checked_in'), v_cmd);
  END IF;
  IF c.state = 'stopping' THEN
    RETURN public.ops_fix__log('server_control', NULL, NULL, jsonb_build_object('ok', false, 'reason', 'stopped'), v_cmd);
  END IF;
  IF c.state = 'working' THEN
    RETURN public.ops_fix__log('server_control', NULL, NULL,
      jsonb_build_object('ok', false, 'reason', 'busy', 'doing', COALESCE(c.detail ->> 'doing', 'lesson')), v_cmd);
  END IF;
  IF c.last_seen < now() - interval '20 minutes' THEN
    RETURN public.ops_fix__log('server_control', NULL, NULL, jsonb_build_object('ok', false, 'reason', 'not_reporting'), v_cmd);
  END IF;
  IF COALESCE(c.detail -> 'control', 'false'::jsonb) <> 'true'::jsonb THEN
    RETURN public.ops_fix__log('server_control', NULL, NULL, jsonb_build_object('ok', false, 'reason', 'no_control'), v_cmd);
  END IF;
  INSERT INTO public.ops_server_commands (server, command, asked_by)
  VALUES (p_server, p_command, auth.uid())
  RETURNING id INTO v_id;
  RETURN public.ops_fix__log('server_control', NULL, NULL,
    jsonb_build_object('ok', true, 'id', v_id, 'command', p_command), v_cmd);
END
$f$;
REVOKE ALL ON FUNCTION public.ops_server_command_request(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ops_server_command_request(text, text) TO authenticated;

-- The server's own call, between lessons, as the account it checks in with: the waiting ask becomes 'taken' and is
-- answered as {id, command}; null when there is none.
CREATE OR REPLACE FUNCTION public.ops_server_command_take(p_server text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE
  o public.ops_server_commands%ROWTYPE;
BEGIN
  IF NOT public.ops__server_update_is_server(p_server) THEN
    RAISE EXCEPTION 'Only the server takes its own commands' USING ERRCODE = 'insufficient_privilege';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('ops_server_command:' || p_server));
  PERFORM public.ops__server_command_settle(p_server);
  UPDATE public.ops_server_commands u
     SET state = 'taken', taken_at = now()
   WHERE u.server = p_server AND u.state = 'waiting'
  RETURNING * INTO o;
  IF NOT FOUND THEN RETURN NULL; END IF;
  RETURN jsonb_build_object('id', o.id, 'command', o.command);
END
$f$;
REVOKE ALL ON FUNCTION public.ops_server_command_take(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ops_server_command_take(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.ops_server_command_done(p_id uuid, p_ok boolean, p_note text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE
  o public.ops_server_commands%ROWTYPE;
  v_note text := NULLIF(left(regexp_replace(lower(COALESCE(p_note, '')), '[^a-z0-9_]', '', 'g'), 40), '');
BEGIN
  SELECT * INTO o FROM public.ops_server_commands WHERE id = p_id;
  IF NOT FOUND OR NOT public.ops__server_update_is_server(o.server) THEN
    RAISE EXCEPTION 'Only the server says how its command went' USING ERRCODE = 'insufficient_privilege';
  END IF;
  -- A taken ask; or one settled as failed for want of an answer, which the server's late answer corrects.
  IF NOT (o.state = 'taken' OR (o.state = 'failed' AND o.note = 'no_answer')) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_taken', 'state', o.state);
  END IF;
  UPDATE public.ops_server_commands
     SET state = CASE WHEN p_ok THEN 'done' ELSE 'failed' END, finished_at = now(), note = v_note
   WHERE id = p_id;
  RETURN public.ops_fix__log('server_control_done', NULL, NULL,
    jsonb_build_object('ok', COALESCE(p_ok, false), 'reason', v_note),
    jsonb_build_object('id', p_id, 'command', o.command));
END
$f$;
REVOKE ALL ON FUNCTION public.ops_server_command_done(uuid, boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ops_server_command_done(uuid, boolean, text) TO authenticated;

COMMIT;
