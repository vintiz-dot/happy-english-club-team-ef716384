-- Backup database, step 1: a live copy on the Oracle lesson server (owner, 8 Dec 2026: "i want a backup db incase
-- this one fails again"; chose "live copy + switch button", outage mode "classroom only").
--
-- The free plan's direct database address is IPv6 only and the Oracle server has no IPv6, so the copy cannot use
-- normal replication. Instead the server's standby service (scripts/lesson-monitor/standby/standby_sync.py) signs in
-- through the IPv4 pooler as hec_standby, reads the changes from a logical slot with SQL (wal2json) every few
-- seconds, and writes them into its own Postgres. On any doubt it makes a whole new copy (pg_dump through the pooler).
--
--   hec_standby              The login role the server uses. REPLICATION (slot functions), BYPASSRLS (pg_dump)
--                            and pg_read_all_data (read-only, every table). It has no password until the server
--                            gives one: ops_standby_set_secret takes only a SCRAM verifier, so the password never
--                            leaves the server.
--   ops_standby              One row: what the copy is doing and how far behind it is, for Admin > Fix it.
--   ops_standby_report       The server writes that row (only hec_standby may call it).
--   ops_standby_set_secret   The lesson monitor's account hands over the verifier (only that account may call it).
--   ops_standby_guard        Every 5 minutes (pg_cron): drops the slot when it holds back more than 200 MB of
--                            changes or was not read for 6 hours, so a stopped server can never fill this
--                            database's disk. The server then makes a new copy by itself.
--
-- Safe to run twice.

DO $do$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'hec_standby') THEN
    CREATE ROLE hec_standby LOGIN REPLICATION BYPASSRLS INHERIT CONNECTION LIMIT 4;
  END IF;
END
$do$;

-- Read-only on everything (pg_read_all_data: SELECT on every table, USAGE on every schema), including auth, whose
-- schema the postgres role cannot share one table at a time. It cannot write anything.
ALTER ROLE hec_standby INHERIT;
GRANT pg_read_all_data TO hec_standby WITH INHERIT TRUE;

CREATE TABLE IF NOT EXISTS public.ops_standby (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  state text NOT NULL CHECK (state IN ('setting_up', 'copying', 'live', 'trouble')),
  behind_bytes bigint CHECK (behind_bytes IS NULL OR behind_bytes >= 0),
  caught_up_at timestamptz,          -- the last time the copy had every change there was
  copied_at timestamptz,             -- when the current whole copy was made
  note text CHECK (note IS NULL OR length(note) <= 300),
  detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.ops_standby ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ops_standby_admin_read ON public.ops_standby;
CREATE POLICY ops_standby_admin_read ON public.ops_standby FOR SELECT TO authenticated
  USING (COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false));
REVOKE ALL ON public.ops_standby FROM anon, hec_standby;
GRANT SELECT ON public.ops_standby TO authenticated;
GRANT ALL ON public.ops_standby TO service_role;

CREATE OR REPLACE FUNCTION public.ops_standby_report(
  p_state text, p_behind_bytes bigint, p_caught_up_at timestamptz, p_copied_at timestamptz, p_note text, p_detail jsonb
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
BEGIN
  IF session_user <> 'hec_standby' AND current_user <> 'hec_standby' AND session_user <> 'postgres' THEN
    RAISE EXCEPTION 'only the standby server reports here';
  END IF;
  INSERT INTO public.ops_standby AS s (id, state, behind_bytes, caught_up_at, copied_at, note, detail, updated_at)
  VALUES (1, p_state, p_behind_bytes, p_caught_up_at, p_copied_at, left(p_note, 300), COALESCE(p_detail, '{}'::jsonb), now())
  ON CONFLICT (id) DO UPDATE SET state = EXCLUDED.state, behind_bytes = EXCLUDED.behind_bytes,
    caught_up_at = EXCLUDED.caught_up_at, copied_at = EXCLUDED.copied_at, note = EXCLUDED.note,
    detail = EXCLUDED.detail, updated_at = now();
END
$f$;
REVOKE ALL ON FUNCTION public.ops_standby_report(text, bigint, timestamptz, timestamptz, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ops_standby_report(text, bigint, timestamptz, timestamptz, text, jsonb) TO hec_standby;

-- The lesson monitor (signed in as the job account named by its check-in) hands over the server's SCRAM verifier.
CREATE OR REPLACE FUNCTION public.ops_standby_set_secret(p_verifier text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE v_owner uuid;
BEGIN
  SELECT user_id INTO v_owner FROM public.ops_server_checkins WHERE server = 'lesson-monitor';
  IF auth.uid() IS NULL OR v_owner IS NULL OR auth.uid() <> v_owner THEN
    RAISE EXCEPTION 'only the lesson server may do this';
  END IF;
  IF p_verifier !~ '^SCRAM-SHA-256\$4096:[A-Za-z0-9+/=]{16,64}\$[A-Za-z0-9+/=]{40,64}:[A-Za-z0-9+/=]{40,64}$' THEN
    RAISE EXCEPTION 'not a SCRAM verifier';
  END IF;
  EXECUTE format('ALTER ROLE hec_standby PASSWORD %L', p_verifier);
  RETURN 'ok';
END
$f$;
REVOKE ALL ON FUNCTION public.ops_standby_set_secret(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ops_standby_set_secret(text) TO authenticated;

-- A slot keeps every change until it is read. Never let it grow: the free plan's disk is small.
CREATE OR REPLACE FUNCTION public.ops_standby_guard() RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE v_held bigint; v_seen timestamptz;
BEGIN
  SELECT pg_wal_lsn_diff(pg_current_wal_lsn(), restart_lsn) INTO v_held
    FROM pg_replication_slots WHERE slot_name = 'hec_standby' AND NOT active;
  IF v_held IS NULL THEN RETURN 'no idle slot'; END IF;
  SELECT updated_at INTO v_seen FROM public.ops_standby WHERE id = 1;
  IF v_held > 200 * 1024 * 1024 OR v_seen IS NULL OR v_seen < now() - interval '6 hours' THEN
    PERFORM pg_drop_replication_slot('hec_standby');
    UPDATE public.ops_standby SET state = 'trouble', note = 'slot_dropped', updated_at = updated_at WHERE id = 1;
    RETURN 'dropped';
  END IF;
  RETURN 'kept';
END
$f$;
REVOKE ALL ON FUNCTION public.ops_standby_guard() FROM PUBLIC, anon, authenticated;

DO $do$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'ops-standby-guard';
    PERFORM cron.schedule('ops-standby-guard', '*/5 * * * *', 'SELECT public.ops_standby_guard()');
  END IF;
END
$do$;
