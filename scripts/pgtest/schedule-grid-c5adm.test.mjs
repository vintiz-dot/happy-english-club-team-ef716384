// C5 ADM (Project Aurelia): the Schedule's week and day grid at 1024 px, and the register's refreshes.
//
// 1. src/components/calendar/lib/gridLayout.ts, pure: where the grid opens (AT the first lesson, R8-ADMIN Major S3),
//    each class's number for the period (one order whatever the width, Minor S8), and the one glyph a box draws at the
//    tightest step (Minor S5). Loaded with Node's own type stripping (esbuild when that is missing).
// 2. Source assertions on the files that draw them, and on the register's refreshes: the class page's Next lessons
//    under DAY_LESSONS_KEY and opening the register in place (R8-TEACHER Major N1), the admin home's Today refreshed
//    by a save (R8-ADMIN Minor H6).
// Pure: no database, no browser.
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import * as nodeModule from "node:module";
import { dirname, join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const dir = mkdtempSync(join(tmpdir(), "schedule-grid-c5adm-"));

async function load(rel) {
  const src = readFileSync(resolve(repo, rel), "utf8");
  let js;
  if (typeof nodeModule.stripTypeScriptTypes === "function") js = nodeModule.stripTypeScriptTypes(src);
  else js = (await (await import("esbuild")).transform(src, { loader: "ts", format: "esm" })).code;
  const file = join(dir, rel.replace(/[\\/]/g, "_").replace(/\.ts$/, ".mjs"));
  writeFileSync(file, js);
  return import(pathToFileURL(file).href);
}
const src = (rel) => readFileSync(resolve(repo, rel), "utf8");

const G = await load("src/components/calendar/lib/gridLayout.ts");

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => { const g = JSON.stringify(got), w = JSON.stringify(want); ok(n, g === w, g === w ? "" : `got ${g}, want ${w}`); };

const PX = 32 / 30; // the grid's px per minute
const m = (hhmm) => { const [h, mm] = hhmm.split(":").map(Number); return h * 60 + mm; };
const L = (start, end) => ({ start: m(start), end: m(end) });

// ---------------------------------------------------------------- 1. where the grid opens
console.log("1. the grid opens at the first lesson");
const axis = m("16:00");
// C6: openingScrollTop became openingPlan (R9-ADMIN Major S9: the opening now knows how far the box scrolls; the
// clamp cases are in schedule-grid-c6adm.test.mjs). With no view given, the box is taken as tall as it needs to be.
const open = (lessons, first, view) => G.openingPlan(lessons, first, { startMin: axis, endMin: m("21:00"), pxPerMin: PX }, view).top;
// Today's first lesson 17:30, nothing else around it: 8 px above it (was 30 minutes, 32 px).
eq("alone: the first lesson 8 px under the day row", open([L("17:30", "19:00")], m("17:30")), Math.round((m("17:30") - axis) * PX - 8));
// A lesson on another day already running at 17:30, started at 17:15: the opening moves up to it, so it opens whole.
// C7 (R10-ADMIN Minor S11): 8 px above 17:15 the 17:00 label (just under its line) would be cut by the top edge, so the
// opening takes the place where that label is whole at the edge, the 17:15 lesson whole under it.
eq("a lesson running at the opening time, started 15 min earlier, pulls the opening up to its start (the 17:00 label whole)",
  open([L("17:30", "19:00"), L("17:15", "18:45")], m("17:30")), Math.floor((m("17:00") - axis) * PX + G.HOUR_LABEL_GAP));
// C6: one that started 60 minutes earlier pulls it up too, while the first lesson stays whole on screen (no box is
// cut at the top edge); with a view too short for both, it opens at the first lesson as before.
eq("one that started 60 min earlier pulls it up while the first lesson stays whole",
  open([L("17:30", "19:00"), L("16:30", "18:00")], m("17:30")), Math.round((m("16:30") - axis) * PX - 8));
eq("... and not when the view is too short for both: at the first lesson, as before",
  open([L("17:30", "19:00"), L("16:30", "18:00")], m("17:30"), 100), Math.round((m("17:30") - axis) * PX - 8));
// A lesson that ended before the opening: its day shows the "↑ earlier" cue. C7 (R10-ADMIN Minors S12, S13): the cue
// sits in the day row's own line now, not over the top of the column, so the gap stays the plain 8 px (it was 28).
eq("a lesson above the view: the cue is in the day row, the gap stays 8 px",
  open([L("17:30", "19:00"), L("15:00", "16:30")], m("17:30")), Math.round((m("17:30") - axis) * PX - G.OPEN_GAP));
eq("never above the axis", open([L("16:00", "17:00")], m("16:00")), 0);
ok("the cue's rule and the opening's are one (endsAbove)", G.endsAbove(L("15:00", "16:30"), (m("16:30") - axis) * PX, axis, PX) && !G.endsAbove(L("15:00", "16:31"), (m("16:30") - axis) * PX, axis, PX));
ok("a lesson shorter than 30 minutes ends, as drawn, 30 minutes after its start", G.drawnEnd(m("18:00"), m("18:10")) === m("18:30"));

// ---------------------------------------------------------------- 2. each class's number
console.log("2. one number per class for the period, whatever the width");
const week = [
  { key: "movers", date: "2026-12-01", start: m("17:30") },
  { key: "starters", date: "2026-11-30", start: m("17:30") },
  { key: "long", date: "2026-12-01", start: m("17:30") },
  { key: "starters", date: "2026-12-02", start: m("17:30") },
  { key: "flyers", date: "2026-12-05", start: m("09:00") },
];
const nums = G.classNumbers(week);
eq("by first lesson: day, then time, then key", [...nums.entries()], [["starters", 1], ["long", 2], ["movers", 3], ["flyers", 4]]);
eq("the same answer in any input order (no width or measuring order in it)", [...G.classNumbers([...week].reverse()).entries()], [...nums.entries()]);

// ---------------------------------------------------------------- 3. the tightest step
console.log("3. one glyph at the tightest step, most urgent first");
eq("cancelled and the wrong length: cancelled", G.tightGlyph({ cancelled: true, wrongLength: true, hasStateIcon: true }), "cancelled");
eq("the wrong length and the register: the length", G.tightGlyph({ cancelled: false, wrongLength: true, hasStateIcon: true }), "length");
eq("the register alone: its icon", G.tightGlyph({ cancelled: false, wrongLength: false, hasStateIcon: true }), "state");
eq("nothing to say: nothing", G.tightGlyph({ cancelled: false, wrongLength: false, hasStateIcon: false }), null);

// ---------------------------------------------------------------- 4. the files that draw it
console.log("4. the grid, the calendar and the filters");
const grid = src("src/components/calendar/TimeGridView.tsx");
// C6 (R9-ADMIN, code quality): the exact class-string checks that were here failed on a harmless reorder; the S4, S5
// and float rules are now checked by their classes as a set, in any order (schedule-grid-c6adm.test.mjs section 3).
ok("the grid opens with openingPlan (not 30 minutes above the lesson)", /openingPlan\(\s*planLessons,\s*first,/.test(grid) && !/first - 30 - startMin/.test(grid));
// C11 (R14-ADMIN Minor S23) changed this rule: classNumbers gives the ORDER (first lesson), and only the classes whose
// boxes are short are numbered, grow-only for the period (growNumbers; schedule-grid-c11adm section 4).
ok("the numbers follow classNumbers' order over every lesson shown, given to the classes with a numbered box (C11)",
  /classNumbers\(events\.map\(/.test(grid) && /growNumbers\(base, classOrder, numbered\)/.test(grid) && /markerOf\.get\(colorKeyFor\(p\.event\)\)/.test(grid));
ok("at step 4 one glyph (tightGlyph)", /tightGlyph\(\{ cancelled: statusKey === "canceled"/.test(grid));
ok("names are never cut: no truncate, line-clamp or ellipsis in the grid", !/\btruncate\b|line-clamp|text-ellipsis/.test(grid));
ok("the day count is two parts, each kept whole while it fits", /countParts\.lessons/.test(grid) && /<span className="inline-block">\{countParts\.off\}<\/span>/.test(grid));
ok("'2 marked' never starts a line with its dot", !/`· \$\{event\.enrolled_count\} marked`/.test(grid.replace(/const metaText[^\n]*\n/, "")));
// C8 (R11-ADMIN Major S15): the floor moved to gridLayout with the box's height rule (gridBoxHeight), which uses it.
ok("the box is never shorter than 240 px (the old 288 ran past a 768 px window)",
  /export const MIN_BOX = 240;/.test(src("src/components/calendar/lib/gridLayout.ts")) &&
    G.gridBoxHeight({ viewport: 300, docTop: 0, stickyTop: 200, dayRow: 64, pxPerMin: PX }).height === 240);
// C11 (R14-ADMIN Minor S22): the effect also knows the period's entries; a phone's key that changed only with the days
// in view, after a touch, keeps the box (schedule-grid-c11adm section 3). Every other change of the key re-fits it.
ok("the key's arrival re-fits the box in the same commit", /fitRef\.current\(true\);\s*\}, \[keySig, allKeySig\]\);/.test(grid));
const cal = src("src/components/calendar/PremiumCalendar.tsx");
ok("the boxes say a wrong length only where the chip is offered (R7-TEACHER N6)", /showVariance=\{showVarianceChip\}/.test(cal) && /timeBeforeTeacher=\{singleClass\}/.test(cal));
ok("below 1280 the view buttons are narrower and the dates a size smaller, so they share a row at 1024",
  /"gap-1\.5 px-2 xl:gap-2 xl:px-3"/.test(cal) && /"text-hec-h3 xl:text-hec-h2"/.test(cal));
ok("the drag hint joins the count line below 1280", /Drag a lesson to move it<span className="hidden xl:inline">; the move is checked before it is saved<\/span>/.test(cal));
const filters = src("src/components/calendar/CalendarFilters.tsx");
ok("below 1280 the states are one State list, the chips from 1280", /label="State"/.test(filters) && /part === "all" && "max-xl:hidden"/.test(filters) && /<div className="xl:hidden">/.test(filters));
ok("'No register waiting' is said from 1280 only (a quiet disabled chip)", /part === "all" && actionableCount === 0 && !value\.actionableOnly && "max-xl:hidden"/.test(filters));
const classCal = src("src/components/admin/class/ClassCalendarEnhanced.tsx");
ok("the class page's view icons mean what the Schedule's do (List a list, Month a grid; S7)",
  /<List className="h-4 w-4 sm:mr-1" aria-hidden \/>/.test(classCal) && /<Grid3X3 className="h-4 w-4 sm:mr-1" aria-hidden \/>/.test(classCal) && !/LayoutGrid/.test(classCal));

// ---------------------------------------------------------------- 5. the register's refreshes
console.log("5. what a register save refreshes");
const block = src("src/components/teacher/ClassLessonsBlock.tsx");
const drawer = src("src/components/admin/class/AttendanceDrawer.tsx");
ok("Next lessons is read under DAY_LESSONS_KEY, which the save invalidates (N1)",
  /queryKey: \[DAY_LESSONS_KEY, "class-next", classId, today\]/.test(block) && /onSuccess: \(kept\) => \{[\s\S]{0,900}invalidateQueries\(\{ queryKey: \[DAY_LESSONS_KEY\] \}\)/.test(drawer));
ok("Next lessons opens the same register sheet in place, not the attendance page (N1)",
  /<AttendanceDrawer session=\{sheetSession\} onClose=\{\(\) => setOpen\(null\)\} \/>/.test(block) && !/registerHref/.test(block) && /<TextLink onClick=\{\(\) => setOpen\(lesson\)\}/.test(block));
ok("the open sheet follows the refreshed row, one object while it is the same",
  /q\.data\?\.find\(\(lesson\) => lesson\.id === open\.id\) \?\? open/.test(block) && /useMemo\(\(\) => \(openRow \? forRegister\(openRow\) : null\), \[openRow\]\)/.test(block));
ok("Next lessons stays read only", !/\.(insert|update|upsert|delete)\(/.test(block));
ok("the save refreshes the admin home's Today (H6)", /onSuccess: \(kept\) => \{[\s\S]{0,1200}invalidateQueries\(\{ queryKey: \["today-agenda"\] \}\)/.test(drawer));
ok("so do the teacher swap and a cancelled or moved lesson", (drawer.match(/invalidateQueries\(\{ queryKey: \["today-agenda"\] \}\)/g) || []).length >= 3);
ok("the home's Today key is the one invalidated", /queryKey: \["today-agenda", today\]/.test(src("src/components/admin/TodayAgenda.tsx")));

// ---------------------------------------------------------------- 6. the home and the profile
console.log("6. the home's way down to Today; the profile's rate");
const home = src("src/components/admin/tabs/OverviewTab.tsx");
ok("the lesson count leads to Today below 1280 and focuses its heading (H5)",
  /<Section id=\{TODAY_ID\} title="Today"/.test(home) && /heading\.focus\(\{ preventScroll: true \}\)/.test(home) && /xl:hidden/.test(home));
const overview = src("src/components/student/StudentOverviewTab.tsx");
ok("the session rate is the first fact of a class, in three columns from 1280 (P2, P4)",
  /<FactList className="sm:grid-cols-2 xl:grid-cols-3">\s*\{\/\*[^]*?\*\/\}\s*\{rows\.map\(\(enrollment: any\) => \(\s*<Fact\s+key=\{`rate-/.test(overview));
ok("an ended enrolment's fee is said to be today's (P3)", /ended \? "class fee now" : "class fee"/.test(overview) && (overview.match(/ended=\{hasEnded\(enrollment\)\}/g) || []).length === 2);

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
