/**
 * Which lesson a voice command belongs to (owner, 1 Dec 2026).
 *
 * The same rule as the `voice-award` edge function (supabase/functions/voice-award/index.ts,
 * `hanoiNow` and `lessonOk`): the lesson is today in Hanoi, not cancelled, and
 * now is between 10 minutes before its start and 10 minutes after its end, to
 * the minute. Deciding it here first means a command said outside a lesson
 * makes no network call at all.
 *
 * When more than one lesson fits (an admin, two classes at once; or the
 * margins of two lessons back to back) a lesson whose own times hold now wins
 * when it is the only one (its end minute belongs to the next lesson, so two
 * lessons back to back never tie); otherwise nothing is guessed and the person
 * picks the class. Either way the provider offers every lesson in its window,
 * so a pick made for the person can be changed.
 *
 * Pure: imports nothing (Hanoi is UTC+7 all year, no daylight saving).
 */

export const LESSON_MARGIN_MIN = 10;
const HANOI_OFFSET_MS = 7 * 3600 * 1000;

export interface LessonRow {
  id: string;
  class_id: string;
  date: string;
  start_time: string;
  end_time: string;
  status?: string | null;
  /** The class's name, when the query joined it. */
  className?: string | null;
}

export interface HanoiClock {
  /** YYYY-MM-DD in Hanoi. */
  date: string;
  /** Minutes since midnight in Hanoi (whole minutes, as the server counts). */
  minutes: number;
}

const pad = (n: number) => (n < 10 ? "0" + n : String(n));

/** Today's date and the minute of the day in Hanoi. */
export function hanoiNow(at: Date | number = Date.now()): HanoiClock {
  const ms = typeof at === "number" ? at : at.getTime();
  const d = new Date(ms + HANOI_OFFSET_MS);
  return {
    date: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`,
    minutes: d.getUTCHours() * 60 + d.getUTCMinutes(),
  };
}

/** "16:15:00" -> 975. Anything unreadable -> NaN (never matches). */
export function minutesOf(t: string | null | undefined): number {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(t ?? ""));
  return m ? Number(m[1]) * 60 + Number(m[2]) : NaN;
}

/** Lessons the server would accept a command for right now. */
export function lessonsInWindow(rows: readonly LessonRow[], now: HanoiClock): LessonRow[] {
  return (rows ?? []).filter((r) => {
    if (!r || r.date !== now.date || r.status === "Canceled") return false;
    const a = minutesOf(r.start_time);
    const b = minutesOf(r.end_time);
    return now.minutes >= a - LESSON_MARGIN_MIN && now.minutes <= b + LESSON_MARGIN_MIN;
  });
}

export type LessonPick =
  | { kind: "none" }
  | { kind: "one"; lesson: LessonRow; chosen: boolean }
  | { kind: "choose"; lessons: LessonRow[] };

/**
 * The lesson a command said now belongs to. `chosenSessionId` is the person's
 * pick, kept only while that lesson is still in its window.
 */
export function pickLesson(rows: readonly LessonRow[], now: HanoiClock, chosenSessionId?: string | null): LessonPick {
  const open = lessonsInWindow(rows, now).sort((x, y) => minutesOf(x.start_time) - minutesOf(y.start_time));
  if (!open.length) return { kind: "none" };
  if (chosenSessionId) {
    const c = open.find((r) => r.id === chosenSessionId);
    if (c) return { kind: "one", lesson: c, chosen: true };
  }
  if (open.length === 1) return { kind: "one", lesson: open[0], chosen: false };
  const inside = open.filter((r) => now.minutes >= minutesOf(r.start_time) && now.minutes < minutesOf(r.end_time));
  if (inside.length === 1) return { kind: "one", lesson: inside[0], chosen: false };
  return { kind: "choose", lessons: open };
}
