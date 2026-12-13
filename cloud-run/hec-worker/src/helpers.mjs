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

export function ttsCacheHash(text, pace) {
  return crypto
    .createHash("sha256")
    .update(`v1|coral|${pace}|${text}`)
    .digest("hex")
    .slice(0, 32);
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
