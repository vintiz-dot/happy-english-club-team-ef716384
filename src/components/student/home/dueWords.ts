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

// Vietnamese weekday names, Sunday first (dayjs .day()); no dayjs locale is loaded in the app, so the home writes them.
const VI_DAY = ["Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
const VI_DAY_SHORT = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

/** The Vietnamese of shortDay / shortDate: "T6 27/11" (with the year when it is not this year). Round 3. */
export function viShortDate(value: string | dayjs.Dayjs): string {
  const d = dayjs(value);
  const base = `${VI_DAY_SHORT[d.day()]} ${d.date()}/${d.month() + 1}`;
  return d.year() === dayjs().year() ? base : `${base}/${d.year()}`;
}

/** The Vietnamese of the greeting's date line: "Thứ Sáu, 27 tháng 11". Round 3 (R2 finding 7). */
export function viLongDate(d: dayjs.Dayjs): string {
  return `${VI_DAY[d.day()]}, ${d.date()} tháng ${d.month() + 1}`;
}
