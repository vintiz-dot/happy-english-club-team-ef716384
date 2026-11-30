/**
 * Where a lesson of today stands, for the teacher's day: one word, a tone, and
 * whether its register can be marked now. Pure (no React, no Supabase); the
 * register rule is registerWindow's, never a second copy.
 */
import { dayjs } from "@/lib/date";
import type { Tone } from "@/components/aurelia";
import { opensAtLabel, registerWindow, type RegisterWindow } from "./registerWindow";
import { LESSON_WORDS } from "@/lib/copy/teacherDay";

// The ONE set of words for the teacher's day (C1 TCH-DAY, R4 Minor 5): the home, the attendance page, the register
// sheet and the classroom tools import them from here.
export {
  LESSON_WORDS,
  REGISTER_WORDS,
  REGISTER_ACTIONS,
  SLOW_SENTENCE,
  changesNotSaved,
  registerNote,
  registerOpensAt,
  savedAt,
  type RegisterNote,
} from "@/lib/copy/teacherDay";

type Dayjs = ReturnType<typeof dayjs>;

export type LessonKind = "cancelled" | "held" | "in_progress" | "unmarked" | "upcoming" | "other";

export interface DayLessonLike {
  id: string;
  date: string;
  start_time: string;
  end_time: string;
  status: string;
}

export interface LessonState {
  kind: LessonKind;
  /** The state in words, shown beside its icon. */
  word: string;
  /**
   * The lesson's status is Held: the "saved" rule of the register sheet (AttendanceDrawer). Worded
   * HELD_WORD ("Lesson held") on every screen that shows it: the home, the attendance page and the
   * register sheet say the same words for the same state (R3 review, Finding 4).
   */
  held: boolean;
  tone: Tone;
  window: RegisterWindow;
  /** The register rule allows marking now (teacher). Never true for a cancelled lesson. */
  registerOpen: boolean;
  /** "17:35" */
  opensAt: string;
  /** Minutes until the start, when it is still to come; else null. */
  minutesToStart: number | null;
}

const TZ = "Asia/Bangkok";

/**
 * The one word for a lesson whose stored status is Held. It says what is stored and no more: a teacher's Save
 * holds the lesson, but so can an admin or the Stars sync, so "Register saved" claimed something the page does
 * not know (R4 review, Major 1; the lead's round-4 wording was wrong).
 */
export const HELD_WORD = LESSON_WORDS.held;

/**
 * The one word for a finished lesson whose register nobody saved ("Register not marked"): the lists, the
 * register sheet's badge and (through the lead) the schedule's calendar say it for the same state.
 */
export const UNMARKED_WORD = LESSON_WORDS.unmarked;

/**
 * A stored status as a person reads it. Display only: the database stores "Canceled" and every
 * comparison keeps reading the stored value; a person reads "Cancelled" (one spelling on screen).
 */
export function statusWord(status: string | null | undefined): string {
  if (!status) return "Unknown";
  if (status === "Canceled") return LESSON_WORDS.cancelled;
  return status;
}

export function lessonState(lesson: DayLessonLike, now: Dayjs): LessonState {
  const w = registerWindow(lesson, now);
  const start = dayjs.tz(`${lesson.date} ${lesson.start_time}`, TZ);
  const end = dayjs.tz(`${lesson.date} ${lesson.end_time}`, TZ);
  const before = now.isBefore(start);
  const after = now.isAfter(end);
  const minutesToStart = before ? Math.ceil(start.diff(now, "second") / 60) : null;
  const base = { window: w, opensAt: opensAtLabel(w), minutesToStart, held: false };

  if (lesson.status === "Canceled") {
    return { ...base, kind: "cancelled", word: LESSON_WORDS.cancelled, tone: "danger", registerOpen: false };
  }
  const registerOpen = w.isOpen;
  if (lesson.status === "Held") {
    return { ...base, held: true, kind: before || after ? "held" : "in_progress", word: HELD_WORD, tone: "success", registerOpen };
  }
  if (lesson.status !== "Scheduled") {
    return { ...base, kind: "other", word: statusWord(lesson.status), tone: "neutral", registerOpen };
  }
  if (before) return { ...base, kind: "upcoming", word: LESSON_WORDS.upcoming, tone: "neutral", registerOpen };
  if (!after) return { ...base, kind: "in_progress", word: LESSON_WORDS.inProgress, tone: "brass", registerOpen };
  return { ...base, kind: "unmarked", word: UNMARKED_WORD, tone: "warn", registerOpen };
}

/**
 * A register waiting for the teacher: open by the one rule (registerWindow) and not saved (the lesson is
 * not Held, the "saved" rule). That is a lesson in progress whose register has opened, or a finished one
 * still Scheduled. Never a cancelled lesson, one not started, or one in an unknown status.
 */
export function registerWaiting(state: LessonState): boolean {
  if (state.held) return false;
  if (state.kind === "unmarked") return true;
  return state.kind === "in_progress" && state.registerOpen;
}

/**
 * The one lesson the top of the page is about, in this order: the lesson in
 * progress; a finished lesson whose register is still not marked (latest
 * first); the next one to come; the last one marked. Cancelled lessons are
 * never chosen (the caller says when they were all cancelled).
 */
export function pickFocus<T extends DayLessonLike>(
  lessons: T[],
  now: Dayjs,
): { lesson: T; state: LessonState; label: string } | null {
  const withState = lessons.map((lesson) => ({ lesson, state: lessonState(lesson, now) }));
  const live = withState.find((x) => x.state.kind === "in_progress");
  if (live) return { ...live, label: "Now" };
  const unmarked = withState.filter((x) => x.state.kind === "unmarked");
  if (unmarked.length) return { ...unmarked[unmarked.length - 1], label: "Still to mark" };
  const next = withState.find((x) => x.state.kind === "upcoming");
  if (next) return { ...next, label: "Next" };
  const held = withState.filter((x) => x.state.kind === "held");
  if (held.length) return { ...held[held.length - 1], label: "Last lesson" };
  return null;
}
