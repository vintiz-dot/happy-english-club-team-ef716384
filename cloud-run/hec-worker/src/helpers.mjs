/**
 * Pure helper utilities for the HEC Google Cloud Run Worker.
 * Shared by src/server.mjs and unit tests (no side effects).
 */
import crypto from "node:crypto";

export const ALLOWED_ORIGIN_EXACT = new Set([
  "https://user.hanoienglish.com",
  "https://user.hanoienglish.vip",
  "http://localhost:8080",
  "http://localhost:5173",
]);

export const GOOGLE_TTS_DEFAULT_EN_VOICE = "en-US-Neural2-F";
export const GOOGLE_TTS_DEFAULT_VI_VOICE = "vi-VN-Neural2-A";

const GOOGLE_VOICE_ALIASES = {
  female: { name: "en-US-Neural2-F", languageCode: "en-US" },
  male: { name: "en-US-Neural2-D", languageCode: "en-US" },
  british_female: { name: "en-GB-Neural2-A", languageCode: "en-GB" },
  british_male: { name: "en-GB-Neural2-B", languageCode: "en-GB" },
  vietnamese: { name: "vi-VN-Neural2-A", languageCode: "vi-VN" },
  vietnamese_male: { name: "vi-VN-Neural2-D", languageCode: "vi-VN" },
};

const VIETNAMESE_CHAR_RE = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;
const GOOGLE_VOICE_NAME_RE = /^([a-z]{2}-[A-Z]{2})-[A-Za-z0-9-]+$/;

export function corsOriginFor(origin) {
  if (!origin) return "";
  if (ALLOWED_ORIGIN_EXACT.has(origin)) return origin;
  if (/^https:\/\/[a-z0-9-]+\.happy-class-mate\.pages\.dev$/i.test(origin)) return origin;
  return "";
}

export function timingSafeMatch(expected, presented) {
  if (!expected || !presented) return false;
  const a = Buffer.from(String(expected));
  const b = Buffer.from(String(presented));
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/** Matches supabase/functions/_lib/game-tts.ts normalization so R2 audio cache keys are 100% shared! */
export function normalizeGameSpeechText(raw) {
  return String(raw || "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/_{2,}/g, " ... ")
    .replace(/\s*[→⟶]\s*/g, ", ")
    .replace(/\s\/\s/g, ", ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 480);
}

export function normalizePace(raw) {
  return raw === "slow" || raw === "brisk" ? raw : "normal";
}

export function googleSpeakingRate(pace) {
  if (pace === "slow") return 0.82;
  if (pace === "brisk") return 1.06;
  return 0.94;
}

/** Picks the right Google Cloud Neural2 voice (supports explicit voice/alias or auto-detects Vietnamese vs English). */
export function pickGoogleTtsVoice(text, requestedVoice = null, requestedLang = null) {
  const reqV = typeof requestedVoice === "string" ? requestedVoice.trim() : "";
  if (reqV) {
    const alias = GOOGLE_VOICE_ALIASES[reqV.toLowerCase()];
    if (alias) return alias;
    const m = GOOGLE_VOICE_NAME_RE.exec(reqV);
    if (m) return { name: reqV, languageCode: m[1] };
  }
  const reqL = typeof requestedLang === "string" ? requestedLang.trim().toLowerCase() : "";
  if (reqL === "vi" || reqL === "vi-vn" || VIETNAMESE_CHAR_RE.test(String(text || ""))) {
    return { name: GOOGLE_TTS_DEFAULT_VI_VOICE, languageCode: "vi-VN" };
  }
  if (reqL === "en-gb") {
    return { name: "en-GB-Neural2-A", languageCode: "en-GB" };
  }
  return { name: GOOGLE_TTS_DEFAULT_EN_VOICE, languageCode: "en-US" };
}

export function ttsCacheHash(text, pace, voiceName = GOOGLE_TTS_DEFAULT_EN_VOICE) {
  return crypto
    .createHash("sha256")
    .update(`v2|${voiceName}|${pace}|${text}`)
    .digest("hex")
    .slice(0, 32);
}

/** Tries Google Cloud TTS primary first, then seamlessly falls back to OpenAI TTS if Google fails. */
export async function synthesizeWithFallback({ googleSynth, openAiSynth, onFallback }) {
  let googleErr = null;
  if (typeof googleSynth === "function") {
    try {
      const res = await googleSynth();
      if (res?.bytes && res.bytes.length > 0) return res;
      googleErr = new Error("Google Cloud TTS returned empty audio");
    } catch (err) {
      googleErr = err instanceof Error ? err : new Error(String(err));
    }
    if (typeof onFallback === "function") {
      try { onFallback(googleErr); } catch { /* ignore */ }
    }
  }
  if (typeof openAiSynth === "function") {
    const fallback = await openAiSynth();
    if (fallback?.bytes && fallback.bytes.length > 0) return fallback;
  }
  throw googleErr || new Error("TTS synthesis failed across both Google Cloud TTS and OpenAI fallback");
}

export function parsePrometheusSwapMb(metricsText) {
  const pick = (name) => {
    const m = new RegExp(`^${name}(?:\\{[^}]*\\})?\\s+([0-9.eE+-]+)`, "m").exec(metricsText);
    const n = m ? Number(m[1]) : NaN;
    return Number.isFinite(n) ? n : null;
  };
  const total = pick("node_memory_SwapTotal_bytes");
  const free = pick("node_memory_SwapFree_bytes");
  if (total == null || free == null) return null;
  return Math.round(Math.max(0, total - free) / 1048576);
}

/**
 * Decides whether the external Google Cloud Scheduler watchdog should restart Supabase Nano.
 * Mirrors + hardens db-nightly-restart so even a frozen DB (unresponsive auth/REST) is rescued.
 */
export function decideDbWatchdogAction({
  authOk,
  swapMb,
  hoursSinceLastRestart,
  isNightWindowUtc,
  busyLesson,
  swapThresholdMb = 400,
  maxHoursBetweenRestarts = 44,
}) {
  if (!authOk) {
    return { action: "restart", reason: "supabase_unresponsive_emergency_recovery" };
  }
  if (!isNightWindowUtc) {
    return { action: "noop", reason: "outside_nightly_window" };
  }
  if (busyLesson) {
    return { action: "skip", reason: "lesson_recording_or_lark_upload_active" };
  }
  if (hoursSinceLastRestart >= maxHoursBetweenRestarts) {
    return { action: "restart", reason: `overdue_${Math.round(hoursSinceLastRestart)}h` };
  }
  if (swapMb != null && swapMb >= swapThresholdMb) {
    return { action: "restart", reason: `swap_${swapMb}mb_above_${swapThresholdMb}mb` };
  }
  return { action: "skip", reason: `healthy_swap_${swapMb ?? "unknown"}mb` };
}
