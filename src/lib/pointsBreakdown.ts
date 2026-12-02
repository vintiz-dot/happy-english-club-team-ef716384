/**
 * The student profile's "Points and rankings" block, worded and shaped for the screen (C8 ADM, R11-ADMIN Major P8).
 * src/components/student/PointsBreakdownChart.tsx renders it. Presentation only: the rows are the ones the block has
 * always read (point_transactions for a month, ordered by date); nothing here is a price or a rule of the points
 * themselves, only how a month's rows are counted for the figures and the running-total chart.
 *
 * Pure: imports nothing, so scripts/pgtest/schedule-grid-c8adm.test.mjs loads it with Node's type stripping.
 */

/** A point row as the block reads it. */
export interface PointRow {
  points: number;
  type: string;
  /** The row's date, "YYYY-MM-DD" (a timestamp is read by its first ten characters). */
  date: string;
}

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** The kinds of point, in the order the school gives them; any other kind follows, by name. */
const KIND_ORDER = ["homework", "participation", "bonus", "penalty"];
const KIND_LABEL: Record<string, string> = {
  homework: "Homework",
  participation: "Participation",
  bonus: "Bonus",
  penalty: "Penalty",
};

/** A kind's name in sentence case ("reading_log" reads "Reading log"). */
export function kindLabel(type: string): string {
  if (KIND_LABEL[type]) return KIND_LABEL[type];
  const words = String(type || "").replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
  return words ? words[0].toUpperCase() + words.slice(1) : "Other";
}

/** A points figure as written: the minus sign for a negative one ("−5"), never rounded. */
export function pointsText(n: number): string {
  return n < 0 ? `−${Math.abs(n)}` : String(n);
}

/** "1 entry", "2 entries". */
export function entriesText(n: number): string {
  return `${n} ${n === 1 ? "entry" : "entries"}`;
}

/** A month key ("2026-12") as the picker and the figures name it: "December 2026". The key itself when it is not one. */
export function monthLabel(month: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(String(month));
  if (!m) return String(month);
  const index = Number(m[2]) - 1;
  return index >= 0 && index < 12 ? `${MONTHS[index]} ${m[1]}` : String(month);
}

/** A day ("2026-11-28") as the chart's axis names it: "28 Nov". */
export function dayLabel(day: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(day));
  if (!m) return String(day);
  const index = Number(m[2]) - 1;
  return index >= 0 && index < 12 ? `${Number(m[3])} ${MONTHS[index].slice(0, 3)}` : String(day);
}

/**
 * The months the picker lists: every month with points, the month shown and this month, newest first, each once. The
 * month shown is always there, so the picker's value is never blank (a month with no points was not in the old list,
 * and the picker read "Select month").
 */
export function pickerMonths(withPoints: ReadonlyArray<string | null | undefined>, shown: string, thisMonth: string): string[] {
  const all = new Set<string>();
  for (const month of withPoints) if (month) all.add(month);
  all.add(shown);
  all.add(thisMonth);
  return [...all].sort().reverse();
}

/** The month's points by kind, in the school's order, each with its number of entries (every kind, not the first two). */
export function pointsByKind(rows: ReadonlyArray<PointRow>): Array<{ type: string; points: number; count: number }> {
  const byType = new Map<string, { type: string; points: number; count: number }>();
  for (const row of rows) {
    const type = row.type || "other";
    const kind = byType.get(type) ?? { type, points: 0, count: 0 };
    kind.points += Number(row.points) || 0;
    kind.count += 1;
    byType.set(type, kind);
  }
  const rank = (type: string) => {
    const i = KIND_ORDER.indexOf(type);
    return i < 0 ? KIND_ORDER.length : i;
  };
  return [...byType.values()].sort((a, b) => rank(a.type) - rank(b.type) || a.type.localeCompare(b.type));
}

/** The month's total: the sum of its rows as they are (a penalty's negative points included). */
export function pointsTotal(rows: ReadonlyArray<PointRow>): number {
  return rows.reduce((sum, row) => sum + (Number(row.points) || 0), 0);
}

/**
 * The running total at the end of each day that has points, in date order (the rows come ordered by date). One point
 * per day: the old chart drew one per entry, so a day with two entries had two ticks with the same date.
 */
export function runningTotalByDay(rows: ReadonlyArray<PointRow>): Array<{ day: string; label: string; total: number }> {
  const out: Array<{ day: string; label: string; total: number }> = [];
  let total = 0;
  for (const row of rows) {
    total += Number(row.points) || 0;
    const day = String(row.date).slice(0, 10);
    const last = out[out.length - 1];
    if (last && last.day === day) last.total = total;
    else out.push({ day, label: dayLabel(day), total });
  }
  return out;
}

/** What a screen reader hears instead of the chart: the figures it draws, nothing more. */
export function runningTotalSummary(series: ReadonlyArray<{ label: string; total: number }>, month: string): string {
  if (series.length === 0) return `No points in ${month}.`;
  const first = series[0];
  const last = series[series.length - 1];
  if (series.length === 1) return `${pointsText(last.total)} points in ${month}, all on ${last.label}.`;
  return `Running total in ${month}: ${pointsText(first.total)} on ${first.label}, ${pointsText(last.total)} by ${last.label}, on ${series.length} days with points.`;
}
