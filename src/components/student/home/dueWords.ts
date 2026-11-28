/**
 * How the home words a due date it already holds (Aurelia STU-HOME). Nothing is computed beyond reading the
 * item's own `due_date` against today, the same day arithmetic as homeworkLook's dueText:
 *   today / tomorrow  -> a warn badge ("Due today", "Due tomorrow")
 *   later             -> a neutral badge with the date
 *   past              -> the plain date in a neutral badge ("Due Thu 26 Nov"), like the cards (round 2). Never red,
 *                        never "late", never hidden; the greeting's status sentence adds no due words for it.
 *   none              -> "No due date"
 */
import { dayjs } from "@/lib/date";

export type DueKind = "today" | "tomorrow" | "later" | "past" | "none";

export function dueKind(dueDate: string | null | undefined): DueKind {
  if (!dueDate) return "none";
  const days = dayjs(dueDate).startOf("day").diff(dayjs().startOf("day"), "day");
  if (!Number.isFinite(days)) return "none";
  if (days < 0) return "past";
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  return "later";
}

/** "Thu 26 Nov", as the home has always shown a date. */
export const shortDay = (date: string) => dayjs(date).format("ddd D MMM");
