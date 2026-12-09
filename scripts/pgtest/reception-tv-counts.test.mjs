// Reception TV wording and counts (owner, 9 Dec 2026): no "N seats left" unless 3 or fewer (as on
// hanoienglish.com), homework counted as one per lesson per enrolled child (much is done on paper),
// and news (e.g. "Sky 1's play") shown in the drop-off / pick-up playlists too.
import { transform } from "esbuild";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
let pass = 0, fail = 0;
const eq = (n, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  console.log(`  ${g === w ? "PASS" : "FAIL"}  ${n}${g === w ? "" : ` :: got ${g}, want ${w}`}`);
  g === w ? pass++ : fail++;
};
const tmp = mkdtempSync(join(tmpdir(), "reception-counts-"));
const out = join(tmp, "hw.mjs");
writeFileSync(out, (await transform(readFileSync(resolve(repo, "supabase/functions/_lib/reception-homework.ts"), "utf8"), { loader: "ts", format: "esm" })).code);
const { homeworkThisMonth } = await import(pathToFileURL(out).href);

const roster = new Map([["sky1", new Set(["a", "b", "c"])], ["mars", new Set(["d", "e"])]]);
eq("one per lesson per enrolled child", homeworkThisMonth([{ class_id: "sky1" }, { class_id: "sky1" }, { class_id: "mars" }], roster, 0), 8);
eq("never below what the app counted", homeworkThisMonth([{ class_id: "mars" }], roster, 11), 11);
eq("a class with nobody enrolled adds nothing", homeworkThisMonth([{ class_id: "gone" }, { class_id: null }], roster, 0), 0);

const feed = readFileSync(resolve(repo, "supabase/functions/reception-feed/index.ts"), "utf8");
eq("reception-feed uses it, over this month's lessons that were not canceled",
  /homework_this_month: homeworkThisMonth\(/.test(feed) && /from\("sessions"\)\.select\("class_id"\)\.gte\("date", t\.monthStart\)\.lte\("date", t\.today\)\.neq\("status", "Canceled"\)/.test(feed), true);

const app = readFileSync(resolve(repo, "public/reception-tv/app.js"), "utf8");
const courses = app.slice(app.indexOf("function courses("), app.indexOf("// ------------------------------------------------------------ albums"));
eq("no 'Còn N chỗ' / 'places left' for more than 3 seats", /"Còn " \+ left/.test(courses), false);
eq("more than 3 seats: how many children learn there", /children" \) \+ " already learning here"|already learning here/.test(courses), true);
eq("3 or fewer: 'Chỉ còn N chỗ!'", /left <= 3/.test(courses) && /Chỉ còn " \+ left/.test(courses), true);
const focus = app.slice(app.indexOf("function buildFocus("), app.indexOf("// ------------------------------------------------------------ lesson highlights"));
eq("drop-off / pick-up playlists include News & Events", /announcements\(notes\.slice\(0, 3\)\)/.test(focus), true);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
