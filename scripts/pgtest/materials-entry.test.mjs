// Teaching materials entry (src/lib/materialsEntry.ts): which class the page opens on. Made-up ids only.
import { build } from "esbuild";
import { mkdtempSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const out = await build({ entryPoints: [resolve(repo, "src/lib/materialsEntry.ts")], bundle: true, write: false, format: "esm", platform: "neutral", logLevel: "silent" });
const file = join(mkdtempSync(join(tmpdir(), "materials-entry-")), "module.mjs");
writeFileSync(file, out.outputFiles[0].text);
const M = await import(pathToFileURL(file).href);

let pass = 0, fail = 0;
const eq = (n, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : ` :: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`);
  ok ? pass++ : fail++;
};
const T = (h, m = 0) => h * 60 + m;
const L = (class_id, s, e, status = "scheduled") => ({ class_id, start_time: s, end_time: e, status });
const base = { urlClassId: null, classIds: ["a", "b", "c"], lessons: [], nowMinutes: T(10), lastClassId: null };
const pick = (o) => M.pickMaterialsClass({ ...base, ...o });

console.log("1. the address wins when the class is the person's");
eq("class in the address", pick({ urlClassId: "b", lessons: [L("a", "09:00", "11:00")] }), { classId: "b", why: "address" });
eq("a class that is not theirs is ignored", pick({ urlClassId: "zzz", lessons: [L("a", "09:00:00", "11:00:00")] }), { classId: "a", why: "now" });

console.log("2. the lesson on now, else the next one today");
eq("on now", pick({ lessons: [L("a", "08:00", "09:30"), L("b", "09:30", "11:00")] }), { classId: "b", why: "now" });
eq("the end minute is not 'on now'", pick({ nowMinutes: T(11), lessons: [L("b", "09:30", "11:00"), L("c", "14:00", "15:30")] }), { classId: "c", why: "next" });
eq("next is the earliest still to come", pick({ lessons: [L("c", "16:00", "17:00"), L("b", "14:00", "15:00")] }), { classId: "b", why: "next" });
eq("a cancelled lesson never counts", pick({ lessons: [L("a", "09:00", "11:00", "cancelled"), L("b", "14:00", "15:00")] }), { classId: "b", why: "next" });
eq("a lesson of a class the person cannot pick is skipped", pick({ lessons: [L("x", "09:00", "11:00")] }), { classId: null, why: "none" });
eq("lessons already over fall through", pick({ nowMinutes: T(18), lessons: [L("a", "09:00", "11:00")], lastClassId: "c" }), { classId: "c", why: "last" });

console.log("3. last used, then the only class, then none");
eq("last used", pick({ lastClassId: "c" }), { classId: "c", why: "last" });
eq("last used that is no longer theirs is ignored", pick({ lastClassId: "gone" }), { classId: null, why: "none" });
eq("the only class", pick({ classIds: ["only"] }), { classId: "only", why: "only" });
eq("several classes and nothing else: none", pick({}), { classId: null, why: "none" });
eq("no classes: none", pick({ classIds: [] }), { classId: null, why: "none" });

console.log("4. views");
eq("default is decks", M.readMaterialsView(null), "decks");
eq("old 'present' is the class book", M.readMaterialsView("present"), "book");
eq("book", M.readMaterialsView("book"), "book");
eq("manage", M.readMaterialsView("manage"), "manage");
eq("junk is decks", M.readMaterialsView("x"), "decks");

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
