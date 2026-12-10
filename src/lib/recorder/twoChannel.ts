// Two-channel wireless kits (owner, 7 Dec 2026: "the teacher's mics will have two channels, one for the teacher and
// the other for the students"). A BOYA receiver with two transmitters, in stereo (split) mode, sends one transmitter
// on the left channel and the other on the right. The teacher wears one; the other is passed among the children.
//
// The recorder keeps the teacher's side as the teacher track (unchanged: transcription, voice points) and records
// the other side as a students' mic. After class that side goes up through the Lark mic path as one more mic
// (mic1..mic4), so the lesson monitor lines it up and names voices exactly as it does a Lark transmitter.
//
// Pure: no browser, no network (scripts/pgtest/two-channel.test.mjs).

/** What the mic check saved for the teacher's two-channel receiver, on this laptop. */
export interface TwoChannelSetup {
  /** The receiver's side that carries the teacher's transmitter: 0 = left, 1 = right. */
  teacherChannel: 0 | 1;
  /**
   * The mic number the students' side is sent as: 5 to 8, never a Lark transmitter's 1-4 (owner, 8 Dec 2026: "it's
   * student mic 5"; it had defaulted to 4 and took Lark transmitter 4's place in Jupiter's lesson).
   */
  studentMic: 5 | 6 | 7 | 8;
  /** Lark transmitters are used in this room too: then the report waits for them ("Done, transcribe now"). */
  larkToo: boolean;
  /** When the teacher last confirmed the side (ISO). */
  checkedAt: string;
}

export const DEFAULT_STUDENT_MIC: TwoChannelSetup["studentMic"] = 5;
/** The numbers the students' mic may take. */
export const STUDENT_MICS = [5, 6, 7, 8] as const;

export const sideName = (c: 0 | 1) => (c === 0 ? "left" : "right");
export const otherChannel = (c: 0 | 1): 0 | 1 => (c === 0 ? 1 : 0);

/** A saved setup read back from storage or the server, or null when it is not a usable one. */
export function readSetup(v: unknown): TwoChannelSetup | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const tc = o.teacherChannel, sm = o.studentMic;
  if (tc !== 0 && tc !== 1) return null;
  // A setup saved before 8 Dec 2026 says 4 (the old default) or another Lark number: it becomes 5.
  const mic = (STUDENT_MICS as readonly unknown[]).includes(sm) ? (sm as TwoChannelSetup["studentMic"]) : DEFAULT_STUDENT_MIC;
  return { teacherChannel: tc, studentMic: mic, larkToo: o.larkToo === true, checkedAt: typeof o.checkedAt === "string" ? o.checkedAt : "" };
}

/** What recorder_device_profiles holds of one browser's mic check (the caller's own rows). */
export interface SavedKitRow { install_id: string; teacher_label: string | null; checks: unknown; updated_at: string | null }

/**
 * 10 Dec 2026 (audit of the recording chain): the kit's set-up is saved per browser, and the students' mic reached
 * the server in 1 of 4 lessons because the browser that records had none while another window on the same laptop
 * did. The set-up this teacher saved for the SAME receiver (same label) in another browser is taken up: the newest
 * one. Null when this browser has its own, the teacher's mic is the phone, or no other browser has one.
 */
export function setupFromOtherBrowsers(
  mine: { installId: string; teacherLabel: string; hasSetup: boolean; teacherOnPhone?: boolean; verifiedAt?: string | null },
  rows: SavedKitRow[],
): TwoChannelSetup | null {
  if (mine.hasSetup || mine.teacherOnPhone || !mine.teacherLabel) return null;
  const found = rows
    .filter((r) => r && r.install_id !== mine.installId && r.teacher_label === mine.teacherLabel)
    // Only a set-up whose mic check kept its result (10 Dec 2026 on): the side saved on 8 Dec, before that, was the
    // silent one two days later, and copying it made the teacher track silence.
    .filter((r) => ((r.checks as Record<string, any> | null)?.two_channel_check)?.saved_as === "two")
    .map((r) => ({ at: String(r.updated_at ?? ""), setup: readSetup((r.checks as Record<string, unknown> | null)?.two_channel) }))
    .filter((r): r is { at: string; setup: TwoChannelSetup } => !!r.setup)
    // 10 Dec 2026: only a set-up made AFTER this browser's own mic check. The owner unticked "two mics" in a mic
    // check, and the set-up of two days before was copied straight back over that choice (Venus, 10 Dec).
    .filter((r) => !olderThanMicCheck(r.setup, mine.verifiedAt))
    .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
  return found[0]?.setup ?? null;
}

/**
 * Is this kit set-up older than the browser's own mic check (by more than a minute)? The mic check saves the two at
 * the same moment, so an older set-up can only be one copied in from another browser over a later mic check that
 * was saved as one mic: the later choice wins. Unknown times: not older (nothing is thrown away on a guess).
 */
export function olderThanMicCheck(setup: Pick<TwoChannelSetup, "checkedAt"> | null | undefined, verifiedAt: string | null | undefined): boolean {
  const made = Date.parse(String(setup?.checkedAt ?? "")), checked = Date.parse(String(verifiedAt ?? ""));
  if (!Number.isFinite(made) || !Number.isFinite(checked)) return false;
  return made < checked - 60_000;
}

/** Names that look like a two-transmitter wireless receiver (a hint only: the meters decide). */
export function looksLikeTwoChannelKit(label: string | null | undefined): boolean {
  return /\bboya|boyalink|boyamic|by-?v\d|by-?wm|wireless\s*mic|rx\b|receiver/i.test(String(label ?? ""));
}

// ---- "Speak now": which side moved ------------------------------------------------------------------------------

/** One short window's levels on both sides (dBFS RMS). */
export interface SideWindow { leftDb: number; rightDb: number }

export type SideVerdict =
  | { kind: "side"; teacherChannel: 0 | 1; gapDb: number }
  /** Both sides carry the same sound: the receiver is in mono (mixed) mode, or the device has one channel. */
  | { kind: "same" }
  | { kind: "too_quiet" }
  | { kind: "unclear"; gapDb: number };

/** A window counts as speech when its louder side is above this. */
export const SPEECH_DB = -45;
/** The side the teacher spoke into must be at least this much louder, on the median speech window. */
export const SIDE_GAP_DB = 6;
/** Under this gap on every speech window the two sides are one sound. */
export const SAME_DB = 0.5;
/** Speech windows needed before deciding (the worklet's blocks: about 43 ms at 48 kHz, so about 1 s of speech). */
export const MIN_SPEECH_WINDOWS = 24;

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/**
 * The teacher spoke into their own transmitter while the other lay still: the side that moved is theirs. Decided
 * on the median left-minus-right gap over the speech windows, so a cough on the other side does not flip it.
 */
export function decideSide(windows: SideWindow[]): SideVerdict {
  const speech = windows.filter((w) => Math.max(w.leftDb, w.rightDb) > SPEECH_DB);
  if (speech.length < MIN_SPEECH_WINDOWS) return { kind: "too_quiet" };
  const gaps = speech.map((w) => w.leftDb - w.rightDb);
  if (gaps.every((g) => Math.abs(g) < SAME_DB)) return { kind: "same" };
  const g = median(gaps);
  if (Math.abs(g) < SIDE_GAP_DB) return { kind: "unclear", gapDb: Math.round(Math.abs(g) * 10) / 10 };
  return { kind: "side", teacherChannel: g > 0 ? 0 : 1, gapDb: Math.round(Math.abs(g) * 10) / 10 };
}

/**
 * 10 Dec 2026: the side found from the live meters alone, with nothing pressed. The teacher only talks; when one
 * side has carried about a second of speech and is far louder than the other (twice the gap "Speak now" needs),
 * that side is theirs. Anything less clear is left to "Speak now" or Swap: null.
 */
export const LIVE_SIDE_GAP_DB = 12;
export function sideFromLive(windows: SideWindow[]): 0 | 1 | null {
  const v = decideSide(windows);
  return v.kind === "side" && v.gapDb >= LIVE_SIDE_GAP_DB ? v.teacherChannel : null;
}

/** Are two blocks of samples one signal (a mono source copied to both sides)? */
export function identicalBlocks(a: Float32Array, b: Float32Array, eps = 1e-4): boolean {
  if (a.length !== b.length) return false;
  let peak = 0;
  for (let i = 0; i < a.length; i++) peak = Math.max(peak, Math.abs(a[i]));
  if (peak < 1e-3) return false; // silence says nothing
  for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > eps) return false;
  return true;
}

// ---- The students' side as one WAV after class --------------------------------------------------------------------

/** One stored piece of the students' side: where it starts on the recording's timeline, and its length. */
export interface PieceSpan { seq: number; tMs: number; frames: number }

export type WavPart = { kind: "silence"; frames: number } | { kind: "piece"; seq: number; frames: number };

/**
 * The pieces in timeline order, with silence where the timeline has a gap (a reload, a lost device), so frame n of
 * the file is the recording's frame n: the server's line-up starts from the right place. An overlap (should not
 * happen) is cut from the later piece's start.
 */
export function wavPlan(pieces: PieceSpan[], sampleRate: number): { parts: WavPart[]; frames: number; skip: Map<number, number> } {
  const sorted = [...pieces].sort((a, b) => a.tMs - b.tMs || a.seq - b.seq);
  const parts: WavPart[] = [];
  const skip = new Map<number, number>();
  let at = sorted.length ? Math.round((sorted[0].tMs * sampleRate) / 1000) : 0;
  const lead = at;
  if (lead > 0) parts.push({ kind: "silence", frames: lead });
  for (const p of sorted) {
    const want = Math.round((p.tMs * sampleRate) / 1000);
    if (want > at) { parts.push({ kind: "silence", frames: want - at }); at = want; }
    const cut = Math.min(p.frames, Math.max(0, at - want));
    if (cut > 0) skip.set(p.seq, cut);
    const n = p.frames - cut;
    if (n > 0) { parts.push({ kind: "piece", seq: p.seq, frames: n }); at += n; }
  }
  return { parts, frames: at, skip };
}

/** A 44-byte header for 16-bit mono PCM. */
export function wavHeader(frames: number, sampleRate: number): Uint8Array {
  const bytes = frames * 2;
  const h = new Uint8Array(44);
  const v = new DataView(h.buffer);
  const s = (o: number, t: string) => { for (let i = 0; i < t.length; i++) h[o + i] = t.charCodeAt(i); };
  s(0, "RIFF"); v.setUint32(4, 36 + bytes, true); s(8, "WAVE");
  s(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  s(36, "data"); v.setUint32(40, bytes, true);
  return h;
}

/** The file name the students' side goes up with (also how a second try is recognised: same name and size). */
export const studentWavName = (recordingId: string) => `students-mic-${recordingId.slice(0, 8)}.wav`;

/** Shorter than this, nothing is sent (the server refuses a mic under a minute). */
export const MIN_STUDENT_MS = 60_000;
