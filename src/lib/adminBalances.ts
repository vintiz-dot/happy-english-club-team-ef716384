/**
 * The admin home's "Balances to check", as the SERVER works them out (KNOWN_ISSUES A15, owner 29 Nov 2026).
 *
 * `public.admin_balances_to_check()` (supabase/migrations/20261130110000_admin_balances_to_check.sql, live since
 * 30 Nov 2026) answers one row per family, and per child with no family, whose balance is above 0:
 *   payable_vnd          the closing balance of each child's LATEST bill of a month before this one (Hanoi), from the
 *                        trigger-kept carry columns (carry_out_debt - carry_out_credit, i.e. the bill's total plus the
 *                        debt carried in, less the credit carried in and the payment recorded on it), summed over the
 *                        family's children, so a brother's or sister's credit is counted against a debt
 *   months_unpaid        the past months whose OWN bill closed with something unpaid, for the child with the most
 *   oldest_unpaid_month  the earliest such month ("YYYY-MM") among them
 *   child_names          the family's children whose own balance is above 0 ("A, B", by name); a child's own name
 *   display_name         the family's name, or the child's full name
 * ordered by payable_vnd, largest first. Admin only (anyone else gets no rows); STABLE: it reads, it never writes.
 *
 * It replaced the browser downloading every past bill and every family and netting them itself, which ignored the
 * carried balances, so a family in credit could read as overdue. Nothing here adds, nets, rounds or re-orders an
 * amount: rows are shown in the server's order with its figure, through `Money`.
 *
 * C2 (R5 Major H1): `months_unpaid` and `oldest_unpaid_month` are NOT shown. They count months that CLOSED unpaid,
 * not months still unpaid: a family that paid October 2025 late, in November 2025, and owes only October 2026 would
 * read "the oldest October 2025", and a family that always pays a month late "12 past months". On the home's lead row
 * that is a wrong accusation. They stay in the mapping (the answer is the answer) until the function returns months
 * still unpaid (the SQL proposed in docs/project-aurelia/status/C2-ADM.md); the screen says only the payable amount,
 * who owes it, and what the amount means.
 *
 * Pure: imports nothing (scripts/pgtest/admin-balances.test.mjs loads it with Node's type stripping). The rpc call
 * itself is passed in by the caller (`readBalancesToCheck`), so this file never touches the client.
 */

/** One row exactly as the function returns it (PostgREST may send `numeric` as a number or as a string). */
export interface BalanceToCheckRow {
  family_id: string | null;
  student_id: string | null;
  display_name: string | null;
  child_names: string | null;
  payable_vnd: number | string | null;
  months_unpaid: number | string | null;
  oldest_unpaid_month: string | null;
}

/** One balance, ready for the screen: the server's values, a name, and the exact record it opens. */
export interface BalanceToCheck {
  /** stable React key */
  key: string;
  /** a family (netted over its children) or one child with no family */
  kind: "family" | "child";
  /** the family id or the student id */
  id: string;
  /** the family's name or the child's full name, as returned (never cut) */
  name: string;
  /** for a family: its children whose own balance is above 0, exactly as returned; null for a child */
  owingChildren: string | null;
  /** payable_vnd as returned, for `Money` (which formats it with src/lib/money.ts): never added to or rounded here */
  amount: number | string;
  /** months that closed unpaid (see above); null when the answer gave none. Carried, never shown (H1). */
  monthsUnpaid: number | null;
  /** "YYYY-MM", or null. Carried, never shown (H1). */
  oldestUnpaidMonth: string | null;
  /** the record the row opens: the family's page, or the child's profile on its Tuition tab */
  link: string;
}

export interface BalancesToCheck {
  rows: BalanceToCheck[];
  /**
   * The answer holds as many rows as PostgREST hands out in one response (its default cap), so there may be more
   * than shown. Said on screen; never presented as the whole list.
   */
  mayBeCut: boolean;
  /** rows the answer gave that could not be shown (no id, no name, no usable amount): counted, never dropped quietly */
  unreadable: number;
}

/** PostgREST's default `max-rows`: an answer this long may have been cut. */
export const BALANCE_ROW_CAP = 1000;

/**
 * The record a row opens. A family's page shows this same balance (it reads the same function, C2 H2) and opens each
 * owing child's bills; a child with no family opens on its Tuition tab.
 */
export function balanceLink(row: { family_id: string | null; student_id: string | null }): string | null {
  if (row.family_id) return `/families/${encodeURIComponent(row.family_id)}`;
  if (row.student_id) return `/students/${encodeURIComponent(row.student_id)}?tab=tuition`;
  return null;
}

/** The verb beside the row: what following its link does. */
export function balanceAction(kind: BalanceToCheck["kind"]): string {
  return kind === "family" ? "Open the family" : "Open the bills";
}

const text = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);

/** A count the answer gave (an integer column; tolerate it as a numeric string), or null. */
function countOf(v: unknown): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : null;
}

/** The amount as returned, when it is a usable number (or numeric string); null otherwise. Not changed. */
function amountOf(v: unknown): number | string | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string" && v.trim() && Number.isFinite(Number(v))) return v.trim();
  return null;
}

/** "YYYY-MM" kept only when it is one. */
function monthOf(v: unknown): string | null {
  const s = text(v);
  return s && /^\d{4}-(0[1-9]|1[0-2])$/.test(s) ? s : null;
}

/**
 * The function's answer, mapped row by row in the order it came. Throws when the answer is not a list at all, so a
 * broken answer is a FAILED read on screen, never "no balances to check".
 */
export function mapBalanceRows(data: unknown): BalancesToCheck {
  if (!Array.isArray(data)) throw new Error("admin_balances_to_check answered with something that is not a list");
  const rows: BalanceToCheck[] = [];
  let unreadable = 0;
  for (const raw of data) {
    const r = (raw && typeof raw === "object" ? raw : {}) as Partial<BalanceToCheckRow>;
    const familyId = text(r.family_id);
    const studentId = text(r.student_id);
    const name = text(r.display_name);
    const amount = amountOf(r.payable_vnd);
    const link = balanceLink({ family_id: familyId, student_id: studentId });
    if (!name || amount === null || !link) {
      unreadable++;
      continue;
    }
    const kind: BalanceToCheck["kind"] = familyId ? "family" : "child";
    rows.push({
      key: `${kind}-${familyId ?? studentId}`,
      kind,
      id: (familyId ?? studentId) as string,
      name,
      owingChildren: kind === "family" ? text(r.child_names) : null,
      amount,
      monthsUnpaid: countOf(r.months_unpaid),
      oldestUnpaidMonth: monthOf(r.oldest_unpaid_month),
      link,
    });
  }
  return { rows, mayBeCut: data.length >= BALANCE_ROW_CAP, unreadable };
}

/** The rpc, as the caller's client makes it. Narrow on purpose: one function name, no arguments. */
export type BalancesRpc = (fn: "admin_balances_to_check") => PromiseLike<{ data: unknown; error: unknown }>;

/**
 * Reads the balances as the signed-in admin through the caller's client (RLS and the function's own admin check stay
 * the boundary) and maps them. A failed call throws its error, so react-query reports a failed read.
 */
export async function readBalancesToCheck(call: BalancesRpc): Promise<BalancesToCheck> {
  const { data, error } = await call("admin_balances_to_check");
  if (error) throw error;
  return mapBalanceRows(data);
}

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** "2026-02" -> "February 2026"; anything else -> null. */
export function monthName(ym: string | null | undefined): string | null {
  const m = typeof ym === "string" ? /^(\d{4})-(0[1-9]|1[0-2])$/.exec(ym) : null;
  return m ? `${MONTHS[Number(m[2]) - 1]} ${m[1]}` : null;
}

/** The words before the month: "owed from bills before" (the month itself is `monthName`, kept on one line). */
export const OWED_BEFORE = "owed from bills before";

/** The period every amount covers, in words: "owed from bills before November 2026". */
export function owedPeriod(thisMonth: string): string {
  const name = monthName(thisMonth);
  return name ? `${OWED_BEFORE} ${name}` : "owed from past months' bills";
}

/** For a family, who owes it, labelled: "Owing: Hoàng An, Hoàng Bình". Null for a child (the name is the row's). */
export function owingWords(b: Pick<BalanceToCheck, "kind" | "owingChildren" | "name">): string | null {
  if (b.kind !== "family" || !b.owingChildren || b.owingChildren === b.name) return null;
  return `Owing: ${b.owingChildren}`;
}

/** The one line said beside the Money caption: "Bills before November 2026, after every payment and a sibling's credit." */
export function balancesDefinitionShort(thisMonth: string): string {
  const name = monthName(thisMonth);
  return `${name ? `Bills before ${name}` : "Past months' bills"}, after every payment and a sibling's credit.`;
}

/**
 * What every balance means, in full (behind "How this is worked out"). It says exactly what the server counts and
 * nothing it does not (C2 H1: no "since", no count of months). `thisMonth` is the Hanoi month ("YYYY-MM") the server
 * also counts from.
 */
export function balancesDefinition(thisMonth: string): string {
  const name = monthName(thisMonth);
  const before = name ? `bills before ${name}` : "past months' bills";
  const current = name ? `${name}'s` : "this month's";
  return `Worked out by the server from ${before}: what each family, or child without a family, still owed when its latest of those bills closed (that bill carries every earlier month's balance), after every payment recorded on those bills, with a brother's or sister's credit counted against a debt. ${current[0].toUpperCase()}${current.slice(1)} bills, and payments recorded on them, are not counted.`;
}

/**
 * The family's own row in the answer, for the family page (C2 H2), or why there is none:
 *   found   the row, as the home shows it
 *   none    no row: nothing owed from those bills (or in credit), unless the answer may have stopped short
 *           (`mayBeCut`, the server's row cap) or held rows that could not be read (`unreadable`), each said apart
 */
export type FamilyBalance =
  | { state: "found"; balance: BalanceToCheck }
  | { state: "none"; mayBeCut: boolean; unreadable: number };

export function familyBalanceOf(data: BalancesToCheck, familyId: string): FamilyBalance {
  const balance = data.rows.find((r) => r.kind === "family" && r.id === familyId);
  return balance ? { state: "found", balance } : { state: "none", mayBeCut: data.mayBeCut, unreadable: data.unreadable };
}

/**
 * Which of the family's children are named in the answer's `child_names` ("A, B", the server's own join with ", "),
 * by exact full name, in the family's order. Nothing is priced: it only finds the child to link to its bills.
 */
export function owingMembers<T extends { id: string; full_name: string | null }>(owingChildren: string | null, members: T[]): T[] {
  if (!owingChildren) return [];
  const list = `, ${owingChildren}, `;
  return members.filter((m) => {
    const name = typeof m.full_name === "string" ? m.full_name.trim() : "";
    return name !== "" && list.includes(`, ${name}, `);
  });
}

/**
 * The row's one accessible name, the same values the row shows: "<name>, balance to check, <amount> owed from bills
 * before November 2026, for the family, Owing: <children>, <action>". The amount arrives already formatted (the
 * caller's `formatVND`), so this file stays free of imports.
 */
export function balanceSentence(b: BalanceToCheck, amountText: string, thisMonth: string): string {
  return [
    b.name,
    "balance to check",
    `${amountText} ${owedPeriod(thisMonth)}${b.kind === "family" ? ", for the family" : ""}`,
    owingWords(b) ?? "",
    balanceAction(b.kind),
  ]
    .filter(Boolean)
    .join(", ");
}
