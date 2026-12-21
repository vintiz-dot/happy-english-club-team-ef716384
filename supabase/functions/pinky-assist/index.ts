/**
 * `pinky-assist` — Server endpoints for Pinky, the voice & classroom assistant in HEC LMS.
 *
 * Security & architecture:
 *   - Guarded up front by `requireSpender` (`_lib/ai-gate.ts`) for `STAFF_ROLES` (`teacher`, `admin`).
 *   - Read-only / stateless: NEVER writes to any database table and NEVER uses SERVICE_ROLE for data.
 *     Every point award, attendance update, and tool action is executed by the browser as the
 *     signed-in teacher/admin under RLS.
 *   - Never logs spoken words, student names, prompts, or audio bytes.
 *   - Reads assistantName ("Pinky"), wakePhrase ("hey pinky"), and appName ("HEC LMS") from the
 *     single canonical config file (`../_lib/pinky-config.ts`).
 */

import { requireSpender, STAFF_ROLES } from "../_lib/ai-gate.ts";
import { recordLlmUsage, resolveTaskConfig, runLlmJson } from "../_lib/llm-router.ts";
import { PINKY_CONFIG } from "../_lib/pinky-config.ts";
import {
  buildHearPrompt,
  buildPinkyHelperPrompt,
  buildSaySystemPrompt,
  clipText,
  extractNormalizedContext,
  normalizePinkyPlan,
} from "../_lib/pinky-prompt.ts";

const CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Expose-Headers": "X-PK-Ms, x-sb-edge-region",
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
const G_PLAN_MODELS = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-2.5-flash-lite"] as const;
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

interface TimingStats {
  calls: number;
  aiMs: number;
  inTok: number;
  outTok: number;
  thinkTok: number;
  model: string;
}

function jsonResp(
  payload: unknown,
  status = 200,
  timing?: { t0: number; tGate: number; stats: TimingStats },
  extraHeaders?: Record<string, string>,
): Response {
  const headers: Record<string, string> = {
    ...CORS,
    "Content-Type": "application/json",
    ...(extraHeaders ?? {}),
  };
  if (timing) {
    const total = Math.round(performance.now() - timing.t0);
    const m = timing.stats.model.replace(/[^\w.:/-]/g, "").slice(0, 60);
    headers["X-PK-Ms"] =
      `g=${timing.tGate};a=${Math.round(timing.stats.aiMs)};t=${total};` +
      `k=${timing.stats.thinkTok};i=${timing.stats.inTok};o=${timing.stats.outTok};n=${timing.stats.calls};m=${m}`;
  }
  return new Response(JSON.stringify(payload), { status, headers });
}

function stripFences(raw: string): string {
  return raw.replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, "").trim();
}

async function callGeminiOnce(
  gkey: string,
  opts: {
    model: string;
    content: string;
    budget: number;
    audioBase64?: string;
    images?: string[];
    json?: boolean;
    tools?: unknown[];
    timeoutMs?: number;
  },
  stats: TimingStats,
): Promise<{ text: string; sources?: Array<{ title: string; uri: string }> }> {
  const t0 = performance.now();
  const gen: Record<string, unknown> = { maxOutputTokens: opts.budget };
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
    return fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${opts.model}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": gkey },
        signal: AbortSignal.timeout(opts.timeoutMs ?? 12_000),
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: opts.content }, ...mediaParts] }],
          generationConfig: cfg,
          ...(opts.tools ? { tools: opts.tools } : {}),
        }),
      },
    );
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

async function askJsonLadder(
  gkey: string,
  groqKey: string,
  content: string,
  budget: number,
  stats: TimingStats,
  opts: { images?: string[]; timeoutMs?: number } = {},
): Promise<{ parsed: any; via: string }> {
  const cfg = await resolveTaskConfig("pinky-assist:helper", {
    functionName: "pinky-assist",
    provider: "google",
    modelId: G_PLAN_MODELS[0],
    mode: "fast",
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
        modelId: G_PLAN_MODELS[0],
        mode: "fast",
        maxTokens: Math.max(1536, budget),
      },
      system: "",
      userContent,
      maxTokens: Math.max(1536, budget),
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

  const planModels = cfg.hasOverride && cfg.provider === "google"
    ? [cfg.modelId, ...G_PLAN_MODELS.filter((m) => m !== cfg.modelId)]
    : [...G_PLAN_MODELS];

  let lastErr: unknown = null;
  if (gkey) {
    for (const model of planModels) {
      let curBudget = Math.max(1536, budget);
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
            curBudget = Math.min(16_000, curBudget * 2);
            continue;
          }
          if (msg === "Gemini_404" || msg === "Gemini_400") {
            break; // try next model in ladder
          }
          if (attempt === 1 && (msg === "Gemini_500" || msg === "Gemini_503")) {
            await new Promise((r) => setTimeout(r, 600));
            continue;
          }
          break;
        }
      }
    }
  }

  if (groqKey && !(opts.images && opts.images.length)) {
    const t0 = performance.now();
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${groqKey}`,
      },
      signal: AbortSignal.timeout(opts.timeoutMs ?? 10_000),
      body: JSON.stringify({
        model: GROQ_MODEL,
        temperature: 0.1,
        max_tokens: budget,
        response_format: { type: "json_object" },
        messages: [{ role: "user", content }],
      }),
    });
    stats.calls += 1;
    stats.aiMs += performance.now() - t0;
    stats.model = GROQ_MODEL;
    if (res.ok) {
      const j = await res.json();
      const text = String(j?.choices?.[0]?.message?.content ?? "");
      stats.inTok += Number(j?.usage?.prompt_tokens) || 0;
      stats.outTok += Number(j?.usage?.completion_tokens) || 0;
      return { parsed: JSON.parse(stripFences(text)), via: "groq" };
    }
    lastErr = new Error(`Groq_${res.status}`);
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

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS });
  }
  if (req.method !== "POST") {
    return jsonResp({ error: "method_not_allowed" }, 405);
  }

  const t0 = performance.now();
  const spender = await requireSpender(req, CORS, GATE);
  if (spender instanceof Response) return spender;
  const tGate = Math.round(performance.now() - t0);

  let raw = "";
  let body: any = null;
  try {
    raw = await req.text();
    body = JSON.parse(raw);
  } catch {
    return jsonResp({ error: "bad_json" }, 400);
  }

  const mode = String(body?.mode || "helper");
  const maxBytes = mode === "hear" ? 2_400_000 : mode === "helper" ? 3_000_000 : 700_000;
  if (raw.length > maxBytes) {
    return jsonResp({ error: "too_big" }, 413);
  }

  const gkey = Deno.env.get("GEMINI_API_KEY") || "";
  const groqKey = Deno.env.get("GROQ_API_KEY") || "";
  const stats: TimingStats = { calls: 0, aiMs: 0, inTok: 0, outTok: 0, thinkTok: 0, model: "" };
  const timing = { t0, tGate, stats };

  /* ---- mode: "ai_status" — health check ---- */
  if (mode === "ai_status") {
    const out: Record<string, unknown> = {
      assistant: PINKY_CONFIG.assistantName,
      wakePhrase: PINKY_CONFIG.wakePhrase,
      app: PINKY_CONFIG.appName,
      groq: Boolean(groqKey),
      gemini: gkey ? "set" : "none",
    };
    if (gkey) {
      try {
        const { text } = await callGeminiOnce(
          gkey,
          {
            model: G_PLAN_MODELS[0],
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
    return jsonResp(out, 200, timing);
  }

  /* ---- mode: "live_secs" — on-device fast-path live audio duration receipt ---- */
  if (mode === "live_secs") {
    const secs = Math.min(90, Math.max(0, Number(body?.live_secs) || 0));
    return jsonResp({ ok: true, secs }, 200, timing);
  }

  /* ---- mode: "live_token" — single-use Gemini Live streaming transcription token ---- */
  if (mode === "live_token") {
    if (!gkey) return jsonResp({ error: "no_gemini_key" }, 503, timing);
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
        return jsonResp({ error: "live_unavailable", st: r.st }, 503, timing);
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
      );
    } catch {
      return jsonResp({ error: "live_unavailable" }, 503, timing);
    }
  }

  /* ---- mode: "voice" — Pinky's live / neural spoken voice ---- */
  if (mode === "voice") {
    if (!gkey) return jsonResp({ error: "no_gemini_key" }, 503, timing);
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
          return jsonResp({ error: "voice_unavailable", st: r.st }, 503, timing);
        }
        return jsonResp(
          { token: r.parsed.name, setup, locked: r.lock, model: G_LIVE_SAY },
          200,
          timing,
        );
      } catch {
        return jsonResp({ error: "voice_unavailable" }, 503, timing);
      }
    }

    const text = clipText(body?.text, 600);
    if (!text) return jsonResp({ error: "empty" }, 400, timing);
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
      if (!up.ok) return jsonResp({ error: "tts_failed", st: up.status }, 503, timing);
      const data = await up.json();
      const chunks: string[] = [];
      collectTtsAudioChunks(data, chunks);
      const pcmParts = chunks.map(ttsPcmFromBase64).filter((p) => p.length > 0);
      const totalBytes = pcmParts.reduce((s, p) => s + p.length, 0);
      if (!totalBytes) return jsonResp({ error: "tts_empty" }, 503, timing);
      const merged = new Uint8Array(totalBytes);
      let off = 0;
      for (const p of pcmParts) {
        merged.set(p, off);
        off += p.length;
      }
      return new Response(merged, {
        headers: {
          ...CORS,
          "Content-Type": "audio/l16;rate=24000",
          "Cache-Control": "no-store",
        },
      });
    } catch {
      return jsonResp({ error: "tts_failed" }, 503, timing);
    }
  }

  /* ---- mode: "hear" — two-ear bilingual English + Vietnamese WAV transcription ---- */
  if (mode === "hear") {
    const b64 = String(body?.audio || "");
    if (!b64 || b64.length > 1_600_000) {
      return jsonResp({ error: "bad_audio" }, 400, timing);
    }
    let bytes: Uint8Array;
    try {
      const bin = atob(b64);
      bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    } catch {
      return jsonResp({ error: "bad_audio" }, 400, timing);
    }

    const lang = body?.lang === "vi" || body?.lang === "en" ? body.lang : null;
    const prompt = clipText(body?.prompt, 800);
    const names = clipText(body?.names, 1500) || prompt;
    // Reject non-Latin/non-Vietnamese script hallucinations
    const OTHER_SCRIPTS = /[\u0370-\u03ff\u0400-\u04ff\u0590-\u05ff\u0600-\u06ff\u0900-\u097f\u0e00-\u0e7f\u1100-\u11ff\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;

    if (gkey && body?.engine !== "whisper") {
      const hearCfg = await resolveTaskConfig("pinky-assist:hear", {
        functionName: "pinky-assist",
        provider: "google",
        modelId: G_PLAN_MODELS[0],
        mode: "instant",
      });
      const hearModels = hearCfg.hasOverride && hearCfg.provider === "google"
        ? [hearCfg.modelId, ...G_PLAN_MODELS.filter((m) => m !== hearCfg.modelId)]
        : [...G_PLAN_MODELS];
      const ask = buildHearPrompt({ lang, names }, PINKY_CONFIG);
      const timeoutMs = Math.min(12_000, 4_500 + Math.round(bytes.length / 32_000) * 260);
      for (const model of hearModels) {
        try {
          const prevIn = stats.inTok;
          const prevOut = stats.outTok;
          const callT0 = Date.now();
          const { text } = await callGeminiOnce(
            gkey,
            { model, content: ask, budget: 1024, audioBase64: b64, timeoutMs },
            stats,
          );
          recordLlmUsage({
            taskKey: "pinky-assist:hear",
            functionName: "pinky-assist",
            provider: "google",
            modelId: model,
            mode: hearCfg.mode,
            inputTokens: stats.inTok - prevIn,
            outputTokens: stats.outTok - prevOut,
            latencyMs: Date.now() - callT0,
            status: "ok",
          });
          const parsed = JSON.parse(stripFences(text));
          const heardText = clipText(parsed?.text, 1000);
          if (!OTHER_SCRIPTS.test(heardText)) {
            return jsonResp({ text: heardText, via: "gemini" }, 200, timing);
          }
          break;
        } catch (err) {
          const msg = String((err as Error)?.message || err);
          if (msg === "Gemini_404" || msg === "Gemini_400") continue;
          break;
        }
      }
    }

    if (groqKey) {
      for (const model of ["whisper-large-v3-turbo", "whisper-large-v3"]) {
        const fd = new FormData();
        fd.append("file", new File([bytes], "speech.wav", { type: "audio/wav" }));
        fd.append("model", model);
        fd.append("response_format", "json");
        fd.append("temperature", "0");
        if (prompt) fd.append("prompt", prompt);
        if (lang) fd.append("language", lang);
        const w0 = performance.now();
        try {
          const rr = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
            method: "POST",
            headers: { Authorization: `Bearer ${groqKey}` },
            body: fd,
            signal: AbortSignal.timeout(Math.min(14_000, 6_000 + Math.round(bytes.length / 32_000) * 300)),
          });
          stats.calls += 1;
          stats.aiMs += performance.now() - w0;
          stats.model = model;
          if (rr.status === 404 || rr.status === 400) continue;
          if (!rr.ok) break;
          const j = await rr.json().catch(() => ({}));
          const heardText = clipText(j?.text, 1000);
          if (!OTHER_SCRIPTS.test(heardText)) {
            return jsonResp({ text: heardText, via: "whisper" }, 200, timing);
          }
        } catch {
          break;
        }
      }
    }

    return jsonResp({ text: "", via: "none" }, 200, timing);
  }

  /* ---- mode: "helper" — Pinky's AI planner & classroom Q&A ---- */
  if (mode === "helper") {
    const ins = clipText(body?.instruction, 700);
    if (!ins) return jsonResp({ error: "empty_instruction" }, 400, timing);

    const deduplicated = noteRequestKey(body?.rk, spender.userId ?? "staff");
    const ctx = extractNormalizedContext(body);
    const images = (Array.isArray(body?.images) ? body.images : [])
      .slice(0, 3)
      .map((x: unknown) => String(x || ""))
      .filter((x: string) => x.length > 200 && x.length < 1_300_000 && /^[A-Za-z0-9+/=]+$/.test(x));

    const prompt = buildPinkyHelperPrompt(body, PINKY_CONFIG, ctx);
    const budget = images.length ? 3000 : 2200;

    let rawPlan: any;
    let via = "";
    try {
      const res = await askJsonLadder(gkey, groqKey, prompt, budget, stats, {
        images: images.length ? images : undefined,
        timeoutMs: images.length ? 22_000 : 10_000,
      });
      rawPlan = res.parsed;
      via = res.via;
    } catch (err) {
      const msg = String((err as Error)?.message || err);
      const busy = /429/.test(msg);
      return jsonResp(
        { error: busy ? "busy" : "unavailable", ...(busy ? { retry: 12 } : {}) },
        busy ? 429 : 503,
        timing,
      );
    }

    // Optional Google Search grounding when the model requests current web lookup on a question
    if (rawPlan?.web === true && gkey && (!Array.isArray(rawPlan?.steps) || !rawPlan.steps.length)) {
      const query = clipText(rawPlan.search, 140) || ins;
      const vi = body?.lang === "vi";
      try {
        const { text, sources } = await callGeminiOnce(
          gkey,
          {
            model: G_PLAN_MODELS[1],
            budget: 1200,
            json: false,
            tools: [{ googleSearch: {} }],
            timeoutMs: 18_000,
            content: `You are ${PINKY_CONFIG.assistantName}, the classroom assistant in ${PINKY_CONFIG.appName}. Answer the teacher's question plainly and briefly in ${vi ? "Vietnamese" : "English"} using Google Search for current facts; state facts, not raw URLs.\nQuestion: ${query}`,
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
    let normalized = normalizePinkyPlan(rawPlan, ctx, {
      conv: body?.conv === true,
      hasLeftOut,
    });

    if (normalized.more) {
      return jsonResp({ more: true, steps: [], via }, 200, timing);
    }

    // 1-pass auto-repair if the model emitted malformed step shapes
    if (normalized.bad.length > 0) {
      try {
        const repairPrompt =
          `${prompt}\n\nYOUR PREVIOUS JSON HAD INVALID STEPS THAT COULD NOT RUN: ${JSON.stringify(normalized.bad).slice(0, 2000)}\n` +
          `Rewrite your complete JSON response using ONLY the exact valid step shapes above.`;
        const repaired = await askJsonLadder(gkey, groqKey, repairPrompt, budget, stats, {
          timeoutMs: 9_000,
        });
        const second = normalizePinkyPlan(repaired.parsed, ctx, { conv: body?.conv === true });
        if (second.steps.length > normalized.steps.length && second.bad.length <= normalized.bad.length) {
          normalized = {
            ...second,
            say: second.say || normalized.say,
            answer: normalized.answer || second.answer,
          };
          via = `${via}+fix`;
        }
      } catch {
        // Keep first pass and surface `lost` steps honestly
      }
    }

    return jsonResp(
      {
        assistant: PINKY_CONFIG.assistantName,
        say: normalized.say,
        ...(normalized.answer ? { answer: normalized.answer } : {}),
        steps: normalized.steps,
        via,
        ...(deduplicated ? { again: true } : {}),
        ...(normalized.end ? { end: true } : {}),
        ...(normalized.none ? { none: true } : {}),
        ...(normalized.asks.length ? { asks: normalized.asks } : {}),
        ...(normalized.cant.length ? { cant: normalized.cant } : {}),
        ...(normalized.lost.length ? { lost: normalized.lost } : {}),
        ...(normalized.notFound.length ? { notFound: normalized.notFound } : {}),
      },
      200,
      timing,
    );
  }

  return jsonResp({ error: "unknown_mode" }, 400, timing);
});
