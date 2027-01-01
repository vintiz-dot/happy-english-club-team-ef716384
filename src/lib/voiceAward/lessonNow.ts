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
 * After class (owner, 5 Dec 2026: "voice points must work even when the class is
 * over"): a lesson stays open for commands from 10 minutes before its start until
 * the end of that day in Hanoi (`lessonsOpenForPoints`). When no lesson is running,
 * a command goes to the lesson of the day that ended last (the person can switch to
 * another of the day's lessons). `lessonsInWindow` is still "running now" (the
 * 10-minute margins), which wins whenever one is. The server applies the same day rule.
 *
 * Pure: imports nothing (Hanoi is UTC+7 all year, no daylight saving).
 */

export const LESSON_MARGIN_MIN = 10;
/** How many minutes before start_time a lesson opens for voice points (owner, 31 Dec 2026; it was 30 from 16 Dec). */
export const LESSON_OPEN_EARLY_MIN = 10;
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

/**
 * Lessons a command may be for now: today, not cancelled, from 10 minutes before the start
 * until the end of the day (after class too). The server's rule (voice-award `lessonOk`).
 */
export function lessonsOpenForPoints(rows: readonly LessonRow[], now: HanoiClock): LessonRow[] {
  return (rows ?? []).filter((r) => {
    if (!r || r.date !== now.date || r.status === "Canceled") return false;
    return now.minutes >= minutesOf(r.start_time) - LESSON_OPEN_EARLY_MIN;
  });
}

/** Formats minutes since midnight (e.g. 1140 -> "19:00"). */
export function formatClockMinutes(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.floor(totalMinutes)));
  return `${pad(Math.floor(clamped / 60))}:${pad(clamped % 60)}`;
}

/** The earliest non-cancelled lesson today that has not opened for points yet, if any. */
export function nextLessonToday(
  rows: readonly LessonRow[],
  now: HanoiClock,
): { lesson: LessonRow; startAt: string; opensAt: string } | null {
  const upcoming = (rows ?? [])
    .filter((r) => {
      if (!r || r.date !== now.date || r.status === "Canceled") return false;
      const start = minutesOf(r.start_time);
      return Number.isFinite(start) && now.minutes < start - LESSON_OPEN_EARLY_MIN;
    })
    .sort((a, b) => minutesOf(a.start_time) - minutesOf(b.start_time));
  if (!upcoming.length) return null;
  const lesson = upcoming[0];
  const startMin = minutesOf(lesson.start_time);
  return {
    lesson,
    startAt: formatClockMinutes(startMin),
    opensAt: formatClockMinutes(Math.max(0, startMin - LESSON_OPEN_EARLY_MIN)),
  };
}

export type LessonPick =
  | { kind: "none" }
  | { kind: "one"; lesson: LessonRow; chosen: boolean }
  | { kind: "choose"; lessons: LessonRow[] };

/**
 * Has the day moved on since the person picked a lesson (12 Dec 2026)?
 *
 * A pick used to hold until midnight: a class picked at 14:00 still took the commands of the
 * lesson running at 17:30, and they were matched against the wrong class's children. A pick is
 * the person's choice among the lessons of that moment, so it ends when another lesson of
 * theirs (`open`: the lessons open for points now)
 *  - came up after the pick (its window opened later, so the pick never weighed it) and has
 *    started while the picked lesson is over, or has its window open while the picked lesson
 *    has left its own; or
 *  - was on offer beside the picked lesson, which was in its window then and has left it since,
 *    while that other lesson was still in its window (a class picked for its last points in the
 *    ten minutes after its end: the class that follows takes over).
 * A lesson picked after its own window over one that was running (an admin's own class once it
 * is over, while another class is still on) was meant like that: it holds until a new lesson
 * comes up. Worked out from the lessons' times, not from what is running at this moment, so a
 * laptop that slept through the later lesson does not bring the old pick back.
 */
export function pickIsStale(open: readonly LessonRow[], now: HanoiClock, picked: LessonRow, pickedAt: HanoiClock): boolean {
  if (pickedAt.date !== now.date) return true;
  const t0 = pickedAt.minutes;
  const t = now.minutes;
  const pEnd = minutesOf(picked.end_time);
  const pickedInItsWindow = t0 <= pEnd + LESSON_MARGIN_MIN;
  return (open ?? []).some((l) => {
    if (!l || l.id === picked.id) return false;
    const a = minutesOf(l.start_time);
    if (a - LESSON_MARGIN_MIN > t0) {
      return (t >= a && t >= pEnd) || (t >= a - LESSON_MARGIN_MIN && t > pEnd + LESSON_MARGIN_MIN);
    }
    return pickedInItsWindow && minutesOf(l.end_time) > pEnd && t > pEnd + LESSON_MARGIN_MIN;
  });
}

/**
 * The lesson a command said now belongs to. `chosenSessionId` is the person's
 * pick, kept only while that lesson is still open for points and the day has not
 * moved on (`pickIsStale`). `chosenAt` is when they picked it (epoch ms); left out,
 * the pick counts as made this moment.
 */
export function pickLesson(rows: readonly LessonRow[], now: HanoiClock, chosenSessionId?: string | null, chosenAt?: number | null): LessonPick {
  const open = lessonsOpenForPoints(rows, now);
  if (!open.length) return { kind: "none" };
  if (chosenSessionId) {
    const c = open.find((r) => r.id === chosenSessionId);
    if (c && !(chosenAt != null && pickIsStale(open, now, c, hanoiNow(chosenAt)))) return { kind: "one", lesson: c, chosen: true };
  }
  const live = lessonsInWindow(open, now).sort((x, y) => minutesOf(x.start_time) - minutesOf(y.start_time));
  if (live.length === 1) return { kind: "one", lesson: live[0], chosen: false };
  if (live.length > 1) {
    const inside = live.filter((r) => now.minutes >= minutesOf(r.start_time) && now.minutes < minutesOf(r.end_time));
    if (inside.length === 1) return { kind: "one", lesson: inside[0], chosen: false };
    return { kind: "choose", lessons: live };
  }
  // After class: the lesson that ended last today. Two that ended at the same minute: the person picks.
  const byEnd = [...open].sort((x, y) => minutesOf(y.end_time) - minutesOf(x.end_time) || minutesOf(x.start_time) - minutesOf(y.start_time));
  const lastEnd = minutesOf(byEnd[0].end_time);
  const tied = byEnd.filter((r) => minutesOf(r.end_time) === lastEnd);
  if (tied.length === 1) return { kind: "one", lesson: tied[0], chosen: false };
  return { kind: "choose", lessons: tied.sort((x, y) => minutesOf(x.start_time) - minutesOf(y.start_time)) };
}

/**
 * The lesson meant when the person picks a CLASS (the Voice points card lists classes) and
 * that class has more than one lesson today (12 Dec 2026; it used to be whichever row the
 * server sent first): the one the rule above gives among that class's own lessons (running
 * now, else the one that ended last); if even that is a tie, the one that started last.
 */
export function lessonOfClass(rows: readonly LessonRow[], now: HanoiClock, classId: string): LessonRow | null {
  const p = pickLesson((rows ?? []).filter((r) => r && r.class_id === classId), now);
  if (p.kind === "one") return p.lesson;
  if (p.kind === "none") return null;
  return [...p.lessons].sort((x, y) => minutesOf(y.start_time) - minutesOf(x.start_time))[0] ?? null;
}
