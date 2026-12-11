/**
 * Before the voice roll call or the daily reading: is the lesson's recording really carrying sound? (owner,
 * 11 Dec 2026, the outside review of the voice work: recording health first, and a check BEFORE the voice work.)
 *
 * Why: on 10 Dec 2026 (Venus) the teacher's microphone sent digital silence all lesson. Nobody saw it in class, eight
 * children did the roll call, and without a teacher's track three were refused "not one voice". The server knows this
 * while the lesson runs: every half-minute piece of a silent microphone is flagged (class_recording_chunks.below_floor).
 * `lesson_recording_live_check` (20261211194000) gives the lesson's staff the counts; this file turns them into the
 * same three words the recording check uses after the lesson (src/lib/recordingHealth.ts).
 *
 * Pure: no reads, no clock. What cannot be seen is said, never guessed:
 *   - the children's Lark transmitters record on themselves and arrive after the lesson, so the teacher is asked;
 *   - "sound is arriving" is not "loud enough": a weak microphone passes here and is judged after the lesson.
 * Nothing here blocks a button. The teacher decides; the page only says what it sees.
 */
import type { CheckLevel, HealthLevel } from "@/lib/recordingHealth";

/** One track's newest pieces, as lesson_recording_live_check sends them. */
export interface LiveTrack {
  pieces: number;
  quiet: number;
  newestQuiet: boolean;
  /** Seconds since the newest piece reached the server. */
  lastSAgo: number | null;
}
export interface LiveCheck {
  /** The recording's status; null = the lesson has no recording. */
  status: string | null;
  runningS: number | null;
  teacher: LiveTrack | null;
  room: LiveTrack | null;
}

export type ReadyCheckId = "recorder" | "teacher_mic" | "room_mic" | "child_mics";
export interface ReadyCheck {
  id: ReadyCheckId;
  level: CheckLevel;
  title: string;
  found: string;
  todo: string | null;
}
export interface RollCallReady {
  level: HealthLevel;
  headline: string;
  checks: ReadyCheck[];
}

export const READY_LIMITS = {
  /** A piece is about this long (the recorder's chunk). */
  pieceS: 30,
  /** Newest piece older than this: the laptop is behind, so the microphones cannot be judged right now. */
  staleS: 120,
  /** A recording younger than this has not sent its first piece yet. */
  firstPieceS: 90,
} as const;

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
function track(v: unknown): LiveTrack | null {
  if (!v || typeof v !== "object") return null;
  const t = v as Record<string, unknown>;
  const pieces = num(t.pieces), quiet = num(t.quiet);
  if (pieces === null || quiet === null || pieces <= 0) return null;
  return { pieces, quiet: Math.min(quiet, pieces), newestQuiet: t.newest_quiet === true, lastSAgo: num(t.last_s_ago) };
}
/** The function's answer, read defensively; null = not an answer (the caller then shows nothing new). */
export function parseLiveCheck(raw: unknown): LiveCheck | null {
  if (!raw || typeof raw !== "object" || !("status" in raw)) return null;
  const r = raw as Record<string, unknown>;
  const tracks = (r.tracks && typeof r.tracks === "object" ? r.tracks : {}) as Record<string, unknown>;
  return { status: typeof r.status === "string" ? r.status : null, runningS: num(r.running_s), teacher: track(tracks.teacher), room: track(tracks.room) };
}

/** "half a minute", "minute", "2 minutes": how long `pieces` pieces last, for "the last ...". Never overstated. */
export function piecesWord(pieces: number): string {
  const s = pieces * READY_LIMITS.pieceS;
  if (s <= 30) return "half a minute";
  const m = Math.floor(s / 60);
  return m === 1 ? "minute" : `${m} minutes`;
}
const minutes = (s: number) => { const m = Math.max(1, Math.round(s / 60)); return m === 1 ? "1 minute" : `${m} minutes`; };

interface MicWords { id: "teacher_mic" | "room_mic"; title: string; the: string; fix: string; why: (what: string) => string }
const TEACHER: MicWords = {
  id: "teacher_mic", title: "The teacher's microphone", the: "the teacher's microphone",
  fix: "Check that it is switched on and not muted, and that its receiver is plugged into the laptop.",
  why: (what) => `Without it the teacher's words count as the child's voice, and the ${what} is likely to be refused.`,
};
const ROOM: MicWords = {
  id: "room_mic", title: "The room microphone", the: "the room microphone",
  fix: "Check the microphone chosen for the room on the recorder page.",
  why: () => "Without it the children's microphones cannot be lined up with the lesson.",
};

function micCheck(w: MicWords, t: LiveTrack | null, runningS: number | null, what: string): ReadyCheck {
  const base = { id: w.id, title: w.title };
  if (!t) {
    if (runningS !== null && runningS < READY_LIMITS.firstPieceS) {
      return { ...base, level: "unknown", found: "The recording has only just begun, so there is nothing to judge yet.", todo: "Look again in a minute." };
    }
    return {
      ...base, level: "unknown", todo: "Look at its level on the recorder page.",
      found: `No sound from ${w.the} has reached the server yet. The laptop may be catching up on a slow connection.`,
    };
  }
  if (t.lastSAgo !== null && t.lastSAgo > READY_LIMITS.staleS) {
    return {
      ...base, level: "unknown", todo: "Look at its level on the recorder page.",
      found: `The newest sound from ${w.the} reached the server ${minutes(t.lastSAgo)} ago, so it cannot be judged right now. The laptop may be catching up on a slow connection.`,
    };
  }
  const cap = w.title;
  if (t.quiet >= t.pieces) {
    // One quiet piece is half a minute of silence: worth a look, not yet a verdict.
    if (t.pieces === 1) {
      return { ...base, level: "warning", found: `${cap} has sent no sound in its first half minute.`, todo: `Say a few words near it and look again. ${w.fix}` };
    }
    return {
      ...base, level: "not_ready", todo: `${w.fix} ${w.why(what)}`,
      found: `${cap} has sent no sound for the last ${piecesWord(t.pieces)}.`,
    };
  }
  if (t.newestQuiet) {
    return { ...base, level: "warning", found: `${cap} went quiet in the last half minute.`, todo: `Say a few words near it and look again. ${w.fix}` };
  }
  return { ...base, level: "ready", found: "Sound is arriving from it. How loud it is can only be judged after the lesson.", todo: null };
}

export interface ReadyOptions {
  /** "roll call" or "reading": the word the sentences use. */
  what: "roll call" | "reading";
  /** The teacher pressed "All mics are on" for this lesson on this device. */
  micsOn: boolean;
}

/** The verdict before the voice work, from the server's live counts and the teacher's own confirmation. */
export function rollCallReady(live: LiveCheck, o: ReadyOptions): RollCallReady {
  const checks: ReadyCheck[] = [];
  const recording = live.status === "recording";
  checks.push(recording
    ? { id: "recorder", level: "ready", title: "The recorder", found: live.runningS !== null ? `It has been recording for ${minutes(live.runningS)}.` : "It is recording.", todo: null }
    : { id: "recorder", level: "not_ready", title: "The recorder", found: "The recorder is not running for this lesson.", todo: `Start it first: the ${o.what} is timed by the recording.` });
  if (recording) {
    checks.push(micCheck(TEACHER, live.teacher, live.runningS, o.what));
    checks.push(micCheck(ROOM, live.room, live.runningS, o.what));
  }
  checks.push(o.micsOn
    ? { id: "child_mics", level: "ready", title: "The children's Lark microphones", found: "You confirmed that every one is switched on.", todo: null }
    : {
      id: "child_mics", level: "warning", title: "The children's Lark microphones",
      found: "They record on themselves, so nothing can check them from here.",
      todo: "Look at each one: switched on, its light showing, clipped on. Then confirm below.",
    });

  const bad = checks.filter((c) => c.level === "not_ready");
  const warn = checks.filter((c) => c.level === "warning");
  const unknown = checks.filter((c) => c.level === "unknown");
  if (bad.length) return { level: "not_ready", headline: `Not ready for the ${o.what}. ${bad[0].found}`, checks };
  const open = warn.length + unknown.length;
  if (open) {
    return { level: "warning", checks, headline: open === 1 ? `One thing to look at before the ${o.what}.` : `${open} things to look at before the ${o.what}.` };
  }
  return { level: "ready", headline: `Ready for the ${o.what}.`, checks };
}
