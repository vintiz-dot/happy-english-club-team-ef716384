/**
 * Bilingual (English + Vietnamese) spoken reply engine for Pinky.
 *
 * Wraps every spoken output in `beginAppSpeech()` (`src/lib/voiceAward/ttsActivity.ts`)
 * so Pinky's own voice never triggers the wake-phrase listener, and supports instant
 * barge-in cancellation whenever the teacher speaks or taps Talk.
 *
 * Point confirmations (`speakPinkyConfirmation`) always use the browser's own
 * `speechSynthesis` immediately with zero server calls (and queue back-to-back
 * confirmations in FIFO order so rapid awards never cut each other off).
 */
import { supabase } from "@/integrations/supabase/client";
import { voiceAudioContext } from "@/lib/voiceAward/device";
import { beginAppSpeech } from "@/lib/voiceAward/ttsActivity";
import { getPinkyPrefs, type PinkyLang } from "./prefs";

let activeNeuralStopper: (() => void) | null = null;
const activeBrowserGuards = new Set<() => void>();

// ── In-memory LRU neural PCM cache + short-lived access-token cache ──────────
const MAX_NEURAL_PCM_CACHE = 36;
const neuralPcmCache = new Map<string, Float32Array>();
let cachedAccessToken: { token: string; expiresAt: number } | null = null;

async function getFastAccessToken(): Promise<string | null> {
  const now = Date.now();
  if (cachedAccessToken && cachedAccessToken.expiresAt > now) {
    return cachedAccessToken.token;
  }
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData?.session?.access_token ?? null;
  if (token) {
    cachedAccessToken = { token, expiresAt: now + 45_000 };
  }
  return token;
}

function stopNeuralOnly(): void {
  if (activeNeuralStopper) {
    const fn = activeNeuralStopper;
    activeNeuralStopper = null;
    fn();
  }
}

function playFloatPcm24k(floats: Float32Array): Promise<boolean> {
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  const ctx = voiceAudioContext() ?? (Ctor ? new Ctor() : null);
  if (!ctx) return Promise.resolve(false);

  const endGuard = beginAppSpeech();
  let audioSrc: AudioBufferSourceNode | null = null;
  let aborted = false;
  const stopper = () => {
    aborted = true;
    try {
      audioSrc?.stop();
    } catch {
      /* ignore */
    }
    endGuard();
  };
  activeNeuralStopper = stopper;

  return (async () => {
    if (ctx.state === "suspended") await ctx.resume().catch(() => undefined);
    if (aborted) return false;
    const buffer = ctx.createBuffer(1, floats.length, 24000);
    buffer.getChannelData(0).set(floats);
    const src = ctx.createBufferSource();
    audioSrc = src;
    src.buffer = buffer;
    src.connect(ctx.destination);
    await new Promise<void>((resolve) => {
      src.onended = () => resolve();
      src.start();
    });
    endGuard();
    if (activeNeuralStopper === stopper) activeNeuralStopper = null;
    return true;
  })();
}

/** Immediately stops any spoken Pinky reply currently playing. */
export function stopPinkySpeech(): void {
  stopNeuralOnly();
  for (const finish of [...activeBrowserGuards]) {
    finish();
  }
  activeBrowserGuards.clear();
  try {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  } catch {
    /* ignore */
  }
}

function detectUtteranceLang(text: string, fallback: PinkyLang): PinkyLang {
  // Presence of Vietnamese-specific diacritics selects a Vietnamese voice automatically
  if (/[ăâđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/iu.test(text)) {
    return "vi";
  }
  return fallback;
}

function pickBestBrowserVoice(lang: PinkyLang): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  if (!voices.length) return null;

  const prefix = lang === "vi" ? "vi" : "en";
  const matching = voices.filter((v) => (v.lang || "").toLowerCase().startsWith(prefix));
  if (!matching.length) return null;

  const scoreVoice = (v: SpeechSynthesisVoice): number => {
    const n = `${v.name} ${v.voiceURI}`.toLowerCase();
    let score = 0;
    if (/natural|neural|online|enhanced|premium|siri/i.test(n)) score += 40;
    if (/google/i.test(n)) score += 25;
    if (/hoaimy|namminh|linh/i.test(n) && lang === "vi") score += 30;
    if (/aria|jenny|sonia|samantha|ava|libby|emma/i.test(n) && lang === "en") score += 25;
    if (!v.localService) score += 10;
    return score;
  };

  return [...matching].sort((a, b) => scoreVoice(b) - scoreVoice(a))[0] ?? matching[0];
}

function speakWithBrowserVoice(
  clean: string,
  lang: PinkyLang,
  opts: { queue?: boolean } = {},
): void {
  stopNeuralOnly();
  if (!opts.queue) {
    stopPinkySpeech();
  }
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    const utter = new SpeechSynthesisUtterance(clean);
    utter.lang = lang === "vi" ? "vi-VN" : "en-US";
    const best = pickBestBrowserVoice(lang);
    if (best) utter.voice = best;
    utter.rate = lang === "vi" ? 1.02 : 1.04;
    utter.pitch = 1.05;

    const endGuard = beginAppSpeech();
    const finish = () => {
      activeBrowserGuards.delete(finish);
      endGuard();
    };
    activeBrowserGuards.add(finish);
    utter.onend = finish;
    utter.onerror = finish;
    window.speechSynthesis.speak(utter);
  } catch {
    /* synthesis unavailable */
  }
}

/**
 * Speaks a point confirmation or refusal ("Confirmed: ..." / "Not saved") immediately
 * using the browser's own voice only — zero server requests, queued in FIFO order.
 */
export function speakPinkyConfirmation(
  rawText: string,
  opts: { force?: boolean; lang?: PinkyLang } = {},
): void {
  const prefs = getPinkyPrefs();
  if (!opts.force && !prefs.speakReplies) return;
  const clean = String(rawText ?? "")
    .replace(/[*_`#]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!clean) return;
  const lang = detectUtteranceLang(clean, opts.lang ?? prefs.lang);
  speakWithBrowserVoice(clean, lang, { queue: true });
}

async function speakViaNeuralServer(text: string, lang: PinkyLang): Promise<boolean> {
  try {
    const clipped = text.slice(0, 480);
    const cacheKey = `${lang}:${clipped}`;
    const cachedFloats = neuralPcmCache.get(cacheKey);
    if (cachedFloats) {
      neuralPcmCache.delete(cacheKey);
      neuralPcmCache.set(cacheKey, cachedFloats);
      return await playFloatPcm24k(cachedFloats);
    }

    const token = await getFastAccessToken();
    const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined) || "";
    const anonKey = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined) || "";
    if (!token || !supabaseUrl) return false;

    const ac = new AbortController();
    const maxWaitMs = 4_500;
    const timeoutId = window.setTimeout(() => ac.abort(), maxWaitMs);
    const endGuard = beginAppSpeech();
    const stopper = () => {
      window.clearTimeout(timeoutId);
      ac.abort();
      endGuard();
    };
    activeNeuralStopper = stopper;

    let res: Response;
    try {
      res = await fetch(`${supabaseUrl}/functions/v1/pinky-assist`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
          ...(anonKey ? { apikey: anonKey } : {}),
        },
        body: JSON.stringify({ mode: "voice", text: clipped, lang }),
        signal: ac.signal,
      });
    } finally {
      window.clearTimeout(timeoutId);
    }

    if (res.status === 401) {
      cachedAccessToken = null;
    }
    if (!res.ok) {
      endGuard();
      if (activeNeuralStopper === stopper) activeNeuralStopper = null;
      return false;
    }

    const pcmBytes = new Uint8Array(await res.arrayBuffer());
    endGuard();
    if (activeNeuralStopper === stopper) activeNeuralStopper = null;
    if (pcmBytes.byteLength < 480 || ac.signal.aborted) {
      return false;
    }

    const sampleCount = Math.floor(pcmBytes.byteLength / 2);
    const floats = new Float32Array(sampleCount);
    const dv = new DataView(pcmBytes.buffer, pcmBytes.byteOffset, pcmBytes.byteLength);
    for (let i = 0; i < sampleCount; i++) {
      floats[i] = dv.getInt16(i * 2, true) / 32768;
    }

    if (clipped.length <= 160) {
      while (neuralPcmCache.size >= MAX_NEURAL_PCM_CACHE) {
        const oldest = neuralPcmCache.keys().next().value;
        if (!oldest) break;
        neuralPcmCache.delete(oldest);
      }
      neuralPcmCache.set(cacheKey, floats);
    }

    return await playFloatPcm24k(floats);
  } catch {
    return false;
  }
}

/**
 * Speaks a short reply aloud as Pinky in English or Vietnamese when `speakReplies` is enabled.
 */
export async function speakPinkyReply(
  rawText: string,
  opts: { force?: boolean; lang?: PinkyLang; localOnly?: boolean } = {},
): Promise<void> {
  const prefs = getPinkyPrefs();
  if (!opts.force && !prefs.speakReplies) return;
  const clean = String(rawText ?? "")
    .replace(/[*_`#]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!clean) return;

  const lang = detectUtteranceLang(clean, opts.lang ?? prefs.lang);
  if (opts.localOnly) {
    speakWithBrowserVoice(clean, lang, { queue: true });
    return;
  }

  stopPinkySpeech();

  if (prefs.liveVoice) {
    const ok = await speakViaNeuralServer(clean, lang);
    if (ok) return;
  }

  speakWithBrowserVoice(clean, lang, { queue: false });
}
