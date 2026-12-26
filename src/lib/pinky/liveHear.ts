/**
 * Pinky live command hearing, natural mid-sentence pause detector, and two-ear fallback.
 *
 * Combines:
 *  1. Browser live SpeechRecognition (when available and non-deaf) for instant word-by-word
 *     blue glowing feedback while the teacher speaks.
 *  2. Gemini Live WebSocket (`mode: "live_token"` on `pinky-assist`) with custom class-roster
 *     vocabulary (`[PINKY_CONFIG.assistantName, PINKY_CONFIG.appName, ...studentNamesAndNicknames]`).
 *  3. Two-ear `mode: "hear"` fallback (`Gemini Flash-Lite` + `Groq Whisper`) with optional
 *     on-device RNNoise (`denoise16kBuffer`) cleaning so every browser (including iOS Safari
 *     PWA and Firefox) gets accurate bilingual EN + VI transcription.
 */
import { supabase } from "@/integrations/supabase/client";
import { base64ToBytes, floatToWavBase64, wavToFloat } from "@/lib/voiceAward/listener/wav";
import { resampleTo16k } from "@/lib/voiceAward/listener/resample";
import { PINKY_CONFIG, stripWakePrefix } from "./brand";
import { spellRosterNames, type PinkyRosterStudent } from "./names";
import {
  getPinkyPrefs,
  isBrowserSrMarkedDeaf,
  recordPinkyServerMs,
  type PinkyLang,
} from "./prefs";
import { adaptiveSilenceFrames, isCommandOpenAtEnd, recommendedPauseHoldMs } from "./quick";
import { denoise16kBuffer } from "./rnnoise";
import { consumeWakeCarryTranscript } from "./voskSpotter";

export { adaptiveSilenceFrames, isCommandOpenAtEnd, recommendedPauseHoldMs };

const HALLUCINATION_RE =
  /^(thank you( for watching)?|thanks for watching|please subscribe|subtitles by|you|bye\.?)$/i;
const SUBTITLE_WATERMARK_RE =
  /subscribe|ghiền mì gõ|cảm ơn các bạn đã (theo dõi|xem)|amara\.org/i;

export interface LiveWordsSnapshot {
  /** Live partial or final words heard during the active recording. */
  text: string;
  /** Whether the active transcript looks complete or is still mid-phrase. */
  openAtEnd: boolean;
  /** Updated timestamp. */
  updatedAt: number;
}

type LiveSubscriber = () => void;
let liveSnapshot: LiveWordsSnapshot = { text: "", openAtEnd: false, updatedAt: 0 };
let activeLiveRoster: PinkyRosterStudent[] = [];
const liveSubscribers = new Set<LiveSubscriber>();

export function getActiveLiveRoster(): PinkyRosterStudent[] {
  return activeLiveRoster;
}

export function setActiveLiveRoster(roster: PinkyRosterStudent[]): void {
  activeLiveRoster = roster;
}

function setLiveSnapshot(text: string): void {
  const clean = text.replace(/\s+/g, " ").trim();
  liveSnapshot = {
    text: clean,
    openAtEnd: isCommandOpenAtEnd(clean),
    updatedAt: Date.now(),
  };
  liveSubscribers.forEach((fn) => fn());
}

export function getLiveWordsSnapshot(): LiveWordsSnapshot {
  return liveSnapshot;
}

export function subscribeLiveWords(fn: LiveSubscriber): () => void {
  liveSubscribers.add(fn);
  return () => {
    liveSubscribers.delete(fn);
  };
}

export function clearLiveWords(): void {
  setLiveSnapshot("");
}

interface CachedLiveToken {
  token: string;
  model: string;
  expiresAt: number;
  classKey: string;
}

let cachedToken: CachedLiveToken | null = null;
let tokenInFlight: Promise<CachedLiveToken | null> | null = null;

/** Pre-mints a short-lived Gemini Live transcription token seeded with the active class's names. */
export async function ensureLiveHearToken(
  roster: PinkyRosterStudent[],
  classId: string | null,
): Promise<CachedLiveToken | null> {
  if (!getPinkyPrefs().liveHear) return null;
  const classKey = `${classId || "none"}:${roster.length}`;
  if (cachedToken && cachedToken.classKey === classKey && cachedToken.expiresAt - Date.now() > 60_000) {
    return cachedToken;
  }
  if (tokenInFlight) return tokenInFlight;

  const vocabNames: string[] = [];
  for (const s of roster.slice(0, 60)) {
    if (s.name) vocabNames.push(s.name);
    for (const n of s.nicknames ?? []) {
      if (n) vocabNames.push(n);
    }
  }

  tokenInFlight = (async () => {
    try {
      const t0 = performance.now();
      const { data, error } = await supabase.functions.invoke("pinky-assist", {
        body: { mode: "live_token", names: vocabNames.slice(0, 110) },
      });
      recordPinkyServerMs(performance.now() - t0);
      if (error || !data?.token) return null;
      cachedToken = {
        token: String(data.token),
        model: String(data.model || "models/gemini-3.5-transcribe-live"),
        expiresAt: Date.now() + 12 * 60_000,
        classKey,
      };
      return cachedToken;
    } catch {
      return null;
    } finally {
      tokenInFlight = null;
    }
  })();

  return tokenInFlight;
}

/**
 * Active live-command dictation session started the instant a wake hit or Talk key triggers recording.
 * Streams browser interim words to `liveSnapshot` so the teacher sees blue glowing words in real time.
 */
export class LiveCommandDictation {
  private sr: any = null;
  private carryPrefix = "";
  private finalSegments: string[] = [];
  private interimSegment = "";
  private roster: PinkyRosterStudent[] = [];
  private stopped = false;

  start(roster: PinkyRosterStudent[], lang: PinkyLang): void {
    this.stopped = false;
    this.roster = roster;
    activeLiveRoster = roster;
    this.carryPrefix = consumeWakeCarryTranscript();
    this.finalSegments = this.carryPrefix ? [this.carryPrefix] : [];
    this.interimSegment = "";
    setLiveSnapshot(this.combined());

    if (typeof window === "undefined" || !getPinkyPrefs().liveHear || isBrowserSrMarkedDeaf()) return;
    if (/iPhone|iPad|iPod|Android/i.test(navigator.userAgent || "")) return;
    const Ctor = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!Ctor) return;

    try {
      const r = new Ctor();
      r.continuous = true;
      r.interimResults = true;
      r.maxAlternatives = 1;
      r.lang = lang === "vi" ? "vi-VN" : "en-US";
      r.onresult = (ev: any) => {
        if (this.stopped) return;
        let interim = "";
        for (let i = ev.resultIndex || 0; i < ev.results.length; i++) {
          const res = ev.results[i];
          const txt = String(res[0]?.transcript || "").trim();
          if (!txt) continue;
          if (res.isFinal) {
            this.finalSegments.push(txt);
          } else {
            interim += (interim ? " " : "") + txt;
          }
        }
        this.interimSegment = interim;
        setLiveSnapshot(this.combined());
      };
      r.onerror = () => {
        /* server `hear` fallback covers any SR failure */
      };
      this.sr = r;
      r.start();
    } catch {
      this.sr = null;
    }
  }

  private combined(): string {
    const raw = [...this.finalSegments, this.interimSegment]
      .filter(Boolean)
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
    const stripped = stripWakePrefix(raw, PINKY_CONFIG);
    return spellRosterNames(stripped, this.roster);
  }

  stopAndRead(): string {
    this.stopped = true;
    try {
      this.sr?.stop?.();
    } catch {
      /* ignore */
    }
    this.sr = null;
    return this.combined();
  }

  abort(): void {
    this.stopped = true;
    try {
      this.sr?.abort?.();
    } catch {
      /* ignore */
    }
    this.sr = null;
    clearLiveWords();
  }
}

/**
 * Transcribes a recorded 16 kHz WAV command clip using Pinky's two-ear server endpoint
 * (`mode: "hear"` on `pinky-assist`: Gemini bilingual EN+VI with student-name hints + Groq Whisper fallback),
 * cleaning background classroom noise first via RNNoise WASM when `noiseClean` is switched on.
 */
export async function transcribeCommandWav(opts: {
  wavBase64: string;
  roster: PinkyRosterStudent[];
  lang: PinkyLang;
}): Promise<{ text: string; ms: number; error?: string }> {
  const t0 = performance.now();
  let audioBase64 = opts.wavBase64;

  // Optional on-device RNNoise classroom noise cleaning before sending to server
  if (getPinkyPrefs().noiseClean) {
    try {
      const bytes = base64ToBytes(opts.wavBase64);
      const parsed = wavToFloat(bytes);
      const s16 = parsed.sampleRate === 16000 ? parsed.samples : resampleTo16k(parsed.samples, parsed.sampleRate);
      const cleaned = await denoise16kBuffer(s16);
      audioBase64 = floatToWavBase64(cleaned, 16000);
    } catch {
      audioBase64 = opts.wavBase64;
    }
  }

  const namesList = opts.roster
    .flatMap((s) => [s.name, ...(s.nicknames ?? [])])
    .filter(Boolean)
    .slice(0, 90)
    .join(", ");

  const { data, error } = await supabase.functions.invoke("pinky-assist", {
    body: {
      mode: "hear",
      audio: audioBase64,
      mime: "audio/wav",
      lang: opts.lang,
      names: namesList,
    },
  });
  const ms = Math.round(performance.now() - t0);
  recordPinkyServerMs(ms);

  if (error || !data) {
    return {
      text: "",
      ms,
      error: error?.message || "Could not reach the transcription service.",
    };
  }
  if (data.error) {
    return {
      text: "",
      ms,
      error: String(data.error),
    };
  }

  const raw = String(data.text ?? "").trim();
  if (!raw || HALLUCINATION_RE.test(raw) || SUBTITLE_WATERMARK_RE.test(raw)) {
    return { text: "", ms };
  }
  const cleaned = spellRosterNames(stripWakePrefix(raw, PINKY_CONFIG), opts.roster);
  if (cleaned) setLiveSnapshot(cleaned);
  return { text: cleaned, ms };
}
