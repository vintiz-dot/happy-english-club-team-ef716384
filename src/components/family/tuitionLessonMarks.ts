/**
 * The word a lesson line of the family's tuition statement carries (Aurelia C3 FAM, R6 Major 1).
 *
 * Pure: no imports, no React, no clock, no storage. scripts/pgtest/family-child-switch.test.mjs runs it with plain node.
 *
 * Why: calculate-tuition lists a billed lesson with its register mark, and "Present" when the row carries no other
 * mark (`l.mark ?? "Present"`). It sets `unmarked` only for a lesson with NO attendance row at all (a hole,
 * _lib/register-holes.ts). But every lesson is seeded with a "Present" row that nobody made (`marked_by` null, no
 * note), and the 10 PM fill writes the same; such a lesson arrives as "Present", not `unmarked`. The family home leaves
 * exactly those rows out ("has no mark from the teacher yet", FamilyDashboard.isUnmarkedSeed), so the statement must
 * not call the same lesson "Present" in green. The function is not changed here: the page reads the child's own
 * attendance rows for those lessons (which lesson and who marked it; the seeds found by the database's filter
 * `status = Present, marked_by is null, notes is null`, the home's read, so no note text reaches the browser) and this
 * decides the word:
 *  - Late, Absent, Excused: a person's mark (the seed is always Present), shown as it is;
 *  - Present on a lesson the function says was not held (`held` false), or dated after today when it does not say:
 *    "Scheduled";
 *  - Present, held, and the function's `unmarked`, or every row behind the line is the untouched seed: "No mark yet";
 *  - Present, held, and every row behind the line is a person's mark (or a system mark written with a reason, which
 *    carries a note, as the home counts it): "Present";
 *  - anything the page could not check (the read failed or is still out, a row it cannot see, an older answer without
 *    the lesson list): "Held", neutral, never "Present"; `unchecked` lets the page say the marks could not be checked.
 * Which lessons are listed, their prices and every figure stay the function's; this only chooses a word.
 */

/** One lesson of calculate-tuition's `lessons` list (the fields this reads). */
export interface MonthLesson {
  session_id?: string | null;
  date?: string | null;
  class_id?: string | null;
  held?: boolean | null;
  state?: string | null;
  mark?: string | null;
  unmarked?: boolean | null;
}

/** One line of calculate-tuition's `sessionDetails` (the fields this reads). */
export interface StatementLine {
  status: string;
  date: string;
  class_id?: string | null;
  unmarked?: boolean | null;
}

/** One row of the page's own read of the child's attendance for those lessons: which lesson, who marked it. */
export interface MarkRow {
  session_id?: string | null;
  marked_by?: string | null;
}

/** What the page read about the marks behind the month's held "Present" lines. */
export type MarkRead =
  /** nothing to check (no held line the function sends as "Present" without `unmarked`) */
  | { status: "none" }
  | { status: "pending" }
  /** a read was refused or failed: nothing is guessed */
  | { status: "failed" }
  /** `rows`: every row the family can see for those lessons; `seeds`: the lessons whose row is the untouched seed */
  | { status: "ready"; rows: readonly MarkRow[]; seeds: readonly string[] };

export type LessonWordKey = "present" | "late" | "absent" | "excused" | "noMark" | "scheduled" | "held" | "other";

export interface LineWord {
  key: LessonWordKey;
  /** the line reads "Held" only because its mark could not be checked (the page says so once, with Retry) */
  unchecked: boolean;
}

const day = (d: string | null | undefined): string => (typeof d === "string" ? d.slice(0, 10) : "");

/**
 * A lesson the child's statement lists with a mark: billed, or a free place's lesson (state `free`, price 0: C4 FAM, so
 * it is read like any other and never called "unchecked" when nothing was tried).
 */
function taught(l: MonthLesson): boolean {
  return l.state === "billed" || l.state === "free";
}

/** A billed lesson the function sends as "Present" and does not call unmarked: its mark is what the page must check. */
function sentAsPresent(l: MonthLesson): boolean {
  return taught(l) && (l.mark ?? "Present") === "Present" && l.unmarked !== true;
}

/**
 * The lessons whose attendance rows the page reads: billed, sent as "Present", not `unmarked`, not said to be still to
 * come (`held` false). Ids as the function gives them, each once.
 */
export function lessonsToCheck(lessons: readonly MonthLesson[] | null | undefined): string[] {
  const out: string[] = [];
  for (const l of lessons ?? []) {
    if (!l || !sentAsPresent(l) || l.held === false) continue;
    const id = typeof l.session_id === "string" ? l.session_id.trim() : "";
    if (id && !out.includes(id)) out.push(id);
  }
  return out;
}

/** The billed lessons behind one statement line: same date and class (any class when the line names none). */
function lessonsOf(line: StatementLine, lessons: readonly MonthLesson[]): MonthLesson[] {
  const d = day(line.date);
  const cls = typeof line.class_id === "string" && line.class_id ? line.class_id : null;
  return lessons.filter((l) => !!l && taught(l) && day(l.date) === d && (cls === null || (l.class_id ?? null) === cls));
}

/** The word for one statement line (see the rules above). `today` is the school's calendar day, "YYYY-MM-DD". */
export function lineWord(
  line: StatementLine,
  ctx: { lessons: readonly MonthLesson[] | null | undefined; today: string; marks: MarkRead },
): LineWord {
  const plain = (key: LessonWordKey): LineWord => ({ key, unchecked: false });
  switch (line.status) {
    case "Late":
      return plain("late");
    case "Absent":
      return plain("absent");
    case "Excused":
      return plain("excused");
    case "Scheduled":
      return plain("scheduled");
    case "Held":
      // an older answer's word: held, nothing said about attendance
      return plain("held");
    case "Present":
      break;
    default:
      return plain("other");
  }
  if (line.unmarked === true) return plain("noMark");

  const unchecked: LineWord = { key: "held", unchecked: true };
  const afterToday = day(line.date) > ctx.today;
  // An older answer without the lesson list: by date only, and a past lesson cannot be checked.
  if (!Array.isArray(ctx.lessons)) return afterToday ? plain("scheduled") : unchecked;
  const behind = lessonsOf(line, ctx.lessons);
  if (!behind.length) return afterToday ? plain("scheduled") : unchecked;
  if (behind.every((l) => l.held === false)) return plain("scheduled");
  if (behind.some((l) => l.held !== true)) {
    // the function does not say for some of them: a lesson after today is still to come
    if (afterToday) return plain("scheduled");
  }
  // The function called one of them unmarked (a hole) while another shares the line: not attended either way.
  if (behind.some((l) => l.unmarked === true)) return plain("noMark");

  if (ctx.marks.status !== "ready") return unchecked;
  const seeds = new Set(ctx.marks.seeds);
  let seeded = 0;
  let marked = 0;
  for (const l of behind) {
    // a lesson on the same line still to come is not read (lessonsToCheck) and says nothing about this one's mark
    if (l.held === false) continue;
    const id = typeof l.session_id === "string" ? l.session_id : "";
    const row = id ? ctx.marks.rows.find((r) => !!r && r.session_id === id) : undefined;
    // a row the family cannot see (or a lesson without an id): nobody can tell
    if (!row) return unchecked;
    if (row.marked_by === null || row.marked_by === undefined) {
      // nobody's mark: the untouched seed when the database's filter found it, else a system mark with a reason
      if (seeds.has(id)) seeded += 1;
      else marked += 1;
    } else {
      marked += 1;
    }
  }
  if (seeded && !marked) return plain("noMark");
  if (marked && !seeded) return plain("present");
  // two lessons on one line, one marked and one not: the line cannot say "Present" for both
  return plain("held");
}
