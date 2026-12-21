-- LLM API Control Center (owner, 21 Dec 2026):
--   1. public.llm_model_catalog   Every model available across Anthropic, OpenAI, Google Gemini, DeepSeek, xAI and
--                                 OpenRouter, seeded with built-in pricing/capabilities and updated live from each
--                                 provider's /models endpoint by the admin edge function `llm-control`.
--   2. public.llm_task_configs    Live routing & mode overrides for every edge function / task that calls an LLM,
--                                 plus auto-discovered tasks registered on first call.
--   3. public.llm_usage_events    Append-only token, audio/image unit, latency and USD cost ledger for every LLM call,
--                                 backfilled idempotently from existing lesson_report_drafts, lesson_highlight_runs
--                                 and pip_talks token records.
--
-- Security:
--   - RLS enabled on all three tables; only admins may SELECT rows; nobody writes tables directly from the browser.
--   - Admin mutations go through llm_admin_set_task_config, llm_admin_reset_task_config and llm_admin_upsert_model,
--     and aggregated spend analytics go through llm_admin_cost_summary.
--   - Edge functions read configs and append usage events via service_role.

DO $pre$
BEGIN
  IF to_regprocedure('public.has_role(uuid, public.app_role)') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install: public.has_role(uuid, public.app_role) is required';
  END IF;
END
$pre$;

BEGIN;

-- ---------------------------------------------------------------------------------------------------------------
-- 1. Model catalog (built-in + live provider /models sync + custom admin additions)

CREATE TABLE IF NOT EXISTS public.llm_model_catalog (
  id                      text PRIMARY KEY CHECK (length(id) BETWEEN 3 AND 160),
  provider                text NOT NULL CHECK (provider IN ('anthropic', 'openai', 'google', 'deepseek', 'xai', 'openrouter')),
  model_id                text NOT NULL CHECK (length(model_id) BETWEEN 1 AND 120),
  display_name            text NOT NULL CHECK (length(display_name) BETWEEN 1 AND 160),
  family                  text CHECK (family IS NULL OR length(family) <= 60),
  modality                text NOT NULL DEFAULT 'chat' CHECK (modality IN ('chat', 'stt', 'image')),
  capabilities            text[] NOT NULL DEFAULT ARRAY['text', 'json']::text[],
  supported_modes         text[] NOT NULL DEFAULT ARRAY['instant', 'fast', 'balanced', 'deep']::text[],
  input_usd_per_1m        numeric(12, 4) NOT NULL DEFAULT 0 CHECK (input_usd_per_1m >= 0),
  output_usd_per_1m       numeric(12, 4) NOT NULL DEFAULT 0 CHECK (output_usd_per_1m >= 0),
  cached_input_usd_per_1m numeric(12, 4) CHECK (cached_input_usd_per_1m IS NULL OR cached_input_usd_per_1m >= 0),
  unit_usd                numeric(12, 6) CHECK (unit_usd IS NULL OR unit_usd >= 0),
  unit_kind               text NOT NULL DEFAULT 'tokens' CHECK (unit_kind IN ('tokens', 'minute', 'image')),
  context_window          integer CHECK (context_window IS NULL OR context_window > 0),
  max_output_tokens       integer CHECK (max_output_tokens IS NULL OR max_output_tokens > 0),
  speed_tier              text NOT NULL DEFAULT 'balanced' CHECK (speed_tier IN ('instant', 'fast', 'balanced', 'thorough')),
  quality_tier            text NOT NULL DEFAULT 'high' CHECK (quality_tier IN ('frontier', 'high', 'standard', 'economy')),
  source                  text NOT NULL DEFAULT 'builtin' CHECK (source IN ('builtin', 'live_api', 'custom')),
  is_available            boolean NOT NULL DEFAULT true,
  released_at             date,
  last_synced_at          timestamptz,
  notes                   text CHECK (notes IS NULL OR length(notes) <= 500),
  updated_at              timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT llm_model_catalog_provider_model_key UNIQUE (provider, model_id)
);

CREATE INDEX IF NOT EXISTS llm_model_catalog_provider_idx ON public.llm_model_catalog (provider, modality, is_available);

-- ---------------------------------------------------------------------------------------------------------------
-- 2. Per-task routing & mode overrides

CREATE TABLE IF NOT EXISTS public.llm_task_configs (
  task_key          text PRIMARY KEY CHECK (task_key ~ '^[a-z0-9][a-z0-9:_-]{1,79}$'),
  function_name     text NOT NULL CHECK (function_name ~ '^[a-z0-9][a-z0-9_-]{1,63}$'),
  provider          text NOT NULL CHECK (provider IN ('anthropic', 'openai', 'google', 'deepseek', 'xai', 'openrouter')),
  model_id          text NOT NULL CHECK (length(model_id) BETWEEN 1 AND 120),
  mode              text NOT NULL DEFAULT 'balanced' CHECK (mode IN ('off', 'instant', 'fast', 'balanced', 'deep')),
  fallback_provider text CHECK (fallback_provider IS NULL OR fallback_provider IN ('anthropic', 'openai', 'google', 'deepseek', 'xai', 'openrouter')),
  fallback_model_id text CHECK (fallback_model_id IS NULL OR length(fallback_model_id) BETWEEN 1 AND 120),
  temperature       numeric(4, 2) CHECK (temperature IS NULL OR (temperature >= 0 AND temperature <= 2)),
  max_tokens        integer CHECK (max_tokens IS NULL OR (max_tokens >= 64 AND max_tokens <= 65536)),
  enabled           boolean NOT NULL DEFAULT true,
  auto_discovered   boolean NOT NULL DEFAULT false,
  notes             text CHECK (notes IS NULL OR length(notes) <= 400),
  updated_by        uuid,
  updated_at        timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS llm_task_configs_function_idx ON public.llm_task_configs (function_name);

-- ---------------------------------------------------------------------------------------------------------------
-- 3. Usage & cost ledger

CREATE TABLE IF NOT EXISTS public.llm_usage_events (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_key         text NOT NULL CHECK (length(task_key) BETWEEN 1 AND 80),
  function_name    text NOT NULL CHECK (length(function_name) BETWEEN 1 AND 64),
  provider         text NOT NULL CHECK (length(provider) BETWEEN 1 AND 32),
  model_id         text NOT NULL CHECK (length(model_id) BETWEEN 1 AND 120),
  mode             text CHECK (mode IS NULL OR length(mode) <= 24),
  input_tokens     integer NOT NULL DEFAULT 0 CHECK (input_tokens >= 0),
  output_tokens    integer NOT NULL DEFAULT 0 CHECK (output_tokens >= 0),
  reasoning_tokens integer NOT NULL DEFAULT 0 CHECK (reasoning_tokens >= 0),
  audio_seconds    numeric(10, 2) NOT NULL DEFAULT 0 CHECK (audio_seconds >= 0),
  images_count     integer NOT NULL DEFAULT 0 CHECK (images_count >= 0),
  cost_usd         numeric(14, 8) NOT NULL DEFAULT 0 CHECK (cost_usd >= 0),
  latency_ms       integer CHECK (latency_ms IS NULL OR latency_ms >= 0),
  is_fallback      boolean NOT NULL DEFAULT false,
  status           text NOT NULL DEFAULT 'ok' CHECK (status IN ('ok', 'error')),
  error_code       text CHECK (error_code IS NULL OR length(error_code) <= 120),
  source_ref       text CONSTRAINT llm_usage_events_source_ref_key UNIQUE,
  created_at       timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS llm_usage_events_created_idx ON public.llm_usage_events (created_at DESC);
CREATE INDEX IF NOT EXISTS llm_usage_events_task_created_idx ON public.llm_usage_events (task_key, created_at DESC);
CREATE INDEX IF NOT EXISTS llm_usage_events_provider_model_idx ON public.llm_usage_events (provider, model_id, created_at DESC);

-- ---------------------------------------------------------------------------------------------------------------
-- 4. Row-Level Security & explicit grants

ALTER TABLE public.llm_model_catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.llm_task_configs  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.llm_usage_events  ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.llm_model_catalog, public.llm_task_configs, public.llm_usage_events FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.llm_model_catalog, public.llm_task_configs, public.llm_usage_events TO authenticated;
GRANT ALL ON public.llm_model_catalog, public.llm_task_configs, public.llm_usage_events TO service_role;

DROP POLICY IF EXISTS llm_model_catalog_admin_read ON public.llm_model_catalog;
CREATE POLICY llm_model_catalog_admin_read ON public.llm_model_catalog
  FOR SELECT TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));

DROP POLICY IF EXISTS llm_task_configs_admin_read ON public.llm_task_configs;
CREATE POLICY llm_task_configs_admin_read ON public.llm_task_configs
  FOR SELECT TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));

DROP POLICY IF EXISTS llm_usage_events_admin_read ON public.llm_usage_events;
CREATE POLICY llm_usage_events_admin_read ON public.llm_usage_events
  FOR SELECT TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));

-- ---------------------------------------------------------------------------------------------------------------
-- 5. Seed baseline model catalog across Anthropic, OpenAI, Google Gemini, DeepSeek & xAI

INSERT INTO public.llm_model_catalog (
  id, provider, model_id, display_name, family, modality, capabilities, supported_modes,
  input_usd_per_1m, output_usd_per_1m, cached_input_usd_per_1m, unit_usd, unit_kind,
  context_window, max_output_tokens, speed_tier, quality_tier, source, notes
) VALUES
  -- Anthropic Claude
  ('anthropic/claude-opus-5-5', 'anthropic', 'claude-opus-5-5', 'Claude Opus 5.5', 'opus', 'chat',
   ARRAY['text','json','tools','vision','streaming','thinking'], ARRAY['instant','fast','balanced','deep'],
   5.00, 25.00, 0.50, NULL, 'tokens', 200000, 32000, 'thorough', 'frontier', 'builtin',
   'Frontier reasoning & nuanced bilingual pedagogy; adaptive thinking with effort control.'),
  ('anthropic/claude-sonnet-5-5', 'anthropic', 'claude-sonnet-5-5', 'Claude Sonnet 5.5', 'sonnet', 'chat',
   ARRAY['text','json','tools','vision','streaming','thinking'], ARRAY['instant','fast','balanced','deep'],
   3.00, 15.00, 0.30, NULL, 'tokens', 200000, 32000, 'balanced', 'high', 'builtin',
   'Sweet-spot balance of speed, structured JSON reliability, vision, and cost.'),
  ('anthropic/claude-haiku-5-5', 'anthropic', 'claude-haiku-5-5', 'Claude Haiku 5.5', 'haiku', 'chat',
   ARRAY['text','json','tools','vision','streaming'], ARRAY['instant','fast','balanced'],
   0.80, 4.00, 0.08, NULL, 'tokens', 200000, 16000, 'instant', 'standard', 'builtin',
   'Ultra-fast, low-cost model ideal for high-volume vocabulary definitions and sentence checks.'),
  ('anthropic/claude-opus-4-6', 'anthropic', 'claude-opus-4-6', 'Claude Opus 4.6', 'opus', 'chat',
   ARRAY['text','json','tools','vision','streaming','thinking'], ARRAY['fast','balanced','deep'],
   5.00, 25.00, 0.50, NULL, 'tokens', 200000, 32000, 'thorough', 'frontier', 'builtin',
   'Previous-generation Opus flagship with extended thinking.'),
  ('anthropic/claude-sonnet-4-6', 'anthropic', 'claude-sonnet-4-6', 'Claude Sonnet 4.6', 'sonnet', 'chat',
   ARRAY['text','json','tools','vision','streaming','thinking'], ARRAY['instant','fast','balanced','deep'],
   3.00, 15.00, 0.30, NULL, 'tokens', 200000, 32000, 'balanced', 'high', 'builtin',
   'Previous-generation Sonnet workhorse.'),
  ('anthropic/claude-haiku-4-5', 'anthropic', 'claude-haiku-4-5', 'Claude Haiku 4.5', 'haiku', 'chat',
   ARRAY['text','json','tools','vision','streaming'], ARRAY['instant','fast','balanced'],
   0.80, 4.00, 0.08, NULL, 'tokens', 200000, 16000, 'instant', 'economy', 'builtin',
   'Previous-generation fast Claude Haiku.'),

  -- OpenAI
  ('openai/astra', 'openai', 'astra', 'OpenAI Astra', 'astra', 'chat',
   ARRAY['text','json','tools','vision','streaming','thinking'], ARRAY['instant','fast','balanced','deep'],
   2.50, 10.00, 0.625, NULL, 'tokens', 400000, 32768, 'fast', 'frontier', 'builtin',
   'Next-generation multimodal reasoning & structured output model with configurable reasoning effort.'),
  ('openai/gpt-5', 'openai', 'gpt-5', 'GPT-5', 'gpt-5', 'chat',
   ARRAY['text','json','tools','vision','streaming','thinking'], ARRAY['instant','fast','balanced','deep'],
   1.25, 10.00, 0.125, NULL, 'tokens', 400000, 32768, 'balanced', 'frontier', 'builtin',
   'OpenAI flagship unified reasoning and multimodal model.'),
  ('openai/gpt-5-mini', 'openai', 'gpt-5-mini', 'GPT-5 mini', 'gpt-5', 'chat',
   ARRAY['text','json','tools','vision','streaming','thinking'], ARRAY['instant','fast','balanced','deep'],
   0.25, 2.00, 0.025, NULL, 'tokens', 400000, 32768, 'fast', 'high', 'builtin',
   'High-efficiency reasoning & structured JSON model at a fraction of flagship cost.'),
  ('openai/gpt-5-nano', 'openai', 'gpt-5-nano', 'GPT-5 nano', 'gpt-5', 'chat',
   ARRAY['text','json','tools','vision','streaming'], ARRAY['instant','fast'],
   0.05, 0.40, 0.005, NULL, 'tokens', 400000, 16384, 'instant', 'economy', 'builtin',
   'Lowest-cost sub-second model for simple classification, dictation polish and quick checks.'),
  ('openai/gpt-4.1', 'openai', 'gpt-4.1', 'GPT-4.1', 'gpt-4.1', 'chat',
   ARRAY['text','json','tools','vision','streaming'], ARRAY['instant','fast','balanced','deep'],
   2.00, 8.00, 0.50, NULL, 'tokens', 1000000, 32768, 'fast', 'high', 'builtin',
   '1M-token non-reasoning model with crisp instruction following.'),
  ('openai/gpt-4.1-mini', 'openai', 'gpt-4.1-mini', 'GPT-4.1 mini', 'gpt-4.1', 'chat',
   ARRAY['text','json','tools','vision','streaming'], ARRAY['instant','fast','balanced'],
   0.40, 1.60, 0.10, NULL, 'tokens', 1000000, 32768, 'fast', 'standard', 'builtin',
   'Fast 1M-context multimodal model for OCR, worksheets and summaries.'),
  ('openai/gpt-4.1-nano', 'openai', 'gpt-4.1-nano', 'GPT-4.1 nano', 'gpt-4.1', 'chat',
   ARRAY['text','json','tools','vision','streaming'], ARRAY['instant','fast'],
   0.10, 0.40, 0.025, NULL, 'tokens', 1000000, 16384, 'instant', 'economy', 'builtin',
   'Ultra-cheap non-reasoning model.'),
  ('openai/gpt-4o', 'openai', 'gpt-4o', 'GPT-4o', 'gpt-4o', 'chat',
   ARRAY['text','json','tools','vision','streaming'], ARRAY['instant','fast','balanced','deep'],
   2.50, 10.00, 1.25, NULL, 'tokens', 128000, 16384, 'fast', 'high', 'builtin',
   'Proven omni model used for CEFR level defense and mono-room speaker labeling.'),
  ('openai/gpt-4o-mini', 'openai', 'gpt-4o-mini', 'GPT-4o mini', 'gpt-4o', 'chat',
   ARRAY['text','json','tools','vision','streaming'], ARRAY['instant','fast','balanced'],
   0.15, 0.60, 0.075, NULL, 'tokens', 128000, 16384, 'instant', 'economy', 'builtin',
   'Low-cost multimodal model used across dictionary, dictation, work feedback and fallbacks.'),
  ('openai/o3', 'openai', 'o3', 'OpenAI o3', 'reasoning', 'chat',
   ARRAY['text','json','tools','vision','thinking'], ARRAY['fast','balanced','deep'],
   2.00, 8.00, 0.50, NULL, 'tokens', 200000, 100000, 'thorough', 'frontier', 'builtin',
   'Deep multi-step reasoning model for complex exam item generation and grading.'),
  ('openai/o4-mini', 'openai', 'o4-mini', 'OpenAI o4-mini', 'reasoning', 'chat',
   ARRAY['text','json','tools','vision','thinking'], ARRAY['instant','fast','balanced','deep'],
   1.10, 4.40, 0.275, NULL, 'tokens', 200000, 100000, 'fast', 'high', 'builtin',
   'Fast reasoning model with strong rubric and CEFR grading consistency.'),
  ('openai/whisper-1', 'openai', 'whisper-1', 'Whisper v2 (Audio STT)', 'whisper', 'stt',
   ARRAY['stt'], ARRAY['balanced'],
   0, 0, NULL, 0.006000, 'minute', NULL, NULL, 'fast', 'standard', 'builtin',
   'Timestamped verbose_json speech recognition (<25 MB files).'),
  ('openai/gpt-4o-transcribe', 'openai', 'gpt-4o-transcribe', 'GPT-4o Transcribe', 'whisper', 'stt',
   ARRAY['stt'], ARRAY['balanced'],
   0, 0, NULL, 0.006000, 'minute', NULL, NULL, 'fast', 'high', 'builtin',
   'Higher-accuracy ESL & noisy-classroom speech transcription.'),
  ('openai/gpt-4o-mini-transcribe', 'openai', 'gpt-4o-mini-transcribe', 'GPT-4o mini Transcribe', 'whisper', 'stt',
   ARRAY['stt'], ARRAY['fast','balanced'],
   0, 0, NULL, 0.003000, 'minute', NULL, NULL, 'instant', 'economy', 'builtin',
   'Half-price speech transcription for short clips and homework.'),
  ('openai/dall-e-3', 'openai', 'dall-e-3', 'DALL·E 3', 'image', 'image',
   ARRAY['image_gen'], ARRAY['balanced','deep'],
   0, 0, NULL, 0.040000, 'image', NULL, NULL, 'balanced', 'high', 'builtin',
   '1024x1024 child-friendly vocabulary card illustration generator.'),
  ('openai/gpt-image-1', 'openai', 'gpt-image-1', 'GPT Image 1', 'image', 'image',
   ARRAY['image_gen'], ARRAY['fast','balanced','deep'],
   0, 0, NULL, 0.040000, 'image', NULL, NULL, 'balanced', 'frontier', 'builtin',
   'Native multimodal image generator with crisp visual accuracy.'),

  -- Google Gemini
  ('google/gemini-3.8-flash', 'google', 'gemini-3.8-flash', 'Gemini 3.8 Flash', 'gemini-flash', 'chat',
   ARRAY['text','json','tools','vision','audio_in','video_in','streaming','thinking'], ARRAY['fast','balanced','deep'],
   0.15, 0.60, 0.0375, NULL, 'tokens', 1048576, 65536, 'fast', 'high', 'builtin',
   'Native audio/video/vision Flash model used for Voice Points and Video Homework watching.'),
  ('google/gemini-3.6-flash', 'google', 'gemini-3.6-flash', 'Gemini 3.6 Flash', 'gemini-flash', 'chat',
   ARRAY['text','json','tools','vision','audio_in','video_in','streaming','thinking'], ARRAY['instant','fast','balanced','deep'],
   0.12, 0.50, 0.03, NULL, 'tokens', 1048576, 65536, 'instant', 'high', 'builtin',
   'Supports minimal thinking level for ultra-low-latency classroom voice commands.'),
  ('google/gemini-3.5-flash-lite', 'google', 'gemini-3.5-flash-lite', 'Gemini 3.5 Flash-Lite', 'gemini-flash', 'chat',
   ARRAY['text','json','tools','vision','audio_in','streaming','thinking'], ARRAY['instant','fast','balanced'],
   0.075, 0.30, 0.02, NULL, 'tokens', 1048576, 32768, 'instant', 'economy', 'builtin',
   'Ultra-fast minimal-thinking Flash-Lite model used by Pinky classroom voice planner.'),
  ('google/gemini-4-argon', 'google', 'gemini-4-argon', 'Gemini 4 Argon', 'gemini-pro', 'chat',
   ARRAY['text','json','tools','vision','audio_in','video_in','streaming','thinking'], ARRAY['fast','balanced','deep'],
   1.25, 5.00, 0.31, NULL, 'tokens', 2097152, 65536, 'balanced', 'frontier', 'builtin',
   'Frontier 2M-context multimodal Gemini model for long video & full-lesson analysis.'),
  ('google/gemini-3-pro', 'google', 'gemini-3-pro', 'Gemini 3 Pro', 'gemini-pro', 'chat',
   ARRAY['text','json','tools','vision','audio_in','video_in','streaming','thinking'], ARRAY['fast','balanced','deep'],
   1.25, 5.00, 0.31, NULL, 'tokens', 2097152, 65536, 'balanced', 'frontier', 'builtin',
   'High-reasoning 2M-context multimodal Pro model.'),
  ('google/gemini-2.5-pro', 'google', 'gemini-2.5-pro', 'Gemini 2.5 Pro', 'gemini-pro', 'chat',
   ARRAY['text','json','tools','vision','audio_in','video_in','streaming','thinking'], ARRAY['fast','balanced','deep'],
   1.25, 10.00, 0.31, NULL, 'tokens', 1048576, 65536, 'thorough', 'high', 'builtin',
   'Proven 1M-context multimodal reasoning model.'),
  ('google/gemini-2.5-flash', 'google', 'gemini-2.5-flash', 'Gemini 2.5 Flash', 'gemini-flash', 'chat',
   ARRAY['text','json','tools','vision','audio_in','video_in','streaming','thinking'], ARRAY['instant','fast','balanced','deep'],
   0.15, 0.60, 0.0375, NULL, 'tokens', 1048576, 65536, 'fast', 'standard', 'builtin',
   'Supports zero-budget thinking (instant mode) for sub-second responses.'),
  ('google/gemini-2.5-flash-lite', 'google', 'gemini-2.5-flash-lite', 'Gemini 2.5 Flash-Lite', 'gemini-flash', 'chat',
   ARRAY['text','json','tools','vision','audio_in','streaming'], ARRAY['instant','fast'],
   0.075, 0.30, 0.018, NULL, 'tokens', 1048576, 32768, 'instant', 'economy', 'builtin',
   'Ultra-low-cost multimodal Flash-Lite model.'),

  -- DeepSeek
  ('deepseek/deepseek-chat', 'deepseek', 'deepseek-chat', 'DeepSeek V3 (Chat)', 'deepseek', 'chat',
   ARRAY['text','json','tools','streaming'], ARRAY['instant','fast','balanced'],
   0.27, 1.10, 0.07, NULL, 'tokens', 128000, 8192, 'fast', 'high', 'builtin',
   'High-value text & JSON generation model (requires DEEPSEEK_API_KEY).'),
  ('deepseek/deepseek-reasoner', 'deepseek', 'deepseek-reasoner', 'DeepSeek R1 (Reasoner)', 'deepseek', 'chat',
   ARRAY['text','json','thinking'], ARRAY['balanced','deep'],
   0.55, 2.19, 0.14, NULL, 'tokens', 128000, 32768, 'thorough', 'frontier', 'builtin',
   'Open-weights frontier reasoning model (requires DEEPSEEK_API_KEY).'),

  -- xAI Grok
  ('xai/grok-4', 'xai', 'grok-4', 'Grok 4', 'grok', 'chat',
   ARRAY['text','json','tools','vision','streaming','thinking'], ARRAY['fast','balanced','deep'],
   3.00, 15.00, 0.75, NULL, 'tokens', 256000, 32768, 'balanced', 'frontier', 'builtin',
   'xAI flagship multimodal reasoning model (requires XAI_API_KEY).'),
  ('xai/grok-3-mini', 'xai', 'grok-3-mini', 'Grok 3 Mini', 'grok', 'chat',
   ARRAY['text','json','tools','streaming','thinking'], ARRAY['instant','fast','balanced','deep'],
   0.30, 0.50, 0.075, NULL, 'tokens', 131072, 16384, 'fast', 'high', 'builtin',
   'Fast, low-cost reasoning model from xAI (requires XAI_API_KEY).')
ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------------------------------------------------------
-- 6. Admin RPCs (checked with has_role(auth.uid(), 'admin'))

CREATE OR REPLACE FUNCTION public.llm_admin_set_task_config(
  p_task_key          text,
  p_function_name     text,
  p_provider          text,
  p_model_id          text,
  p_mode              text DEFAULT 'balanced',
  p_fallback_provider text DEFAULT NULL,
  p_fallback_model_id text DEFAULT NULL,
  p_temperature       numeric DEFAULT NULL,
  p_max_tokens        integer DEFAULT NULL,
  p_enabled           boolean DEFAULT true,
  p_notes             text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $f$
DECLARE
  v_uid  uuid := auth.uid();
  v_task text := lower(btrim(COALESCE(p_task_key, '')));
  v_fn   text := lower(btrim(COALESCE(p_function_name, '')));
  v_prov text := lower(btrim(COALESCE(p_provider, '')));
  v_mod  text := btrim(COALESCE(p_model_id, ''));
  v_mode text := lower(btrim(COALESCE(p_mode, 'balanced')));
  v_fb_p text := NULLIF(lower(btrim(COALESCE(p_fallback_provider, ''))), '');
  v_fb_m text := NULLIF(btrim(COALESCE(p_fallback_model_id, '')), '');
  v_row  public.llm_task_configs;
BEGIN
  IF v_uid IS NULL OR NOT public.has_role(v_uid, 'admin') THEN
    RAISE EXCEPTION 'Only an admin may change LLM routing settings' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF v_task !~ '^[a-z0-9][a-z0-9:_-]{1,79}$' THEN
    RAISE EXCEPTION 'Invalid task_key: %', v_task USING ERRCODE = 'invalid_parameter_value';
  END IF;
  IF v_fn !~ '^[a-z0-9][a-z0-9_-]{1,63}$' THEN
    RAISE EXCEPTION 'Invalid function_name: %', v_fn USING ERRCODE = 'invalid_parameter_value';
  END IF;
  IF v_prov NOT IN ('anthropic', 'openai', 'google', 'deepseek', 'xai', 'openrouter') THEN
    RAISE EXCEPTION 'Unsupported LLM provider: %', v_prov USING ERRCODE = 'invalid_parameter_value';
  END IF;
  IF length(v_mod) < 1 OR length(v_mod) > 120 THEN
    RAISE EXCEPTION 'Model ID must be between 1 and 120 characters' USING ERRCODE = 'invalid_parameter_value';
  END IF;
  IF v_mode NOT IN ('off', 'instant', 'fast', 'balanced', 'deep') THEN
    RAISE EXCEPTION 'Invalid LLM mode: %', v_mode USING ERRCODE = 'invalid_parameter_value';
  END IF;
  IF (v_fb_p IS NULL) <> (v_fb_m IS NULL) THEN
    v_fb_p := NULL;
    v_fb_m := NULL;
  END IF;

  INSERT INTO public.llm_task_configs (
    task_key, function_name, provider, model_id, mode,
    fallback_provider, fallback_model_id, temperature, max_tokens,
    enabled, auto_discovered, notes, updated_by, updated_at
  )
  VALUES (
    v_task, v_fn, v_prov, v_mod, v_mode,
    v_fb_p, v_fb_m, p_temperature, p_max_tokens,
    COALESCE(p_enabled, true), false, NULLIF(left(btrim(COALESCE(p_notes, '')), 400), ''),
    v_uid, now()
  )
  ON CONFLICT (task_key) DO UPDATE SET
    function_name     = EXCLUDED.function_name,
    provider          = EXCLUDED.provider,
    model_id          = EXCLUDED.model_id,
    mode              = EXCLUDED.mode,
    fallback_provider = EXCLUDED.fallback_provider,
    fallback_model_id = EXCLUDED.fallback_model_id,
    temperature       = EXCLUDED.temperature,
    max_tokens        = EXCLUDED.max_tokens,
    enabled           = EXCLUDED.enabled,
    auto_discovered   = false,
    notes             = EXCLUDED.notes,
    updated_by        = v_uid,
    updated_at        = now()
  RETURNING * INTO v_row;

  IF to_regprocedure('public.ops_fix__log(text,uuid,integer,jsonb,jsonb)') IS NOT NULL THEN
    PERFORM public.ops_fix__log(
      'llm_task_config',
      NULL,
      1,
      jsonb_build_object('task_key', v_task, 'provider', v_prov, 'model_id', v_mod, 'mode', v_mode),
      NULL
    );
  END IF;

  RETURN to_jsonb(v_row);
END
$f$;

REVOKE ALL ON FUNCTION public.llm_admin_set_task_config(text, text, text, text, text, text, text, numeric, integer, boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.llm_admin_set_task_config(text, text, text, text, text, text, text, numeric, integer, boolean, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.llm_admin_reset_task_config(p_task_key text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $f$
DECLARE
  v_uid   uuid := auth.uid();
  v_key   text := lower(btrim(COALESCE(p_task_key, '')));
  v_count integer := 0;
BEGIN
  IF v_uid IS NULL OR NOT public.has_role(v_uid, 'admin') THEN
    RAISE EXCEPTION 'Only an admin may reset LLM routing settings' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF v_key = 'all' THEN
    DELETE FROM public.llm_task_configs WHERE NOT auto_discovered;
    GET DIAGNOSTICS v_count = ROW_COUNT;
  ELSE
    DELETE FROM public.llm_task_configs WHERE task_key = v_key;
    GET DIAGNOSTICS v_count = ROW_COUNT;
  END IF;
  RETURN jsonb_build_object('ok', true, 'removed', v_count);
END
$f$;

REVOKE ALL ON FUNCTION public.llm_admin_reset_task_config(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.llm_admin_reset_task_config(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.llm_admin_upsert_model(
  p_provider          text,
  p_model_id          text,
  p_display_name      text,
  p_modality          text DEFAULT 'chat',
  p_capabilities      text[] DEFAULT ARRAY['text','json']::text[],
  p_supported_modes   text[] DEFAULT ARRAY['instant','fast','balanced','deep']::text[],
  p_input_usd_per_1m  numeric DEFAULT 0,
  p_output_usd_per_1m numeric DEFAULT 0,
  p_unit_usd          numeric DEFAULT NULL,
  p_unit_kind         text DEFAULT 'tokens',
  p_context_window    integer DEFAULT NULL,
  p_max_output_tokens integer DEFAULT NULL,
  p_speed_tier        text DEFAULT 'balanced',
  p_quality_tier      text DEFAULT 'high',
  p_notes             text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $f$
DECLARE
  v_uid  uuid := auth.uid();
  v_prov text := lower(btrim(COALESCE(p_provider, '')));
  v_mod  text := btrim(COALESCE(p_model_id, ''));
  v_id   text;
  v_row  public.llm_model_catalog;
BEGIN
  IF v_uid IS NULL OR NOT public.has_role(v_uid, 'admin') THEN
    RAISE EXCEPTION 'Only an admin may manage the LLM model catalog' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF v_prov NOT IN ('anthropic', 'openai', 'google', 'deepseek', 'xai', 'openrouter') THEN
    RAISE EXCEPTION 'Unsupported LLM provider: %', v_prov USING ERRCODE = 'invalid_parameter_value';
  END IF;
  IF length(v_mod) < 1 OR length(v_mod) > 120 THEN
    RAISE EXCEPTION 'Invalid model_id' USING ERRCODE = 'invalid_parameter_value';
  END IF;
  v_id := v_prov || '/' || v_mod;

  INSERT INTO public.llm_model_catalog (
    id, provider, model_id, display_name, modality, capabilities, supported_modes,
    input_usd_per_1m, output_usd_per_1m, unit_usd, unit_kind,
    context_window, max_output_tokens, speed_tier, quality_tier,
    source, is_available, notes, updated_at
  )
  VALUES (
    v_id, v_prov, v_mod,
    COALESCE(NULLIF(btrim(p_display_name), ''), v_mod),
    COALESCE(p_modality, 'chat'),
    COALESCE(p_capabilities, ARRAY['text','json']::text[]),
    COALESCE(p_supported_modes, ARRAY['instant','fast','balanced','deep']::text[]),
    GREATEST(0, COALESCE(p_input_usd_per_1m, 0)),
    GREATEST(0, COALESCE(p_output_usd_per_1m, 0)),
    p_unit_usd,
    COALESCE(p_unit_kind, 'tokens'),
    p_context_window,
    p_max_output_tokens,
    COALESCE(p_speed_tier, 'balanced'),
    COALESCE(p_quality_tier, 'high'),
    'custom',
    true,
    NULLIF(left(btrim(COALESCE(p_notes, '')), 500), ''),
    now()
  )
  ON CONFLICT (id) DO UPDATE SET
    display_name      = EXCLUDED.display_name,
    modality          = EXCLUDED.modality,
    capabilities      = EXCLUDED.capabilities,
    supported_modes   = EXCLUDED.supported_modes,
    input_usd_per_1m  = EXCLUDED.input_usd_per_1m,
    output_usd_per_1m = EXCLUDED.output_usd_per_1m,
    unit_usd          = EXCLUDED.unit_usd,
    unit_kind         = EXCLUDED.unit_kind,
    context_window    = COALESCE(EXCLUDED.context_window, public.llm_model_catalog.context_window),
    max_output_tokens = COALESCE(EXCLUDED.max_output_tokens, public.llm_model_catalog.max_output_tokens),
    speed_tier        = EXCLUDED.speed_tier,
    quality_tier      = EXCLUDED.quality_tier,
    is_available      = true,
    notes             = COALESCE(EXCLUDED.notes, public.llm_model_catalog.notes),
    updated_at        = now()
  RETURNING * INTO v_row;

  RETURN to_jsonb(v_row);
END
$f$;

REVOKE ALL ON FUNCTION public.llm_admin_upsert_model(text, text, text, text, text[], text[], numeric, numeric, numeric, text, integer, integer, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.llm_admin_upsert_model(text, text, text, text, text[], text[], numeric, numeric, numeric, text, integer, integer, text, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.llm_admin_cost_summary(p_days integer DEFAULT 30)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $f$
DECLARE
  v_uid    uuid := auth.uid();
  v_days   integer := LEAST(3650, GREATEST(1, COALESCE(p_days, 30)));
  v_since  timestamptz := now() - make_interval(days => v_days);
  v_totals jsonb;
  v_tasks  jsonb;
  v_provs  jsonb;
  v_models jsonb;
  v_daily  jsonb;
  v_recent jsonb;
BEGIN
  IF v_uid IS NULL OR NOT public.has_role(v_uid, 'admin') THEN
    RAISE EXCEPTION 'Only an admin may read LLM cost breakdowns' USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT jsonb_build_object(
    'window_days', v_days,
    'total_calls', count(*)::int,
    'ok_calls', count(*) FILTER (WHERE status = 'ok')::int,
    'error_calls', count(*) FILTER (WHERE status = 'error')::int,
    'fallback_calls', count(*) FILTER (WHERE is_fallback)::int,
    'total_input_tokens', COALESCE(sum(input_tokens), 0)::bigint,
    'total_output_tokens', COALESCE(sum(output_tokens), 0)::bigint,
    'total_reasoning_tokens', COALESCE(sum(reasoning_tokens), 0)::bigint,
    'total_audio_seconds', COALESCE(round(sum(audio_seconds), 1), 0),
    'total_images', COALESCE(sum(images_count), 0)::int,
    'total_cost_usd', COALESCE(round(sum(cost_usd), 6), 0),
    'avg_latency_ms', COALESCE(round(avg(latency_ms) FILTER (WHERE latency_ms IS NOT NULL)), 0)::int
  )
  INTO v_totals
  FROM public.llm_usage_events
  WHERE created_at >= v_since;

  SELECT COALESCE(jsonb_agg(row_to_json(t) ORDER BY t.cost_usd DESC, t.calls DESC), '[]'::jsonb)
  INTO v_tasks
  FROM (
    SELECT
      task_key,
      max(function_name) AS function_name,
      count(*)::int AS calls,
      count(*) FILTER (WHERE status = 'error')::int AS errors,
      count(*) FILTER (WHERE is_fallback)::int AS fallbacks,
      COALESCE(sum(input_tokens), 0)::bigint AS input_tokens,
      COALESCE(sum(output_tokens), 0)::bigint AS output_tokens,
      COALESCE(round(sum(cost_usd), 6), 0) AS cost_usd,
      COALESCE(round(avg(latency_ms) FILTER (WHERE latency_ms IS NOT NULL)), 0)::int AS avg_latency_ms,
      max(created_at) AS last_called_at
    FROM public.llm_usage_events
    WHERE created_at >= v_since
    GROUP BY task_key
  ) t;

  SELECT COALESCE(jsonb_agg(row_to_json(p) ORDER BY p.cost_usd DESC, p.calls DESC), '[]'::jsonb)
  INTO v_provs
  FROM (
    SELECT
      provider,
      count(*)::int AS calls,
      COALESCE(sum(input_tokens), 0)::bigint AS input_tokens,
      COALESCE(sum(output_tokens), 0)::bigint AS output_tokens,
      COALESCE(round(sum(cost_usd), 6), 0) AS cost_usd
    FROM public.llm_usage_events
    WHERE created_at >= v_since
    GROUP BY provider
  ) p;

  SELECT COALESCE(jsonb_agg(row_to_json(m) ORDER BY m.cost_usd DESC, m.calls DESC), '[]'::jsonb)
  INTO v_models
  FROM (
    SELECT
      provider,
      model_id,
      count(*)::int AS calls,
      COALESCE(sum(input_tokens), 0)::bigint AS input_tokens,
      COALESCE(sum(output_tokens), 0)::bigint AS output_tokens,
      COALESCE(round(sum(cost_usd), 6), 0) AS cost_usd,
      COALESCE(round(avg(latency_ms) FILTER (WHERE latency_ms IS NOT NULL)), 0)::int AS avg_latency_ms
    FROM public.llm_usage_events
    WHERE created_at >= v_since
    GROUP BY provider, model_id
  ) m;

  SELECT COALESCE(jsonb_agg(row_to_json(d) ORDER BY d.day ASC), '[]'::jsonb)
  INTO v_daily
  FROM (
    SELECT
      ((created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date)::text AS day,
      count(*)::int AS calls,
      COALESCE(round(sum(cost_usd), 6), 0) AS cost_usd
    FROM public.llm_usage_events
    WHERE created_at >= v_since
    GROUP BY (created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
  ) d;

  SELECT COALESCE(jsonb_agg(row_to_json(r)), '[]'::jsonb)
  INTO v_recent
  FROM (
    SELECT
      id, task_key, function_name, provider, model_id, mode,
      input_tokens, output_tokens, reasoning_tokens, audio_seconds, images_count,
      round(cost_usd, 6) AS cost_usd, latency_ms, is_fallback, status, error_code, created_at
    FROM public.llm_usage_events
    ORDER BY created_at DESC
    LIMIT 40
  ) r;

  RETURN v_totals || jsonb_build_object(
    'by_task', v_tasks,
    'by_provider', v_provs,
    'by_model', v_models,
    'daily', v_daily,
    'recent_events', v_recent
  );
END
$f$;

REVOKE ALL ON FUNCTION public.llm_admin_cost_summary(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.llm_admin_cost_summary(integer) TO authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 7. Idempotent backfill of existing historical token usage (when those tables exist in this database)

DO $backfill$
BEGIN
  IF to_regclass('public.lesson_report_drafts') IS NOT NULL THEN
    EXECUTE $q$
      INSERT INTO public.llm_usage_events (
        task_key, function_name, provider, model_id, mode,
        input_tokens, output_tokens, cost_usd, status, source_ref, created_at
      )
      SELECT
        'lesson-report-draft',
        'lesson-report-draft',
        CASE WHEN COALESCE(d.model, 'claude-opus-5-5') ILIKE 'gpt%' OR COALESCE(d.model, '') ILIKE 'o%' THEN 'openai'
             WHEN COALESCE(d.model, '') ILIKE 'gemini%' THEN 'google'
             ELSE 'anthropic' END,
        COALESCE(NULLIF(d.model, ''), 'claude-opus-5-5'),
        'deep',
        GREATEST(0, COALESCE((d.usage ->> 'input_tokens')::int, 0)),
        GREATEST(0, COALESCE((d.usage ->> 'output_tokens')::int, 0)),
        round(
          (GREATEST(0, COALESCE((d.usage ->> 'input_tokens')::numeric, 0)) * COALESCE(c.input_usd_per_1m, 5.0)
         + GREATEST(0, COALESCE((d.usage ->> 'output_tokens')::numeric, 0)) * COALESCE(c.output_usd_per_1m, 25.0)) / 1000000.0,
          8
        ),
        CASE WHEN d.status = 'failed' THEN 'error' ELSE 'ok' END,
        'backfill:lesson_report_drafts:' || d.session_id::text || ':' || COALESCE(d.run::text, '1'),
        COALESCE(d.finished_at, d.started_at, now())
      FROM public.lesson_report_drafts d
      LEFT JOIN public.llm_model_catalog c ON c.model_id = COALESCE(NULLIF(d.model, ''), 'claude-opus-5-5')
      WHERE d.usage IS NOT NULL
        AND (COALESCE((d.usage ->> 'input_tokens')::int, 0) > 0 OR COALESCE((d.usage ->> 'output_tokens')::int, 0) > 0)
      ON CONFLICT (source_ref) DO NOTHING
    $q$;

    EXECUTE $q$
      INSERT INTO public.llm_usage_events (
        task_key, function_name, provider, model_id, mode,
        input_tokens, output_tokens, cost_usd, status, source_ref, created_at
      )
      SELECT
        'lesson-report-draft:children',
        'lesson-report-draft',
        CASE WHEN COALESCE(d.usage -> 'children' ->> 'model', 'claude-opus-5-5') ILIKE 'gpt%' THEN 'openai'
             WHEN COALESCE(d.usage -> 'children' ->> 'model', '') ILIKE 'gemini%' THEN 'google'
             ELSE 'anthropic' END,
        COALESCE(NULLIF(d.usage -> 'children' ->> 'model', ''), 'claude-opus-5-5'),
        'balanced',
        GREATEST(0, COALESCE((d.usage -> 'children' ->> 'input_tokens')::int, 0)),
        GREATEST(0, COALESCE((d.usage -> 'children' ->> 'output_tokens')::int, 0)),
        round(
          (GREATEST(0, COALESCE((d.usage -> 'children' ->> 'input_tokens')::numeric, 0)) * COALESCE(c.input_usd_per_1m, 5.0)
         + GREATEST(0, COALESCE((d.usage -> 'children' ->> 'output_tokens')::numeric, 0)) * COALESCE(c.output_usd_per_1m, 25.0)) / 1000000.0,
          8
        ),
        'ok',
        'backfill:lesson_report_children:' || d.session_id::text || ':' || COALESCE(d.run::text, '1'),
        COALESCE(d.finished_at, d.started_at, now())
      FROM public.lesson_report_drafts d
      LEFT JOIN public.llm_model_catalog c ON c.model_id = COALESCE(NULLIF(d.usage -> 'children' ->> 'model', ''), 'claude-opus-5-5')
      WHERE d.usage ? 'children'
        AND (COALESCE((d.usage -> 'children' ->> 'input_tokens')::int, 0) > 0
          OR COALESCE((d.usage -> 'children' ->> 'output_tokens')::int, 0) > 0)
      ON CONFLICT (source_ref) DO NOTHING
    $q$;
  END IF;

  IF to_regclass('public.lesson_highlight_runs') IS NOT NULL THEN
    EXECUTE $q$
      INSERT INTO public.llm_usage_events (
        task_key, function_name, provider, model_id, mode,
        input_tokens, output_tokens, cost_usd, status, source_ref, created_at
      )
      SELECT
        'lesson-highlights-judge',
        'lesson-highlights-judge',
        CASE WHEN COALESCE(r.model, 'claude-sonnet-5-5') ILIKE 'gpt%' THEN 'openai'
             WHEN COALESCE(r.model, '') ILIKE 'gemini%' THEN 'google'
             ELSE 'anthropic' END,
        COALESCE(NULLIF(r.model, ''), 'claude-sonnet-5-5'),
        'fast',
        GREATEST(0, COALESCE((r.usage ->> 'input_tokens')::int, 0)),
        GREATEST(0, COALESCE((r.usage ->> 'output_tokens')::int, 0)),
        round(
          (GREATEST(0, COALESCE((r.usage ->> 'input_tokens')::numeric, 0)) * COALESCE(c.input_usd_per_1m, 3.0)
         + GREATEST(0, COALESCE((r.usage ->> 'output_tokens')::numeric, 0)) * COALESCE(c.output_usd_per_1m, 15.0)) / 1000000.0,
          8
        ),
        CASE WHEN r.status = 'failed' THEN 'error' ELSE 'ok' END,
        'backfill:lesson_highlight_runs:' || r.id::text,
        COALESCE(r.judged_at, r.updated_at, r.created_at, now())
      FROM public.lesson_highlight_runs r
      LEFT JOIN public.llm_model_catalog c ON c.model_id = COALESCE(NULLIF(r.model, ''), 'claude-sonnet-5-5')
      WHERE r.usage IS NOT NULL
        AND (COALESCE((r.usage ->> 'input_tokens')::int, 0) > 0 OR COALESCE((r.usage ->> 'output_tokens')::int, 0) > 0)
      ON CONFLICT (source_ref) DO NOTHING
    $q$;
  END IF;

  IF to_regclass('public.pip_talks') IS NOT NULL THEN
    EXECUTE $q$
      INSERT INTO public.llm_usage_events (
        task_key, function_name, provider, model_id, mode,
        input_tokens, output_tokens, cost_usd, status, source_ref, created_at
      )
      SELECT
        'teach-pip:turn',
        'teach-pip',
        CASE WHEN COALESCE(p.draft ->> 'model', 'claude-opus-5-5') ILIKE 'gpt%' THEN 'openai'
             WHEN COALESCE(p.draft ->> 'model', '') ILIKE 'gemini%' THEN 'google'
             ELSE 'anthropic' END,
        COALESCE(NULLIF(p.draft ->> 'model', ''), 'claude-opus-5-5'),
        'fast',
        GREATEST(0, p.tokens_in),
        GREATEST(0, p.tokens_out),
        round(
          (GREATEST(0, p.tokens_in::numeric) * COALESCE(c.input_usd_per_1m, 5.0)
         + GREATEST(0, p.tokens_out::numeric) * COALESCE(c.output_usd_per_1m, 25.0)) / 1000000.0,
          8
        ),
        'ok',
        'backfill:pip_talks:' || p.id::text,
        COALESCE(p.ended_at, p.started_at, now())
      FROM public.pip_talks p
      LEFT JOIN public.llm_model_catalog c ON c.model_id = COALESCE(NULLIF(p.draft ->> 'model', ''), 'claude-opus-5-5')
      WHERE p.tokens_in > 0 OR p.tokens_out > 0
      ON CONFLICT (source_ref) DO NOTHING
    $q$;
  END IF;
END
$backfill$;

COMMIT;
