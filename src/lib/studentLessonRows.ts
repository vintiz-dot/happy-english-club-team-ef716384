/**
 * A student's lessons and class reports as ONE list (owner, 2 Jan 2027: "put lessons and class reports together").
 *
 * lesson_overviews knows a lesson by its class and its day, not by its session, so a report belongs to a lesson when the
 * class id AND the day are the same and there is exactly one of each. Two reports or two overviews of one class on one
 * day are never guessed at: each is a row of its own.
 */
import type { LessonReportView } from "@/lib/lessonReportView";

export interface LessonOverviewRow {
  id: string;
  class_id: string;
  lesson_date: string | null;
  title: string | null;
  summary: string | null;
  homework: string | null;
  classes?: { name: string | null } | null;
}

export interface StudentLessonRow<O extends LessonOverviewRow = LessonOverviewRow> {
  /** The lesson's address: the overview's id when it has one, else the report's. */
  id: string;
  date: string;
  overview: O | null;
  report: LessonReportView | null;
}

const keyOf = (classId: string | null | undefined, date: string | null | undefined) => (classId && date ? `${classId}|${date.slice(0, 10)}` : null);

/** The one thing of `list` with this class and day; null when there is none or more than one. */
function onlyOne<T>(list: T[], key: string | null, of: (x: T) => string | null): T | null {
  if (!key) return null;
  const same = list.filter((x) => of(x) === key);
  return same.length === 1 ? same[0] : null;
}

const overviewKey = (o: LessonOverviewRow) => keyOf(o.class_id, o.lesson_date);
const reportKey = (r: LessonReportView) => keyOf(r.classId, r.date);

/**
 * The rows, newest first. `after`: both lists are only known to be complete for days later than this (each comes in
 * pages), so older rows wait: a lesson is never shown as having no report only because its report is not loaded yet.
 */
export function joinLessons<O extends LessonOverviewRow>(overviews: O[], reports: LessonReportView[], after: string | null = null): StudentLessonRow<O>[] {
  const rows: StudentLessonRow<O>[] = [];
  const used = new Set<string>();
  for (const o of overviews) {
    const key = overviewKey(o);
    const report = onlyOne(overviews, key, overviewKey) ? onlyOne(reports, key, reportKey) : null;
    if (report) used.add(report.reportId);
    rows.push({ id: o.id, date: o.lesson_date?.slice(0, 10) ?? "", overview: o, report });
  }
  for (const r of reports) if (!used.has(r.reportId)) rows.push({ id: r.reportId, date: r.date, overview: null, report: r });
  const start = (r: StudentLessonRow<O>) => r.report?.startTime ?? "";
  return rows
    .filter((r) => !after || r.date > after)
    .sort((a, b) => b.date.localeCompare(a.date) || start(b).localeCompare(start(a)) || a.id.localeCompare(b.id));
}

/** The later of two "complete only after this day" marks; null: complete. */
export function laterOf(a: string | null, b: string | null): string | null {
  return a && b ? (a > b ? a : b) : a ?? b;
}
