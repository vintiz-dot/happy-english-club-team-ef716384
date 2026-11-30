/**
 * Teacher pages (Project Aurelia C1 TCH-PAGES, 30 Nov 2026): the class and lesson a page was opened for, the
 * grading list's filters in the address, and which videos belong to the child the teacher came from.
 *
 * Pure: imports nothing and touches no data, so `scripts/pgtest/teacher-pages-c1.test.mjs` runs it as it is.
 *
 * The address, one contract for every teacher page that takes a class or a lesson:
 *   ?class=<class id>     the class the page is about (a filter, a picker's first value). Missing = every class.
 *   ?session=<lesson id>  the lesson the teacher came from (the teacher day's links). `?lesson=` is read too,
 *                         the name /teacher/lessons uses for the same thing. The page says which lesson it is.
 * The grading list (/teacher/assignments?tab=grade) adds:
 *   ?view=to-grade|graded|not-handed-in|latest   which submissions (missing = to-grade)
 *   ?q=<words>                                   search: child, homework or class (missing = none)
 *   ?sort=oldest|newest                          order by the day it was handed in (missing = the view's own)
 *   ?page=<n>                                    page of 20 (missing = 1)
 *   ?submission=<id>                             the piece of work open in the grading panel
 * A default is never written, so `/teacher/assignments?tab=grade` (the teacher home's link) stays the default
 * view, and every parameter a page does not know is kept as it was.
 */

// ---------------------------------------------------------------- the class and the lesson

/** Ids as the app writes them (uuids) and as the preview makes them up ("cls-t1"); anything else is ignored. */
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

/** A usable id, or null. */
export function cleanId(raw: string | null | undefined): string | null {
  const value = (raw ?? "").trim();
  return ID_RE.test(value) ? value : null;
}

export interface PageContext {
  /** `?class=`, when it is an id. */
  classId: string | null;
  /** `?session=` (or `?lesson=`), when it is an id. */
  sessionId: string | null;
}

/** The class and the lesson in the address. */
export function readPageContext(params: URLSearchParams): PageContext {
  return {
    classId: cleanId(params.get("class")),
    sessionId: cleanId(params.get("session")) ?? cleanId(params.get("lesson")),
  };
}

/**
 * The address after the teacher picks a class by hand (or `null`: every class). The lesson the page was opened
 * for no longer applies, so `session` / `lesson` go; the page number goes too (the list is another list now).
 * Every other parameter is kept. Returns a copy.
 */
export function withClass(params: URLSearchParams, classId: string | null): URLSearchParams {
  const next = new URLSearchParams(params);
  const id = cleanId(classId);
  if (id) next.set("class", id);
  else next.delete("class");
  next.delete("session");
  next.delete("lesson");
  next.delete("page");
  return next;
}

/** Which class a page shows: the address's class, else the lesson's class, else every class (null). */
export function effectiveClassId(ctx: PageContext, lessonClassId: string | null | undefined): string | null {
  return ctx.classId ?? cleanId(lessonClassId ?? null);
}

export interface ContextLesson {
  /** YYYY-MM-DD. */
  date: string;
  /** HH:MM or HH:MM:SS. */
  start_time?: string | null;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * "Tue 2 Dec at 17:30" from a lesson's own date and start time (the school's calendar day, as stored: no time
 * zone arithmetic). Null when the date is not YYYY-MM-DD.
 */
export function lessonWhen(lesson: ContextLesson | null | undefined): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(lesson?.date ?? "");
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  // Date.UTC: the weekday of the calendar date itself, whatever the device's zone.
  const weekday = WEEKDAYS[new Date(Date.UTC(y, mo - 1, d)).getUTCDay()];
  const time = /^(\d{2}):(\d{2})/.exec(lesson?.start_time ?? "");
  return `${weekday} ${d} ${MONTHS[mo - 1]}${time ? ` at ${time[1]}:${time[2]}` : ""}`;
}

/** What the page says about the class it shows, in words (the class picker shows the same class). */
export type ContextNote =
  | { kind: "none" }
  | { kind: "class"; className: string; lesson: string | null }
  | { kind: "not_yours" }
  | { kind: "lesson_unread" }
  | { kind: "lesson_missing" };

/**
 * The note above a page opened for a class or a lesson. `classes` is the teacher's own class list (null while
 * it loads: then nothing is said yet); `lesson` the lesson read for `?session=` (undefined: none asked for,
 * null: asked for and not found, "failed": the read failed).
 */
export function contextNote(input: {
  ctx: PageContext;
  classes: Array<{ id: string; name: string }> | null;
  lesson?: (ContextLesson & { class_id?: string | null }) | null | "failed";
}): ContextNote {
  const { ctx, classes, lesson } = input;
  if (!ctx.classId && !ctx.sessionId) return { kind: "none" };
  if (ctx.sessionId && !ctx.classId && lesson === "failed") return { kind: "lesson_unread" };
  if (ctx.sessionId && !ctx.classId && lesson === null) return { kind: "lesson_missing" };
  const realLesson = lesson && lesson !== "failed" ? lesson : null;
  const classId = effectiveClassId(ctx, realLesson?.class_id ?? null);
  if (!classId || classes === null) return { kind: "none" };
  const cls = classes.find((c) => c.id === classId);
  if (!cls) return { kind: "not_yours" };
  // The lesson's time is said only when it is a lesson of the class shown.
  const sameClass = !!realLesson && (!realLesson.class_id || realLesson.class_id === classId);
  return { kind: "class", className: cls.name, lesson: sameClass ? lessonWhen(realLesson) : null };
}

/**
 * The sentence for a note (staff pages are English only). Empty for "none". `what` names the page; `instead`
 * is what happens when the link is not usable, said after "so" (default "<what> shows every class"; the
 * leaderboard, which shows one class at a time, says "the leaderboard shows its usual class"; Smart upload
 * "no class is chosen yet").
 */
export function contextSentence(note: ContextNote, what = "this page", instead?: string): string {
  const then = instead ?? `${what} shows every class`;
  switch (note.kind) {
    case "class":
      return note.lesson
        ? `Showing ${note.className}, the class of your lesson on ${note.lesson}.`
        : `Showing ${note.className} only.`;
    case "not_yours":
      return `The class in the link is not one of yours, so ${then}.`;
    case "lesson_unread":
      return `The lesson in the link could not be read, so ${then}.`;
    case "lesson_missing":
      return `The lesson in the link was not found, so ${then}.`;
    default:
      return "";
  }
}

// ---------------------------------------------------------------- the grading list's filters

export type GradingView = "waiting" | "graded" | "not_submitted" | "all";
export type GradingSort = "oldest" | "newest";

export interface GradingFilters {
  view: GradingView;
  /** Search words as typed (trimmed when matching). */
  q: string;
  sort: GradingSort;
  /** 1-based. */
  page: number;
}

const VIEW_TO_URL: Record<GradingView, string> = {
  waiting: "to-grade",
  graded: "graded",
  not_submitted: "not-handed-in",
  all: "latest",
};
const URL_TO_VIEW: Record<string, GradingView> = {
  "to-grade": "waiting",
  graded: "graded",
  "not-handed-in": "not_submitted",
  latest: "all",
};
/** Longest search kept from an address. */
export const SEARCH_MAX = 100;

/** "To grade" is read oldest first; the other views are the latest 100, newest first. */
export function defaultSortFor(view: GradingView): GradingSort {
  return view === "waiting" ? "oldest" : "newest";
}

/** The grading filters in the address; anything missing or unknown is the default. */
export function readGradingFilters(params: URLSearchParams): GradingFilters {
  const view = URL_TO_VIEW[params.get("view") ?? ""] ?? "waiting";
  const rawSort = params.get("sort");
  const sort: GradingSort = rawSort === "oldest" || rawSort === "newest" ? rawSort : defaultSortFor(view);
  const q = (params.get("q") ?? "").slice(0, SEARCH_MAX);
  const n = Number(params.get("page"));
  const page = Number.isInteger(n) && n >= 1 && n <= 10_000 ? n : 1;
  return { view, q, sort, page };
}

/**
 * The address with some filters changed. A changed view drops the sort (each view has its own order) unless a
 * sort is given; a changed view, search or sort goes back to page 1 unless a page is given; defaults are left
 * out; every other parameter is kept; the open submission is kept (close it with `withoutSubmission`).
 * Returns a copy.
 */
export function withGradingFilters(params: URLSearchParams, change: Partial<GradingFilters>): URLSearchParams {
  const now = readGradingFilters(params);
  const view = change.view ?? now.view;
  const sort = change.sort ?? (change.view !== undefined && change.view !== now.view ? defaultSortFor(view) : now.sort);
  const q = (change.q ?? now.q).slice(0, SEARCH_MAX);
  const listChanged = view !== now.view || sort !== now.sort || q !== now.q;
  const page = change.page ?? (listChanged ? 1 : now.page);

  const next = new URLSearchParams(params);
  if (view === "waiting") next.delete("view");
  else next.set("view", VIEW_TO_URL[view]);
  if (sort === defaultSortFor(view)) next.delete("sort");
  else next.set("sort", sort);
  if (q.trim() === "") next.delete("q");
  else next.set("q", q);
  if (page <= 1) next.delete("page");
  else next.set("page", String(Math.floor(page)));
  return next;
}

/** Every grading filter back to its default (the class and the lesson are kept: they are the page's). */
export function withoutGradingFilters(params: URLSearchParams): URLSearchParams {
  const next = new URLSearchParams(params);
  for (const key of ["view", "q", "sort", "page", "submission"]) next.delete(key);
  return next;
}

/** Are any of the list's own filters (search, sort) away from the default? The view is a tab, not a filter. */
export function gradingFiltered(f: GradingFilters): boolean {
  return f.q.trim() !== "" || f.sort !== defaultSortFor(f.view);
}

/** The piece of work open in the grading panel, from the address. */
export function openSubmissionId(params: URLSearchParams): string | null {
  return cleanId(params.get("submission"));
}

/** The address with a piece of work open in the panel. Returns a copy. */
export function withSubmission(params: URLSearchParams, submissionId: string): URLSearchParams {
  const next = new URLSearchParams(params);
  const id = cleanId(submissionId);
  if (id) next.set("submission", id);
  else next.delete("submission");
  return next;
}

/** The address of the list itself: the same filters, no open panel. Returns a copy. */
export function withoutSubmission(params: URLSearchParams): URLSearchParams {
  const next = new URLSearchParams(params);
  next.delete("submission");
  return next;
}

/** `path?query`, or the bare path when the query is empty. */
export function hrefOf(pathname: string, params: URLSearchParams): string {
  const query = params.toString();
  return query ? `${pathname}?${query}` : pathname;
}

// ---------------------------------------------------------------- searching and ordering submissions

/**
 * Text folded for a search: lower case, without accents, đ as d (Vietnamese names match however they are
 * typed: "nguyen thao" finds "Nguyễn Hoàng Phương Thảo Nguyên").
 */
export function foldForSearch(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export interface SearchableSubmission {
  students?: { full_name?: string | null } | null;
  homeworks?: { title?: string | null; classes?: { name?: string | null } | null } | null;
}

/** Does the work match every word of the search (in the child's name, the homework's title or the class)? */
export function submissionMatches(row: SearchableSubmission, q: string): boolean {
  const words = foldForSearch(q).split(" ").filter(Boolean);
  if (words.length === 0) return true;
  const hay = foldForSearch(
    [row.students?.full_name ?? "", row.homeworks?.title ?? "", row.homeworks?.classes?.name ?? ""].join(" "),
  );
  return words.every((w) => hay.includes(w));
}

/**
 * Ordered by the day handed in; work not handed in goes last; ties keep the order the read gave. A copy.
 */
export function sortByHandedIn<T extends { submitted_at?: string | null }>(rows: T[], sort: GradingSort): T[] {
  const at = (row: T) => {
    const t = row.submitted_at ? Date.parse(row.submitted_at) : NaN;
    return Number.isFinite(t) ? t : null;
  };
  return rows
    .map((row, i) => ({ row, i, t: at(row) }))
    .sort((a, b) => {
      if (a.t === null && b.t === null) return a.i - b.i;
      if (a.t === null) return 1;
      if (b.t === null) return -1;
      if (a.t !== b.t) return sort === "oldest" ? a.t - b.t : b.t - a.t;
      return a.i - b.i;
    })
    .map((x) => x.row);
}

export interface PageWindow {
  /** The page shown (clamped into range). */
  page: number;
  totalPages: number;
  /** Index of the first row shown. */
  start: number;
  /** Index after the last row shown. */
  end: number;
  /** "21-40 of 57" ("0" when empty). */
  rangeLabel: string;
}

/** The rows of one page; a page past the end shows the last page. */
export function pageWindow(total: number, page: number, size = 20): PageWindow {
  const totalPages = Math.max(1, Math.ceil(Math.max(0, total) / size));
  const p = Math.min(Math.max(1, Math.floor(page) || 1), totalPages);
  const start = (p - 1) * size;
  const end = Math.min(start + size, Math.max(0, total));
  return { page: p, totalPages, start, end, rangeLabel: total <= 0 ? "0" : `${start + 1}–${end} of ${total}` };
}

// ---------------------------------------------------------------- the child the teacher came from

/**
 * A homework's videos with one child's first. Matched by `student_id` ONLY: two children of a class can share a
 * full name, and a name would mark both (R2 N13). A row without a `student_id` is never the child's. With no
 * child given, the rows are as read and nothing is marked.
 */
export function childFirst<T extends { student_id?: string | null }>(
  rows: T[],
  studentId: string | null | undefined,
): { rows: T[]; found: boolean; isChild: (row: T) => boolean } {
  const id = (studentId ?? "").trim();
  const isChild = (row: T) => id !== "" && typeof row?.student_id === "string" && row.student_id === id;
  if (!id) return { rows, found: false, isChild };
  const mine = rows.filter(isChild);
  return { rows: [...mine, ...rows.filter((r) => !isChild(r))], found: mine.length > 0, isChild };
}
