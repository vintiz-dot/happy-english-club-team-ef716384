/**
 * HEC Google Cloud Run Worker (Free Tier: 2M requests/month, Asia-Southeast1)
 * ===========================================================================
 * Offloads heavy compute, audio generation, AI calls, PDF creation, and external
 * scheduled database recovery away from Supabase Nano (0.5 GB):
 *
 *   GET  /healthz                 Health & enabled capability check
 *   POST /v1/tts                  Unified neural TTS (OpenAI / Gemini / Google TTS -> R2 cache)
 *   POST /v1/ai                   Long-running AI tasks (Gemini / OpenAI) for staff & grading
 *   POST /v1/pdf                  Fast pure-JS A4 PDF generator (lesson packs, cards, reports)
 *   POST /v1/cron/nightly-db-health  External Google Cloud Scheduler DB watchdog & auto-recovery
 *   POST /v1/live/pulse           Optional Firebase RTDB non-PII live pulse relay
 */
import http from "node:http";
import {
  GOOGLE_TTS_DEFAULT_EN_VOICE,
  GOOGLE_TTS_DEFAULT_VI_VOICE,
  corsOriginFor,
  decideDbWatchdogAction,
  googleSpeakingRate,
  normalizeGameSpeechText,
  normalizePace,
  parsePrometheusSwapMb,
  pickGoogleTtsVoice,
  synthesizeWithFallback,
  timingSafeMatch,
  ttsCacheHash,
} from "./helpers.mjs";
import { buildSimplePdfBuffer } from "./pdf.mjs";

const PORT = Number(process.env.PORT || 8080);
const SUPABASE_URL = (process.env.SUPABASE_URL || "https://aswgmbefikhsnhogtryv.supabase.co").replace(/\/+$/, "");
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || "";
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const SUPABASE_MGMT_TOKEN = process.env.SUPABASE_MGMT_TOKEN || "";
const SUPABASE_PROJECT_REF = process.env.SUPABASE_PROJECT_REF || "aswgmbefikhsnhogtryv";
const HEC_WORKER_SECRET = process.env.HEC_WORKER_SECRET || "";
const HEC_FILES_URL = (process.env.HEC_FILES_URL || "https://hec-files.vintizfjes.workers.dev").replace(/\/+$/, "");
const HEC_FILES_SERVER_KEY = process.env.HEC_FILES_SERVER_KEY || "";
const OPENAI_API_KEY = process.env.OPENAI_API_KEY || "";
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || "";
const GOOGLE_TTS_API_KEY = process.env.GOOGLE_TTS_API_KEY || "";
const GCP_PROJECT_ID = process.env.GCP_PROJECT_ID || process.env.GOOGLE_CLOUD_PROJECT || "hec-live-sync";
const FIREBASE_DATABASE_URL = (process.env.FIREBASE_DATABASE_URL || "").replace(/\/+$/, "");
const FIREBASE_DATABASE_SECRET = process.env.FIREBASE_DATABASE_SECRET || "";

const MAX_BODY_BYTES = 2 * 1024 * 1024;

function corsHeaders(req) {
  const origin = corsOriginFor(req.headers.origin || "");
  return {
    ...(origin ? { "Access-Control-Allow-Origin": origin, Vary: "Origin" } : {}),
    "Access-Control-Allow-Headers": "authorization, content-type, x-worker-secret",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  };
}

function sendJson(req, res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    ...corsHeaders(req),
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
  });
  res.end(payload);
}

async function readJsonBody(req) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > MAX_BODY_BYTES) throw Object.assign(new Error("Payload too large"), { status: 413 });
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  return raw ? JSON.parse(raw) : {};
}

/** Verifies caller via Supabase JWT (browser) OR shared x-worker-secret (Cloud Scheduler). */
async function authenticateCaller(req, { requireStaff = false, allowScheduler = false } = {}) {
  const workerSec = req.headers["x-worker-secret"];
  if (allowScheduler && HEC_WORKER_SECRET && timingSafeMatch(HEC_WORKER_SECRET, workerSec)) {
    return { kind: "scheduler", userId: "cloud-scheduler", roles: new Set(["admin"]) };
  }
  const auth = String(req.headers.authorization || "");
  const token = auth.replace(/^Bearer\s+/i, "").trim();
  if (!token || !SUPABASE_ANON_KEY) return null;

  const userRes = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: { Authorization: `Bearer ${token}`, apikey: SUPABASE_ANON_KEY },
    signal: AbortSignal.timeout(8000),
  }).catch(() => null);
  if (!userRes || !userRes.ok) return null;
  const user = await userRes.json().catch(() => null);
  if (!user?.id) return null;

  const roles = new Set();
  if (requireStaff && SUPABASE_SERVICE_ROLE_KEY) {
    const rRes = await fetch(`${SUPABASE_URL}/rest/v1/user_roles?select=role&user_id=eq.${encodeURIComponent(user.id)}`, {
      headers: {
        apikey: SUPABASE_SERVICE_ROLE_KEY,
        Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
      },
      signal: AbortSignal.timeout(6000),
    }).catch(() => null);
    if (rRes?.ok) {
      const rows = await rRes.json().catch(() => []);
      for (const row of Array.isArray(rows) ? rows : []) {
        if (row?.role) roles.add(String(row.role));
      }
    }
    if (!roles.has("admin") && !roles.has("teacher")) {
      return { kind: "forbidden", userId: user.id, roles };
    }
  }
  return { kind: "user", userId: user.id, roles };
}

let cachedGcpToken = { token: "", expiresAt: 0 };

/** Obtains a Google Cloud OAuth2 access token from Cloud Run's built-in metadata server (keyless). */
async function getGcpAccessToken() {
  if (cachedGcpToken.token && Date.now() < cachedGcpToken.expiresAt - 120_000) {
    return cachedGcpToken.token;
  }
  const res = await fetch(
    "http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token",
    {
      headers: { "Metadata-Flavor": "Google" },
      signal: AbortSignal.timeout(4000),
    },
  );
  if (!res.ok) throw new Error(`GCP metadata token HTTP ${res.status}`);
  const j = await res.json();
  if (!j?.access_token) throw new Error("GCP metadata returned no access_token");
  cachedGcpToken = {
    token: String(j.access_token),
    expiresAt: Date.now() + Number(j.expires_in || 3600) * 1000,
  };
  return cachedGcpToken.token;
}

/** Primary TTS: Google Cloud Text-to-Speech (Neural2 — 1M free characters/month, English + Vietnamese). */
async function synthesizeGoogleTtsMp3({ text, ssml, pace, voiceSpec }) {
  const endpoint = GOOGLE_TTS_API_KEY
    ? `https://texttospeech.googleapis.com/v1/text:synthesize?key=${encodeURIComponent(GOOGLE_TTS_API_KEY)}`
    : "https://texttospeech.googleapis.com/v1/text:synthesize";
  const headers = { "Content-Type": "application/json" };
  if (!GOOGLE_TTS_API_KEY) {
    const token = await getGcpAccessToken();
    headers.Authorization = `Bearer ${token}`;
    headers["x-goog-user-project"] = GCP_PROJECT_ID;
  }
  const res = await fetch(endpoint, {
    method: "POST",
    headers,
    body: JSON.stringify({
      input: ssml ? { ssml } : { text },
      voice: {
        languageCode: voiceSpec.languageCode,
        name: voiceSpec.name,
      },
      audioConfig: {
        audioEncoding: "MP3",
        speakingRate: googleSpeakingRate(pace),
      },
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Google Cloud TTS HTTP ${res.status}: ${errText.slice(0, 180)}`);
  }
  const j = await res.json().catch(() => ({}));
  if (!j?.audioContent) throw new Error("Google Cloud TTS returned empty audioContent");
  const bytes = Buffer.from(String(j.audioContent), "base64");
  if (!bytes.length) throw new Error("Google Cloud TTS decoded 0 bytes");
  return { bytes, provider: "google-cloud-tts", voice: voiceSpec.name };
}

/** Automatic fallback TTS: OpenAI neural voices (gpt-4o-mini-tts -> tts-1). */
async function synthesizeOpenAiMp3(text, pace) {
  if (!OPENAI_API_KEY) throw new Error("OPENAI_API_KEY not configured on Cloud Run worker");
  const speed = pace === "slow" ? 0.84 : pace === "brisk" ? 1.04 : 0.94;
  for (const model of ["gpt-4o-mini-tts", "tts-1"]) {
    const res = await fetch("https://api.openai.com/v1/audio/speech", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${OPENAI_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        voice: "coral",
        input: text,
        response_format: "mp3",
        speed,
      }),
      signal: AbortSignal.timeout(25000),
    });
    if (res.ok) {
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length > 0) return { bytes: buf, provider: `openai-fallback-${model}`, voice: "coral" };
    }
  }
  throw new Error("OpenAI fallback TTS failed across all models");
}

/** Unified TTS synthesizer: tries Google Cloud Text-to-Speech first, falls back to OpenAI voices automatically. */
async function synthesizeSpeechMp3({ text, ssml, pace, voiceSpec }) {
  return await synthesizeWithFallback({
    googleSynth: () => synthesizeGoogleTtsMp3({ text, ssml, pace, voiceSpec }),
    openAiSynth: OPENAI_API_KEY ? () => synthesizeOpenAiMp3(text || ssml.replace(/<[^>]+>/g, " ").trim(), pace) : null,
    onFallback: (err) => console.warn("hec-worker TTS falling back to OpenAI:", err.message),
  });
}

function hecFilesAuthHeaders() {
  if (HEC_FILES_SERVER_KEY) return { "x-hec-server-key": HEC_FILES_SERVER_KEY };
  if (SUPABASE_SERVICE_ROLE_KEY) {
    return {
      Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
      "x-hec-as": "service",
    };
  }
  return null;
}

/** Signs a read/write request against the Cloudflare R2 hec-files Worker. */
async function callHecFilesSign(body) {
  const auth = hecFilesAuthHeaders();
  if (!auth) return null;
  const res = await fetch(`${HEC_FILES_URL}/v1/sign`, {
    method: "POST",
    headers: { ...auth, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  }).catch(() => null);
  if (!res || !res.ok) return null;
  return await res.json().catch(() => null);
}

/** Checks whether a TTS MP3 clip already exists in R2; returns signed read URL on hit. */
async function findCachedR2Audio(objectPath) {
  const signed = await callHecFilesSign({ op: "read", bucket: "course-media", paths: [objectPath], ttl: 3600 });
  const url = signed?.urls?.[objectPath];
  if (!url) return null;
  const head = await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(6000) }).catch(() => null);
  return head?.ok ? url : null;
}

/** Uploads MP3 clip to Cloudflare R2 (hec-files) using SUPABASE_SERVICE_ROLE_KEY and returns a signed read URL. */
async function storeAndSignR2Audio(objectPath, mp3Bytes) {
  const dataUri = `data:audio/mpeg;base64,${mp3Bytes.toString("base64")}`;
  const writeSigned = await callHecFilesSign({
    op: "write",
    bucket: "course-media",
    path: objectPath,
    size: mp3Bytes.length,
    type: "audio/mpeg",
  });
  if (!writeSigned?.url) return dataUri;

  const up = await fetch(writeSigned.url, {
    method: "PUT",
    headers: {
      "Content-Type": "audio/mpeg",
      "Content-Length": String(mp3Bytes.length),
    },
    body: mp3Bytes,
    signal: AbortSignal.timeout(15000),
  }).catch(() => null);
  if (!up || !up.ok) return dataUri;

  const readSigned = await callHecFilesSign({ op: "read", bucket: "course-media", paths: [objectPath], ttl: 3600 });
  return readSigned?.urls?.[objectPath] || dataUri;
}

async function handleTts(req, res) {
  const caller = await authenticateCaller(req, { allowScheduler: true });
  if (!caller) return sendJson(req, res, 401, { error: "Unauthorized" });
  const body = await readJsonBody(req);
  const pace = normalizePace(body?.pace);
  const requestedVoice = typeof body?.voice === "string" ? body.voice : null;
  const requestedLang = typeof body?.lang === "string" ? body.lang : null;

  // Raw MP3 mode for server-to-server callers (e.g., Defend My Level / Supabase edge functions)
  if (body?.format === "mp3") {
    const rawSsml = typeof body?.ssml === "string" && body.ssml.trim().startsWith("<speak") ? body.ssml.trim().slice(0, 4500) : "";
    const line = normalizeGameSpeechText(body?.text);
    if (!rawSsml && !line) return sendJson(req, res, 400, { error: "text or ssml is required" });
    const voiceSpec = pickGoogleTtsVoice(line || rawSsml, requestedVoice, requestedLang);
    const { bytes, provider, voice } = await synthesizeSpeechMp3({
      text: line || undefined,
      ssml: rawSsml || undefined,
      pace,
      voiceSpec,
    });
    res.writeHead(200, {
      ...corsHeaders(req),
      "Content-Type": "audio/mpeg",
      "Content-Length": String(bytes.length),
      "X-TTS-Provider": provider,
      "X-TTS-Voice": voice,
      "Cache-Control": "no-store",
    });
    res.end(bytes);
    return;
  }

  const synthOne = async (raw) => {
    const line = normalizeGameSpeechText(raw);
    const voiceSpec = pickGoogleTtsVoice(line, requestedVoice, requestedLang);
    const hash = ttsCacheHash(line, pace, voiceSpec.name);
    const path = `game-tts/gtts-v2/${hash}.mp3`;
    const hitUrl = await findCachedR2Audio(path);
    if (hitUrl) {
      return { url: hitUrl, hash, cached: true, provider: "cloudrun-r2-cache", voice: voiceSpec.name };
    }
    const { bytes, provider, voice } = await synthesizeSpeechMp3({ text: line, pace, voiceSpec });
    const url = await storeAndSignR2Audio(path, bytes);
    return { url, hash, cached: false, provider, voice };
  };

  if (Array.isArray(body?.texts)) {
    const unique = [...new Set(body.texts.map(normalizeGameSpeechText).filter(Boolean))].slice(0, 8);
    const clips = {};
    for (const line of unique) {
      clips[line] = await synthOne(line);
    }
    return sendJson(req, res, 200, {
      clips,
      voice: requestedVoice || GOOGLE_TTS_DEFAULT_EN_VOICE,
      engine: "cloud-run",
    });
  }

  const line = normalizeGameSpeechText(body?.text);
  if (!line) return sendJson(req, res, 400, { error: "text is required" });
  const clip = await synthOne(line);
  return sendJson(req, res, 200, { ...clip, engine: "cloud-run" });
}

async function handleAi(req, res) {
  const caller = await authenticateCaller(req, { requireStaff: true, allowScheduler: true });
  if (!caller) return sendJson(req, res, 401, { error: "Unauthorized" });
  if (caller.kind === "forbidden") return sendJson(req, res, 403, { error: "Staff only" });

  const body = await readJsonBody(req);
  const provider = body?.provider === "gemini" ? "gemini" : "openai";
  const system = String(body?.system || "You are a helpful ESL education assistant.").slice(0, 6000);
  const prompt = String(body?.prompt || "").slice(0, 18000);
  if (!prompt) return sendJson(req, res, 400, { error: "prompt is required" });

  if (provider === "gemini") {
    if (!GEMINI_API_KEY) return sendJson(req, res, 503, { error: "GEMINI_API_KEY not configured" });
    const model = String(body?.model || "gemini-2.5-flash");
    const r = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: Number.isFinite(Number(body?.temperature)) ? Number(body.temperature) : 0.3,
            ...(body?.json ? { responseMimeType: "application/json" } : {}),
          },
        }),
        signal: AbortSignal.timeout(55000),
      },
    );
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return sendJson(req, res, 502, { error: j?.error?.message || `Gemini HTTP ${r.status}` });
    const text = j?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
    return sendJson(req, res, 200, { ok: true, provider: "gemini", model, text });
  }

  if (!OPENAI_API_KEY) return sendJson(req, res, 503, { error: "OPENAI_API_KEY not configured" });
  const model = String(body?.model || "gpt-4o-mini");
  const r = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${OPENAI_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      temperature: Number.isFinite(Number(body?.temperature)) ? Number(body.temperature) : 0.3,
      ...(body?.json ? { response_format: { type: "json_object" } } : {}),
      messages: [
        { role: "system", content: system },
        { role: "user", content: prompt },
      ],
    }),
    signal: AbortSignal.timeout(55000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) return sendJson(req, res, 502, { error: j?.error?.message || `OpenAI HTTP ${r.status}` });
  const text = j?.choices?.[0]?.message?.content || "";
  return sendJson(req, res, 200, { ok: true, provider: "openai", model, text });
}

async function handlePdf(req, res) {
  const caller = await authenticateCaller(req, { requireStaff: true, allowScheduler: true });
  if (!caller) return sendJson(req, res, 401, { error: "Unauthorized" });
  if (caller.kind === "forbidden") return sendJson(req, res, 403, { error: "Staff only" });
  const body = await readJsonBody(req);
  const pdfBuffer = buildSimplePdfBuffer(body);
  const filename = String(body?.filename || "hec-document.pdf").replace(/[^a-zA-Z0-9._-]/g, "_");
  res.writeHead(200, {
    ...corsHeaders(req),
    "Content-Type": "application/pdf",
    "Content-Disposition": `inline; filename="${filename}"`,
    "Content-Length": String(pdfBuffer.length),
    "Cache-Control": "no-store",
  });
  res.end(pdfBuffer);
}

async function handleNightlyDbHealth(req, res) {
  const caller = await authenticateCaller(req, { requireStaff: true, allowScheduler: true });
  if (!caller) return sendJson(req, res, 401, { error: "Unauthorized" });
  if (caller.kind === "forbidden") return sendJson(req, res, 403, { error: "Admin/scheduler only" });

  // 1. Probe Supabase Auth health from OUTSIDE Supabase
  let authOk = false;
  try {
    const h = await fetch(`${SUPABASE_URL}/auth/v1/health`, {
      headers: SUPABASE_ANON_KEY ? { apikey: SUPABASE_ANON_KEY } : {},
      signal: AbortSignal.timeout(10000),
    });
    authOk = h.ok;
  } catch {
    authOk = false;
  }

  // 2. Read swap metrics when reachable
  let swapMb = null;
  if (SUPABASE_SERVICE_ROLE_KEY) {
    try {
      const m = await fetch(`${SUPABASE_URL}/customer/v1/privileged/metrics`, {
        headers: { Authorization: `Basic ${Buffer.from(`service_role:${SUPABASE_SERVICE_ROLE_KEY}`).toString("base64")}` },
        signal: AbortSignal.timeout(12000),
      });
      if (m.ok) swapMb = parsePrometheusSwapMb(await m.text());
    } catch { /* metrics unavailable */ }
  }

  // 3. Check last restart & busy lesson status when reachable
  let hoursSinceLastRestart = Infinity;
  let busyLesson = false;
  if (authOk && SUPABASE_SERVICE_ROLE_KEY) {
    const headers = {
      apikey: SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
    };
    try {
      const lastRes = await fetch(
        `${SUPABASE_URL}/rest/v1/ops_db_restarts?select=at&outcome=eq.restarting&order=at.desc&limit=1`,
        { headers, signal: AbortSignal.timeout(8000) },
      );
      if (lastRes.ok) {
        const rows = await lastRes.json();
        const at = rows?.[0]?.at ? Date.parse(rows[0].at) : 0;
        if (at) hoursSinceLastRestart = (Date.now() - at) / 3.6e6;
      }
    } catch { /* keep Infinity */ }

    try {
      const twoHoursAgo = new Date(Date.now() - 2 * 3.6e6).toISOString();
      const recRes = await fetch(
        `${SUPABASE_URL}/rest/v1/class_recordings?select=id&status=in.(recording,uploading)&updated_at=gt.${encodeURIComponent(twoHoursAgo)}&limit=1`,
        { headers, signal: AbortSignal.timeout(8000) },
      );
      if (recRes.ok) {
        const rows = await recRes.json();
        if (Array.isArray(rows) && rows.length > 0) busyLesson = true;
      }
    } catch { /* ignore */ }
  }

  const now = new Date();
  const minsUtc = now.getUTCHours() * 60 + now.getUTCMinutes();
  const isNightWindowUtc = minsUtc >= 20 * 60 + 30 && minsUtc <= 22 * 60 + 30;
  const decision = decideDbWatchdogAction({
    authOk,
    swapMb,
    hoursSinceLastRestart,
    isNightWindowUtc,
    busyLesson,
  });

  if (decision.action === "restart") {
    if (!SUPABASE_MGMT_TOKEN) {
      return sendJson(req, res, 503, { ok: false, decision, error: "SUPABASE_MGMT_TOKEN not set" });
    }
    const r = await fetch(`https://api.supabase.com/v1/projects/${SUPABASE_PROJECT_REF}/restart`, {
      method: "POST",
      headers: { Authorization: `Bearer ${SUPABASE_MGMT_TOKEN}` },
      signal: AbortSignal.timeout(15000),
    });
    return sendJson(req, res, r.ok ? 200 : 502, {
      ok: r.ok,
      decision,
      swapMb,
      authOk,
      supabaseStatus: r.status,
    });
  }

  return sendJson(req, res, 200, { ok: true, decision, swapMb, authOk });
}

async function handleLivePulse(req, res) {
  const caller = await authenticateCaller(req, { requireStaff: true, allowScheduler: true });
  if (!caller) return sendJson(req, res, 401, { error: "Unauthorized" });
  if (caller.kind === "forbidden") return sendJson(req, res, 403, { error: "Staff only" });
  if (!FIREBASE_DATABASE_URL || !FIREBASE_DATABASE_SECRET) {
    return sendJson(req, res, 200, { ok: false, skipped: "firebase_not_configured" });
  }
  const body = await readJsonBody(req);
  const path = String(body?.path || "").replace(/^\/+|\/+$/g, "");
  if (!/^hec_live\/[a-z0-9/_-]+$/i.test(path)) {
    return sendJson(req, res, 400, { error: "Invalid live path" });
  }
  const url = `${FIREBASE_DATABASE_URL}/${path}.json?auth=${encodeURIComponent(FIREBASE_DATABASE_SECRET)}`;
  const r = await fetch(url, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...(body?.data && typeof body.data === "object" ? body.data : {}), updated_at: new Date().toISOString() }),
    signal: AbortSignal.timeout(4000),
  });
  return sendJson(req, res, r.ok ? 200 : 502, { ok: r.ok });
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.method === "OPTIONS") {
      res.writeHead(204, corsHeaders(req));
      res.end();
      return;
    }
    const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);

    if (req.method === "GET" && (url.pathname === "/v1/health" || url.pathname === "/healthz" || url.pathname === "/")) {
      return sendJson(req, res, 200, {
        ok: true,
        service: "hec-cloud-run-worker",
        capabilities: {
          tts: true,
          ai_openai: !!OPENAI_API_KEY,
          ai_gemini: !!GEMINI_API_KEY,
          pdf: true,
          db_watchdog: !!SUPABASE_MGMT_TOKEN,
          firebase_rtdb: !!(FIREBASE_DATABASE_URL && FIREBASE_DATABASE_SECRET),
          r2_cache: !!(HEC_FILES_SERVER_KEY || SUPABASE_SERVICE_ROLE_KEY),
        },
        tts_providers: {
          primary: "google-cloud-tts",
          fallback: OPENAI_API_KEY ? "openai" : null,
          default_voice: GOOGLE_TTS_DEFAULT_EN_VOICE,
          vietnamese_voice: GOOGLE_TTS_DEFAULT_VI_VOICE,
        },
        now: new Date().toISOString(),
      });
    }

    if (req.method === "POST" && url.pathname === "/v1/tts") return await handleTts(req, res);
    if (req.method === "POST" && url.pathname === "/v1/ai") return await handleAi(req, res);
    if (req.method === "POST" && url.pathname === "/v1/pdf") return await handlePdf(req, res);
    if (req.method === "POST" && url.pathname === "/v1/cron/nightly-db-health") return await handleNightlyDbHealth(req, res);
    if (req.method === "POST" && url.pathname === "/v1/live/pulse") return await handleLivePulse(req, res);

    return sendJson(req, res, 404, { error: "Not found" });
  } catch (err) {
    const status = Number(err?.status) || 500;
    console.error("hec-worker error:", err?.message || err);
    return sendJson(req, res, status, { error: err?.message || "Internal server error" });
  }
});

server.listen(PORT, () => {
  console.log(`hec-cloud-run-worker listening on :${PORT}`);
});
