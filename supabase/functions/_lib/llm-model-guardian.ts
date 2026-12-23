/**
 * _lib/llm-model-guardian.ts — Pure error formatting, deprecation detection, and
 * lowest-cost / maximum-capability model replacement engine.
 *
 * Zero remote or Deno-only imports so both Supabase Edge Functions (`llm-control`,
 * `llm-router`, `lesson-report-draft`) and Bun/Node unit suites import it directly.
 */

export type GuardianProvider = "anthropic" | "openai" | "google" | "deepseek" | "xai" | "openrouter";
export type GuardianModality = "chat" | "stt" | "image";
export type GuardianQuality = "economy" | "standard" | "high" | "frontier";
export type GuardianSpeed = "instant" | "fast" | "balanced" | "thorough";

export interface GuardianModel {
  id: string;
  provider: GuardianProvider;
  model_id: string;
  display_name?: string;
  family?: string | null;
  modality: GuardianModality;
  capabilities: string[];
  supported_modes?: string[];
  input_usd_per_1m: number;
  output_usd_per_1m: number;
  unit_usd?: number | null;
  unit_kind?: "tokens" | "minute" | "image";
  context_window?: number | null;
  max_output_tokens?: number | null;
  speed_tier?: GuardianSpeed;
  quality_tier?: GuardianQuality;
  source?: string;
  is_available: boolean;
}

export interface TaskRequirement {
  modality: GuardianModality;
  requiredCapabilities: string[];
  preferredQuality?: GuardianQuality;
  lockedProviders?: GuardianProvider[];
}

const QUALITY_RANK: Record<string, number> = {
  economy: 1,
  standard: 2,
  high: 3,
  frontier: 4,
};

const SPEED_RANK: Record<string, number> = {
  thorough: 1,
  balanced: 2,
  fast: 3,
  instant: 4,
};

/** Task capability requirements so the guardian worker never replaces a vision/audio/STT model with an incompatible one. */
export const TASK_REQUIREMENTS: Record<string, TaskRequirement> = {
  "word-enrichment": { modality: "chat", requiredCapabilities: ["text", "json"] },
  "save-word": { modality: "chat", requiredCapabilities: ["text", "json"] },
  "smart-dictionary": { modality: "chat", requiredCapabilities: ["text", "json"] },
  "smart-dictation": { modality: "chat", requiredCapabilities: ["text", "json"] },
  "explain-family-tuition": { modality: "chat", requiredCapabilities: ["text"] },
  "generate-work-feedback": { modality: "chat", requiredCapabilities: ["text", "json", "vision"] },
  "refresh-student-profile": { modality: "chat", requiredCapabilities: ["text", "json"] },
  "ocr-vocab-scan": { modality: "chat", requiredCapabilities: ["text", "json", "vision"] },
  "generate-student-report": { modality: "chat", requiredCapabilities: ["text", "json"], preferredQuality: "frontier" },
  "video-rubric": { modality: "chat", requiredCapabilities: ["text", "json", "thinking"], preferredQuality: "high" },
  "analyze-video-submission:stt": { modality: "stt", requiredCapabilities: ["stt"] },
  "analyze-video-submission:watch": { modality: "chat", requiredCapabilities: ["text", "json", "video_in", "audio_in"], lockedProviders: ["google"] },
  "analyze-video-submission:judge": { modality: "chat", requiredCapabilities: ["text", "json"], preferredQuality: "high" },
  "teach-pip:turn": { modality: "chat", requiredCapabilities: ["text", "json"] },
  "teach-pip:draft": { modality: "chat", requiredCapabilities: ["text", "json"] },
  "lesson-report-draft": { modality: "chat", requiredCapabilities: ["text", "json", "vision", "thinking"], preferredQuality: "frontier" },
  "lesson-report-draft:children": { modality: "chat", requiredCapabilities: ["text", "json", "thinking"], preferredQuality: "high" },
  "lesson-highlights-judge": { modality: "chat", requiredCapabilities: ["text", "json", "thinking"], preferredQuality: "high" },
  "analyze-transcript:report": { modality: "chat", requiredCapabilities: ["text", "json"], preferredQuality: "frontier" },
  "analyze-transcript:diarize": { modality: "chat", requiredCapabilities: ["text", "json"], preferredQuality: "high" },
  "transcribe-lesson-audio:stt": { modality: "stt", requiredCapabilities: ["stt"] },
  "transcribe-lesson-audio:label": { modality: "chat", requiredCapabilities: ["text", "json"], preferredQuality: "high" },
  "cefr-defense": { modality: "chat", requiredCapabilities: ["text", "json", "thinking"], preferredQuality: "frontier" },
  "chat": { modality: "chat", requiredCapabilities: ["text", "json", "tools"], preferredQuality: "high" },
  "voice-award": { modality: "chat", requiredCapabilities: ["text", "json", "audio_in"], lockedProviders: ["google"] },
  "pinky-assist:helper": { modality: "chat", requiredCapabilities: ["text", "json"] },
  "pinky-assist:hear": { modality: "chat", requiredCapabilities: ["text", "json", "audio_in"], lockedProviders: ["google"] },
  "image-generate": { modality: "image", requiredCapabilities: ["image_gen"] },
  "audit-eval-proxy": { modality: "chat", requiredCapabilities: ["text", "json"] },
};

// ---------------------------------------------------------------------------------------------------------------
// Clear, non-truncated provider error formatting

function collapseWhitespace(s: string): string {
  return s.replace(/\s+/g, " ").trim();
}

function clipText(s: string, maxLen: number): string {
  if (s.length <= maxLen) return s;
  return `${s.slice(0, Math.max(0, maxLen - 1)).trimEnd()}…`;
}

/**
 * Turns raw HTTP error bodies from OpenAI, Anthropic, Google Gemini, DeepSeek, xAI, and OpenRouter
 * into a concise, single-line message without raw indented JSON blobs.
 */
export function formatProviderError(
  provider: string,
  status: number,
  rawBody: string,
  maxLen = 500,
): string {
  const cleanProvider = String(provider || "llm").trim().toLowerCase();
  const raw = String(rawBody ?? "").trim();

  let message = "";
  let code = "";

  if (raw) {
    // 1. Try full JSON parse
    try {
      const parsed = JSON.parse(raw);
      const err = parsed?.error ?? parsed;
      if (typeof err?.message === "string" && err.message.trim()) {
        message = collapseWhitespace(err.message);
      } else if (typeof parsed?.message === "string" && parsed.message.trim()) {
        message = collapseWhitespace(parsed.message);
      }
      const rawCode = typeof err?.code === "string" ? err.code
        : typeof err?.status === "string" ? err.status
          : typeof err?.type === "string" ? err.type
            : typeof parsed?.code === "string" ? parsed.code
              : "";
      if (rawCode.trim() && rawCode.trim() !== String(status)) code = rawCode.trim();
    } catch {
      // 2. Fallback regex extraction for partially truncated JSON bodies
      const msgMatch = /"message"\s*:\s*"((?:[^"\\]|\\.)*)/i.exec(raw);
      if (msgMatch?.[1]) {
        message = collapseWhitespace(msgMatch[1].replace(/\\"/g, '"').replace(/\\n/g, " "));
      }
      const codeMatch = /"(?:code|status|type)"\s*:\s*"([^"]+)"/i.exec(raw);
      if (codeMatch?.[1]) code = codeMatch[1].trim();
    }
  }

  if (!message) {
    message = raw ? collapseWhitespace(raw) : `HTTP ${status}`;
  }

  const label = code && code.toLowerCase() !== "invalid_request_error"
    ? `${cleanProvider} ${status} (${code})`
    : `${cleanProvider} ${status}`;

  return clipText(`${label}: ${message}`, maxLen);
}

/**
 * Formats any thrown error into a readable, bounded single-line message.
 * Plain errors (e.g. "overloaded") pass through unchanged; raw provider JSON strings are parsed cleanly.
 */
export function formatErrorMessage(err: unknown, maxLen = 900): string {
  const raw = err instanceof Error ? err.message : typeof err === "string" ? err : "The draft could not be built";
  const trimmed = raw.trim();
  if (!trimmed) return "The draft could not be built";

  // Match errors produced by older/raw format: "<provider> error (404): { ... }"
  const m = /^([a-z0-9_-]+)\s+error\s*\((\d{3})\)\s*:\s*([\s\S]+)$/i.exec(trimmed);
  if (m) {
    return formatProviderError(m[1], Number(m[2]), m[3], maxLen);
  }

  // Raw JSON error payload without prefix
  if (trimmed.startsWith("{") && trimmed.includes('"error"')) {
    const parsed = formatProviderError("llm", 0, trimmed, maxLen);
    return parsed.replace(/^llm 0(?: \(([^)]+)\))?:\s*/, (_, c) => (c ? `${c}: ` : ""));
  }

  return clipText(collapseWhitespace(trimmed), maxLen);
}

/** True when an error message indicates a model was deprecated, retired, or removed by its provider. */
export function isDeprecatedModelError(errorText: string | null | undefined): boolean {
  const s = String(errorText ?? "").toLowerCase();
  if (!s) return false;
  return (
    /has been deprecated|is deprecated|decommissioned|no longer available|model_not_found|model not found|does not exist or you do not have access|not found for api version|retired model|unknown model|invalid model/.test(s) ||
    (/\b404\b/.test(s) && /model|openai|anthropic|gemini|google|deepseek|xai|openrouter/.test(s))
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Model scoring & lowest-cost / maximum-capability replacement

export function blendedCostPer1M(m: Pick<GuardianModel, "input_usd_per_1m" | "output_usd_per_1m" | "unit_usd" | "unit_kind">): number {
  if (m.unit_kind && m.unit_kind !== "tokens" && m.unit_usd != null && Number(m.unit_usd) > 0) {
    return Number(m.unit_usd);
  }
  const inp = Math.max(0, Number(m.input_usd_per_1m ?? 0));
  const out = Math.max(0, Number(m.output_usd_per_1m ?? 0));
  // Weight 60% input / 40% output tokens for general HEC workloads (transcripts/drafts/RAG)
  return inp * 0.6 + out * 0.4;
}

/**
 * Extracts a comparable version score from a model ID so newer releases win ties
 * (e.g. `claude-opus-5-6` -> 5.6, `gpt-5.6-luna` -> 5.6, `gemini-4-helium` -> 4.0).
 */
export function extractModelVersion(modelId: string): number {
  const low = modelId.toLowerCase();
  const dotted = /(?:^|[^0-9])(\d+)\.(\d+)/.exec(low);
  if (dotted) return Number(dotted[1]) + Number(dotted[2]) / 100;
  const dashed = /(?:opus|sonnet|haiku|fable|gpt|gemini|grok|deepseek|r)-?(\d+)-(\d{1,2})(?:$|[^0-9])/.exec(low);
  if (dashed && Number(dashed[2]) < 20) return Number(dashed[1]) + Number(dashed[2]) / 100;
  const single = /(?:opus|sonnet|haiku|fable|gpt|gemini|grok|v)-?(\d+)(?:$|[^0-9])/.exec(low);
  if (single) return Number(single[1]);
  return 0;
}

/** Excludes specialized image/search/codex/robotics/computer-use models from general chat routing. */
export function isSpecializedNonGeneralModel(modelId: string): boolean {
  const low = modelId.toLowerCase();
  return /search-api|codex|computer-use|robotics|nano-banana|-image(?:-|$)|multi-agent|transcribe|whisper|dall-e|tts|embed|moderation/.test(low);
}

/** Infers capability requirements for a task using `TASK_REQUIREMENTS`, falling back to the old model's traits. */
export function requirementsForTask(taskKey: string, oldModel?: Partial<GuardianModel> | null): TaskRequirement {
  const known = TASK_REQUIREMENTS[taskKey.toLowerCase()];
  if (known) return known;
  const modality: GuardianModality = oldModel?.modality ?? "chat";
  if (modality === "stt") return { modality: "stt", requiredCapabilities: ["stt"] };
  if (modality === "image") return { modality: "image", requiredCapabilities: ["image_gen"] };
  const caps = new Set<string>(["text", "json"]);
  if (oldModel?.capabilities?.includes("vision")) caps.add("vision");
  if (oldModel?.capabilities?.includes("audio_in")) caps.add("audio_in");
  if (oldModel?.capabilities?.includes("video_in")) caps.add("video_in");
  if (oldModel?.capabilities?.includes("thinking")) caps.add("thinking");
  return { modality, requiredCapabilities: [...caps] };
}

export interface RankCandidatesArgs {
  taskKey: string;
  catalog: GuardianModel[];
  configuredProviders: Set<GuardianProvider>;
  oldProvider: GuardianProvider;
  oldModelId: string;
  oldModel?: Partial<GuardianModel> | null;
  excludeIds?: Set<string>;
  preferDifferentProvider?: boolean;
  /** Keep cost realistic by deprioritizing ultra-expensive $15+/1M-input "pro" variants when cheaper peers exist. */
  allowUltraExpensive?: boolean;
}

/**
 * Ranks live compatible replacement models optimizing for **maximum capability at lowest cost**:
 *   1. Hard compatibility: available, configured provider (if any), matching modality, all required capabilities.
 *   2. Capability floor: prefer models meeting or exceeding the old model's / task's quality tier.
 *   3. Ultra-expensive guard: skip $15+/1M input models when standard-priced peers exist.
 *   4. Cost optimization: lowest blended cost per 1M tokens (or unit_usd) within the qualifying tier.
 *   5. Tie-breakers: higher quality tier, newer version, same provider (or different for fallbacks), higher context.
 */
export function rankReplacementCandidates(args: RankCandidatesArgs): GuardianModel[] {
  const req = requirementsForTask(args.taskKey, args.oldModel);
  const oldKey = `${args.oldProvider}/${args.oldModelId}`.toLowerCase();
  const exclude = new Set([...(args.excludeIds ?? [])].map((s) => s.toLowerCase()));
  exclude.add(oldKey);

  const minQuality = Math.max(
    QUALITY_RANK[args.oldModel?.quality_tier ?? "standard"] ?? 2,
    QUALITY_RANK[req.preferredQuality ?? "standard"] ?? 2,
  );

  const eligible = args.catalog.filter((m) => {
    if (!m.is_available) return false;
    if (exclude.has(m.id.toLowerCase())) return false;
    if (args.configuredProviders.size > 0 && !args.configuredProviders.has(m.provider)) return false;
    if (m.modality !== req.modality) return false;
    if (req.lockedProviders && !req.lockedProviders.includes(m.provider)) return false;
    if (req.modality === "chat" && isSpecializedNonGeneralModel(m.model_id)) return false;
    for (const cap of req.requiredCapabilities) {
      if (cap === "streaming") continue;
      if (!m.capabilities.includes(cap)) return false;
    }
    return true;
  });

  if (eligible.length === 0) return [];

  // Separate reasonable-cost models from ultra-expensive ($15+/1M input) models
  const isTokenModel = (m: GuardianModel) => (m.unit_kind ?? "tokens") === "tokens";
  const hasAffordable = eligible.some((m) => !isTokenModel(m) || Number(m.input_usd_per_1m) < 15);
  const filteredCost = args.allowUltraExpensive || !hasAffordable
    ? eligible
    : eligible.filter((m) => !isTokenModel(m) || Number(m.input_usd_per_1m) < 15);

  const meetsQuality = filteredCost.filter((m) => (QUALITY_RANK[m.quality_tier ?? "high"] ?? 3) >= minQuality);
  const pool = meetsQuality.length > 0 ? meetsQuality : filteredCost;

  // Exclude models containing "-latest" floating aliases from primary ranking when concrete versions exist
  const concrete = pool.filter((m) => !/-latest$/i.test(m.model_id) && !/preview-0\d|preview-10-2025/i.test(m.model_id));
  const finalPool = concrete.length > 0 ? concrete : pool;

  const isPreview = (id: string) => /preview|exp/i.test(id) ? 1 : 0;

  return [...finalPool].sort((a, b) => {
    // 1. Prefer cross-provider when selecting a fallback
    if (args.preferDifferentProvider) {
      const aDiff = a.provider !== args.oldProvider ? 0 : 1;
      const bDiff = b.provider !== args.oldProvider ? 0 : 1;
      if (aDiff !== bDiff) return aDiff - bDiff;
    }

    // 2. Prefer stable GA releases over preview/experimental snapshots
    const prevDiff = isPreview(a.model_id) - isPreview(b.model_id);
    if (prevDiff !== 0) return prevDiff;

    // 3. Lowest blended cost (primary cost-efficiency criterion inside the qualifying quality tier!)
    const costA = blendedCostPer1M(a);
    const costB = blendedCostPer1M(b);
    if (Math.abs(costA - costB) > 0.01) {
      // If both are free/zero pricing (missing price), fall through to quality & version
      if (costA > 0 && costB > 0) return costA - costB;
      if (costA > 0) return -1;
      if (costB > 0) return 1;
    }

    // 4. Higher quality tier
    const qa = QUALITY_RANK[a.quality_tier ?? "high"] ?? 3;
    const qb = QUALITY_RANK[b.quality_tier ?? "high"] ?? 3;
    if (qa !== qb) return qb - qa;

    // 5. Newer version
    const va = extractModelVersion(a.model_id);
    const vb = extractModelVersion(b.model_id);
    if (Math.abs(va - vb) > 0.001) return vb - va;

    // 6. Same provider as old model (unless preferring different provider for fallback)
    if (!args.preferDifferentProvider) {
      const sa = a.provider === args.oldProvider ? 0 : 1;
      const sb = b.provider === args.oldProvider ? 0 : 1;
      if (sa !== sb) return sa - sb;
    }

    // 7. Faster speed tier, then larger context window
    const spDiff = (SPEED_RANK[b.speed_tier ?? "balanced"] ?? 2) - (SPEED_RANK[a.speed_tier ?? "balanced"] ?? 2);
    if (spDiff !== 0) return spDiff;
    return Number(b.context_window ?? 0) - Number(a.context_window ?? 0);
  });
}

export function pickBestReplacement(args: RankCandidatesArgs): GuardianModel | null {
  return rankReplacementCandidates(args)[0] ?? null;
}

export function pickBestFallback(args: Omit<RankCandidatesArgs, "preferDifferentProvider">): GuardianModel | null {
  return rankReplacementCandidates({ ...args, preferDifferentProvider: true })[0] ?? null;
}
