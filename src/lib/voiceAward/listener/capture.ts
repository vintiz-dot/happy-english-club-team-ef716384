/**
 * Microphone capture: getUserMedia -> AudioWorklet (inline, from a Blob URL) ->
 * blocks of Float32 -> our own 16 kHz resampler. Browser only.
 *
 * Always on (1 Dec 2026):
 *   - The page's ONE AudioContext is handed in (made and resumed inside a tap,
 *     src/lib/voiceAward/device.ts). It is never closed here; only the stream
 *     comes and goes. The worklet module is added to a context once.
 *   - Every kind of sound processing is OFF (echo cancellation, noise
 *     suppression, gain control, voice isolation): the class recorder and the
 *     noise meter ask the same, so the three can share the lapel microphone
 *     without one getting the other's processed sound.
 *   - getUserMedia gives up after 8 s while the window has focus; when the
 *     window has no focus (Chrome holds the microphone until it does) it says
 *     so and waits. resume() is never waited on for more than a second.
 *   - The track's mute / unmute / ended and the time since the last sound are
 *     reported, so a phone that took the microphone away is noticed.
 */
import { Resampler, TARGET_RATE } from "./resample";
import type { CaptureStats, ContinuousRecording, MicOpenOptions } from "../listenerApi";

const WORKLET = `
class HecCapture extends AudioWorkletProcessor {
  constructor(o) { super(); this.buf = new Float32Array(2048); this.n = 0; this.ch = (o && o.processorOptions && o.processorOptions.channel) === 1 ? 1 : 0; }
  process(inputs) {
    const ch = inputs[0] && (inputs[0][this.ch] || inputs[0][0]);
    if (ch) {
      for (let i = 0; i < ch.length; i++) {
        this.buf[this.n++] = ch[i];
        if (this.n === this.buf.length) { this.port.postMessage(this.buf, [this.buf.buffer]); this.buf = new Float32Array(2048); this.n = 0; }
      }
    }
    return true;
  }
}
registerProcessor("hec-capture", HecCapture);
`;

export const GUM_TIMEOUT_MS = 8000;
const FOCUS_HINT_MS = 3000;
const RESUME_MS = 1000;
/** The enrolment recording never keeps more than this (about 19 MB). */
const MAX_RECORD_S = 300;

export type MicFailWhy = "denied" | "missing" | "busy" | "timeout" | "gesture" | "aborted" | "unsupported";

/** A failure to open the microphone, with the reason the always-on state machine needs. */
export class MicError extends Error {
  constructor(readonly why: MicFailWhy, message: string) {
    super(message);
    this.name = why === "aborted" ? "AbortError" : "MicError";
  }
}

const DENIED = "The microphone is blocked for this site. Allow it in the browser settings, then try again.";

function classify(e: unknown): MicError {
  const name = (e as { name?: string })?.name ?? "";
  if (name === "NotAllowedError" || name === "SecurityError" || name === "PermissionDeniedError") return new MicError("denied", DENIED);
  if (name === "NotFoundError" || name === "OverconstrainedError" || name === "DevicesNotFoundError") {
    return new MicError("missing", "No microphone was found. Plug one in and try again.");
  }
  if (name === "TypeError") return new MicError("unsupported", "This browser cannot use the microphone.");
  return new MicError("busy", "The microphone could not be started. Another app may be using it.");
}

function hasFocus(): boolean {
  try {
    return typeof document === "undefined" || document.hasFocus();
  } catch {
    return true;
  }
}

/**
 * The constraints every voice capture uses: one channel, no processing. A two-channel kit's receiver (7 Dec 2026,
 * src/lib/recorder/twoChannel.ts) is opened with two, so the teacher's side can be taken alone instead of a mix of
 * the teacher and the students' mic.
 */
export function micConstraints(deviceId?: string, channels: 1 | 2 = 1): MediaTrackConstraints {
  const c: Record<string, unknown> = {
    echoCancellation: false,
    noiseSuppression: false,
    autoGainControl: false,
    channelCount: channels === 2 ? { ideal: 2 } : 1,
  };
  if (deviceId) c.deviceId = { exact: deviceId };
  try {
    const sup = navigator.mediaDevices?.getSupportedConstraints?.() as unknown as Record<string, boolean> | undefined;
    if (sup?.voiceIsolation) c.voiceIsolation = false;
  } catch {
    /* older browsers */
  }
  return c as unknown as MediaTrackConstraints;
}

/** getUserMedia with a time limit that only counts while the window has focus. */
function getMic(constraints: MediaTrackConstraints, opts: MicOpenOptions): Promise<MediaStream> {
  return new Promise<MediaStream>((resolve, reject) => {
    const timeoutMs = opts.timeoutMs ?? GUM_TIMEOUT_MS;
    const signal = opts.signal;
    let settled = false;
    let deadline = Date.now() + timeoutMs;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let hint: ReturnType<typeof setTimeout> | null = null;
    const finish = () => {
      settled = true;
      if (timer) clearTimeout(timer);
      if (hint) clearTimeout(hint);
      signal?.removeEventListener("abort", onAbort);
      try { window.removeEventListener("focus", onFocus); } catch { /* no window */ }
    };
    const onAbort = () => {
      if (settled) return;
      finish();
      reject(new MicError("aborted", "Stopped."));
    };
    const arm = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(check, Math.max(50, deadline - Date.now()));
    };
    const check = () => {
      if (settled) return;
      if (!hasFocus()) {
        // Chrome keeps the request waiting until the window is clicked: say so, and wait.
        opts.onWaitingFocus?.();
        deadline = Date.now() + timeoutMs;
        arm();
        return;
      }
      if (Date.now() >= deadline) {
        finish();
        reject(new MicError("timeout", "The microphone took too long to start."));
        return;
      }
      arm();
    };
    const onFocus = () => {
      deadline = Date.now() + timeoutMs;
      arm();
    };
    if (signal?.aborted) {
      onAbort();
      return;
    }
    signal?.addEventListener("abort", onAbort, { once: true });
    try { window.addEventListener("focus", onFocus); } catch { /* no window */ }
    hint = setTimeout(() => {
      if (!settled && !hasFocus()) opts.onWaitingFocus?.();
    }, FOCUS_HINT_MS);
    arm();
    navigator.mediaDevices.getUserMedia({ audio: constraints }).then(
      (s) => {
        if (settled) {
          // Too late: nobody is waiting for it any more.
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        finish();
        resolve(s);
      },
      (e) => {
        if (settled) return;
        finish();
        reject(classify(e));
      },
    );
  });
}

async function resumeWithin(ctx: AudioContext, ms: number): Promise<boolean> {
  if (ctx.state === "running") return true;
  if (ctx.state === "closed") return false;
  try {
    await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, ms))]);
  } catch {
    /* the state says it */
  }
  // resume() changes the state; read it afresh (TypeScript keeps the narrowing from before the await).
  return (ctx.state as AudioContextState) === "running";
}

const modules = new WeakMap<BaseAudioContext, Promise<void>>();

/** Adds the capture worklet to a context once (a second registerProcessor of the same name fails). */
function loadWorklet(ctx: AudioContext): Promise<void> {
  let p = modules.get(ctx);
  if (!p) {
    p = (async () => {
      const url = URL.createObjectURL(new Blob([WORKLET], { type: "application/javascript" }));
      try {
        await ctx.audioWorklet.addModule(url);
      } finally {
        URL.revokeObjectURL(url);
      }
    })();
    p.catch(() => modules.delete(ctx));
    modules.set(ctx, p);
  }
  return p;
}

export interface Mic {
  /** Called with 16 kHz mono samples, about every 40 ms. */
  onSamples: ((s: Float32Array) => void) | null;
  /** The track was muted (a call, Siri, a locked screen), unmuted, or ended (unplugged, permission taken back). */
  onTrack?: ((state: "muted" | "unmuted" | "ended") => void) | null;
  /** The label of the microphone actually in use. */
  label: string | null;
  stats(): CaptureStats;
  /** Stops the track and disconnects; closes the context only when it was made here. */
  close(): void;
}

export async function openMic(opts: MicOpenOptions = {}): Promise<Mic> {
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
    throw new MicError("unsupported", "This browser cannot use the microphone.");
  }
  const given = opts.ctx && opts.ctx.state !== "closed" ? opts.ctx : null;
  let ctx: AudioContext;
  try {
    ctx = given ?? new AudioContext();
  } catch {
    throw new MicError("unsupported", "This browser cannot play or record sound here.");
  }
  const own = !given;
  // Before any await: inside a tap this is what lets the sound start.
  if (ctx.state !== "running") void ctx.resume().catch(() => undefined);
  let stream: MediaStream | null = null;
  try {
    // No sound without a tap: then do not open the microphone either (no surprise prompt, no mic light).
    if (!(await resumeWithin(ctx, RESUME_MS))) throw new MicError("gesture", "Tap to start the microphone.");
    stream = await getMic(micConstraints(opts.deviceId), opts);
    // A two-channel kit: open it again with both sides, and listen to the teacher's side only.
    let side: 0 | 1 | null = null;
    {
      const t0 = stream.getAudioTracks()[0];
      const want = opts.channelFor?.(t0?.label || null) ?? null;
      if (want !== null && t0) {
        const id = String((t0.getSettings?.() as { deviceId?: string } | undefined)?.deviceId ?? opts.deviceId ?? "");
        stream.getTracks().forEach((t) => t.stop());
        stream = await getMic(micConstraints(id || undefined, 2), opts);
        const ch = Number((stream.getAudioTracks()[0]?.getSettings?.() as { channelCount?: number } | undefined)?.channelCount);
        side = ch === 2 ? want : null;
      }
    }
    // iPhone may interrupt the context when the audio session switches to recording: ask again.
    if (!(await resumeWithin(ctx, RESUME_MS))) throw new MicError("gesture", "Tap to start the microphone.");
    await loadWorklet(ctx);
    if (opts.signal?.aborted) throw new MicError("aborted", "Stopped.");
    const src = ctx.createMediaStreamSource(stream);
    const node = side === null
      ? new AudioWorkletNode(ctx, "hec-capture", { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1 })
      : new AudioWorkletNode(ctx, "hec-capture", {
        numberOfInputs: 1, numberOfOutputs: 1, channelCount: 2, channelCountMode: "explicit", channelInterpretation: "discrete",
        processorOptions: { channel: side },
      });
    const mute = ctx.createGain();
    mute.gain.value = 0;
    src.connect(node);
    node.connect(mute).connect(ctx.destination); // some browsers only run a worklet that reaches the destination
    const resampler = new Resampler(ctx.sampleRate, TARGET_RATE);
    const track = stream.getAudioTracks()[0] ?? null;
    const st = stream;
    let lastAudioAt = performance.now();
    let closed = false;
    const onMute = () => mic.onTrack?.("muted");
    const onUnmute = () => mic.onTrack?.("unmuted");
    const onEnded = () => {
      if (!closed) mic.onTrack?.("ended");
    };
    const mic: Mic = {
      onSamples: null,
      onTrack: null,
      label: track?.label || null,
      stats() {
        return {
          trackState: track ? (track.readyState as "live" | "ended") : null,
          trackMuted: !!track?.muted,
          contextState: ctx.state,
          sinceAudioMs: performance.now() - lastAudioAt,
          label: track?.label || null,
        };
      },
      close() {
        if (closed) return;
        closed = true;
        mic.onSamples = null;
        mic.onTrack = null;
        try {
          node.port.onmessage = null;
          node.disconnect();
          mute.disconnect();
          src.disconnect();
        } catch {
          /* already disconnected */
        }
        if (track) {
          track.removeEventListener("mute", onMute);
          track.removeEventListener("unmute", onUnmute);
          track.removeEventListener("ended", onEnded);
        }
        st.getTracks().forEach((t) => t.stop());
        if (own) void ctx.close().catch(() => undefined);
      },
    };
    node.port.onmessage = (e: MessageEvent<Float32Array>) => {
      lastAudioAt = performance.now();
      const cb = mic.onSamples;
      if (cb) cb(resampler.process(e.data));
    };
    if (track) {
      track.addEventListener("mute", onMute);
      track.addEventListener("unmute", onUnmute);
      track.addEventListener("ended", onEnded);
    }
    return mic;
  } catch (e) {
    stream?.getTracks().forEach((t) => t.stop());
    if (own) void ctx.close().catch(() => undefined);
    throw e instanceof MicError ? e : classify(e);
  }
}

/**
 * One continuous recording (the enrolment dialog): the microphone is opened
 * ONCE, inside the Start tap, and the reading and the five "HEC" samples are
 * cut out of it by sample position. iPhone is slow to open a microphone, and
 * reopening it for each 1.5 s "HEC" lost the word.
 */
export async function startContinuousRecording(opts: MicOpenOptions = {}): Promise<ContinuousRecording> {
  const mic = await openMic(opts);
  const chunks: Float32Array[] = [];
  let total = 0;
  let level = 0;
  const cap = MAX_RECORD_S * TARGET_RATE;
  mic.onSamples = (s) => {
    if (total < cap) {
      chunks.push(s);
      total += s.length;
    }
    let e = 0;
    for (let i = 0; i < s.length; i++) e += s[i] * s[i];
    const db = 10 * Math.log10(e / Math.max(1, s.length) + 1e-10);
    level = Math.max(0, Math.min(1, (db + 60) / 50));
  };
  return {
    label: mic.label,
    now: () => total,
    full: () => total >= cap,
    level: () => level,
    slice(from: number, to: number): Float32Array {
      const a = Math.max(0, Math.min(total, Math.floor(from)));
      const b = Math.max(a, Math.min(total, Math.floor(to)));
      const out = new Float32Array(b - a);
      let off = 0;
      for (const c of chunks) {
        const cEnd = off + c.length;
        if (cEnd > a && off < b) {
          const s0 = Math.max(a, off) - off;
          const s1 = Math.min(b, cEnd) - off;
          out.set(c.subarray(s0, s1), Math.max(a, off) - a);
        }
        off = cEnd;
        if (off >= b) break;
      }
      return out;
    },
    stop() {
      mic.close();
      level = 0;
    },
  };
}
