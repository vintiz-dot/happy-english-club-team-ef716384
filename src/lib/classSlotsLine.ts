/**
 * A class's weekly lessons in one line, as the class page's header writes them: "Mon 17:30-19:00, Wed 17:30-19:00".
 * From the class's own weekly slots (`schedule_template`, read with parseWeeklySlots); nothing is computed.
 *
 * C6 (R9-ADMIN Minor P5): the student profile's "Pattern" showed only a lesson length ("1h 30m", describePattern),
 * under a name that promises the days and times. It now shows this line, the class page's own (moved here from
 * pages/ClassDetail.tsx so the two say the same thing).
 *
 * Pure: imports only a type, so a suite can load it with Node's type stripping.
 */
import type { WeeklySlot } from "@/lib/classSchedule";

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** "Mon 17:30-19:00, Wed 17:30-19:00", Monday first and Sunday last (the school's week), or null with no slots. */
export function describeSlots(slots: ReadonlyArray<WeeklySlot>): string | null {
  if (slots.length === 0) return null;
  // Sunday (0) is the week's last day, as the Schedule shows it.
  const order = (day: number) => (day === 0 ? 7 : day);
  const sorted = [...slots].sort((a, b) => order(a.dayOfWeek) - order(b.dayOfWeek) || a.startTime.localeCompare(b.startTime));
  return sorted.map((s) => `${DAY_NAMES[s.dayOfWeek]} ${s.startTime.slice(0, 5)}-${s.endTime.slice(0, 5)}`).join(", ");
}
