// Reception TV, class time (owner, 30 Nov 2026): a lesson's clips are its
// class's own, then the other classes of the children coming today, then
// clips showing their brothers and sisters. Runs
// supabase/functions/_lib/reception-highlight-links.ts.
import { transform } from "esbuild";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const lib = readFileSync(resolve(here, "..", "..", "supabase", "functions", "_lib", "reception-highlight-links.ts"), "utf8");
const out = join(mkdtempSync(join(tmpdir(), "reception-links-")), "links.mjs");
writeFileSync(out, (await transform(lib, { loader: "ts", format: "esm" })).code);
const { highlightLinksForToday } = await import(pathToFileURL(out).href);

let pass = 0, fail = 0;
const eq = (n, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  console.log(`  ${g === w ? "PASS" : "FAIL"}  ${n}${g === w ? "" : ` :: got ${g}, want ${w}`}`);
  g === w ? pass++ : fail++;
};

// Monday (1). Ann is in Jupiter and Sky; her brother Ben is in Mars; Cat is in
// Jupiter on Wednesdays only, and her sister Dee is in Venus.
const enrollments = [
  { student_id: "ann", class_id: "jupiter", allowed_days: null },
  { student_id: "ann", class_id: "sky", allowed_days: [3] },
  { student_id: "ben", class_id: "mars", allowed_days: null },
  { student_id: "cat", class_id: "jupiter", allowed_days: [3] },
  { student_id: "dee", class_id: "venus", allowed_days: null },
  { student_id: "eve", class_id: "jupiter", allowed_days: [1, 3] },
];
const familyOf = new Map([["ann", "f1"], ["ben", "f1"], ["cat", "f2"], ["dee", "f2"], ["eve", null]]);
const highlights = [
  { id: "h-jup", class_id: "jupiter", student_ids: [] },
  { id: "h-sky", class_id: "sky", student_ids: [] },
  { id: "h-mars-ben", class_id: "mars", student_ids: ["ben"] },
  { id: "h-mars-class", class_id: "mars", student_ids: [] },
  { id: "h-venus-dee", class_id: "venus", student_ids: ["dee"] },
  { id: "h-other", class_id: "neptune", student_ids: ["zed"] },
];
const run = (classIds, weekday, max) => Object.fromEntries(highlightLinksForToday({ classIds, enrollments, familyOf, highlights, weekday, max }));

const mon = run(["jupiter"], 1);
eq("Monday Jupiter: own clip, Ann's other class (Sky, though Sky has no lesson today), Ben's clip as her brother",
  mon.jupiter, ["h-jup", "h-sky", "h-mars-ben"]);
eq("a sibling's untagged class clip is not theirs", mon.jupiter.includes("h-mars-class"), false);
eq("Cat does not come on Monday, so her sister Dee's clip is not included", mon.jupiter.includes("h-venus-dee"), false);
const wed = run(["jupiter"], 3);
eq("Wednesday: Cat comes, so Dee's clip joins", wed.jupiter, ["h-jup", "h-sky", "h-mars-ben", "h-venus-dee"]);
eq("Mars on its own: Ben's sister Ann's classes are not Mars's, but clips tagging Ann would be", run(["mars"], 1).mars, ["h-mars-ben", "h-mars-class"]);
eq("capped", run(["jupiter"], 3, 2).jupiter, ["h-jup", "h-sky"]);
eq("a class with no lesson today gets no entry", Object.keys(run(["jupiter"], 1)), ["jupiter"]);
eq("never another family's or another class's clip", JSON.stringify(run(["jupiter", "mars", "venus"], 3)).includes("h-other"), false);

// The feed sends no family or child data to the TV.
const feed = readFileSync(resolve(here, "..", "..", "supabase", "functions", "reception-feed", "index.ts"), "utf8");
eq("feed strips class_id and student_ids from highlights", /highlights = highlights\.map\(\(\{ class_id: _c, student_ids: _s, \.\.\.h \}\) => h\)/.test(feed), true);
eq("feed sends no family_id", /family_id:/.test(feed.split("return json({").pop()), false);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
