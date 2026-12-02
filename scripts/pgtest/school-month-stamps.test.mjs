// The school's month is Hanoi's, not UTC's (KNOWN_ISSUES A40, Project Aurelia checkpoint 9).
// Between 00:00 and 07:00 Hanoi on the 1st, `new Date().toISOString().slice(0, 7)` names LAST month: the
// participation points were stamped into the wrong month's board, and a class change asked calculate-tuition
// to refresh last month instead of this one. Every "this month" in src/ comes from monthKey() in src/lib/date.ts.
// Pure: reads the source and runs dayjs; no database.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const ROOT = new URL("../../", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
let pass = 0, fail = 0;
const ok = (name, cond, detail = "") => {
  if (cond) { pass++; console.log(`  PASS  ${name}`); }
  else { fail++; console.log(`  FAIL  ${name}${detail ? ` :: ${detail}` : ""}`); }
};
const read = (p) => readFileSync(join(ROOT, p), "utf8");

// 1. The helper's rule, with dayjs as the app configures it (Asia/Bangkok = Hanoi's offset, +07:00).
const dayjs = require("dayjs");
dayjs.extend(require("dayjs/plugin/utc"));
dayjs.extend(require("dayjs/plugin/timezone"));
dayjs.tz.setDefault("Asia/Bangkok");
const at = (iso) => dayjs(iso).tz().format("YYYY-MM");
ok("00:30 Hanoi on 1 Dec is December", at("2026-11-30T17:30:00Z") === "2026-12", at("2026-11-30T17:30:00Z"));
ok("06:59 Hanoi on 1 Dec is December", at("2026-11-30T23:59:00Z") === "2026-12");
ok("23:59 Hanoi on 30 Nov is November", at("2026-11-30T16:59:00Z") === "2026-11");
ok("the UTC slice would have said November", new Date("2026-11-30T17:30:00Z").toISOString().slice(0, 7) === "2026-11");
const date = read("src/lib/date.ts");
ok("monthKey formats in the default zone", /export function monthKey\(d = dayjs\(\)\) \{\s*return d\.tz\(\)\.format\("YYYY-MM"\);/.test(date));
ok("the default zone is Hanoi's offset", /dayjs\.tz\.setDefault\("Asia\/Bangkok"\)/.test(date));

// 2. The three places A40 named now use the helper.
const files = {
  "src/components/admin/ParticipationPoints.tsx": ["monthKey()", "todayKey()"],
  "src/components/admin/class/ClassSettings.tsx": ["monthKey()"],
  "src/components/admin/EnrollmentRateEditor.tsx": ["monthKey()"],
};
for (const [f, uses] of Object.entries(files)) {
  const s = read(f);
  ok(`${f}: imports the Hanoi helpers`, /from "@\/lib\/date"/.test(s));
  for (const u of uses) ok(`${f}: uses ${u}`, s.includes(u));
  ok(`${f}: no UTC month`, !/new Date\(\)\.toISOString\(\)\.slice\(0, ?7\)/.test(s));
  ok(`${f}: no device-zone month`, !/getTimezoneOffset\(\)[^;]*slice\(0, ?7\)/.test(s));
}
ok("participation points: no UTC day either", !/new Date\(\)\.toISOString\(\)\.split\('T'\)\[0\]/.test(read("src/components/admin/ParticipationPoints.tsx")));

// 3. No new "this month in UTC" anywhere in src/. The invoice adapter's two are fallbacks for a bill that
// came without its month (never a write of today's month); anything else must use monthKey().
const ALLOWED = { "src/lib/invoice/adapter.ts": 2 };
const found = {};
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(ts|tsx)$/.test(name)) {
      const n = (readFileSync(p, "utf8").match(/new Date\(\)\.toISOString\(\)\.slice\(0, ?7\)/g) ?? []).length;
      if (n) found[relative(ROOT, p).split("\\").join("/")] = n;
    }
  }
};
walk(join(ROOT, "src"));
ok("src/ stamps no other month in UTC", JSON.stringify(found) === JSON.stringify(ALLOWED), JSON.stringify(found));

// 4. The DAY too, in the screens that take money (C7-FIN, R10-FINANCE Minor 1). Both family payment dialogs
// pre-filled the receipt date with `new Date().toISOString().slice(0, 10)`: between 00:00 and 07:00 Hanoi that
// is yesterday (on the 1st, last month), and the payment's date is its cash and bank legs' date and the month
// Reports > Checks files the receipt under. Every "today" in a payment or finance file comes from todayKey()
// (or nowBangkok()) in src/lib/date.ts. A UTC day stamp is allowed only where it does not mean "today", each
// with its reason below.
const dayAt = (iso) => dayjs(iso).tz().format("YYYY-MM-DD");
ok("00:30 Hanoi on 1 Dec is 1 Dec (todayKey's rule)", dayAt("2026-11-30T17:30:00Z") === "2026-12-01", dayAt("2026-11-30T17:30:00Z"));
ok("  the UTC slice would have said 30 Nov (last month)", new Date("2026-11-30T17:30:00Z").toISOString().slice(0, 10) === "2026-11-30");
ok("todayKey formats today in the default zone", /export function todayKey\(\) \{\s*return dayjs\(\)\.tz\(\)\.format\("YYYY-MM-DD"\);/.test(date));

const UTC_DAY = /toISOString\(\)\.(?:slice|substring|substr)\(0, ?10\)|toISOString\(\)\.split\(\s*['"]T['"]\s*\)\[0\]/;
// A file is a payment or finance file by its name or its folder. The list is worked out from the tree, so a new
// finance file is covered the day it is added.
// C8 ADM (R11-FINANCE Minor 5): enrolment files too ("enrol" in the name: Enrollment..., Enrol..., EnrolmentSection).
// An enrolment's start and end dates decide bills: calculate-tuition bills a lesson inside the enrolment, and
// monthRoster puts a child in a month by them. EnrollmentManager (new enrolment, end an enrolment) and
// EnrollmentRequestsManager (approve a request) wrote the UTC day, through the money guard, and were not scanned.
const FINANCE_NAME = /(payment|payroll|tuition|financ|invoice|ledger|expendit|discount|refund|settle|reconcil|money|payhistory|payrate|closemonth|sibling|receipt|statement|bill|quickpay|checkproblems|enrol)/i;
const FINANCE_DIRS = ["src/components/admin/finance/", "src/components/admin/payroll/", "src/components/admin/discount/", "src/components/admin/reports/", "src/components/admin/invoice/", "src/lib/finance/"];
const isFinance = (rel) => FINANCE_NAME.test(rel.split("/").pop()) || FINANCE_DIRS.some((d) => rel.startsWith(d));
/** The UTC day stamps that do not mean "today", by file: the line's text and why it stays. */
const DAY_ALLOWED = {
  "src/lib/finance/monthRoster.ts": [
    { line: "const monthEnd = new Date(Date.UTC(year, monthNumber, 0)).toISOString().slice(0, 10);", why: "the last day of a NAMED month, built with Date.UTC and read back in UTC: no clock, no zone" },
  ],
  "src/lib/payHistory.ts": [
    { line: "return d.toISOString().slice(0, 10);", why: "addDays: arithmetic on a YYYY-MM-DD string done in UTC on purpose (no offset creeps in); a registered Deno mirror pair, kept byte-identical" },
  ],
};
const financeFiles = [];
const dayFound = {};
const walkDays = (dir) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) { walkDays(p); continue; }
    if (!/\.(ts|tsx)$/.test(name)) continue;
    const rel = relative(ROOT, p).split("\\").join("/");
    if (!isFinance(rel)) continue;
    financeFiles.push(rel);
    const lines = readFileSync(p, "utf8").split(/\r?\n/).filter((l) => UTC_DAY.test(l)).map((l) => l.trim());
    if (lines.length) dayFound[rel] = lines;
  }
};
walkDays(join(ROOT, "src"));
ok("the scan reads the finance tree (not nothing)", financeFiles.length >= 60
  && ["src/components/admin/SmartFamilyPaymentModal.tsx", "src/components/admin/BatchFamilyPaymentModal.tsx", "src/components/admin/discount/AssignDiscountModal.tsx", "src/lib/finance/paymentChecks.ts"].every((f) => financeFiles.includes(f)),
  `${financeFiles.length} files`);
const unexplained = Object.entries(dayFound).flatMap(([f, lines]) =>
  lines.filter((l) => !(DAY_ALLOWED[f] ?? []).some((a) => a.line === l)).map((l) => `${f}: ${l}`));
ok("no payment or finance file stamps a UTC day as today", unexplained.length === 0, unexplained.join(" | "));
const stale = Object.entries(DAY_ALLOWED).flatMap(([f, list]) => list.filter((a) => !(dayFound[f] ?? []).includes(a.line)).map((a) => `${f}: ${a.line}`));
ok("  every allowed UTC day is still there and still has its reason (the allow-list cannot go stale)", stale.length === 0
  && Object.values(DAY_ALLOWED).flat().every((a) => a.why.length > 20), stale.join(" | "));
// C8 (R11-FINANCE Minor 5): the scan above picks files by NAME and folder, so it missed enrolment dates written in UTC
// through the money guard (EnrollmentManager, EnrollmentRequestsManager): an enrolment started or ended "today" between
// 00:00 and 07:00 Hanoi is dated yesterday, which bills yesterday's lesson (a lesson with no mark is billed) and, on the
// 1st, puts the child in last month's roster (monthRoster.ts). So EVERY file in src/ is read too, for a UTC day on a line
// that writes a date that decides money (start_date, end_date, effective_*, occurred_at / occurredAt, due_date,
// paid_at), or anywhere in a file that writes through the money guard (money.run).
const MONEY_DATE = /\b(start_date|end_date|effective_from|effective_to|effective_date|occurred_at|occurredAt|due_date|paid_at)\b/;
/**
 * UTC money dates found in other portals' files and routed to their owner by the lead, each listed by its exact line
 * until it is fixed. Never add to this list: fix the line.
 *
 * C9-FIN (R12-FINANCE Minor 8): EMPTY. R11's three enrolment lines (EnrollmentManager x2, EnrollmentRequestsManager)
 * were fixed by C8 ADM (34cb585b, now on main) and are no longer exempt: a revert or a bad merge that brings one back
 * exactly fails the money-date check below. An entry whose line no file contains fails too (the list cannot go stale).
 */
const ROUTED = {};
const moneyDateFound = [];
let scannedAll = 0;
const walkAll = (dir) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) { walkAll(p); continue; }
    if (!/\.(ts|tsx)$/.test(name)) continue;
    scannedAll += 1;
    const rel = relative(ROOT, p).split("\\").join("/");
    const text = readFileSync(p, "utf8");
    const viaMoneyGuard = /\bmoney\.run\b/.test(text);
    for (const raw of text.split(/\r?\n/)) {
      const l = raw.trim();
      if (UTC_DAY.test(l) && (viaMoneyGuard || MONEY_DATE.test(l))) moneyDateFound.push({ rel, line: l });
    }
  }
};
walkAll(join(ROOT, "src"));
const moneyDateUnexplained = moneyDateFound.filter(({ rel, line }) =>
  !(DAY_ALLOWED[rel] ?? []).some((a) => a.line === line) && !(ROUTED[rel] ?? []).includes(line));
ok("no file in src/ writes a money date (enrolment start or end, effective-from, receipt date) as the UTC day",
  scannedAll > financeFiles.length && moneyDateUnexplained.length === 0, moneyDateUnexplained.map(({ rel, line }) => `${rel}: ${line}`).join(" | "));
// C9-FIN (R12-FINANCE Minor 8): a ROUTED line no file contains any more is stale and fails, so a fixed line is taken
// off the list in the same change and can never come back exempt.
const routedStale = Object.entries(ROUTED).flatMap(([rel, lines]) =>
  lines.filter((line) => !moneyDateFound.some((f) => f.rel === rel && f.line === line)).map((line) => `${rel}: ${line}`));
ok("  every routed UTC money date is still in its file (a fixed one is taken off the list)", routedStale.length === 0, routedStale.join(" | "));
ok("  R11's three enrolment lines are fixed and no longer exempt (R12 Minor 8)",
  Object.keys(ROUTED).length === 0
    && !moneyDateFound.some(({ rel }) => rel === "src/components/admin/EnrollmentManager.tsx" || rel === "src/components/admin/EnrollmentRequestsManager.tsx"));
ok("  the money-date rule catches an enrolment start, an end through money.run and a receipt date",
  ['start_date: new Date().toISOString().split("T")[0],', "occurredAt: new Date().toISOString().slice(0, 10)"].every((t) => UTC_DAY.test(t) && MONEY_DATE.test(t))
    && !MONEY_DATE.test("const startDate = todayKey();"));

// The rule finds what it is meant to find (a check that could never fail proves nothing).
ok("  the pattern catches each UTC day form", ["new Date().toISOString().slice(0, 10)", "d.toISOString().slice(0,10)", "x.toISOString().split('T')[0]", 'x.toISOString().split("T")[0]', "x.toISOString().substring(0, 10)"].every((t) => UTC_DAY.test(t))
  && !UTC_DAY.test("todayKey()") && !UTC_DAY.test("new Date().toISOString().slice(0, 7)"));

// The enrolment files are in the scan, and their three dates are Hanoi's day (C8 ADM, R11-FINANCE Minor 5).
{
  const enrolFiles = ["src/components/admin/EnrollmentManager.tsx", "src/components/admin/EnrollmentRequestsManager.tsx",
    "src/components/admin/EnrollStudentDialog.tsx", "src/components/admin/ModifyEnrollmentModal.tsx", "src/components/admin/class/ClassEnrollments.tsx"];
  ok("the scan reads the enrolment files", enrolFiles.every((f) => financeFiles.includes(f)), enrolFiles.filter((f) => !financeFiles.includes(f)).join(", "));
  const manager = read("src/components/admin/EnrollmentManager.tsx");
  const requests = read("src/components/admin/EnrollmentRequestsManager.tsx");
  const importsToday = (s) => /import \{[^}]*\btodayKey\b[^}]*\} from "@\/lib\/date"/.test(s);
  ok("  a new enrolment with no date picked starts on Hanoi's day", importsToday(manager) && /start_date: startDate \|\| todayKey\(\),/.test(manager));
  ok("  ending an enrolment ends it on Hanoi's day (through the money guard, as before)", /op: "end",\s*(\/\/[^\n]*\n\s*)*args: \{ student_id: row\.student_id, class_id: row\.class_id, end_date: todayKey\(\) \}/.test(manager));
  ok("  approving a request starts the enrolment on Hanoi's day (through the money guard, as before)",
    importsToday(requests) && /op: "enroll",\s*(\/\/[^\n]*\n\s*)*args: \{ student_id: studentId, class_id: classId, start_date: todayKey\(\) \}/.test(requests));
}

for (const f of ["src/components/admin/SmartFamilyPaymentModal.tsx", "src/components/admin/BatchFamilyPaymentModal.tsx"]) {
  const s = read(f);
  ok(`${f.split("/").pop()}: the receipt date starts as todayKey() and is moved on when opened on a later day`,
    /import \{[^}]*\btodayKey\b[^}]*\} from "@\/lib\/date"/.test(s) && /const dateDefault = useRef\(todayKey\(\)\);/.test(s)
      && /occurredAt: dateDefault\.current,/.test(s) && /occurredAt === was \? \{ \.\.\.prev, occurredAt: today \} : prev/.test(s));
  ok("  and still sends the date as the field shows it (the payload is unchanged)", /occurredAt: new Date\((formData|sharedSettings)\.occurredAt\)\.toISOString\(\),/.test(s));
}

console.log(`\nschool-month-stamps: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
