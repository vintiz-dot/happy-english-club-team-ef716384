/**
 * What needs an administrator's decision on a profile, worked out ONLY from
 * the rows the profile page has already read (Aurelia C1 ADM-PROFILES, item 2).
 * Nothing here fetches, and nothing is guessed: when a fact is not in the rows
 * read, the item is simply not offered. An empty list means the page shows no
 * line at all.
 *
 * Pure: no React, no router, no data access. Each item names an action KIND;
 * the page maps it to the handler it already has (open a tab, open the edit
 * drawer, open the link dialog).
 */

/**
 * History state a decision's link hands the page it opens: a directory's search (never put in the address, C2), or
 * the way back to this page (`returnState` of class/returnPath, C3).
 */
export type DecisionState = { directorySearch: string } | { returnTo: DecisionReturnTo };

/** A way back (the shape of class/returnPath's `ReturnTo`), with the opening page's own way back in `then`. */
export interface DecisionReturnTo {
  href: string;
  label: string;
  then?: DecisionReturnTo;
}

/** What pressing an item's action does, decided by the page. */
export type DecisionAction =
  | { kind: "tab"; tab: string; label: string }
  | { kind: "edit"; label: string }
  | { kind: "link"; label: string }
  | { kind: "add-child"; label: string }
  /** Brings the page's own Balance section into view (the family page, C3). */
  | { kind: "balance"; label: string }
  | { kind: "route"; to: string; label: string; state?: DecisionState };

export interface Decision {
  /** Stable key. */
  id: string;
  /** One sentence, already worded. */
  text: string;
  action?: DecisionAction;
}

/** How many days ahead an enrolment's end counts as "ending soon". */
export const ENDING_SOON_DAYS = 14;

/**
 * Today on the Hanoi clock, "YYYY-MM-DD": the school's day. (The UTC date is
 * still yesterday until 07:00 in Hanoi, which would keep an enrolment that
 * ended yesterday "current" for the first hours of the morning.)
 */
export function hanoiToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** "YYYY-MM-DD" plus `days`, on the calendar (no clock, no time zone). */
export function addDays(isoDay: string, days: number): string {
  const [y, m, d] = isoDay.split("-").map(Number);
  const t = new Date(Date.UTC(y, (m || 1) - 1, d || 1) + days * 86_400_000);
  return t.toISOString().slice(0, 10);
}

/** "12 Mar 2026" from "YYYY-MM-DD" (or a timestamp); the value itself when it cannot be read. */
export function dayWords(value: string): string {
  const day = value.slice(0, 10);
  const [y, m, d] = day.split("-").map(Number);
  if (!y || !m || !d) return value;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** Whole years from a date of birth to `todayIso`; null when the date cannot be read or is not in the past. */
export function ageOn(dateOfBirth: string | null | undefined, todayIso: string): number | null {
  if (!dateOfBirth) return null;
  const [by, bm, bd] = dateOfBirth.slice(0, 10).split("-").map(Number);
  const [ty, tm, td] = todayIso.slice(0, 10).split("-").map(Number);
  if (!by || !bm || !bd || !ty || !tm || !td) return null;
  let years = ty - by;
  if (tm < bm || (tm === bm && td < bd)) years -= 1;
  return years >= 0 && years < 120 ? years : null;
}

/** A joined row can come back as an object or a one-item array. */
function one<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? value[0] ?? null : value;
}

// ---------------------------------------------------------------- student

export interface StudentEnrollmentRow {
  id: string;
  start_date?: string | null;
  end_date?: string | null;
  class?: { id?: string | null; name?: string | null } | Array<{ id?: string | null; name?: string | null }> | null;
}

export interface StudentRowForDecisions {
  is_active?: boolean | null;
  family_id?: string | null;
  date_of_birth?: string | null;
  enrollments?: StudentEnrollmentRow[] | null;
}

/** "YYYY-MM-DD" of a date column, or null. */
const dayOf = (value: string | null | undefined): string | null => (value ? String(value).slice(0, 10) : null);

/**
 * The classes the child is in now, from the profile's own enrolment rows: an
 * enrolment that has started (today or earlier) and has no end, or ends today
 * or later. One entry per class.
 */
export function currentClassesOf(
  enrollments: StudentEnrollmentRow[] | null | undefined,
  todayIso: string,
): Array<{ id: string; name: string }> {
  const out: Array<{ id: string; name: string }> = [];
  for (const enrollment of enrollments ?? []) {
    const start = dayOf(enrollment.start_date);
    const end = dayOf(enrollment.end_date);
    const ended = end !== null && end < todayIso;
    const started = start === null || start <= todayIso;
    const cls = one(enrollment.class);
    if (started && !ended && cls?.id && !out.some((c) => c.id === cls.id)) out.push({ id: cls.id, name: cls.name || "Class" });
  }
  return out;
}

/**
 * Enrolments that start after today (and are not over before they start), one
 * per class, earliest first: the child is enrolled, but not in the class yet.
 */
export function upcomingClassesOf(
  enrollments: StudentEnrollmentRow[] | null | undefined,
  todayIso: string,
): Array<{ id: string; name: string; startDate: string }> {
  const out: Array<{ id: string; name: string; startDate: string }> = [];
  for (const enrollment of enrollments ?? []) {
    const start = dayOf(enrollment.start_date);
    const end = dayOf(enrollment.end_date);
    if (start === null || start <= todayIso) continue;
    if (end !== null && end < start) continue;
    const cls = one(enrollment.class);
    if (!cls?.id) continue;
    const known = out.find((c) => c.id === cls.id);
    if (!known) out.push({ id: cls.id, name: cls.name || "Class", startDate: start });
    else if (start < known.startDate) known.startDate = start;
  }
  return out.sort((a, b) => a.startDate.localeCompare(b.startDate));
}

/**
 * Enrolments that end within the next ENDING_SOON_DAYS days (today included)
 * and are not followed by another enrolment in the same class that runs on.
 */
export function endingSoonOf(
  enrollments: StudentEnrollmentRow[] | null | undefined,
  todayIso: string,
): Array<{ id: string; className: string; endDate: string }> {
  const rows = enrollments ?? [];
  const horizon = addDays(todayIso, ENDING_SOON_DAYS);
  const out: Array<{ id: string; className: string; endDate: string }> = [];
  for (const enrollment of rows) {
    const end = enrollment.end_date ? String(enrollment.end_date).slice(0, 10) : null;
    if (!end || end < todayIso || end > horizon) continue;
    const cls = one(enrollment.class);
    const continues = rows.some((other) => {
      if (other.id === enrollment.id) return false;
      // Without a class on either row there is nothing to say it is the same class.
      if (!cls?.id || one(other.class)?.id !== cls.id) return false;
      const otherEnd = other.end_date ? String(other.end_date).slice(0, 10) : null;
      return otherEnd === null || otherEnd > end;
    });
    if (!continues) out.push({ id: enrollment.id, className: cls?.name || "a class", endDate: end });
  }
  return out.sort((a, b) => a.endDate.localeCompare(b.endDate));
}

/** What needs a decision on a student's profile. An inactive child's record is closed: nothing is offered. */
export function studentDecisions(student: StudentRowForDecisions, todayIso: string): Decision[] {
  if (!student.is_active) return [];
  const out: Decision[] = [];
  const classes = currentClassesOf(student.enrollments, todayIso);
  // A child whose class starts later is enrolled: nothing to decide about that.
  if (classes.length === 0 && upcomingClassesOf(student.enrollments, todayIso).length === 0) {
    out.push({
      id: "no-class",
      text: "Active, but in no class now: enrol them, or deactivate the record.",
      action: { kind: "tab", tab: "enrollments", label: "Open enrolments" },
    });
  }
  for (const ending of endingSoonOf(student.enrollments, todayIso)) {
    out.push({
      id: `ending-${ending.id}`,
      text:
        ending.endDate === todayIso
          ? `Leaves ${ending.className} today.`
          : `Leaves ${ending.className} on ${dayWords(ending.endDate)}.`,
      action: { kind: "tab", tab: "enrollments", label: "Open enrolments" },
    });
  }
  if (!student.family_id) {
    out.push({
      id: "no-family",
      text: "Not linked to a family.",
      action: { kind: "edit", label: "Add to a family" },
    });
  }
  if (!student.date_of_birth) {
    out.push({
      id: "no-dob",
      text: "No date of birth recorded.",
      action: { kind: "edit", label: "Add it" },
    });
  }
  return out;
}

// ---------------------------------------------------------------- teacher

export interface TeacherRowForDecisions {
  is_active?: boolean | null;
  user_id?: string | null;
}

/**
 * What needs a decision on a teacher's profile. `rate.isZero` is worked out by
 * the page from the teacher's row with src/lib/payRate (the one rate rule);
 * `rate.words` is that rate as the page prints it (`describeRate`). The row's
 * rate columns are the rate in force now, mirrored from the effective-dated
 * pay history (migration 20261021090000), so the sentence names "their record"
 * and nothing about past months.
 */
export function teacherDecisions(
  teacher: TeacherRowForDecisions,
  rate: { isZero: boolean; words: string },
): Decision[] {
  if (!teacher.is_active) return [];
  const out: Decision[] = [];
  if (!teacher.user_id) {
    out.push({
      id: "no-sign-in",
      text: "No sign-in is linked, so they cannot open the teacher pages.",
      action: { kind: "link", label: "Connect to user" },
    });
  }
  if (rate.isZero) {
    out.push({
      id: "no-rate",
      text: `The pay rate on their record is ${rate.words}.`,
      action: { kind: "edit", label: "Edit teacher" },
    });
  }
  return out;
}

// ---------------------------------------------------------------- family

export interface FamilyRowForDecisions {
  name?: string | null;
  is_active?: boolean | null;
  primary_user_id?: string | null;
  students?: Array<{ is_active?: boolean | null }> | null;
}

/** What needs a decision on a family's page. An inactive family's record is closed: nothing is offered. */
export function familyDecisions(family: FamilyRowForDecisions): Decision[] {
  if (!family.is_active) return [];
  const out: Decision[] = [];
  const members = family.students ?? [];
  if (members.length === 0) {
    out.push({
      id: "no-children",
      text: "No children in this family yet.",
      action: { kind: "add-child", label: "Add a child" },
    });
  }
  if (members.length > 0 && members.every((m) => !m.is_active)) {
    out.push({
      id: "all-inactive",
      text:
        members.length === 1
          ? "Its only child is inactive, but the family is still active."
          : `All ${members.length} children are inactive, but the family is still active.`,
      // The family's name searched in the Families list, handed over in the history state, not as `?q=` (C2,
      // QA-ENGINEERING-2 Minor 7: no names in an address). Same shape as returnPath's `directorySearchState`.
      action: family.name
        ? { kind: "route", to: "/families", label: "Find it in Families", state: { directorySearch: family.name } }
        : undefined,
    });
  }
  if (!family.primary_user_id) {
    out.push({
      id: "no-sign-in",
      text: "No family sign-in is linked.",
      action: { kind: "link", label: "Connect to user" },
    });
  }
  return out;
}

/**
 * The names the family's balance decision says after "Owing:", or null when it says none: only when the action does
 * not already name that one child. The page draws the same sentence with each name kept whole (C4), so both read it
 * from here.
 */
export function familyBalanceOwingShown(
  owingNames: string | null,
  owing: Array<{ id: string; full_name: string | null }>,
): string | null {
  const single = owing.length === 1 ? owing[0] : null;
  const singleName = single && typeof single.full_name === "string" ? single.full_name.trim() : "";
  const names = owingNames?.trim() ?? "";
  return names && !(singleName && names === singleName) ? names : null;
}

/**
 * The family's balance as the page's FIRST decision (C3, R6 Major F1): the home calls this family the school's first
 * decision, so the page it opens says the same thing in its own "Needs a decision", which a phone shows before the
 * contact facts. Built only from the server's answer the page already read (`familyBalanceOf` found a row); the
 * amount arrives already formatted by the caller (`formatVND`), so nothing is priced here. Shown for an inactive
 * family too: money owed is still a decision after the record closes.
 *
 *   amountText    "4.200.000 ₫", the server's figure
 *   period        "owed from bills before November 2026" (`owedPeriod`)
 *   owingNames    the answer's `child_names` ("A, B"), or null
 *   owing         the family's children the answer names (`owingMembers`), in the family's order
 *   backTo        the way back to this family, handed to the child's bills (with the family's own in `then`)
 *
 * One named child: "Open <child>'s bills" (their Tuition tab). Otherwise: "See each child's bills", which brings the
 * page's Balance section (one link per child) into view.
 */
export function familyBalanceDecision(args: {
  amountText: string;
  period: string;
  owingNames: string | null;
  owing: Array<{ id: string; full_name: string | null }>;
  backTo: DecisionReturnTo;
}): Decision {
  const single = args.owing.length === 1 ? args.owing[0] : null;
  const singleName = single && typeof single.full_name === "string" ? single.full_name.trim() : "";
  // "Owing: <names>" only when the action does not already name that one child.
  const owingShown = familyBalanceOwingShown(args.owingNames, args.owing);
  const owingLine = owingShown ? ` Owing: ${owingShown}.` : "";
  return {
    id: "balance",
    text: `${args.amountText} ${args.period}, for the family.${owingLine}`,
    action:
      single && singleName
        ? {
            kind: "route",
            to: `/students/${single.id}?tab=tuition`,
            label: `Open ${singleName}'s bills`,
            state: { returnTo: args.backTo },
          }
        : { kind: "balance", label: "See each child's bills" },
  };
}
