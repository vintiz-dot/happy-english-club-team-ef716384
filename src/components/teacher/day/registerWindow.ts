/**
 * When may a teacher mark a lesson's register?
 *
 * THE one rule, moved here unchanged from AttendanceDrawer (where it was
 * written inline) so the dashboard's "Mark attendance" button and the register
 * sheet cannot disagree: from 5 minutes after the lesson STARTS until 24 hours
 * after it ENDS, on the Bangkok clock. Before the window opens a teacher's save
 * could set a lesson "Held" that has not happened yet.
 *
 * Pure: no Supabase, no React. Admins are not bound by it (the sheet decides
 * that from the role, as before).
 */
import { dayjs } from "@/lib/date";

type Dayjs = ReturnType<typeof dayjs>;

const TZ = "Asia/Bangkok";

export interface RegisterWindowLesson {
  date: string;
  start_time: string;
  end_time: string;
}

export interface RegisterWindow {
  /** 5 minutes after the start. */
  opensAt: Dayjs;
  /** 24 hours after the end. */
  closesAt: Dayjs;
  /** now is after opensAt and before closesAt (the sheet's `canMarkAttendance`). */
  isOpen: boolean;
  /** now is before opensAt (the sheet's `isFutureSession`). */
  notYet: boolean;
}

export function registerWindow(lesson: RegisterWindowLesson, now: Dayjs = dayjs.tz(undefined, TZ)): RegisterWindow {
  const sessionStart = dayjs.tz(`${lesson.date} ${lesson.start_time}`, TZ);
  const sessionEnd = dayjs.tz(`${lesson.date} ${lesson.end_time}`, TZ);
  const opensAt = sessionStart.add(5, "minute");
  const closesAt = sessionEnd.add(24, "hour");
  return {
    opensAt,
    closesAt,
    isOpen: now.isAfter(opensAt) && now.isBefore(closesAt),
    notYet: now.isBefore(opensAt),
  };
}

/** "17:35": when the register opens, on the Bangkok clock. */
export function opensAtLabel(w: RegisterWindow): string {
  return w.opensAt.tz(TZ).format("HH:mm");
}
