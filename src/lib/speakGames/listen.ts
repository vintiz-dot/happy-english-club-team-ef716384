/**
 * Speaking games: the EAR. One microphone, opened once for a game, and one question asked of it per task:
 * "what did the child just say?" (owner, 10 Dec 2026: the voice is the controller).
 *
 * Three ears behind one shape, tried in this order:
 *   azure    the school's Azure Speech (the key video homework already uses, through get-speech-token). Sound is
 *            sent only WHILE a task is listening, never for a whole game: Azure bills the seconds it is sent.
 *              - echo / recall: the words wanted are known, so it runs a scripted pronunciation assessment: which
 *                words were said and how clearly (0-100);
 *              - everything else: plain dictation, so the words that come back are what was said, with no pull
 *                towards the right answer. A grammar fix is never helped: no word list is given for it.
 *   browser  the browser's own speech recognition, where there is one (Chrome, Safari). No key, no clarity score.
 *            Used when Azure cannot be reached, and on the no-sign-in preview page.
 *   typed    no microphone at all: the screen's text box plays the part of the voice. Only the preview page and
 *            the tests ask for it; a real game with no ear says so instead (GameProblem).
 *
 * Nothing is recorded or kept: the sound goes to the speech engine and only its words come back. hear.ts decides
 * what they mean.
 *
 * NOT PROVEN ON CHILDREN YET (10 Dec 2026): the pass marks for a scripted word (SAID_AT) and the pauses
 * (SETTLE_MS) are starting choices. Tune them from real plays, never by feel.
 */
import { supabase } from "@/integrations/supabase/client";
import { listInputs, loadProfile } from "@/lib/recorder/devices";
import { claimMic } from "@/lib/voiceAward/micClaims";
import { gameAudioConstraints, loadChosenGameMic, pickClassMic, type ClassMicWhy } from "./classMic";
import type { Heard, SpeakKind } from "./hear";

export type EarName = "azure" | "browser" | "typed" | "none";
export type EarProblem = "no-mic" | "denied" | "no-engine" | "in-app-browser";

export interface HearOptions {
  kind: SpeakKind;
  /** the exact words wanted, when there are any */
  say?: string | null;
  /** words to listen out for (the word to name, the word to use); never given for a fix */
  phrases?: string[];
  /** override whether Azure runs scripted PronunciationAssessmentConfig; false uses continuous dictation */
  scripted?: boolean;
  /** how long to listen at most */
  seconds: number;
  /** words so far, while the child is still talking */
  onPartial?: (text: string) => void;
  /** asked with the words so far after each phrase: true ends the listening early (the answer is already in) */
  enough?: (text: string, isPartial?: boolean) => boolean;
  /** ends the listening at once (the child tapped "done", the timer ran out, the game was left) */
  signal?: AbortSignal;
}

export interface Ear {
  name: EarName;
  micLabel?: string | null;
  micWhy?: ClassMicWhy | null;
  classroom?: boolean;
  hear(o: HearOptions): Promise<Heard>;
  /** how loud the microphone is right now, 0-1, for the moving ring on screen */
  level(): number;
  /** the typed ear only: the screen hands over what was typed */
  type?(text: string): void;
  close(): void;
}

/** A scripted word counts as said at this accuracy or more (Azure calls a word mispronounced below 60). */
export const SAID_AT = 40;
/** After the child stops, wait this long for more before taking the answer. */
export const SETTLE_MS = 1300;

/** Zalo, Facebook, Messenger and Instagram open links in their own browser, which gives a page no microphone. */
export function inAppBrowser(userAgent: string): boolean {
  return /Zalo|FBAN|FBAV|FB_IAB|Messenger|Instagram|Line\//i.test(userAgent || "");
}

// ------------------------------------------------------------------ the microphone and its level

interface Mic {
  stream: MediaStream;
  micLabel: string | null;
  micWhy: ClassMicWhy | null;
  classroom: boolean;
  level: () => number;
  close: () => void;
}

function classifyMicError(e: unknown): EarProblem {
  const name = (e as { name?: string })?.name ?? "";
  return name === "NotAllowedError" || name === "SecurityError" ? "denied" : "no-mic";
}

function isDeviceConstraintError(e: unknown): boolean {
  const name = (e as { name?: string })?.name ?? "";
  return name === "OverconstrainedError" || name === "NotFoundError" || name === "DevicesNotFoundError";
}

async function openMic(o: OpenOptions = {}): Promise<Mic | EarProblem> {
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) return "no-mic";
  const classroom = !!o.classroom;
  const releaseClaim = classroom ? claimMic("class-game", { exclusive: true }) : null;
  let supported: Record<string, boolean> | undefined;
  try {
    supported = navigator.mediaDevices.getSupportedConstraints?.() as unknown as Record<string, boolean> | undefined;
  } catch {
    supported = undefined;
  }

  const profile = classroom && o.userId ? loadProfile(o.userId) : null;
  const chosen = classroom && !o.deviceId ? loadChosenGameMic(o.userId) : null;
  let targetId: string | null = o.deviceId ?? null;
  let micWhy: ClassMicWhy | null = o.deviceId ? "chosen" : null;

  if (classroom && !targetId) {
    const inputs = await listInputs().catch(() => []);
    if (inputs.some((d) => !!d.label)) {
      const picked = pickClassMic(inputs, { profile, chosen });
      targetId = picked.device?.deviceId ?? null;
      micWhy = picked.why;
    }
  }

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: gameAudioConstraints({ classroom, deviceId: targetId, supported }),
    });
  } catch (e) {
    if (targetId && isDeviceConstraintError(e)) {
      let retryId: string | null = null;
      if (classroom) {
        const inputs = await listInputs().catch(() => []);
        if (inputs.some((d) => !!d.label)) {
          const picked = pickClassMic(inputs, { profile });
          retryId = picked.device?.deviceId ?? null;
          micWhy = picked.why;
        }
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: gameAudioConstraints({ classroom, deviceId: retryId, supported }),
        });
      } catch (e2) {
        if (retryId && isDeviceConstraintError(e2)) {
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              audio: gameAudioConstraints({ classroom, deviceId: null, supported }),
            });
            micWhy = null;
          } catch (e3) {
            releaseClaim?.();
            return classifyMicError(e3);
          }
        } else {
          releaseClaim?.();
          return classifyMicError(e2);
        }
      }
    } else {
      releaseClaim?.();
      return classifyMicError(e);
    }
  }

  if (classroom && !targetId) {
    const inputs = await listInputs().catch(() => []);
    const picked = pickClassMic(inputs, { profile, chosen });
    const currentId = stream.getAudioTracks()[0]?.getSettings?.().deviceId;
    if (picked.device?.deviceId && picked.device.deviceId !== currentId) {
      try {
        const nextStream = await navigator.mediaDevices.getUserMedia({
          audio: gameAudioConstraints({ classroom: true, deviceId: picked.device.deviceId, supported }),
        });
        for (const t of stream.getTracks()) t.stop();
        stream = nextStream;
        micWhy = picked.why;
      } catch {
        /* keep initial stream if switching to the picked room device failed */
      }
    } else if (!micWhy) {
      micWhy = picked.why;
    }
  }

  const micLabel = stream.getAudioTracks()[0]?.label || null;
  let ctx: AudioContext | null = null;
  let analyser: AnalyserNode | null = null;
  let buf: Uint8Array | null = null;
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (Ctx) {
      ctx = new Ctx();
      if (ctx.state === "suspended") void ctx.resume().catch(() => undefined);
      analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      ctx.createMediaStreamSource(stream).connect(analyser);
      buf = new Uint8Array(analyser.fftSize);
    }
  } catch { /* no meter: the game still listens */ }
  return {
    stream,
    micLabel,
    micWhy,
    classroom,
    level: () => {
      if (!analyser || !buf) return 0;
      analyser.getByteTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i++) { const v = (buf[i] - 128) / 128; sum += v * v; }
      return Math.min(1, Math.sqrt(sum / buf.length) * 4);
    },
    close: () => {
      for (const t of stream.getTracks()) t.stop();
      void ctx?.close().catch(() => undefined);
      releaseClaim?.();
    },
  };
}

// ------------------------------------------------------------------ Azure

let token: { value: string; region: string; at: number } | null = null;
/** Azure's token lasts ten minutes; a new one is asked for after eight. */
async function speechToken(): Promise<{ value: string; region: string } | null> {
  if (token && Date.now() - token.at < 8 * 60_000) return token;
  try {
    const { data, error } = await supabase.functions.invoke("get-speech-token");
    if (error || !data?.token || !data?.region) return null;
    token = { value: String(data.token), region: String(data.region), at: Date.now() };
    return token;
  } catch {
    return null;
  }
}

interface AzureWord { Word?: string; PronunciationAssessment?: { AccuracyScore?: number; ErrorType?: string } }
interface AzureBest { Lexical?: string; Display?: string; Words?: AzureWord[]; PronunciationAssessment?: { AccuracyScore?: number; PronScore?: number } }

/** A scripted assessment as plain "what was heard": the words said (not left out, clear enough) and the clarity. */
export function scriptedHeard(json: unknown): Heard {
  const best = ((json as { NBest?: AzureBest[] })?.NBest ?? [])[0];
  if (!best) return { text: "" };
  const said = (best.Words ?? []).filter((w) => {
    const pa = w.PronunciationAssessment;
    if (!w.Word || pa?.ErrorType === "Omission") return false;
    return (pa?.AccuracyScore ?? 100) >= SAID_AT;
  });
  const clarity = best.PronunciationAssessment?.AccuracyScore ?? best.PronunciationAssessment?.PronScore;
  return { text: said.map((w) => w.Word).join(" "), clarity: typeof clarity === "number" && said.length ? Math.round(clarity) : null };
}

async function azureEar(mic: Mic): Promise<Ear | null> {
  const first = await speechToken();
  if (!first) return null;
  const sdk = await import("microsoft-cognitiveservices-speech-sdk");

  const hear = async (o: HearOptions): Promise<Heard> => {
    const t = await speechToken();
    if (!t) return { text: "" };
    const speechConfig = sdk.SpeechConfig.fromAuthorizationToken(t.value, t.region);
    speechConfig.speechRecognitionLanguage = "en-US";
    // Children stop to think: a pause is not the end of the answer.
    speechConfig.setProperty(sdk.PropertyId.Speech_SegmentationSilenceTimeoutMs, o.kind === "name" ? "750" : "1200");
    speechConfig.setProperty(sdk.PropertyId.SpeechServiceConnection_InitialSilenceTimeoutMs, String(Math.round(o.seconds * 1000)));
    const audioConfig = sdk.AudioConfig.fromStreamInput(new MediaStream(mic.stream.getAudioTracks()));
    const recognizer = new sdk.SpeechRecognizer(speechConfig, audioConfig);
    const scripted = o.scripted ?? (!mic.classroom && (o.kind === "echo" || o.kind === "recall") && !!o.say);
    const phrases = (o.phrases?.length ? o.phrases : !scripted && o.say ? [o.say] : [])
      .map((p) => p.trim())
      .filter(Boolean);
    if (scripted && o.say) {
      const pa = new sdk.PronunciationAssessmentConfig(o.say, sdk.PronunciationAssessmentGradingSystem.HundredMark, sdk.PronunciationAssessmentGranularity.Word, true);
      pa.applyTo(recognizer);
    } else if (phrases.length && o.kind !== "fix" && o.kind !== "join") {
      const list = sdk.PhraseListGrammar.fromRecognizer(recognizer);
      for (const p of phrases) list.addPhrase(p);
    }

    return new Promise<Heard>((resolve) => {
      const finals: string[] = [];
      let lastPartial = "";
      let cancelError: string | null = null;
      let lastJson: unknown = null;
      let spoke = 0; // seconds of speech in the finished phrases
      let done = false;
      let settle: ReturnType<typeof setTimeout> | null = null;
      let partialTimer: ReturnType<typeof setTimeout> | null = null;
      const finish = (overrideText?: string) => {
        if (done) return;
        done = true;
        if (settle) clearTimeout(settle);
        if (partialTimer) clearTimeout(partialTimer);
        clearTimeout(limit);
        o.signal?.removeEventListener("abort", onAbort);
        const text = (overrideText ?? [...finals, lastPartial.trim()].filter(Boolean).join(" ")).trim();
        const out: Heard = scripted && lastJson
          ? { ...scriptedHeard(lastJson), ...(cancelError ? { error: cancelError } : {}) }
          : { text, seconds: spoke || null, ...(cancelError ? { error: cancelError } : {}) };
        const close = () => {
          try { recognizer.close(); } catch { /* closed */ }
          try { audioConfig.close(); } catch { /* closed */ }
        };
        if (scripted) close();
        else { try { recognizer.stopContinuousRecognitionAsync(close, close); } catch { close(); } }
        resolve(out);
      };
      const onAbort = () => finish();
      // A little past the task's time, so a sentence begun in time can end.
      const limit = setTimeout(() => finish(), o.seconds * 1000 + 1500);
      o.signal?.addEventListener("abort", onAbort);
      if (o.signal?.aborted) { finish(); return; }

      recognizer.recognizing = (_s, e) => {
        if (settle) { clearTimeout(settle); settle = null; }
        const seg = e.result.text ?? "";
        lastPartial = seg;
        const liveText = [...finals, lastPartial].filter(Boolean).join(" ");
        o.onPartial?.(o.kind === "name" && seg.trim() ? seg : liveText);
        if (mic.classroom && !scripted && o.kind === "name") {
          const segTrim = seg.trim();
          const matchedNow = (segTrim && o.enough?.(segTrim, true)) || o.enough?.(liveText, true);
          if (matchedNow) {
            if (!partialTimer) {
              partialTimer = setTimeout(() => {
                partialTimer = null;
                const curSeg = lastPartial.trim();
                const curFull = [...finals, curSeg].filter(Boolean).join(" ");
                if (curSeg && o.enough?.(curSeg, true)) finish(curSeg);
                else if (o.enough?.(curFull, true)) finish(curFull);
              }, 450);
            }
          } else if (partialTimer) {
            clearTimeout(partialTimer);
            partialTimer = null;
          }
        }
      };
      recognizer.recognized = (_s, e) => {
        if (e.result.reason !== sdk.ResultReason.RecognizedSpeech || !e.result.text) return;
        const seg = e.result.text.trim();
        lastPartial = "";
        if (partialTimer) { clearTimeout(partialTimer); partialTimer = null; }
        finals.push(e.result.text);
        spoke += Number(e.result.duration ?? 0) / 10_000_000;
        try { lastJson = JSON.parse(e.result.properties.getProperty(sdk.PropertyId.SpeechServiceResponse_JsonResult)); } catch { lastJson = null; }
        const text = finals.join(" ");
        o.onPartial?.(o.kind === "name" && seg ? seg : text);
        // A scripted line is one phrase. An open answer ends when it is already enough, or after a quiet moment;
        // a long talk runs to its time (or the child's "done").
        if (o.kind === "name" && seg && o.enough?.(seg, false)) { finish(seg); return; }
        if (scripted || o.enough?.(text, false)) { finish(text); return; }
        if (o.kind !== "talk") settle = setTimeout(() => finish(), SETTLE_MS);
      };
      recognizer.canceled = (_s, e) => {
        if (e?.reason === sdk.CancellationReason?.Error) {
          cancelError = String(e.errorCode ?? "canceled").slice(0, 60);
        }
        finish();
      };
      if (scripted) {
        // One phrase, heard once: Azure marks left-out words only in this mode (not in continuous recognition).
        recognizer.recognizeOnceAsync(
          (result) => {
            if (result.reason === sdk.ResultReason.RecognizedSpeech) {
              try { lastJson = JSON.parse(result.properties.getProperty(sdk.PropertyId.SpeechServiceResponse_JsonResult)); } catch { lastJson = null; }
              if (!lastJson && result.text) finals.push(result.text);
            }
            finish();
          },
          () => finish(),
        );
        return;
      }
      recognizer.startContinuousRecognitionAsync(undefined, () => finish());
    });
  };

  return { name: "azure", micLabel: mic.micLabel, micWhy: mic.micWhy, classroom: mic.classroom, hear, level: mic.level, close: mic.close };
}

// ------------------------------------------------------------------ the browser's own recognition

type BrowserRecognition = {
  lang: string; continuous: boolean; interimResults: boolean; maxAlternatives: number;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: (() => void) | null; onend: (() => void) | null;
  start: () => void; stop: () => void; abort: () => void;
};

function browserRecognition(): (new () => BrowserRecognition) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => BrowserRecognition; webkitSpeechRecognition?: new () => BrowserRecognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function browserEar(mic: Mic | null): Ear | null {
  const Rec = browserRecognition();
  if (!Rec) return null;
  const hear = (o: HearOptions) =>
    new Promise<Heard>((resolve) => {
      const rec = new Rec();
      rec.lang = "en-US";
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      let finals = "";
      let latestFinal = "";
      let lastInterim = "";
      let done = false;
      let settle: ReturnType<typeof setTimeout> | null = null;
      const started = Date.now();
      const finish = (overrideText?: string) => {
        if (done) return;
        done = true;
        if (settle) clearTimeout(settle);
        clearTimeout(limit);
        o.signal?.removeEventListener("abort", onAbort);
        try { rec.abort(); } catch { /* stopped */ }
        const text = (overrideText ?? finals + " " + lastInterim).trim();
        resolve({ text, seconds: text ? (Date.now() - started) / 1000 : null });
      };
      const onAbort = () => finish();
      const limit = setTimeout(() => finish(), o.seconds * 1000 + 1500);
      o.signal?.addEventListener("abort", onAbort);
      rec.onresult = (e) => {
        let interim = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const r = e.results[i];
          if (r.isFinal) {
            latestFinal = r[0].transcript;
            finals += " " + latestFinal;
          } else {
            interim += " " + r[0].transcript;
          }
        }
        lastInterim = interim;
        if (settle) { clearTimeout(settle); settle = null; }
        const seg = latestFinal.trim();
        o.onPartial?.(o.kind === "name" && !interim.trim() && seg ? seg : (finals + interim).trim());
        if (!interim.trim() && finals.trim()) {
          if (o.kind === "name" && seg && o.enough?.(seg, false)) { finish(seg); return; }
          if (o.enough?.(finals.trim(), false)) { finish(finals.trim()); return; }
          if (o.kind !== "talk") settle = setTimeout(() => finish(), SETTLE_MS);
        }
      };
      rec.onerror = () => finish();
      rec.onend = () => finish();
      try { rec.start(); } catch { finish(); }
    });
  return { name: "browser", micLabel: mic?.micLabel ?? null, micWhy: mic?.micWhy ?? null, classroom: mic?.classroom ?? false, hear, level: () => mic?.level() ?? 0, close: () => mic?.close() };
}

// ------------------------------------------------------------------ typed (preview and tests only)

export function typedEar(): Ear {
  let waiting: ((text: string) => void) | null = null;
  return {
    name: "typed",
    hear: (o) =>
      new Promise<Heard>((resolve) => {
        let done = false;
        const finish = (text: string) => {
          if (done) return;
          done = true;
          waiting = null;
          clearTimeout(limit);
          resolve({ text, clarity: text.trim() ? 85 : null, seconds: text.trim() ? Math.max(1, text.trim().split(/\s+/).length / 2) : null });
        };
        const limit = setTimeout(() => finish(""), o.seconds * 1000 + 1500);
        o.signal?.addEventListener("abort", () => finish(""));
        waiting = finish;
      }),
    level: () => 0,
    type: (text) => waiting?.(text),
    close: () => { waiting?.(""); },
  };
}

// ------------------------------------------------------------------ no ear (Team Showdown, the teacher judges)

/** Hears nothing: a class game with no usable microphone still runs, and the teacher decides every answer. */
export function noEar(): Ear {
  return {
    name: "none",
    hear: (o) =>
      new Promise<Heard>((resolve) => {
        const t = setTimeout(() => resolve({ text: "" }), o.seconds * 1000 + 1500);
        o.signal?.addEventListener("abort", () => { clearTimeout(t); resolve({ text: "" }); });
      }),
    level: () => 0,
    close: () => undefined,
  };
}

// ------------------------------------------------------------------ opening an ear

export interface OpenOptions {
  /** the no-sign-in preview: never ask Azure (there is no account to ask as) */
  preview?: boolean;
  /** tests and the preview's "no microphone" switch */
  typed?: boolean;
  /** opened from a classroom game: prefer the room microphone, disable browser noiseSuppression, pause Voice Points */
  classroom?: boolean;
  /** explicit hardware microphone deviceId selected by the teacher */
  deviceId?: string | null;
  /** signed-in user id, to resolve the saved Class Recorder device profile */
  userId?: string | null;
}

/** Call from a tap: browsers give the microphone only to a page the person has just touched. */
export async function openEar(o: OpenOptions = {}): Promise<Ear | EarProblem> {
  if (o.typed) return typedEar();
  if (typeof navigator !== "undefined" && inAppBrowser(navigator.userAgent)) return "in-app-browser";
  const mic = await openMic(o);
  if (typeof mic === "string") return mic;
  if (!o.preview) {
    const azure = await azureEar(mic).catch(() => null);
    if (azure) return azure;
  }
  const browser = browserEar(mic);
  if (browser) return browser;
  mic.close();
  return "no-engine";
}
