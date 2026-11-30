// C1 AUTH-HOME: the admin home with the server's "Balances to check" (public.admin_balances_to_check(), migration
// 20261130110000) over the made-up school of adminWorld.ts. Made-up names and amounts only.
//
//   c1-admin-home   &balances=rows|none|failed|cut|odd|loading   (default rows)
//                     rows     three balances, largest first: a family of two owing children, a family, a child with
//                              no family (the biggest leads as "Start here")
//                     none     the answer is empty: "No balances to check" in Money; Reports > Checks leads
//                     failed   the call is refused (42501): an ErrorState with Retry, never "no balances"
//                     cut      1,000 rows, PostgREST's cap: the list says it may stop short
//                     odd      one row with no name among good ones: "1 balance could not be shown"
//                     loading  the call is never answered: the list's skeleton and the Start here skeleton
//                   &problems=0   Reports > Checks finds nothing (with balances=none the review queue leads)
//                   &state=ok|error|empty|loading as on every screen (error fails every read, the rpc included)
//
//   c2-family-balance   C2 ADM (R5 Major H2): /families/fam-2, the family "Open the family" lands on, over the same world and
//                       the same rpc: its "Balance" section shows 4.200.000 ₫ from bills before this month, "Owing: <the
//                       long-named child>", "Open <child>'s bills" and "As read at HH:MM". &balances=none: "No balance to
//                       check"; &balances=failed: "The family's balance could not be read" with Try again; &balances=cut
//                       (fam-2 is not among the 1,000 made-up rows): "the list may be incomplete".
//
// Registration (lead, preview/visual-ux/screens/index.ts): import { C1_AUTH_HOME_SCREENS } from "./c1authhome";
// and spread it into SCREENS. The rpc must also be in schema.generated.ts (rerun build-schema.mjs), or the fake
// client answers "unknown rpc" (PGRST202) and every variant shows the failed state.
import { STUDENTS } from "../adminFixtures";
import { hanoiMonth, param } from "../helpers";
import { ADMIN_SCREENS } from "./admin";
import { LONG } from "./adminWorld";
import type { DbPart, ScreenDef } from "./types";

const ADMIN = "Cô Nguyễn Thị Lan (admin)";

/** The Hanoi month n months before this one, "YYYY-MM". */
const monthsAgo = (n: number): string => {
  const [y, m] = hanoiMonth().split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 - n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};

/** Rows shaped exactly as the function returns them (RETURNS TABLE of the migration), in its order. */
function balanceRows(): any[] {
  return [
    // a family: the sum of its children's closing balances; child_names lists the children who owe
    { family_id: "fam-2", student_id: null, display_name: "Gia đình Hoàng", child_names: LONG.full_name, payable_vnd: 4_200_000, months_unpaid: 3, oldest_unpaid_month: monthsAgo(3) },
    // a child with no family: its own name twice, as the function sends it
    { family_id: null, student_id: STUDENTS.quan.id, display_name: STUDENTS.quan.full_name, child_names: STUDENTS.quan.full_name, payable_vnd: 1_350_000, months_unpaid: 1, oldest_unpaid_month: monthsAgo(1) },
    // a family of two where one child's credit is already netted against the other's debt (only the owing child is named)
    { family_id: "fam-1", student_id: null, display_name: "Nguyễn family", child_names: STUDENTS.my.full_name, payable_vnd: 850_000, months_unpaid: 2, oldest_unpaid_month: monthsAgo(2) },
  ];
}

function balancesAnswer(): any {
  const v = param("balances") ?? "rows";
  if (v === "none") return [];
  if (v === "failed") return { __error: { message: "permission denied for function admin_balances_to_check", code: "42501", details: null, hint: null } };
  if (v === "cut") {
    return Array.from({ length: 1000 }, (_, i) => ({
      family_id: `fam-made-up-${i + 1}`, student_id: null, display_name: `Made-up family ${i + 1}`, child_names: `Made-up child ${i + 1}`,
      payable_vnd: 2_000_000 - i * 1_000, months_unpaid: 1, oldest_unpaid_month: monthsAgo(1),
    }));
  }
  if (v === "odd") return [...balanceRows(), { family_id: "fam-ghost", student_id: null, display_name: null, child_names: null, payable_vnd: 100_000, months_unpaid: 1, oldest_unpaid_month: monthsAgo(1) }];
  return balanceRows();
}

/** The Reports screen's world (Reports > Checks problems, the pending-change tables), plus the balances rpc. */
function build(): DbPart {
  const base = ADMIN_SCREENS["admin-reports"].build();
  const loading = param("balances") === "loading";
  return {
    ...base,
    rpcs: { ...(base.rpcs ?? {}), admin_balances_to_check: () => balancesAnswer() },
    pause: [...(base.pause ?? []), ...(loading ? ["rpc:admin_balances_to_check"] : [])],
  };
}

export const C1_AUTH_HOME_SCREENS: Record<string, ScreenDef> = {
  "c1-admin-home": { role: "admin", path: "/admin", name: ADMIN, build },
  // C2 ADM: the family page with its balance (the home's "Open the family" target), same world and rpc.
  "c2-family-balance": { role: "admin", path: "/families/fam-2", name: ADMIN, build },
};
