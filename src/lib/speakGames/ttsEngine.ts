/**
 * Unified client player for the server-side `game-tts` studio voice engine.
 *
 * Ensures EVERY arcade game, speaking game, Midnight Guest / Case Files clue,
 * and custom teacher-uploaded question set uses ONE identical neural voice across
 * every browser and device — with permanent server caching, instant session Blob
 * caching, and background prefetching so there is zero lag between questions.
 *
 * Falls back to browser speechSynthesis ONLY when unauthenticated (e.g. public
 * preview pages) or completely offline on an uncached phrase.
 */
import { supabase } from "@/integrations/supabase/client";
import { callCloudRunJson, isCloudRunWorkerEnabled } from "@/lib/cloudRunWorker";
import { beginAppSpeech } from "@/lib/voiceAward/ttsActivity";

export type GameTtsPace = "slow" | "normal" | "brisk";

const MAX_BLOB_CACHE = 120;
const blobUrls = new Map<string, string>();
const inflight = new Map<string, Promise<string | null>>();

let activeAudio: HTMLAudioElement | null = null;
let activeCleanup: (() => void) | null = null;
let serverUnavailableUntil = 0;

/** Normalize text identically to supabase/functions/_lib/game-tts.ts so client & server cache keys match. */
export function normalizeGameLine(text: string): string {
  return String(text || "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/_{2,}/g, " ... ")
    .replace(/\s*[→⟶]\s*/g, ", ")
    .replace(/\s\/\s/g, ", ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 480);
}

function cacheKey(line: string, pace: GameTtsPace): string {
  return `${pace}|${line}`;
}

function rememberBlob(key: string, objectUrl: string) {
  if (blobUrls.has(key)) {
    blobUrls.delete(key);
  }
  blobUrls.set(key, objectUrl);
  while (blobUrls.size > MAX_BLOB_CACHE) {
    const oldestKey = blobUrls.keys().next().value;
    if (!oldestKey) break;
    const oldUrl = blobUrls.get(oldestKey);
    blobUrls.delete(oldestKey);
    if (oldUrl) {
      try { URL.revokeObjectURL(oldUrl); } catch { /* ignore */ }
    }
  }
}

async function fetchSignedToBlob(signedUrl: string): Promise<string | null> {
  try {
    const res = await fetch(signedUrl);
    if (!res.ok) return null;
    const blob = await res.blob();
    if (!blob.size) return null;
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

async function hasSignedInSession(): Promise<boolean> {
  try {
    const { data } = await supabase.auth.getSession();
    return !!data.session?.access_token;
  } catch {
    return false;
  }
}

async function resolveClipUrl(line: string, pace: GameTtsPace): Promise<string | null> {
  const key = cacheKey(line, pace);
  const hit = blobUrls.get(key);
  if (hit) return hit;

  if (Date.now() < serverUnavailableUntil) return null;

  const existing = inflight.get(key);
  if (existing) return existing;

  const job = (async (): Promise<string | null> => {
    try {
      if (!(await hasSignedInSession())) return null;
      let clipUrl: string | null = null;
      // Prefer Google Cloud Run worker when configured (offloads audio synthesis off Supabase)
      if (isCloudRunWorkerEnabled()) {
        const cr = await callCloudRunJson<{ url?: string }>("/v1/tts", { text: line, pace });
        if (cr?.url) clipUrl = cr.url;
      }
      if (!clipUrl) {
        const { data, error } = await supabase.functions.invoke("game-tts", {
          body: { text: line, pace },
        });
        if (error || !data?.url) {
          // Brief cooldown only on 5xx/network failure so offline classrooms degrade smoothly
          if (error) serverUnavailableUntil = Date.now() + 15_000;
          return null;
        }
        clipUrl = data.url as string;
      }
      const objectUrl = await fetchSignedToBlob(clipUrl);
      if (objectUrl) {
        rememberBlob(key, objectUrl);
        return objectUrl;
      }
      return clipUrl;
    } catch {
      serverUnavailableUntil = Date.now() + 15_000;
      return null;
    } finally {
      inflight.delete(key);
    }
  })();

  inflight.set(key, job);
  return job;
}

/** Stop any currently playing game TTS clip or fallback utterance immediately. */
export function stopGameSpeech() {
  if (activeCleanup) {
    const fn = activeCleanup;
    activeCleanup = null;
    fn();
  }
  if (activeAudio) {
    try {
      activeAudio.pause();
      activeAudio.currentTime = 0;
    } catch { /* ignore */ }
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    try { window.speechSynthesis.cancel(); } catch { /* ignore */ }
  }
}

function playAudioUrl(url: string, signal?: AbortSignal): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    if (signal?.aborted || typeof Audio === "undefined") {
      resolve(false);
      return;
    }
    stopGameSpeech();
    const audio = activeAudio ?? new Audio();
    activeAudio = audio;
    audio.preload = "auto";
    audio.src = url;

    let settled = false;
    const cleanup = () => {
      if (settled) return;
      settled = true;
      clearTimeout(safety);
      audio.onended = null;
      audio.onerror = null;
      signal?.removeEventListener("abort", onAbort);
      if (activeCleanup === cleanup) activeCleanup = null;
    };
    const finish = (ok: boolean) => {
      cleanup();
      resolve(ok);
    };
    const onAbort = () => {
      try { audio.pause(); } catch { /* ignore */ }
      finish(true);
    };
    activeCleanup = () => {
      try { audio.pause(); } catch { /* ignore */ }
      finish(true);
    };

    const safety = setTimeout(() => finish(true), 25_000);
    signal?.addEventListener("abort", onAbort, { once: true });
    audio.onended = () => finish(true);
    audio.onerror = () => finish(false);

    const p = audio.play();
    if (p && typeof p.catch === "function") {
      p.catch(() => finish(false));
    }
  });
}

function fallbackBrowserSpeak(line: string, pace: GameTtsPace, signal?: AbortSignal): Promise<void> {
  if (typeof window === "undefined" || !("speechSynthesis" in window) || typeof SpeechSynthesisUtterance === "undefined") {
    return Promise.resolve();
  }
  return new Promise<void>((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(limit);
      signal?.removeEventListener("abort", stop);
      resolve();
    };
    const stop = () => {
      try { window.speechSynthesis.cancel(); } catch { /* ignore */ }
      finish();
    };
    if (signal?.aborted) { finish(); return; }
    const words = line.split(" ").length;
    const limit = setTimeout(finish, 2500 + words * 700);
    signal?.addEventListener("abort", stop, { once: true });
    try {
      const synth = window.speechSynthesis;
      synth.cancel();
      const u = new SpeechSynthesisUtterance(line);
      u.lang = "en-US";
      const voices = synth.getVoices();
      const voice =
        voices.find((v) => v.lang.replace("_", "-") === "en-US") ??
        voices.find((v) => v.lang.toLowerCase().startsWith("en"));
      if (voice) u.voice = voice;
      u.rate = pace === "slow" ? 0.75 : pace === "brisk" ? 1.0 : 0.92;
      u.onend = finish;
      u.onerror = finish;
      synth.speak(u);
    } catch {
      finish();
    }
  });
}

/**
 * Speak any standard or custom-uploaded game line using the unified studio voice.
 * Resolves when playback ends or is aborted.
 */
export async function playGameSpeech(
  text: string,
  opts: { slow?: boolean; pace?: GameTtsPace; signal?: AbortSignal } = {},
): Promise<void> {
  const line = normalizeGameLine(text);
  if (!line || opts.signal?.aborted) return;
  const pace: GameTtsPace = opts.pace ?? (opts.slow ? "slow" : "normal");

  const clipUrl = await resolveClipUrl(line, pace);
  if (opts.signal?.aborted) return;

  if (clipUrl) {
    const endSpeech = beginAppSpeech();
    try {
      const played = await playAudioUrl(clipUrl, opts.signal);
      if (played || opts.signal?.aborted) return;
    } finally {
      endSpeech();
    }
  }

  // Offline / unauthenticated preview fallback only
  const endFallback = beginAppSpeech();
  try {
    await fallbackBrowserSpeak(line, pace, opts.signal);
  } finally {
    endFallback();
  }
}

/**
 * Warm upcoming game clips (including custom uploaded question sets) silently in the background
 * so playback starts instantly with zero delay.
 */
export function prefetchGameSpeech(
  texts: Array<string | null | undefined>,
  opts: { slow?: boolean; pace?: GameTtsPace } = {},
): void {
  if (typeof window === "undefined" || Date.now() < serverUnavailableUntil) return;
  const pace: GameTtsPace = opts.pace ?? (opts.slow ? "slow" : "normal");
  const missing = [...new Set(texts.map((t) => normalizeGameLine(t || "")).filter(Boolean))]
    .filter((line) => !blobUrls.has(cacheKey(line, pace)) && !inflight.has(cacheKey(line, pace)))
    .slice(0, 6);
  if (!missing.length) return;

  void (async () => {
    if (!(await hasSignedInSession())) return;
    try {
      let clipsMap: Record<string, { url?: string }> | null = null;
      if (isCloudRunWorkerEnabled()) {
        const cr = await callCloudRunJson<{ clips?: Record<string, { url?: string }> }>("/v1/tts", {
          texts: missing,
          pace,
        });
        if (cr?.clips && typeof cr.clips === "object") clipsMap = cr.clips;
      }
      if (!clipsMap) {
        const { data, error } = await supabase.functions.invoke("game-tts", {
          body: { texts: missing, pace },
        });
        if (error || !data?.clips || typeof data.clips !== "object") return;
        clipsMap = data.clips as Record<string, { url?: string }>;
      }
      const entries = Object.entries(clipsMap);
      await Promise.all(
        entries.map(async ([line, info]) => {
          if (!info?.url) return;
          const key = cacheKey(line, pace);
          if (blobUrls.has(key)) return;
          const objectUrl = await fetchSignedToBlob(info.url);
          if (objectUrl) rememberBlob(key, objectUrl);
        }),
      );
    } catch {
      // Prefetch is best-effort and silent
    }
  })();
}
