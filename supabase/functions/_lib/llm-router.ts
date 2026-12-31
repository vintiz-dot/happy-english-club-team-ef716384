/**
 * _lib/llm-router.ts — Unified LLM API Control Router, Cross-Provider Translator & Cost Ledger.
 *
 * Pure TypeScript + standard fetch (no remote imports), so Node/Bun unit suites and edge-function
 * type checks load it directly without stubs.
 *
 * Capabilities:
 *   1. Reads live per-task provider, model, mode, and fallback overrides from `public.llm_task_configs`
 *      with a 30-second in-memory cache per isolate (zero added latency on warm calls).
 *   2. Auto-registers newly created edge functions/tasks into `public.llm_task_configs` (`auto_discovered = true`)
 *      when an uncatalogued task calls the router, ensuring every new LLM caller appears on the Admin control page.
 *   3. Translates text, JSON-schema, and multimodal (vision/audio) prompts seamlessly across:
 *        - Anthropic Claude (`api.anthropic.com/v1/messages`)
 *        - OpenAI (`api.openai.com/v1/chat/completions` — GPT-4o, GPT-4.1, GPT-5, Astra, o3, o4-mini)
 *        - Google Gemini (`generativelanguage.googleapis.com/v1beta/models/...:generateContent`)
 *        - DeepSeek (`api.deepseek.com/chat/completions`)
 *        - xAI Grok (`api.x.ai/v1/chat/completions`)
 *        - OpenRouter (`openrouter.ai/api/v1/chat/completions`)
 *   4. Maps unified execution modes (`instant` | `fast` | `balanced` | `deep` | `off`) to each provider's
 *      native reasoning/thinking/effort/temperature controls.
 *   5. Appends exact token, audio/image unit, latency, and USD cost records to `public.llm_usage_events`.
 */

import { formatErrorMessage, formatProviderError } from "./llm-model-guardian.ts";

export type LlmProvider = "anthropic" | "openai" | "google" | "deepseek" | "xai" | "openrouter";
export type LlmMode = "off" | "instant" | "fast" | "balanced" | "deep";

export interface LlmTaskConfigRow {
  task_key: string;
  function_name: string;
  provider: LlmProvider;
  model_id: string;
  mode: LlmMode;
  fallback_provider: LlmProvider | null;
  fallback_model_id: string | null;
  temperature: number | null;
  max_tokens: number | null;
  enabled: boolean;
  auto_discovered?: boolean;
}

export interface ResolvedLlmConfig {
  taskKey: string;
  functionName: string;
  provider: LlmProvider;
  modelId: string;
  mode: LlmMode;
  fallbackProvider: LlmProvider | null;
  fallbackModelId: string | null;
  temperature: number | null;
  maxTokens: number | null;
  enabled: boolean;
  hasOverride: boolean;
}

export interface LlmDefaults {
  functionName?: string;
  provider: LlmProvider;
  modelId: string;
  mode?: LlmMode;
  fallbackProvider?: LlmProvider | null;
  fallbackModelId?: string | null;
  temperature?: number | null;
  maxTokens?: number | null;
}

export interface ModelPricing {
  inputUsdPer1M: number;
  outputUsdPer1M: number;
  unitUsd?: number;
  unitKind?: "tokens" | "minute" | "image";
}

/** Built-in pricing fallback table (USD per 1M tokens, or per minute/image). Synced DB pricing overrides this when loaded. */
export const BUILTIN_PRICING: Record<string, ModelPricing> = {
  "claude-opus-5-5": { inputUsdPer1M: 5.0, outputUsdPer1M: 25.0 },
  "claude-sonnet-5-5": { inputUsdPer1M: 3.0, outputUsdPer1M: 15.0 },
  "claude-haiku-5-5": { inputUsdPer1M: 0.8, outputUsdPer1M: 4.0 },
  "claude-opus-4-6": { inputUsdPer1M: 5.0, outputUsdPer1M: 25.0 },
  "claude-sonnet-4-6": { inputUsdPer1M: 3.0, outputUsdPer1M: 15.0 },
  "claude-haiku-4-5": { inputUsdPer1M: 0.8, outputUsdPer1M: 4.0 },
  "astra": { inputUsdPer1M: 2.5, outputUsdPer1M: 10.0 },
  "gpt-5": { inputUsdPer1M: 1.25, outputUsdPer1M: 10.0 },
  "gpt-5-mini": { inputUsdPer1M: 0.25, outputUsdPer1M: 2.0 },
  "gpt-5-nano": { inputUsdPer1M: 0.05, outputUsdPer1M: 0.4 },
  "gpt-4.1": { inputUsdPer1M: 2.0, outputUsdPer1M: 8.0 },
  "gpt-4.1-mini": { inputUsdPer1M: 0.4, outputUsdPer1M: 1.6 },
  "gpt-4.1-nano": { inputUsdPer1M: 0.1, outputUsdPer1M: 0.4 },
  "gpt-4o": { inputUsdPer1M: 2.5, outputUsdPer1M: 10.0 },
  "gpt-4o-mini": { inputUsdPer1M: 0.15, outputUsdPer1M: 0.6 },
  "o3": { inputUsdPer1M: 2.0, outputUsdPer1M: 8.0 },
  "o3-mini": { inputUsdPer1M: 1.1, outputUsdPer1M: 4.4 },
  "o4-mini": { inputUsdPer1M: 1.1, outputUsdPer1M: 4.4 },
  "whisper-1": { inputUsdPer1M: 0, outputUsdPer1M: 0, unitUsd: 0.006, unitKind: "minute" },
  "gpt-4o-transcribe": { inputUsdPer1M: 0, outputUsdPer1M: 0, unitUsd: 0.006, unitKind: "minute" },
  "gpt-4o-mini-transcribe": { inputUsdPer1M: 0, outputUsdPer1M: 0, unitUsd: 0.003, unitKind: "minute" },
  "dall-e-3": { inputUsdPer1M: 0, outputUsdPer1M: 0, unitUsd: 0.04, unitKind: "image" },
  "gpt-image-1": { inputUsdPer1M: 0, outputUsdPer1M: 0, unitUsd: 0.04, unitKind: "image" },
  "gemini-3.8-flash": { inputUsdPer1M: 0.15, outputUsdPer1M: 0.6 },
  "gemini-3.6-flash": { inputUsdPer1M: 0.12, outputUsdPer1M: 0.5 },
  "gemini-3.5-flash-lite": { inputUsdPer1M: 0.075, outputUsdPer1M: 0.3 },
  "gemini-3.1-flash-lite": { inputUsdPer1M: 0.075, outputUsdPer1M: 0.3 },
  "gemini-4-argon": { inputUsdPer1M: 1.25, outputUsdPer1M: 5.0 },
  "gemini-3-pro": { inputUsdPer1M: 1.25, outputUsdPer1M: 5.0 },
  "gemini-2.5-pro": { inputUsdPer1M: 1.25, outputUsdPer1M: 10.0 },
  "gemini-2.5-flash": { inputUsdPer1M: 0.15, outputUsdPer1M: 0.6 },
  "gemini-2.5-flash-lite": { inputUsdPer1M: 0.075, outputUsdPer1M: 0.3 },
  "deepseek-chat": { inputUsdPer1M: 0.27, outputUsdPer1M: 1.1 },
  "deepseek-reasoner": { inputUsdPer1M: 0.55, outputUsdPer1M: 2.19 },
  "grok-4": { inputUsdPer1M: 3.0, outputUsdPer1M: 15.0 },
  "grok-3": { inputUsdPer1M: 3.0, outputUsdPer1M: 15.0 },
  "grok-3-mini": { inputUsdPer1M: 0.3, outputUsdPer1M: 0.5 },
};

/** Known built-in task keys; any caller presenting a different key is auto-registered so it shows on the control page. */
export const KNOWN_TASK_KEYS = new Set<string>([
  "word-enrichment",
  "save-word",
  "smart-dictionary",
  "smart-dictation",
  "explain-family-tuition",
  "generate-work-feedback",
  "refresh-student-profile",
  "ocr-vocab-scan",
  "generate-student-report",
  "video-rubric",
  "analyze-video-submission:stt",
  "analyze-video-submission:watch",
  "analyze-video-submission:judge",
  "teach-pip:turn",
  "teach-pip:draft",
  "lesson-report-draft",
  "lesson-report-draft:children",
  "lesson-highlights-judge",
  "analyze-transcript:report",
  "analyze-transcript:diarize",
  "transcribe-lesson-audio:stt",
  "transcribe-lesson-audio:label",
  "cefr-defense",
  "chat",
  "voice-award",
  "pinky-assist:helper",
  "pinky-assist:hear",
  "image-generate",
  "audit-eval-proxy",
]);

function getEnv(key: string): string | undefined {
  try {
    return (globalThis as any).Deno?.env?.get(key);
  } catch {
    return undefined;
  }
}

export function inferProviderFromModel(modelId: string, fallback: LlmProvider = "openai"): LlmProvider {
  const m = String(modelId || "").trim().toLowerCase();
  if (!m) return fallback;
  if (m.startsWith("claude-")) return "anthropic";
  if (m.startsWith("gemini-")) return "google";
  if (m.startsWith("deepseek-")) return "deepseek";
  if (m.startsWith("grok-")) return "xai";
  if (m.includes("/")) return "openrouter";
  if (/^(gpt-|o1|o3|o4|astra|chatgpt-|whisper-|dall-e-)/.test(m)) return "openai";
  return fallback;
}

export function inferPricingForModel(modelId: string): ModelPricing {
  const raw = String(modelId || "").trim().toLowerCase();
  if (BUILTIN_PRICING[raw]) return BUILTIN_PRICING[raw];
  const bare = raw.includes("/") ? raw.split("/").pop() || raw : raw;
  if (BUILTIN_PRICING[bare]) return BUILTIN_PRICING[bare];
  // Family heuristics for newly released date-stamped models (e.g. claude-sonnet-5-5-20261101, gpt-5-2026-10, etc.)
  for (const [k, v] of Object.entries(BUILTIN_PRICING)) {
    if (bare.startsWith(k + "-") || bare.startsWith(k + ":")) return v;
  }
  if (bare.includes("opus")) return { inputUsdPer1M: 5.0, outputUsdPer1M: 25.0 };
  if (bare.includes("sonnet")) return { inputUsdPer1M: 3.0, outputUsdPer1M: 15.0 };
  if (bare.includes("haiku")) return { inputUsdPer1M: 0.8, outputUsdPer1M: 4.0 };
  if (bare.includes("flash-lite") || bare.includes("nano")) return { inputUsdPer1M: 0.08, outputUsdPer1M: 0.35 };
  if (bare.includes("flash") || bare.includes("mini")) return { inputUsdPer1M: 0.2, outputUsdPer1M: 0.8 };
  if (bare.includes("gemini") && bare.includes("pro")) return { inputUsdPer1M: 1.25, outputUsdPer1M: 5.0 };
  if (bare.includes("transcribe") || bare.includes("whisper")) return { inputUsdPer1M: 0, outputUsdPer1M: 0, unitUsd: 0.006, unitKind: "minute" };
  if (bare.includes("image") || bare.includes("dall-e")) return { inputUsdPer1M: 0, outputUsdPer1M: 0, unitUsd: 0.04, unitKind: "image" };
  return { inputUsdPer1M: 2.0, outputUsdPer1M: 8.0 };
}

let dynamicPricingCache = new Map<string, ModelPricing>();

export function estimateLlmCostUsd(opts: {
  modelId: string;
  inputTokens?: number;
  outputTokens?: number;
  reasoningTokens?: number;
  audioSeconds?: number;
  imagesCount?: number;
}): number {
  const key = String(opts.modelId || "").toLowerCase();
  const p = dynamicPricingCache.get(key) ?? inferPricingForModel(key);
  let cost = 0;
  if (p.unitKind === "minute" && p.unitUsd) {
    cost += (Math.max(0, Number(opts.audioSeconds ?? 0)) / 60) * p.unitUsd;
  } else if (p.unitKind === "image" && p.unitUsd) {
    cost += Math.max(0, Number(opts.imagesCount ?? 0)) * p.unitUsd;
  }
  const inTok = Math.max(0, Number(opts.inputTokens ?? 0));
  const outTok = Math.max(0, Number(opts.outputTokens ?? 0));
  cost += (inTok * p.inputUsdPer1M + outTok * p.outputUsdPer1M) / 1_000_000;
  return Math.round(cost * 1e8) / 1e8;
}

export const CLOSEST_EDGE_REGION = "ap-southeast-1";

export function detectEdgeRegion(req?: Request): string {
  const fromEnv = getEnv("SB_REGION") || getEnv("DENO_REGION");
  if (fromEnv && fromEnv.trim()) return fromEnv.trim();
  const fromHeader = req?.headers?.get("x-sb-edge-region") || req?.headers?.get("x-region");
  if (fromHeader && fromHeader.trim()) return fromHeader.trim();
  return CLOSEST_EDGE_REGION;
}

export function providerSecretName(provider: LlmProvider): string {
  switch (provider) {
    case "anthropic": return "ANTHROPIC_API_KEY";
    case "openai": return "OPENAI_API_KEY";
    case "google": return "GEMINI_API_KEY";
    case "deepseek": return "DEEPSEEK_API_KEY";
    case "xai": return "XAI_API_KEY";
    case "openrouter": return "OPENROUTER_API_KEY";
  }
}

export function providerBaseUrlSecretName(provider: LlmProvider): string {
  switch (provider) {
    case "anthropic": return "ANTHROPIC_API_BASE_URL";
    case "openai": return "OPENAI_API_BASE_URL";
    case "google": return "GEMINI_API_BASE_URL";
    case "deepseek": return "DEEPSEEK_API_BASE_URL";
    case "xai": return "XAI_API_BASE_URL";
    case "openrouter": return "OPENROUTER_API_BASE_URL";
  }
}

export function defaultProviderBaseUrl(provider: LlmProvider): string {
  switch (provider) {
    case "anthropic": return "https://api.anthropic.com";
    case "openai": return "https://api.openai.com/v1";
    case "google": return "https://generativelanguage.googleapis.com/v1beta";
    case "deepseek": return "https://api.deepseek.com";
    case "xai": return "https://api.x.ai/v1";
    case "openrouter": return "https://openrouter.ai/api/v1";
  }
}

/**
 * Resolves the active HTTPS API base URL for `provider`.
 * Supports regional data-residency or APAC AI Gateway overrides via Supabase secrets:
 *   - `OPENAI_API_BASE_URL` = `https://ap.api.openai.com/v1` (OpenAI APAC Enterprise) or Azure OpenAI Singapore (`southeastasia`)
 *   - `XAI_API_BASE_URL`    = `https://us-west-1.api.x.ai/v1` (California trans-Pacific, ~70 ms closer to Vietnam than us-east-1)
 *   - `ANTHROPIC_API_BASE_URL` / `GEMINI_API_BASE_URL` = Cloudflare AI Gateway (Singapore POP) or Vertex/Bedrock Singapore proxy
 */
export function getProviderBaseUrl(provider: LlmProvider): string {
  const custom = getEnv(providerBaseUrlSecretName(provider))?.trim();
  if (custom && /^https:\/\//i.test(custom)) {
    return custom.replace(/\/+$/, "");
  }
  return defaultProviderBaseUrl(provider);
}

export function getProviderHost(provider: LlmProvider): string {
  try {
    return new URL(getProviderBaseUrl(provider)).host;
  } catch {
    return new URL(defaultProviderBaseUrl(provider)).host;
  }
}

export function getProviderApiKey(provider: LlmProvider): string | null {
  const val = getEnv(providerSecretName(provider));
  return val && val.trim() ? val.trim() : null;
}

// ---------------------------------------------------------------------------------------------------------------
// In-memory 30-second cache of `llm_task_configs` & dynamic `llm_model_catalog` pricing

const CONFIG_TTL_MS = 30_000;
let cachedConfigs: Map<string, LlmTaskConfigRow> | null = null;
let cachedAt = 0;
let inflightLoad: Promise<Map<string, LlmTaskConfigRow>> | null = null;
const autoRegisteredTasks = new Set<string>();

function isLiveSupabaseUrl(url: string | undefined): boolean {
  if (!url) return false;
  if (url.includes("example.supabase.co") || url.includes("localhost:0")) return false;
  return /^https?:\/\//i.test(url);
}

export function clearLlmConfigCache(): void {
  cachedConfigs = null;
  cachedAt = 0;
  inflightLoad = null;
}

async function fetchTaskConfigs(): Promise<Map<string, LlmTaskConfigRow>> {
  const envOverride = getEnv("LLM_TASK_OVERRIDES_JSON");
  if (envOverride) {
    try {
      const parsed = JSON.parse(envOverride);
      const map = new Map<string, LlmTaskConfigRow>();
      for (const [k, v] of Object.entries(parsed ?? {})) {
        if (v && typeof v === "object") map.set(k, { task_key: k, ...(v as any) });
      }
      return map;
    } catch {
      // fall through
    }
  }

  const url = getEnv("SUPABASE_URL");
  const serviceKey = getEnv("SUPABASE_SERVICE_ROLE_KEY");
  if (!isLiveSupabaseUrl(url) || !serviceKey) return new Map();

  const now = Date.now();
  if (cachedConfigs && now - cachedAt < CONFIG_TTL_MS) return cachedConfigs;
  if (inflightLoad) return inflightLoad;

  inflightLoad = (async () => {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 1500);
    try {
      const headers = {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        Accept: "application/json",
      };
      const [cfgRes, catRes] = await Promise.all([
        fetch(`${url}/rest/v1/llm_task_configs?select=*`, { headers, signal: ctl.signal }),
        fetch(`${url}/rest/v1/llm_model_catalog?select=provider,model_id,input_usd_per_1m,output_usd_per_1m,unit_usd,unit_kind`, {
          headers,
          signal: ctl.signal,
        }).catch(() => null),
      ]);
      if (catRes && catRes.ok) {
        const catRows = await catRes.json().catch(() => []);
        if (Array.isArray(catRows)) {
          const nextPricing = new Map<string, ModelPricing>();
          for (const r of catRows) {
            if (!r?.model_id) continue;
            const p: ModelPricing = {
              inputUsdPer1M: Number(r.input_usd_per_1m ?? 0),
              outputUsdPer1M: Number(r.output_usd_per_1m ?? 0),
              unitUsd: r.unit_usd != null ? Number(r.unit_usd) : undefined,
              unitKind: r.unit_kind ?? "tokens",
            };
            nextPricing.set(String(r.model_id).toLowerCase(), p);
            nextPricing.set(`${r.provider}/${r.model_id}`.toLowerCase(), p);
          }
          if (nextPricing.size > 0) dynamicPricingCache = nextPricing;
        }
      }
      if (!cfgRes.ok) return cachedConfigs ?? new Map();
      const rows = await cfgRes.json();
      const map = new Map<string, LlmTaskConfigRow>();
      if (Array.isArray(rows)) {
        for (const r of rows) {
          if (r && typeof r.task_key === "string") map.set(r.task_key, r as LlmTaskConfigRow);
        }
      }
      cachedConfigs = map;
      cachedAt = Date.now();
      return map;
    } catch {
      return cachedConfigs ?? new Map();
    } finally {
      clearTimeout(timer);
      inflightLoad = null;
    }
  })();

  return inflightLoad;
}

function runInBackground(p: Promise<unknown>): void {
  const safe = p.catch(() => undefined);
  const er = (globalThis as any).EdgeRuntime;
  if (er && typeof er.waitUntil === "function") {
    try { er.waitUntil(safe); } catch { /* ignore */ }
  }
}

function autoRegisterUnknownTask(taskKey: string, defaults: LlmDefaults): void {
  if (KNOWN_TASK_KEYS.has(taskKey) || autoRegisteredTasks.has(taskKey)) return;
  autoRegisteredTasks.add(taskKey);
  const url = getEnv("SUPABASE_URL");
  const serviceKey = getEnv("SUPABASE_SERVICE_ROLE_KEY");
  if (!isLiveSupabaseUrl(url) || !serviceKey) return;
  const fnName = (defaults.functionName || taskKey.split(":")[0] || "unknown").toLowerCase().replace(/[^a-z0-9_-]/g, "-").slice(0, 63);
  runInBackground(
    fetch(`${url}/rest/v1/llm_task_configs`, {
      method: "POST",
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        "Content-Type": "application/json",
        Prefer: "resolution=ignore-duplicates,return=minimal",
      },
      body: JSON.stringify({
        task_key: taskKey.toLowerCase().slice(0, 80),
        function_name: fnName,
        provider: defaults.provider,
        model_id: defaults.modelId,
        mode: defaults.mode ?? "balanced",
        fallback_provider: defaults.fallbackProvider ?? null,
        fallback_model_id: defaults.fallbackModelId ?? null,
        enabled: true,
        auto_discovered: true,
      }),
    }),
  );
}

export async function resolveTaskConfig(taskKey: string, defaults: LlmDefaults): Promise<ResolvedLlmConfig> {
  const key = String(taskKey || "default").trim().toLowerCase();
  const fnName = defaults.functionName || key.split(":")[0] || key;
  const map = await fetchTaskConfigs();
  const row = map.get(key);

  if (!row) {
    autoRegisterUnknownTask(key, defaults);
    return {
      taskKey: key,
      functionName: fnName,
      provider: defaults.provider,
      modelId: defaults.modelId,
      mode: defaults.mode ?? "balanced",
      fallbackProvider: defaults.fallbackProvider ?? null,
      fallbackModelId: defaults.fallbackModelId ?? null,
      temperature: defaults.temperature ?? null,
      maxTokens: defaults.maxTokens ?? null,
      enabled: true,
      hasOverride: false,
    };
  }

  const isAutoOnly = row.auto_discovered === true &&
    row.provider === defaults.provider &&
    row.model_id === defaults.modelId &&
    row.mode === (defaults.mode ?? "balanced");

  return {
    taskKey: key,
    functionName: row.function_name || fnName,
    provider: row.provider || inferProviderFromModel(row.model_id, defaults.provider),
    modelId: row.model_id || defaults.modelId,
    mode: row.mode || defaults.mode || "balanced",
    fallbackProvider: row.fallback_provider ?? defaults.fallbackProvider ?? null,
    fallbackModelId: row.fallback_model_id ?? defaults.fallbackModelId ?? null,
    temperature: row.temperature != null ? Number(row.temperature) : (defaults.temperature ?? null),
    maxTokens: row.max_tokens != null ? Number(row.max_tokens) : (defaults.maxTokens ?? null),
    enabled: row.enabled !== false,
    hasOverride: !isAutoOnly,
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Usage & cost logging

export interface LlmUsageEventInput {
  taskKey: string;
  functionName?: string;
  provider: LlmProvider;
  modelId: string;
  mode?: string | null;
  inputTokens?: number;
  outputTokens?: number;
  reasoningTokens?: number;
  audioSeconds?: number;
  imagesCount?: number;
  latencyMs?: number;
  isFallback?: boolean;
  status?: "ok" | "error";
  errorCode?: string | null;
}

export function recordLlmUsage(ev: LlmUsageEventInput): void {
  const costUsd = estimateLlmCostUsd({
    modelId: ev.modelId,
    inputTokens: ev.inputTokens,
    outputTokens: ev.outputTokens,
    reasoningTokens: ev.reasoningTokens,
    audioSeconds: ev.audioSeconds,
    imagesCount: ev.imagesCount,
  });

  const hook = (globalThis as any).__llmUsageHook;
  if (typeof hook === "function") {
    try { hook({ ...ev, costUsd }); } catch { /* ignore */ }
  }

  const url = getEnv("SUPABASE_URL");
  const serviceKey = getEnv("SUPABASE_SERVICE_ROLE_KEY");
  if (!isLiveSupabaseUrl(url) || !serviceKey) return;

  const fnName = (ev.functionName || ev.taskKey.split(":")[0] || "unknown").slice(0, 64);
  runInBackground(
    fetch(`${url}/rest/v1/llm_usage_events`, {
      method: "POST",
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        "Content-Type": "application/json",
        Prefer: "return=minimal",
      },
      body: JSON.stringify({
        task_key: ev.taskKey.slice(0, 80),
        function_name: fnName,
        provider: ev.provider,
        model_id: ev.modelId.slice(0, 120),
        mode: ev.mode ? String(ev.mode).slice(0, 24) : null,
        input_tokens: Math.max(0, Math.round(Number(ev.inputTokens ?? 0))),
        output_tokens: Math.max(0, Math.round(Number(ev.outputTokens ?? 0))),
        reasoning_tokens: Math.max(0, Math.round(Number(ev.reasoningTokens ?? 0))),
        audio_seconds: Math.max(0, Math.round(Number(ev.audioSeconds ?? 0) * 100) / 100),
        images_count: Math.max(0, Math.round(Number(ev.imagesCount ?? 0))),
        cost_usd: costUsd,
        latency_ms: ev.latencyMs != null ? Math.max(0, Math.round(ev.latencyMs)) : null,
        is_fallback: Boolean(ev.isFallback),
        status: ev.status === "error" ? "error" : "ok",
        error_code: ev.errorCode ? formatErrorMessage(ev.errorCode, 500) : null,
      }),
    }),
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Cross-provider multimodal content & mode normalization

export interface NormalizedPart {
  kind: "text" | "image" | "audio";
  text?: string;
  mimeType?: string;
  base64?: string;
  imageUrl?: string;
}

export function normalizeContentParts(content: unknown): NormalizedPart[] {
  if (typeof content === "string") return [{ kind: "text", text: content }];
  if (!Array.isArray(content)) return content != null ? [{ kind: "text", text: String(content) }] : [];
  const out: NormalizedPart[] = [];
  for (const item of content) {
    if (typeof item === "string") {
      out.push({ kind: "text", text: item });
      continue;
    }
    if (!item || typeof item !== "object") continue;
    const b = item as Record<string, any>;
    if (b.type === "text" && typeof b.text === "string") {
      out.push({ kind: "text", text: b.text });
    } else if (b.type === "image" && b.source?.type === "base64" && typeof b.source?.data === "string") {
      out.push({ kind: "image", mimeType: String(b.source.media_type || "image/jpeg"), base64: b.source.data });
    } else if (b.type === "image_url" && typeof b.image_url?.url === "string") {
      const u = String(b.image_url.url);
      const m = /^data:([^;]+);base64,([\s\S]+)$/.exec(u);
      if (m) out.push({ kind: "image", mimeType: m[1], base64: m[2] });
      else out.push({ kind: "image", imageUrl: u });
    } else if (b.inline_data && typeof b.inline_data.data === "string") {
      const mime = String(b.inline_data.mime_type || "application/octet-stream");
      if (mime.startsWith("audio/")) out.push({ kind: "audio", mimeType: mime, base64: b.inline_data.data });
      else out.push({ kind: "image", mimeType: mime, base64: b.inline_data.data });
    } else if (typeof b.text === "string") {
      out.push({ kind: "text", text: b.text });
    }
  }
  return out;
}

export function extractJsonObject<T = any>(rawText: string): T {
  const trimmed = String(rawText ?? "").trim();
  if (!trimmed) throw new Error("The model returned an empty reply");
  const unfenced = trimmed.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  try {
    return JSON.parse(unfenced) as T;
  } catch {
    const firstObj = unfenced.indexOf("{");
    const lastObj = unfenced.lastIndexOf("}");
    if (firstObj >= 0 && lastObj > firstObj) {
      return JSON.parse(unfenced.slice(firstObj, lastObj + 1)) as T;
    }
    throw new Error("The model's reply was not valid JSON");
  }
}

export function modeToEffort(mode: LlmMode): "low" | "medium" | "high" {
  if (mode === "instant" || mode === "fast") return "low";
  if (mode === "deep") return "high";
  return "medium";
}

function isOpenAiReasoningModel(modelId: string): boolean {
  const m = modelId.toLowerCase();
  return /^(o1|o3|o4|gpt-5|astra)/.test(m) || m.includes("reasoner") || m.includes("grok-4") || m.includes("grok-3-mini");
}

function openAiEndpoint(provider: LlmProvider): string {
  return `${getProviderBaseUrl(provider)}/chat/completions`;
}

export interface ProviderCallRequest {
  provider: LlmProvider;
  modelId: string;
  mode: LlmMode;
  system: string;
  userContent: unknown;
  messages?: { role: "user" | "assistant"; content: unknown }[];
  jsonMode?: boolean;
  jsonSchema?: Record<string, unknown>;
  strictJsonSchema?: boolean;
  maxTokens?: number;
  temperature?: number | null;
  timeoutMs?: number;
  apiKey?: string;
  fetchImpl?: typeof fetch;
}

export interface ProviderCallResult {
  text: string;
  model: string;
  provider: LlmProvider;
  usage: {
    input_tokens: number;
    output_tokens: number;
    reasoning_tokens: number;
  };
}

export class LlmKeyMissingError extends Error {
  provider: LlmProvider;
  constructor(provider: LlmProvider) {
    super(`${providerSecretName(provider)} is not set`);
    this.provider = provider;
  }
}

export async function callProviderChat(req: ProviderCallRequest): Promise<ProviderCallResult> {
  const f = req.fetchImpl ?? fetch;
  const apiKey = req.apiKey ?? getProviderApiKey(req.provider);
  if (!apiKey) throw new LlmKeyMissingError(req.provider);

  const wantJson = Boolean(req.jsonMode || req.jsonSchema);
  const schemaInstruction = wantJson && req.jsonSchema
    ? `\n\nReply with ONE valid JSON object and nothing else (no prose, no markdown fences), matching this JSON schema:\n${JSON.stringify(req.jsonSchema)}`
    : wantJson
      ? "\n\nReply with ONE valid JSON object and nothing else (no prose, no markdown fences)."
      : "";

  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), req.timeoutMs ?? 75_000);

  try {
    // ── 1. Anthropic Claude ──────────────────────────────────────────────
    if (req.provider === "anthropic") {
      const isHaiku = /haiku/i.test(req.modelId);
      const turns = (req.messages && req.messages.length > 0
        ? req.messages
        : [{ role: "user" as const, content: req.userContent }]
      ).map((t) => {
        const parts = normalizeContentParts(t.content);
        const blocks = parts.map((p) => {
          if (p.kind === "image" && p.base64) {
            return { type: "image", source: { type: "base64", media_type: p.mimeType || "image/jpeg", data: p.base64 } };
          }
          if (p.kind === "image" && p.imageUrl) {
            return { type: "image", source: { type: "url", url: p.imageUrl } };
          }
          return { type: "text", text: p.text ?? "" };
        });
        return { role: t.role, content: blocks.length === 1 && blocks[0].type === "text" ? blocks[0].text : blocks };
      });

      const useThinking = !isHaiku && (req.mode === "balanced" || req.mode === "deep");
      const maxTok = req.maxTokens ?? (useThinking ? 16000 : 4096);
      const effort = modeToEffort(req.mode);

      const buildBody = (rich: boolean): Record<string, unknown> => {
        const useStrict = rich && wantJson && req.jsonSchema && req.strictJsonSchema !== false;
        const body: Record<string, unknown> = {
          model: req.modelId,
          max_tokens: maxTok,
          system: useStrict ? req.system : `${req.system}${schemaInstruction}`.trim(),
          messages: turns,
        };
        if (rich) {
          body.thinking = useThinking ? { type: "adaptive" } : { type: "disabled" };
          body.output_config = useStrict
            ? { effort, format: { type: "json_schema", schema: req.jsonSchema } }
            : { effort };
        }
        return body;
      };

      const anthBase = getProviderBaseUrl("anthropic");
      const anthEndpoint = anthBase.endsWith("/v1") ? `${anthBase}/messages` : `${anthBase}/v1/messages`;
      let res = await f(anthEndpoint, {
        method: "POST",
        headers: {
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
          "content-type": "application/json",
        },
        body: JSON.stringify(buildBody(true)),
        signal: ctl.signal,
      });

      // Older Claude models (e.g. 3.5/3.7/4.x without output_config or adaptive thinking) gracefully step down to standard Messages API
      if (res.status === 400) {
        await res.body?.cancel().catch(() => undefined);
        res = await f(anthEndpoint, {
          method: "POST",
          headers: {
            "x-api-key": apiKey,
            "anthropic-version": "2023-06-01",
            "content-type": "application/json",
          },
          body: JSON.stringify(buildBody(false)),
          signal: ctl.signal,
        });
      }

      if (!res.ok) {
        const errTxt = (await res.text().catch(() => "")).slice(0, 1500);
        throw new Error(formatProviderError("anthropic", res.status, errTxt, 600));
      }
      const data = await res.json();
      if (data.stop_reason === "refusal") {
        throw new Error(`The model declined this request (${data.stop_details?.category ?? "refusal"})`);
      }
      if (data.stop_reason === "max_tokens") {
        throw new Error("The model ran out of room before finishing");
      }
      const text = (data.content ?? [])
        .filter((b: any) => b.type === "text")
        .map((b: any) => String(b.text ?? ""))
        .join("");
      return {
        text,
        model: String(data.model ?? req.modelId),
        provider: "anthropic",
        usage: {
          input_tokens: Number(data.usage?.input_tokens ?? 0),
          output_tokens: Number(data.usage?.output_tokens ?? 0),
          reasoning_tokens: 0,
        },
      };
    }

    // ── 2. Google Gemini ─────────────────────────────────────────────────
    if (req.provider === "google") {
      const turns = (req.messages && req.messages.length > 0
        ? req.messages
        : [{ role: "user" as const, content: req.userContent }]
      ).map((t) => {
        const parts = normalizeContentParts(t.content).map((p) => {
          if ((p.kind === "image" || p.kind === "audio") && p.base64) {
            return { inline_data: { mime_type: p.mimeType || "image/jpeg", data: p.base64 } };
          }
          return { text: p.text ?? "" };
        });
        return { role: t.role === "assistant" ? "model" : "user", parts };
      });

      const m = req.modelId.toLowerCase();
      const thinkingForMode = (): Record<string, unknown> | null => {
        if (/gemini-2\.5/.test(m)) {
          if (req.mode === "instant") return { thinkingBudget: 0 };
          if (req.mode === "fast") return { thinkingBudget: 256 };
          if (req.mode === "deep") return { thinkingBudget: 8192 };
          return { thinkingBudget: 1024 };
        }
        if (req.mode === "instant") {
          return /flash-lite|gemini-3\.6-flash|gemini-3-flash|gemini-3\.0-flash/.test(m)
            ? { thinkingLevel: "minimal" }
            : { thinkingLevel: "low" };
        }
        if (req.mode === "fast") return { thinkingLevel: "low" };
        if (req.mode === "deep") return { thinkingLevel: "high" };
        return { thinkingLevel: "medium" };
      };

      const makeGemBody = (withThinking: boolean): Record<string, unknown> => {
        const generationConfig: Record<string, unknown> = {
          maxOutputTokens: Math.max(req.maxTokens ?? 4096, 1024),
        };
        if (wantJson) generationConfig.responseMimeType = "application/json";
        if (req.temperature != null && !withThinking) generationConfig.temperature = req.temperature;
        const th = withThinking ? thinkingForMode() : null;
        if (th) generationConfig.thinkingConfig = th;
        return {
          systemInstruction: { parts: [{ text: `${req.system}${schemaInstruction}`.trim() }] },
          contents: turns,
          generationConfig,
        };
      };

      const gemBase = getProviderBaseUrl("google");
      const endpoint = `${gemBase}/models/${encodeURIComponent(req.modelId)}:generateContent`;
      let res = await f(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify(makeGemBody(true)),
        signal: ctl.signal,
      });
      if (res.status === 400) {
        await res.body?.cancel().catch(() => undefined);
        res = await f(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
          body: JSON.stringify(makeGemBody(false)),
          signal: ctl.signal,
        });
      }
      if (!res.ok) {
        const errTxt = (await res.text().catch(() => "")).slice(0, 1500);
        throw new Error(formatProviderError("google", res.status, errTxt, 600));
      }
      const out = await res.json();
      const cand = out?.candidates?.[0];
      const text = (cand?.content?.parts ?? [])
        .map((p: any) => (p?.thought ? "" : String(p?.text ?? "")))
        .join("");
      const meta = out?.usageMetadata ?? {};
      return {
        text,
        model: req.modelId,
        provider: "google",
        usage: {
          input_tokens: Number(meta.promptTokenCount ?? 0),
          output_tokens: Number(meta.candidatesTokenCount ?? 0) + Number(meta.thoughtsTokenCount ?? 0),
          reasoning_tokens: Number(meta.thoughtsTokenCount ?? 0),
        },
      };
    }

    // ── 3. OpenAI / DeepSeek / xAI / OpenRouter ─────────────────────────
    const reasoning = isOpenAiReasoningModel(req.modelId);
    const turns = (req.messages && req.messages.length > 0
      ? req.messages
      : [{ role: "user" as const, content: req.userContent }]
    ).map((t) => {
      const parts = normalizeContentParts(t.content);
      const hasMedia = parts.some((p) => p.kind === "image");
      if (!hasMedia) {
        return { role: t.role, content: parts.map((p) => p.text ?? "").join("\n") };
      }
      return {
        role: t.role,
        content: parts.map((p) => {
          if (p.kind === "image" && p.base64) {
            return { type: "image_url", image_url: { url: `data:${p.mimeType || "image/jpeg"};base64,${p.base64}` } };
          }
          if (p.kind === "image" && p.imageUrl) {
            return { type: "image_url", image_url: { url: p.imageUrl } };
          }
          return { type: "text", text: p.text ?? "" };
        }),
      };
    });

    const sysPrompt = `${req.system}${schemaInstruction}`.trim();
    const maxTok = req.maxTokens ?? 4096;
    const buildOaiBody = (withReasoningEffort: boolean): Record<string, unknown> => {
      const b: Record<string, unknown> = {
        model: req.modelId,
        messages: [{ role: "system", content: sysPrompt }, ...turns],
      };
      if (reasoning) {
        b.max_completion_tokens = Math.max(maxTok, 4096);
        if (withReasoningEffort && req.provider !== "deepseek") {
          b.reasoning_effort = modeToEffort(req.mode);
        }
      } else {
        b.max_tokens = maxTok;
        const temp = req.temperature != null
          ? req.temperature
          : req.mode === "instant" ? 0.1 : req.mode === "fast" ? 0.2 : 0.3;
        b.temperature = temp;
      }
      if (wantJson && req.provider !== "deepseek") {
        b.response_format = { type: "json_object" };
      }
      // Route OpenRouter traffic to the lowest-latency physical inference cluster from Singapore (e.g. Vertex/Bedrock APAC)
      if (req.provider === "openrouter") {
        b.provider = { sort: "latency", allow_fallbacks: true };
      }
      return b;
    };

    const url = openAiEndpoint(req.provider);
    const headers: Record<string, string> = {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    };
    if (req.provider === "openrouter") {
      headers["HTTP-Referer"] = "https://hanoienglish.com";
      headers["X-Title"] = "Happy English Club";
    }

    let res = await f(url, {
      method: "POST",
      headers,
      body: JSON.stringify(buildOaiBody(true)),
      signal: ctl.signal,
    });
    if (res.status === 400 && reasoning) {
      await res.body?.cancel().catch(() => undefined);
      res = await f(url, {
        method: "POST",
        headers,
        body: JSON.stringify(buildOaiBody(false)),
        signal: ctl.signal,
      });
    }
    if (!res.ok) {
      const errTxt = (await res.text().catch(() => "")).slice(0, 1500);
      throw new Error(formatProviderError(req.provider, res.status, errTxt, 600));
    }
    const data = await res.json();
    const choice = data?.choices?.[0];
    const text = String(choice?.message?.content ?? "");
    const u = data?.usage ?? {};
    const reasoningTok = Number(u?.completion_tokens_details?.reasoning_tokens ?? 0);
    return {
      text,
      model: String(data?.model ?? req.modelId),
      provider: req.provider,
      usage: {
        input_tokens: Number(u?.prompt_tokens ?? 0),
        output_tokens: Number(u?.completion_tokens ?? 0),
        reasoning_tokens: reasoningTok,
      },
    };
  } finally {
    clearTimeout(timer);
  }
}

// ---------------------------------------------------------------------------------------------------------------
// High-level Task Runners (`runLlmJson` and `runLlmText`) with automatic fallback & cost telemetry

export interface RunLlmOptions {
  task: string;
  defaults: LlmDefaults;
  system: string;
  userContent?: unknown;
  messages?: { role: "user" | "assistant"; content: unknown }[];
  jsonSchema?: Record<string, unknown>;
  strictJsonSchema?: boolean;
  maxTokens?: number;
  temperature?: number | null;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export interface RunLlmJsonResult<T> {
  data: T;
  model: string;
  provider: LlmProvider;
  mode: LlmMode;
  isFallback: boolean;
  usage: { input_tokens: number; output_tokens: number; reasoning_tokens: number };
}

export class LlmDisabledError extends Error {
  constructor(taskKey: string) {
    super(`LLM task "${taskKey}" is set to Off in LLM API Control Center`);
    this.name = "LlmDisabledError";
  }
}

export async function runLlmJson<T = any>(opts: RunLlmOptions): Promise<RunLlmJsonResult<T>> {
  const cfg = await resolveTaskConfig(opts.task, opts.defaults);
  if (cfg.hasOverride && (cfg.mode === "off" || cfg.enabled === false)) {
    throw new LlmDisabledError(cfg.taskKey);
  }
  const t0 = Date.now();
  const effectiveMode: LlmMode = cfg.mode === "off" ? (opts.defaults.mode ?? "balanced") : cfg.mode;

  try {
    const res = await callProviderChat({
      provider: cfg.provider,
      modelId: cfg.modelId,
      mode: effectiveMode,
      system: opts.system,
      userContent: opts.userContent ?? "",
      messages: opts.messages,
      jsonMode: true,
      jsonSchema: opts.jsonSchema,
      strictJsonSchema: opts.strictJsonSchema,
      maxTokens: cfg.maxTokens ?? opts.maxTokens ?? opts.defaults.maxTokens ?? undefined,
      temperature: cfg.temperature ?? opts.temperature ?? opts.defaults.temperature ?? null,
      timeoutMs: opts.timeoutMs,
      fetchImpl: opts.fetchImpl,
    });
    const parsed = extractJsonObject<T>(res.text);
    recordLlmUsage({
      taskKey: cfg.taskKey,
      functionName: cfg.functionName,
      provider: res.provider,
      modelId: res.model,
      mode: effectiveMode,
      inputTokens: res.usage.input_tokens,
      outputTokens: res.usage.output_tokens,
      reasoningTokens: res.usage.reasoning_tokens,
      latencyMs: Date.now() - t0,
      isFallback: false,
      status: "ok",
    });
    return {
      data: parsed,
      model: res.model,
      provider: res.provider,
      mode: effectiveMode,
      isFallback: false,
      usage: res.usage,
    };
  } catch (primaryErr) {
    if (cfg.fallbackProvider && cfg.fallbackModelId &&
        (cfg.fallbackProvider !== cfg.provider || cfg.fallbackModelId !== cfg.modelId)) {
      const fbStart = Date.now();
      try {
        const fbRes = await callProviderChat({
          provider: cfg.fallbackProvider,
          modelId: cfg.fallbackModelId,
          mode: effectiveMode,
          system: opts.system,
          userContent: opts.userContent ?? "",
          messages: opts.messages,
          jsonMode: true,
          jsonSchema: opts.jsonSchema,
          strictJsonSchema: false,
          maxTokens: cfg.maxTokens ?? opts.maxTokens ?? opts.defaults.maxTokens ?? undefined,
          temperature: cfg.temperature ?? opts.temperature ?? opts.defaults.temperature ?? null,
          timeoutMs: opts.timeoutMs,
          fetchImpl: opts.fetchImpl,
        });
        const parsed = extractJsonObject<T>(fbRes.text);
        recordLlmUsage({
          taskKey: cfg.taskKey,
          functionName: cfg.functionName,
          provider: fbRes.provider,
          modelId: fbRes.model,
          mode: effectiveMode,
          inputTokens: fbRes.usage.input_tokens,
          outputTokens: fbRes.usage.output_tokens,
          reasoningTokens: fbRes.usage.reasoning_tokens,
          latencyMs: Date.now() - fbStart,
          isFallback: true,
          status: "ok",
        });
        return {
          data: parsed,
          model: fbRes.model,
          provider: fbRes.provider,
          mode: effectiveMode,
          isFallback: true,
          usage: fbRes.usage,
        };
      } catch {
        // Record original error below and rethrow primaryErr
      }
    }
    recordLlmUsage({
      taskKey: cfg.taskKey,
      functionName: cfg.functionName,
      provider: cfg.provider,
      modelId: cfg.modelId,
      mode: effectiveMode,
      latencyMs: Date.now() - t0,
      status: "error",
      errorCode: formatErrorMessage(primaryErr, 500),
    });
    throw primaryErr;
  }
}

export async function runLlmText(opts: RunLlmOptions): Promise<{
  text: string;
  model: string;
  provider: LlmProvider;
  mode: LlmMode;
  isFallback: boolean;
  usage: { input_tokens: number; output_tokens: number; reasoning_tokens: number };
}> {
  const cfg = await resolveTaskConfig(opts.task, opts.defaults);
  if (cfg.hasOverride && (cfg.mode === "off" || cfg.enabled === false)) {
    throw new LlmDisabledError(cfg.taskKey);
  }
  const t0 = Date.now();
  const effectiveMode: LlmMode = cfg.mode === "off" ? (opts.defaults.mode ?? "balanced") : cfg.mode;

  try {
    const res = await callProviderChat({
      provider: cfg.provider,
      modelId: cfg.modelId,
      mode: effectiveMode,
      system: opts.system,
      userContent: opts.userContent ?? "",
      messages: opts.messages,
      jsonMode: false,
      maxTokens: cfg.maxTokens ?? opts.maxTokens ?? opts.defaults.maxTokens ?? undefined,
      temperature: cfg.temperature ?? opts.temperature ?? opts.defaults.temperature ?? null,
      timeoutMs: opts.timeoutMs,
      fetchImpl: opts.fetchImpl,
    });
    recordLlmUsage({
      taskKey: cfg.taskKey,
      functionName: cfg.functionName,
      provider: res.provider,
      modelId: res.model,
      mode: effectiveMode,
      inputTokens: res.usage.input_tokens,
      outputTokens: res.usage.output_tokens,
      reasoningTokens: res.usage.reasoning_tokens,
      latencyMs: Date.now() - t0,
      isFallback: false,
      status: "ok",
    });
    return {
      text: res.text,
      model: res.model,
      provider: res.provider,
      mode: effectiveMode,
      isFallback: false,
      usage: res.usage,
    };
  } catch (primaryErr) {
    if (cfg.fallbackProvider && cfg.fallbackModelId &&
        (cfg.fallbackProvider !== cfg.provider || cfg.fallbackModelId !== cfg.modelId)) {
      const fbStart = Date.now();
      try {
        const fbRes = await callProviderChat({
          provider: cfg.fallbackProvider,
          modelId: cfg.fallbackModelId,
          mode: effectiveMode,
          system: opts.system,
          userContent: opts.userContent ?? "",
          messages: opts.messages,
          jsonMode: false,
          maxTokens: cfg.maxTokens ?? opts.maxTokens ?? opts.defaults.maxTokens ?? undefined,
          temperature: cfg.temperature ?? opts.temperature ?? opts.defaults.temperature ?? null,
          timeoutMs: opts.timeoutMs,
          fetchImpl: opts.fetchImpl,
        });
        recordLlmUsage({
          taskKey: cfg.taskKey,
          functionName: cfg.functionName,
          provider: fbRes.provider,
          modelId: fbRes.model,
          mode: effectiveMode,
          inputTokens: fbRes.usage.input_tokens,
          outputTokens: fbRes.usage.output_tokens,
          reasoningTokens: fbRes.usage.reasoning_tokens,
          latencyMs: Date.now() - fbStart,
          isFallback: true,
          status: "ok",
        });
        return {
          text: fbRes.text,
          model: fbRes.model,
          provider: fbRes.provider,
          mode: effectiveMode,
          isFallback: true,
          usage: fbRes.usage,
        };
      } catch {
        // rethrow primary below
      }
    }
    recordLlmUsage({
      taskKey: cfg.taskKey,
      functionName: cfg.functionName,
      provider: cfg.provider,
      modelId: cfg.modelId,
      mode: effectiveMode,
      latencyMs: Date.now() - t0,
      status: "error",
      errorCode: formatErrorMessage(primaryErr, 500),
    });
    throw primaryErr;
  }
}
