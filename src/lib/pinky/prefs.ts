/**
 * Persistent device preferences and adaptive telemetry for Pinky.
 * Every storage key uses the `pk_` prefix.
 */
import { useSyncExternalStore } from "react";

export type PinkyLang = "en" | "vi";

export interface PinkyPrefs {
  /** UI, speech, and assistant answer language ("en" or "vi"). */
  lang: PinkyLang;
  /** Execute high-confidence classroom actions immediately without waiting for an extra confirmation tap. */
  autoDo: boolean;
  /** Read replies and confirmations aloud in English or Vietnamese. */
  speakReplies: boolean;
  /** Stream live neural voice from pinky-assist when available (falls back to natural browser voice). */
  liveVoice: boolean;
  /** Clean classroom background noise with RNNoise WASM before server audio fallback. */
  noiseClean: boolean;
  /** Stream live words during wake/talk commands for instant blue-word feedback and zero-wait transcripts. */
  liveHear: boolean;
  /** Show the floating Ask Pinky bar at the bottom of teaching screens. */
  barOpen: boolean;
}

const KEY_LANG = "pk_lang";
const KEY_AUTO_DO = "pk_auto_do";
const KEY_SPEAK = "pk_speak";
const KEY_LIVE_VOICE = "pk_live_voice";
const KEY_RNNOISE = "pk_rnnoise";
const KEY_LIVE_HEAR = "pk_live_hear";
const KEY_BAR_OPEN = "pk_bar_open";
const KEY_SR_DEAF = "pk_sr_deaf";
const KEY_SRV_MS = "pk_srv_ms";

export const PINKY_MODEL_CACHE = "hec-pinky-models-v1";
export const PINKY_HEADER_MS = "X-PK-Ms";

function detectDefaultLang(): PinkyLang {
  if (typeof document !== "undefined") {
    const htmlLang = (document.documentElement.lang || "").toLowerCase();
    if (htmlLang.startsWith("vi")) return "vi";
  }
  return "en";
}

function readBool(key: string, fallback: boolean): boolean {
  if (typeof localStorage === "undefined") return fallback;
  try {
    const v = localStorage.getItem(key);
    if (v === "1" || v === "true") return true;
    if (v === "0" || v === "false") return false;
  } catch {
    /* private mode */
  }
  return fallback;
}

function readLang(): PinkyLang {
  if (typeof localStorage !== "undefined") {
    try {
      const v = localStorage.getItem(KEY_LANG);
      if (v === "en" || v === "vi") return v;
    } catch {
      /* ignore */
    }
  }
  return detectDefaultLang();
}

function loadPrefsSnapshot(): PinkyPrefs {
  return {
    lang: readLang(),
    autoDo: readBool(KEY_AUTO_DO, true),
    speakReplies: readBool(KEY_SPEAK, true),
    liveVoice: readBool(KEY_LIVE_VOICE, false),
    noiseClean: readBool(KEY_RNNOISE, true),
    liveHear: readBool(KEY_LIVE_HEAR, true),
    barOpen: readBool(KEY_BAR_OPEN, false),
  };
}

let currentPrefs: PinkyPrefs = loadPrefsSnapshot();
const listeners = new Set<() => void>();

function emit(): void {
  listeners.forEach((fn) => fn());
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (!e.key || e.key.startsWith("pk_")) {
      currentPrefs = loadPrefsSnapshot();
      emit();
    }
  });
}

export function getPinkyPrefs(): PinkyPrefs {
  return currentPrefs;
}

export function updatePinkyPrefs(patch: Partial<PinkyPrefs>): PinkyPrefs {
  const next: PinkyPrefs = { ...currentPrefs, ...patch };
  currentPrefs = next;
  if (typeof localStorage !== "undefined") {
    try {
      if (patch.lang !== undefined) localStorage.setItem(KEY_LANG, next.lang);
      if (patch.autoDo !== undefined) localStorage.setItem(KEY_AUTO_DO, next.autoDo ? "1" : "0");
      if (patch.speakReplies !== undefined) localStorage.setItem(KEY_SPEAK, next.speakReplies ? "1" : "0");
      if (patch.liveVoice !== undefined) localStorage.setItem(KEY_LIVE_VOICE, next.liveVoice ? "1" : "0");
      if (patch.noiseClean !== undefined) localStorage.setItem(KEY_RNNOISE, next.noiseClean ? "1" : "0");
      if (patch.liveHear !== undefined) localStorage.setItem(KEY_LIVE_HEAR, next.liveHear ? "1" : "0");
      if (patch.barOpen !== undefined) localStorage.setItem(KEY_BAR_OPEN, next.barOpen ? "1" : "0");
    } catch {
      /* quota or private mode */
    }
  }
  emit();
  return next;
}

export function subscribePinkyPrefs(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function usePinkyPrefs(): PinkyPrefs {
  return useSyncExternalStore(subscribePinkyPrefs, getPinkyPrefs, getPinkyPrefs);
}

/** Marks browser SpeechRecognition as deaf for 24h when mic audio is active but SR emits zero results. */
export function isBrowserSrMarkedDeaf(now = Date.now()): boolean {
  if (typeof localStorage === "undefined") return false;
  try {
    const raw = Number(localStorage.getItem(KEY_SR_DEAF) || "0");
    return Number.isFinite(raw) && raw > 0 && now - raw < 24 * 3600_000;
  } catch {
    return false;
  }
}

export function markBrowserSrDeaf(deaf: boolean): void {
  if (typeof localStorage === "undefined") return;
  try {
    if (deaf) localStorage.setItem(KEY_SR_DEAF, String(Date.now()));
    else localStorage.removeItem(KEY_SR_DEAF);
  } catch {
    /* ignore */
  }
}

const recentServerMs: number[] = [];

export function recordPinkyServerMs(ms: number): void {
  if (!Number.isFinite(ms) || ms <= 0 || ms > 30_000) return;
  recentServerMs.push(Math.round(ms));
  if (recentServerMs.length > 9) recentServerMs.shift();
  const sorted = [...recentServerMs].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  if (typeof localStorage !== "undefined") {
    try {
      localStorage.setItem(KEY_SRV_MS, String(median));
    } catch {
      /* ignore */
    }
  }
}

export function getPinkyServerMedianMs(): number {
  if (recentServerMs.length) {
    const sorted = [...recentServerMs].sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length / 2)];
  }
  if (typeof localStorage !== "undefined") {
    try {
      const saved = Number(localStorage.getItem(KEY_SRV_MS) || "0");
      if (Number.isFinite(saved) && saved > 50) return saved;
    } catch {
      /* ignore */
    }
  }
  return 650;
}
