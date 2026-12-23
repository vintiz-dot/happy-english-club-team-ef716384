-- LLM Error Visibility & Automated Deprecated-Model Lifecycle Guardian (23 Dec 2026):
--   1. Widens lesson_report_drafts.error (200 -> 1000 chars) and lesson_report_finish() (200 -> 900 chars)
--      so structured provider errors are stored cleanly without being cut off mid-JSON.
--   2. Widens llm_usage_events.error_code (120 -> 600 chars) so Admin > LLM models shows the full reason.
--   3. Adds public.llm_model_replacements (append-only audit log of every automatic model removal and
--      lowest-cost / maximum-capability replacement made by the `llm-model-guardian` cron worker).
--   4. Adds public.llm_admin_model_lifecycle_status() admin RPC for Admin > LLM models.
--   5. Schedules pg_cron job `llm-model-guardian` (every 6 hours) to invoke `llm-control` with
--      `{"action": "maintain_models"}` and the shared `x-schedule-runner-secret`.
--
-- Security:
--   - RLS enabled on public.llm_model_replacements; admin-only SELECT; service_role ALL; no direct browser writes.
--   - Explicit GRANTs (20260712023825 revoked default public grants).
--   - Cron scheduling is guarded so PGlite tests without pg_cron / schedule_runner install cleanly.

BEGIN;

-- ---------------------------------------------------------------------------------------------------------------
-- 1. Widen lesson_report_drafts.error and lesson_report_finish()

DO $widen_drafts$
BEGIN
  IF to_regclass('public.lesson_report_drafts') IS NOT NULL THEN
    ALTER TABLE public.lesson_report_drafts DROP CONSTRAINT IF EXISTS lesson_report_drafts_error_check;
    ALTER TABLE public.lesson_report_drafts
      ADD CONSTRAINT lesson_report_drafts_error_check CHECK (error IS NULL OR length(error) <= 1000);
  END IF;
END
$widen_drafts$;

DO $finish_fn$
BEGIN
  IF to_regclass('public.lesson_report_drafts') IS NOT NULL
     AND to_regprocedure('public.lesson_report_teacher_can(uuid)') IS NOT NULL THEN
    CREATE OR REPLACE FUNCTION public.lesson_report_finish(
      p_session uuid, p_run integer, p_body jsonb,
      p_model text DEFAULT NULL, p_usage jsonb DEFAULT NULL, p_error text DEFAULT NULL
    )
    RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
    BEGIN
      IF NOT public.lesson_report_teacher_can(p_session) THEN
        RAISE EXCEPTION 'Only a teacher of this class or an admin' USING ERRCODE = '42501';
      END IF;
      IF p_error IS NULL AND (p_body IS NULL OR jsonb_typeof(p_body) <> 'object') THEN
        RAISE EXCEPTION 'A draft is a JSON object' USING ERRCODE = '22023';
      END IF;
      UPDATE public.lesson_report_drafts SET
        status = CASE WHEN p_error IS NULL THEN 'ready' ELSE 'failed' END,
        body = CASE WHEN p_error IS NULL THEN p_body ELSE body END,
        model = coalesce(p_model, model), usage = coalesce(p_usage, usage),
        error = left(p_error, 900), finished_at = now()
      WHERE session_id = p_session AND run = p_run AND status = 'building';
      RETURN FOUND;
    END $f$;
  END IF;
END
$finish_fn$;

-- ---------------------------------------------------------------------------------------------------------------
-- 2. Widen llm_usage_events.error_code

DO $widen_usage$
BEGIN
  IF to_regclass('public.llm_usage_events') IS NOT NULL THEN
    ALTER TABLE public.llm_usage_events DROP CONSTRAINT IF EXISTS llm_usage_events_error_code_check;
    ALTER TABLE public.llm_usage_events
      ADD CONSTRAINT llm_usage_events_error_code_check CHECK (error_code IS NULL OR length(error_code) <= 600);
  END IF;
END
$widen_usage$;

-- ---------------------------------------------------------------------------------------------------------------
-- 3. Automated model lifecycle replacement audit table

CREATE TABLE IF NOT EXISTS public.llm_model_replacements (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ran_at         timestamptz NOT NULL DEFAULT now(),
  trigger        text NOT NULL DEFAULT 'cron' CHECK (trigger IN ('cron', 'admin', 'manual')),
  action         text NOT NULL CHECK (action IN ('removed_model', 'replaced_primary', 'replaced_fallback', 'added_fallback', 'probe_failed')),
  provider       text NOT NULL CHECK (length(provider) BETWEEN 1 AND 32),
  old_model_id   text NOT NULL CHECK (length(old_model_id) BETWEEN 1 AND 120),
  new_provider   text CHECK (new_provider IS NULL OR length(new_provider) BETWEEN 1 AND 32),
  new_model_id   text CHECK (new_model_id IS NULL OR length(new_model_id) BETWEEN 1 AND 120),
  task_key       text CHECK (task_key IS NULL OR length(task_key) BETWEEN 1 AND 80),
  reason         text NOT NULL CHECK (length(reason) BETWEEN 1 AND 500),
  old_cost_in    numeric(12, 4),
  old_cost_out   numeric(12, 4),
  new_cost_in    numeric(12, 4),
  new_cost_out   numeric(12, 4)
);

CREATE INDEX IF NOT EXISTS llm_model_replacements_ran_idx ON public.llm_model_replacements (ran_at DESC);

ALTER TABLE public.llm_model_replacements ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.llm_model_replacements FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.llm_model_replacements TO authenticated;
GRANT ALL ON public.llm_model_replacements TO service_role;

DROP POLICY IF EXISTS llm_model_replacements_admin_read ON public.llm_model_replacements;
CREATE POLICY llm_model_replacements_admin_read ON public.llm_model_replacements
  FOR SELECT TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));

-- ---------------------------------------------------------------------------------------------------------------
-- 4. Admin RPC: model lifecycle status & recent automatic replacements

CREATE OR REPLACE FUNCTION public.llm_admin_model_lifecycle_status()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $f$
DECLARE
  v_uid uuid := auth.uid();
  v_recent jsonb;
  v_last_run timestamptz;
  v_last_sync timestamptz;
  v_stale_count integer := 0;
  v_unavailable_tasks integer := 0;
BEGIN
  IF v_uid IS NULL OR NOT public.has_role(v_uid, 'admin') THEN
    RAISE EXCEPTION 'Only an admin may read LLM model lifecycle status' USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT COALESCE(jsonb_agg(row_to_json(r)), '[]'::jsonb)
  INTO v_recent
  FROM (
    SELECT id, ran_at, trigger, action, provider, old_model_id, new_provider, new_model_id,
           task_key, reason, old_cost_in, old_cost_out, new_cost_in, new_cost_out
    FROM public.llm_model_replacements
    ORDER BY ran_at DESC
    LIMIT 30
  ) r;

  SELECT max(ran_at) INTO v_last_run FROM public.llm_model_replacements;
  IF to_regclass('public.llm_model_catalog') IS NOT NULL THEN
    SELECT max(last_synced_at),
           count(*) FILTER (WHERE NOT is_available)::int
      INTO v_last_sync, v_stale_count
    FROM public.llm_model_catalog;
  END IF;

  IF to_regclass('public.llm_task_configs') IS NOT NULL
     AND to_regclass('public.llm_model_catalog') IS NOT NULL THEN
    SELECT count(*)::int INTO v_unavailable_tasks
    FROM public.llm_task_configs tc
    WHERE NOT EXISTS (
      SELECT 1 FROM public.llm_model_catalog c
      WHERE c.provider = tc.provider AND c.model_id = tc.model_id AND c.is_available
    );
  END IF;

  RETURN jsonb_build_object(
    'last_replacement_at', v_last_run,
    'last_synced_at', v_last_sync,
    'unavailable_catalog_count', COALESCE(v_stale_count, 0),
    'unavailable_task_count', COALESCE(v_unavailable_tasks, 0),
    'recent', v_recent
  );
END
$f$;

REVOKE ALL ON FUNCTION public.llm_admin_model_lifecycle_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.llm_admin_model_lifecycle_status() TO authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 5. Schedule pg_cron worker `llm-model-guardian` (every 6 hours)

DO $cron$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron')
     AND EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_net')
     AND to_regclass('public.schedule_runner') IS NOT NULL THEN
    PERFORM cron.unschedule(jobid)
    FROM cron.job
    WHERE jobname = 'llm-model-guardian';

    PERFORM cron.schedule(
      'llm-model-guardian',
      '13 */6 * * *',
      $cmd$
      select net.http_post(
        url := 'https://aswgmbefikhsnhogtryv.supabase.co/functions/v1/llm-control',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'apikey', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFzd2dtYmVmaWtoc25ob2d0cnl2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc3MzQwNTYsImV4cCI6MjA5MzMxMDA1Nn0.ELWucKWBlB-SSW5XfewHiNeHWpIkzHe2W_gQYlJc2Gw',
          'Authorization', 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFzd2dtYmVmaWtoc25ob2d0cnl2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc3MzQwNTYsImV4cCI6MjA5MzMxMDA1Nn0.ELWucKWBlB-SSW5XfewHiNeHWpIkzHe2W_gQYlJc2Gw',
          'x-schedule-runner-secret', (select token from public.schedule_runner where id = 1)
        ),
        body := '{"action":"maintain_models"}'::jsonb,
        timeout_milliseconds := 120000
      );
      $cmd$
    );
  END IF;
END
$cron$;

COMMIT;
