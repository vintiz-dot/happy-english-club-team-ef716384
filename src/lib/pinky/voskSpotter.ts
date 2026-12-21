/**
 * Offline Vosk + Browser SpeechRecognition wake-phrase spotter for Pinky.
 *
 * Reads the wake phrase, closed Kaldi grammar, partial-hold threshold, and phonetic
 * variants EXCLUSIVELY from `PINKY_CONFIG` (`supabase/functions/_lib/pinky-config.ts`).
 *
 * Implements `SpotService` so `ListenerEngine` feeds 16 kHz speech chunks directly
 * into Vosk's WebAssembly recognizer on a background worker (`vosk-worker.js`),
 * waking on `"hey pinky"` (final or 3 consecutive partials) and NEVER on `"pinky"`
 * alone, decoys, or any legacy wake words.
 */
import type { SpotService } from "@/lib/voiceAward/kws/kwsClient";
import type { SpotResult } from "@/lib/voiceAward/kws/stream";
import { isAppSpeaking } from "@/lib/voiceAward/ttsActivity";
import {
  PINKY_CONFIG,
  buildWakeGrammar,
  evaluateVoskWake,
  isWakeCutAtEnd,
  matchWakeTranscript,
} from "./brand";
import { isBrowserSrMarkedDeaf, markBrowserSrDeaf } from "./prefs";

const VOSK_SCRIPT_URL = "/models/vosk/vosk.js";
const VOSK_MODEL_URL = "/models/vosk/en-small-0.15.tar.gz?parts=2&bytes=41121269";

interface VoskRecognizerInstance {
  on(event: "result" | "partialresult", cb: (msg: any) => void): void;
  acceptWaveformFloat(buffer: Float32Array, sampleRate: number): void;
  retrieveFinalResult(): void;
  remove(): void;
}

interface VoskModelInstance {
  ready: boolean;
  KaldiRecognizer: new (sampleRate: number, grammar?: string) => VoskRecognizerInstance;
  on(event: string, cb: (detail: any) => void): void;
  terminate(): void;
}

declare global {
  interface Window {
    Vosk?: {
      Model: new (modelUrl: string, logLevel?: number) => VoskModelInstance;
    };
  }
}

let scriptPromise: Promise<void> | null = null;
let sharedSpotter: Promise<SpotService> | null = null;

/** Trailing command words captured by browser SpeechRecognition in the same breath as the wake phrase. */
let lastWakeCarryText = "";
let lastWakeCarryAt = 0;

export function consumeWakeCarryTranscript(maxAgeMs = 4500): string {
  const txt = lastWakeCarryText;
  const age = Date.now() - lastWakeCarryAt;
  lastWakeCarryText = "";
  lastWakeCarryAt = 0;
  return txt && age <= maxAgeMs ? txt : "";
}

export function setWakeCarryTranscript(afterWake: string): void {
  const trimmed = afterWake.trim();
  if (!trimmed) return;
  lastWakeCarryText = trimmed;
  lastWakeCarryAt = Date.now();
}

function ensureVoskScript(): Promise<void> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return Promise.reject(new Error("Vosk requires a browser environment."));
  }
  if (window.Vosk?.Model) return Promise.resolve();
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[data-pk-vosk="1"]`);
    if (existing) {
      if (window.Vosk?.Model) {
        resolve();
        return;
      }
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => reject(new Error("Could not load Vosk script.")), { once: true });
      return;
    }
    const el = document.createElement("script");
    el.src = VOSK_SCRIPT_URL;
    el.async = true;
    el.dataset.pkVosk = "1";
    el.onload = () => {
      if (window.Vosk?.Model) resolve();
      else reject(new Error("Vosk script loaded without global Vosk.Model."));
    };
    el.onerror = () => {
      scriptPromise = null;
      reject(new Error("Could not load Vosk script."));
    };
    document.head.appendChild(el);
  });
  return scriptPromise;
}

/**
 * Auxiliary Web Speech API wake watcher: runs alongside offline Vosk when available
 * (Chrome/Edge/Safari desktop) to catch fast wake + trailing command words in one breath,
 * and automatically stands down (`pk_sr_deaf`) if 6 seconds of voiced speech pass with
 * zero browser speech results.
 */
class AuxiliaryBrowserWakeWatcher {
  private rec: any = null;
  private active = false;
  private speechHeardMs = 0;
  private everEmittedResult = false;
  private restartTimer: number | null = null;

  constructor(private readonly onWakeHit: (afterWake: string) => void) {}

  start(): void {
    if (this.active || typeof window === "undefined" || isBrowserSrMarkedDeaf()) return;
    const Ctor = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!Ctor) return;
    // Mobile browsers play OS dictation beeps on SpeechRecognition.start() — rely on silent offline Vosk there.
    if (/iPhone|iPad|iPod|Android/i.test(navigator.userAgent || "")) return;

    this.active = true;
    this.launch(Ctor);
  }

  noteVoicedChunk(durationMs: number): void {
    if (!this.active || this.everEmittedResult) return;
    this.speechHeardMs += durationMs;
    if (this.speechHeardMs >= 6000) {
      // Browser SR heard 6 seconds of real microphone speech and emitted nothing — mark deaf so Vosk runs solo.
      markBrowserSrDeaf(true);
      this.stop();
    }
  }

  pauseForCommand(): void {
    if (this.restartTimer !== null) {
      window.clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
    try {
      this.rec?.abort?.();
    } catch {
      /* ignore */
    }
    this.rec = null;
  }

  resumeAfterCommand(): void {
    if (!this.active || this.rec || isBrowserSrMarkedDeaf()) return;
    const Ctor = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!Ctor) return;
    this.restartTimer = window.setTimeout(() => {
      this.restartTimer = null;
      if (this.active && !this.rec) this.launch(Ctor);
    }, 350);
  }

  private launch(Ctor: any): void {
    if (!this.active) return;
    try {
      const r = new Ctor();
      r.continuous = true;
      r.interimResults = true;
      r.maxAlternatives = 3;
      r.lang = "en-US";
      r.onresult = (ev: any) => {
        this.everEmittedResult = true;
        this.speechHeardMs = 0;
        if (isAppSpeaking()) return;
        for (let i = ev.resultIndex || 0; i < ev.results.length; i++) {
          const res = ev.results[i];
          const isFinal = !!res.isFinal;
          for (let a = 0; a < res.length; a++) {
            const transcript = String(res[a]?.transcript || "").trim();
            if (!transcript) continue;
            const m = matchWakeTranscript(transcript, PINKY_CONFIG);
            if (m.matched || (!isFinal && isWakeCutAtEnd(transcript, PINKY_CONFIG))) {
              if (m.afterWake) setWakeCarryTranscript(m.afterWake);
              this.pauseForCommand();
              this.onWakeHit(m.afterWake);
              return;
            }
          }
        }
      };
      r.onerror = (ev: any) => {
        const err = String(ev?.error || "");
        if (err === "not-allowed" || err === "service-not-allowed" || err === "language-not-supported") {
          this.stop();
        }
      };
      r.onend = () => {
        this.rec = null;
        if (this.active) {
          this.restartTimer = window.setTimeout(() => {
            this.restartTimer = null;
            if (this.active && !this.rec) this.launch(Ctor);
          }, 600);
        }
      };
      this.rec = r;
      r.start();
    } catch {
      this.rec = null;
    }
  }

  stop(): void {
    this.active = false;
    if (this.restartTimer !== null) {
      window.clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
    try {
      this.rec?.abort?.();
    } catch {
      /* ignore */
    }
    this.rec = null;
  }
}

let activeAuxWatcher: AuxiliaryBrowserWakeWatcher | null = null;

export function notifyPinkyCommandPhase(recordingOrBusy: boolean): void {
  if (recordingOrBusy) activeAuxWatcher?.pauseForCommand();
  else activeAuxWatcher?.resumeAfterCommand();
}

async function createPinkyVoskService(
  onDead: () => void,
  onProgress?: (fraction: number) => void,
): Promise<SpotService> {
  await ensureVoskScript();
  const ModelCtor = window.Vosk!.Model;

  const model = await new Promise<VoskModelInstance>((resolve, reject) => {
    const m = new ModelCtor(VOSK_MODEL_URL, -2);
    const timeout = window.setTimeout(() => {
      try {
        m.terminate();
      } catch {
        /* ignore */
      }
      reject(new Error("Loading the wake model timed out."));
    }, 45_000);

    m.on("pk-progress", (detail: any) => {
      const loaded = Number(detail?.loaded || 0);
      const total = Number(detail?.total || 41_121_269);
      if (total > 0) onProgress?.(Math.max(0, Math.min(0.99, loaded / total)));
    });
    m.on("load", (detail: any) => {
      window.clearTimeout(timeout);
      if (detail?.result) {
        onProgress?.(1);
        resolve(m);
      } else {
        reject(new Error("The wake model could not initialize."));
      }
    });
    m.on("error", (detail: any) => {
      window.clearTimeout(timeout);
      reject(new Error(String(detail?.error || "Wake model error.")));
    });
  });

  // Closed grammar built exclusively from PINKY_CONFIG ("hey pinky", parts, phonetic decoys, "[unk]")
  const grammarJson = JSON.stringify(buildWakeGrammar(PINKY_CONFIG));
  const recognizer = new model.KaldiRecognizer(16000, grammarJson);

  let dead = false;
  let partialStreak = 0;
  let lastStreamStart = 0;
  let lastStreamEnd = 0;
  let lastWakeHitAtMs = 0;
  let ignoreUntilNextChunk = false;
  const pendingHits: SpotResult[] = [];
  let waitResolver: (() => void) | null = null;

  const emitWakeHit = () => {
    const now = Date.now();
    if (now - lastWakeHitAtMs < 1100) return; // debounce duplicate partial+final fire on the same wake
    lastWakeHitAtMs = now;
    partialStreak = 0;
    ignoreUntilNextChunk = true;
    const wakeSamples = Math.round(0.65 * 16000);
    const endPos = Math.max(wakeSamples, lastStreamEnd);
    const wakeStart = Math.max(0, Math.min(lastStreamStart, endPos - wakeSamples));
    pendingHits.push({
      phrase: PINKY_CONFIG.wakePhrase.toUpperCase(),
      wakeStart,
      wakeEnd: endPos,
      end: endPos,
      prob: 0.96,
    });
    try {
      recognizer.retrieveFinalResult();
    } catch {
      /* ignore */
    }
    if (waitResolver) {
      const r = waitResolver;
      waitResolver = null;
      r();
    }
  };

  recognizer.on("partialresult", (detail: any) => {
    if (dead || ignoreUntilNextChunk || isAppSpeaking()) return;
    const partial = String(detail?.result?.partial ?? "");
    const verdict = evaluateVoskWake(partial, partialStreak, false, PINKY_CONFIG);
    partialStreak = verdict.streak;
    if (verdict.wake) {
      emitWakeHit();
    } else if (waitResolver) {
      const r = waitResolver;
      waitResolver = null;
      r();
    }
  });

  recognizer.on("result", (detail: any) => {
    if (dead || isAppSpeaking()) return;
    if (ignoreUntilNextChunk) {
      ignoreUntilNextChunk = false;
      return;
    }
    const text = String(detail?.result?.text ?? "");
    const verdict = evaluateVoskWake(text, partialStreak, true, PINKY_CONFIG);
    partialStreak = 0;
    if (verdict.wake) {
      emitWakeHit();
    } else if (waitResolver) {
      const r = waitResolver;
      waitResolver = null;
      r();
    }
  });

  const auxWatcher = new AuxiliaryBrowserWakeWatcher(() => {
    if (!dead && !isAppSpeaking()) {
      emitWakeHit();
    }
  });
  activeAuxWatcher = auxWatcher;
  auxWatcher.start();

  const die = () => {
    if (dead) return;
    dead = true;
    onDead();
    if (activeAuxWatcher === auxWatcher) activeAuxWatcher = null;
    auxWatcher.stop();
    try {
      recognizer.remove();
    } catch {
      /* ignore */
    }
    try {
      model.terminate();
    } catch {
      /* ignore */
    }
  };

  return {
    async accept(samples: Float32Array, at: number, fresh: boolean): Promise<SpotResult[]> {
      if (dead) throw new Error("The wake listener stopped.");
      if (fresh) {
        partialStreak = 0;
        ignoreUntilNextChunk = false;
      }
      lastStreamStart = at;
      lastStreamEnd = at + samples.length;
      auxWatcher.noteVoicedChunk((samples.length / 16000) * 1000);

      // If auxiliary SpeechRecognition already queued a wake hit, return it immediately
      if (pendingHits.length > 0) {
        return pendingHits.splice(0, pendingHits.length);
      }

      await new Promise<void>((resolve) => {
        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          if (waitResolver === finish) waitResolver = null;
          resolve();
        };
        waitResolver = finish;
        try {
          recognizer.acceptWaveformFloat(samples, 16000);
        } catch {
          finish();
          return;
        }
        setTimeout(finish, 18);
      });

      return pendingHits.splice(0, pendingHits.length);
    },
    alive: () => !dead && model.ready,
    dispose: die,
  };
}

export function getPinkySpotService(onProgress?: (fraction: number) => void): Promise<SpotService> {
  if (!sharedSpotter) {
    const forget = () => {
      if (sharedSpotter === p) sharedSpotter = null;
    };
    const p: Promise<SpotService> = createPinkyVoskService(forget, onProgress).catch((e) => {
      forget();
      throw e;
    });
    sharedSpotter = p;
  }
  return sharedSpotter;
}
