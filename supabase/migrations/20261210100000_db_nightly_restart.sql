-- Nightly database restart, run by the database's own timer (owner, 8 Dec 2026: "Stay free, restart nightly").
--
-- The free Nano server (0.5 GB) fills its swap during the day; on 8 Dec at 19:20 Hanoi it stopped answering. A restart
-- empties it. GitHub's nightly schedule never fires in this repository (no scheduled run has ever started: not the
-- 03:00 backup, not the restart), so the timer lives here, in pg_cron, which runs every hour already.
--
--   ops_db_restarts   One row per night: restarted, or skipped and why. Admin > Fix it shows the newest.
--   cron 'db-nightly-restart'   21:17 UTC = 04:17 Hanoi, calls edge function db-nightly-restart, which checks no
--                               lesson is recording and no Lark upload is moving, then asks Supabase to restart.
--
-- Written only by the edge function (service role); read by admins. Safe to run twice.

CREATE TABLE IF NOT EXISTS public.ops_db_restarts (
  id bigserial PRIMARY KEY,
  at timestamptz NOT NULL DEFAULT now(),
  outcome text NOT NULL CHECK (outcome IN ('restarting', 'skipped', 'failed')),
  detail text CHECK (detail IS NULL OR length(detail) <= 500)
);
CREATE INDEX IF NOT EXISTS ops_db_restarts_at ON public.ops_db_restarts (at DESC);

ALTER TABLE public.ops_db_restarts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ops_db_restarts_admin_read ON public.ops_db_restarts;
CREATE POLICY ops_db_restarts_admin_read ON public.ops_db_restarts FOR SELECT TO authenticated
  USING (COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false));
REVOKE ALL ON public.ops_db_restarts FROM anon;
GRANT SELECT ON public.ops_db_restarts TO authenticated;
GRANT ALL ON public.ops_db_restarts TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.ops_db_restarts_id_seq TO service_role;

-- Skipped with a NOTICE where pg_cron / pg_net / the runner table are missing (the test database).
DO $do$
DECLARE
  v_cron boolean := to_regprocedure('cron.schedule(text,text,text)') IS NOT NULL;
  v_net boolean := to_regprocedure('net.http_post(text,jsonb,jsonb,jsonb,integer)') IS NOT NULL;
  v_runner boolean := to_regclass('public.schedule_runner') IS NOT NULL;
BEGIN
  IF NOT (v_cron AND v_net AND v_runner) THEN
    RAISE NOTICE 'db nightly restart: pg_cron, pg_net or schedule_runner missing - no timer.';
    RETURN;
  END IF;
  BEGIN PERFORM cron.unschedule('db-nightly-restart'); EXCEPTION WHEN OTHERS THEN NULL; END;
  PERFORM cron.schedule(
    'db-nightly-restart',
    '17 21 * * *',
    $cmd$
    select net.http_post(
      url := 'https://aswgmbefikhsnhogtryv.supabase.co/functions/v1/db-nightly-restart',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'apikey', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFzd2dtYmVmaWtoc25ob2d0cnl2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc3MzQwNTYsImV4cCI6MjA5MzMxMDA1Nn0.ELWucKWBlB-SSW5XfewHiNeHWpIkzHe2W_gQYlJc2Gw',
        'Authorization', 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFzd2dtYmVmaWtoc25ob2d0cnl2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc3MzQwNTYsImV4cCI6MjA5MzMxMDA1Nn0.ELWucKWBlB-SSW5XfewHiNeHWpIkzHe2W_gQYlJc2Gw',
        'x-schedule-runner-secret', (select token from public.schedule_runner where id = 1)),
      body := '{"action":"nightly"}'::jsonb,
      timeout_milliseconds := 60000);
    $cmd$);
END
$do$;
