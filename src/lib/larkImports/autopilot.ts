/**
 * The classroom laptop's background Lark import (owner, 5 Dec 2026: "detect Lark transmitters when plugged in and
 * import automatically without needing the page open"). Pure decisions, imported by DesktopLarkAutopilot.tsx and
 * tested by scripts/pgtest/lark-autopilot.test.mjs.
 *
 * Which lesson a plugged-in transmitter belongs to: the newest lesson recorded ON THIS LAPTOP (src/lib/desktop.ts
 * `recordedHere`) whose lesson ended within the last 12 hours. Never a lesson recorded elsewhere: an admin signed in
 * here can read every room's lessons, and a transmitter must not go to another room's. The import's own checks still
 * apply on top (file length against the lesson, files already sent to another lesson left out).
 */

export interface LessonRow {
  id: string;
  status: string;
  audio_deleted_at: string | null;
  scheduled_start: string | null;
  scheduled_end: string | null;
  started_at?: string | null;
  ended_at?: string | null;
  label: string;
}

export type Target =
  | { kind: "none" }                                       // nothing recorded here lately
  | { kind: "wait"; lesson: LessonRow; why: string }       // recorded here, not ready for mics yet
  | { kind: "go"; lesson: LessonRow };

export const LOOK_BACK_MS = 12 * 3600_000;

/** Which recording (if any) the transmitters plugged in now go to. */
export function pickTarget(rows: LessonRow[], recordedHere: { id: string }[], nowMs: number): Target {
  const here = new Set(recordedHere.map((r) => r.id));
  const mine = rows
    .filter((r) => here.has(r.id) && r.scheduled_start && r.scheduled_end)
    .filter((r) => Date.parse(r.scheduled_start!) <= nowMs && Date.parse(r.scheduled_end!) >= nowMs - LOOK_BACK_MS)
    .sort((a, b) => Date.parse(b.scheduled_start!) - Date.parse(a.scheduled_start!));
  const r = mine[0];
  if (!r) return { kind: "none" };
  if (r.audio_deleted_at) return { kind: "none" };
  if (r.status === "complete") return { kind: "go", lesson: r };
  if (r.status === "abandoned") return { kind: "go", lesson: r };   // a late stop that kept the lesson: the server decides
  return { kind: "wait", lesson: r, why: r.status === "recording" ? "the lesson is still being recorded" : "the recording's last pieces are still being sent" };
}

/**
 * EVERY lesson recorded here in the last 12 hours that can take mics (owner, 7 Dec 2026: Venus and Mars were taught
 * back to back while the transmitters recorded both in one go, and every file went to the newest lesson). Each gets
 * its own import, and each import takes only the files recorded during its lesson (drives.ts recordedInLesson).
 * `go`: newest first. `wait`: the newest lesson not ready yet, if it is newer than every `go` one.
 */
export function pickTargets(rows: LessonRow[], recordedHere: { id: string }[], nowMs: number): { go: LessonRow[]; wait: Extract<Target, { kind: "wait" }> | null } {
  const here = new Set(recordedHere.map((r) => r.id));
  const mine = rows
    .filter((r) => here.has(r.id) && r.scheduled_start && r.scheduled_end && !r.audio_deleted_at)
    .filter((r) => Date.parse(r.scheduled_start!) <= nowMs && Date.parse(r.scheduled_end!) >= nowMs - LOOK_BACK_MS)
    .sort((a, b) => Date.parse(b.scheduled_start!) - Date.parse(a.scheduled_start!));
  const go = mine.filter((r) => r.status === "complete" || r.status === "abandoned");
  const first = mine[0];
  const wait = first && !go.includes(first)
    ? { kind: "wait" as const, lesson: first, why: first.status === "recording" ? "the lesson is still being recorded" : "the recording's last pieces are still being sent" }
    : null;
  return { go, wait };
}

/**
 * Release the lesson to the monitor by itself? Only when all four transmitters are on the server, checked complete,
 * and no import for it is running. With fewer, the hold set by the import stands: the teacher's "Done, transcribe
 * now" or the hold's own 6-hour lapse ends it, as before (a fourth mic plugged in later would otherwise miss the
 * report).
 */
export function shouldStartNow(completeMics: number[], importRunning: boolean, alreadyAsked: boolean): boolean {
  return !alreadyAsked && !importRunning && [1, 2, 3, 4].every((n) => completeMics.includes(n));
}

/**
 * Transmitters the desktop app sees at a drive letter (by their number file) that the page cannot read, because this
 * computer was never shown that drive: the teacher must press "Add a transmitter to this computer" once for it.
 */
export function unknownDrives<D extends { root: string; tag: { id: string; transmitter: number } | null; wavs: number }>(drives: D[], seenTagIds: string[]): D[] {
  const seen = new Set(seenTagIds);
  return drives.filter((d) => d.tag && d.wavs > 0 && !seen.has(d.tag.id));
}
