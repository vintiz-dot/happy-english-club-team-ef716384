-- The reception TV keeps its permission to run our display without the laptop (owner, 11 Dec 2026: "Yes. Oh my
-- God, if that option was available why didn't you do it from the first time you built the app?").
--
-- The display is installed on the TV in LG's Developer Mode. That mode lasts 50 hours from each renewal; when it
-- runs out the TV removes the display at its next restart and the mode has to be set up again at the TV. Until
-- now only the laptop's helper renewed it, and only while it was on the TV's own Wi-Fi. The laptop goes home with
-- the owner: on 11 Dec 2026 the last renewal was 10 Dec 19:07 and the laptop was not due back before the
-- permission ran out.
--
-- A renewal is one web request to LG that carries the TV's session code. So:
--   reception_tv_permission_code   the code, handed in by the helper through reception-feed (op "permission")
--                                  whenever it reads it from the TV. Server only: row security with no policy,
--                                  nothing granted to anon or authenticated. Never shown in the app.
--   reception_tv_permission        what happened: when the code came, the last renewal LG accepted and who made
--                                  it (the server or the laptop), the server's last try and why it failed.
--                                  Admins read it (Admin > Fix it); only the server writes it.
--   timer 'reception-tv-permission'  twice a day the edge function reception-tv-permission renews with the kept
--                                  code, with the schedule runner token (as ops-db-memory does).
--
-- Safe to run twice.

CREATE TABLE IF NOT EXISTS public.reception_tv_permission (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  code_at timestamptz,
  renewed_at timestamptz,
  renewed_by text CHECK (renewed_by IS NULL OR renewed_by IN ('server', 'laptop')),
  tried_at timestamptz,
  error text CHECK (error IS NULL OR length(error) <= 300),
  refused boolean NOT NULL DEFAULT false
);
INSERT INTO public.reception_tv_permission (id) VALUES (true) ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.reception_tv_permission ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS reception_tv_permission_admin_read ON public.reception_tv_permission;
CREATE POLICY reception_tv_permission_admin_read ON public.reception_tv_permission FOR SELECT TO authenticated
  USING (COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false));
REVOKE ALL ON public.reception_tv_permission FROM anon, authenticated;
GRANT SELECT ON public.reception_tv_permission TO authenticated;
GRANT ALL ON public.reception_tv_permission TO service_role;

CREATE TABLE IF NOT EXISTS public.reception_tv_permission_code (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  code text NOT NULL CHECK (code ~ '^[A-Za-z0-9]{16,128}$'),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.reception_tv_permission_code ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.reception_tv_permission_code FROM anon, authenticated;
GRANT ALL ON public.reception_tv_permission_code TO service_role;

-- Twice a day (08:11 and 20:11 in Hanoi): two tries can fail before the 50 hours are short. The runner token is
-- read at run time. Skipped with a NOTICE where pg_cron / pg_net / the runner table are missing (the test database).
DO $do$
DECLARE
  v_cron boolean := to_regprocedure('cron.schedule(text,text,text)') IS NOT NULL;
  v_net boolean := to_regprocedure('net.http_post(text,jsonb,jsonb,jsonb,integer)') IS NOT NULL;
  v_runner boolean := to_regclass('public.schedule_runner') IS NOT NULL;
BEGIN
  IF NOT (v_cron AND v_net AND v_runner) THEN
    RAISE NOTICE 'reception TV permission: pg_cron, pg_net or schedule_runner missing - no timer.';
    RETURN;
  END IF;
  BEGIN PERFORM cron.unschedule('reception-tv-permission'); EXCEPTION WHEN OTHERS THEN NULL; END;
  PERFORM cron.schedule(
    'reception-tv-permission',
    '11 1,13 * * *',
    $cmd$
    select net.http_post(
      url := 'https://aswgmbefikhsnhogtryv.supabase.co/functions/v1/reception-tv-permission',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'apikey', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFzd2dtYmVmaWtoc25ob2d0cnl2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc3MzQwNTYsImV4cCI6MjA5MzMxMDA1Nn0.ELWucKWBlB-SSW5XfewHiNeHWpIkzHe2W_gQYlJc2Gw',
        'Authorization', 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFzd2dtYmVmaWtoc25ob2d0cnl2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc3MzQwNTYsImV4cCI6MjA5MzMxMDA1Nn0.ELWucKWBlB-SSW5XfewHiNeHWpIkzHe2W_gQYlJc2Gw',
        'x-schedule-runner-secret', (select token from public.schedule_runner where id = 1)),
      body := '{"action":"timer"}'::jsonb,
      timeout_milliseconds := 30000);
    $cmd$);
END
$do$;
