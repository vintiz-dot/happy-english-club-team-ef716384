// Which lessons the school laptop should print for, and when (owner, 10 Dec 2026). Pure: the page component
// (src/components/desktop/DesktopPrintAutopilot.tsx) does the asking, the printing and the record.
//
// The agreed rule: the papers come out `print_minutes_before` (30) minutes before the lesson; a laptop that wakes up
// late still prints up to the lesson's start; after that nothing prints by itself and the teacher is told
// (lesson_pack_tick marks the lesson missed). "Ask first" shows a Print / Skip box; "Automatic" prints.
import { clockMinutes, type PrintState } from "./runSheet";

export interface DayLesson {
  id: string;
  class_id: string;
  class_name: string;
  date: string;
  start_time: string;
  end_time: string;
  status: string;
  teacher_name: string | null;
  mine: boolean;
  ta_window?: boolean;
  expires_at?: string | null;
  print_state: PrintState;
  print_at: string | null;
  print_claimed_at: string | null;
  print_claimed_by: string | null;
  print_detail: Record<string, unknown>;
}
export interface PackDays {
  today: string;
  /** The Hanoi clock when the database answered: "2026-12-11T16:58:03". */
  now: string;
  lessons: DayLesson[];
  admin: boolean;
  ta_only?: boolean;
  prints_for_all: boolean;
  settings: { print_mode: "off" | "ask" | "auto"; print_minutes_before: number; spare_copies: number; two_sided: boolean; run_sheet_on_paper: boolean; evening_time: string; teacher_zalo: boolean };
}

/** The Hanoi wall clock as a number that can be compared and moved: ms since 1970 as if Hanoi were UTC. */
export function hanoiMs(stamp: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/.exec(stamp);
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] ?? 0)) : null;
}
export function lessonStartMs(l: Pick<DayLesson, "date" | "start_time">): number | null {
  const day = hanoiMs(`${l.date}T00:00:00`), min = clockMinutes(l.start_time);
  return day == null || min == null ? null : day + min * 60_000;
}

export interface Due { lesson: DayLesson; startsInMin: number; again: boolean }

/**
 * The lessons to print for right now, soonest first. `tries` counts this laptop's failed goes per lesson: a failed
 * lesson is tried again (two goes in all, five minutes apart) and then left for a person.
 */
export function duePrints(days: PackDays | null | undefined, nowMs: number, device: string, tries: Record<string, { n: number; at: number }> = {}): Due[] {
  if (!days || days.settings.print_mode === "off") return [];
  const before = Math.max(5, days.settings.print_minutes_before) * 60_000;
  const out: Due[] = [];
  for (const l of days.lessons) {
    if (l.status === "Canceled") continue;
    const start = lessonStartMs(l);
    if (start == null || nowMs < start - before || nowMs >= start) continue;
    const t = tries[l.id];
    const mineClaim = l.print_state === "claimed" && l.print_claimed_by === device;
    const staleClaim = l.print_state === "claimed" && !mineClaim && (l.print_claimed_at == null || nowMs - (hanoiMsFromUtc(l.print_claimed_at) ?? 0) > 10 * 60_000);
    const failedAgain = l.print_state === "failed" && (!t || (t.n < 2 && nowMs - t.at >= 5 * 60_000));
    if (l.print_state === "none" || mineClaim || staleClaim || failedAgain) {
      out.push({ lesson: l, startsInMin: Math.max(0, Math.round((start - nowMs) / 60_000)), again: l.print_state === "failed" });
    }
  }
  return out.sort((a, b) => a.startsInMin - b.startsInMin || a.lesson.class_name.localeCompare(b.lesson.class_name));
}

/** A real instant ("2026-12-11T09:58:03.12+00:00") on the same scale as hanoiMs (Hanoi is UTC+7 all year). */
export function hanoiMsFromUtc(iso: string): number | null {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t + 7 * 3_600_000 : null;
}
