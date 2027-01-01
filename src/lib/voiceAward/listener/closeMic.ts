/**
 * Close-mic check (owner, 7 Dec 2026): when voice points listens through the teacher's
 * clip-on (lapel) microphone, the teacher's voice is far louder on it than any child's.
 * A child a metre or two away arrives about 15-20 dB below the wearer (inverse square from
 * ~20 cm), so loudness tells the wearer apart much better than a voiceprint does on a
 * 1-3 s clip in a noisy room. Here, a command that is about as loud as the wearer usually
 * is counts as the teacher; anything quieter goes to the voiceprint check as before.
 *
 * The wearer's usual level comes from the last five minutes of speech on this microphone (the
 * loud frames on a lapel are its wearer's), or, until 20 s of speech have been heard, from the
 * reading made at set-up when the same microphone is in use. With a set-up level the running one
 * may not sink more than SETUP_SLACK_DB below it.
 *
 * Pure: imports only listener modules (and types).
 */
import type { CloseMicInfo } from "../listenerApi";
import { speechFlags } from "./vad";

/** A command this many dB under the wearer's usual level or less still counts as the wearer. */
export const CLOSE_GAP_DB = 9;
/**
 * Speech frames (10 ms) kept for the running level: five minutes of speech. Long on purpose: in
 * group work the lapel hears the children for minutes while its wearer is quiet, and the
 * wearer's level must not sink to theirs.
 */
export const LEVEL_HISTORY_FRAMES = 30000;
/** The running level is trusted after this many speech frames (20 s). */
export const LEVEL_MIN_FRAMES = 2000;
/** The wearer's level: this percentile of speech frames (the loud ones are the wearer's). */
export const WEARER_PERCENTILE = 0.9;
/** With a set-up level on this microphone, the running level is never taken below it by more than this. */
export const SETUP_SLACK_DB = 6;
/** A clip's level: the same percentile of its own speech frames, so like is compared with like. */
export const CLIP_PERCENTILE = WEARER_PERCENTILE;

/** A label that names a clip-on, lapel or wireless receiver (same words as the recorder's hint). */
const CLIP_ON = /lapel|lavalier|lav\b|clip|wireless|receiver|boya|rode|hollyland|lark|dji mic|saramonic|gck/i;

export function looksLikeClipOn(label: string | null | undefined): boolean {
  return !!label && CLIP_ON.test(label);
}

/**
 * Lower-case, without the "(1234:abcd)" USB id and without the "Default - " / "Communications - " that
 * Chrome puts before the SAME microphone when Windows uses it for that (1 Jan 2027: a voiceprint made on
 * "Communications - Anker" looked for that exact name), so "Microphone (GCK) (301a:2021)" = "Microphone (GCK)". */
export function sameMicLabel(a: string | null | undefined, b: string | null | undefined): boolean {
  const n = (s: string) => s.replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)\s*$/i, "").replace(/^(?:default|communications) - /i, "").trim().toLowerCase();
  return !!a && !!b && n(a) === n(b);
}

/**
 * The plugged-in microphone a saved name means: the device itself first, then Windows' "Default" or
 * "Communications" stand-in for it. Undefined when it is not plugged in.
 */
export function findMicByLabel<T extends { deviceId: string; kind: string; label: string }>(devices: readonly T[], label: string | null): T | undefined {
  const same = devices.filter((d) => d.kind === "audioinput" && sameMicLabel(d.label, label));
  return same.find((d) => d.deviceId !== "default" && d.deviceId !== "communications") ?? same[0];
}

export function percentileOf(values: ArrayLike<number>, p: number): number | null {
  if (!values.length) return null;
  const s = Array.from(values).sort((x, y) => x - y);
  return s[Math.min(s.length - 1, Math.max(0, Math.floor(p * s.length)))];
}

/** The level (dB) of the speech in a wave, or null when there is too little speech (under 0.2 s). */
export function speechLevelDb(wave: Float32Array, p = CLIP_PERCENTILE): number | null {
  const { flags, energies } = speechFlags(wave);
  const on: number[] = [];
  for (let f = 0; f < flags.length; f++) if (flags[f]) on.push(energies[f]);
  return on.length >= 20 ? percentileOf(on, p) : null;
}

/** Keeps the last five minutes of speech-frame levels on the microphone in use. */
export class LevelTracker {
  private buf = new Float64Array(LEVEL_HISTORY_FRAMES);
  private n = 0;

  push(db: number): void {
    if (!Number.isFinite(db)) return;
    this.buf[this.n % LEVEL_HISTORY_FRAMES] = db;
    this.n++;
  }

  reset(): void {
    this.n = 0;
  }

  get frames(): number {
    return Math.min(this.n, LEVEL_HISTORY_FRAMES);
  }

  /** The wearer's usual speech level, or null until 20 s of speech have been heard. */
  wearerDb(): number | null {
    if (this.frames < LEVEL_MIN_FRAMES) return null;
    return percentileOf(this.buf.subarray(0, this.frames), WEARER_PERCENTILE);
  }
}

export type CloseMicCheck = CloseMicInfo;

export function closeMicCheck(clipDb: number | null, running: number | null, setupDb: number | null): CloseMicCheck {
  const refDb = running !== null && setupDb !== null ? Math.max(running, setupDb - SETUP_SLACK_DB) : running ?? setupDb;
  const ref = running !== null ? "running" : setupDb !== null ? "setup" : "none";
  if (clipDb === null || refDb === null) return { clipDb, refDb, ref, close: null };
  return { clipDb, refDb, ref, close: refDb - clipDb <= CLOSE_GAP_DB };
}
