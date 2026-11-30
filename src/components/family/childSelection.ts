/**
 * Which child a family page is about, when its address may name one (`?student=<id>`) - Aurelia C1 FAM.
 *
 * Pure: no imports, no React, no clock, no storage. scripts/pgtest/family-child-switch.test.mjs runs it with plain node.
 *
 * The rules (owner's brief s.4, Family: "a parent checking two siblings at pickup must be able to tell whose record is
 * open"; "a second test family gets only its own records"):
 *  - The address wins when it names a child of THIS login's own roster (useShellQueries: the family's children, or a
 *    child's own record). That is what makes Back, refresh and a shared link open the same child.
 *  - A child the roster does not list (another family's, a typo, an old link) is never shown. The page falls back to
 *    the selected child (or the only child) and says the link was not for this account.
 *  - Until the roster has answered, no child is shown (a skeleton): neither a name in the address nor a stored choice
 *    (a shared phone may remember another family's child) is trusted on its own.
 *  - The roster could not be read (Aurelia C2 FAM, R5 Major 1): a child's figures or reports are shown only under that
 *    child's full name. The page can still name a child from THIS login's last complete roster answer, which it holds
 *    in memory (`known`: the ids whose names it holds); then the rules above run against that answer, the result is
 *    flagged `rosterFailed` (the page says the list could not be loaded, with Retry, and draws no sibling links), and a
 *    link naming a child that answer does not list cannot be told apart from another family's child, so nothing is
 *    shown. With no such answer (a first visit whose read failed) no child is shown at all: never an unnamed statement,
 *    never yesterday's stored choice on a shared phone.
 *  - A family with one child: that child, whatever was stored.
 * Which child is SELECTED (StudentProfileContext, its storage key) is not decided here: the page keeps the selection in
 * step with what this returns, through the context's own setter.
 */

/** The address parameter that names the child (the same name the class reports already use). */
export const CHILD_PARAM = "student";

/**
 * The pages whose `?student=` names the child on screen. The header switcher and the picker change the parameter only
 * here, so a page that one day uses `student` for something else is never rewritten by a child switch.
 */
export const CHILD_ADDRESSED_PATHS: readonly string[] = ["/student/lesson-reports", "/tuition"];

/** Does this page's `?student=` name the child on screen? (a trailing slash is the same page) */
export function addressesChild(pathname: string): boolean {
  const p = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return CHILD_ADDRESSED_PATHS.includes(p);
}

/**
 * Does this page draw its own child control (C2 FAM, R5 Minor 3: one child control per page)? The family home has its
 * children's tabs; Tuition (any login it shows a statement to) and, for a family login, the class reports have their
 * sibling links. There the header switcher steps aside; everywhere else it stays the way to change child.
 */
export function drawsOwnChildControl(pathname: string, role: string | null | undefined): boolean {
  const p = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  if (p === "/family/dashboard") return true;
  if (p === "/tuition") return role !== "admin" && role !== "teacher";
  if (p === "/student/lesson-reports") return role === "family";
  return false;
}

/** What the page knows about this login's own children. */
export type Roster =
  | { status: "pending" }
  /**
   * The read failed. `known`: the children of THIS login's last complete answer whose full names the page still
   * holds (in memory, this session); absent or empty when there is none.
   */
  | { status: "failed"; known?: readonly string[] }
  | { status: "ready"; ids: readonly string[] };

export type ChildChoice =
  /**
   * Show this child. `linkIgnored`: the address named a child this account does not list. `rosterFailed`: the roster
   * read failed and the child is named from this login's last complete answer (the page says so, with Retry).
   */
  | { kind: "child"; id: string; linkIgnored: boolean; rosterFailed?: true }
  /** Several children and none chosen yet (or none at all). */
  | { kind: "none"; linkIgnored: boolean }
  /** The roster has not answered yet: show the shape of the page, no child. */
  | { kind: "waiting" }
  /** The roster failed and the page cannot name the child it would show: no child's figures, Retry. */
  | { kind: "unconfirmed" };

/** A child id as written in an address or in storage: trimmed and lower case; null for nothing. */
export function normalizeChildId(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;
  const v = raw.trim().toLowerCase();
  return v ? v : null;
}

/** The child the page shows, from the address, the stored choice and this login's roster (see the rules above). */
export function resolveChild(input: {
  linked: string | null | undefined;
  selected: string | null | undefined;
  roster: Roster;
}): ChildChoice {
  const linked = normalizeChildId(input.linked);
  const selected = normalizeChildId(input.selected);
  const roster = input.roster;
  if (roster.status === "pending") return { kind: "waiting" };
  if (roster.status === "failed") {
    // Only a child the page can NAME may be shown (R5 Major 1): one of this login's last complete answer.
    const known = (roster.known ?? []).filter((id) => normalizeChildId(id) !== null);
    if (!known.length) return { kind: "unconfirmed" };
    const inKnown = (id: string | null): string | null => (id ? known.find((r) => normalizeChildId(r) === id) ?? null : null);
    // A link that answer does not list: another family's child, or one added since; nobody can tell, so nothing.
    if (linked) {
      const fromLink = inKnown(linked);
      return fromLink ? { kind: "child", id: fromLink, linkIgnored: false, rosterFailed: true } : { kind: "unconfirmed" };
    }
    const kept = inKnown(selected) ?? (known.length === 1 ? known[0] : null);
    // Several children and none chosen: the choice needs the list, which could not be read.
    return kept ? { kind: "child", id: kept, linkIgnored: false, rosterFailed: true } : { kind: "unconfirmed" };
  }
  const listed = (id: string | null): string | null => (id ? roster.ids.find((r) => normalizeChildId(r) === id) ?? null : null);
  const fromLink = listed(linked);
  if (fromLink) return { kind: "child", id: fromLink, linkIgnored: false };
  const fallback = listed(selected) ?? (roster.ids.length === 1 ? roster.ids[0] : null);
  const linkIgnored = linked !== null;
  return fallback ? { kind: "child", id: fallback, linkIgnored } : { kind: "none", linkIgnored };
}

/** One child of this login's roster as a page shows it: the full name (never cut) and the date of birth for the age. */
export interface RosterChild {
  id: string;
  full_name: string;
  date_of_birth: string | null;
}

/** The shell's answer as useShellQueries returns it; `complete: false` means a request errored (the rows are not trusted). */
export interface RosterAnswer {
  students?: ReadonlyArray<{ id?: unknown; full_name?: unknown; date_of_birth?: unknown }> | null;
  complete?: boolean;
}

/**
 * What a family page knows about this login's children, from the shell's roster read (Aurelia C2 FAM):
 *  - `roster`: what resolveChild needs;
 *  - `kids`: the children whose names the page can show (the live answer's; when the read failed, this login's last
 *    complete answer, held in memory by the caller, only children with a name);
 *  - `live`: `kids` come from an answer that just succeeded, so a list of them (sibling links) may be drawn.
 * `asked` is false until the read may run (a signed-in person, the stored choice read): pending, nothing shown.
 * `failed`: the read threw. A thrown read that left an earlier complete answer in place is still that answer.
 */
export function rosterView(input: {
  asked: boolean;
  answer: RosterAnswer | null | undefined;
  failed: boolean;
  confirmed?: readonly RosterChild[] | null;
}): { roster: Roster; kids: RosterChild[]; live: boolean } {
  const { asked, answer, failed } = input;
  if (!asked) return { roster: { status: "pending" }, kids: [], live: false };
  if (answer && answer.complete === true) {
    const kids = rosterChildren(answer.students);
    return { roster: { status: "ready", ids: kids.map((k) => k.id) }, kids, live: true };
  }
  if (failed || (answer && answer.complete === false)) {
    const kids = (input.confirmed ?? []).filter((k) => !!k && normalizeChildId(k.id) !== null && typeof k.full_name === "string" && k.full_name.trim() !== "");
    return { roster: { status: "failed", known: kids.map((k) => k.id) }, kids: [...kids], live: false };
  }
  return { roster: { status: "pending" }, kids: [], live: false };
}

/** The roster's rows as the pages use them (an id as text, the name as given, a date of birth or null). */
export function rosterChildren(rows: RosterAnswer["students"]): RosterChild[] {
  return (rows ?? [])
    .filter((s) => !!s && s.id !== null && s.id !== undefined && String(s.id).trim() !== "")
    .map((s) => ({
      id: String(s.id),
      full_name: typeof s.full_name === "string" ? s.full_name : "",
      date_of_birth: typeof s.date_of_birth === "string" ? s.date_of_birth : null,
    }));
}

/**
 * The query string (without "?") that names `id`, every other parameter kept in its order; null when the address
 * already names that child. `search` is a location.search ("?a=1"), a query string or URLSearchParams.
 */
export function searchWithChild(search: string | URLSearchParams, id: string): string | null {
  const next = new URLSearchParams(typeof search === "string" ? search.replace(/^\?/, "") : search.toString());
  if (normalizeChildId(next.get(CHILD_PARAM)) === normalizeChildId(id)) return null;
  next.set(CHILD_PARAM, id);
  return next.toString();
}

/**
 * The late-answer guard: an answer is painted only for the child and month on screen. React Query keys each answer by
 * child and month, so this holds already; the check makes it a rule of the page, not of the cache.
 */
export function answerIsFor<T extends { studentId?: string | null; month?: string | null }>(
  answer: T | null | undefined,
  studentId: string | null | undefined,
  month: string,
): answer is T {
  return !!answer && !!studentId && normalizeChildId(answer.studentId) === normalizeChildId(studentId) && answer.month === month;
}

/** A month from the address ("2026-11"), or null when it is not one or is later than `latest` (the picker's last). */
export function monthFromAddress(raw: string | null | undefined, latest: string): string | null {
  if (typeof raw !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(raw)) return null;
  return raw <= latest ? raw : null;
}

/**
 * A child's age in whole years on `today` ("YYYY-MM-DD", the school's calendar day) from the date of birth the roster
 * already holds; null when either date is unreadable or the result is not a plausible pupil's age. Two siblings whose
 * names start alike are told apart by it (with the full name, never cut); the date of birth itself is never shown.
 */
export function ageInYears(dob: string | null | undefined, today: string): number | null {
  if (typeof dob !== "string" || !/^\d{4}-\d{2}-\d{2}/.test(dob) || !/^\d{4}-\d{2}-\d{2}$/.test(today)) return null;
  const [by, bm, bd] = dob.slice(0, 10).split("-").map(Number);
  const [ty, tm, td] = today.split("-").map(Number);
  if (bm < 1 || bm > 12 || bd < 1 || bd > 31) return null;
  let age = ty - by;
  if (tm < bm || (tm === bm && td < bd)) age -= 1;
  return age >= 0 && age <= 25 ? age : null;
}
