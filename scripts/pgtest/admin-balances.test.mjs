// The admin home's "Balances to check" (KNOWN_ISSUES A15): the server's answer, shown as given.
//
// src/lib/adminBalances.ts maps public.admin_balances_to_check() (migration 20261130110000) to rows: the server's
// amount untouched, its order kept, a broken answer a FAILED read (never "none"), each row opening the exact record
// (a family's page, or a child's profile on its Tuition tab). src/components/admin/home/leadException.ts picks the
// home's "Start here" row: the first verified decision in the list's order, never one a pending read could outrank.
// Both files import nothing, so they are loaded with Node's own type stripping (esbuild when that is missing).
// Pure: no database, no browser.
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import * as nodeModule from "node:module";
import { dirname, join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const dir = mkdtempSync(join(tmpdir(), "admin-balances-"));

async function load(rel) {
  const src = readFileSync(resolve(repo, rel), "utf8");
  let js;
  if (typeof nodeModule.stripTypeScriptTypes === "function") js = nodeModule.stripTypeScriptTypes(src);
  else js = (await (await import("esbuild")).transform(src, { loader: "ts", format: "esm" })).code;
  const file = join(dir, rel.replace(/[\\/]/g, "_").replace(/\.ts$/, ".mjs"));
  writeFileSync(file, js);
  return import(pathToFileURL(file).href);
}

const B = await load("src/lib/adminBalances.ts");
const L = await load("src/components/admin/home/leadException.ts");

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => { const g = JSON.stringify(got), w = JSON.stringify(want); ok(n, g === w, g === w ? "" : `got ${g}, want ${w}`); };

// ---- the mapping ------------------------------------------------------------------------------------------------
const FAM = "11111111-1111-4111-8111-111111111111";
const KID = "22222222-2222-4222-8222-222222222222";
const answer = [
  { family_id: FAM, student_id: null, display_name: "Gia đình Hoàng", child_names: "Hoàng An, Hoàng Bình", payable_vnd: 4200000, months_unpaid: 3, oldest_unpaid_month: "2026-02" },
  { family_id: null, student_id: KID, display_name: "Nguyễn Hoàng Phương Thảo Nguyên", child_names: "Nguyễn Hoàng Phương Thảo Nguyên", payable_vnd: "1350000.50", months_unpaid: 1, oldest_unpaid_month: "2026-10" },
];
const m = B.mapBalanceRows(answer);
eq("two rows, in the server's order", m.rows.map((r) => r.name), ["Gia đình Hoàng", "Nguyễn Hoàng Phương Thảo Nguyên"]);
eq("a family opens its own page", m.rows[0].link, `/families/${FAM}`);
eq("a child with no family opens its profile on the Tuition tab", m.rows[1].link, `/students/${KID}?tab=tuition`);
eq("the amount is exactly as returned (number)", m.rows[0].amount, 4200000);
eq("the amount is exactly as returned (numeric string: not rounded, not added to)", m.rows[1].amount, "1350000.50");
eq("a family keeps the owing children as returned", m.rows[0].owingChildren, "Hoàng An, Hoàng Bình");
eq("a child does not repeat its own name as 'children'", m.rows[1].owingChildren, null);
eq("kinds", m.rows.map((r) => r.kind), ["family", "child"]);
eq("months and oldest month carried", [m.rows[0].monthsUnpaid, m.rows[0].oldestUnpaidMonth], [3, "2026-02"]);
ok("a short answer is not called cut", m.mayBeCut === false && m.unreadable === 0);

const empty = B.mapBalanceRows([]);
ok("an empty list is 'no balances to check' (rows: none), not a failure", empty.rows.length === 0 && !empty.mayBeCut && empty.unreadable === 0);

let threw = 0;
for (const bad of [null, undefined, {}, "x", 5]) { try { B.mapBalanceRows(bad); } catch { threw++; } }
ok("an answer that is not a list is a FAILED read (it throws), never 'none'", threw === 5, `${threw}/5`);

const odd = B.mapBalanceRows([
  { family_id: null, student_id: null, display_name: "Nobody", payable_vnd: 1 },
  { family_id: FAM, display_name: "", payable_vnd: 1 },
  { family_id: FAM, display_name: "No amount", payable_vnd: null },
  { family_id: FAM, display_name: "Not a number", payable_vnd: "abc" },
  null,
]);
ok("rows with no record, no name or no usable amount are counted as unreadable, never shown and never dropped quietly", odd.rows.length === 0 && odd.unreadable === 5, JSON.stringify(odd));

const many = B.mapBalanceRows(Array.from({ length: B.BALANCE_ROW_CAP }, (_, i) => ({ family_id: `f-${i}`, display_name: `F ${i}`, payable_vnd: 1000 })));
ok("an answer as long as PostgREST's row cap says it may be cut", many.mayBeCut === true && many.rows.length === B.BALANCE_ROW_CAP);

eq("an id is put in the address safely", B.balanceLink({ family_id: "a/b?c", student_id: null }), "/families/a%2Fb%3Fc");
eq("no id, no link", B.balanceLink({ family_id: null, student_id: null }), null);

// ---- the words ----------------------------------------------------------------------------------------------------
eq("month names", [B.monthName("2026-02"), B.monthName("2026-13"), B.monthName(null)], ["February 2026", null, null]);
eq("the period", B.owedPeriod("2026-11"), "owed from bills before November 2026");
eq("unpaid: several months", B.unpaidWords({ monthsUnpaid: 3, oldestUnpaidMonth: "2026-02" }), "Unpaid in 3 past months, the oldest February 2026");
eq("unpaid: one month", B.unpaidWords({ monthsUnpaid: 1, oldestUnpaidMonth: "2026-10" }), "Unpaid in 1 past month, October 2026");
eq("unpaid: nothing given, nothing said", B.unpaidWords({ monthsUnpaid: null, oldestUnpaidMonth: null }), null);
ok("the definition names the month, the payments and the siblings", /bills before November 2026/.test(B.balancesDefinition("2026-11")) && /payment recorded/.test(B.balancesDefinition("2026-11")) && /brother's or sister's credit/.test(B.balancesDefinition("2026-11")));
eq("actions", [B.balanceAction("family"), B.balanceAction("child")], ["Open the family", "Open the bills"]);
eq(
  "one spoken sentence per row, the visible verb last",
  B.balanceSentence(m.rows[0], "4.200.000 ₫", "2026-11"),
  "Gia đình Hoàng, unpaid, 4.200.000 ₫ owed from bills before November 2026, for the family, Unpaid in 3 past months, the oldest February 2026, Hoàng An, Hoàng Bình, Open the family",
);

// ---- the read -----------------------------------------------------------------------------------------------------
let asked = null;
const read = await B.readBalancesToCheck(async (fn) => { asked = fn; return { data: answer, error: null }; });
ok("reads the one function, with no arguments, and maps its answer", asked === "admin_balances_to_check" && read.rows.length === 2);
let failed = false;
try { await B.readBalancesToCheck(async () => ({ data: null, error: { message: "permission denied" } })); } catch { failed = true; }
ok("an error from the call is a failed read", failed);

// ---- the lead ------------------------------------------------------------------------------------------------------
const row = (id, count = 1, extra = {}) => ({ id, count, link: `/x/${id}`, ...extra });
const ready = (name, rows) => ({ name, status: "ready", rows });
const eligible = (r) => !!r.link && !r.muted && !r.pending && r.count !== null && r.count > 0;

eq("the biggest balance leads", L.chooseLead([ready("balances", [row("fam-big"), row("fam-small")]), ready("checks", [row("checks", 4)])], eligible), { state: "chosen", row: row("fam-big"), skipped: [] });
eq("no balance: the next verified item leads", L.chooseLead([ready("balances", []), ready("checks", [row("checks", 4)])], eligible).row?.id, "checks");
eq("a read still running above the first candidate holds the choice", L.chooseLead([{ name: "balances", status: "pending", rows: [] }, ready("checks", [row("checks", 4)])], eligible), { state: "pending" });
eq("a pending read BELOW the chosen one does not hold it", L.chooseLead([ready("balances", [row("fam")]), { name: "checks", status: "pending", rows: [] }], eligible).state, "chosen");
eq("a failed read is passed over and named", L.chooseLead([{ name: "balances to check", status: "failed", rows: [] }, ready("queues", [row("q-review", 2)])], eligible), { state: "chosen", row: row("q-review", 2), skipped: ["balances to check"] });
eq("muted, unknown and still-counting rows never lead", L.chooseLead([ready("checks", [row("a", null), row("b", 3, { muted: true }), row("c", 3, { pending: true }), row("d", 0)])], eligible), { state: "none", skipped: [] });
eq("a row without a record never leads", L.chooseLead([ready("x", [{ id: "nolink", count: 2 }])], eligible).state, "none");
eq("names joined", [L.joinNames(["a"]), L.joinNames(["a", "b"]), L.joinNames(["a", "b", "c"])], ["a", "a and b", "a, b and c"]);

// ---- the screen reads the server, not every bill --------------------------------------------------------------------
const alerts = readFileSync(resolve(repo, "src/components/admin/AdminAlerts.tsx"), "utf8");
ok("the home reads admin_balances_to_check through the wrapper", /readBalancesToCheck\(/.test(alerts) && /"admin_balances_to_check"|admin_balances_to_check/.test(alerts));
ok("the home no longer downloads every past bill to net balances itself", !/\.from\("invoices"\)\s*\.select\("student_id, month, total_amount, recorded_payment/.test(alerts) && !/netBalance|studentTotals/.test(alerts));
ok("no 'may be overdue' estimate is left on the home", !/May be overdue|may be overdue/.test(alerts));
ok("amounts reach the screen through Money", /<Money amount=\{/.test(alerts));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
