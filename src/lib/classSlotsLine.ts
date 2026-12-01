/**
 * A class's weekly lessons in one line, as the class page's header writes them: "Mon 17:30–19:00, Wed 17:30–19:00".
 * From the class's own weekly slots (`schedule_template`, read with parseWeeklySlots); nothing is computed.
 *
 * C6 (R9-ADMIN Minor P5): the student profile's "Pattern" showed only a lesson length ("1h 30m", describePattern),
 * under a name that promises the days and times. It now shows this line, the class page's own (moved here from
 * pages/ClassDetail.tsx so the two say the same thing).
 *
 * C7 (R10-ADMIN, consistency): a time range is written with an en dash, "17:30–19:00", as the Schedule's lesson boxes
 * write it (it was a hyphen here). And the slots are given as parts (`slotParts`), so a screen that keeps each slot
 * on one line does not take apart the string this module has just joined.
 *
 * Pure: imports only a type, so a suite can load it with Node's type stripping.
 */
import type { WeeklySlot } from "@/lib/classSchedule";

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** The dash between two times, everywhere a time range is written in the admin portal (an en dash, U+2013). */
export const TIME_RANGE_DASH = "–";

/** "9:00", "09:00" or "09:00:00" as minutes past midnight (parseWeeklySlots has already refused anything else). */
function minutesOf(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

/** "09:00" from any of the forms above (a slot written "9:00:00" read "9:00:" when cut at five characters). */
function hhmm(time: string): string {
  const minutes = minutesOf(time);
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

/** ["Mon 17:30–19:00", "Wed 17:30–19:00"], Monday first and Sunday last (the school's week); [] with no slots. */
export function slotParts(slots: ReadonlyArray<WeeklySlot>): string[] {
  // Sunday (0) is the week's last day, as the Schedule shows it; a day's slots by their start time.
  const order = (day: number) => (day === 0 ? 7 : day);
  const sorted = [...slots].sort(
    (a, b) => order(a.dayOfWeek) - order(b.dayOfWeek) || minutesOf(a.startTime) - minutesOf(b.startTime),
  );
  return sorted.map((s) => `${DAY_NAMES[s.dayOfWeek]} ${hhmm(s.startTime)}${TIME_RANGE_DASH}${hhmm(s.endTime)}`);
}

/** "Mon 17:30–19:00, Wed 17:30–19:00" (the parts above, joined), or null with no slots. */
export function describeSlots(slots: ReadonlyArray<WeeklySlot>): string | null {
  const parts = slotParts(slots);
  return parts.length === 0 ? null : parts.join(", ");
}
