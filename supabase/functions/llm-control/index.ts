/**
 * llm-control Edge Function — Admin-only live model discovery, provider key status & connection tester.
 *
 * Actions:
 *   - `status`:      Reports which provider API keys are configured in Supabase secrets (booleans only, never
 *                    key values) and any active environment variable overrides.
 *   - `sync_models`: Queries each provider's live `/models` endpoint (Anthropic, OpenAI, Google Gemini,
 *                    DeepSeek, xAI, plus OpenRouter's public catalog for live market pricing & newly launched
 *                    frontier models) and upserts discovered models into `public.llm_model_catalog`.
 *   - `test_model`:  Sends a tiny ~15-token JSON health ping to any chosen provider + model + mode and returns
 *                    real round-trip latency and token usage.
 *   - `maintain_models`: Autonomous model lifecycle guardian (called by pg_cron every 6 h with
 *                    `x-schedule-runner-secret`, or manually by an admin). Re-syncs all live provider
 *                    `/models` endpoints, probes models with recent deprecation errors, deletes stale/deprecated
 *                    models from `public.llm_model_catalog`, and automatically replaces deprecated primaries
 *                    and missing/deprecated fallbacks in `public.llm_task_configs` with the lowest-cost,
 *                    maximum-capability live verified alternative (logging every action to `llm_model_replacements`).
 */
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.75.0";
import { requireSpender, type SpendGate } from "../_lib/ai-gate.ts";
import { runnerSecretMatches } from "../_lib/runner-secret.ts";
import {
  formatErrorMessage,
  isDeprecatedModelError,
  pickBestFallback,
  rankReplacementCandidates,
  type GuardianModel,
  type GuardianProvider,
} from "../_lib/llm-model-guardian.ts";
import {
  callProviderChat,
  clearLlmConfigCache,
  defaultProviderBaseUrl,
  detectEdgeRegion,
  estimateLlmCostUsd,
  getProviderApiKey,
  getProviderBaseUrl,
  getProviderHost,
  inferPricingForModel,
  providerBaseUrlSecretName,
  providerSecretName,
  recordLlmUsage,
  type LlmMode,
  type LlmProvider,
} from "../_lib/llm-router.ts";

const GATE: SpendGate = { name: "llm-control", roles: ["admin"], limit: 40, windowMs: 5 * 60_000 };

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-region, x-schedule-runner-secret, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Access-Control-Expose-Headers": "x-sb-edge-region",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const ALL_PROVIDERS: LlmProvider[] = ["anthropic", "openai", "google", "deepseek", "xai", "openrouter"];

interface DiscoveredModel {
  id: string;
  provider: LlmProvider;
  model_id: string;
  display_name: string;
  family: string | null;
  modality: "chat" | "stt" | "image";
  capabilities: string[];
  supported_modes: string[];
  input_usd_per_1m: number;
  output_usd_per_1m: number;
  unit_usd: number | null;
  unit_kind: "tokens" | "minute" | "image";
  context_window: number | null;
  max_output_tokens: number | null;
  speed_tier: "instant" | "fast" | "balanced" | "thorough";
  quality_tier: "frontier" | "high" | "standard" | "economy";
  source: "live_api";
  is_available: boolean;
  last_synced_at: string;
}

function classifyDiscoveredModel(
  provider: LlmProvider,
  modelId: string,
  displayName?: string,
  extra?: {
    inputUsdPer1M?: number;
    outputUsdPer1M?: number;
    contextWindow?: number | null;
    maxOutputTokens?: number | null;
    hasVision?: boolean;
    hasAudio?: boolean;
    hasVideo?: boolean;
    hasThinking?: boolean;
  },
): DiscoveredModel | null {
  const m = modelId.trim();
  const low = m.toLowerCase();
  // Filter out embeddings, moderation, TTS, realtime, legacy babbage/davinci/instruct-only noise
  if (/embed|moderation|tts|realtime|babbage|davinci|curie|ada|whisper-large|canary|sora|veo|imagen-2|aqa|text-bison|chat-bison|gecko/.test(low)) {
    return null;
  }

  let modality: "chat" | "stt" | "image" = "chat";
  if (/whisper|transcribe/.test(low)) modality = "stt";
  else if (/dall-e|gpt-image|imagen/.test(low)) modality = "image";

  const pricing = inferPricingForModel(m);
  const inputUsd = extra?.inputUsdPer1M != null && extra.inputUsdPer1M > 0 ? extra.inputUsdPer1M : pricing.inputUsdPer1M;
  const outputUsd = extra?.outputUsdPer1M != null && extra.outputUsdPer1M > 0 ? extra.outputUsdPer1M : pricing.outputUsdPer1M;

  let capabilities: string[] = ["text", "json"];
  let supportedModes: string[] = ["instant", "fast", "balanced", "deep"];
  let speedTier: "instant" | "fast" | "balanced" | "thorough" = "balanced";
  let qualityTier: "frontier" | "high" | "standard" | "economy" = "high";
  let family: string | null = null;

  if (modality === "stt") {
    capabilities = ["stt"];
    supportedModes = ["balanced"];
    speedTier = "fast";
    qualityTier = low.includes("mini") ? "economy" : "high";
    family = "whisper";
  } else if (modality === "image") {
    capabilities = ["image_gen"];
    supportedModes = ["balanced", "deep"];
    speedTier = "balanced";
    qualityTier = "high";
    family = "image";
  } else {
    capabilities = ["text", "json", "tools", "streaming"];
    if (
      extra?.hasVision ||
      provider === "anthropic" ||
      provider === "google" ||
      /gpt-4o|gpt-4\.1|gpt-5|astra|o3|o4|grok-4|vision|vl/.test(low)
    ) {
      capabilities.push("vision");
    }
    if (extra?.hasAudio || provider === "google" || /audio/.test(low)) {
      capabilities.push("audio_in");
    }
    if (extra?.hasVideo || provider === "google") {
      capabilities.push("video_in");
    }
    if (
      extra?.hasThinking ||
      /opus|sonnet|o1|o3|o4|gpt-5|astra|gemini-2\.5|gemini-3|gemini-4|reasoner|grok-3-mini|grok-4/.test(low)
    ) {
      capabilities.push("thinking");
    }

    if (/haiku|nano|flash-lite/.test(low)) {
      speedTier = "instant";
      qualityTier = "economy";
      supportedModes = ["instant", "fast", "balanced"];
    } else if (/mini|flash/.test(low)) {
      speedTier = "fast";
      qualityTier = "high";
      supportedModes = ["instant", "fast", "balanced", "deep"];
    } else if (/opus|o1|o3|reasoner/.test(low)) {
      speedTier = "thorough";
      qualityTier = "frontier";
      supportedModes = ["fast", "balanced", "deep"];
    } else if (/gpt-5|astra|sonnet|gemini-3-pro|gemini-4|gemini-2\.5-pro|grok-4/.test(low)) {
      speedTier = "balanced";
      qualityTier = "frontier";
    }

    if (low.includes("opus")) family = "opus";
    else if (low.includes("sonnet")) family = "sonnet";
    else if (low.includes("haiku")) family = "haiku";
    else if (low.includes("astra")) family = "astra";
    else if (low.includes("gpt-5")) family = "gpt-5";
    else if (low.includes("gpt-4.1")) family = "gpt-4.1";
    else if (low.includes("gpt-4o")) family = "gpt-4o";
    else if (/^o[134]/.test(low)) family = "reasoning";
    else if (low.includes("gemini") && low.includes("flash")) family = "gemini-flash";
    else if (low.includes("gemini")) family = "gemini-pro";
    else if (low.includes("deepseek")) family = "deepseek";
    else if (low.includes("grok")) family = "grok";
  }

  const pretty = displayName && displayName.trim()
    ? displayName.trim()
    : m
        .replace(/^models\//, "")
        .split("-")
        .map((w) => (/^(gpt|o1|o3|o4|ai|vl)$/i.test(w) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1)))
        .join(" ");

  return {
    id: `${provider}/${m}`,
    provider,
    model_id: m,
    display_name: pretty.slice(0, 160),
    family,
    modality,
    capabilities: [...new Set(capabilities)],
    supported_modes: supportedModes,
    input_usd_per_1m: Math.round(inputUsd * 10000) / 10000,
    output_usd_per_1m: Math.round(outputUsd * 10000) / 10000,
    unit_usd: pricing.unitUsd ?? null,
    unit_kind: pricing.unitKind ?? "tokens",
    context_window: extra?.contextWindow ?? null,
    max_output_tokens: extra?.maxOutputTokens ?? null,
    speed_tier: speedTier,
    quality_tier: qualityTier,
    source: "live_api",
    is_available: true,
    last_synced_at: new Date().toISOString(),
  };
}

async function fetchWithTimeout(url: string, init: RequestInit, ms = 7500): Promise<Response> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: ctl.signal });
  } finally {
    clearTimeout(t);
  }
}

async function discoverLiveModels(): Promise<{
  models: DiscoveredModel[];
  providerResults: Record<string, { configured: boolean; ok: boolean; count: number; note?: string }>;
  authoritativeProviders: Set<LlmProvider>;
  directLiveIds: Set<string>;
}> {
  const discovered = new Map<string, DiscoveredModel>();
  const providerResults: Record<string, { configured: boolean; ok: boolean; count: number; note?: string }> = {};
  const authoritativeProviders = new Set<LlmProvider>();
  const directLiveIds = new Set<string>();

  // 0. OpenRouter public catalog — works without an API key and gives live market pricing & context windows!
  const openRouterPricing = new Map<string, { in1m: number; out1m: number; ctx: number | null; maxOut: number | null; name: string; vision: boolean }>();
  try {
    const orRes = await fetchWithTimeout("https://openrouter.ai/api/v1/models", { method: "GET" }, 6500);
    if (orRes.ok) {
      const orData = await orRes.json();
      const list = Array.isArray(orData?.data) ? orData.data : [];
      let orAdded = 0;
      for (const item of list) {
        const fullId = String(item?.id ?? "");
        if (!fullId.includes("/")) continue;
        const [slugProv, slugModel] = fullId.split("/", 2);
        const promptTok = Number(item?.pricing?.prompt ?? 0);
        const compTok = Number(item?.pricing?.completion ?? 0);
        const in1m = Number.isFinite(promptTok) && promptTok > 0 ? promptTok * 1_000_000 : 0;
        const out1m = Number.isFinite(compTok) && compTok > 0 ? compTok * 1_000_000 : 0;
        const ctx = Number(item?.context_length) > 0 ? Number(item.context_length) : null;
        const maxOut = Number(item?.top_provider?.max_completion_tokens) > 0 ? Number(item.top_provider.max_completion_tokens) : null;
        const modalities = Array.isArray(item?.architecture?.input_modalities) ? item.architecture.input_modalities : [];
        const vision = modalities.includes("image");
        openRouterPricing.set(slugModel.toLowerCase(), {
          in1m,
          out1m,
          ctx,
          maxOut,
          name: String(item?.name ?? slugModel),
          vision,
        });

        // Map top frontier models from major labs into their native provider catalog entries too if not present
        const mappedProv: LlmProvider | null =
          slugProv === "anthropic" ? "anthropic"
          : slugProv === "openai" ? "openai"
          : slugProv === "google" ? "google"
          : slugProv === "deepseek" ? "deepseek"
          : slugProv === "x-ai" ? "xai"
          : null;

        if (getProviderApiKey("openrouter") && orAdded < 35 &&
            /^(anthropic|openai|google|deepseek|x-ai|meta-llama|mistralai|qwen)\//.test(fullId) &&
            !fullId.includes(":free")) {
          const d = classifyDiscoveredModel("openrouter", fullId, String(item?.name ?? fullId), {
            inputUsdPer1M: in1m,
            outputUsdPer1M: out1m,
            contextWindow: ctx,
            maxOutputTokens: maxOut,
            hasVision: vision,
          });
          if (d) {
            discovered.set(d.id, d);
            orAdded++;
          }
        }
        // If native provider has no direct key configured yet, still surface latest flagship releases so admin sees what exists
        if (mappedProv && !getProviderApiKey(mappedProv) && !slugModel.includes(":") && !slugModel.includes("preview-0")) {
          const cleanName = String(item?.name ?? slugModel).replace(/^(Anthropic|OpenAI|Google|DeepSeek|xAI):\s*/i, "");
          const d = classifyDiscoveredModel(mappedProv, slugModel, cleanName, {
            inputUsdPer1M: in1m,
            outputUsdPer1M: out1m,
            contextWindow: ctx,
            maxOutputTokens: maxOut,
            hasVision: vision,
          });
          if (d && !discovered.has(d.id)) discovered.set(d.id, d);
        }
      }
      providerResults.openrouter = {
        configured: Boolean(getProviderApiKey("openrouter")),
        ok: true,
        count: orAdded,
        note: "Live pricing index synced",
      };
    }
  } catch (e) {
    providerResults.openrouter = {
      configured: Boolean(getProviderApiKey("openrouter")),
      ok: false,
      count: 0,
      note: e instanceof Error ? e.message.slice(0, 80) : "unreachable",
    };
  }

  // 1. Anthropic live `/v1/models`
  const anthKey = getProviderApiKey("anthropic");
  if (!anthKey) {
    providerResults.anthropic = { configured: false, ok: false, count: 0, note: "ANTHROPIC_API_KEY not set" };
  } else {
    try {
      const r = await fetchWithTimeout("https://api.anthropic.com/v1/models?limit=100", {
        headers: { "x-api-key": anthKey, "anthropic-version": "2023-06-01" },
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const data = await r.json();
      let count = 0;
      for (const m of Array.isArray(data?.data) ? data.data : []) {
        const id = String(m?.id ?? "").trim();
        if (!id) continue;
        const orInfo = openRouterPricing.get(id.toLowerCase());
        const d = classifyDiscoveredModel("anthropic", id, m?.display_name || orInfo?.name || id, {
          inputUsdPer1M: orInfo?.in1m,
          outputUsdPer1M: orInfo?.out1m,
          contextWindow: orInfo?.ctx ?? 200000,
          maxOutputTokens: orInfo?.maxOut ?? 32000,
          hasVision: true,
        });
        if (d) {
          discovered.set(d.id, d);
          directLiveIds.add(d.id.toLowerCase());
          count++;
        }
      }
      if (count > 0) authoritativeProviders.add("anthropic");
      providerResults.anthropic = { configured: true, ok: true, count };
    } catch (e) {
      providerResults.anthropic = {
        configured: true,
        ok: false,
        count: 0,
        note: e instanceof Error ? e.message.slice(0, 80) : "failed",
      };
    }
  }

  // 2. OpenAI live `/v1/models`
  const oaiKey = getProviderApiKey("openai");
  if (!oaiKey) {
    providerResults.openai = { configured: false, ok: false, count: 0, note: "OPENAI_API_KEY not set" };
  } else {
    try {
      const r = await fetchWithTimeout("https://api.openai.com/v1/models", {
        headers: { Authorization: `Bearer ${oaiKey}` },
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const data = await r.json();
      let count = 0;
      for (const m of Array.isArray(data?.data) ? data.data : []) {
        const id = String(m?.id ?? "").trim();
        if (!id) continue;
        // Skip noisy fine-tune snapshots or dated duplicates like gpt-3.5-turbo-0613 while keeping all modern families
        if (/^ft:|gpt-3\.5|-\d{4}-\d{2}-\d{2}$|-0\d{3}$|-instruct/.test(id)) continue;
        if (!/^(gpt-4|gpt-5|o1|o3|o4|astra|chatgpt|whisper-1|dall-e-3|gpt-image)/.test(id.toLowerCase())) continue;
        const orInfo = openRouterPricing.get(id.toLowerCase());
        const d = classifyDiscoveredModel("openai", id, orInfo?.name || id, {
          inputUsdPer1M: orInfo?.in1m,
          outputUsdPer1M: orInfo?.out1m,
          contextWindow: orInfo?.ctx,
          maxOutputTokens: orInfo?.maxOut,
          hasVision: orInfo?.vision,
        });
        if (d) {
          discovered.set(d.id, d);
          directLiveIds.add(d.id.toLowerCase());
          count++;
        }
      }
      if (count > 0) authoritativeProviders.add("openai");
      providerResults.openai = { configured: true, ok: true, count };
    } catch (e) {
      providerResults.openai = {
        configured: true,
        ok: false,
        count: 0,
        note: e instanceof Error ? e.message.slice(0, 80) : "failed",
      };
    }
  }

  // 3. Google Gemini live `/v1beta/models`
  const gemKey = getProviderApiKey("google");
  if (!gemKey) {
    providerResults.google = { configured: false, ok: false, count: 0, note: "GEMINI_API_KEY not set" };
  } else {
    try {
      const r = await fetchWithTimeout(`https://generativelanguage.googleapis.com/v1beta/models?pageSize=100`, { headers: { "x-goog-api-key": gemKey } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const data = await r.json();
      let count = 0;
      for (const m of Array.isArray(data?.models) ? data.models : []) {
        const rawName = String(m?.name ?? "").replace(/^models\//, "").trim();
        if (!rawName || !rawName.startsWith("gemini-")) continue;
        const methods: string[] = Array.isArray(m?.supportedGenerationMethods) ? m.supportedGenerationMethods : [];
        if (!methods.includes("generateContent")) continue;
        if (/gemini-1\.0|gemini-1\.5|exp-\d|tuning/.test(rawName)) continue;
        const orInfo = openRouterPricing.get(rawName.toLowerCase());
        const d = classifyDiscoveredModel("google", rawName, m?.displayName || orInfo?.name || rawName, {
          inputUsdPer1M: orInfo?.in1m,
          outputUsdPer1M: orInfo?.out1m,
          contextWindow: Number(m?.inputTokenLimit) > 0 ? Number(m.inputTokenLimit) : (orInfo?.ctx ?? null),
          maxOutputTokens: Number(m?.outputTokenLimit) > 0 ? Number(m.outputTokenLimit) : (orInfo?.maxOut ?? null),
          hasVision: true,
          hasAudio: true,
          hasVideo: true,
          hasThinking: Boolean(m?.thinking) || /2\.5|3\.|4/.test(rawName),
        });
        if (d) {
          discovered.set(d.id, d);
          directLiveIds.add(d.id.toLowerCase());
          count++;
        }
      }
      if (count > 0) authoritativeProviders.add("google");
      providerResults.google = { configured: true, ok: true, count };
    } catch (e) {
      providerResults.google = {
        configured: true,
        ok: false,
        count: 0,
        note: e instanceof Error ? e.message.slice(0, 80) : "failed",
      };
    }
  }

  // 4. DeepSeek & xAI (when keys exist)
  for (const [prov, endpoint] of [
    ["deepseek", "https://api.deepseek.com/models"],
    ["xai", "https://api.x.ai/v1/models"],
  ] as const) {
    const k = getProviderApiKey(prov);
    if (!k) {
      providerResults[prov] = { configured: false, ok: false, count: 0, note: `${providerSecretName(prov)} not set` };
      continue;
    }
    try {
      const r = await fetchWithTimeout(endpoint, { headers: { Authorization: `Bearer ${k}` } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const data = await r.json();
      let count = 0;
      for (const m of Array.isArray(data?.data) ? data.data : []) {
        const id = String(m?.id ?? "").trim();
        if (!id) continue;
        const orInfo = openRouterPricing.get(id.toLowerCase());
        const d = classifyDiscoveredModel(prov, id, orInfo?.name || id, {
          inputUsdPer1M: orInfo?.in1m,
          outputUsdPer1M: orInfo?.out1m,
          contextWindow: orInfo?.ctx,
          maxOutputTokens: orInfo?.maxOut,
        });
        if (d) {
          discovered.set(d.id, d);
          directLiveIds.add(d.id.toLowerCase());
          count++;
        }
      }
      if (count > 0) authoritativeProviders.add(prov);
      providerResults[prov] = { configured: true, ok: true, count };
    } catch (e) {
      providerResults[prov] = {
        configured: true,
        ok: false,
        count: 0,
        note: e instanceof Error ? e.message.slice(0, 80) : "failed",
      };
    }
  }

  return { models: [...discovered.values()], providerResults, authoritativeProviders, directLiveIds };
}

async function probeCandidate(provider: LlmProvider, modelId: string, mode: LlmMode): Promise<{ ok: boolean; error?: string }> {
  if (!getProviderApiKey(provider)) return { ok: false, error: `${providerSecretName(provider)} not configured` };
  try {
    await callProviderChat({
      provider,
      modelId,
      mode: mode === "off" ? "fast" : "fast",
      system: "Health check.",
      userContent: 'Reply {"ok":true}',
      jsonMode: true,
      maxTokens: 128,
      timeoutMs: 15_000,
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: formatErrorMessage(e, 300) };
  }
}

async function runModelGuardian(sb: SupabaseClient, trigger: "cron" | "admin" | "manual") {
  const ranAt = new Date().toISOString();
  const { models, providerResults, authoritativeProviders, directLiveIds } = await discoverLiveModels();
  const configuredProviders = new Set<GuardianProvider>(ALL_PROVIDERS.filter((p) => Boolean(getProviderApiKey(p))));

  // 1. Upsert newly discovered live models
  let upserted = 0;
  if (models.length > 0) {
    const { error } = await sb.from("llm_model_catalog").upsert(models, { onConflict: "id" });
    if (error) throw new Error(`Catalog upsert failed: ${error.message}`);
    upserted = models.length;
  }

  // 2. Read current catalog + task configs + recent deprecation errors (24h)
  const sinceIso = new Date(Date.now() - 24 * 3600_000).toISOString();
  const [catRes, cfgRes, errRes] = await Promise.all([
    sb.from("llm_model_catalog").select("*"),
    sb.from("llm_task_configs").select("*"),
    sb.from("llm_usage_events").select("provider, model_id, error_code").eq("status", "error").gte("created_at", sinceIso).limit(200),
  ]);
  if (catRes.error) throw new Error(`Catalog read failed: ${catRes.error.message}`);
  if (cfgRes.error) throw new Error(`Task config read failed: ${cfgRes.error.message}`);

  const catalogRows: GuardianModel[] = (catRes.data ?? []).map((r: any) => ({
    id: String(r.id),
    provider: r.provider as GuardianProvider,
    model_id: String(r.model_id),
    display_name: r.display_name ? String(r.display_name) : String(r.model_id),
    family: r.family ?? null,
    modality: (r.modality ?? "chat") as GuardianModel["modality"],
    capabilities: Array.isArray(r.capabilities) ? r.capabilities : ["text", "json"],
    supported_modes: Array.isArray(r.supported_modes) ? r.supported_modes : ["fast", "balanced"],
    input_usd_per_1m: Number(r.input_usd_per_1m ?? 0),
    output_usd_per_1m: Number(r.output_usd_per_1m ?? 0),
    unit_usd: r.unit_usd != null ? Number(r.unit_usd) : null,
    unit_kind: (r.unit_kind ?? "tokens") as GuardianModel["unit_kind"],
    context_window: r.context_window != null ? Number(r.context_window) : null,
    max_output_tokens: r.max_output_tokens != null ? Number(r.max_output_tokens) : null,
    speed_tier: r.speed_tier ?? "balanced",
    quality_tier: r.quality_tier ?? "high",
    source: r.source ?? "builtin",
    is_available: r.is_available !== false,
  }));

  const byId = new Map<string, GuardianModel>();
  for (const m of catalogRows) byId.set(m.id.toLowerCase(), m);

  // 3. Identify deprecated/stale models:
  //    (a) Missing from their own provider's authoritative live `/models` response
  //    (b) Returned a deprecation/404 error in the last 24h AND confirmed failing on a live probe
  const staleReasons = new Map<string, string>();
  for (const m of catalogRows) {
    if (authoritativeProviders.has(m.provider) && !directLiveIds.has(m.id.toLowerCase())) {
      staleReasons.set(m.id.toLowerCase(), `Not returned by live ${m.provider} /models endpoint`);
    }
  }

  const seenErrModels = new Set<string>();
  const auditRows: Record<string, unknown>[] = [];
  for (const e of errRes.data ?? []) {
    if (!isDeprecatedModelError(e.error_code)) continue;
    const key = `${e.provider}/${e.model_id}`.toLowerCase();
    if (seenErrModels.has(key) || staleReasons.has(key)) continue;
    seenErrModels.add(key);
    const modelMeta = byId.get(key);
    if (modelMeta && modelMeta.modality !== "chat") continue;
    const check = await probeCandidate(e.provider as LlmProvider, String(e.model_id), "fast");
    if (!check.ok && isDeprecatedModelError(check.error)) {
      staleReasons.set(key, formatErrorMessage(check.error ?? e.error_code, 400));
    }
  }

  // Also exclude unconfigured providers from being chosen, while keeping unconfigured catalog entries intact
  const badProbeIds = new Set<string>(staleReasons.keys());
  const probeCache = new Map<string, { ok: boolean; error?: string }>();
  const verifyModel = async (m: GuardianModel): Promise<boolean> => {
    const key = m.id.toLowerCase();
    if (badProbeIds.has(key)) return false;
    if (m.modality !== "chat") return directLiveIds.size === 0 || !authoritativeProviders.has(m.provider) || directLiveIds.has(key);
    if (probeCache.has(key)) return probeCache.get(key)!.ok;
    const res = await probeCandidate(m.provider, m.model_id, "fast");
    probeCache.set(key, res);
    if (!res.ok) {
      badProbeIds.add(key);
      if (isDeprecatedModelError(res.error)) {
        staleReasons.set(key, formatErrorMessage(res.error, 400));
      } else {
        auditRows.push({
          ran_at: ranAt,
          trigger,
          action: "probe_failed",
          provider: m.provider,
          old_model_id: m.model_id,
          reason: formatErrorMessage(res.error ?? "probe failed", 400),
        });
      }
    }
    return res.ok;
  };

  // Mark stale models unavailable in our in-memory pool before picking replacements
  const livePool = catalogRows.map((m) =>
    staleReasons.has(m.id.toLowerCase()) ? { ...m, is_available: false } : m,
  );

  // 4. Replace deprecated/unavailable primaries & fallbacks in `llm_task_configs`
  const replaced: {
    task_key: string;
    role: "primary" | "fallback";
    from: string;
    to: string;
    reason: string;
  }[] = [];
  const keptForTask = new Set<string>();

  for (const tc of cfgRes.data ?? []) {
    const primaryKey = `${tc.provider}/${tc.model_id}`.toLowerCase();
    const oldPrimary = byId.get(primaryKey) ?? null;
    const primaryMissing = !oldPrimary || staleReasons.has(primaryKey) || !oldPrimary.is_available;
    const primaryUnconfigured = !configuredProviders.has(tc.provider as GuardianProvider) && configuredProviders.size > 0;

    let effProv = tc.provider as GuardianProvider;
    let effModel = String(tc.model_id);
    let dirty = false;
    let primaryReason = "";

    if (primaryMissing || primaryUnconfigured) {
      primaryReason = staleReasons.get(primaryKey)
        ?? (primaryUnconfigured ? `${providerSecretName(tc.provider)} not configured` : "Model not present in live catalog");
      const candidates = rankReplacementCandidates({
        taskKey: String(tc.task_key),
        catalog: livePool,
        configuredProviders,
        oldProvider: tc.provider as GuardianProvider,
        oldModelId: String(tc.model_id),
        oldModel: oldPrimary,
        excludeIds: badProbeIds,
      });
      let picked: GuardianModel | null = null;
      for (const c of candidates.slice(0, 5)) {
        if (await verifyModel(c)) {
          picked = c;
          break;
        }
      }
      if (picked) {
        effProv = picked.provider;
        effModel = picked.model_id;
        dirty = true;
        replaced.push({
          task_key: String(tc.task_key),
          role: "primary",
          from: `${tc.provider}/${tc.model_id}`,
          to: `${picked.provider}/${picked.model_id}`,
          reason: primaryReason,
        });
        auditRows.push({
          ran_at: ranAt,
          trigger,
          action: "replaced_primary",
          provider: tc.provider,
          old_model_id: tc.model_id,
          new_provider: picked.provider,
          new_model_id: picked.model_id,
          task_key: tc.task_key,
          reason: primaryReason.slice(0, 480),
          old_cost_in: oldPrimary?.input_usd_per_1m ?? null,
          old_cost_out: oldPrimary?.output_usd_per_1m ?? null,
          new_cost_in: picked.input_usd_per_1m,
          new_cost_out: picked.output_usd_per_1m,
        });
      } else {
        keptForTask.add(primaryKey);
      }
    }

    // Check fallback
    let effFbProv: GuardianProvider | null = tc.fallback_provider ? (tc.fallback_provider as GuardianProvider) : null;
    let effFbModel: string | null = tc.fallback_model_id ? String(tc.fallback_model_id) : null;
    const fbKey = effFbProv && effFbModel ? `${effFbProv}/${effFbModel}`.toLowerCase() : null;
    const oldFb = fbKey ? (byId.get(fbKey) ?? null) : null;
    const fbBad = fbKey ? (!oldFb || staleReasons.has(fbKey) || !oldFb.is_available || fbKey === `${effProv}/${effModel}`.toLowerCase()) : false;
    const needNewFallback = fbBad || (dirty && !fbKey && (oldPrimary?.modality ?? "chat") === "chat");

    if (needNewFallback) {
      const fbReason = fbKey
        ? (staleReasons.get(fbKey) ?? (fbKey === `${effProv}/${effModel}`.toLowerCase() ? "Matches primary model" : "Fallback model unavailable"))
        : "Auto-added cross-provider fallback for replaced primary";
      const fbPick = pickBestFallback({
        taskKey: String(tc.task_key),
        catalog: livePool,
        configuredProviders,
        oldProvider: effProv,
        oldModelId: effModel,
        oldModel: byId.get(`${effProv}/${effModel}`.toLowerCase()) ?? oldPrimary,
        excludeIds: new Set([...badProbeIds, `${effProv}/${effModel}`.toLowerCase()]),
      });
      if (fbPick && await verifyModel(fbPick)) {
        const hadOld = Boolean(fbKey);
        effFbProv = fbPick.provider;
        effFbModel = fbPick.model_id;
        dirty = true;
        replaced.push({
          task_key: String(tc.task_key),
          role: "fallback",
          from: fbKey ?? "(none)",
          to: `${fbPick.provider}/${fbPick.model_id}`,
          reason: fbReason,
        });
        auditRows.push({
          ran_at: ranAt,
          trigger,
          action: hadOld ? "replaced_fallback" : "added_fallback",
          provider: tc.fallback_provider ?? effProv,
          old_model_id: tc.fallback_model_id ?? "(none)",
          new_provider: fbPick.provider,
          new_model_id: fbPick.model_id,
          task_key: tc.task_key,
          reason: fbReason.slice(0, 480),
          old_cost_in: oldFb?.input_usd_per_1m ?? null,
          old_cost_out: oldFb?.output_usd_per_1m ?? null,
          new_cost_in: fbPick.input_usd_per_1m,
          new_cost_out: fbPick.output_usd_per_1m,
        });
      } else if (fbBad) {
        effFbProv = null;
        effFbModel = null;
        dirty = true;
      }
    }

    if (dirty) {
      const noteBits = [
        typeof tc.notes === "string" && tc.notes.trim() ? tc.notes.trim() : "",
        `Auto-updated ${ranAt.slice(0, 10)} (${primaryReason || "fallback refreshed"})`,
      ].filter(Boolean).join(" · ").slice(0, 400);
      await sb.from("llm_task_configs").update({
        provider: effProv,
        model_id: effModel,
        fallback_provider: effFbProv,
        fallback_model_id: effFbModel,
        notes: noteBits,
        updated_at: ranAt,
      }).eq("task_key", tc.task_key);
    }
  }

  // 5. Remove stale/deprecated models from `llm_model_catalog` (mark unavailable if still referenced without replacement)
  const removed: { id: string; reason: string }[] = [];
  for (const [idKey, reason] of staleReasons.entries()) {
    const row = byId.get(idKey);
    if (!row) continue;
    if (keptForTask.has(idKey)) {
      await sb.from("llm_model_catalog").update({ is_available: false, updated_at: ranAt }).eq("id", row.id);
      continue;
    }
    const { error: delErr } = await sb.from("llm_model_catalog").delete().eq("id", row.id);
    if (!delErr) {
      removed.push({ id: row.id, reason });
      auditRows.push({
        ran_at: ranAt,
        trigger,
        action: "removed_model",
        provider: row.provider,
        old_model_id: row.model_id,
        reason: reason.slice(0, 480),
        old_cost_in: row.input_usd_per_1m,
        old_cost_out: row.output_usd_per_1m,
      });
    }
  }

  if (auditRows.length > 0) {
    try {
      await sb.from("llm_model_replacements").insert(auditRows);
    } catch {
      /* audit table may not be migrated yet in older environments */
    }
  }

  clearLlmConfigCache();
  return {
    ok: true,
    trigger,
    ranAt,
    upserted,
    removedCount: removed.length,
    removed,
    replacedCount: replaced.length,
    replaced,
    authoritativeProviders: [...authoritativeProviders],
    providerResults,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const isTimer = Boolean(req.headers.get("x-schedule-runner-secret"));
  let trigger: "cron" | "admin" = "admin";
  if (isTimer) {
    if (!(await runnerSecretMatches(req, sb))) {
      return json({ error: "Invalid schedule runner secret" }, 401);
    }
    trigger = "cron";
  } else {
    const spender = await requireSpender(req, corsHeaders, GATE);
    if (spender instanceof Response) return spender;
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid JSON body" }, 400);
  }

  const action = String(body.action ?? "status");
  if (isTimer && action !== "maintain_models") {
    return json({ error: "Timer may only invoke maintain_models" }, 403);
  }

  if (action === "status") {
    const edgeRegion = detectEdgeRegion(req);
    const providers = Object.fromEntries(
      ALL_PROVIDERS.map((p) => {
        const activeBase = getProviderBaseUrl(p);
        const defBase = defaultProviderBaseUrl(p);
        return [
          p,
          {
            configured: Boolean(getProviderApiKey(p)),
            secretName: providerSecretName(p),
            baseUrlSecret: providerBaseUrlSecretName(p),
            activeHost: getProviderHost(p),
            isCustomEndpoint: activeBase !== defBase,
          },
        ];
      }),
    );
    const envOverrides: Record<string, string | null> = {};
    for (const k of [
      "CLAUDE_MODEL",
      "CLAUDE_CHEAP_MODEL",
      "CLAUDE_CHILD_MODEL",
      "CHAT_CLAUDE_MODEL",
      "ANALYSIS_CLAUDE_MODEL",
      "EXPLAIN_MODEL",
      "HIGHLIGHTS_MODEL",
      "GEMINI_MODEL",
      "VOICE_AWARD_MODEL",
      "CHILD_HIGHLIGHTS",
    ]) {
      envOverrides[k] = Deno.env.get(k) ?? null;
    }
    return json({ ok: true, edgeRegion, providers, envOverrides });
  }

  if (action === "sync_models") {
    const { models, providerResults } = await discoverLiveModels();
    let upserted = 0;
    if (models.length > 0) {
      const { error } = await sb
        .from("llm_model_catalog")
        .upsert(models, { onConflict: "id" });
      if (error) {
        console.error("llm-control sync_models upsert failed:", error.message);
        return json({ ok: false, error: "Could not save synced models to catalog", details: error.message }, 500);
      }
      upserted = models.length;
    }
    clearLlmConfigCache();
    return json({
      ok: true,
      syncedAt: new Date().toISOString(),
      upserted,
      providerResults,
    });
  }

  if (action === "maintain_models") {
    try {
      const report = await runModelGuardian(sb, trigger);
      return json(report);
    } catch (e) {
      return json({ ok: false, error: formatErrorMessage(e, 400) }, 500);
    }
  }

  if (action === "test_model") {
    const provider = String(body.provider ?? "").toLowerCase() as LlmProvider;
    const modelId = String(body.model_id ?? "").trim();
    const mode = (String(body.mode ?? "fast").toLowerCase() || "fast") as LlmMode;
    if (!ALL_PROVIDERS.includes(provider) || !modelId) {
      return json({ ok: false, error: "provider and model_id are required" }, 400);
    }
    if (!getProviderApiKey(provider)) {
      return json({
        ok: false,
        error: `${providerSecretName(provider)} is not set in Supabase Edge Function secrets.`,
        missingSecret: providerSecretName(provider),
      }, 200);
    }
    const t0 = Date.now();
    try {
      const res = await callProviderChat({
        provider,
        modelId,
        mode: mode === "off" ? "fast" : mode,
        system: "You are a health check endpoint.",
        userContent: 'Reply with {"ok":true}',
        jsonMode: true,
        maxTokens: 256,
        timeoutMs: 20_000,
      });
      const latencyMs = Date.now() - t0;
      const costUsd = estimateLlmCostUsd({
        modelId: res.model,
        inputTokens: res.usage.input_tokens,
        outputTokens: res.usage.output_tokens,
      });
      recordLlmUsage({
        taskKey: "llm-control:ping",
        functionName: "llm-control",
        provider: res.provider,
        modelId: res.model,
        mode,
        inputTokens: res.usage.input_tokens,
        outputTokens: res.usage.output_tokens,
        reasoningTokens: res.usage.reasoning_tokens,
        latencyMs,
        status: "ok",
      });
      const edgeRegion = detectEdgeRegion(req);
      const upstreamHost = getProviderHost(provider);
      return json({
        ok: true,
        model: res.model,
        provider: res.provider,
        mode,
        latencyMs,
        edgeRegion,
        upstreamHost,
        usage: res.usage,
        costUsd,
        preview: res.text.slice(0, 120),
      });
    } catch (e) {
      const latencyMs = Date.now() - t0;
      return json({
        ok: false,
        latencyMs,
        error: formatErrorMessage(e, 500),
      }, 200);
    }
  }

  return json({ error: `Unknown action: ${action}` }, 400);
});
