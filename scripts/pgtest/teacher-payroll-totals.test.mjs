// The teacher's own payroll page, the admin's view of one teacher and the TA
// drawer read calculate-payroll through src/lib/teacherPayrollView.ts. A total
// the function did not send must stay "figure unavailable" (AGENTS.md), never
// a believable 0 (KNOWN_ISSUES A38, fixed in round C4). Drives the real module.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { transform } from "esbuild";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");

// teacherPayrollView imports ./payrollSessions (which imports nothing): put both side by side in tmp.
const sessionsTmp = resolve(tmpdir(), `payrollSessions.totals.${process.pid}.mjs`);
writeFileSync(
  sessionsTmp,
  (await transform(readFileSync(resolve(repo, "src/lib/payrollSessions.ts"), "utf8"), { loader: "ts", format: "esm" })).code,
);
const viewSrc = readFileSync(resolve(repo, "src/lib/teacherPayrollView.ts"), "utf8")
  .replace('from "./payrollSessions"', `from ${JSON.stringify(pathToFileURL(sessionsTmp).href)}`);
const viewTmp = resolve(tmpdir(), `teacherPayrollView.totals.${process.pid}.mjs`);
writeFileSync(viewTmp, (await transform(viewSrc, { loader: "ts", format: "esm" })).code);
const { teacherPayrollView } = await import(pathToFileURL(viewTmp).href);

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, got === want, got === want ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

const row = (over = {}) => ({
  teacherId: "t1",
  payRateType: "hourly",
  hourlyRate: 200000,
  sessionsCountActual: 2,
  sessionsCountProjected: 3,
  totalAmountActual: 400000,
  totalAmountProjected: 600000,
  totalHoursActual: 2,
  sessionDetailsProjected: [],
  ...over,
});
const view = (r, extra = {}) => teacherPayrollView({ payrollData: [r], ...extra }, "t1");

// 1. Both totals sent: the figures are the function's.
{
  const v = view(row());
  eq("sent: earned is the function's", v.earned, 400000);
  eq("sent: still to come", v.stillToCome, 200000);
  eq("sent: projected total", v.projectedTotal, 600000);
}

// 2. The held total missing: unavailable, and so is the projected total built on it.
{
  const v = view(row({ totalAmountActual: undefined }));
  eq("held total missing: earned is null, not 0", v.earned, null);
  eq("held total missing: still to come is null", v.stillToCome, null);
  eq("held total missing: projected total is null", v.projectedTotal, null);
}

// 3. The projected total missing: earned stands, the projection is unavailable.
{
  const v = view(row({ totalAmountProjected: null }));
  eq("projected missing: earned stands", v.earned, 400000);
  eq("projected missing: still to come is null", v.stillToCome, null);
  eq("projected missing: projected total is null", v.projectedTotal, null);
}

// 4. A real 0 (no lessons held yet) is still 0.
{
  const v = view(row({ totalAmountActual: 0, totalAmountProjected: 0, sessionsCountActual: 0, sessionsCountProjected: 0 }));
  eq("a real 0 stays 0", v.earned, 0);
  eq("a real 0 projected stays 0", v.projectedTotal, 0);
}

// 5. No row for this person (the function answered): no lessons, 0 as before.
{
  const v = teacherPayrollView({ payrollData: [] }, "t1");
  eq("no row: not found", v.found, false);
  eq("no row: earned 0", v.earned, 0);
}

// 6. A closed month: still-to-come is set against the live amount, as before.
{
  const v = view(row({ totalAmountActual: 380000, live: { totalAmountActual: 400000, sessionsCountActual: 2 } }), { locked: true });
  eq("closed: earned is the frozen figure", v.earned, 380000);
  eq("closed: still to come against live", v.stillToCome, 200000);
  eq("closed: projected total", v.projectedTotal, 580000);
}

// 7. The screens that print these totals never fall back to 0 for a missing one (R7-TEACHER N1: the teacher
//    home's "Projected" still did after A38). A source check: each reads the null and says "unavailable".
for (const rel of ["src/pages/TeacherDashboard.tsx", "src/pages/TeacherPayroll.tsx",
  "src/components/admin/teacher/TeacherProfilePayroll.tsx", "src/components/admin/ta/TAProfileDrawer.tsx"]) {
  const src = readFileSync(resolve(repo, rel), "utf8");
  const zeroFallback = /\b(earned|projectedTotal|stillToCome)\s*(\?\?|\|\|)\s*0\b/.exec(src);
  ok(`${rel}: no 0 fallback for a payroll total`, !zeroFallback, zeroFallback ? zeroFallback[0] : "");
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
