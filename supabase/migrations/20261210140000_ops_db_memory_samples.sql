-- Admin > Fix it: the database server's memory, kept every half hour (owner, 10 Dec 2026: "what is happening? i
-- restarted already but no change").
--
-- What happened: the Fix it memory line read the server once, thirty seconds before the owner's restart, and never
-- again; and after a reload it said nearly the same, because its alarm level (400 MB of borrowed disk) was a guess.
-- Supabase's own charts for 9-10 Dec show this server borrowing 285 MB ten minutes after a restart, about 370 MB
-- twenty minutes later, and 320 to 440 MB through the whole day before, lessons included, with the disk idle. It
-- froze on 8 Dec near 900 MB. Supabase keeps those charts for one day only on the free plan, so how the 900 MB built
-- up can no longer be seen. This table keeps the figures for 30 days, so the next time it can.
--
--   ops_db_memory_samples                 One row per reading: the server's memory and borrowed disk ("swap"), what
--                                         the system has promised its programs, and when the database last started.
--                                         Admins read it; nobody writes it from the app.
--   ops_db_memory_note(...)               The edge function ops-db-memory (service role) adds a reading and drops
--                                         those older than 30 days.
--   timer 'ops-db-memory-sample'          Minutes 7 and 37 of every hour: asks ops-db-memory for a reading, with the
--                                         schedule runner token (as parent-push and zalo-reports do).
--
-- Safe to run twice.

BEGIN;

CREATE TABLE IF NOT EXISTS public.ops_db_memory_samples (
  at timestamptz PRIMARY KEY DEFAULT now(),
  mem_total bigint NOT NULL CHECK (mem_total >= 0),
  mem_available bigint NOT NULL CHECK (mem_available >= 0),
  swap_total bigint NOT NULL CHECK (swap_total >= 0),
  swap_free bigint NOT NULL CHECK (swap_free >= 0),
  committed bigint CHECK (committed IS NULL OR committed >= 0),
  commit_limit bigint CHECK (commit_limit IS NULL OR commit_limit >= 0),
  db_started_at timestamptz
);

ALTER TABLE public.ops_db_memory_samples ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ops_db_memory_samples_admin_read ON public.ops_db_memory_samples;
CREATE POLICY ops_db_memory_samples_admin_read ON public.ops_db_memory_samples FOR SELECT TO authenticated
  USING (COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false));
REVOKE ALL ON public.ops_db_memory_samples FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.ops_db_memory_samples TO authenticated;
GRANT ALL ON public.ops_db_memory_samples TO service_role;

CREATE OR REPLACE FUNCTION public.ops_db_memory_note(
  p_mem_total bigint, p_mem_available bigint, p_swap_total bigint, p_swap_free bigint,
  p_committed bigint DEFAULT NULL, p_commit_limit bigint DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
BEGIN
  IF p_mem_total IS NULL OR p_mem_available IS NULL OR p_swap_total IS NULL OR p_swap_free IS NULL
     OR p_mem_total <= 0 OR p_mem_available < 0 OR p_swap_total < 0 OR p_swap_free < 0 OR p_swap_free > p_swap_total THEN
    RAISE EXCEPTION 'Not a memory reading';
  END IF;
  INSERT INTO public.ops_db_memory_samples (at, mem_total, mem_available, swap_total, swap_free, committed, commit_limit, db_started_at)
  VALUES (clock_timestamp(), p_mem_total, p_mem_available, p_swap_total, p_swap_free,
          CASE WHEN p_committed >= 0 THEN p_committed END, CASE WHEN p_commit_limit >= 0 THEN p_commit_limit END,
          pg_postmaster_start_time())
  ON CONFLICT (at) DO NOTHING;
  DELETE FROM public.ops_db_memory_samples WHERE at < now() - interval '30 days';
END
$f$;
REVOKE ALL ON FUNCTION public.ops_db_memory_note(bigint, bigint, bigint, bigint, bigint, bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ops_db_memory_note(bigint, bigint, bigint, bigint, bigint, bigint) TO service_role;

COMMIT;

-- ------------------------------------------------------------------ the timer
-- Twice an hour. The runner token is read at run time. Skipped with a NOTICE where pg_cron / pg_net / the runner
-- table are missing (the test database).
DO $do$
DECLARE
  v_cron boolean := to_regprocedure('cron.schedule(text,text,text)') IS NOT NULL;
  v_net boolean := to_regprocedure('net.http_post(text,jsonb,jsonb,jsonb,integer)') IS NOT NULL;
  v_runner boolean := to_regclass('public.schedule_runner') IS NOT NULL;
BEGIN
  IF NOT (v_cron AND v_net AND v_runner) THEN
    RAISE NOTICE 'database memory record: pg_cron, pg_net or schedule_runner missing - no timer.';
    RETURN;
  END IF;
  BEGIN PERFORM cron.unschedule('ops-db-memory-sample'); EXCEPTION WHEN OTHERS THEN NULL; END;
  PERFORM cron.schedule(
    'ops-db-memory-sample',
    '7,37 * * * *',
    $cmd$
    select net.http_post(
      url := 'https://aswgmbefikhsnhogtryv.supabase.co/functions/v1/ops-db-memory',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'apikey', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFzd2dtYmVmaWtoc25ob2d0cnl2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc3MzQwNTYsImV4cCI6MjA5MzMxMDA1Nn0.ELWucKWBlB-SSW5XfewHiNeHWpIkzHe2W_gQYlJc2Gw',
        'Authorization', 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFzd2dtYmVmaWtoc25ob2d0cnl2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc3MzQwNTYsImV4cCI6MjA5MzMxMDA1Nn0.ELWucKWBlB-SSW5XfewHiNeHWpIkzHe2W_gQYlJc2Gw',
        'x-schedule-runner-secret', (select token from public.schedule_runner where id = 1)),
      body := '{"action":"sample"}'::jsonb,
      timeout_milliseconds := 30000);
    $cmd$);
END
$do$;
