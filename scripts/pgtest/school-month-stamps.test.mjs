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

console.log(`\nschool-month-stamps: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
