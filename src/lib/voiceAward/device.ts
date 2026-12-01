/**
 * Voice points: the browser side of "always on" (owner, 1 Dec 2026).
 *
 * Small helpers the provider, the enrolment dialog and the listener share:
 *   - ONE long-lived AudioContext for the page, created and resumed inside a
 *     tap (iPhone Safari starts sound only in a tap, and a resume() outside
 *     one can stay pending for ever). Only the microphone stream comes and goes.
 *   - can this device run the voice check at all (WebAssembly with SIMD:
 *     iOS 16.4 or newer; Lockdown Mode turns WebAssembly off);
 *   - the microphone permission, the iPhone audio session, persistent storage,
 *     the person's on/off choice for this device.
 * Every access to storage or a newer API is guarded: a failure means "not
 * available", never an exception for the caller.
 */
import type { Permission } from "./alwaysOn";

/* ------------------------------------------------------------ the device */

export function isIOS(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  if (/iPad|iPhone|iPod/.test(ua)) return true;
  // iPadOS asks for the desktop site and says "Macintosh"; touch gives it away.
  return /Macintosh/.test(ua) && (navigator.maxTouchPoints || 0) > 1;
}

/** Inside the HEC Phone Mic iPhone app (Capacitor): voice points does not run there. */
export function isNativeApp(): boolean {
  try {
    const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
    return !!cap && typeof cap.isNativePlatform === "function" && cap.isNativePlatform() === true;
  } catch {
    return false;
  }
}

// The smallest module using a SIMD instruction (i8x16.popcnt), as wasm-feature-detect checks it.
const SIMD_PROBE = [0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11];

/** Why the voice check cannot run in this browser, or null when it can. */
export function voiceSupportProblem(): string | null {
  if (typeof window === "undefined") return "Voice points needs a browser.";
  if (!navigator.mediaDevices?.getUserMedia) return "This browser cannot use the microphone.";
  const W = (globalThis as unknown as { WebAssembly?: { validate?(b: Uint8Array): boolean } }).WebAssembly;
  if (!W || typeof W.validate !== "function") {
    return isIOS()
      ? "Voice points cannot run while Lockdown Mode is on for this iPhone."
      : "Voice points cannot run here: this browser has WebAssembly switched off.";
  }
  let simd = false;
  try {
    simd = W.validate(new Uint8Array(SIMD_PROBE));
  } catch {
    simd = false;
  }
  if (!simd) return isIOS() ? "Voice points needs iOS 16.4 or newer." : "Voice points needs a newer browser.";
  if (typeof AudioContext === "undefined" || typeof AudioWorkletNode === "undefined") {
    return isIOS() ? "Voice points needs iOS 16.4 or newer." : "Voice points needs a newer browser.";
  }
  return null;
}

/* ------------------------------------------------------ one AudioContext */

let shared: AudioContext | null = null;

/** The page's voice AudioContext, if one was made and is not closed. */
export function voiceAudioContext(): AudioContext | null {
  return shared && shared.state !== "closed" ? shared : null;
}

/**
 * Call it INSIDE a tap, a click or a key press, before any await: makes the
 * page's AudioContext (once) and asks it to run. Returns null when the browser
 * has no AudioContext.
 */
export function ensureVoiceContext(): AudioContext | null {
  try {
    if (!shared || shared.state === "closed") {
      if (typeof AudioContext === "undefined") return null;
      // iPhone: say "record and play" before the context exists, so switching later does not interrupt it.
      setCaptureAudioSession(true);
      shared = new AudioContext({ latencyHint: "interactive" });
    }
    if (shared.state !== "running") void shared.resume().catch(() => undefined);
    return shared;
  } catch {
    return null;
  }
}

/** resume() with a time limit: without a tap Chrome leaves it pending rather than failing. */
export async function resumeWithin(ctx: AudioContext | null, ms = 1000): Promise<boolean> {
  if (!ctx || ctx.state === "closed") return false;
  if (ctx.state === "running") return true;
  try {
    await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, ms))]);
  } catch {
    /* the state says it */
  }
  // resume() changes the state; read it afresh (TypeScript keeps the narrowing from before the await).
  return (ctx.state as AudioContextState) === "running";
}

/** Nothing uses the sound now: let the context sleep (it is resumed by the next tap or start). */
export function suspendVoiceContext(): void {
  const c = voiceAudioContext();
  if (c && c.state === "running") void c.suspend().catch(() => undefined);
}

/** Another person signed in or voice points went away: close it. */
export function closeVoiceContext(): void {
  const c = shared;
  shared = null;
  if (c && c.state !== "closed") void c.close().catch(() => undefined);
}

/* ------------------------------------------------------ iPhone audio session */

/** Safari 16.4+: record and play at once, so app sounds are not cut while the microphone is open. */
export function setCaptureAudioSession(on: boolean): void {
  try {
    const s = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
    if (s && typeof s === "object") s.type = on ? "play-and-record" : "auto";
  } catch {
    /* not available */
  }
}

/* ------------------------------------------------------------ permission */

type PermStatusLike = { state: string; onchange: (() => void) | null };

async function queryMic(): Promise<PermStatusLike | null> {
  try {
    const p = (navigator as unknown as { permissions?: { query(d: { name: string }): Promise<PermStatusLike> } }).permissions;
    if (!p?.query) return null;
    return await p.query({ name: "microphone" });
  } catch {
    return null; // Firefox and older Safari do not know "microphone"
  }
}

const asPermission = (s: string | undefined): Permission =>
  s === "granted" || s === "prompt" || s === "denied" ? s : "unknown";

/** The microphone permission now, and every change after it. Returns the stop function. */
export function watchMicPermission(cb: (p: Permission) => void): () => void {
  let stopped = false;
  let status: PermStatusLike | null = null;
  void queryMic().then((st) => {
    if (stopped) return;
    status = st;
    cb(asPermission(st?.state));
    if (st) st.onchange = () => { if (!stopped) cb(asPermission(st.state)); };
  });
  return () => {
    stopped = true;
    if (status) status.onchange = null;
  };
}

/* ------------------------------------------------------------ storage */

/** Asks the browser not to clear the voiceprint and the model (Safari clears unused storage after 7 days). */
export async function persistVoiceStorage(): Promise<boolean | null> {
  try {
    const sm = (navigator as unknown as { storage?: { persist?: () => Promise<boolean> } }).storage;
    if (!sm?.persist) return null;
    return await sm.persist();
  } catch {
    return null;
  }
}

/** The person's choice on this device: "on", "off", or null when never chosen. */
export const VOICE_PREF_KEY = (userId: string) => `hec-voice-points:${userId}`;

export function readVoicePref(userId: string | null): "on" | "off" | null {
  if (!userId) return null;
  try {
    const v = localStorage.getItem(VOICE_PREF_KEY(userId));
    return v === "on" || v === "off" ? v : null;
  } catch {
    return null;
  }
}

export function writeVoicePref(userId: string | null, v: "on" | "off" | null): void {
  if (!userId) return;
  try {
    if (v === null) localStorage.removeItem(VOICE_PREF_KEY(userId));
    else localStorage.setItem(VOICE_PREF_KEY(userId), v);
  } catch {
    /* private window: the choice lasts until the page closes */
  }
}

/**
 * Bumped after the voiceprint is saved or deleted on this device (profileStore), so the person's
 * other windows read it again: IndexedDB tells no other window, localStorage does ('storage' events).
 */
export const VOICE_PROFILE_PING_KEY = (userId: string) => `hec-voice-profile-changed:${userId}`;

export function pingVoiceProfileChanged(userId: string | null): void {
  if (!userId) return;
  try {
    localStorage.setItem(VOICE_PROFILE_PING_KEY(userId), `${Date.now()}:${Math.random().toString(36).slice(2, 8)}`);
  } catch {
    /* private window: the other windows read it at their next start */
  }
}

/**
 * Another window of this person on this device switched voice points on or off, or made or deleted
 * the voiceprint (review 1 Dec 2026: "Off" chosen in one window left the listening window on). A
 * 'storage' event never reaches the window that made the change. Returns the stop function.
 */
export function watchVoiceSettings(
  userId: string,
  on: { pref(v: "on" | "off" | null): void; profile(): void },
): () => void {
  if (typeof window === "undefined") return () => {};
  const prefKey = VOICE_PREF_KEY(userId);
  const pingKey = VOICE_PROFILE_PING_KEY(userId);
  const handler = (e: StorageEvent) => {
    if (e.key === null) {
      // The whole store was cleared.
      on.pref(readVoicePref(userId));
      on.profile();
    } else if (e.key === prefKey) {
      on.pref(readVoicePref(userId));
    } else if (e.key === pingKey) {
      on.profile();
    }
  };
  try {
    window.addEventListener("storage", handler);
  } catch {
    return () => {};
  }
  return () => {
    try {
      window.removeEventListener("storage", handler);
    } catch {
      /* gone */
    }
  };
}

/* ------------------------------------------------------------ the page */

/** A tap or key press has already happened in this page (Chrome lets sound start then). */
export function pageWasActivated(): boolean {
  try {
    const ua = (navigator as unknown as { userActivation?: { hasBeenActive?: boolean } }).userActivation;
    return !!ua?.hasBeenActive;
  } catch {
    return false;
  }
}

/** Narrower than the md breakpoint: the pill shows only its icon there. */
export function isPhoneWidth(): boolean {
  try {
    return typeof window !== "undefined" && !!window.matchMedia && window.matchMedia("(max-width: 767px)").matches;
  } catch {
    return false;
  }
}
