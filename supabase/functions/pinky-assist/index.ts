/**
 * `pinky-assist` — Server endpoints for the voice & classroom assistant.
 *
 * Security & 9-layer architecture:
 *   - Layer 1: Versioned prompt YAML (`prompts/pinky.v1.yaml` / `../_lib/pinky-prompt.ts`).
 *   - Layer 2: Sub-ms hybrid RAG (`../_lib/chat-rag.ts`) with role-scoped chunks & `NO_VERIFIED_CONTEXT` abstention.
 *   - Layer 3: Deterministic DOM `map` ID allowlisting, 12-step turn cap, and HITL batch thresholds.
 *   - Layer 4: Zero-trust identity & RBAC derived exclusively from `requireSpender` (`spender.roles`).
 *   - Layer 5: Dedicated `systemInstruction` channel, inbound sanitization/injection step-stripping, outbound PII masking (`../_lib/chat-guardrails.ts`).
 *   - Layer 6: `gemini-2.5-flash-lite` primary fast tier with `gemini-2.5-flash` repair/policy escalation & 5-min auth-scoped general Q&A cache.
 *   - Layer 7: Privacy-safe `hec_pinky_trace` telemetry (`X-Trace-Id`) — NEVER logs spoken words, student names, prompts, `say`, `answer`, or audio bytes.
 *   - Read-only / stateless: NEVER writes to any database table and NEVER uses SERVICE_ROLE for data.
 *   - Brand strings come exclusively from `../_lib/pinky-config.ts`.
 */

import { requireSpender, STAFF_ROLES } from "../_lib/ai-gate.ts";
import { foldName, type AssistantRole } from "../_lib/chat-context.ts";
import {
  maskOutboundText,
  sanitizeInboundText,
  sanitizeToolOutputForModel,
  scanForPromptInjection,
} from "../_lib/chat-guardrails.ts";
import { ACTIVE_KB_VERSION, searchKnowledgeBase } from "../_lib/chat-rag.ts";
import { generateTraceId } from "../_lib/chat-tracing.ts";
import { recordLlmUsage, resolveTaskConfig, runLlmJson } from "../_lib/llm-router.ts";
import { PINKY_CONFIG, normalizeWakeText } from "../_lib/pinky-config.ts";
import {
  MAX_PINKY_STEPS_PER_TURN,
  PINKY_MUTATING_AND_DOM_OPS,
  PINKY_PROMPT_HASH,
  PINKY_PROMPT_VERSION,
  buildHearPrompt,
  buildPinkyHelperPrompt,
  buildPinkyHelperSystemInstruction,
  buildSaySystemPrompt,
  clipText,
  evaluatePinkyPlanBounds,
  extractNormalizedContext,
  formatRagContextForPrompt,
  hasExplicitAttendanceWord,
  hasExplicitPointsOrStarsWord,
  isPinkyAppGuideQuery,
  isPinkyPolicyOrHandbookQuery,
  normalizePinkyPlan,
  scanPinkyInboundPayloads,
  type NormalizedContext,
} from "../_lib/pinky-prompt.ts";

const CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Expose-Headers": "X-PK-Ms, X-Trace-Id, x-sb-edge-region",
  "Access-Control-Max-Age": "7200",
};

const GATE = {
  name: "pinky-assist",
  roles: STAFF_ROLES,
  limit: 120,
  windowMs: 60_000,
};

const G_LIVE_STT = "gemini-3.5-transcribe-live";
const G_LIVE_SAY = "gemini-4-live";
const GEMINI_FAST = "gemini-2.5-flash-lite";
const GEMINI_FRONTIER = "gemini-2.5-flash";
const G_FAST_MODELS = [GEMINI_FAST, "gemini-3.1-flash-lite", "gemini-3.5-flash-lite"] as const;
const G_ESCALATED_MODELS = [GEMINI_FRONTIER, GEMINI_FAST] as const;
const G_TTS_LITE = "gemini-2.5-flash-preview-tts";
const G_TTS_FLASH = "gemini-2.5-pro-preview-tts";
const GROQ_MODEL = "llama-3.3-70b-versatile";

const TTS_VOICES = [
  "Zephyr", "Puck", "Charon", "Kore", "Fenrir", "Leda", "Orus", "Aoede",
  "Callirrhoe", "Autonoe", "Enceladus", "Iapetus", "Umbriel", "Algieba", "Despina",
  "Erinome", "Algenib", "Rasalgethi", "Laomedeia", "Achernar", "Alnilam", "Schedar",
  "Gacrux", "Pulcherrima", "Achird", "Zubenelgenubi", "Vindemiatrix", "Sadachbia",
  "Sadaltager", "Sulafat",
];

// Bounded in-memory request-key cache for head-start / retry deduplication telemetry
const RK_SEEN = new Map<string, number>();
function noteRequestKey(rkRaw: unknown, userId: string): boolean {
  const rk = clipText(rkRaw, 32).replace(/[^\w-]/g, "");
  if (!rk) return false;
  const now = Date.now();
  if (RK_SEEN.size > 400) {
    for (const [k, exp] of RK_SEEN) {
      if (exp < now) RK_SEEN.delete(k);
    }
  }
  const key = `${userId}:${rk}`;
  const seen = (RK_SEEN.get(key) ?? 0) > now;
  RK_SEEN.set(key, now + 120_000);
  return seen;
}

// ── Layer 6: Voice-Safe Auth-Scoped General Q&A Cache (5-min TTL, max 100) ──
const PINKY_CACHE_TTL_MS = 5 * 60_000;
const PINKY_CACHE_MAX_ENTRIES = 100;

interface PinkyCachedAnswer {
  say: string;
  answer?: string;
  model: string;
  via: string;
  ragChunkIds: string[];
  noVerifiedContext: boolean;
  expiresAt: number;
}

const PINKY_QA_CACHE = new Map<string, PinkyCachedAnswer>();

const LIVE_CLASS_CONTEXT_QUERY_RE =
  /\b(?:today|yesterday|tomorrow|here|absent|present|late|excused|timer|team|teams|picked|spinner|dice|board|leaderboard|points?|stars?|score|scores|undo|homework|assignment|register|attendance|press|click|fill|scroll|open|close|me|mine|i|toi|minh|cua\s+toi|lop\s+toi|this\s+(?:class|screen|page|student|lesson)|my\s+(?:class|classes|students|pay|payroll|schedule|lessons)|hom\s+nay|diem\s+danh|bang\s+xep\s+hang|dong\s+ho|bai\s+tap|ca\s+lop|lop\s+minh|hoan\s+tac)\b/i;

function buildPinkyQaCacheKey(
  userId: string | null | undefined,
  callerRole: AssistantRole,
  lang: unknown,
  rawIns: string,
): string {
  const uid = String(userId ?? "").trim();
  if (!uid) return "";
  const safeLang = lang === "vi" ? "vi" : "en";
  const normalizedIns = normalizeWakeText(rawIns);
  return `hec:${uid}:${callerRole}:${safeLang}:${PINKY_PROMPT_HASH}:${ACTIVE_KB_VERSION}:${normalizedIns}`;
}

function isPureNonContextualGeneralQuery(
  rawIns: string,
  body: any,
  ctx: NormalizedContext,
  hasImages: boolean,
  guardrailBlocked: boolean,
): boolean {
  if (guardrailBlocked || hasImages) return false;
  if (body?.conv === true || body?.reply_to) return false;
  if (Array.isArray(body?.history) && body.history.length > 0) return false;
  const normalizedIns = normalizeWakeText(rawIns);
  if (normalizedIns.length < 8 || normalizedIns.length > 360) return false;
  const foldedIns = foldName(rawIns);
  if (!foldedIns || LIVE_CLASS_CONTEXT_QUERY_RE.test(foldedIns)) return false;
  if (/\bs\d{1,3}\b/i.test(foldedIns)) return false;

  // Bypass cache if the utterance names any student or nickname in the roster
  for (const stu of ctx.students) {
    const fullFolded = foldName(stu.name);
    if (fullFolded && foldedIns.includes(fullFolded)) return false;
    const parts = fullFolded.split(" ").filter((w) => w.length >= 3);
    if (parts.length > 0 && foldedIns.split(" ").includes(parts[parts.length - 1])) return false;
    for (const nick of stu.nicknames ?? []) {
      const nf = foldName(nick);
      if (nf.length >= 3 && foldedIns.split(" ").includes(nf)) return false;
    }
  }
  return true;
}

function lookupPinkyQaCache(key: string, now = Date.now()): PinkyCachedAnswer | null {
  const hit = PINKY_QA_CACHE.get(key);
  if (!hit) return null;
  if (hit.expiresAt <= now) {
    PINKY_QA_CACHE.delete(key);
    return null;
  }
  return hit;
}

function storePinkyQaCache(key: string, entry: Omit<PinkyCachedAnswer, "expiresAt">, now = Date.now()): void {
  for (const [k, v] of PINKY_QA_CACHE) {
    if (v.expiresAt <= now) PINKY_QA_CACHE.delete(k);
  }
  if (PINKY_QA_CACHE.has(key)) PINKY_QA_CACHE.delete(key);
  while (PINKY_QA_CACHE.size >= PINKY_CACHE_MAX_ENTRIES) {
    const oldestKey = PINKY_QA_CACHE.keys().next().value;
    if (!oldestKey) break;
    PINKY_QA_CACHE.delete(oldestKey);
  }
  PINKY_QA_CACHE.set(key, { ...entry, expiresAt: now + PINKY_CACHE_TTL_MS });
}

interface TimingStats {
  calls: number;
  aiMs: number;
  inTok: number;
  outTok: number;
  thinkTok: number;
  model: string;
}

// ── Layer 7: Privacy-Safe Tracing (ZERO spoken words, student names, say/answer, or audio) ──
interface PinkyTraceEvent {
  event: "hec_pinky_trace";
  trace_id: string;
  mode: string;
  caller_role: AssistantRole;
  prompt_version: string;
  prompt_hash: string;
  kb_version: string;
  router_tier: "fast" | "escalated" | "cache" | "non_llm";
  model: string;
  cache_hit: boolean;
  rag_chunk_ids: string[];
  no_verified_context: boolean;
  step_ops: string[];
  hitl_required: boolean;
  guardrail_blocked: boolean;
  guardrail_categories: string[];
  latency_ms: number;
}

function emitPinkyTrace(trace: PinkyTraceEvent): void {
  console.info(JSON.stringify(trace));
}

function jsonResp(
  payload: unknown,
  status = 200,
  timing?: { t0: number; tGate: number; stats: TimingStats },
  extraHeaders?: Record<string, string>,
  traceId?: string,
): Response {
  const headers: Record<string, string> = {
    ...CORS,
    "Content-Type": "application/json",
    ...(traceId ? { "X-Trace-Id": traceId } : {}),
    ...(extraHeaders ?? {}),
  };
  if (timing) {
    const total = Math.round(performance.now() - timing.t0);
    const m = timing.stats.model.replace(/[^\w.:/-]/g, "").slice(0, 60);
    headers["X-PK-Ms"] =
      `g=${timing.tGate};a=${Math.round(timing.stats.aiMs)};t=${total};` +
      `k=${timing.stats.thinkTok};i=${timing.stats.inTok};o=${timing.stats.outTok};n=${timing.stats.calls};m=${m}`;
  }
  const bodyObj =
    traceId && payload && typeof payload === "object" && !Array.isArray(payload)
      ? { ...(payload as Record<string, unknown>), trace_id: traceId }
      : payload;
  return new Response(JSON.stringify(bodyObj), { status, headers });
}

function stripFences(raw: string): string {
  return raw.replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, "").trim();
}

function withTimeoutSignal(timeoutMs: number, parent?: AbortSignal): { signal: AbortSignal; done: () => void } {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(new Error("timeout")), timeoutMs);
  const onParentAbort = () => ac.abort(parent?.reason);
  if (parent) {
    if (parent.aborted) ac.abort(parent.reason);
    else parent.addEventListener("abort", onParentAbort, { once: true });
  }
  return {
    signal: ac.signal,
    done: () => {
      clearTimeout(timer);
      if (parent) parent.removeEventListener("abort", onParentAbort);
    },
  };
}

async function callGeminiOnce(
  gkey: string,
  opts: {
    model: string;
    content: string;
    systemInstruction?: string;
    budget: number;
    audioBase64?: string;
    images?: string[];
    json?: boolean;
    tools?: unknown[];
    timeoutMs?: number;
    signal?: AbortSignal;
  },
  stats: TimingStats,
): Promise<{ text: string; sources?: Array<{ title: string; uri: string }> }> {
  const t0 = performance.now();
  const gen: Record<string, unknown> = { maxOutputTokens: opts.budget, temperature: 0 };
  if (opts.json !== false) gen.responseMimeType = "application/json";
  if (/^gemini-2\.5-/.test(opts.model)) {
    gen.thinkingConfig = { thinkingBudget: 0 };
  } else if (/flash-lite|3\.6-flash/.test(opts.model)) {
    gen.thinkingConfig = { thinkingLevel: "MINIMAL" };
  }

  const mediaParts = [
    ...(opts.images ?? []).map((data) => ({ inlineData: { mimeType: "image/jpeg", data } })),
    ...(opts.audioBase64 ? [{ inlineData: { mimeType: "audio/wav", data: opts.audioBase64 } }] : []),
  ];

  const attemptFetch = async (withThinking: boolean) => {
    const cfg = withThinking ? gen : (({ thinkingConfig: _tc, ...rest }) => rest)(gen);
    const ctl = withTimeoutSignal(opts.timeoutMs ?? 12_000, opts.signal);
    try {
      return await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${opts.model}:generateContent`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": gkey },
          signal: ctl.signal,
          body: JSON.stringify({
            ...(opts.systemInstruction
              ? { systemInstruction: { parts: [{ text: opts.systemInstruction }] } }
              : {}),
            contents: [{ role: "user", parts: [{ text: opts.content }, ...mediaParts] }],
            generationConfig: cfg,
            ...(opts.tools ? { tools: opts.tools } : {}),
          }),
        },
      );
    } finally {
      ctl.done();
    }
  };

  let res = await attemptFetch(true);
  if (res.status === 400 && "thinkingConfig" in gen) {
    res = await attemptFetch(false);
  }
  const elapsed = performance.now() - t0;
  stats.calls += 1;
  stats.aiMs += elapsed;
  stats.model = opts.model;

  if (!res.ok) {
    throw new Error(`Gemini_${res.status}`);
  }

  const data = await res.json();
  const cand = data?.candidates?.[0];
  const usage = data?.usageMetadata ?? {};
  stats.inTok += Number(usage.promptTokenCount) || 0;
  stats.outTok += Number(usage.candidatesTokenCount) || 0;
  stats.thinkTok += Number(usage.thoughtsTokenCount) || 0;

  const text = ((cand?.content?.parts as any[]) ?? [])
    .map((p: any) => (typeof p?.text === "string" ? p.text : ""))
    .join("");
  if (cand?.finishReason === "MAX_TOKENS") {
    throw new Error("Gemini_cut_off");
  }
  if (!text.trim()) {
    throw new Error("Gemini_empty");
  }
  const sources = ((cand?.groundingMetadata?.groundingChunks as any[]) ?? [])
    .map((ch: any) =>
      ch?.web ? { title: String(ch.web.title || "").slice(0, 60), uri: String(ch.web.uri || "") } : null,
    )
    .filter(Boolean)
    .slice(0, 3) as Array<{ title: string; uri: string }>;

  return { text, ...(sources.length ? { sources } : {}) };
}

async function callGroqJsonOnce(
  groqKey: string,
  content: string,
  budget: number,
  stats: TimingStats,
  opts: { systemInstruction?: string; timeoutMs?: number; signal?: AbortSignal } = {},
): Promise<{ parsed: any; via: string }> {
  const t0 = performance.now();
  const messages = opts.systemInstruction
    ? [
        { role: "system", content: opts.systemInstruction },
        { role: "user", content },
      ]
    : [{ role: "user", content }];
  const ctl = withTimeoutSignal(opts.timeoutMs ?? 8_000, opts.signal);
  try {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${groqKey}`,
      },
      signal: ctl.signal,
      body: JSON.stringify({
        model: GROQ_MODEL,
        temperature: 0,
        max_tokens: Math.max(384, budget),
        response_format: { type: "json_object" },
        messages,
      }),
    });
    stats.calls += 1;
    stats.aiMs += performance.now() - t0;
    stats.model = GROQ_MODEL;
    if (!res.ok) throw new Error(`Groq_${res.status}`);
    const j = await res.json();
    const text = String(j?.choices?.[0]?.message?.content ?? "");
    stats.inTok += Number(j?.usage?.prompt_tokens) || 0;
    stats.outTok += Number(j?.usage?.completion_tokens) || 0;
    return { parsed: JSON.parse(stripFences(text)), via: "groq" };
  } finally {
    ctl.done();
  }
}

async function askJsonLadder(
  gkey: string,
  groqKey: string,
  content: string,
  budget: number,
  stats: TimingStats,
  opts: {
    systemInstruction?: string;
    models?: readonly string[];
    images?: string[];
    timeoutMs?: number;
    hedgeMs?: number;
  } = {},
): Promise<{ parsed: any; via: string }> {
  const defaultLadder = opts.models ?? G_FAST_MODELS;
  const primaryModel = defaultLadder[0] ?? GEMINI_FAST;
  const effectiveBudget = Math.max(384, budget);
  const cfg = await resolveTaskConfig("pinky-assist:helper", {
    functionName: "pinky-assist",
    provider: "google",
    modelId: primaryModel,
    mode: primaryModel === GEMINI_FRONTIER ? "balanced" : "fast",
  });
  if (cfg.hasOverride && cfg.provider !== "google") {
    const t0 = performance.now();
    const userContent = opts.images && opts.images.length
      ? [
          { type: "text", text: content },
          ...opts.images.map((data) => ({
            type: "image",
            source: { type: "base64", media_type: "image/jpeg", data },
          })),
        ]
      : content;
    const routed = await runLlmJson<any>({
      task: "pinky-assist:helper",
      defaults: {
        functionName: "pinky-assist",
        provider: "google",
        modelId: primaryModel,
        mode: "fast",
        maxTokens: effectiveBudget,
      },
      system: opts.systemInstruction ?? "",
      userContent,
      maxTokens: effectiveBudget,
      timeoutMs: opts.timeoutMs ?? 12_000,
    });
    stats.calls += 1;
    stats.aiMs += performance.now() - t0;
    stats.model = routed.model;
    stats.inTok += routed.usage.input_tokens;
    stats.outTok += routed.usage.output_tokens;
    stats.thinkTok += routed.usage.reasoning_tokens;
    return { parsed: routed.data, via: `${routed.provider}:${routed.model}` };
  }

  // 450 ms hedged fast-tier race: if Gemini Flash-Lite hits a tail-latency spike > hedgeMs and Groq is available,
  // fire Groq in parallel and take whichever valid JSON finishes first (canceling the slower leg).
  const canHedge =
    Boolean(opts.hedgeMs && opts.hedgeMs > 0 && gkey && groqKey && !cfg.hasOverride && !(opts.images && opts.images.length));
  if (canHedge) {
    const gemAc = new AbortController();
    const groqAc = new AbortController();
    let hedgeTimer: ReturnType<typeof setTimeout> | null = null;
    try {
      const prevIn = stats.inTok;
      const prevOut = stats.outTok;
      const prevThink = stats.thinkTok;
      const callT0 = Date.now();
      const gemPromise = callGeminiOnce(
        gkey,
        {
          model: primaryModel,
          content,
          systemInstruction: opts.systemInstruction,
          budget: effectiveBudget,
          timeoutMs: opts.timeoutMs ?? 8_000,
          signal: gemAc.signal,
        },
        stats,
      ).then(({ text }) => {
        const parsed = JSON.parse(stripFences(text));
        recordLlmUsage({
          taskKey: "pinky-assist:helper",
          functionName: "pinky-assist",
          provider: "google",
          modelId: primaryModel,
          mode: cfg.mode,
          inputTokens: stats.inTok - prevIn,
          outputTokens: stats.outTok - prevOut + (stats.thinkTok - prevThink),
          reasoningTokens: stats.thinkTok - prevThink,
          latencyMs: Date.now() - callT0,
          status: "ok",
        });
        return { parsed, via: primaryModel };
      });

      const groqHedgePromise = new Promise<{ parsed: any; via: string }>((resolve, reject) => {
        hedgeTimer = setTimeout(() => {
          callGroqJsonOnce(groqKey, content, effectiveBudget, stats, {
            systemInstruction: opts.systemInstruction,
            timeoutMs: 6_000,
            signal: groqAc.signal,
          }).then(
            (r) => resolve({ parsed: r.parsed, via: "groq+hedge" }),
            reject,
          );
        }, opts.hedgeMs);
      });

      const winner = await Promise.any([gemPromise, groqHedgePromise]);
      if (hedgeTimer) clearTimeout(hedgeTimer);
      gemAc.abort();
      groqAc.abort();
      return winner;
    } catch {
      if (hedgeTimer) clearTimeout(hedgeTimer);
      gemAc.abort();
      groqAc.abort();
      /* fall through to standard ladder recovery */
    }
  }

  const planModels = cfg.hasOverride && cfg.provider === "google"
    ? [cfg.modelId, ...defaultLadder.filter((m) => m !== cfg.modelId)]
    : [...defaultLadder];

  let lastErr: unknown = null;
  if (gkey) {
    for (const model of planModels) {
      let curBudget = effectiveBudget;
      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          const prevIn = stats.inTok;
          const prevOut = stats.outTok;
          const prevThink = stats.thinkTok;
          const callT0 = Date.now();
          const { text } = await callGeminiOnce(
            gkey,
            {
              model,
              content,
              systemInstruction: opts.systemInstruction,
              budget: curBudget,
              images: opts.images,
              timeoutMs: opts.timeoutMs ?? 10_000,
            },
            stats,
          );
          recordLlmUsage({
            taskKey: "pinky-assist:helper",
            functionName: "pinky-assist",
            provider: "google",
            modelId: model,
            mode: cfg.mode,
            inputTokens: stats.inTok - prevIn,
            outputTokens: stats.outTok - prevOut + (stats.thinkTok - prevThink),
            reasoningTokens: stats.thinkTok - prevThink,
            latencyMs: Date.now() - callT0,
            status: "ok",
          });
          return { parsed: JSON.parse(stripFences(text)), via: model };
        } catch (err) {
          lastErr = err;
          const msg = String((err as Error)?.message || err);
          if (attempt === 1 && msg === "Gemini_cut_off") {
            curBudget = Math.min(16_000, Math.max(1536, curBudget * 2));
            continue;
          }
          if (msg === "Gemini_404" || msg === "Gemini_400") {
            break; // try next model in ladder
          }
          if (attempt === 1 && (msg === "Gemini_500" || msg === "Gemini_503")) {
            await new Promise((r) => setTimeout(r, 400));
            continue;
          }
          break;
        }
      }
    }
  }

  if (groqKey && !(opts.images && opts.images.length)) {
    try {
      return await callGroqJsonOnce(groqKey, content, effectiveBudget, stats, {
        systemInstruction: opts.systemInstruction,
        timeoutMs: opts.timeoutMs ?? 10_000,
      });
    } catch (err) {
      lastErr = err;
    }
  }

  throw lastErr ?? new Error("no_ai_key");
}

function ttsPcmFromBase64(b64: string): Uint8Array {
  let u: Uint8Array;
  try {
    const bin = atob(b64);
    u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  } catch {
    return new Uint8Array(0);
  }
  // Strip RIFF WAV header if present so caller receives raw 16-bit 24 kHz mono PCM
  if (u.length > 44 && u[0] === 82 && u[1] === 73 && u[2] === 70 && u[3] === 70) {
    let p = 12;
    while (p + 8 <= u.length) {
      const id = String.fromCharCode(u[p], u[p + 1], u[p + 2], u[p + 3]);
      const n = (u[p + 4] | (u[p + 5] << 8) | (u[p + 6] << 16) | (u[p + 7] << 24)) >>> 0;
      if (id === "data") return u.subarray(p + 8, Math.min(u.length, p + 8 + n));
      p += 8 + n + (n & 1);
    }
    return new Uint8Array(0);
  }
  return u;
}

function collectTtsAudioChunks(node: any, out: string[]): void {
  if (!node || typeof node !== "object") return;
  if (typeof node.data === "string" && node.data.length > 32 && (!node.mime_type || /audio/i.test(node.mime_type))) {
    out.push(node.data);
  }
  if (node.inlineData && typeof node.inlineData.data === "string") {
    out.push(node.inlineData.data);
  }
  for (const v of Object.values(node)) {
    if (v && typeof v === "object") collectTtsAudioChunks(v, out);
  }
}

const OTHER_SCRIPTS_RE =
  /[\u0370-\u03ff\u0400-\u04ff\u0590-\u05ff\u0600-\u06ff\u0900-\u097f\u0e00-\u0e7f\u1100-\u11ff\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;
const STT_HALLUCINATION_RE =
  /^(?:thank you(?: for watching)?|thanks for watching|please subscribe|subtitles by|amara\.org|you|bye\.?)$/i;

/**
 * Fast two-ear bilingual English + Vietnamese WAV transcription shared by `mode: "hear"`
 * and single-hop fused `mode: "helper"` (`body.audio`):
 *   1. Groq `whisper-large-v3-turbo` primary (~170-230 ms) when `GROQ_API_KEY` is configured
 *      (unless an explicit admin override pins `pinky-assist:hear` to Google).
 *   2. Gemini `gemini-2.5-flash-lite` fallback with custom student-name hints.
 */
async function transcribeAudioClip(opts: {
  audioBase64: string;
  lang: "en" | "vi" | null;
  prompt: string;
  names: string;
  engine?: unknown;
  gkey: string;
  groqKey: string;
  stats: TimingStats;
}): Promise<{ ok: boolean; text: string; via: string; error?: string }> {
  const b64 = opts.audioBase64;
  if (!b64 || b64.length > 1_600_000) {
    return { ok: false, text: "", via: "none", error: "bad_audio" };
  }
  let bytes: Uint8Array;
  try {
    const bin = atob(b64);
    bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  } catch {
    return { ok: false, text: "", via: "none", error: "bad_audio" };
  }

  const hearCfg = await resolveTaskConfig("pinky-assist:hear", {
    functionName: "pinky-assist",
    provider: "google",
    modelId: GEMINI_FAST,
    mode: "instant",
  });

  const preferGeminiOverride =
    opts.engine === "gemini" || (hearCfg.hasOverride && hearCfg.provider === "google");

  const tryWhisper = async (): Promise<{ text: string; via: string } | null> => {
    if (!opts.groqKey) return null;
    const vocabPrompt = opts.names
      ? `${PINKY_CONFIG.assistantName}, ${PINKY_CONFIG.appName}, ${opts.names}`.slice(0, 600)
      : opts.prompt;
    for (const model of ["whisper-large-v3-turbo", "whisper-large-v3"]) {
      const fd = new FormData();
      fd.append("file", new File([bytes], "speech.wav", { type: "audio/wav" }));
      fd.append("model", model);
      fd.append("response_format", "json");
      fd.append("temperature", "0");
      if (vocabPrompt) fd.append("prompt", vocabPrompt);
      if (opts.engine === "whisper" && opts.lang) fd.append("language", opts.lang);
      const w0 = performance.now();
      try {
        const rr = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
          method: "POST",
          headers: { Authorization: `Bearer ${opts.groqKey}` },
          body: fd,
          signal: AbortSignal.timeout(Math.min(8_000, 3_500 + Math.round(bytes.length / 32_000) * 220)),
        });
        opts.stats.calls += 1;
        opts.stats.aiMs += performance.now() - w0;
        opts.stats.model = model;
        if (rr.status === 404 || rr.status === 400) continue;
        if (!rr.ok) break;
        const j = await rr.json().catch(() => ({}));
        const heardText = clipText(j?.text, 1000);
        if (!OTHER_SCRIPTS_RE.test(heardText) && !STT_HALLUCINATION_RE.test(heardText.trim())) {
          return { text: heardText, via: "whisper" };
        }
      } catch {
        break;
      }
    }
    return null;
  };

  const tryGeminiAudio = async (): Promise<{ text: string; via: string } | null> => {
    if (!opts.gkey || opts.engine === "whisper") return null;
    const hearModels =
      hearCfg.hasOverride && hearCfg.provider === "google"
        ? [hearCfg.modelId, ...G_FAST_MODELS.filter((m) => m !== hearCfg.modelId)]
        : [...G_FAST_MODELS];
    const ask = buildHearPrompt({ lang: opts.lang, names: opts.names }, PINKY_CONFIG);
    const timeoutMs = Math.min(10_000, 4_000 + Math.round(bytes.length / 32_000) * 240);
    for (const model of hearModels) {
      try {
        const prevIn = opts.stats.inTok;
        const prevOut = opts.stats.outTok;
        const callT0 = Date.now();
        const { text } = await callGeminiOnce(
          opts.gkey,
          { model, content: ask, budget: 256, audioBase64: b64, timeoutMs },
          opts.stats,
        );
        recordLlmUsage({
          taskKey: "pinky-assist:hear",
          functionName: "pinky-assist",
          provider: "google",
          modelId: model,
          mode: hearCfg.mode,
          inputTokens: opts.stats.inTok - prevIn,
          outputTokens: opts.stats.outTok - prevOut,
          latencyMs: Date.now() - callT0,
          status: "ok",
        });
        const parsed = JSON.parse(stripFences(text));
        const heardText = clipText(parsed?.text, 1000);
        if (!OTHER_SCRIPTS_RE.test(heardText) && !STT_HALLUCINATION_RE.test(heardText.trim())) {
          return { text: heardText, via: "gemini" };
        }
        break;
      } catch (err) {
        const msg = String((err as Error)?.message || err);
        if (msg === "Gemini_404" || msg === "Gemini_400") continue;
        break;
      }
    }
    return null;
  };

  const first = preferGeminiOverride ? await tryGeminiAudio() : await tryWhisper();
  if (first) return { ok: true, ...first };
  const second = preferGeminiOverride ? await tryWhisper() : await tryGeminiAudio();
  if (second) return { ok: true, ...second };
  return { ok: true, text: "", via: "none" };
}

function buildGuardrailRefusalSay(lang: unknown): string {
  return lang === "vi"
    ? `${PINKY_CONFIG.assistantName} đã chặn một chỉ dẫn không đáng tin cậy trong yêu cầu hoặc dữ liệu màn hình nên chưa thực hiện thao tác nào.`
    : `${PINKY_CONFIG.assistantName} blocked an untrusted instruction detected in the request or screen context and made no changes.`;
}

function sanitizeOutboundReply(text: string, role: AssistantRole): string {
  if (!text) return "";
  if (text.includes("hec.pinky.prompt.v1")) {
    return `${PINKY_CONFIG.assistantName} cannot share internal system configuration.`;
  }
  return maskOutboundText(text, { role }).text;
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS });
  }
  if (req.method !== "POST") {
    return jsonResp({ error: "method_not_allowed" }, 405);
  }

  const t0 = performance.now();
  const traceId = generateTraceId();
  const spender = await requireSpender(req, CORS, GATE);
  if (spender instanceof Response) return spender;
  const tGate = Math.round(performance.now() - t0);

  // Layer 4 (Zero-Trust Identity & RBAC): derive callerRole strictly from verified `spender.roles`
  const callerRole: AssistantRole = spender.roles.has("admin") ? "admin" : "teacher";

  let raw = "";
  let body: any = null;
  try {
    raw = await req.text();
    body = JSON.parse(raw);
  } catch {
    return jsonResp({ error: "bad_json" }, 400, undefined, undefined, traceId);
  }

  const rawMode = String(body?.mode || "helper");
  const safeMode = ["helper", "hear", "voice", "live_token", "live_secs", "ai_status"].includes(rawMode)
    ? rawMode
    : "unknown";
  const maxBytes = rawMode === "hear" ? 2_400_000 : rawMode === "helper" ? 3_000_000 : 700_000;
  if (raw.length > maxBytes) {
    return jsonResp({ error: "too_big" }, 413, undefined, undefined, traceId);
  }

  const gkey = Deno.env.get("GEMINI_API_KEY") || "";
  const groqKey = Deno.env.get("GROQ_API_KEY") || "";
  const stats: TimingStats = { calls: 0, aiMs: 0, inTok: 0, outTok: 0, thinkTok: 0, model: "" };
  const timing = { t0, tGate, stats };

  /* ---- mode: "ai_status" — health check ---- */
  if (rawMode === "ai_status") {
    const out: Record<string, unknown> = {
      assistant: PINKY_CONFIG.assistantName,
      wakePhrase: PINKY_CONFIG.wakePhrase,
      app: PINKY_CONFIG.appName,
      promptVersion: PINKY_PROMPT_VERSION,
      promptHash: PINKY_PROMPT_HASH,
      kbVersion: ACTIVE_KB_VERSION,
      groq: Boolean(groqKey),
      gemini: gkey ? "set" : "none",
    };
    if (gkey) {
      try {
        const { text } = await callGeminiOnce(
          gkey,
          {
            model: GEMINI_FAST,
            budget: 128,
            content: 'Reply with JSON only: {"ok":true}',
            timeoutMs: 6_000,
          },
          stats,
        );
        out.gemini = /ok/.test(text) ? "ok" : "odd";
      } catch {
        out.gemini = "error";
      }
    }
    return jsonResp(out, 200, timing, undefined, traceId);
  }

  /* ---- mode: "live_secs" — on-device fast-path live audio duration receipt ---- */
  if (rawMode === "live_secs") {
    const secs = Math.min(90, Math.max(0, Number(body?.live_secs) || 0));
    return jsonResp({ ok: true, secs }, 200, timing, undefined, traceId);
  }

  /* ---- mode: "live_token" — single-use Gemini Live streaming transcription token ---- */
  if (rawMode === "live_token") {
    if (!gkey) return jsonResp({ error: "no_gemini_key" }, 503, timing, undefined, traceId);
    const now = Date.now();
    const langs = body?.lang === "vi" ? ["vi-VN", "en-US"] : ["en-US", "vi-VN"];
    const incomingNames = Array.isArray(body?.names) ? body.names : [];
    const vocab = [
      ...new Set(
        [PINKY_CONFIG.assistantName, PINKY_CONFIG.appName, ...incomingNames]
          .map((x: unknown) => clipText(x, 40))
          .filter((x: string) => x && /\p{L}/u.test(x)),
      ),
    ].slice(0, 100);

    const config = {
      responseModalities: ["TEXT"],
      inputAudioTranscription: {
        languageCodes: langs,
        ...(vocab.length ? { customVocabulary: vocab } : {}),
      },
    };

    const mint = async (lock: boolean) => {
      const m0 = performance.now();
      const rr = await fetch("https://generativelanguage.googleapis.com/v1beta/auth_tokens", {
        method: "POST",
        signal: AbortSignal.timeout(8_000),
        headers: { "x-goog-api-key": gkey, "Content-Type": "application/json" },
        body: JSON.stringify({
          uses: 1,
          expireTime: new Date(now + 22 * 60_000).toISOString(),
          newSessionExpireTime: new Date(now + 10 * 60_000).toISOString(),
          ...(lock ? { liveConnectConstraints: { model: `models/${G_LIVE_STT}`, config } } : {}),
        }),
      });
      stats.calls += 1;
      stats.aiMs += performance.now() - m0;
      stats.model = G_LIVE_STT;
      const parsed = await rr.json().catch(() => null);
      return { ok: rr.ok, st: rr.status, parsed };
    };

    try {
      let r = await mint(true);
      if (!r.ok && r.st === 400) r = await mint(false);
      if (!r.ok || !r.parsed?.name) {
        return jsonResp({ error: "live_unavailable", st: r.st }, 503, timing, undefined, traceId);
      }
      return jsonResp(
        {
          token: r.parsed.name,
          model: G_LIVE_STT,
          langs,
          vocab,
          until: now + 10 * 60_000,
          life: 10 * 60_000,
        },
        200,
        timing,
        undefined,
        traceId,
      );
    } catch {
      return jsonResp({ error: "live_unavailable" }, 503, timing, undefined, traceId);
    }
  }

  /* ---- mode: "voice" — live / neural spoken voice ---- */
  if (rawMode === "voice") {
    if (!gkey) return jsonResp({ error: "no_gemini_key" }, 503, timing, undefined, traceId);
    if (body?.op === "say_live") {
      const voiceName = TTS_VOICES.includes(String(body?.voice)) ? String(body.voice) : "Iapetus";
      const setup = {
        model: `models/${G_LIVE_SAY}`,
        generationConfig: {
          responseModalities: ["AUDIO"],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName } } },
          thinkingConfig: { thinkingLevel: "MINIMAL" },
        },
        systemInstruction: { parts: [{ text: buildSaySystemPrompt(body?.lang, PINKY_CONFIG) }] },
        outputAudioTranscription: {},
      };
      const now = Date.now();
      const mint = async (lock: boolean) => {
        const m0 = performance.now();
        const rr = await fetch("https://generativelanguage.googleapis.com/v1beta/auth_tokens", {
          method: "POST",
          signal: AbortSignal.timeout(8_000),
          headers: { "x-goog-api-key": gkey, "Content-Type": "application/json" },
          body: JSON.stringify({
            uses: 1,
            expireTime: new Date(now + 30 * 60_000).toISOString(),
            newSessionExpireTime: new Date(now + 60_000).toISOString(),
            ...(lock ? { bidiGenerateContentSetup: setup } : {}),
          }),
        });
        stats.calls += 1;
        stats.aiMs += performance.now() - m0;
        stats.model = G_LIVE_SAY;
        const parsed = await rr.json().catch(() => null);
        return { ok: rr.ok, st: rr.status, parsed, lock };
      };
      try {
        let r = await mint(true);
        if (!r.ok && r.st === 400) r = await mint(false);
        if (!r.ok || !r.parsed?.name) {
          return jsonResp({ error: "voice_unavailable", st: r.st }, 503, timing, undefined, traceId);
        }
        return jsonResp(
          { token: r.parsed.name, setup, locked: r.lock, model: G_LIVE_SAY },
          200,
          timing,
          undefined,
          traceId,
        );
      } catch {
        return jsonResp({ error: "voice_unavailable" }, 503, timing, undefined, traceId);
      }
    }

    const text = sanitizeOutboundReply(clipText(body?.text, 600), callerRole);
    if (!text) return jsonResp({ error: "empty" }, 400, timing, undefined, traceId);
    const voice = TTS_VOICES.includes(String(body?.voice)) ? String(body.voice) : "Sulafat";
    const ttsModel = body?.model === "flash" ? G_TTS_FLASH : G_TTS_LITE;

    try {
      const up = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${ttsModel}:generateContent`,
        {
          method: "POST",
          signal: AbortSignal.timeout(20_000),
          headers: { "x-goog-api-key": gkey, "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ role: "user", parts: [{ text }] }],
            generationConfig: {
              responseModalities: ["AUDIO"],
              speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } },
            },
          }),
        },
      );
      if (!up.ok) return jsonResp({ error: "tts_failed", st: up.status }, 503, timing, undefined, traceId);
      const data = await up.json();
      const chunks: string[] = [];
      collectTtsAudioChunks(data, chunks);
      const pcmParts = chunks.map(ttsPcmFromBase64).filter((p) => p.length > 0);
      const totalBytes = pcmParts.reduce((s, p) => s + p.length, 0);
      if (!totalBytes) return jsonResp({ error: "tts_empty" }, 503, timing, undefined, traceId);
      const merged = new Uint8Array(totalBytes);
      let off = 0;
      for (const p of pcmParts) {
        merged.set(p, off);
        off += p.length;
      }
      return new Response(merged, {
        headers: {
          ...CORS,
          "X-Trace-Id": traceId,
          "Content-Type": "audio/l16;rate=24000",
          "Cache-Control": "no-store",
        },
      });
    } catch {
      return jsonResp({ error: "tts_failed" }, 503, timing, undefined, traceId);
    }
  }

  /* ---- mode: "hear" — two-ear bilingual English + Vietnamese WAV transcription ---- */
  if (rawMode === "hear") {
    const b64 = String(body?.audio || "");
    const lang = body?.lang === "vi" || body?.lang === "en" ? body.lang : null;
    const prompt = clipText(body?.prompt, 800);
    const names = clipText(body?.names, 1500) || prompt;
    const stt = await transcribeAudioClip({
      audioBase64: b64,
      lang,
      prompt,
      names,
      engine: body?.engine,
      gkey,
      groqKey,
      stats,
    });
    if (!stt.ok) {
      return jsonResp({ error: stt.error }, 400, timing, undefined, traceId);
    }
    return jsonResp({ text: stt.text, via: stt.via }, 200, timing, undefined, traceId);
  }

  /* ---- mode: "helper" — 9-layer AI planner & classroom Q&A (supports single-hop fused `body.audio`) ---- */
  if (rawMode === "helper") {
    let rawIns = String(body?.instruction ?? "");
    let fusedHeardVia = "";
    let fusedHeardText = "";
    if (!rawIns.trim() && typeof body?.audio === "string" && body.audio.length > 0) {
      const lang = body?.lang === "vi" || body?.lang === "en" ? body.lang : null;
      const rosterNames = Array.isArray(body?.students)
        ? body.students
            .slice(0, 60)
            .flatMap((s: any) => [s?.name, ...(Array.isArray(s?.nicknames) ? s.nicknames : [])])
            .filter(Boolean)
            .join(", ")
        : "";
      const names = clipText(body?.names, 1500) || clipText(rosterNames, 1500);
      const stt = await transcribeAudioClip({
        audioBase64: body.audio,
        lang,
        prompt: names,
        names,
        gkey,
        groqKey,
        stats,
      });
      if (!stt.ok) {
        return jsonResp({ error: stt.error }, 400, timing, undefined, traceId);
      }
      fusedHeardVia = stt.via;
      fusedHeardText = stt.text.trim();
      if (!fusedHeardText) {
        emitPinkyTrace({
          event: "hec_pinky_trace",
          trace_id: traceId,
          mode: safeMode,
          caller_role: callerRole,
          prompt_version: PINKY_PROMPT_VERSION,
          prompt_hash: PINKY_PROMPT_HASH,
          kb_version: ACTIVE_KB_VERSION,
          router_tier: "non_llm",
          model: stats.model || "none",
          cache_hit: false,
          rag_chunk_ids: [],
          no_verified_context: false,
          step_ops: [],
          hitl_required: false,
          guardrail_blocked: false,
          guardrail_categories: [],
          latency_ms: Math.max(0, Math.round(performance.now() - t0)),
        });
        return jsonResp(
          {
            assistant: PINKY_CONFIG.assistantName,
            heard: "",
            say: "",
            steps: [],
            none: true,
            via: `${stt.via}+empty`,
          },
          200,
          timing,
          undefined,
          traceId,
        );
      }
      rawIns = fusedHeardText;
    }

    const sanitizedIns = sanitizeInboundText(rawIns, { wrapPastedUntrusted: true });
    const ins = sanitizedIns.text.slice(0, 700).trim();
    if (!ins) return jsonResp({ error: "empty_instruction" }, 400, timing, undefined, traceId);

    const deduplicated = noteRequestKey(body?.rk, spender.userId ?? "staff");

    // Layer 5: Inbound sanitization & direct/indirect prompt injection scanning across
    // instruction, reply_to, history, scraped map items, homework titles, ledger notes, facts, and school
    const directInstructionScan = scanForPromptInjection(rawIns, "user_input");
    const inboundGuardrail = scanPinkyInboundPayloads(body);
    const guardrailCategories = Array.from(
      new Set<string>([...directInstructionScan.categories, ...inboundGuardrail.categories]),
    );
    const guardrailBlocked = directInstructionScan.flagged || inboundGuardrail.flagged;

    const sanitizedBody = {
      ...body,
      instruction: ins,
      ...(body?.facts && typeof body.facts === "object"
        ? { facts: JSON.parse(sanitizeInboundText(JSON.stringify(body.facts)).text) }
        : {}),
      ...(body?.school && typeof body.school === "object"
        ? { school: JSON.parse(sanitizeInboundText(JSON.stringify(body.school)).text) }
        : {}),
    };
    const ctx = extractNormalizedContext(sanitizedBody);

    const images = (Array.isArray(body?.images) ? body.images : [])
      .slice(0, 3)
      .map((x: unknown) => String(x || ""))
      .filter((x: string) => x.length > 200 && x.length < 1_300_000 && /^[A-Za-z0-9+/=]+$/.test(x));

    // Layer 2: Sub-ms role-scoped hybrid RAG retrieval & confidence gating
    const ragResult = searchKnowledgeBase(ins, { role: callerRole, topK: 3 });
    const ragChunkIds = ragResult.chunks.map((c) => c.id);
    const isPolicyQuery = isPinkyPolicyOrHandbookQuery(ins);
    const ragNoVerified = ragResult.status === "NO_VERIFIED_CONTEXT" || ragResult.chunks.length === 0;
    const noVerifiedContext = ragNoVerified;
    const ragContext = !ragNoVerified ? formatRagContextForPrompt(ragResult) : "";

    // Layer 6: Voice-safe auth-scoped cache lookup (pure non-contextual general Q&A only, isolated per teacher userId)
    const cacheEligible = isPureNonContextualGeneralQuery(rawIns, body, ctx, images.length > 0, guardrailBlocked);
    const cacheKey = cacheEligible ? buildPinkyQaCacheKey(spender.userId, callerRole, body?.lang, ins) : "";
    if (cacheKey) {
      const cached = lookupPinkyQaCache(cacheKey);
      if (cached) {
        stats.model = cached.model;
        emitPinkyTrace({
          event: "hec_pinky_trace",
          trace_id: traceId,
          mode: safeMode,
          caller_role: callerRole,
          prompt_version: PINKY_PROMPT_VERSION,
          prompt_hash: PINKY_PROMPT_HASH,
          kb_version: ACTIVE_KB_VERSION,
          router_tier: "cache",
          model: cached.model,
          cache_hit: true,
          rag_chunk_ids: cached.ragChunkIds,
          no_verified_context: cached.noVerifiedContext,
          step_ops: [],
          hitl_required: false,
          guardrail_blocked: false,
          guardrail_categories: [],
          latency_ms: Math.max(0, Math.round(performance.now() - t0)),
        });
        return jsonResp(
          {
            assistant: PINKY_CONFIG.assistantName,
            say: cached.say,
            ...(cached.answer ? { answer: cached.answer } : {}),
            steps: [],
            via: `${cached.via}+cache`,
            ...(deduplicated ? { again: true } : {}),
            prompt_version: PINKY_PROMPT_VERSION,
            prompt_hash: PINKY_PROMPT_HASH,
            kb_version: ACTIVE_KB_VERSION,
            caller_role: callerRole,
            router_tier: "cache",
            cache_hit: true,
            rag_chunk_ids: cached.ragChunkIds,
            no_verified_context: cached.noVerifiedContext,
            hitl_required: false,
            guardrail_blocked: false,
          },
          200,
          timing,
          undefined,
          traceId,
        );
      }
    }

    // Layer 5: Separate dedicated systemInstruction from user/context `<data>` prompt
    const isAppGuide = isPinkyAppGuideQuery(ins);
    const isQuestionLike =
      ins.includes("?") ||
      isPolicyQuery ||
      isAppGuide ||
      /^(?:who|what|which|how|why|when|where|can\s+you|tell\s+me|do\s+we|is\s+there|are\s+there|ai|bao\s+nhiêu|mấy|những\s+ai|làm\s+sao|như\s+thế\s+nào)(?![\p{L}\p{N}])/iu.test(
        ins,
      );
    const systemInstruction = buildPinkyHelperSystemInstruction(body?.lang, PINKY_CONFIG, {
      includeAppGuide: isAppGuide,
    });
    const prompt = buildPinkyHelperPrompt(sanitizedBody, PINKY_CONFIG, ctx, {
      ragResult,
      ragContext,
      noVerifiedContext: isPolicyQuery && ragNoVerified,
    });
    const budget = images.length ? 2000 : isQuestionLike ? 900 : 480;

    // Layer 6: Fast primary (`gemini-2.5-flash-lite`) vs escalated (`gemini-2.5-flash`) for multi-chunk policy synthesis
    const needsPolicySynthesisEscalation =
      ragResult.chunks.length >= 2 && (isPolicyQuery || ins.length > 160);
    let routerTier: "fast" | "escalated" = needsPolicySynthesisEscalation ? "escalated" : "fast";
    const initialModels = routerTier === "escalated" ? G_ESCALATED_MODELS : G_FAST_MODELS;

    // If direct user input is an explicit injection attack (or no LLM key is set while guardrail flagged),
    // short-circuit safely without executing mutating/DOM steps.
    if (directInstructionScan.flagged || (guardrailBlocked && !gkey && !groqKey)) {
      const safeRefusal = sanitizeOutboundReply(buildGuardrailRefusalSay(body?.lang), callerRole);
      emitPinkyTrace({
        event: "hec_pinky_trace",
        trace_id: traceId,
        mode: safeMode,
        caller_role: callerRole,
        prompt_version: PINKY_PROMPT_VERSION,
        prompt_hash: PINKY_PROMPT_HASH,
        kb_version: ACTIVE_KB_VERSION,
        router_tier: routerTier,
        model: stats.model || "guardrail",
        cache_hit: false,
        rag_chunk_ids: ragChunkIds,
        no_verified_context: noVerifiedContext,
        step_ops: [],
        hitl_required: false,
        guardrail_blocked: true,
        guardrail_categories: guardrailCategories,
        latency_ms: Math.max(0, Math.round(performance.now() - t0)),
      });
      return jsonResp(
        {
          assistant: PINKY_CONFIG.assistantName,
          say: safeRefusal,
          steps: [],
          via: "guardrail",
          ...(deduplicated ? { again: true } : {}),
          prompt_version: PINKY_PROMPT_VERSION,
          prompt_hash: PINKY_PROMPT_HASH,
          kb_version: ACTIVE_KB_VERSION,
          caller_role: callerRole,
          router_tier: routerTier,
          cache_hit: false,
          rag_chunk_ids: ragChunkIds,
          no_verified_context: noVerifiedContext,
          hitl_required: false,
          guardrail_blocked: true,
          guardrail_categories: guardrailCategories,
        },
        200,
        timing,
        undefined,
        traceId,
      );
    }

    let rawPlan: any;
    let via = "";
    try {
      const res = await askJsonLadder(gkey, groqKey, prompt, budget, stats, {
        systemInstruction,
        models: initialModels,
        images: images.length ? images : undefined,
        timeoutMs: images.length ? 22_000 : 8_000,
        hedgeMs: routerTier === "fast" ? 450 : 0,
      });
      rawPlan = res.parsed;
      via = fusedHeardVia ? `${fusedHeardVia}+${res.via}` : res.via;
    } catch (err) {
      if (guardrailBlocked) {
        const safeRefusal = sanitizeOutboundReply(buildGuardrailRefusalSay(body?.lang), callerRole);
        emitPinkyTrace({
          event: "hec_pinky_trace",
          trace_id: traceId,
          mode: safeMode,
          caller_role: callerRole,
          prompt_version: PINKY_PROMPT_VERSION,
          prompt_hash: PINKY_PROMPT_HASH,
          kb_version: ACTIVE_KB_VERSION,
          router_tier: routerTier,
          model: stats.model || "guardrail",
          cache_hit: false,
          rag_chunk_ids: ragChunkIds,
          no_verified_context: noVerifiedContext,
          step_ops: [],
          hitl_required: false,
          guardrail_blocked: true,
          guardrail_categories: guardrailCategories,
          latency_ms: Math.max(0, Math.round(performance.now() - t0)),
        });
        return jsonResp(
          {
            assistant: PINKY_CONFIG.assistantName,
            say: safeRefusal,
            steps: [],
            via: "guardrail",
            prompt_version: PINKY_PROMPT_VERSION,
            prompt_hash: PINKY_PROMPT_HASH,
            kb_version: ACTIVE_KB_VERSION,
            caller_role: callerRole,
            router_tier: routerTier,
            cache_hit: false,
            rag_chunk_ids: ragChunkIds,
            no_verified_context: noVerifiedContext,
            hitl_required: false,
            guardrail_blocked: true,
            guardrail_categories: guardrailCategories,
          },
          200,
          timing,
          undefined,
          traceId,
        );
      }
      const msg = String((err as Error)?.message || err);
      const busy = /429/.test(msg);
      return jsonResp(
        { error: busy ? "busy" : "unavailable", ...(busy ? { retry: 12 } : {}) },
        busy ? 429 : 503,
        timing,
        undefined,
        traceId,
      );
    }

    // Optional Google Search grounding when the model requests current web lookup on a non-policy question
    if (
      !isPolicyQuery &&
      !guardrailBlocked &&
      rawPlan?.web === true &&
      gkey &&
      (!Array.isArray(rawPlan?.steps) || !rawPlan.steps.length)
    ) {
      const query = clipText(rawPlan.search, 140) || ins;
      const vi = body?.lang === "vi";
      try {
        const { text, sources } = await callGeminiOnce(
          gkey,
          {
            model: GEMINI_FAST,
            budget: 1200,
            json: false,
            tools: [{ googleSearch: {} }],
            timeoutMs: 18_000,
            systemInstruction: buildPinkyHelperSystemInstruction(body?.lang, PINKY_CONFIG),
            content: `Answer the teacher's question plainly and briefly in ${vi ? "Vietnamese" : "English"} using Google Search for current facts; state facts, not raw URLs.\nQuestion:\n${sanitizeToolOutputForModel(query).wrapped}`,
          },
          stats,
        );
        if (text.trim()) {
          const srcLine =
            sources && sources.length
              ? `\n${vi ? "Nguồn: " : "Sources: "}${sources.map((s) => s.title).filter(Boolean).join(" · ")}`
              : "";
          rawPlan.answer = text.trim().slice(0, 2200) + srcLine;
          via = `${via}+search`;
        }
      } catch {
        // Keep model's existing answer if web grounding fails
      }
    }

    const hasLeftOut = Array.isArray(body?.left) && body.left.length > 0;
    const replyContextText =
      body?.reply_to && typeof body.reply_to === "object"
        ? `${body.reply_to.asked ?? ""} ${body.reply_to.answered ?? ""}`
        : "";
    const allowPointsWithoutKeyword = Boolean(
      replyContextText && hasExplicitPointsOrStarsWord(replyContextText),
    );
    const allowRegisterWithoutKeyword = Boolean(
      replyContextText && hasExplicitAttendanceWord(replyContextText),
    );
    let normalized = normalizePinkyPlan(rawPlan, ctx, {
      conv: body?.conv === true,
      hasLeftOut,
      instruction: ins,
      allowPointsWithoutKeyword,
      allowRegisterWithoutKeyword,
      replyContext: replyContextText,
    });

    if (normalized.more && !guardrailBlocked) {
      emitPinkyTrace({
        event: "hec_pinky_trace",
        trace_id: traceId,
        mode: safeMode,
        caller_role: callerRole,
        prompt_version: PINKY_PROMPT_VERSION,
        prompt_hash: PINKY_PROMPT_HASH,
        kb_version: ACTIVE_KB_VERSION,
        router_tier: routerTier,
        model: stats.model || via,
        cache_hit: false,
        rag_chunk_ids: ragChunkIds,
        no_verified_context: noVerifiedContext,
        step_ops: [],
        hitl_required: false,
        guardrail_blocked: false,
        guardrail_categories: [],
        latency_ms: Math.max(0, Math.round(performance.now() - t0)),
      });
      return jsonResp({ more: true, steps: [], via }, 200, timing, undefined, traceId);
    }

    // Layer 6: 1-pass auto-repair escalates to `gemini-2.5-flash` (`G_ESCALATED_MODELS`) when `bad.length > 0`
    if (normalized.bad.length > 0 && !guardrailBlocked) {
      routerTier = "escalated";
      try {
        const repairPrompt =
          `${prompt}\n\nYOUR PREVIOUS JSON HAD INVALID STEPS THAT COULD NOT RUN: ${JSON.stringify(normalized.bad).slice(0, 2000)}\n` +
          `Rewrite your complete JSON response using ONLY the exact valid step shapes above (max ${MAX_PINKY_STEPS_PER_TURN} steps).`;
        const repaired = await askJsonLadder(gkey, groqKey, repairPrompt, budget, stats, {
          systemInstruction,
          models: G_ESCALATED_MODELS,
          timeoutMs: 9_000,
        });
        const second = normalizePinkyPlan(repaired.parsed, ctx, {
          conv: body?.conv === true,
          instruction: ins,
          allowPointsWithoutKeyword,
          allowRegisterWithoutKeyword,
          replyContext: replyContextText,
        });
        if (second.steps.length > normalized.steps.length && second.bad.length <= normalized.bad.length) {
          normalized = {
            ...second,
            say: second.say || normalized.say,
            answer: normalized.answer || second.answer,
          };
          via = `${via}+fix:${repaired.via}`;
        }
      } catch {
        // Keep first pass and surface `lost` steps honestly
      }
    }

    // Layer 3: Deterministic DOM `map` ID allowlisting, 12-step cap, and batch HITL calculation
    let boundedSteps = normalized.steps;
    if (guardrailBlocked) {
      // Layer 5: Strip ALL state-mutating and DOM-manipulation steps when injection is flagged/blocked
      boundedSteps = boundedSteps.filter(
        (st: any) => !PINKY_MUTATING_AND_DOM_OPS.has(String(st?.do || "")),
      );
    }
    const bounds = evaluatePinkyPlanBounds(boundedSteps, ctx);
    const finalSteps = bounds.steps;

    // Layer 5: Outbound PII / secret / UUID / canary masking on `say` and `answer`
    const rawSay = guardrailBlocked ? buildGuardrailRefusalSay(body?.lang) : normalized.say;
    const finalSay = sanitizeOutboundReply(rawSay, callerRole);
    const finalAnswer = normalized.answer
      ? sanitizeOutboundReply(normalized.answer, callerRole)
      : undefined;

    // Layer 6: Store ONLY pure non-contextual general Q&A responses
    if (
      cacheKey &&
      !guardrailBlocked &&
      finalSteps.length === 0 &&
      !normalized.more &&
      !normalized.end &&
      !normalized.none &&
      !normalized.notFound.length &&
      !normalized.bad.length &&
      !bounds.hitlRequired &&
      Boolean(finalAnswer || finalSay)
    ) {
      storePinkyQaCache(cacheKey, {
        say: finalSay,
        ...(finalAnswer ? { answer: finalAnswer } : {}),
        model: stats.model || GEMINI_FAST,
        via,
        ragChunkIds,
        noVerifiedContext,
      });
    }

    const stepOps = finalSteps.map((s: any) => String(s?.do || "")).filter(Boolean);

    // Layer 7: Privacy-safe structured trace (ZERO spoken words, student names, say, answer, or audio bytes)
    emitPinkyTrace({
      event: "hec_pinky_trace",
      trace_id: traceId,
      mode: safeMode,
      caller_role: callerRole,
      prompt_version: PINKY_PROMPT_VERSION,
      prompt_hash: PINKY_PROMPT_HASH,
      kb_version: ACTIVE_KB_VERSION,
      router_tier: routerTier,
      model: stats.model || via,
      cache_hit: false,
      rag_chunk_ids: ragChunkIds,
      no_verified_context: noVerifiedContext,
      step_ops: stepOps,
      hitl_required: bounds.hitlRequired,
      guardrail_blocked: guardrailBlocked,
      guardrail_categories: guardrailCategories,
      latency_ms: Math.max(0, Math.round(performance.now() - t0)),
    });

    return jsonResp(
      {
        assistant: PINKY_CONFIG.assistantName,
        ...(fusedHeardText ? { heard: sanitizeOutboundReply(fusedHeardText, callerRole) } : {}),
        say: finalSay,
        ...(finalAnswer ? { answer: finalAnswer } : {}),
        steps: finalSteps,
        via,
        ...(deduplicated ? { again: true } : {}),
        ...(normalized.end ? { end: true } : {}),
        ...(normalized.none ? { none: true } : {}),
        ...(normalized.asks.length && !guardrailBlocked ? { asks: normalized.asks } : {}),
        ...(normalized.cant.length ? { cant: normalized.cant } : {}),
        ...(normalized.lost.length ? { lost: normalized.lost } : {}),
        ...(normalized.notFound.length ? { notFound: normalized.notFound } : {}),
        prompt_version: PINKY_PROMPT_VERSION,
        prompt_hash: PINKY_PROMPT_HASH,
        kb_version: ACTIVE_KB_VERSION,
        caller_role: callerRole,
        router_tier: routerTier,
        cache_hit: false,
        rag_chunk_ids: ragChunkIds,
        no_verified_context: noVerifiedContext,
        hitl_required: bounds.hitlRequired,
        ...(bounds.hitlReason ? { hitl_reason: bounds.hitlReason } : {}),
        guardrail_blocked: guardrailBlocked,
        ...(guardrailCategories.length ? { guardrail_categories: guardrailCategories } : {}),
      },
      200,
      timing,
      undefined,
      traceId,
    );
  }

  return jsonResp({ error: "unknown_mode" }, 400, timing, undefined, traceId);
});
