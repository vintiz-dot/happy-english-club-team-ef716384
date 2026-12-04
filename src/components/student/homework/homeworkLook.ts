/**
 * How a homework's state is WORDED for a child (Aurelia STU-DOING). Presentation only: the state itself still comes
 * from `getHomeworkStatus`, and the lists from `groupHomework`.
 *
 * The owner's ruling (brief G2): overdue homework is never red and never says "late" to a child. It is simply what
 * to do next. So an open homework has only these states: to do (neutral), due today and due tomorrow (warn: a
 * heads-up, not a fault), handed in, graded. A date in the past is printed as a plain due date, nothing more.
 */
import { dayjs } from "@/lib/date";
import { getHomeworkStatus } from "@/lib/homeworkStatus";
import type { StudentCopyKey } from "@/lib/copy/student";

export type CalmKind = "todo" | "today" | "tomorrow" | "handed" | "graded";
export type CalmTone = "neutral" | "warn" | "success" | "brass";

export interface CalmState {
  kind: CalmKind;
  tone: CalmTone;
  /** the word in the badge */
  badge: StudentCopyKey;
  /** the word on the one button */
  cta: StudentCopyKey;
  /** open work: the child still has something to do */
  open: boolean;
}

/**
 * The Vietnamese under a small-capitals label ("WHAT YOU HANDED IN", "YOUR TEACHER SAYS"): in its own case and not
 * spaced out (C6 STU, R9 W5). One class string for the written and the video hand-in, so the two labels never drift.
 */
export const CAPTION_VI = "text-hec-caption normal-case tracking-normal";

/** "Thu 26 Nov", with the year when it is not this year. */
export function shortDate(value: string | Date | dayjs.Dayjs): string {
  const d = dayjs(value);
  return d.format(d.year() === dayjs().year() ? "ddd D MMM" : "D MMM YYYY");
}

/**
 * The same day for the Vietnamese line beneath: "26/11", with the year when it is not this year ("26/11/2025"). The
 * form the graded result already uses ("Đã chấm 2/12", C6 STU R9 W5); C8 STU (R11-STUDENT Y4) for the due date too.
 */
export function shortDateVi(value: string | Date | dayjs.Dayjs): string {
  const d = dayjs(value);
  return d.format(d.year() === dayjs().year() ? "D/M" : "D/M/YYYY");
}

/**
 * C10 STU (R13-STUDENT A6): ONE way to write a day on a line, wherever a child reads it: the home, the list, the
 * sheet's header. "Due Thu 3 Dec" with "Hạn nộp 3/12" beneath; "Set Thu 26 Nov" with "Giao ngày 26/11". (The home
 * said "Hạn nộp T2 30/11" while the list and the sheet said "Hạn nộp 2/12", and the sheet's "Set 26 Nov" had no
 * weekday beside "Due Thu 3 Dec".) Null when there is no day, or it cannot be read.
 */
export function dayLine(key: StudentCopyKey, value: string | Date | dayjs.Dayjs | null | undefined): LineSpec | null {
  if (!value) return null;
  const d = dayjs(value);
  if (!d.isValid()) return null;
  return { key, vars: { date: shortDate(d) }, viVars: { date: shortDateVi(d) } };
}

/** Whole calendar days from today to a due date (negative = past); null when undated. Same counting as dueWords. */
export function daysUntil(dueDate: string | null | undefined): number | null {
  if (!dueDate) return null;
  const days = dayjs(dueDate).startOf("day").diff(dayjs().startOf("day"), "day");
  return Number.isFinite(days) ? days : null;
}

export function calmState(homework: any): CalmState {
  const status = getHomeworkStatus(homework);
  if (status === "graded") {
    return { kind: "graded", tone: "brass", badge: "hwl.badge.graded", cta: "hwl.cta.feedback", open: false };
  }
  if (status === "submitted") {
    return { kind: "handed", tone: "success", badge: "hwl.badge.handed", cta: "hwl.cta.open", open: false };
  }
  const days = daysUntil(homework?.due_date);
  if (days === 0) return { kind: "today", tone: "warn", badge: "next.dueToday", cta: "hwl.cta.start", open: true };
  if (days === 1) return { kind: "tomorrow", tone: "warn", badge: "next.dueTomorrow", cta: "hwl.cta.start", open: true };
  return { kind: "todo", tone: "neutral", badge: "hwl.badge.todo", cta: "hwl.cta.start", open: true };
}

export interface LineSpec {
  key: StudentCopyKey;
  vars?: Record<string, string | number>;
  /** the same line's values for its Vietnamese beneath (the date as "26/11"); C8 STU, R11 Y4 */
  viVars?: Record<string, string | number>;
}

/**
 * The one date line of a card or the dialog header. Finished work says when it was graded or handed in; open work
 * says when it is due, as a plain date, past or not. Never "N days late".
 * C4 STU (R7 S7): due today or tomorrow is the date too ("Due Tue 1 Dec"): the badge beside it already says "Due
 * today" / "Due tomorrow" (calmState), so the card and the sheet's header no longer say it twice.
 * C8 STU (R11 Y4): `viVars` carries the date in the Vietnamese line's own form ("Hạn nộp 29/11").
 */
export function dateLine(
  homework: any,
  submission?: { status?: string | null; graded_at?: string | null; submitted_at?: string | null } | null,
): LineSpec | null {
  const sub = submission === undefined ? homework?.submission : submission;
  // C10 STU (A6): through the one day line (dayLine), as the home and the sheet's "Set" line now are too
  if (sub?.status === "graded" && sub.graded_at) return dayLine("hwl.gradedOn", sub.graded_at);
  if ((sub?.status === "graded" || sub?.status === "submitted") && sub.submitted_at) {
    return dayLine("hwl.handedOn", sub.submitted_at);
  }
  const due = homework?.due_date;
  if (!due) return null;
  return dayLine("next.due", due);
}
