-- "what does superbase let me store externally, what doesn't it let me move from its records?" (owner v, 12 Dec 2026).
--
-- A database backup holds the tables, the accounts and the access rules, not the project settings kept outside the
-- database (sign-in settings, email templates, secret key names, deployed functions and service versions). Edge
-- function rebuild-kit reads Supabase's Management API once a night at 02:50 Hanoi (19:50 UTC) before the 03:23 backup
-- and stores the redacted JSON kit here so every database backup carries it.
--
-- What this installs:
--   1. public.ops_rebuild_kit table (admin read-only policy, service_role write only).
--   2. ops_rebuild_kit_note(p_kit jsonb, p_problems text[]): called by rebuild-kit (service_role or admin). Validates
--      size (<= 400,000 bytes) and rejects any unredacted secret-shaped strings at the database boundary too.
--   3. ops_rebuild_kit_status(): admins only; returns the newest row summary for Admin > Fix it.
--   4. Nightly pg_cron schedule 'rebuild-kit' at '50 19 * * *'.
--
-- Safe to run twice. Needs ops_fix__admin (20261208150000).

DO $pre$
BEGIN
  IF to_regprocedure('public.ops_fix__admin()') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install: 20261208150000_ops_fix_it_uploads.sql (ops_fix__admin) first';
  END IF;
END
$pre$;

CREATE TABLE IF NOT EXISTS public.ops_rebuild_kit (
  id bigserial PRIMARY KEY,
  at timestamptz NOT NULL DEFAULT now(),
  kit jsonb NOT NULL,
  problems text[] NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS ops_rebuild_kit_at ON public.ops_rebuild_kit (at DESC, id DESC);
COMMENT ON TABLE public.ops_rebuild_kit IS
  'Nightly redacted copy of project settings, secret names, deployed functions and service versions (rebuild-kit function, 12 Dec 2026).';

ALTER TABLE public.ops_rebuild_kit ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ops_rebuild_kit_admin_read ON public.ops_rebuild_kit;
CREATE POLICY ops_rebuild_kit_admin_read ON public.ops_rebuild_kit FOR SELECT TO authenticated
  USING (public.ops_fix__admin());

REVOKE ALL ON public.ops_rebuild_kit FROM PUBLIC, anon;
GRANT SELECT ON public.ops_rebuild_kit TO authenticated;
GRANT ALL ON public.ops_rebuild_kit TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.ops_rebuild_kit_id_seq TO service_role;

CREATE OR REPLACE FUNCTION public.ops_rebuild_kit_note(p_kit jsonb, p_problems text[] DEFAULT '{}')
RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE
  v_id bigint;
  v_text text;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.ops_fix__admin() THEN
    RAISE EXCEPTION 'Only service_role or an admin can record a rebuild kit' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_kit IS NULL OR jsonb_typeof(p_kit) <> 'object' THEN
    RAISE EXCEPTION 'p_kit must be a JSON object';
  END IF;
  v_text := p_kit::text;
  IF octet_length(v_text) > 400000 THEN
    RAISE EXCEPTION 'p_kit exceeds 400000 bytes';
  END IF;
  -- Second line of defense behind rebuild-kit.ts looksLikeSecret(): never store anything that looks like a key/token.
  IF v_text ~ 'eyJ[A-Za-z0-9_-]{5,}\.eyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}'
     OR v_text ~ '(^|[^A-Za-z0-9])sk-[A-Za-z0-9_-]{16,}'
     OR v_text ~ '(^|[^A-Za-z0-9])sbp_[A-Za-z0-9]{16,}'
     OR v_text ~ '(^|[^A-Za-z0-9])sb_secret_[A-Za-z0-9_-]{8,}'
     OR v_text ~ '(^|[^A-Za-z0-9])whsec_[A-Za-z0-9+/=_-]{8,}'
     OR v_text ~ '-----BEGIN [A-Z ]*PRIVATE KEY-----'
     OR v_text ~ '(^|[^A-Za-z0-9])(ghp|gho|ghs|ghu|github_pat)_[A-Za-z0-9_]{16,}'
     OR v_text ~ '(^|[^A-Za-z0-9])AIza[0-9A-Za-z_-]{30,}'
     OR v_text ~ '(^|[^A-Z0-9])AKIA[0-9A-Z]{16}' THEN
    RAISE EXCEPTION 'Refusing rebuild kit: contains unredacted secret pattern';
  END IF;

  INSERT INTO public.ops_rebuild_kit (kit, problems)
  VALUES (p_kit, COALESCE(p_problems, '{}'))
  RETURNING id INTO v_id;
  RETURN v_id;
END
$f$;
REVOKE ALL ON FUNCTION public.ops_rebuild_kit_note(jsonb, text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ops_rebuild_kit_note(jsonb, text[]) TO service_role;

CREATE OR REPLACE FUNCTION public.ops_rebuild_kit_status()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $f$
DECLARE r public.ops_rebuild_kit%ROWTYPE;
BEGIN
  IF NOT public.ops_fix__admin() THEN
    RAISE EXCEPTION 'Only an admin can read rebuild kit status' USING ERRCODE = 'insufficient_privilege';
  END IF;
  SELECT * INTO r FROM public.ops_rebuild_kit ORDER BY at DESC, id DESC LIMIT 1;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  RETURN jsonb_build_object(
    'at', r.at,
    'auth_settings', CASE WHEN jsonb_typeof(r.kit -> 'auth') = 'object' THEN (SELECT count(*) FROM jsonb_object_keys(r.kit -> 'auth')) ELSE 0 END,
    'secrets', CASE WHEN jsonb_typeof(r.kit -> 'secrets') = 'array' THEN jsonb_array_length(r.kit -> 'secrets') ELSE 0 END,
    'functions', CASE WHEN jsonb_typeof(r.kit -> 'functions') = 'array' THEN jsonb_array_length(r.kit -> 'functions') ELSE 0 END,
    'versions', COALESCE(r.kit -> 'versions', '{}'::jsonb),
    'problems', to_jsonb(r.problems)
  );
END
$f$;
REVOKE ALL ON FUNCTION public.ops_rebuild_kit_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ops_rebuild_kit_status() TO authenticated;

-- Nightly at 19:50 UTC (02:50 Hanoi, before the 03:23 server backup).
DO $do$
DECLARE
  v_cron boolean := to_regprocedure('cron.schedule(text,text,text)') IS NOT NULL;
  v_net boolean := to_regprocedure('net.http_post(text,jsonb,jsonb,jsonb,integer)') IS NOT NULL;
  v_runner boolean := to_regclass('public.schedule_runner') IS NOT NULL;
BEGIN
  IF NOT (v_cron AND v_net AND v_runner) THEN
    RAISE NOTICE 'rebuild kit: pg_cron, pg_net or schedule_runner missing - no timer.';
    RETURN;
  END IF;
  BEGIN PERFORM cron.unschedule('rebuild-kit'); EXCEPTION WHEN OTHERS THEN NULL; END;
  PERFORM cron.schedule(
    'rebuild-kit',
    '50 19 * * *',
    $cmd$
    select net.http_post(
      url := 'https://aswgmbefikhsnhogtryv.supabase.co/functions/v1/rebuild-kit',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'apikey', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFzd2dtYmVmaWtoc25ob2d0cnl2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc3MzQwNTYsImV4cCI6MjA5MzMxMDA1Nn0.ELWucKWBlB-SSW5XfewHiNeHWpIkzHe2W_gQYlJc2Gw',
        'Authorization', 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFzd2dtYmVmaWtoc25ob2d0cnl2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc3MzQwNTYsImV4cCI6MjA5MzMxMDA1Nn0.ELWucKWBlB-SSW5XfewHiNeHWpIkzHe2W_gQYlJc2Gw',
        'x-schedule-runner-secret', (select token from public.schedule_runner where id = 1)),
      body := '{}'::jsonb,
      timeout_milliseconds := 60000);
    $cmd$);
END
$do$;
