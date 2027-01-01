// The rules of closed days that need no database (tests: scripts/closedDays.test.ts). Reads and writes: closedDays.ts.
import { dayjs } from "@/lib/date";
import type { BulkPreview, BulkRow } from "@/lib/sessionGuard";

export interface ClosedDay { date: string; name_vi: string; name_en: string }
export interface ClosedRun { from: string; to: string; name_vi: string; name_en: string; days: number }

export type Draft = Pick<ClosedRun, "from" | "to" | "name_vi" | "name_en">;
/** closed_days_set takes at most this many days at a time. */
export const MAX_DAYS = 31;

/** What is missing before the lessons of the days can be looked up; empty when nothing is. */
export function draftProblem(d: Draft, today: string): string {
  if (!d.from || !d.to) return "Choose the first and the last day.";
  if (d.from < today) return "A day that is over cannot be closed.";
  if (d.to < d.from) return "The last day is before the first day.";
  if (dayjs(d.to).diff(dayjs(d.from), "day") >= MAX_DAYS) return `Close at most ${MAX_DAYS} days at a time.`;
  if (d.name_vi.trim().length < 2 || d.name_en.trim().length < 2) return "Write the name in Vietnamese and in English.";
  return "";
}

/**
 * Which lessons closing a day may cancel: one still to come with nothing recorded on it. A lesson that took place, has
 * evidence, or is already billed or paid is listed and left alone; it is never sent with the others.
 */
export function splitForClosing(p: BulkPreview | null): { cancel: BulkRow[]; leave: Array<{ row: BulkRow; why?: string; code?: string }> } {
  if (!p) return { cancel: [], leave: [] };
  return {
    cancel: p.plain.filter((r) => r.status === "Scheduled"),
    leave: [
      ...p.plain.filter((r) => r.status !== "Scheduled").map((row) => ({ row, why: "already held" })),
      ...p.needs_ack.map((row) => ({ row, why: row.settled_any ? "already billed or paid" : "something is recorded on it" })),
      ...p.refused.map((row) => ({ row, code: row.refuse_code })),
    ],
  };
}

/** Days that follow each other under the same name, as one. */
export function closedRuns(days: ClosedDay[]): ClosedRun[] {
  const out: ClosedRun[] = [];
  for (const d of [...days].sort((a, b) => a.date.localeCompare(b.date))) {
    const last = out[out.length - 1];
    if (last && last.name_vi === d.name_vi && last.name_en === d.name_en && dayjs(last.to).add(1, "day").format("YYYY-MM-DD") === d.date) {
      last.to = d.date;
      last.days += 1;
    } else out.push({ from: d.date, to: d.date, name_vi: d.name_vi, name_en: d.name_en, days: 1 });
  }
  return out;
}

/** "Sat 6 Feb" or "Sat 6 Feb – Fri 12 Feb". */
export function runDates(run: Pick<ClosedRun, "from" | "to">): string {
  const one = (d: string) => dayjs(d).format("ddd D MMM");
  return run.from === run.to ? one(run.from) : `${one(run.from)} – ${one(run.to)}`;
}

/** What a calendar calls the day: a family reads Vietnamese first with the English after it, staff the English. */
export function closedName(day: Pick<ClosedDay, "name_vi" | "name_en">, family: boolean): string {
  return family ? `${day.name_vi} (${day.name_en})` : day.name_en;
}
export const closedWord = (family: boolean) => (family ? "Nghỉ" : "Closed");

/** The reason written on each lesson that closing a day cancels. */
export const closedReason = (run: Pick<ClosedRun, "from" | "to" | "name_en">) =>
  `The school is closed: ${run.name_en.trim()} (${run.from === run.to ? run.from : `${run.from} to ${run.to}`})`;
