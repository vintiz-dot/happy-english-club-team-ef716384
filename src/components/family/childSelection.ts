/**
 * Which child a family page is about, when its address may name one (`?student=<id>`) - Aurelia C1 FAM.
 *
 * Pure: no imports, no React, no clock, no storage. scripts/pgtest/family-child-switch.test.mjs runs it with plain node.
 * C6 FAM: the empty-roster decision (who has left, what to say, where to go) is here too, shared by Tuition and the home.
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
 *  - A child who has LEFT (Aurelia C3 FAM, R6 Major 2; Tuition only): the roster lists the children studying now, so
 *    a left child is never in it. Tuition also reads this family's children who have left and whose bill, in a month
 *    the page offers, holds a charge or a payment (`left`: those ids, named by that read). A link naming one of them
 *    shows that child (`left: true`; the page says the child has left). While that read is out and the link names a
 *    child the roster does not list, the page waits; when it was refused or failed, the link is ignored as before.
 *    Only when the roster itself answered: a failed roster names nobody new.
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
 * C3 FAM (R6 Minor 6): a login whose role could not be read (null) gets the family rule on the class reports, links
 * included, so its reports are never shown under no name.
 */
export function drawsOwnChildControl(pathname: string, role: string | null | undefined): boolean {
  const p = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  if (p === "/family/dashboard") return true;
  if (p === "/tuition") return role !== "admin" && role !== "teacher";
  if (p === "/student/lesson-reports") return role === "family" || role === null || role === undefined;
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
   * read failed and the child is named from this login's last complete answer (the page says so, with Retry). `left`:
   * the address named this family's child who has left, with a bill holding money (C3 FAM; the page says so).
   */
  | { kind: "child"; id: string; linkIgnored: boolean; rosterFailed?: true; left?: true }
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

/**
 * This family's children who have left, with a bill holding money in a month the page offers (C3 FAM, Tuition only).
 * Absent from resolveChild's input: the page offers none (the class reports, the home).
 */
export type LeftRead =
  | { status: "pending" }
  /** refused or failed: nothing is said and nobody is added */
  | { status: "failed" }
  | { status: "ready"; ids: readonly string[] };

/** The child the page shows, from the address, the stored choice and this login's roster (see the rules above). */
export function resolveChild(input: {
  linked: string | null | undefined;
  selected: string | null | undefined;
  roster: Roster;
  left?: LeftRead;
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
  // C3 FAM (R6 Major 2): a link the roster does not list may name this family's child who has left with a bill.
  if (linked && input.left) {
    if (input.left.status === "pending") return { kind: "waiting" };
    if (input.left.status === "ready") {
      const gone = input.left.ids.find((id) => normalizeChildId(id) === linked);
      if (gone) return { kind: "child", id: gone, linkIgnored: false, left: true };
    }
  }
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
 * What Homework and the Schedule do with the child this DEVICE remembers (StudentProfileContext's stored choice), for a
 * family login: Aurelia C8 FAM, R11-FAMILY Major 1, the pages' half. Every family that has opened the home has a child
 * remembered, and when that child leaves the shell's list of children studying now no longer holds him. The shell
 * forgets him after a complete read (src/lib/rememberedChild.ts, the lead's half); these pages do not wait for that:
 *  - "show": draw the remembered child's page;
 *  - "wait": the page's skeleton, no child's page yet (whose login it is, or whether the list holds the child, is not
 *    known yet; a departed child's page must not flash before the answer);
 *  - "none": no child is shown, so the page says what is true (FamilyNoChildShown: has left, choose at the top, the
 *    list failed).
 * The rules:
 *  - nothing remembered: none;
 *  - the live list holds the child: show (any login);
 *  - a child's own login and staff (the sign-in settled, not a family login): show, unchanged;
 *  - the sign-in still settling: wait;
 *  - a family login (or one whose role could not be read, the family rule, asksLeftChildren): the list still out:
 *    wait; the list failed: show only a child this login's last complete answer named (`known`; R5 Major 1: never
 *    yesterday's stored choice under no name), else none; a COMPLETE list that does not hold the child, a list of
 *    nobody included (every child has left): none.
 */
export type RememberedShown = "show" | "wait" | "none";

export function rememberedChildShown(input: {
  remembered: string | null | undefined;
  roster: Roster;
  /** A family login, or one whose role could not be read once the sign-in settled (asksLeftChildren). */
  family: boolean;
  /** The sign-in is still reading the role. */
  settling: boolean;
}): RememberedShown {
  const id = normalizeChildId(input.remembered);
  if (!id) return "none";
  const holds = (ids: readonly string[] | undefined): boolean => (ids ?? []).some((r) => normalizeChildId(r) === id);
  const roster = input.roster;
  if (roster.status === "ready" && holds(roster.ids)) return "show";
  if (input.settling) return "wait";
  if (!input.family) return "show";
  if (roster.status === "pending") return "wait";
  if (roster.status === "failed") return holds(roster.known) ? "show" : "none";
  return "none";
}

/**
 * What a page about one child draws, from the rule above (Aurelia C9 FAM, R12-FAMILY Minor 2: the More sheet's
 * Journal, Videos, Class gallery and Resources follow Homework and the Schedule):
 *  - "child": the page of the child the rule gave (`studentId`, set only when the rule says "show");
 *  - "wait": the page's skeleton: the stored choice not read yet, the sign-in still settling, or the rule waiting for
 *    the list (no child's page and no "choose" sentence flashes before the answer);
 *  - "family": a family login (or one whose role could not be read: asksLeftChildren) with no child shown; the page
 *    draws FamilyNoChildShown, which says what is true (has left with the way to the bills, choose at the top, the list
 *    failed, nobody linked);
 *  - "own": a child's own login or staff with no child: the page's own words, as before.
 */
export type ChildPageView = "child" | "wait" | "family" | "own";

export function childPageView(input: {
  studentId: string | null | undefined;
  hydrated: boolean;
  settling: boolean;
  shown: RememberedShown;
  role: string | null | undefined;
}): ChildPageView {
  if (normalizeChildId(input.studentId) !== null) return "child";
  if (!input.hydrated || input.settling || input.shown === "wait") return "wait";
  return asksLeftChildren(input.role, false) ? "family" : "own";
}

/**
 * The full name a family page puts on the child it shows (Aurelia C9 FAM, R12-FAMILY Minor 3), from the SAME list the
 * rule above trusts (rosterView's `kids`: the live answer's, or this login's last complete answer when the read
 * failed), so a page that draws a child never draws him under no name. Null when that list does not name him.
 */
export function rosterChildName(kids: ReadonlyArray<{ id: string; full_name?: string | null }>, studentId: string | null | undefined): string | null {
  const id = normalizeChildId(studentId);
  if (!id) return null;
  const kid = kids.find((k) => normalizeChildId(k.id) === id);
  const name = kid && typeof kid.full_name === "string" ? kid.full_name.trim() : "";
  return name || null;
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
 * The months Tuition offers (C3 FAM): its month picker's twelve, this month back eleven, and the month on screen when
 * the address named an older one. Null for a malformed `current`.
 */
export function monthsOffered(current: string, shown?: string | null): { first: string; last: string } | null {
  const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
  if (!MONTH.test(current)) return null;
  const index = Number(current.slice(0, 4)) * 12 + Number(current.slice(5, 7)) - 1 - 11;
  const first = `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
  return { first: typeof shown === "string" && MONTH.test(shown) && shown < first ? shown : first, last: current };
}

/** A child of this family who has left, with the months (newest first) whose bill holds a charge or a payment. */
export interface LeftChild {
  id: string;
  full_name: string;
  months: string[];
  /**
   * C4 FAM (R7 Major 2): whether anything is left to pay, from the NEWEST bill read for this child's
   * trigger-maintained `carry_out_debt` (read, never computed): `owing` above 0, `clear` at 0 or below, `unknown` when
   * that bill's column was not readable. No amount: the figure is calculate-tuition's, on the statement.
   */
  owing: "owing" | "clear" | "unknown";
}

/** `carry_out_debt` of a bill as the child's "still to pay" state; a missing or non-numeric value is unknown. */
export function owingFromCarry(carryOutDebt: unknown): LeftChild["owing"] {
  const n = typeof carryOutDebt === "number" ? carryOutDebt : typeof carryOutDebt === "string" && carryOutDebt.trim() !== "" ? Number(carryOutDebt) : NaN;
  if (!Number.isFinite(n)) return "unknown";
  return n > 0 ? "owing" : "clear";
}

/**
 * This family's children who have LEFT and still have a bill holding money in a month the page offers (C3 FAM, R6
 * Major 2; AGENTS.md "Who is in a month's lists": `is_active` decides nothing, a bill with money is never hidden).
 * `students`: the family's children read with `is_active = false`; `bills`: their bills in those months; `holdsMoney`:
 * the one rule (lib/finance/monthRoster billShownInMonth for a child not enrolled). A child the roster already lists,
 * one with no name on record (a page names a child only by full name) and one with no such bill are left out; the
 * order is the read's (by name).
 */
export function leftChildrenWithBills<B extends { student_id?: unknown; month?: unknown; carry_out_debt?: unknown }>(input: {
  students: ReadonlyArray<{ id?: unknown; full_name?: unknown } | null> | null | undefined;
  bills: ReadonlyArray<B | null> | null | undefined;
  rosterIds: readonly string[];
  months: { first: string; last: string };
  holdsMoney: (bill: B) => boolean;
}): LeftChild[] {
  const listed = new Set(input.rosterIds.map((id) => normalizeChildId(id)).filter((id): id is string => id !== null));
  const out: LeftChild[] = [];
  for (const s of input.students ?? []) {
    if (!s || s.id === null || s.id === undefined) continue;
    const id = String(s.id);
    const key = normalizeChildId(id);
    const name = typeof s.full_name === "string" ? s.full_name.trim() : "";
    if (!key || !name || listed.has(key) || out.some((c) => normalizeChildId(c.id) === key)) continue;
    const months: string[] = [];
    let newestBill: { month: string; carry: unknown } | null = null;
    for (const b of input.bills ?? []) {
      if (!b || normalizeChildId(typeof b.student_id === "string" ? b.student_id : null) !== key) continue;
      const m = typeof b.month === "string" ? b.month.slice(0, 7) : "";
      if (m && m >= input.months.first && m <= input.months.last && (!newestBill || m > newestBill.month)) newestBill = { month: m, carry: b.carry_out_debt };
      if (!m || m < input.months.first || m > input.months.last || !input.holdsMoney(b)) continue;
      if (!months.includes(m)) months.push(m);
    }
    if (!months.length) continue;
    months.sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));
    out.push({ id, full_name: name, months, owing: owingFromCarry(newestBill?.carry) });
  }
  // Children with something still to pay first, then those that could not be checked; the read's order (by name) within each.
  const rank = { owing: 0, unknown: 1, clear: 2 } as const;
  return out.map((c, i) => ({ c, i })).sort((a, b) => rank[a.c.owing] - rank[b.c.owing] || a.i - b.i).map((x) => x.c);
}

/**
 * C6 FAM: whether a page asks about this login's children who have left. A family login; and (C5 FAM, R8 Minor 9) a
 * login whose role could not be read, once the sign-in has settled, gets the family rule, as on the class reports. The
 * same rule on Tuition and the family home, so the two never answer the same account differently. A child's own login
 * and staff are never asked (a child's login has no children who have left).
 */
export function asksLeftChildren(role: string | null | undefined, settling: boolean): boolean {
  return role === "family" || (!settling && (role === null || role === undefined));
}

/**
 * The left read as resolveChild and emptyRosterState take it, from the query's own state (C6 FAM: Tuition and the
 * family home build it the same way).
 *  - `settling`: the sign-in is still settling the role, so whether to ask is not known yet: pending (a link to a left
 *    child waits; it is never read as "nobody has left").
 *  - `asked` false: this login is not one that has children who have left (not a family login): nobody.
 *  - `answered`: the read answered (`ids`: the children who have left with a bill holding money); else `failed`, else
 *    still out.
 */
export function leftReadOf(input: { settling: boolean; asked: boolean; answered: boolean; failed: boolean; ids: readonly string[] }): LeftRead {
  if (input.settling) return { status: "pending" };
  if (!input.asked) return { status: "ready", ids: [] };
  if (input.answered) return { status: "ready", ids: [...input.ids] };
  if (input.failed) return { status: "failed" };
  return { status: "pending" };
}

/**
 * C5 FAM (R8 Major 1), C6 FAM (R9 Major 1, Minor 1): what a family page says when the roster answered and lists NOBODY
 * studying now. ONE decision for Tuition and the family home, so the two pages never contradict each other.
 *  - "noChildren": nothing is linked to this login (the left read answered with nobody on record, or there is none to
 *    ask): the school office links the account.
 *  - "pending": the left read is still out, so neither "no children" nor "all have left" can be said yet.
 *  - "allLeft": every child on the account has left and some have a bill holding money: say so and lead to the bills.
 *  - "allLeftNoBills": children who have left are on record, but none has such a bill in the months read: say they
 *    have left (never "no children are linked") and that an older bill is the school office's.
 *  - "unchecked": the left read failed, so it cannot be said that nobody is linked (never "no children are linked").
 * `leftCount`: the children who have left WITH such a bill (leftChildrenWithBills). `leftOnRecord`: every child who has
 * left that the read returned, bill or not ("is anyone linked"); absent, it is taken to be `leftCount`.
 */
export type EmptyRosterState = "noChildren" | "pending" | "allLeft" | "allLeftNoBills" | "unchecked";
export function emptyRosterState(input: { left: LeftRead | undefined; leftCount: number; leftOnRecord?: number }): EmptyRosterState {
  const left = input.left;
  if (!left) return "noChildren";
  if (left.status === "pending") return "pending";
  if (left.status === "failed") return "unchecked";
  if (input.leftCount > 0) return "allLeft";
  return (input.leftOnRecord ?? input.leftCount) > 0 ? "allLeftNoBills" : "noChildren";
}

/**
 * C5 FAM (R8 Major 1), moved here in C6 FAM (R9 Minor 8): nobody studies now, the address names no child and exactly
 * one child has left with a bill holding money: that child's bill opens directly (Tuition). Null otherwise.
 */
export function soleLeftChild(input: {
  emptyRoster: boolean;
  left: LeftRead | undefined;
  linked: string | null | undefined;
  leftIds: readonly string[];
}): string | null {
  if (!input.emptyRoster || input.left?.status !== "ready" || normalizeChildId(input.linked) !== null) return null;
  return input.leftIds.length === 1 ? input.leftIds[0] : null;
}

/**
 * C5 FAM (R8 Major 1), moved here in C6 FAM: Tuition's line "The children on this account have left the school. Their
 * bills are below." Said when nobody studies now and the list of their bills follows; not said when the one child who
 * has left is already on screen under its own "has left" line.
 */
export function saysAllLeft(input: {
  emptyRoster: boolean;
  left: LeftRead | undefined;
  leftIds: readonly string[];
  shownLeftId: string | null | undefined;
}): boolean {
  if (!input.emptyRoster || input.left?.status !== "ready" || input.leftIds.length === 0) return false;
  return !(normalizeChildId(input.shownLeftId) !== null && input.leftIds.length === 1);
}

/**
 * C6 FAM (R9 Minor 2, Minor 8): what Tuition's part "Children who have left" draws.
 *  - "list": the children who have left with a bill, unless it would list ONLY the child already on screen (a link to
 *    itself; the name above and its "has left" line say it already);
 *  - "failed": the read failed and nobody is listed, for a family known to have a child who left (`failedKnown`), and
 *    only when the page's body does not already say it could not check (`bodySaysUnchecked`): one failure, one Try again;
 *  - "none": nothing.
 */
export function leftPartView(input: {
  leftIds: readonly string[];
  shownId: string | null | undefined;
  failedKnown: boolean;
  bodySaysUnchecked: boolean;
}): "list" | "failed" | "none" {
  const ids = input.leftIds;
  if (ids.length > 0) {
    const shown = normalizeChildId(input.shownId);
    return ids.length === 1 && shown !== null && normalizeChildId(ids[0]) === shown ? "none" : "list";
  }
  return input.failedKnown && !input.bodySaysUnchecked ? "failed" : "none";
}

/**
 * C6 FAM (R9 Major 1): where the family home sends a family whose children have all left: Tuition, which lists their
 * bills; for one child, that child's own bill (`/tuition?student=<id>`, which Tuition opens on its newest month).
 */
export function leftBillsPath(leftIds: readonly string[]): string {
  return leftIds.length === 1 ? `/tuition?${CHILD_PARAM}=${encodeURIComponent(leftIds[0])}` : "/tuition";
}

/**
 * C7 FAM (R10 Minor 2): what a "has left" state says about money, from each child's `owing` (the newest bill's
 * trigger-maintained carry, read by the page; never an amount, nothing worked out here).
 *  - "owing": at least one child still has something to pay; `owingIds` lists them, in the order given;
 *  - "clear": every child's newest bill has nothing left to pay;
 *  - "unknown": otherwise (a carry could not be read and none is owing): nothing is said about money.
 * `primary`: the way to the bills is the state's filled action, unless nothing is left to pay for anyone (then a
 * quieter link: nothing is due, so nothing pushes the family to a bill).
 */
export function leftMoneyView(kids: ReadonlyArray<Pick<LeftChild, "id" | "owing">>): {
  state: "owing" | "clear" | "unknown";
  owingIds: string[];
  primary: boolean;
} {
  const owingIds = kids.filter((k) => k.owing === "owing").map((k) => k.id);
  if (owingIds.length > 0) return { state: "owing", owingIds, primary: true };
  if (kids.length > 0 && kids.every((k) => k.owing === "clear")) return { state: "clear", owingIds: [], primary: false };
  return { state: "unknown", owingIds: [], primary: true };
}

/**
 * C5 FAM (R8 Minor 1): the month a left child's statement opens on. The address names none (the left row links the
 * child only), so it is the child's newest month with money: the tabs back to a current child keep no old month.
 * An address that names a month keeps it.
 */
export function leftChildMonth(kid: Pick<LeftChild, "months"> | null | undefined, addressed: string | null | undefined): string | null {
  if (typeof addressed === "string" && addressed) return addressed;
  return kid?.months[0] ?? null;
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

/**
 * Aurelia C9 (R12-FAMILY Minor 1): the pages whose no-child branch says the roster's failure itself, with its own Try
 * again (FamilyNoChildShown): Homework and the pages under /student/dashboard (the Schedule, exam reports, the child's
 * page), for a family login or one whose role could not be read (the family rule, asksLeftChildren). While such a page
 * shows NO child, the header's failure steps aside, so one problem is said once with one button. With a child shown
 * the page says nothing about the list, so the header keeps saying it (it is then the only way to learn why the other
 * children are missing from the switcher).
 */
// C9 FAM (R12-FAMILY Minor 2): the More sheet's four pages draw FamilyNoChildShown too.
export const ROSTER_FAILURE_PATHS: readonly string[] = [
  "/student/assignments",
  "/student/dashboard",
  "/student/journal",
  "/student/videos",
  "/student/class-gallery",
  "/student/resources",
];

export function drawsOwnRosterFailure(pathname: string, role: string | null | undefined, childShown: boolean): boolean {
  if (childShown) return false;
  const p = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return ROSTER_FAILURE_PATHS.includes(p) && asksLeftChildren(role, false);
}
