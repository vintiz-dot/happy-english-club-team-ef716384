/**
 * Pure catalog, pricing, recommendation, and auto-discovery merge engine for Admin > LLM API Control Center.
 *
 * Zero React/DOM/Supabase imports so both the app and `scripts/llmControl.test.ts` / `scripts/pgtest/llm-control.test.mjs`
 * run it directly.
 */

export type LlmProvider = "anthropic" | "openai" | "google" | "deepseek" | "xai" | "openrouter";
export type LlmMode = "off" | "instant" | "fast" | "balanced" | "deep";
export type LlmModality = "chat" | "stt" | "image";
export type LlmCapability =
  | "text"
  | "json"
  | "tools"
  | "vision"
  | "audio_in"
  | "video_in"
  | "streaming"
  | "thinking"
  | "stt"
  | "image_gen";

export type LlmTaskCategory =
  | "Vocabulary & Dictionary"
  | "Lessons & Classroom Reports"
  | "Student Work & Assessments"
  | "Interactive Learning & Assistant"
  | "Voice, Speech & Media";

export interface ProviderMeta {
  id: LlmProvider;
  name: string;
  shortName: string;
  secretName: string;
  baseUrlSecret: string;
  defaultHost: string;
  edgeIngress: string;
  gpuRegion: string;
  closestRouting: string;
  liveSyncSource: string;
}

export const LLM_PROVIDERS: ProviderMeta[] = [
  {
    id: "anthropic",
    name: "Anthropic (Claude)",
    shortName: "Anthropic",
    secretName: "ANTHROPIC_API_KEY",
    baseUrlSecret: "ANTHROPIC_API_BASE_URL",
    defaultHost: "api.anthropic.com",
    edgeIngress: "Cloudflare Singapore (SIN)",
    gpuRegion: "United States (via Cloudflare backbone)",
    closestRouting: "Cloudflare SIN edge ingress; set ANTHROPIC_API_BASE_URL or use OpenRouter for AWS Bedrock / Vertex Singapore GPUs.",
    liveSyncSource: "api.anthropic.com/v1/models",
  },
  {
    id: "openai",
    name: "OpenAI (GPT / Astra / o-series)",
    shortName: "OpenAI",
    secretName: "OPENAI_API_KEY",
    baseUrlSecret: "OPENAI_API_BASE_URL",
    defaultHost: "api.openai.com",
    edgeIngress: "Cloudflare Singapore (SIN)",
    gpuRegion: "United States (or APAC via ap.api.openai.com)",
    closestRouting: "Set OPENAI_API_BASE_URL=https://ap.api.openai.com/v1 (Enterprise APAC residency) or Azure OpenAI southeastasia (Singapore).",
    liveSyncSource: "api.openai.com/v1/models",
  },
  {
    id: "google",
    name: "Google (Gemini)",
    shortName: "Google",
    secretName: "GEMINI_API_KEY",
    baseUrlSecret: "GEMINI_API_BASE_URL",
    defaultHost: "generativelanguage.googleapis.com",
    edgeIngress: "Google Singapore Edge (SIN, ~2 ms)",
    gpuRegion: "Google APAC / Global TPU network",
    closestRouting: "Direct Google Singapore POP ingress next to Supabase ap-southeast-1; supports GEMINI_API_BASE_URL for Vertex asia-southeast1.",
    liveSyncSource: "generativelanguage.googleapis.com/v1beta/models",
  },
  {
    id: "deepseek",
    name: "DeepSeek",
    shortName: "DeepSeek",
    secretName: "DEEPSEEK_API_KEY",
    baseUrlSecret: "DEEPSEEK_API_BASE_URL",
    defaultHost: "api.deepseek.com",
    edgeIngress: "Asia-Pacific Edge (HK / SG)",
    gpuRegion: "Asia-Pacific (~30 ms from Singapore)",
    closestRouting: "Physically hosted in Asia-Pacific — closest native GPU cluster to Hanoi & Singapore.",
    liveSyncSource: "api.deepseek.com/models",
  },
  {
    id: "xai",
    name: "xAI (Grok)",
    shortName: "xAI",
    secretName: "XAI_API_KEY",
    baseUrlSecret: "XAI_API_BASE_URL",
    defaultHost: "api.x.ai",
    edgeIngress: "Cloudflare Singapore (SIN)",
    gpuRegion: "United States (us-west-1 / us-east-1)",
    closestRouting: "Set XAI_API_BASE_URL=https://us-west-1.api.x.ai/v1 for US-West keys (California trans-Pacific, ~70 ms closer than us-east-1).",
    liveSyncSource: "api.x.ai/v1/models",
  },
  {
    id: "openrouter",
    name: "OpenRouter (Multi-lab)",
    shortName: "OpenRouter",
    secretName: "OPENROUTER_API_KEY",
    baseUrlSecret: "OPENROUTER_API_BASE_URL",
    defaultHost: "openrouter.ai",
    edgeIngress: "Cloudflare Singapore (SIN)",
    gpuRegion: "Auto lowest-latency cluster (sort: latency)",
    closestRouting: "Configured with provider.sort='latency' from Singapore so Claude/Gemini/Llama automatically pick Vertex/Bedrock APAC GPUs.",
    liveSyncSource: "openrouter.ai/api/v1/models",
  },
];

export const PROVIDER_BY_ID: Record<LlmProvider, ProviderMeta> = Object.fromEntries(
  LLM_PROVIDERS.map((p) => [p.id, p]),
) as Record<LlmProvider, ProviderMeta>;

export interface ModeMeta {
  id: LlmMode;
  label: string;
  shortLabel: string;
  summary: string;
  outputTokenMultiplier: number;
}

export const LLM_MODES: ModeMeta[] = [
  {
    id: "instant",
    label: "Instant (No thinking)",
    shortLabel: "Instant",
    summary: "Thinking disabled / 0 budget, crisp low temperature. Fastest latency and lowest token spend.",
    outputTokenMultiplier: 1.0,
  },
  {
    id: "fast",
    label: "Fast (Low effort)",
    shortLabel: "Fast",
    summary: "Light reasoning / low effort. Great for real-time student turns, highlights, and quick drafts.",
    outputTokenMultiplier: 1.15,
  },
  {
    id: "balanced",
    label: "Balanced (Medium effort)",
    shortLabel: "Balanced",
    summary: "Adaptive medium reasoning. Recommended workhorse setting for structured analysis and exams.",
    outputTokenMultiplier: 1.35,
  },
  {
    id: "deep",
    label: "Deep (High thinking)",
    shortLabel: "Deep",
    summary: "Extended adaptive thinking / high reasoning effort. Maximum nuance for rubric grading & full class reports.",
    outputTokenMultiplier: 1.85,
  },
  {
    id: "off",
    label: "Off (Deterministic rules)",
    shortLabel: "Off",
    summary: "Skips this optional LLM pass and uses built-in deterministic school rules ($0 API spend).",
    outputTokenMultiplier: 0,
  },
];

export const MODE_BY_ID: Record<LlmMode, ModeMeta> = Object.fromEntries(
  LLM_MODES.map((m) => [m.id, m]),
) as Record<LlmMode, ModeMeta>;

export interface LlmCatalogModel {
  id: string;
  provider: LlmProvider;
  model_id: string;
  display_name: string;
  family: string | null;
  modality: LlmModality;
  capabilities: LlmCapability[];
  supported_modes: LlmMode[];
  input_usd_per_1m: number;
  output_usd_per_1m: number;
  cached_input_usd_per_1m?: number | null;
  unit_usd: number | null;
  unit_kind: "tokens" | "minute" | "image";
  context_window: number | null;
  max_output_tokens: number | null;
  speed_tier: "instant" | "fast" | "balanced" | "thorough";
  quality_tier: "frontier" | "high" | "standard" | "economy";
  source: "builtin" | "live_api" | "custom";
  is_available: boolean;
  last_synced_at?: string | null;
  notes?: string | null;
}

export const BUILTIN_MODELS: LlmCatalogModel[] = [
  // Anthropic
  {
    id: "anthropic/claude-opus-5-5",
    provider: "anthropic",
    model_id: "claude-opus-5-5",
    display_name: "Claude Opus 5.5",
    family: "opus",
    modality: "chat",
    capabilities: ["text", "json", "tools", "vision", "streaming", "thinking"],
    supported_modes: ["instant", "fast", "balanced", "deep"],
    input_usd_per_1m: 5.0,
    output_usd_per_1m: 25.0,
    cached_input_usd_per_1m: 0.5,
    unit_usd: null,
    unit_kind: "tokens",
    context_window: 200000,
    max_output_tokens: 32000,
    speed_tier: "thorough",
    quality_tier: "frontier",
    source: "builtin",
    is_available: true,
    notes: "Frontier reasoning & bilingual EN/VI pedagogy; adaptive thinking with effort control.",
  },
  {
    id: "anthropic/claude-sonnet-5-5",
    provider: "anthropic",
    model_id: "claude-sonnet-5-5",
    display_name: "Claude Sonnet 5.5",
    family: "sonnet",
    modality: "chat",
    capabilities: ["text", "json", "tools", "vision", "streaming", "thinking"],
    supported_modes: ["instant", "fast", "balanced", "deep"],
    input_usd_per_1m: 3.0,
    output_usd_per_1m: 15.0,
    cached_input_usd_per_1m: 0.3,
    unit_usd: null,
    unit_kind: "tokens",
    context_window: 200000,
    max_output_tokens: 32000,
    speed_tier: "balanced",
    quality_tier: "high",
    source: "builtin",
    is_available: true,
    notes: "Best all-round balance of reasoning accuracy, vision OCR, structured JSON, and cost.",
  },
  {
    id: "anthropic/claude-haiku-5-5",
    provider: "anthropic",
    model_id: "claude-haiku-5-5",
    display_name: "Claude Haiku 5.5",
    family: "haiku",
    modality: "chat",
    capabilities: ["text", "json", "tools", "vision", "streaming"],
    supported_modes: ["instant", "fast", "balanced"],
    input_usd_per_1m: 0.8,
    output_usd_per_1m: 4.0,
    cached_input_usd_per_1m: 0.08,
    unit_usd: null,
    unit_kind: "tokens",
    context_window: 200000,
    max_output_tokens: 16000,
    speed_tier: "instant",
    quality_tier: "standard",
    source: "builtin",
    is_available: true,
    notes: "Fast, natural Vietnamese & English prose for vocabulary definitions, checks, and parent notes.",
  },
  {
    id: "anthropic/claude-opus-4-6",
    provider: "anthropic",
    model_id: "claude-opus-4-6",
    display_name: "Claude Opus 4.6",
    family: "opus",
    modality: "chat",
    capabilities: ["text", "json", "tools", "vision", "streaming", "thinking"],
    supported_modes: ["fast", "balanced", "deep"],
    input_usd_per_1m: 5.0,
    output_usd_per_1m: 25.0,
    unit_usd: null,
    unit_kind: "tokens",
    context_window: 200000,
    max_output_tokens: 32000,
    speed_tier: "thorough",
    quality_tier: "frontier",
    source: "builtin",
    is_available: true,
    notes: "Previous-generation Claude Opus flagship.",
  },
  {
    id: "anthropic/claude-sonnet-4-6",
    provider: "anthropic",
    model_id: "claude-sonnet-4-6",
    display_name: "Claude Sonnet 4.6",
    family: "sonnet",
    modality: "chat",
    capabilities: ["text", "json", "tools", "vision", "streaming", "thinking"],
    supported_modes: ["instant", "fast", "balanced", "deep"],
    input_usd_per_1m: 3.0,
    output_usd_per_1m: 15.0,
    unit_usd: null,
    unit_kind: "tokens",
    context_window: 200000,
    max_output_tokens: 32000,
    speed_tier: "balanced",
    quality_tier: "high",
    source: "builtin",
    is_available: true,
    notes: "Previous-generation Claude Sonnet.",
  },
  {
    id: "anthropic/claude-haiku-4-5",
    provider: "anthropic",
    model_id: "claude-haiku-4-5",
    display_name: "Claude Haiku 4.5",
    family: "haiku",
    modality: "chat",
    capabilities: ["text", "json", "tools", "vision", "streaming"],
    supported_modes: ["instant", "fast", "balanced"],
    input_usd_per_1m: 0.8,
    output_usd_per_1m: 4.0,
    unit_usd: null,
    unit_kind: "tokens",
    context_window: 200000,
    max_output_tokens: 16000,
    speed_tier: "instant",
    quality_tier: "economy",
    source: "builtin",
    is_available: true,
    notes: "Previous-generation Claude Haiku.",
  },

  // OpenAI
  {
    id: "openai/astra",
    provider: "openai",
    model_id: "astra",
    display_name: "OpenAI Astra",
    family: "astra",
    modality: "chat",
    capabilities: ["text", "json", "tools", "vision", "streaming", "thinking"],
    supported_modes: ["instant", "fast", "balanced", "deep"],
    input_usd_per_1m: 2.5,
    output_usd_per_1m: 10.0,
    cached_input_usd_per_1m: 0.625,
    unit_usd: null,
    unit_kind: "tokens",
    context_window: 400000,
    max_output_tokens: 32768,
    speed_tier: "fast",
    quality_tier: "frontier",
    source: "builtin",
    is_available: true,
    notes: "OpenAI next-gen multimodal & structured reasoning model with tunable reasoning effort.",
  },
  {
    id: "openai/gpt-5",
    provider: "openai",
    model_id: "gpt-5",
    display_name: "GPT-5",
    family: "gpt-5",
    modality: "chat",
    capabilities: ["text", "json", "tools", "vision", "streaming", "thinking"],
    supported_modes: ["instant", "fast", "balanced", "deep"],
    input_usd_per_1m: 1.25,
    output_usd_per_1m: 10.0,
    cached_input_usd_per_1m: 0.125,
    unit_usd: null,
    unit_kind: "tokens",
    context_window: 400000,
    max_output_tokens: 32768,
    speed_tier: "balanced",
    quality_tier: "frontier",
    source: "builtin",
    is_available: true,
    notes: "OpenAI flagship reasoning & tool-use model at strong input token pricing.",
  },
  {
    id: "openai/gpt-5-mini",
    provider: "openai",
    model_id: "gpt-5-mini",
    display_name: "GPT-5 mini",
    family: "gpt-5",
    modality: "chat",
    capabilities: ["text", "json", "tools", "vision", "streaming", "thinking"],
    supported_modes: ["instant", "fast", "balanced", "deep"],
    input_usd_per_1m: 0.25,
    output_usd_per_1m: 2.0,
    cached_input_usd_per_1m: 0.025,
    unit_usd: null,
    unit_kind: "tokens",
    context_window: 400000,
    max_output_tokens: 32768,
    speed_tier: "fast",
    quality_tier: "high",
    source: "builtin",
    is_available: true,
    notes: "High-accuracy compact reasoning & vision model at low per-token cost.",
  },
  {
    id: "openai/gpt-5-nano",
    provider: "openai",
    model_id: "gpt-5-nano",
    display_name: "GPT-5 nano",
    family: "gpt-5",
    modality: "chat",
    capabilities: ["text", "json", "tools", "vision", "streaming"],
    supported_modes: ["instant", "fast"],
    input_usd_per_1m: 0.05,
    output_usd_per_1m: 0.4,
    unit_usd: null,
    unit_kind: "tokens",
    context_window: 400000,
    max_output_tokens: 16384,
    speed_tier: "instant",
    quality_tier: "economy",
    source: "builtin",
    is_available: true,
    notes: "Ultra-low-cost OpenAI nano model for simple sentence polish & dictionary lookups.",
  },
  {
    id: "openai/gpt-4.1",
    provider: "openai",
    model_id: "gpt-4.1",
    display_name: "GPT-4.1",
    family: "gpt-4.1",
    modality: "chat",
    capabilities: ["text", "json", "tools", "vision", "streaming"],
    supported_modes: ["instant", "fast", "balanced", "deep"],
    input_usd_per_1m: 2.0,
    output_usd_per_1m: 8.0,
    unit_usd: null,
    unit_kind: "tokens",
    context_window: 1000000,
    max_output_tokens: 32768,
    speed_tier: "fast",
    quality_tier: "high",
    source: "builtin",
    is_available: true,
    notes: "1M-context non-reasoning model with fast first-token latency.",
  },
  {
    id: "openai/gpt-4.1-mini",
    provider: "openai",
    model_id: "gpt-4.1-mini",
    display_name: "GPT-4.1 mini",
    family: "gpt-4.1",
    modality: "chat",
    capabilities: ["text", "json", "tools", "vision", "streaming"],
    supported_modes: ["instant", "fast", "balanced"],
    input_usd_per_1m: 0.4,
    output_usd_per_1m: 1.6,
    unit_usd: null,
    unit_kind: "tokens",
    context_window: 1000000,
    max_output_tokens: 32768,
    speed_tier: "fast",
    quality_tier: "standard",
    source: "builtin",
    is_available: true,
    notes: "Fast 1M-context multimodal model for long transcripts and worksheets.",
  },
  {
    id: "openai/gpt-4o",
    provider: "openai",
    model_id: "gpt-4o",
    display_name: "GPT-4o",
    family: "gpt-4o",
    modality: "chat",
    capabilities: ["text", "json", "tools", "vision", "streaming"],
    supported_modes: ["instant", "fast", "balanced", "deep"],
    input_usd_per_1m: 2.5,
    output_usd_per_1m: 10.0,
    unit_usd: null,
    unit_kind: "tokens",
    context_window: 128000,
    max_output_tokens: 16384,
    speed_tier: "fast",
    quality_tier: "high",
    source: "builtin",
    is_available: true,
    notes: "Proven omni model currently powering CEFR Level Defense and mono speaker labeling.",
  },
  {
    id: "openai/gpt-4o-mini",
    provider: "openai",
    model_id: "gpt-4o-mini",
    display_name: "GPT-4o mini",
    family: "gpt-4o",
    modality: "chat",
    capabilities: ["text", "json", "tools", "vision", "streaming"],
    supported_modes: ["instant", "fast", "balanced"],
    input_usd_per_1m: 0.15,
    output_usd_per_1m: 0.6,
    unit_usd: null,
    unit_kind: "tokens",
    context_window: 128000,
    max_output_tokens: 16384,
    speed_tier: "instant",
    quality_tier: "economy",
    source: "builtin",
    is_available: true,
    notes: "Fast, inexpensive multimodal model powering dictionary, dictation, work feedback & fallbacks.",
  },
  {
    id: "openai/o3",
    provider: "openai",
    model_id: "o3",
    display_name: "OpenAI o3",
    family: "reasoning",
    modality: "chat",
    capabilities: ["text", "json", "tools", "vision", "thinking"],
    supported_modes: ["fast", "balanced", "deep"],
    input_usd_per_1m: 2.0,
    output_usd_per_1m: 8.0,
    unit_usd: null,
    unit_kind: "tokens",
    context_window: 200000,
    max_output_tokens: 100000,
    speed_tier: "thorough",
    quality_tier: "frontier",
    source: "builtin",
    is_available: true,
    notes: "Deep stem/assessment reasoning model for psychometric CEFR exam items.",
  },
  {
    id: "openai/o4-mini",
    provider: "openai",
    model_id: "o4-mini",
    display_name: "OpenAI o4-mini",
    family: "reasoning",
    modality: "chat",
    capabilities: ["text", "json", "tools", "vision", "thinking"],
    supported_modes: ["instant", "fast", "balanced", "deep"],
    input_usd_per_1m: 1.1,
    output_usd_per_1m: 4.4,
    unit_usd: null,
    unit_kind: "tokens",
    context_window: 200000,
    max_output_tokens: 100000,
    speed_tier: "fast",
    quality_tier: "high",
    source: "builtin",
    is_available: true,
    notes: "Fast reasoning model well suited for rubric design and structured grading.",
  },
  {
    id: "openai/whisper-1",
    provider: "openai",
    model_id: "whisper-1",
    display_name: "Whisper v2 (Audio STT)",
    family: "whisper",
    modality: "stt",
    capabilities: ["stt"],
    supported_modes: ["balanced"],
    input_usd_per_1m: 0,
    output_usd_per_1m: 0,
    unit_usd: 0.006,
    unit_kind: "minute",
    context_window: null,
    max_output_tokens: null,
    speed_tier: "fast",
    quality_tier: "standard",
    source: "builtin",
    is_available: true,
    notes: "Segment-timestamped verbose_json speech recognition ($0.006 / minute).",
  },
  {
    id: "openai/gpt-4o-transcribe",
    provider: "openai",
    model_id: "gpt-4o-transcribe",
    display_name: "GPT-4o Transcribe",
    family: "whisper",
    modality: "stt",
    capabilities: ["stt"],
    supported_modes: ["balanced"],
    input_usd_per_1m: 0,
    output_usd_per_1m: 0,
    unit_usd: 0.006,
    unit_kind: "minute",
    context_window: null,
    max_output_tokens: null,
    speed_tier: "fast",
    quality_tier: "high",
    source: "builtin",
    is_available: true,
    notes: "Lower word-error-rate transcription on young Vietnamese ESL voices ($0.006 / minute).",
  },
  {
    id: "openai/gpt-4o-mini-transcribe",
    provider: "openai",
    model_id: "gpt-4o-mini-transcribe",
    display_name: "GPT-4o mini Transcribe",
    family: "whisper",
    modality: "stt",
    capabilities: ["stt"],
    supported_modes: ["fast", "balanced"],
    input_usd_per_1m: 0,
    output_usd_per_1m: 0,
    unit_usd: 0.003,
    unit_kind: "minute",
    context_window: null,
    max_output_tokens: null,
    speed_tier: "instant",
    quality_tier: "economy",
    source: "builtin",
    is_available: true,
    notes: "Half-price audio speech recognition ($0.003 / minute).",
  },
  {
    id: "openai/dall-e-3",
    provider: "openai",
    model_id: "dall-e-3",
    display_name: "DALL·E 3",
    family: "image",
    modality: "image",
    capabilities: ["image_gen"],
    supported_modes: ["balanced", "deep"],
    input_usd_per_1m: 0,
    output_usd_per_1m: 0,
    unit_usd: 0.04,
    unit_kind: "image",
    context_window: null,
    max_output_tokens: null,
    speed_tier: "balanced",
    quality_tier: "high",
    source: "builtin",
    is_available: true,
    notes: "1024x1024 vocabulary flashcard illustration generator ($0.04 / image).",
  },
  {
    id: "openai/gpt-image-1",
    provider: "openai",
    model_id: "gpt-image-1",
    display_name: "GPT Image 1",
    family: "image",
    modality: "image",
    capabilities: ["image_gen"],
    supported_modes: ["fast", "balanced", "deep"],
    input_usd_per_1m: 0,
    output_usd_per_1m: 0,
    unit_usd: 0.04,
    unit_kind: "image",
    context_window: null,
    max_output_tokens: null,
    speed_tier: "balanced",
    quality_tier: "frontier",
    source: "builtin",
    is_available: true,
    notes: "Native multimodal image generation model ($0.04 / image).",
  },

  // Google Gemini
  {
    id: "google/gemini-3.8-flash",
    provider: "google",
    model_id: "gemini-3.8-flash",
    display_name: "Gemini 3.8 Flash",
    family: "gemini-flash",
    modality: "chat",
    capabilities: ["text", "json", "tools", "vision", "audio_in", "video_in", "streaming", "thinking"],
    supported_modes: ["fast", "balanced", "deep"],
    input_usd_per_1m: 0.15,
    output_usd_per_1m: 0.6,
    unit_usd: null,
    unit_kind: "tokens",
    context_window: 1048576,
    max_output_tokens: 65536,
    speed_tier: "fast",
    quality_tier: "high",
    source: "builtin",
    is_available: true,
    notes: "1M-context native audio/video/vision Flash model; high quality at economy pricing.",
  },
  {
    id: "google/gemini-3.6-flash",
    provider: "google",
    model_id: "gemini-3.6-flash",
    display_name: "Gemini 3.6 Flash",
    family: "gemini-flash",
    modality: "chat",
    capabilities: ["text", "json", "tools", "vision", "audio_in", "video_in", "streaming", "thinking"],
    supported_modes: ["instant", "fast", "balanced", "deep"],
    input_usd_per_1m: 0.12,
    output_usd_per_1m: 0.5,
    unit_usd: null,
    unit_kind: "tokens",
    context_window: 1048576,
    max_output_tokens: 65536,
    speed_tier: "instant",
    quality_tier: "high",
    source: "builtin",
    is_available: true,
    notes: "Supports minimal thinking level for sub-2s classroom voice point commands.",
  },
  {
    id: "google/gemini-4-argon",
    provider: "google",
    model_id: "gemini-4-argon",
    display_name: "Gemini 4 Argon",
    family: "gemini-pro",
    modality: "chat",
    capabilities: ["text", "json", "tools", "vision", "audio_in", "video_in", "streaming", "thinking"],
    supported_modes: ["fast", "balanced", "deep"],
    input_usd_per_1m: 1.25,
    output_usd_per_1m: 5.0,
    unit_usd: null,
    unit_kind: "tokens",
    context_window: 2097152,
    max_output_tokens: 65536,
    speed_tier: "balanced",
    quality_tier: "frontier",
    source: "builtin",
    is_available: true,
    notes: "Frontier 2M-context multimodal Gemini model for full-lesson and long-video understanding.",
  },
  {
    id: "google/gemini-3-pro",
    provider: "google",
    model_id: "gemini-3-pro",
    display_name: "Gemini 3 Pro",
    family: "gemini-pro",
    modality: "chat",
    capabilities: ["text", "json", "tools", "vision", "audio_in", "video_in", "streaming", "thinking"],
    supported_modes: ["fast", "balanced", "deep"],
    input_usd_per_1m: 1.25,
    output_usd_per_1m: 5.0,
    unit_usd: null,
    unit_kind: "tokens",
    context_window: 2097152,
    max_output_tokens: 65536,
    speed_tier: "balanced",
    quality_tier: "frontier",
    source: "builtin",
    is_available: true,
    notes: "2M-context multimodal Pro reasoning model.",
  },
  {
    id: "google/gemini-2.5-pro",
    provider: "google",
    model_id: "gemini-2.5-pro",
    display_name: "Gemini 2.5 Pro",
    family: "gemini-pro",
    modality: "chat",
    capabilities: ["text", "json", "tools", "vision", "audio_in", "video_in", "streaming", "thinking"],
    supported_modes: ["fast", "balanced", "deep"],
    input_usd_per_1m: 1.25,
    output_usd_per_1m: 10.0,
    unit_usd: null,
    unit_kind: "tokens",
    context_window: 1048576,
    max_output_tokens: 65536,
    speed_tier: "thorough",
    quality_tier: "high",
    source: "builtin",
    is_available: true,
    notes: "1M-context multimodal Pro model.",
  },
  {
    id: "google/gemini-2.5-flash",
    provider: "google",
    model_id: "gemini-2.5-flash",
    display_name: "Gemini 2.5 Flash",
    family: "gemini-flash",
    modality: "chat",
    capabilities: ["text", "json", "tools", "vision", "audio_in", "video_in", "streaming", "thinking"],
    supported_modes: ["instant", "fast", "balanced", "deep"],
    input_usd_per_1m: 0.15,
    output_usd_per_1m: 0.6,
    unit_usd: null,
    unit_kind: "tokens",
    context_window: 1048576,
    max_output_tokens: 65536,
    speed_tier: "fast",
    quality_tier: "standard",
    source: "builtin",
    is_available: true,
    notes: "Supports zero-budget thinking (instant mode).",
  },
  {
    id: "google/gemini-3.5-flash-lite",
    provider: "google",
    model_id: "gemini-3.5-flash-lite",
    display_name: "Gemini 3.5 Flash-Lite",
    family: "gemini-flash",
    modality: "chat",
    capabilities: ["text", "json", "tools", "vision", "audio_in", "streaming", "thinking"],
    supported_modes: ["instant", "fast", "balanced"],
    input_usd_per_1m: 0.075,
    output_usd_per_1m: 0.3,
    unit_usd: null,
    unit_kind: "tokens",
    context_window: 1048576,
    max_output_tokens: 32768,
    speed_tier: "instant",
    quality_tier: "economy",
    source: "builtin",
    is_available: true,
    notes: "Ultra-fast minimal-thinking Flash-Lite model used by Pinky classroom voice planner.",
  },
  {
    id: "google/gemini-2.5-flash-lite",
    provider: "google",
    model_id: "gemini-2.5-flash-lite",
    display_name: "Gemini 2.5 Flash-Lite",
    family: "gemini-flash",
    modality: "chat",
    capabilities: ["text", "json", "tools", "vision", "audio_in", "streaming"],
    supported_modes: ["instant", "fast"],
    input_usd_per_1m: 0.075,
    output_usd_per_1m: 0.3,
    unit_usd: null,
    unit_kind: "tokens",
    context_window: 1048576,
    max_output_tokens: 32768,
    speed_tier: "instant",
    quality_tier: "economy",
    source: "builtin",
    is_available: true,
    notes: "Ultra-low-cost Flash-Lite model.",
  },

  // DeepSeek
  {
    id: "deepseek/deepseek-chat",
    provider: "deepseek",
    model_id: "deepseek-chat",
    display_name: "DeepSeek V3 (Chat)",
    family: "deepseek",
    modality: "chat",
    capabilities: ["text", "json", "tools", "streaming"],
    supported_modes: ["instant", "fast", "balanced"],
    input_usd_per_1m: 0.27,
    output_usd_per_1m: 1.1,
    unit_usd: null,
    unit_kind: "tokens",
    context_window: 128000,
    max_output_tokens: 8192,
    speed_tier: "fast",
    quality_tier: "high",
    source: "builtin",
    is_available: true,
    notes: "High-value text & JSON generation model.",
  },
  {
    id: "deepseek/deepseek-reasoner",
    provider: "deepseek",
    model_id: "deepseek-reasoner",
    display_name: "DeepSeek R1 (Reasoner)",
    family: "deepseek",
    modality: "chat",
    capabilities: ["text", "json", "thinking"],
    supported_modes: ["balanced", "deep"],
    input_usd_per_1m: 0.55,
    output_usd_per_1m: 2.19,
    unit_usd: null,
    unit_kind: "tokens",
    context_window: 128000,
    max_output_tokens: 32768,
    speed_tier: "thorough",
    quality_tier: "frontier",
    source: "builtin",
    is_available: true,
    notes: "Deep reasoning model at a fraction of Western flagship pricing.",
  },

  // xAI Grok
  {
    id: "xai/grok-4",
    provider: "xai",
    model_id: "grok-4",
    display_name: "Grok 4",
    family: "grok",
    modality: "chat",
    capabilities: ["text", "json", "tools", "vision", "streaming", "thinking"],
    supported_modes: ["fast", "balanced", "deep"],
    input_usd_per_1m: 3.0,
    output_usd_per_1m: 15.0,
    unit_usd: null,
    unit_kind: "tokens",
    context_window: 256000,
    max_output_tokens: 32768,
    speed_tier: "balanced",
    quality_tier: "frontier",
    source: "builtin",
    is_available: true,
    notes: "xAI flagship multimodal reasoning model.",
  },
  {
    id: "xai/grok-3-mini",
    provider: "xai",
    model_id: "grok-3-mini",
    display_name: "Grok 3 Mini",
    family: "grok",
    modality: "chat",
    capabilities: ["text", "json", "tools", "streaming", "thinking"],
    supported_modes: ["instant", "fast", "balanced", "deep"],
    input_usd_per_1m: 0.3,
    output_usd_per_1m: 0.5,
    unit_usd: null,
    unit_kind: "tokens",
    context_window: 131072,
    max_output_tokens: 16384,
    speed_tier: "fast",
    quality_tier: "high",
    source: "builtin",
    is_available: true,
    notes: "Fast, low-cost reasoning model from xAI.",
  },
];

export interface TaskRecommendation {
  badge: "Recommended" | "Best value" | "Max quality" | "Fastest";
  provider: LlmProvider;
  modelId: string;
  mode: LlmMode;
  why: string;
}

export interface TaskWorkloadProfile {
  avgInputTokens: number;
  avgOutputTokens: number;
  avgAudioSeconds?: number;
  avgImages?: number;
  estMonthlyCalls: number;
}

export interface LlmTaskDefinition {
  taskKey: string;
  functionName: string;
  title: string;
  category: LlmTaskCategory;
  description: string;
  modality: LlmModality;
  requiredCapabilities: LlmCapability[];
  allowedModes: LlmMode[];
  defaultProvider: LlmProvider;
  defaultModelId: string;
  defaultMode: LlmMode;
  defaultFallbackProvider: LlmProvider | null;
  defaultFallbackModelId: string | null;
  /** Some hardware/protocol-bound endpoints only support specific providers (e.g. Gemini Files API video upload or OpenAI /audio/transcriptions). */
  lockedProviders?: LlmProvider[];
  workload: TaskWorkloadProfile;
  recommendations: TaskRecommendation[];
  autoDiscovered?: boolean;
  gateLimit?: number | null;
  gateWindowSec?: number | null;
}

export const BUILTIN_LLM_TASKS: LlmTaskDefinition[] = [
  // ── 1. Vocabulary & Dictionary ────────────────────────────────────────
  {
    taskKey: "word-enrichment",
    functionName: "word-enrichment",
    title: "Vocabulary Word Enrichment",
    category: "Vocabulary & Dictionary",
    description: "Builds cached CEFR-calibrated EN+VI definitions, word forms, synonyms, antonyms, and 3 Vietnamese-explained usage examples per word.",
    modality: "chat",
    requiredCapabilities: ["text", "json"],
    allowedModes: ["instant", "fast", "balanced", "deep"],
    defaultProvider: "anthropic",
    defaultModelId: "claude-haiku-5-5",
    defaultMode: "instant",
    defaultFallbackProvider: "openai",
    defaultFallbackModelId: "gpt-4o-mini",
    workload: { avgInputTokens: 650, avgOutputTokens: 950, estMonthlyCalls: 1800 },
    recommendations: [
      { badge: "Recommended", provider: "anthropic", modelId: "claude-haiku-5-5", mode: "instant", why: "Natural Vietnamese phrasing & strict JSON schema adherence at ~$0.004/word (cached school-wide)." },
      { badge: "Best value", provider: "openai", modelId: "gpt-5-mini", mode: "instant", why: "Cuts enrichment spend by ~50% while keeping high CEFR vocabulary calibration." },
      { badge: "Max quality", provider: "anthropic", modelId: "claude-sonnet-5-5", mode: "fast", why: "Richer Hanoi-contextualized example sentences for B2/C1 idioms." },
    ],
  },
  {
    taskKey: "save-word",
    functionName: "save-word",
    title: "Student Word Bank Sentence & Level Check",
    category: "Vocabulary & Dictionary",
    description: "Validates that a student's own example sentences use the word with its real meaning and checks CEFR band fit before awarding points.",
    modality: "chat",
    requiredCapabilities: ["text", "json"],
    allowedModes: ["instant", "fast", "balanced"],
    defaultProvider: "anthropic",
    defaultModelId: "claude-haiku-5-5",
    defaultMode: "instant",
    defaultFallbackProvider: null,
    defaultFallbackModelId: null,
    workload: { avgInputTokens: 380, avgOutputTokens: 160, estMonthlyCalls: 3200 },
    recommendations: [
      { badge: "Recommended", provider: "anthropic", modelId: "claude-haiku-5-5", mode: "instant", why: "Sub-second feedback while the student waits on the Save button." },
      { badge: "Best value", provider: "google", modelId: "gemini-3.6-flash", mode: "instant", why: "5x lower cost per check with minimal latency." },
      { badge: "Max quality", provider: "openai", modelId: "astra", mode: "fast", why: "Catches subtle collocation & sense mismatches on polysemous words." },
    ],
  },
  {
    taskKey: "smart-dictionary",
    functionName: "smart-dictionary",
    title: "Smart ESL Dictionary Lookup",
    category: "Vocabulary & Dictionary",
    description: "Live grade- and CEFR-constrained bilingual dictionary lookup with controlled headword ceiling and IPA phonetics.",
    modality: "chat",
    requiredCapabilities: ["text", "json"],
    allowedModes: ["instant", "fast", "balanced"],
    defaultProvider: "openai",
    defaultModelId: "gpt-4o-mini",
    defaultMode: "instant",
    defaultFallbackProvider: null,
    defaultFallbackModelId: null,
    workload: { avgInputTokens: 520, avgOutputTokens: 280, estMonthlyCalls: 2500 },
    recommendations: [
      { badge: "Recommended", provider: "openai", modelId: "gpt-4o-mini", mode: "instant", why: "Very fast (~0.7s) and costs under $0.65 per 2,500 lookups." },
      { badge: "Best value", provider: "openai", modelId: "gpt-5-nano", mode: "instant", why: "Ultra-cheap instant JSON lookups at ~$0.25/month." },
      { badge: "Max quality", provider: "anthropic", modelId: "claude-haiku-5-5", mode: "instant", why: "Warmer Vietnamese translations and stricter A1/A2 vocabulary simplification." },
    ],
  },
  {
    taskKey: "smart-dictation",
    functionName: "smart-dictation",
    title: "Smart Dictation Speech Polish",
    category: "Vocabulary & Dictionary",
    description: "Polishes spoken 'Viet-glish' phonetic misrecognitions and A1/A2 grammar for young learners dictating sentences.",
    modality: "chat",
    requiredCapabilities: ["text"],
    allowedModes: ["instant", "fast", "balanced"],
    defaultProvider: "openai",
    defaultModelId: "gpt-4o-mini",
    defaultMode: "instant",
    defaultFallbackProvider: null,
    defaultFallbackModelId: null,
    workload: { avgInputTokens: 180, avgOutputTokens: 60, estMonthlyCalls: 2000 },
    recommendations: [
      { badge: "Recommended", provider: "openai", modelId: "gpt-4o-mini", mode: "instant", why: "Near-instant turnaround (<500 ms) at pennies per month." },
      { badge: "Fastest", provider: "google", modelId: "gemini-2.5-flash-lite", mode: "instant", why: "Lowest latency and cost for single-sentence text cleanup." },
      { badge: "Max quality", provider: "anthropic", modelId: "claude-haiku-5-5", mode: "instant", why: "Preserves child's intended voice without over-rewriting." },
    ],
  },
  {
    taskKey: "ocr-vocab-scan",
    functionName: "ocr-vocab-scan",
    title: "Handwritten Vocabulary Notebook Scan",
    category: "Vocabulary & Dictionary",
    description: "Reads photographed handwritten English/Vietnamese student notebook pages alongside Google Vision OCR hints into teacher review drafts.",
    modality: "chat",
    requiredCapabilities: ["text", "json", "vision"],
    allowedModes: ["fast", "balanced", "deep"],
    defaultProvider: "anthropic",
    defaultModelId: "claude-opus-5-5",
    defaultMode: "balanced",
    defaultFallbackProvider: "openai",
    defaultFallbackModelId: "gpt-4o-mini",
    workload: { avgInputTokens: 2800, avgOutputTokens: 1400, estMonthlyCalls: 350 },
    recommendations: [
      { badge: "Recommended", provider: "anthropic", modelId: "claude-sonnet-5-5", mode: "balanced", why: "Matches Opus handwriting accuracy on mixed EN/VI notebooks while saving ~40% per page." },
      { badge: "Best value", provider: "google", modelId: "gemini-3.8-flash", mode: "balanced", why: "Strong document/handwriting vision at >90% lower token cost." },
      { badge: "Max quality", provider: "anthropic", modelId: "claude-opus-5-5", mode: "balanced", why: "Best recovery on split-up or messy young children's handwriting." },
    ],
  },

  // ── 2. Lessons & Classroom Reports ────────────────────────────────────
  {
    taskKey: "lesson-report-draft",
    functionName: "lesson-report-draft",
    title: "Lesson Report & Review Quiz Draft",
    category: "Lessons & Classroom Reports",
    description: "Synthesizes the full bilingual EN/VI class report, learning gaps, and level-calibrated review quiz from lesson transcripts, board photos, and attendance.",
    modality: "chat",
    requiredCapabilities: ["text", "json", "vision"],
    allowedModes: ["fast", "balanced", "deep"],
    defaultProvider: "anthropic",
    defaultModelId: "claude-opus-5-5",
    defaultMode: "fast",
    defaultFallbackProvider: null,
    defaultFallbackModelId: null,
    workload: { avgInputTokens: 14000, avgOutputTokens: 5200, estMonthlyCalls: 260 },
    recommendations: [
      { badge: "Recommended", provider: "anthropic", modelId: "claude-opus-5-5", mode: "fast", why: "Matches production low-effort default (~55 s, safely inside the 150 s edge limit). Deep/high effort on Opus 5.5 can time out." },
      { badge: "Best value", provider: "anthropic", modelId: "claude-sonnet-5-5", mode: "balanced", why: "Cuts per-lesson report cost by ~45% with faster completion well inside edge timeouts." },
      { badge: "Max quality", provider: "openai", modelId: "gpt-5", mode: "deep", why: "Strong alternative flagship when testing OpenAI structured quiz generation." },
    ],
  },
  {
    taskKey: "lesson-report-draft:children",
    functionName: "lesson-report-draft",
    title: "Lesson Report Per-Child Speaking Lines",
    category: "Lessons & Classroom Reports",
    description: "Second parallel pass quoting each present student's verified Lark-mic classroom utterances and individualized next-lesson focus.",
    modality: "chat",
    requiredCapabilities: ["text", "json"],
    allowedModes: ["off", "fast", "balanced", "deep"],
    defaultProvider: "anthropic",
    defaultModelId: "claude-opus-5-5",
    defaultMode: "balanced",
    defaultFallbackProvider: null,
    defaultFallbackModelId: null,
    workload: { avgInputTokens: 4500, avgOutputTokens: 1600, estMonthlyCalls: 520 },
    recommendations: [
      { badge: "Recommended", provider: "anthropic", modelId: "claude-sonnet-5-5", mode: "balanced", why: "Built-in 'light' tier: quotes verbatim lines reliably, finishes faster in parallel batches, and saves ~40%." },
      { badge: "Best value", provider: "openai", modelId: "gpt-5-mini", mode: "fast", why: "Strict line-index quoting at ~88% lower cost per class." },
      { badge: "Max quality", provider: "anthropic", modelId: "claude-opus-5-5", mode: "balanced", why: "Most nuanced bilingual EN/VI praise tied to student quotes." },
    ],
  },
  {
    taskKey: "lesson-highlights-judge",
    functionName: "lesson-highlights-judge",
    title: "Lesson Highlights Quote Judge",
    category: "Lessons & Classroom Reports",
    description: "Evaluates starred & transcribed speaking moments after class to draft verbatim student quote cards for teachers and the reception TV.",
    modality: "chat",
    requiredCapabilities: ["text", "json"],
    allowedModes: ["instant", "fast", "balanced", "deep"],
    defaultProvider: "anthropic",
    defaultModelId: "claude-sonnet-5-5",
    defaultMode: "fast",
    defaultFallbackProvider: null,
    defaultFallbackModelId: null,
    workload: { avgInputTokens: 5200, avgOutputTokens: 2100, estMonthlyCalls: 260 },
    recommendations: [
      { badge: "Recommended", provider: "anthropic", modelId: "claude-sonnet-5-5", mode: "fast", why: "Proven span accuracy and natural Vietnamese translations at low thinking effort." },
      { badge: "Best value", provider: "anthropic", modelId: "claude-haiku-5-5", mode: "fast", why: "73% cheaper for routine lessons while preserving strict JSON span indices." },
      { badge: "Max quality", provider: "openai", modelId: "astra", mode: "balanced", why: "High precision when filtering chorus/reading-aloud vs spontaneous student ideas." },
    ],
  },
  {
    taskKey: "analyze-transcript:report",
    functionName: "analyze-transcript",
    title: "Transcript Pedagogical Analysis",
    category: "Lessons & Classroom Reports",
    description: "Analyzes pasted or uploaded mono classroom transcripts for topic coverage, teacher talk ratio, and class-wide engagement.",
    modality: "chat",
    requiredCapabilities: ["text", "json"],
    allowedModes: ["fast", "balanced", "deep"],
    defaultProvider: "anthropic",
    defaultModelId: "claude-sonnet-5-5",
    defaultMode: "balanced",
    defaultFallbackProvider: "openai",
    defaultFallbackModelId: "gpt-4o",
    workload: { avgInputTokens: 9500, avgOutputTokens: 2200, estMonthlyCalls: 120 },
    recommendations: [
      { badge: "Recommended", provider: "anthropic", modelId: "claude-sonnet-5-5", mode: "balanced", why: "Owner's chosen primary model with automatic GPT-4o fallback." },
      { badge: "Best value", provider: "google", modelId: "gemini-3.8-flash", mode: "balanced", why: "Handles 100k+ char transcripts effortlessly in one window at ~95% lower cost." },
      { badge: "Max quality", provider: "openai", modelId: "gpt-5", mode: "balanced", why: "Deep curriculum coverage mapping across long transcripts." },
    ],
  },
  {
    taskKey: "analyze-transcript:diarize",
    functionName: "analyze-transcript",
    title: "Transcript Speaker Turns & Student Mining",
    category: "Lessons & Classroom Reports",
    description: "Parallel chunk diarization, per-student CEFR/error extraction, and participation point mining on transcripts.",
    modality: "chat",
    requiredCapabilities: ["text", "json"],
    allowedModes: ["instant", "fast", "balanced"],
    defaultProvider: "anthropic",
    defaultModelId: "claude-sonnet-5-5",
    defaultMode: "fast",
    defaultFallbackProvider: "openai",
    defaultFallbackModelId: "gpt-4o-mini",
    workload: { avgInputTokens: 3600, avgOutputTokens: 1800, estMonthlyCalls: 480 },
    recommendations: [
      { badge: "Recommended", provider: "openai", modelId: "gpt-5-mini", mode: "fast", why: "Runs 10+ parallel chunks rapidly without hitting edge wall-clock limits and cuts cost by ~85%." },
      { badge: "Best value", provider: "google", modelId: "gemini-3.8-flash", mode: "fast", why: "Fastest parallel chunk throughput at minimal cost." },
      { badge: "Max quality", provider: "anthropic", modelId: "claude-sonnet-5-5", mode: "fast", why: "Strong name call-out speaker attribution." },
    ],
  },
  {
    taskKey: "transcribe-lesson-audio:stt",
    functionName: "transcribe-lesson-audio",
    title: "Classroom Audio Speech-to-Text",
    category: "Voice, Speech & Media",
    description: "Transcribes uploaded mono classroom recordings into timestamped segments primed with class roster and lesson vocabulary.",
    modality: "stt",
    requiredCapabilities: ["stt"],
    allowedModes: ["balanced"],
    defaultProvider: "openai",
    defaultModelId: "whisper-1",
    defaultMode: "balanced",
    defaultFallbackProvider: null,
    defaultFallbackModelId: null,
    lockedProviders: ["openai"],
    workload: { avgInputTokens: 0, avgOutputTokens: 0, avgAudioSeconds: 2700, estMonthlyCalls: 60 },
    recommendations: [
      { badge: "Recommended", provider: "openai", modelId: "whisper-1", mode: "balanced", why: "Required when segment-level verbose_json timestamps are needed downstream ($0.27 / 45-min class)." },
      { badge: "Max quality", provider: "openai", modelId: "gpt-4o-transcribe", mode: "balanced", why: "Higher accuracy on noisy room audio when full-text output suffices." },
      { badge: "Best value", provider: "openai", modelId: "gpt-4o-mini-transcribe", mode: "balanced", why: "50% lower per-minute audio cost ($0.003/min)." },
    ],
  },
  {
    taskKey: "transcribe-lesson-audio:label",
    functionName: "transcribe-lesson-audio",
    title: "Mono Recording Speaker Attribution",
    category: "Lessons & Classroom Reports",
    description: "Attributes batches of 120 timestamped audio segments to Teacher or named students using name call-out priors.",
    modality: "chat",
    requiredCapabilities: ["text", "json"],
    allowedModes: ["instant", "fast", "balanced"],
    defaultProvider: "openai",
    defaultModelId: "gpt-4o",
    defaultMode: "fast",
    defaultFallbackProvider: null,
    defaultFallbackModelId: null,
    workload: { avgInputTokens: 3200, avgOutputTokens: 1100, estMonthlyCalls: 360 },
    recommendations: [
      { badge: "Recommended", provider: "openai", modelId: "gpt-4o", mode: "fast", why: "High speaker-turn precision in parallel 8-batch waves." },
      { badge: "Best value", provider: "openai", modelId: "gpt-5-mini", mode: "fast", why: "Matches GPT-4o speaker attribution at ~80% lower cost." },
      { badge: "Max quality", provider: "anthropic", modelId: "claude-sonnet-5-5", mode: "fast", why: "Strong conversational turn-continuity inference." },
    ],
  },

  // ── 3. Student Work, Video Homework & Assessments ─────────────────────
  {
    taskKey: "generate-work-feedback",
    functionName: "generate-work-feedback",
    title: "Student Worksheet Photo Feedback",
    category: "Student Work & Assessments",
    description: "Reads the actual photo of a child's physical worksheet + OCR text + living learning profile to pre-fill warm teacher review notes.",
    modality: "chat",
    requiredCapabilities: ["text", "json", "vision"],
    allowedModes: ["instant", "fast", "balanced"],
    defaultProvider: "openai",
    defaultModelId: "gpt-4o-mini",
    defaultMode: "fast",
    defaultFallbackProvider: null,
    defaultFallbackModelId: null,
    workload: { avgInputTokens: 1800, avgOutputTokens: 320, estMonthlyCalls: 900 },
    recommendations: [
      { badge: "Recommended", provider: "openai", modelId: "gpt-5-mini", mode: "fast", why: "Sharper visual reading of handwritten answers & drawings while staying under $1/month." },
      { badge: "Best value", provider: "openai", modelId: "gpt-4o-mini", mode: "fast", why: "Proven fast auto-drafting as cards scroll into Smart Upload view." },
      { badge: "Max quality", provider: "anthropic", modelId: "claude-sonnet-5-5", mode: "fast", why: "Most specific, teacher-like pedagogical praise grounded in page details." },
    ],
  },
  {
    taskKey: "refresh-student-profile",
    functionName: "refresh-student-profile",
    title: "Living Student Learning Profile",
    category: "Student Work & Assessments",
    description: "Incrementally merges newly approved work, vocabulary, speaking shares, and error logs into a student's 400-word living learning profile.",
    modality: "chat",
    requiredCapabilities: ["text", "json"],
    allowedModes: ["instant", "fast", "balanced"],
    defaultProvider: "openai",
    defaultModelId: "gpt-4o-mini",
    defaultMode: "fast",
    defaultFallbackProvider: null,
    defaultFallbackModelId: null,
    workload: { avgInputTokens: 2100, avgOutputTokens: 650, estMonthlyCalls: 1100 },
    recommendations: [
      { badge: "Recommended", provider: "openai", modelId: "gpt-4o-mini", mode: "fast", why: "Called frequently in background after approvals; costs <$0.80/month for 1,100 updates." },
      { badge: "Best value", provider: "google", modelId: "gemini-3.8-flash", mode: "fast", why: "Clean longitudinal synthesis at minimal token cost." },
      { badge: "Max quality", provider: "openai", modelId: "gpt-5-mini", mode: "balanced", why: "Better retention of long-term resolved vs persistent grammar struggles." },
    ],
  },
  {
    taskKey: "generate-student-report",
    functionName: "generate-student-report",
    title: "Periodic Student Progress Report (Family Copy)",
    category: "Student Work & Assessments",
    description: "Drafts comprehensive bilingual EN/VI term progress reports and staff-reviewed CEFR level assessments from multi-month student evidence.",
    modality: "chat",
    requiredCapabilities: ["text", "json"],
    allowedModes: ["balanced", "deep"],
    defaultProvider: "anthropic",
    defaultModelId: "claude-opus-5-5",
    defaultMode: "balanced",
    defaultFallbackProvider: "openai",
    defaultFallbackModelId: "gpt-4o-mini",
    workload: { avgInputTokens: 6500, avgOutputTokens: 3200, estMonthlyCalls: 180 },
    recommendations: [
      { badge: "Recommended", provider: "anthropic", modelId: "claude-opus-5-5", mode: "balanced", why: "High-stakes family report; Opus writes warm, non-generic Vietnamese & accurate evidence citations." },
      { badge: "Best value", provider: "anthropic", modelId: "claude-sonnet-5-5", mode: "balanced", why: "40% lower cost with nearly indistinguishable prose quality." },
      { badge: "Max quality", provider: "openai", modelId: "gpt-5", mode: "deep", why: "Strong alternative flagship for detailed multi-month evidence synthesis." },
    ],
  },
  {
    taskKey: "video-rubric",
    functionName: "video-rubric",
    title: "Video Homework Rubric Designer",
    category: "Student Work & Assessments",
    description: "Generates weighted grading criteria, target vocabulary/grammar lists, and kid-friendly summaries when a teacher creates a video assignment.",
    modality: "chat",
    requiredCapabilities: ["text", "json"],
    allowedModes: ["fast", "balanced", "deep"],
    defaultProvider: "anthropic",
    defaultModelId: "claude-opus-5-5",
    defaultMode: "balanced",
    defaultFallbackProvider: null,
    defaultFallbackModelId: null,
    workload: { avgInputTokens: 1400, avgOutputTokens: 1100, estMonthlyCalls: 90 },
    recommendations: [
      { badge: "Recommended", provider: "anthropic", modelId: "claude-sonnet-5-5", mode: "balanced", why: "Low volume task; Sonnet drafts clean age-appropriate rubrics 2x faster than Opus." },
      { badge: "Best value", provider: "openai", modelId: "o4-mini", mode: "balanced", why: "Crisp criterion weights and target grammar extraction at ~80% lower cost." },
      { badge: "Max quality", provider: "anthropic", modelId: "claude-opus-5-5", mode: "balanced", why: "Best age-calibrated expectations for grades 1–8." },
    ],
  },
  {
    taskKey: "analyze-video-submission:stt",
    functionName: "analyze-video-submission",
    title: "Video Homework Speech-to-Text",
    category: "Voice, Speech & Media",
    description: "Transcribes student homework videos (<25 MB) word-for-word, keeping learner grammar mistakes intact for fair teacher marking.",
    modality: "stt",
    requiredCapabilities: ["stt"],
    allowedModes: ["balanced"],
    defaultProvider: "openai",
    defaultModelId: "whisper-1",
    defaultMode: "balanced",
    defaultFallbackProvider: null,
    defaultFallbackModelId: null,
    lockedProviders: ["openai"],
    workload: { avgInputTokens: 0, avgOutputTokens: 0, avgAudioSeconds: 120, estMonthlyCalls: 450 },
    recommendations: [
      { badge: "Recommended", provider: "openai", modelId: "whisper-1", mode: "balanced", why: "Provides exact segment timestamps (`verbose_json`) quoted in rubric evidence (~$0.012/video)." },
      { badge: "Best value", provider: "openai", modelId: "gpt-4o-mini-transcribe", mode: "balanced", why: "Half-cost transcription when segment timestamps are not needed." },
    ],
  },
  {
    taskKey: "analyze-video-submission:watch",
    functionName: "analyze-video-submission",
    title: "Video Homework Multimodal Watcher",
    category: "Voice, Speech & Media",
    description: "Uploads student video to Gemini Files API to observe visual props, eye contact, script-reading concerns, and fallback >25 MB transcription.",
    modality: "chat",
    requiredCapabilities: ["json", "video_in"],
    allowedModes: ["off", "fast", "balanced", "deep"],
    defaultProvider: "google",
    defaultModelId: "gemini-3.8-flash",
    defaultMode: "balanced",
    defaultFallbackProvider: null,
    defaultFallbackModelId: null,
    lockedProviders: ["google"],
    workload: { avgInputTokens: 18000, avgOutputTokens: 650, estMonthlyCalls: 450 },
    recommendations: [
      { badge: "Recommended", provider: "google", modelId: "gemini-3.8-flash", mode: "balanced", why: "Native video watcher at ~$0.003 per 2-minute student vlog." },
      { badge: "Max quality", provider: "google", modelId: "gemini-4-argon", mode: "balanced", why: "Highest visual & Vietnamese/English audio transcription fidelity on >25 MB phone videos." },
      { badge: "Best value", provider: "google", modelId: "gemini-3.6-flash", mode: "fast", why: "Lowest cost & fastest video pass." },
    ],
  },
  {
    taskKey: "analyze-video-submission:judge",
    functionName: "analyze-video-submission",
    title: "Video Homework Rubric Scorer",
    category: "Student Work & Assessments",
    description: "Scores each rubric criterion 0–4 with timestamped quotes, Azure pronunciation cues, simple English child note, and Vietnamese parent note.",
    modality: "chat",
    requiredCapabilities: ["text", "json", "vision"],
    allowedModes: ["fast", "balanced", "deep"],
    defaultProvider: "anthropic",
    defaultModelId: "claude-opus-5-5",
    defaultMode: "deep",
    defaultFallbackProvider: null,
    defaultFallbackModelId: null,
    workload: { avgInputTokens: 4200, avgOutputTokens: 1600, estMonthlyCalls: 450 },
    recommendations: [
      { badge: "Recommended", provider: "anthropic", modelId: "claude-sonnet-5-5", mode: "balanced", why: "Saves ~$12/month vs Opus while keeping warm EN/VI feedback and strict timestamp quoting." },
      { badge: "Max quality", provider: "anthropic", modelId: "claude-opus-5-5", mode: "deep", why: "Maximum grading fairness & nuance on young learners' spoken English." },
      { badge: "Best value", provider: "openai", modelId: "astra", mode: "balanced", why: "Strong structured rubric scoring at half of Opus token cost." },
    ],
  },
  {
    taskKey: "cefr-defense",
    functionName: "cefr-defense",
    title: "Defend My Level (CEFR Exam & Grading)",
    category: "Student Work & Assessments",
    description: "Generates adaptive CEFR placement/defense test stages and grades student writing & speaking submissions against Cambridge/CEFR descriptors.",
    modality: "chat",
    requiredCapabilities: ["text", "json"],
    allowedModes: ["fast", "balanced", "deep"],
    defaultProvider: "openai",
    defaultModelId: "gpt-4o",
    defaultMode: "balanced",
    defaultFallbackProvider: null,
    defaultFallbackModelId: null,
    workload: { avgInputTokens: 3100, avgOutputTokens: 1500, estMonthlyCalls: 300 },
    recommendations: [
      { badge: "Recommended", provider: "openai", modelId: "gpt-5", mode: "balanced", why: "Superior distractor quality & stricter CEFR boundary discrimination at lower input cost than GPT-4o." },
      { badge: "Max quality", provider: "anthropic", modelId: "claude-opus-5-5", mode: "deep", why: "Gold-standard writing & speaking descriptor evaluation." },
      { badge: "Best value", provider: "openai", modelId: "o4-mini", mode: "balanced", why: "Reasoning-backed MCQ and rubric grading at ~55% lower cost than GPT-4o." },
    ],
  },

  // ── 4. Interactive Learning, Assistant & Operations ───────────────────
  {
    taskKey: "teach-pip:turn",
    functionName: "teach-pip",
    title: "Teach Pip Live Socratic Question",
    category: "Interactive Learning & Assistant",
    description: "Real-time voice conversation where Pip (a curious 7-year-old bird) asks one short follow-up question as a child explains a lesson concept.",
    modality: "chat",
    requiredCapabilities: ["text", "json"],
    allowedModes: ["instant", "fast", "balanced"],
    defaultProvider: "anthropic",
    defaultModelId: "claude-opus-5-5",
    defaultMode: "fast",
    defaultFallbackProvider: null,
    defaultFallbackModelId: null,
    workload: { avgInputTokens: 1200, avgOutputTokens: 120, estMonthlyCalls: 2400 },
    recommendations: [
      { badge: "Recommended", provider: "anthropic", modelId: "claude-sonnet-5-5", mode: "fast", why: "Responds 2x faster while child waits with mic open and saves ~40% vs Opus." },
      { badge: "Best value", provider: "anthropic", modelId: "claude-haiku-5-5", mode: "instant", why: "Sub-second conversational turn latency at 84% lower cost (~$3/month for 2,400 turns)." },
      { badge: "Max quality", provider: "anthropic", modelId: "claude-opus-5-5", mode: "fast", why: "Deepest Socratic scaffolding across teacher understandings and safety concern detection." },
    ],
  },
  {
    taskKey: "teach-pip:draft",
    functionName: "teach-pip",
    title: "Teach Pip Teacher Review Draft",
    category: "Interactive Learning & Assistant",
    description: "Post-talk background evaluation checking which unit understandings the child explained, quoting exact child lines for teacher approval.",
    modality: "chat",
    requiredCapabilities: ["text", "json"],
    allowedModes: ["fast", "balanced", "deep"],
    defaultProvider: "anthropic",
    defaultModelId: "claude-opus-5-5",
    defaultMode: "balanced",
    defaultFallbackProvider: null,
    defaultFallbackModelId: null,
    workload: { avgInputTokens: 1900, avgOutputTokens: 750, estMonthlyCalls: 350 },
    recommendations: [
      { badge: "Recommended", provider: "anthropic", modelId: "claude-sonnet-5-5", mode: "balanced", why: "Runs in background after talk closes; reliable quote matching at 40% lower cost." },
      { badge: "Best value", provider: "openai", modelId: "gpt-5-mini", mode: "balanced", why: "90% cheaper background draft synthesis with strict JSON output." },
      { badge: "Max quality", provider: "anthropic", modelId: "claude-opus-5-5", mode: "balanced", why: "Most perceptive teacher summary of spoken English patterns." },
    ],
  },
  {
    taskKey: "chat",
    functionName: "chat",
    title: "In-App School Assistant",
    category: "Interactive Learning & Assistant",
    description: "Multi-round tool-calling assistant answering live questions on tuition, attendance, classes, payroll, and setting up admin-confirmed actions.",
    modality: "chat",
    requiredCapabilities: ["text", "tools"],
    allowedModes: ["instant", "fast", "balanced", "deep"],
    defaultProvider: "anthropic",
    defaultModelId: "claude-opus-5-5",
    defaultMode: "balanced",
    defaultFallbackProvider: "openai",
    defaultFallbackModelId: "gpt-4o-mini",
    workload: { avgInputTokens: 8500, avgOutputTokens: 900, estMonthlyCalls: 600 },
    recommendations: [
      { badge: "Recommended", provider: "anthropic", modelId: "claude-opus-5-5", mode: "balanced", why: "Eliminates financial/roster misreadings across multi-tool parallel queries." },
      { badge: "Best value", provider: "anthropic", modelId: "claude-sonnet-5-5", mode: "balanced", why: "Strong parallel tool-use accuracy with faster replies and 40% lower spend." },
      { badge: "Max quality", provider: "openai", modelId: "gpt-5", mode: "balanced", why: "Top OpenAI multi-tool reasoning alternative." },
    ],
  },
  {
    taskKey: "explain-family-tuition",
    functionName: "explain-family-tuition",
    title: "Family Tuition Explanation Writer",
    category: "Interactive Learning & Assistant",
    description: "Streams a warm English or Vietnamese parent message explaining already-calculated tuition, attendance credits, and sibling discounts.",
    modality: "chat",
    requiredCapabilities: ["text", "streaming"],
    allowedModes: ["instant", "fast", "balanced"],
    defaultProvider: "anthropic",
    defaultModelId: "claude-haiku-5-5",
    defaultMode: "fast",
    defaultFallbackProvider: null,
    defaultFallbackModelId: null,
    workload: { avgInputTokens: 1600, avgOutputTokens: 550, estMonthlyCalls: 150 },
    recommendations: [
      { badge: "Recommended", provider: "anthropic", modelId: "claude-haiku-5-5", mode: "fast", why: "Figures come from calculate-tuition; Haiku streams warm Vietnamese prose for <$0.55/month." },
      { badge: "Max quality", provider: "anthropic", modelId: "claude-sonnet-5-5", mode: "fast", why: "Extra polish for complex multi-child carry-over explanations." },
      { badge: "Best value", provider: "openai", modelId: "gpt-4o-mini", mode: "fast", why: "Ultra-low-cost parent message drafting." },
    ],
  },
  {
    taskKey: "voice-award",
    functionName: "voice-award",
    title: "Classroom Voice Points ('HEC, 10 points to…')",
    category: "Voice, Speech & Media",
    description: "Hedged low-latency audio listener parsing 4-second teacher voice commands against the live classroom register and nicknames.",
    modality: "chat",
    requiredCapabilities: ["json", "audio_in"],
    allowedModes: ["instant", "fast", "balanced"],
    defaultProvider: "google",
    defaultModelId: "gemini-3.8-flash",
    defaultMode: "fast",
    defaultFallbackProvider: null,
    defaultFallbackModelId: null,
    lockedProviders: ["google"],
    workload: { avgInputTokens: 450, avgOutputTokens: 90, avgAudioSeconds: 4, estMonthlyCalls: 3500 },
    recommendations: [
      { badge: "Recommended", provider: "google", modelId: "gemini-3.8-flash", mode: "fast", why: "High Vietnamese-name + English-command recognition in hedged <2.5s calls (~$0.42/month)." },
      { badge: "Fastest", provider: "google", modelId: "gemini-3.6-flash", mode: "instant", why: "Supports `minimal` thinking level for fastest possible classroom toast response." },
      { badge: "Best value", provider: "google", modelId: "gemini-2.5-flash", mode: "instant", why: "Zero-thinking-budget mode with proven stability." },
    ],
  },
  {
    taskKey: "image-generate",
    functionName: "image-generate",
    title: "Vocabulary Card Illustration Generator",
    category: "Voice, Speech & Media",
    description: "Generates child-friendly 1024x1024 white-background illustrations for vocabulary words when stock photo search has no match.",
    modality: "image",
    requiredCapabilities: ["image_gen"],
    allowedModes: ["balanced", "deep"],
    defaultProvider: "openai",
    defaultModelId: "dall-e-3",
    defaultMode: "balanced",
    defaultFallbackProvider: null,
    defaultFallbackModelId: null,
    lockedProviders: ["openai"],
    workload: { avgInputTokens: 0, avgOutputTokens: 0, avgImages: 1, estMonthlyCalls: 80 },
    recommendations: [
      { badge: "Recommended", provider: "openai", modelId: "gpt-image-1", mode: "balanced", why: "Cleaner object accuracy and strict 'no text/no labels' compliance ($0.04/image)." },
      { badge: "Best value", provider: "openai", modelId: "dall-e-3", mode: "balanced", why: "Classic bright storybook illustration look ($0.04/image)." },
    ],
  },
  {
    taskKey: "audit-eval-proxy",
    functionName: "audit-eval-proxy",
    title: "Speech & Transcription Benchmark Proxy",
    category: "Voice, Speech & Media",
    description: "Admin evaluation harness comparing OpenAI Transcribe, Gemini speaker transcription, and Azure Speech on classroom audio clips.",
    modality: "chat",
    requiredCapabilities: ["json", "audio_in"],
    allowedModes: ["fast", "balanced"],
    defaultProvider: "google",
    defaultModelId: "gemini-3.8-flash",
    defaultMode: "balanced",
    defaultFallbackProvider: null,
    defaultFallbackModelId: null,
    lockedProviders: ["google"],
    workload: { avgInputTokens: 1500, avgOutputTokens: 600, avgAudioSeconds: 30, estMonthlyCalls: 40 },
    recommendations: [
      { badge: "Recommended", provider: "google", modelId: "gemini-3.8-flash", mode: "balanced", why: "Default Gemini benchmark baseline for multi-speaker classroom clips." },
      { badge: "Max quality", provider: "google", modelId: "gemini-4-argon", mode: "balanced", why: "Frontier benchmark comparison for overlapping classroom speech." },
    ],
  },
  {
    taskKey: "pinky-assist:helper",
    functionName: "pinky-assist",
    title: "Pinky Classroom Assistant Planner",
    category: "Interactive Learning & Assistant",
    description: "Plans multi-step classroom actions (points, timers, attendance, Q&A, visual screen help) when staff say 'Hey Pinky'.",
    modality: "chat",
    requiredCapabilities: ["text", "json", "vision"],
    allowedModes: ["instant", "fast", "balanced", "deep"],
    defaultProvider: "google",
    defaultModelId: "gemini-3.5-flash-lite",
    defaultMode: "fast",
    defaultFallbackProvider: null,
    defaultFallbackModelId: null,
    workload: { avgInputTokens: 1800, avgOutputTokens: 350, estMonthlyCalls: 1200 },
    recommendations: [
      { badge: "Recommended", provider: "google", modelId: "gemini-3.5-flash-lite", mode: "fast", why: "Sub-second classroom response time with minimal-thinking latency." },
      { badge: "Max quality", provider: "anthropic", modelId: "claude-sonnet-5-5", mode: "balanced", why: "Higher multi-step action planning precision on complex bilingual instructions." },
      { badge: "Fastest", provider: "openai", modelId: "gpt-5-mini", mode: "instant", why: "Fast cross-provider alternative with strong JSON obedience." },
    ],
  },
  {
    taskKey: "pinky-assist:hear",
    functionName: "pinky-assist",
    title: "Pinky Bilingual Audio Ear",
    category: "Voice, Speech & Media",
    description: "Two-ear bilingual English + Vietnamese WAV speech recognition for 'Hey Pinky' classroom voice commands.",
    modality: "chat",
    requiredCapabilities: ["text", "json", "audio_in"],
    allowedModes: ["instant", "fast", "balanced"],
    defaultProvider: "google",
    defaultModelId: "gemini-3.5-flash-lite",
    defaultMode: "instant",
    defaultFallbackProvider: null,
    defaultFallbackModelId: null,
    lockedProviders: ["google"],
    workload: { avgInputTokens: 900, avgOutputTokens: 80, avgAudioSeconds: 6, estMonthlyCalls: 1200 },
    recommendations: [
      { badge: "Recommended", provider: "google", modelId: "gemini-3.5-flash-lite", mode: "instant", why: "Fastest native WAV understanding with roster spelling awareness." },
      { badge: "Max quality", provider: "google", modelId: "gemini-3.8-flash", mode: "fast", why: "Stronger noisy-classroom Vietnamese + English accent separation." },
    ],
  },
];

// ---------------------------------------------------------------------------------------------------------------
// Pure helpers: merging live models, auto-discovering new edge functions, estimating costs, and dynamic recommendations

export interface DbTaskConfig {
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
  notes?: string | null;
  updated_at?: string | null;
}

export interface ScannedFunctionInput {
  functionName: string;
  taskKeys: string[];
  detectedProviders: string[];
  detectedModels: string[];
  capabilities: string[];
  routed: boolean;
  gateLimit: number | null;
  gateWindowSec: number | null;
}

export interface TaskUsageStats {
  task_key: string;
  function_name?: string;
  calls: number;
  errors: number;
  fallbacks: number;
  input_tokens: number;
  output_tokens: number;
  cost_usd: number;
  avg_latency_ms: number;
  last_called_at?: string | null;
}

/**
 * Merges built-in models with live-synced / custom DB catalog rows.
 * Pass `{ liveOnly: true }` once the DB holds live-synced rows so stale/deprecated built-in
 * entries (and rows with `is_available === false`) are excluded from the Admin picker.
 */
export function mergeModelCatalog(
  dbModels: Partial<LlmCatalogModel>[] = [],
  opts?: { liveOnly?: boolean },
): LlmCatalogModel[] {
  const byId = new Map<string, LlmCatalogModel>();
  const liveOnly = opts?.liveOnly === true && dbModels.length > 0;
  if (!liveOnly) {
    for (const m of BUILTIN_MODELS) {
      byId.set(m.id.toLowerCase(), { ...m });
    }
  }
  const builtinById = new Map(BUILTIN_MODELS.map((m) => [m.id.toLowerCase(), m]));
  for (const raw of dbModels) {
    if (!raw?.provider || !raw?.model_id) continue;
    if (liveOnly && raw.is_available === false) continue;
    const id = String(raw.id || `${raw.provider}/${raw.model_id}`).toLowerCase();
    const existing = byId.get(id) ?? builtinById.get(id);
    const merged: LlmCatalogModel = {
      id: raw.id || `${raw.provider}/${raw.model_id}`,
      provider: raw.provider as LlmProvider,
      model_id: raw.model_id,
      display_name: raw.display_name || existing?.display_name || raw.model_id,
      family: raw.family ?? existing?.family ?? null,
      modality: (raw.modality as LlmModality) || existing?.modality || "chat",
      capabilities: (Array.isArray(raw.capabilities) && raw.capabilities.length
        ? raw.capabilities
        : existing?.capabilities ?? ["text", "json"]) as LlmCapability[],
      supported_modes: (Array.isArray(raw.supported_modes) && raw.supported_modes.length
        ? raw.supported_modes
        : existing?.supported_modes ?? ["instant", "fast", "balanced", "deep"]) as LlmMode[],
      input_usd_per_1m: raw.input_usd_per_1m != null ? Number(raw.input_usd_per_1m) : (existing?.input_usd_per_1m ?? 0),
      output_usd_per_1m: raw.output_usd_per_1m != null ? Number(raw.output_usd_per_1m) : (existing?.output_usd_per_1m ?? 0),
      cached_input_usd_per_1m:
        raw.cached_input_usd_per_1m != null ? Number(raw.cached_input_usd_per_1m) : (existing?.cached_input_usd_per_1m ?? null),
      unit_usd: raw.unit_usd != null ? Number(raw.unit_usd) : (existing?.unit_usd ?? null),
      unit_kind: (raw.unit_kind as "tokens" | "minute" | "image") || existing?.unit_kind || "tokens",
      context_window: raw.context_window ?? existing?.context_window ?? null,
      max_output_tokens: raw.max_output_tokens ?? existing?.max_output_tokens ?? null,
      speed_tier: raw.speed_tier || existing?.speed_tier || "balanced",
      quality_tier: raw.quality_tier || existing?.quality_tier || "high",
      source: raw.source || existing?.source || "builtin",
      is_available: raw.is_available !== false,
      last_synced_at: raw.last_synced_at ?? existing?.last_synced_at ?? null,
      notes: raw.notes ?? existing?.notes ?? null,
    };
    byId.set(id, merged);
  }
  const providerOrder: Record<string, number> = {
    anthropic: 1,
    openai: 2,
    google: 3,
    deepseek: 4,
    xai: 5,
    openrouter: 6,
  };
  return [...byId.values()].sort((a, b) => {
    const pa = providerOrder[a.provider] ?? 99;
    const pb = providerOrder[b.provider] ?? 99;
    if (pa !== pb) return pa - pb;
    if (a.modality !== b.modality) return a.modality.localeCompare(b.modality);
    return b.input_usd_per_1m - a.input_usd_per_1m || a.display_name.localeCompare(b.display_name);
  });
}

export function findCatalogModel(
  catalog: LlmCatalogModel[],
  provider: LlmProvider,
  modelId: string,
): LlmCatalogModel | undefined {
  const lowId = `${provider}/${modelId}`.toLowerCase();
  const lowModel = modelId.toLowerCase();
  return (
    catalog.find((m) => m.id.toLowerCase() === lowId) ??
    catalog.find((m) => m.provider === provider && m.model_id.toLowerCase() === lowModel) ??
    catalog.find((m) => m.model_id.toLowerCase() === lowModel)
  );
}

/** Checks if a model satisfies a task's modality and required capabilities. */
export function isModelCompatibleWithTask(model: LlmCatalogModel, task: LlmTaskDefinition): boolean {
  if (!model.is_available) return false;
  if (model.modality !== task.modality) return false;
  if (task.lockedProviders && !task.lockedProviders.includes(model.provider)) return false;
  for (const cap of task.requiredCapabilities) {
    if (cap === "streaming") continue; // Router emulates plain response when non-streaming
    if (!model.capabilities.includes(cap)) return false;
  }
  return true;
}

/** Estimates USD cost for one call and per month for a given task on a chosen model + mode. */
export function estimateTaskCost(
  task: LlmTaskDefinition,
  model: LlmCatalogModel | undefined,
  mode: LlmMode,
): { perCallUsd: number; monthlyUsd: number } {
  if (mode === "off" || !model) return { perCallUsd: 0, monthlyUsd: 0 };
  let perCall = 0;
  if (model.unit_kind === "minute" && model.unit_usd) {
    perCall = ((task.workload.avgAudioSeconds ?? 60) / 60) * model.unit_usd;
  } else if (model.unit_kind === "image" && model.unit_usd) {
    perCall = (task.workload.avgImages ?? 1) * model.unit_usd;
  } else {
    const mult = model.capabilities.includes("thinking")
      ? (MODE_BY_ID[mode]?.outputTokenMultiplier ?? 1.0)
      : 1.0;
    const inCost = (task.workload.avgInputTokens * model.input_usd_per_1m) / 1_000_000;
    const outCost = (task.workload.avgOutputTokens * mult * model.output_usd_per_1m) / 1_000_000;
    perCall = inCost + outCost;
  }
  return {
    perCallUsd: perCall,
    monthlyUsd: perCall * task.workload.estMonthlyCalls,
  };
}

/** Generates smart model recommendations for auto-discovered tasks based on detected capabilities. */
export function generateDynamicRecommendations(
  capabilities: LlmCapability[],
  modality: LlmModality,
): TaskRecommendation[] {
  if (modality === "stt") {
    return [
      { badge: "Recommended", provider: "openai", modelId: "gpt-4o-transcribe", mode: "balanced", why: "High accuracy speech recognition." },
      { badge: "Best value", provider: "openai", modelId: "gpt-4o-mini-transcribe", mode: "balanced", why: "50% lower per-minute audio cost." },
    ];
  }
  if (modality === "image") {
    return [
      { badge: "Recommended", provider: "openai", modelId: "gpt-image-1", mode: "balanced", why: "Crisp illustration generation." },
    ];
  }
  if (capabilities.includes("video_in") || capabilities.includes("audio_in")) {
    return [
      { badge: "Recommended", provider: "google", modelId: "gemini-3.8-flash", mode: "fast", why: "Native audio/video understanding at Flash speed and pricing." },
      { badge: "Max quality", provider: "google", modelId: "gemini-4-argon", mode: "balanced", why: "Frontier multimodal accuracy." },
    ];
  }
  if (capabilities.includes("vision")) {
    return [
      { badge: "Recommended", provider: "anthropic", modelId: "claude-sonnet-5-5", mode: "balanced", why: "Strong OCR/vision accuracy and structured JSON reliability." },
      { badge: "Best value", provider: "openai", modelId: "gpt-5-mini", mode: "fast", why: "Low-cost multimodal vision & JSON extraction." },
      { badge: "Max quality", provider: "anthropic", modelId: "claude-opus-5-5", mode: "deep", why: "Frontier visual reasoning." },
    ];
  }
  return [
    { badge: "Recommended", provider: "anthropic", modelId: "claude-sonnet-5-5", mode: "balanced", why: "Balanced quality, speed, and structured output reliability." },
    { badge: "Best value", provider: "openai", modelId: "gpt-5-mini", mode: "fast", why: "High quality at a fraction of flagship token cost." },
    { badge: "Max quality", provider: "anthropic", modelId: "claude-opus-5-5", mode: "deep", why: "Maximum reasoning depth." },
  ];
}

function prettifyKey(key: string): string {
  return key
    .replace(/[:_-]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .replace(/\bLlm\b/g, "LLM")
    .replace(/\bOcr\b/g, "OCR")
    .replace(/\bStt\b/g, "STT")
    .replace(/\bCefr\b/g, "CEFR");
}

function inferProviderClientSide(modelId: string, fallback: LlmProvider = "anthropic"): LlmProvider {
  const m = (modelId || "").toLowerCase();
  if (m.startsWith("claude-")) return "anthropic";
  if (m.startsWith("gemini-")) return "google";
  if (m.startsWith("deepseek-")) return "deepseek";
  if (m.startsWith("grok-")) return "xai";
  if (m.includes("/")) return "openrouter";
  if (/^(gpt-|o1|o3|o4|astra|whisper|dall-e)/.test(m)) return "openai";
  return fallback;
}

/**
 * Combines:
 *   1. Built-in curated tasks (`BUILTIN_LLM_TASKS`)
 *   2. Build-time codebase auto-scanned edge functions (`virtual:hec-llm-functions`)
 *   3. Runtime auto-registered DB task rows (`public.llm_task_configs`)
 *   4. Runtime usage telemetry keys (`public.llm_usage_events`)
 * so ANY function that calls an LLM model automatically appears on the control page.
 */
export function mergeAllLlmTasks(opts: {
  scannedFunctions?: ScannedFunctionInput[];
  dbConfigs?: DbTaskConfig[];
  usageByTask?: TaskUsageStats[];
}): LlmTaskDefinition[] {
  const byKey = new Map<string, LlmTaskDefinition>();
  const scannedByFn = new Map<string, ScannedFunctionInput>();

  for (const s of opts.scannedFunctions ?? []) {
    scannedByFn.set(s.functionName, s);
  }

  for (const t of BUILTIN_LLM_TASKS) {
    const sc = scannedByFn.get(t.functionName);
    byKey.set(t.taskKey, {
      ...t,
      gateLimit: sc?.gateLimit ?? t.gateLimit ?? null,
      gateWindowSec: sc?.gateWindowSec ?? t.gateWindowSec ?? null,
    });
  }

  // 1. Auto-add any scanned function/taskKey in `supabase/functions/*` not yet in `BUILTIN_LLM_TASKS`
  for (const s of opts.scannedFunctions ?? []) {
    const alreadyCovered = [...byKey.values()].some((t) => t.functionName === s.functionName);
    for (const tk of s.taskKeys) {
      if (byKey.has(tk)) continue;
      if (alreadyCovered && tk === s.functionName) continue;
      const caps = (s.capabilities.length ? s.capabilities : ["text", "json"]) as LlmCapability[];
      const modality: LlmModality = caps.includes("stt") ? "stt" : caps.includes("image_gen") ? "image" : "chat";
      const defModel = s.detectedModels[0] || "claude-sonnet-5-5";
      const defProv = (s.detectedProviders[0] as LlmProvider) || inferProviderClientSide(defModel);
      byKey.set(tk, {
        taskKey: tk,
        functionName: s.functionName,
        title: prettifyKey(tk),
        category: "Interactive Learning & Assistant",
        description: `Auto-discovered LLM caller in supabase/functions/${s.functionName}.`,
        modality,
        requiredCapabilities: caps,
        allowedModes: modality === "chat" ? ["instant", "fast", "balanced", "deep"] : ["balanced"],
        defaultProvider: defProv,
        defaultModelId: defModel,
        defaultMode: "balanced",
        defaultFallbackProvider: null,
        defaultFallbackModelId: null,
        workload: { avgInputTokens: 1500, avgOutputTokens: 600, estMonthlyCalls: 200 },
        recommendations: generateDynamicRecommendations(caps, modality),
        autoDiscovered: true,
        gateLimit: s.gateLimit,
        gateWindowSec: s.gateWindowSec,
      });
    }
  }

  // 2. Auto-add any runtime-registered task in `llm_task_configs`
  for (const cfg of opts.dbConfigs ?? []) {
    if (!cfg?.task_key || byKey.has(cfg.task_key)) continue;
    if (cfg.task_key === "llm-control:ping") continue;
    byKey.set(cfg.task_key, {
      taskKey: cfg.task_key,
      functionName: cfg.function_name || cfg.task_key.split(":")[0],
      title: prettifyKey(cfg.task_key),
      category: "Interactive Learning & Assistant",
      description: `Runtime-registered LLM task from edge function ${cfg.function_name}.`,
      modality: "chat",
      requiredCapabilities: ["text", "json"],
      allowedModes: ["instant", "fast", "balanced", "deep"],
      defaultProvider: cfg.provider,
      defaultModelId: cfg.model_id,
      defaultMode: cfg.mode || "balanced",
      defaultFallbackProvider: cfg.fallback_provider,
      defaultFallbackModelId: cfg.fallback_model_id,
      workload: { avgInputTokens: 1500, avgOutputTokens: 600, estMonthlyCalls: 200 },
      recommendations: generateDynamicRecommendations(["text", "json"], "chat"),
      autoDiscovered: true,
    });
  }

  // 3. Auto-add any task seen in `llm_usage_events`
  for (const u of opts.usageByTask ?? []) {
    if (!u?.task_key || byKey.has(u.task_key) || u.task_key === "llm-control:ping") continue;
    const fn = u.function_name || u.task_key.split(":")[0];
    byKey.set(u.task_key, {
      taskKey: u.task_key,
      functionName: fn,
      title: prettifyKey(u.task_key),
      category: "Interactive Learning & Assistant",
      description: `Discovered from recorded LLM telemetry in ${fn}.`,
      modality: "chat",
      requiredCapabilities: ["text", "json"],
      allowedModes: ["instant", "fast", "balanced", "deep"],
      defaultProvider: "anthropic",
      defaultModelId: "claude-sonnet-5-5",
      defaultMode: "balanced",
      defaultFallbackProvider: null,
      defaultFallbackModelId: null,
      workload: { avgInputTokens: 1500, avgOutputTokens: 600, estMonthlyCalls: Math.max(30, u.calls) },
      recommendations: generateDynamicRecommendations(["text", "json"], "chat"),
      autoDiscovered: true,
    });
  }

  return [...byKey.values()];
}

export function formatUsd(usd: number): string {
  const n = Number(usd || 0);
  if (!Number.isFinite(n) || n === 0) return "$0.00";
  if (n < 0.01) return `$${n.toFixed(4)}`;
  if (n < 1) return `$${n.toFixed(3)}`;
  return `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatModelPriceShort(m: LlmCatalogModel): string {
  if (m.unit_kind === "minute" && m.unit_usd != null) return `$${m.unit_usd.toFixed(4)}/min`;
  if (m.unit_kind === "image" && m.unit_usd != null) return `$${m.unit_usd.toFixed(2)}/img`;
  return `$${m.input_usd_per_1m} / $${m.output_usd_per_1m} per 1M`;
}
