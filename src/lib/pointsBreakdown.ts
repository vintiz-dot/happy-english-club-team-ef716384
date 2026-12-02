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

/**
 * Stats per row for `n` figures (the total and one per kind), from `sm` up (C9, R12-ADMIN Minor P9): never a figure
 * alone on a last row when another grid avoids it. Four kinds and the total (five) were four and one, "Penalty −2"
 * alone under the others; now three and two. Up to four, one row.
 */
export function statColumns(n: number): 2 | 3 | 4 {
  if (n <= 2) return 2;
  if (n <= 4) return n as 3 | 4;
  // The grid whose last row is fullest: 5 is 3 + 2, 6 is 3 + 3, 7 is 4 + 3, 8 is 4 + 4, 9 is 3 + 3 + 3.
  const lastRow = (c: number) => (n % c === 0 ? 1 : (n % c) / c);
  return lastRow(3) > lastRow(4) ? 3 : 4;
}

/**
 * The last day the running-total chart draws (C9, R12-ADMIN Minor P9): today for this month (`today` is Hanoi's
 * "YYYY-MM-DD"), the month's last day for an earlier one, and never before the last day that has points.
 */
export function chartLastDay(month: string, today: string, series: ReadonlyArray<{ day: string }>): number {
  const lastPoints = series.reduce((most, point) => Math.max(most, Number(String(point.day).slice(8, 10)) || 0), 0);
  const m = /^(\d{4})-(\d{2})$/.exec(String(month));
  if (!m) return Math.max(1, lastPoints);
  const daysIn = new Date(Date.UTC(Number(m[1]), Number(m[2]), 0)).getUTCDate();
  const end = String(today).slice(0, 7) === month ? Number(String(today).slice(8, 10)) || daysIn : daysIn;
  return Math.max(1, Math.min(daysIn, Math.max(end, lastPoints)));
}

/** A point the chart draws: the day of the month, the running total, and whether points were given that day. */
export interface ChartPoint {
  d: number;
  total: number;
  entry: boolean;
}

/** The number of days in a month key ("2026-02" is 28); 31 when it is not one. */
export function daysInMonth(month: string): number {
  const m = /^(\d{4})-(\d{2})$/.exec(String(month));
  return m ? new Date(Date.UTC(Number(m[1]), Number(m[2]), 0)).getUTCDate() : 31;
}

/**
 * The running total as the chart draws it on a day-of-month axis (C9, R12-ADMIN Minor P9). The old chart put each day
 * with points on a category axis, equally spaced whatever the gap (1, 2, 3 and 28 Dec drew the 3rd-to-28th like one
 * day). Now: 0 from the 1st when the first points came later, then each day with points (`entry`).
 * C10 (R13-ADMIN Minor P11): a day is an interval, from its start (`d`) to the next day's start. C9 drew the last level
 * only up to the last day's START, so when the last points were on the last day drawn (points given today, the common
 * case in term time) nothing ran on: the rise was a vertical edge at the chart's right side and the fill stopped a level
 * below the total. Now a closing point always sits at the END of the last day drawn (`lastDay + 1`, chartLastDay), so
 * the last day's step has a day's width and is filled at the total. No point is made up: the steps between are the
 * total as it stood, and nothing is drawn after the last day drawn (today, in this month).
 */
export function chartPoints(series: ReadonlyArray<{ day: string; total: number }>, lastDay: number): ChartPoint[] {
  const out: ChartPoint[] = [];
  for (const point of series) {
    const d = Number(String(point.day).slice(8, 10));
    if (!Number.isFinite(d) || d < 1) continue;
    out.push({ d, total: point.total, entry: true });
  }
  if (out.length === 0) return out;
  if (out[0].d > 1) out.unshift({ d: 1, total: 0, entry: false });
  const last = out[out.length - 1];
  out.push({ d: Math.max(lastDay, last.d) + 1, total: last.total, entry: false });
  return out;
}

/**
 * The chart's x axis (C10, R13-ADMIN Minor P11): the whole month, from the start of the 1st to the end of its last day.
 * The month keeps its shape: this month reads "so far", its line stopping at the end of today, and one day is never
 * stretched across the whole chart on the 1st or the 2nd.
 */
export function chartDomain(month: string): [number, number] {
  return [1, daysInMonth(month) + 1];
}

/**
 * The chart's day ticks (C10, R13-ADMIN Minor P11): the 1st and every seventh day after it within the month, and always
 * the last day drawn (today in this month, the month's end before it), where the line stops; C9 dropped it when it was
 * fewer than three days on. A seventh-day tick within four days of it is left out, so two labels never run into each
 * other on a phone. Each tick is a day's start.
 */
export function dayTicks(daysIn: number, lastDay: number = daysIn): number[] {
  const end = Math.max(1, Math.round(daysIn));
  const last = Math.max(1, Math.min(end, Math.round(lastDay)));
  const ticks: number[] = [];
  for (let d = 1; d <= end; d += 7) if (d === last || Math.abs(d - last) >= 4) ticks.push(d);
  if (!ticks.includes(last)) ticks.push(last);
  return ticks.sort((a, b) => a - b);
}

/**
 * Whether Total spans a whole row so no figure stands alone on a last row (C10, R13-ADMIN Minor P11), as `StatRow`
 * lays its figures out: two to a row on a phone, and two to a row from `sm` to `lg` when `columns` is 2 or 4 (three for
 * 3). With an odd count there, Total takes the first row by itself: five figures are 1 + 2 + 2 on a phone, not
 * 2 + 2 + 1 with "Penalty −2" alone.
 */
export function totalSpans(n: number, columns: 2 | 3 | 4): { phone: boolean; small: boolean } {
  const odd = n % 2 === 1;
  return { phone: odd, small: odd && columns !== 3 };
}

/** A day of `month` as the axis and the tooltip name it: "8 Dec". */
export function monthDayLabel(month: string, d: number): string {
  return dayLabel(`${month}-${String(Math.round(d)).padStart(2, "0")}`);
}

/** What a screen reader hears instead of the chart: the figures it draws, nothing more. */
export function runningTotalSummary(series: ReadonlyArray<{ label: string; total: number }>, month: string): string {
  if (series.length === 0) return `No points in ${month}.`;
  const first = series[0];
  const last = series[series.length - 1];
  if (series.length === 1) return `${pointsText(last.total)} points in ${month}, all on ${last.label}.`;
  return `Running total in ${month}: ${pointsText(first.total)} on ${first.label}, ${pointsText(last.total)} by ${last.label}, on ${series.length} days with points.`;
}
