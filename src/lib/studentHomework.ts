// One reading of a student's homework, shared by the dashboard and the
// homework page so both show the same list in the same order.
//
// Pure and dependency-free on purpose (no React, no `@/` imports): the node
// suite scripts/pgtest/student-homework.test.mjs loads this file as it is.

export interface HomeworkItem {
  id: string;
  title?: string | null;
  due_date?: string | null;
  submission?: { status?: string | null; submitted_at?: string | null; graded_at?: string | null; [key: string]: any } | null;
  [key: string]: any;
}

export interface HomeworkGroups {
  /** Past due, not older than 30 days. Most recently missed first. */
  late: HomeworkItem[];
  /** Past due by more than 30 days. Folded away so they do not bury this week. */
  oldMisses: HomeworkItem[];
  /** Not yet due or undated. Earliest deadline first, undated last. */
  next: HomeworkItem[];
  /** Submitted or graded. Most recent first. */
  done: HomeworkItem[];
}

/** Late homework older than this many days is an "old miss". */
export const OLD_MISS_DAYS = 30;

/** The exact homework, opened on the homework page (`?homework=<id>` is the open dialog there). */
export const homeworkHref = (id: string) => `/student/assignments?homework=${encodeURIComponent(id)}`;

/**
 * The history state a link from Home carries with homeworkHref (C2 STU, R5 m1), so the open homework's way back says
 * "Back to Home" only when the child came from Home; from the list (or anywhere else) it is "Back to my homework".
 * It lives on the history entry, so a reload and "Next homework" (which replaces the entry with the same state) keep it.
 */
export const FROM_HOME = { hecFromHome: true } as const;
export const cameFromHome = (state: unknown): boolean =>
  !!state && typeof state === "object" && (state as { hecFromHome?: unknown }).hecFromHome === true;

/** The one react-query key for this list. Other screens already use it with the same shape. */
export const studentHomeworkKey = (studentId: string | null | undefined) =>
  ["student-assignments", studentId] as const;

/** Minimal shape of the supabase client we need, so tests can pass a stub. */
export interface RpcClient {
  rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: any; error: any }>;
}

/** The function is not in the database yet (the website goes live some minutes before the database does). */
const notThere = (error: any): boolean => error?.code === "PGRST202" || error?.code === "42883";

/**
 * The child's homeworks and hand-ins as the server answers them, WITHOUT the homeworks' text: `has_body` and
 * `body_preview` stand for it (2 Jan 2027: old homeworks hold pictures pasted as text, up to 5 MB each, and every
 * list carried them). The text of one homework: readHomeworkBody.
 */
export async function readHomeworkList(client: RpcClient, studentId: string): Promise<{ data: any; error: any }> {
  const light = await client.rpc("get_student_homework_list", { p_student_id: studentId });
  return notThere(light.error) ? client.rpc("get_student_homeworks", { p_student_id: studentId }) : light;
}

/** One homework this child may see: its text (null = it has none), due date and class. Throws when it cannot be read. */
export async function readHomeworkBody(
  client: RpcClient, studentId: string, homeworkId: string,
): Promise<{ id: string; body: string | null; due_date: string | null; class_id: string }> {
  const one = await client.rpc("get_homework_body", { p_student_id: studentId, p_homework_id: homeworkId });
  let row = one.data, error = one.error;
  if (notThere(error)) {
    const all = await client.rpc("get_student_homeworks", { p_student_id: studentId });
    error = all.error;
    row = all.data?.homeworks?.find((h: any) => h.id === homeworkId);
  }
  if (error) throw error instanceof Error ? error : new Error(error.message || "Could not load the homework");
  if (!row) throw new Error("Could not load the homework");
  return row;
}

/** The react-query key of one homework's text. */
export const homeworkBodyKey = (studentId: string, homeworkId: string) => ["homework-body", studentId, homeworkId] as const;

/** Has this homework a text? Known from the list, before the text itself is read. */
export const hasBody = (h: { body?: string | null; has_body?: boolean }): boolean => (h.body === undefined ? !!h.has_body : !!h.body);

/**
 * Reads the student's homework with its submissions merged in. Throws when the
 * request fails: an empty list must only ever mean "no homework".
 */
export async function fetchStudentHomework(client: RpcClient, studentId: string): Promise<HomeworkItem[]> {
  const { data, error } = await readHomeworkList(client, studentId);
  if (error) throw error instanceof Error ? error : new Error(error.message || "Could not load homework");
  const homeworks: any[] = data?.homeworks || [];
  const submissions: any[] = data?.submissions || [];
  const byHomework = new Map(submissions.map((s: any) => [s.homework_id, s]));
  return homeworks.map((hw: any) => ({ ...hw, submission: byHomework.get(hw.id) || null }));
}

/** Date-only strings are a local day (as dayjs reads them); anything else is parsed as given. */
function toDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

const dueTime = (a: HomeworkItem): number => toDate(a.due_date)?.getTime() ?? Number.POSITIVE_INFINITY;

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** Stable tie-break so equal deadlines come out in the same order on every screen. */
const tieBreak = (a: HomeworkItem, b: HomeworkItem): number => {
  const t = String(a.title ?? "").localeCompare(String(b.title ?? ""), "en", { sensitivity: "base" });
  return t !== 0 ? t : String(a.id).localeCompare(String(b.id));
};

export function groupHomework(list: readonly HomeworkItem[], now: Date = new Date()): HomeworkGroups {
  const today = startOfDay(now);
  const oldCutoff = new Date(today.getFullYear(), today.getMonth(), today.getDate() - OLD_MISS_DAYS).getTime();
  const late: HomeworkItem[] = [];
  const oldMisses: HomeworkItem[] = [];
  const next: HomeworkItem[] = [];
  const done: HomeworkItem[] = [];

  for (const a of list) {
    const st = a.submission?.status;
    if (st === "submitted" || st === "graded") {
      done.push(a);
      continue;
    }
    const due = toDate(a.due_date);
    const overdue = due !== null && startOfDay(due).getTime() < today.getTime();
    if (overdue) (dueTime(a) < oldCutoff ? oldMisses : late).push(a);
    else next.push(a);
  }

  late.sort((a, b) => dueTime(b) - dueTime(a) || tieBreak(a, b));
  oldMisses.sort((a, b) => dueTime(b) - dueTime(a) || tieBreak(a, b));
  next.sort((a, b) => {
    const da = dueTime(a);
    const db = dueTime(b);
    if (da === db) return tieBreak(a, b); // also covers two undated (Infinity - Infinity is NaN)
    return da < db ? -1 : 1;
  });
  done.sort((a, b) => {
    const ta = a.submission?.graded_at || a.submission?.submitted_at || a.due_date || "";
    const tb = b.submission?.graded_at || b.submission?.submitted_at || b.due_date || "";
    return tb.localeCompare(ta) || tieBreak(a, b);
  });
  return { late, oldMisses, next, done };
}

/**
 * Everything there is to do, in the order the child should do it (Aurelia brief s.4, "the earliest actionable
 * assignment first"): the late items OLDEST due date first (still only the last 30 days: older misses are folded
 * away and are not asked for), then the coming-up list in its own order (earliest first, undated last). Equal
 * deadlines keep the shared tie-break (title, then id), so every screen picks the same one.
 * The late LIST on the homework page keeps its own order (most recently missed first); only the pick changes.
 */
export function actionOrder(groups: HomeworkGroups): HomeworkItem[] {
  const late = [...groups.late].sort((a, b) => dueTime(a) - dueTime(b) || tieBreak(a, b));
  return [...late, ...groups.next];
}

/** The first thing to do: the late item with the oldest due date, else the earliest coming up, else nothing. */
export function nextAction(groups: HomeworkGroups): HomeworkItem | null {
  return actionOrder(groups)[0] ?? null;
}

/**
 * The next thing to do after the one that is open (a hand-in's "Next homework"): the same order, without `id`.
 * Null when nothing else is open.
 */
export function nextActionExcept(groups: HomeworkGroups, id: string | null | undefined): HomeworkItem | null {
  return actionOrder(groups).find((h) => h.id !== id) ?? null;
}

/** Things to do now: late plus coming up. Old misses are not counted. */
export const todoCount = (groups: HomeworkGroups): number => groups.late.length + groups.next.length;
