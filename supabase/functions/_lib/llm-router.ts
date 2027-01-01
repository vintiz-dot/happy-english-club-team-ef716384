/**
 * _lib/llm-router.ts — Unified LLM API Control Router, Cross-Provider Translator,
 * Temporary Gemini Stand-In (`AI_STANDIN=gemini`) & Daily Budget Ledger.
 *
 * Pure TypeScript + standard fetch (no remote imports), so Node/Bun unit suites and edge-function
 * type checks load it directly without stubs.
 *
 * Capabilities:
 *   1. Reads live per-task provider, model, mode, and fallback overrides from `public.llm_task_configs`
 *      with a 30-second in-memory cache per isolate (zero added latency on warm calls).
 *   2. Auto-registers newly created edge functions/tasks into `public.llm_task_configs` (`auto_discovered = true`)
 *      when an uncatalogued task calls the router, ensuring every new LLM caller appears on the Admin control page.
 *   3. One temporary stand-in switch (`AI_STANDIN=gemini`, off by default):
 *        - Off (unset / anything other than `gemini`): exact existing behaviour, zero changes.
 *        - On (`AI_STANDIN=gemini`): routes every LLM, vision, audio-STT, and image-generation task
 *          through Google Gemini using `GEMINI_API_KEY` and official current model IDs in `GEMINI_STANDIN_MODELS`,
 *          protected by one daily Hanoi-day request and estimated-USD cost limit (`StandinDailyLimitError`)
 *          that stops AI work cleanly without stopping the rest of the app.
 *   4. Translates text, JSON-schema, and multimodal (vision/audio) prompts seamlessly across:
 *        - Anthropic Claude (`api.anthropic.com/v1/messages`)
 *        - OpenAI (`api.openai.com/v1/chat/completions` — GPT-4o, GPT-4.1, GPT-5, Astra, o3, o4-mini)
 *        - Google Gemini (`generativelanguage.googleapis.com/v1beta/models/...:generateContent`)
 *        - DeepSeek (`api.deepseek.com/chat/completions`)
 *        - xAI Grok (`api.x.ai/v1/chat/completions`)
 *        - OpenRouter (`openrouter.ai/api/v1/chat/completions`)
 *   5. Maps unified execution modes (`instant` | `fast` | `balanced` | `deep` | `off`) to each provider's
 *      native reasoning/thinking/effort/temperature controls.
 *   6. Appends exact token, audio/image unit, latency, and USD cost records to `public.llm_usage_events`.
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
  audioInputUsdPer1M?: number;
  unitUsd?: number;
  unitKind?: "tokens" | "minute" | "image";
}

/**
 * Single source of truth for temporary Gemini stand-in model IDs
 * (verified against Google's official `ai.google.dev/gemini-api/docs/models`,
 * `ai.google.dev/gemini-api/docs/pricing`, and `ai.google.dev/gemini-api/docs/image-generation`, Jan 2027).
 * Note: `gemini-2.5-pro` and `gemini-2.5-flash` are deprecated on Google's docs;
 * `gemini-2.5-flash-lite`, `gemini-3.5-flash-lite`, `gemini-3.8-flash`, and `gemini-2.5-flash-image` are active.
 */
export const GEMINI_STANDIN_MODELS = {
  /** Cheapest active model ($0.10 / 1M text+image input, $0.30 / 1M audio input, $0.40 / 1M output). */
  cheap: "gemini-2.5-flash-lite",
  /** Current Flash-Lite audio transcription model ($0.30 / 1M audio input at 32 tok/s, $2.50 / 1M output). */
  audio: "gemini-3.5-flash-lite",
  /** Stronger high-intelligence Flash model ($1.50 / 1M input, $7.50 / 1M output) for reports, grading, and tool loops. */
  strong: "gemini-3.8-flash",
  /** Native Gemini image generation model via `:generateContent` with `responseModalities: ["TEXT", "IMAGE"]` (~$0.0336 / 1K image). */
  image: "gemini-2.5-flash-image",
} as const;

/** Tasks requiring the stronger stand-in model (`GEMINI_STANDIN_MODELS.strong`) for reports, rubrics, exams, and tool-calling. */
export const STRONG_STANDIN_TASKS = new Set<string>([
  "generate-student-report",
  "lesson-report-draft",
  "lesson-report-draft:children",
  "lesson-highlights-judge",
  "analyze-transcript:report",
  "analyze-video-submission:judge",
  "analyze-video-submission:watch",
  "video-rubric",
  "ocr-vocab-scan",
  "cefr-defense",
  "cefr-diagnostic",
  "teach-pip:draft",
  "chat",
]);

export const AUDIO_STANDIN_TASKS = new Set<string>([
  "transcribe-lesson-audio:stt",
  "analyze-video-submission:stt",
]);

export const IMAGE_STANDIN_TASKS = new Set<string>([
  "image-generate",
]);

/** Default daily stand-in caps per Hanoi calendar day (`UTC+7`), overridable via env without code changes. */
export const DEFAULT_STANDIN_DAILY_REQUEST_LIMIT = 1500;
export const DEFAULT_STANDIN_DAILY_COST_USD_LIMIT = 3.0;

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
  // Official Google Gemini API paid-tier pricing (ai.google.dev/gemini-api/docs/pricing, Jan 1, 2027)
  "gemini-3.8-flash": { inputUsdPer1M: 1.5, outputUsdPer1M: 7.5, audioInputUsdPer1M: 1.5 },
  "gemini-3.6-flash": { inputUsdPer1M: 0.3, outputUsdPer1M: 2.5, audioInputUsdPer1M: 0.3 },
  "gemini-3.5-flash-lite": { inputUsdPer1M: 0.3, outputUsdPer1M: 2.5, audioInputUsdPer1M: 0.3 },
  "gemini-3.1-flash-lite": { inputUsdPer1M: 0.25, outputUsdPer1M: 1.5, audioInputUsdPer1M: 0.3 },
  "gemini-2.5-flash-image": { inputUsdPer1M: 1.5, outputUsdPer1M: 30.0, unitUsd: 0.0336, unitKind: "image" },
  "gemini-3.1-flash-image": { inputUsdPer1M: 1.5, outputUsdPer1M: 30.0, unitUsd: 0.0336, unitKind: "image" },
  "gemini-nano-banana-3": { inputUsdPer1M: 1.5, outputUsdPer1M: 30.0, unitUsd: 0.0336, unitKind: "image" },
  "gemini-4-argon": { inputUsdPer1M: 2.0, outputUsdPer1M: 12.0 },
  "gemini-3-pro": { inputUsdPer1M: 2.0, outputUsdPer1M: 12.0 },
  "gemini-2.5-pro": { inputUsdPer1M: 1.5, outputUsdPer1M: 7.5 },
  "gemini-2.5-flash": { inputUsdPer1M: 0.3, outputUsdPer1M: 2.5, audioInputUsdPer1M: 0.3 },
  "gemini-2.5-flash-lite": { inputUsdPer1M: 0.1, outputUsdPer1M: 0.4, audioInputUsdPer1M: 0.3 },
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
  "ocr-student-work",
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

/**
 * True ONLY when `AI_STANDIN=gemini` is explicitly set.
 * Off by default: unset or any other value preserves 100% of existing behaviour.
 */
export function isGeminiStandinEnabled(): boolean {
  return (getEnv("AI_STANDIN") ?? "").trim().toLowerCase() === "gemini";
}

export function getGeminiStandinModels(): {
  cheap: string;
  audio: string;
  strong: string;
  image: string;
} {
  return {
    cheap: getEnv("AI_STANDIN_CHEAP_MODEL")?.trim() || GEMINI_STANDIN_MODELS.cheap,
    audio: getEnv("AI_STANDIN_AUDIO_MODEL")?.trim() || GEMINI_STANDIN_MODELS.audio,
    strong: getEnv("AI_STANDIN_STRONG_MODEL")?.trim() || GEMINI_STANDIN_MODELS.strong,
    image: getEnv("AI_STANDIN_IMAGE_MODEL")?.trim() || GEMINI_STANDIN_MODELS.image,
  };
}

export function standinModelForTask(taskKey: string, defaults?: Partial<LlmDefaults>): string {
  const k = String(taskKey || "").trim().toLowerCase();
  const models = getGeminiStandinModels();
  if (IMAGE_STANDIN_TASKS.has(k)) return models.image;
  if (AUDIO_STANDIN_TASKS.has(k)) return models.audio;
  if (STRONG_STANDIN_TASKS.has(k)) return models.strong;
  // Also classify unknown/custom tasks asking for deep reasoning or Opus/GPT-4o/GPT-5 into strong
  const defModel = String(defaults?.modelId || "").toLowerCase();
  if (defaults?.mode === "deep" || /opus|gpt-5(?!-mini|-nano)|gpt-4o(?!-mini)|^o3\b/.test(defModel)) {
    return models.strong;
  }
  return models.cheap;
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
  if (bare.includes("gemini") && bare.includes("image")) {
    return { inputUsdPer1M: 1.5, outputUsdPer1M: 30.0, unitUsd: 0.0336, unitKind: "image" };
  }
  if (bare.includes("flash-lite")) return { inputUsdPer1M: 0.3, outputUsdPer1M: 2.5, audioInputUsdPer1M: 0.3 };
  if (bare.includes("nano")) return { inputUsdPer1M: 0.08, outputUsdPer1M: 0.35 };
  if (bare.includes("gemini") && bare.includes("flash")) return { inputUsdPer1M: 1.5, outputUsdPer1M: 7.5, audioInputUsdPer1M: 1.5 };
  if (bare.includes("flash") || bare.includes("mini")) return { inputUsdPer1M: 0.25, outputUsdPer1M: 2.0 };
  if (bare.includes("gemini") && bare.includes("pro")) return { inputUsdPer1M: 2.0, outputUsdPer1M: 12.0 };
  if (bare.includes("transcribe") || bare.includes("whisper")) return { inputUsdPer1M: 0, outputUsdPer1M: 0, unitUsd: 0.006, unitKind: "minute" };
  if (bare.includes("image") || bare.includes("dall-e")) return { inputUsdPer1M: 0, outputUsdPer1M: 0, unitUsd: 0.04, unitKind: "image" };
  return { inputUsdPer1M: 2.0, outputUsdPer1M: 8.0 };
}

let dynamicPricingCache = new Map<string, ModelPricing>();

/** Google Gemini tokenizes audio input at 32 tokens per second (ai.google.dev/gemini-api/docs/audio). */
export const GEMINI_AUDIO_TOKENS_PER_SECOND = 32;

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
  const audioSec = Math.max(0, Number(opts.audioSeconds ?? 0));
  const images = Math.max(0, Number(opts.imagesCount ?? 0));
  const inTok = Math.max(0, Number(opts.inputTokens ?? 0));
  const outTok = Math.max(0, Number(opts.outputTokens ?? 0));

  if (p.unitKind === "minute" && p.unitUsd) {
    cost += (audioSec / 60) * p.unitUsd;
  } else if (p.unitKind === "image" && p.unitUsd && images > 0 && outTok === 0) {
    cost += images * p.unitUsd;
  }

  if (audioSec > 0 && p.unitKind !== "minute" && p.audioInputUsdPer1M != null) {
    const estAudioTok = Math.ceil(audioSec * GEMINI_AUDIO_TOKENS_PER_SECOND);
    if (inTok === 0) {
      cost += (estAudioTok * p.audioInputUsdPer1M + outTok * p.outputUsdPer1M) / 1_000_000;
    } else {
      const audioTok = Math.min(inTok, estAudioTok);
      const nonAudioTok = Math.max(0, inTok - audioTok);
      cost += (audioTok * p.audioInputUsdPer1M + nonAudioTok * p.inputUsdPer1M + outTok * p.outputUsdPer1M) / 1_000_000;
    }
  } else {
    cost += (inTok * p.inputUsdPer1M + outTok * p.outputUsdPer1M) / 1_000_000;
  }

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
// Daily stand-in budget limiter (requests + estimated USD cost per Hanoi calendar day)

export class StandinDailyLimitError extends Error {
  readonly status = 429;
  readonly reason: "requests" | "cost";
  readonly day: string;
  readonly requests: number;
  readonly maxRequests: number;
  readonly costUsd: number;
  readonly maxCostUsd: number;

  constructor(opts: {
    reason: "requests" | "cost";
    day: string;
    requests: number;
    maxRequests: number;
    costUsd: number;
    maxCostUsd: number;
  }) {
    super(
      "Today's temporary AI limit has been reached. Regular school features still work — AI tasks resume tomorrow.",
    );
    this.name = "StandinDailyLimitError";
    this.reason = opts.reason;
    this.day = opts.day;
    this.requests = opts.requests;
    this.maxRequests = opts.maxRequests;
    this.costUsd = opts.costUsd;
    this.maxCostUsd = opts.maxCostUsd;
  }
}

function currentHanoiDay(nowMs = Date.now()): string {
  return new Date(nowMs + 7 * 3_600_000).toISOString().slice(0, 10);
}

function hanoiMidnightUtcIso(hanoiDay: string): string {
  return new Date(`${hanoiDay}T00:00:00+07:00`).toISOString();
}

export function getStandinDailyLimits(): { maxRequests: number; maxCostUsd: number } {
  const rawReq = Number(getEnv("AI_STANDIN_DAILY_REQUEST_LIMIT"));
  const rawCost = Number(getEnv("AI_STANDIN_DAILY_COST_USD_LIMIT"));
  return {
    maxRequests: Number.isFinite(rawReq) && rawReq > 0 ? Math.floor(rawReq) : DEFAULT_STANDIN_DAILY_REQUEST_LIMIT,
    maxCostUsd: Number.isFinite(rawCost) && rawCost > 0 ? rawCost : DEFAULT_STANDIN_DAILY_COST_USD_LIMIT,
  };
}

interface StandinDailyCounter {
  day: string;
  requests: number;
  costUsd: number;
  syncedAt: number;
}

const STANDIN_DB_SYNC_TTL_MS = 15_000;
let standinCounter: StandinDailyCounter = {
  day: currentHanoiDay(),
  requests: 0,
  costUsd: 0,
  syncedAt: 0,
};
let inflightStandinSync: Promise<void> | null = null;

function ensureTodayCounter(nowMs = Date.now()): StandinDailyCounter {
  const today = currentHanoiDay(nowMs);
  if (standinCounter.day !== today) {
    standinCounter = { day: today, requests: 0, costUsd: 0, syncedAt: 0 };
  }
  return standinCounter;
}

export function resetStandinDailyLimitCache(): void {
  standinCounter = { day: currentHanoiDay(), requests: 0, costUsd: 0, syncedAt: 0 };
  inflightStandinSync = null;
}

export function getStandinDailyState(): {
  day: string;
  requests: number;
  costUsd: number;
  maxRequests: number;
  maxCostUsd: number;
} {
  const c = ensureTodayCounter();
  const lim = getStandinDailyLimits();
  return {
    day: c.day,
    requests: c.requests,
    costUsd: Math.round(c.costUsd * 1e8) / 1e8,
    maxRequests: lim.maxRequests,
    maxCostUsd: lim.maxCostUsd,
  };
}

async function syncStandinCounterFromDb(fetchImpl?: typeof fetch): Promise<void> {
  const url = getEnv("SUPABASE_URL");
  const serviceKey = getEnv("SUPABASE_SERVICE_ROLE_KEY");
  if (!isLiveSupabaseUrl(url) || !serviceKey) return;

  const c = ensureTodayCounter();
  const now = Date.now();
  if (c.syncedAt > 0 && now - c.syncedAt < STANDIN_DB_SYNC_TTL_MS) return;
  if (inflightStandinSync) return inflightStandinSync;

  const f = fetchImpl ?? fetch;
  inflightStandinSync = (async () => {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 1500);
    try {
      const since = encodeURIComponent(hanoiMidnightUtcIso(c.day));
      const res = await f(
        `${url}/rest/v1/llm_usage_events?select=cost_usd&provider=eq.google&created_at=gte.${since}&limit=5000`,
        {
          headers: {
            apikey: serviceKey,
            Authorization: `Bearer ${serviceKey}`,
            Accept: "application/json",
          },
          signal: ctl.signal,
        },
      );
      if (!res.ok) return;
      const rows = await res.json().catch(() => null);
      if (!Array.isArray(rows)) return;
      let dbCost = 0;
      for (const r of rows) dbCost += Math.max(0, Number(r?.cost_usd ?? 0));
      const cur = ensureTodayCounter();
      if (cur.day === c.day) {
        cur.requests = Math.max(cur.requests, rows.length);
        cur.costUsd = Math.max(cur.costUsd, dbCost);
        cur.syncedAt = Date.now();
      }
    } catch {
      // Fail-safe to in-memory counter if PostgREST is unreachable
    } finally {
      clearTimeout(timer);
      inflightStandinSync = null;
    }
  })();

  return inflightStandinSync;
}

/**
 * Checks and claims 1 request against the daily stand-in limit when `AI_STANDIN=gemini` is active.
 * Does nothing when `AI_STANDIN` is off.
 */
export async function enforceStandinDailyLimit(opts: { fetchImpl?: typeof fetch } = {}): Promise<void> {
  if (!isGeminiStandinEnabled()) return;
  await syncStandinCounterFromDb(opts.fetchImpl);
  const c = ensureTodayCounter();
  const { maxRequests, maxCostUsd } = getStandinDailyLimits();
  if (c.requests >= maxRequests) {
    throw new StandinDailyLimitError({
      reason: "requests",
      day: c.day,
      requests: c.requests,
      maxRequests,
      costUsd: c.costUsd,
      maxCostUsd,
    });
  }
  if (c.costUsd >= maxCostUsd) {
    throw new StandinDailyLimitError({
      reason: "cost",
      day: c.day,
      requests: c.requests,
      maxRequests,
      costUsd: c.costUsd,
      maxCostUsd,
    });
  }
  c.requests += 1;
}

function noteStandinCost(provider: LlmProvider, costUsd: number): void {
  if (!isGeminiStandinEnabled() || provider !== "google") return;
  const c = ensureTodayCounter();
  c.costUsd = Math.round((c.costUsd + Math.max(0, costUsd)) * 1e8) / 1e8;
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

  if (isGeminiStandinEnabled()) {
    // Respect explicit admin "Off" switches while routing all active AI work through Gemini
    const adminDisabled = row && !row.auto_discovered && (row.enabled === false || row.mode === "off");
    const models = getGeminiStandinModels();
    const standinModel =
      row && !row.auto_discovered && row.provider === "google" && row.model_id
        ? row.model_id
        : defaults.provider === "google" && defaults.modelId
          ? defaults.modelId
          : standinModelForTask(key, defaults);
    const mode = adminDisabled
      ? "off"
      : row && !row.auto_discovered && row.mode
        ? row.mode
        : (defaults.mode ?? "balanced");
    const canFallbackToCheap = standinModel !== models.cheap && !IMAGE_STANDIN_TASKS.has(key);
    return {
      taskKey: key,
      functionName: row?.function_name || fnName,
      provider: "google",
      modelId: standinModel,
      mode,
      fallbackProvider: canFallbackToCheap ? "google" : null,
      fallbackModelId: canFallbackToCheap ? models.cheap : null,
      temperature: row?.temperature != null ? Number(row.temperature) : (defaults.temperature ?? null),
      maxTokens: row?.max_tokens != null ? Number(row.max_tokens) : (defaults.maxTokens ?? null),
      enabled: !adminDisabled,
      hasOverride: true,
    };
  }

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

  noteStandinCost(ev.provider, costUsd);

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

function isNonRetryableProviderError(err: unknown): boolean {
  if (err instanceof StandinDailyLimitError || err instanceof LlmKeyMissingError) return true;
  const msg = String((err as Error)?.message ?? err);
  return /\bHTTP\s*(?:401|403)\b|API_KEY_INVALID|PERMISSION_DENIED|key was rejected|invalid x-api-key/i.test(msg);
}

export async function callProviderChat(req: ProviderCallRequest): Promise<ProviderCallResult> {
  const f = req.fetchImpl ?? fetch;
  const apiKey = req.apiKey ?? getProviderApiKey(req.provider);
  if (!apiKey) throw new LlmKeyMissingError(req.provider);

  if (req.provider === "google" && isGeminiStandinEnabled()) {
    await enforceStandinDailyLimit({ fetchImpl: f });
  }

  const wantJson = Boolean(req.jsonMode || req.jsonSchema);
  const schemaInstruction = wantJson && req.jsonSchema
    ? `\n\nReply with ONE valid JSON object and nothing else (no prose, no markdown fences), matching this JSON schema:\n${JSON.stringify(req.jsonSchema)}`
    : wantJson
      ? "\n\nReply with ONE valid JSON object and nothing else (no prose, no markdown fences)."
      : "";

  const timeoutMs = req.timeoutMs ?? 75_000;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);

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
      if (cand?.finishReason === "MAX_TOKENS") {
        throw new Error("The model ran out of room before finishing");
      }
      if (cand?.finishReason === "SAFETY" || cand?.finishReason === "PROHIBITED_CONTENT" || cand?.finishReason === "BLOCKLIST") {
        throw new Error(`The model declined this request (${cand.finishReason})`);
      }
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
  } catch (e) {
    if ((e as Error)?.name === "AbortError") {
      throw new Error(`${req.provider} (${req.modelId}) timed out after ${Math.round(timeoutMs / 1000)}s`);
    }
    throw e;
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
    const skipSameProviderFallback =
      cfg.fallbackProvider === cfg.provider && isNonRetryableProviderError(primaryErr);
    if (
      !skipSameProviderFallback &&
      !(primaryErr instanceof StandinDailyLimitError) &&
      cfg.fallbackProvider &&
      cfg.fallbackModelId &&
      (cfg.fallbackProvider !== cfg.provider || cfg.fallbackModelId !== cfg.modelId)
    ) {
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
    const skipSameProviderFallback =
      cfg.fallbackProvider === cfg.provider && isNonRetryableProviderError(primaryErr);
    if (
      !skipSameProviderFallback &&
      !(primaryErr instanceof StandinDailyLimitError) &&
      cfg.fallbackProvider &&
      cfg.fallbackModelId &&
      (cfg.fallbackProvider !== cfg.provider || cfg.fallbackModelId !== cfg.modelId)
    ) {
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

// ---------------------------------------------------------------------------------------------------------------
// Multimodal Gemini stand-in helpers for Audio STT (`transcribe-lesson-audio`, `analyze-video-submission`)
// and Image Generation (`image-generate`)

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary);
}

function parseSeconds(v: unknown): number {
  if (typeof v === "number") return v;
  if (typeof v !== "string") return NaN;
  const s = v.trim().replace(/s$/i, "");
  if (/^\d+(\.\d+)?$/.test(s)) return Number(s);
  const m = /^(?:(\d+):)?(\d{1,2}):(\d{1,2}(?:\.\d+)?)$/.exec(s);
  if (!m) return NaN;
  return Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}

export interface GeminiAudioSegment {
  id: number;
  start: number;
  end: number;
  text: string;
}

export async function transcribeAudioWithGeminiStandin(opts: {
  taskKey: string;
  functionName?: string;
  audioBytes: Uint8Array;
  mimeType: string;
  prompt?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}): Promise<{
  text: string;
  duration: number;
  segments: GeminiAudioSegment[];
  model: string;
}> {
  const f = opts.fetchImpl ?? fetch;
  const apiKey = getProviderApiKey("google");
  if (!apiKey) throw new LlmKeyMissingError("google");

  const cfg = await resolveTaskConfig(opts.taskKey, {
    functionName: opts.functionName,
    provider: "google",
    modelId: getGeminiStandinModels().audio,
    mode: "fast",
  });
  if (cfg.hasOverride && (cfg.mode === "off" || cfg.enabled === false)) {
    throw new LlmDisabledError(cfg.taskKey);
  }

  await enforceStandinDailyLimit({ fetchImpl: f });

  const modelId = cfg.provider === "google" ? cfg.modelId : getGeminiStandinModels().audio;
  const mime = (opts.mimeType || "audio/mpeg").split(";")[0].trim().toLowerCase() || "audio/mpeg";
  const timeoutMs = opts.timeoutMs ?? 110_000;
  const t0 = Date.now();
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);

  let uploadedFileName: string | null = null;
  const gemHost = getProviderBaseUrl("google").replace(/\/v1beta$/, "");

  try {
    let mediaPart: Record<string, unknown>;
    // Inline base64 up to 18 MB; larger files stream via Gemini's resumable Files API and delete immediately after
    if (opts.audioBytes.byteLength <= 18 * 1024 * 1024) {
      mediaPart = {
        inline_data: {
          mime_type: mime,
          data: bytesToBase64(opts.audioBytes),
        },
      };
    } else {
      const startRes = await f(`${gemHost}/upload/v1beta/files`, {
        method: "POST",
        headers: {
          "x-goog-api-key": apiKey,
          "X-Goog-Upload-Protocol": "resumable",
          "X-Goog-Upload-Command": "start",
          "X-Goog-Upload-Header-Content-Length": String(opts.audioBytes.byteLength),
          "X-Goog-Upload-Header-Content-Type": mime,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ file: { display_name: "hec-audio-stt" } }),
        signal: ctl.signal,
      });
      const uploadUrl = startRes.headers.get("x-goog-upload-url");
      if (!startRes.ok || !uploadUrl) {
        const errTxt = (await startRes.text().catch(() => "")).slice(0, 600);
        throw new Error(formatProviderError("google", startRes.status, errTxt, 400));
      }
      const upRes = await f(uploadUrl, {
        method: "POST",
        headers: {
          "X-Goog-Upload-Offset": "0",
          "X-Goog-Upload-Command": "upload, finalize",
          "Content-Length": String(opts.audioBytes.byteLength),
        },
        body: opts.audioBytes.buffer as ArrayBuffer,
        signal: ctl.signal,
      });
      if (!upRes.ok) {
        const errTxt = (await upRes.text().catch(() => "")).slice(0, 600);
        throw new Error(formatProviderError("google", upRes.status, errTxt, 400));
      }
      const upJson = await upRes.json();
      uploadedFileName = upJson?.file?.name ? String(upJson.file.name) : null;
      const fileUri = upJson?.file?.uri ? String(upJson.file.uri) : "";
      if (!fileUri) throw new Error("Gemini audio upload returned no file URI");
      mediaPart = { file_data: { mime_type: mime, file_uri: fileUri } };
    }

    const instruction =
      "Transcribe the speech in this audio recording WORD FOR WORD.\n" +
      "- Write exactly what is said, including learner grammar mistakes, repeated words, and unfinished sentences. Do NOT correct, tidy, summarise, or translate.\n" +
      "- Keep Vietnamese speech in Vietnamese and English speech in English.\n" +
      "- Split into chronological segments of one sentence or short turn, with start and end times in seconds from 0.0.\n" +
      "- If no speech is audible, return an empty segments array.\n" +
      (opts.prompt ? `Context & vocabulary hints (names/terms only, never invent speech): ${opts.prompt.slice(0, 850)}\n` : "") +
      'Reply with ONE valid JSON object and nothing else: {"duration": number, "segments": [{"start": 0.0, "end": 2.5, "text": "..."}]}';

    const endpoint = `${getProviderBaseUrl("google")}/models/${encodeURIComponent(modelId)}:generateContent`;
    const res = await f(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [mediaPart, { text: instruction }] }],
        generationConfig: {
          responseMimeType: "application/json",
          maxOutputTokens: 16384,
        },
      }),
      signal: ctl.signal,
    });

    if (!res.ok) {
      const errTxt = (await res.text().catch(() => "")).slice(0, 1500);
      throw new Error(formatProviderError("google", res.status, errTxt, 600));
    }

    const out = await res.json();
    const cand = out?.candidates?.[0];
    const rawText = (cand?.content?.parts ?? [])
      .map((p: any) => (p?.thought ? "" : String(p?.text ?? "")))
      .join("");
    const parsed = extractJsonObject<{ duration?: unknown; segments?: unknown[] }>(rawText);
    const rawList = Array.isArray(parsed?.segments) ? parsed.segments : [];

    const segments: GeminiAudioSegment[] = [];
    for (const item of rawList) {
      if (!item || typeof item !== "object") continue;
      const o = item as Record<string, unknown>;
      const text = String(o.text ?? "").replace(/\s+/g, " ").trim().slice(0, 500);
      const start = parseSeconds(o.start);
      if (!text || !Number.isFinite(start) || start < 0) continue;
      let end = parseSeconds(o.end);
      if (!Number.isFinite(end) || end < start) end = Math.round((start + 1.5) * 10) / 10;
      segments.push({
        id: segments.length,
        start: Math.round(start * 10) / 10,
        end: Math.round(end * 10) / 10,
        text,
      });
    }
    segments.sort((a, b) => a.start - b.start);
    segments.forEach((s, idx) => { s.id = idx; });

    const lastEnd = segments.length ? segments[segments.length - 1].end : 0;
    const reportedDur = Number(parsed?.duration);
    const duration = Number.isFinite(reportedDur) && reportedDur >= lastEnd ? reportedDur : lastEnd;
    const meta = out?.usageMetadata ?? {};
    const inTok = Number(meta.promptTokenCount ?? 0);
    const outTok = Number(meta.candidatesTokenCount ?? 0) + Number(meta.thoughtsTokenCount ?? 0);

    recordLlmUsage({
      taskKey: cfg.taskKey,
      functionName: cfg.functionName,
      provider: "google",
      modelId,
      mode: "fast",
      inputTokens: inTok,
      outputTokens: outTok,
      reasoningTokens: Number(meta.thoughtsTokenCount ?? 0),
      audioSeconds: duration || Math.max(1, Math.round(opts.audioBytes.byteLength / 4000)),
      latencyMs: Date.now() - t0,
      status: "ok",
    });

    return {
      text: segments.map((s) => s.text).join(" "),
      duration,
      segments,
      model: modelId,
    };
  } catch (e) {
    const err =
      (e as Error)?.name === "AbortError"
        ? new Error(`google (${modelId}) audio transcription timed out after ${Math.round(timeoutMs / 1000)}s`)
        : e;
    recordLlmUsage({
      taskKey: cfg.taskKey,
      functionName: cfg.functionName,
      provider: "google",
      modelId,
      mode: "fast",
      latencyMs: Date.now() - t0,
      status: "error",
      errorCode: formatErrorMessage(err, 500),
    });
    throw err;
  } finally {
    clearTimeout(timer);
    if (uploadedFileName) {
      await f(`${gemHost}/v1beta/${uploadedFileName}`, {
        method: "DELETE",
        headers: { "x-goog-api-key": apiKey },
      }).catch(() => undefined);
    }
  }
}

export async function generateImageWithGeminiStandin(opts: {
  taskKey?: string;
  prompt: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}): Promise<{
  mimeType: string;
  base64: string;
  dataUrl: string;
  model: string;
}> {
  const f = opts.fetchImpl ?? fetch;
  const taskKey = opts.taskKey || "image-generate";
  const apiKey = getProviderApiKey("google");
  if (!apiKey) throw new LlmKeyMissingError("google");

  const cfg = await resolveTaskConfig(taskKey, {
    functionName: "image-generate",
    provider: "google",
    modelId: getGeminiStandinModels().image,
    mode: "balanced",
  });
  if (cfg.hasOverride && (cfg.mode === "off" || cfg.enabled === false)) {
    throw new LlmDisabledError(cfg.taskKey);
  }

  await enforceStandinDailyLimit({ fetchImpl: f });

  const modelId = cfg.provider === "google" ? cfg.modelId : getGeminiStandinModels().image;
  const timeoutMs = opts.timeoutMs ?? 60_000;
  const t0 = Date.now();
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);

  try {
    const endpoint = `${getProviderBaseUrl("google")}/models/${encodeURIComponent(modelId)}:generateContent`;
    const res = await f(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: opts.prompt }] }],
        generationConfig: {
          responseModalities: ["TEXT", "IMAGE"],
        },
      }),
      signal: ctl.signal,
    });

    if (!res.ok) {
      const errTxt = (await res.text().catch(() => "")).slice(0, 1500);
      throw new Error(formatProviderError("google", res.status, errTxt, 600));
    }

    const out = await res.json();
    const parts: any[] = out?.candidates?.[0]?.content?.parts ?? [];
    let mimeType = "";
    let base64 = "";
    for (const p of parts) {
      const inline = p?.inlineData ?? p?.inline_data;
      if (inline && typeof inline.data === "string" && inline.data.trim()) {
        mimeType = String(inline.mimeType ?? inline.mime_type ?? "image/png");
        base64 = inline.data.trim();
        break;
      }
    }
    if (!base64 || !mimeType.startsWith("image/")) {
      throw new Error("Gemini did not return an image");
    }

    const meta = out?.usageMetadata ?? {};
    const inTok = Number(meta.promptTokenCount ?? 0);
    const outTok = Number(meta.candidatesTokenCount ?? 0) + Number(meta.thoughtsTokenCount ?? 0);
    recordLlmUsage({
      taskKey: cfg.taskKey,
      functionName: "image-generate",
      provider: "google",
      modelId,
      mode: cfg.mode,
      inputTokens: inTok,
      outputTokens: outTok,
      imagesCount: 1,
      latencyMs: Date.now() - t0,
      status: "ok",
    });

    return {
      mimeType,
      base64,
      dataUrl: `data:${mimeType};base64,${base64}`,
      model: modelId,
    };
  } catch (e) {
    const err =
      (e as Error)?.name === "AbortError"
        ? new Error(`google (${modelId}) image generation timed out after ${Math.round(timeoutMs / 1000)}s`)
        : e;
    recordLlmUsage({
      taskKey: cfg.taskKey,
      functionName: "image-generate",
      provider: "google",
      modelId,
      mode: cfg.mode,
      latencyMs: Date.now() - t0,
      status: "error",
      errorCode: formatErrorMessage(err, 500),
    });
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
