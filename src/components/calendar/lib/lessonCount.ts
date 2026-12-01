/**
 * How the Schedule counts its lessons in words (C4, R7-ADMIN Minor): a cancelled lesson or a holiday is still
 * a lesson in the count, and the count says how many of them are, as the class page says its own ("not counting
 * 2 cancelled or holiday"). "Mon 30, 2 lessons" used to count the cancelled one with no word for it.
 *
 *   day row      "No lessons", "1 lesson", "2 lessons (1 cancelled)", "3 lessons (1 cancelled, 1 holiday)"
 *   count line   "9 lessons", "9 lessons, 2 cancelled", "9 lessons, 1 cancelled, 1 holiday"
 *
 * Pure: only the lessons' own states (getStatusKey) decide.
 */
import { getStatusKey, type CalendarEvent } from "./calendarStatus";

export interface LessonCount {
  /** Every lesson shown, cancelled and holidays included. */
  all: number;
  cancelled: number;
  holiday: number;
}

export function countLessons(events: CalendarEvent[]): LessonCount {
  let cancelled = 0;
  let holiday = 0;
  for (const event of events) {
    const key = getStatusKey(event);
    if (key === "canceled") cancelled += 1;
    else if (key === "holiday") holiday += 1;
  }
  return { all: events.length, cancelled, holiday };
}

function lessonsWord(n: number): string {
  if (n === 0) return "No lessons";
  return n === 1 ? "1 lesson" : `${n} lessons`;
}

function offParts(c: LessonCount): string[] {
  const parts: string[] = [];
  if (c.cancelled > 0) parts.push(`${c.cancelled} cancelled`);
  if (c.holiday > 0) parts.push(`${c.holiday} ${c.holiday === 1 ? "holiday" : "holidays"}`);
  return parts;
}

/**
 * Under a day's date, in two parts (C5, R8-ADMIN Minor S6): the count and its bracket, so the day row can keep each
 * part whole and break only between them ("2 lessons" / "(1 cancelled)", never "2 lessons (1" / "cancelled)").
 */
export function dayCountParts(c: LessonCount): { lessons: string; off: string | null } {
  const off = offParts(c);
  return { lessons: lessonsWord(c.all), off: off.length > 0 ? `(${off.join(", ")})` : null };
}

/** Under a day's date: "2 lessons (1 cancelled)". */
export function dayCountWords(c: LessonCount): string {
  const parts = dayCountParts(c);
  return parts.off ? `${parts.lessons} ${parts.off}` : parts.lessons;
}

/** The calendar's count line: "9 lessons, 2 cancelled". */
export function periodCountWords(c: LessonCount): string {
  return [lessonsWord(c.all), ...offParts(c)].join(", ");
}
