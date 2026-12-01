// C6 ADM (Project Aurelia, corrective round 6): R9-ADMIN's Schedule findings and the admin's refreshes.
//
// 1. Major S9, pure (src/components/calendar/lib/gridLayout.ts, openingPlan): the grid opens where its box can really
//    scroll. The axis ends an hour after the last lesson, so with evening lessons the box stopped short of C5's opening
//    and the browser clamped it into the weekend's 15:00 boxes (cut under the day row, the "↑ earlier" pill on their
//    text). Cases with the clamp: R9's own (box 370 px, axis 08:00-20:00, first lesson 17:30, a 15:00-16:00 lesson),
//    the preview's week-2 at 1024 x 768, 1280 x 800 and 1440 x 900 (and 1024 x 900, 1280 x 900, where R9's captures
//    were taken), and every view height from 60 to 800 px.
// 2. The cue is never drawn over a box (boxUnderCue).
// 3. Minor S3b and S10, the widths a box leaves for its text (BOX_PADDING, boxTextWidth, rowFits).
// 4.-8. Source checks on the files that draw and refresh them (which rule is used, not class strings): the opening in
//    the component, the home's Today after a change (H8), the profile's weekly lessons (P5; classSlotsLine is pure and
//    run here), the profiles' carried items, and the capturable states.
// Pure: no database, no browser. Run: node scripts/pgtest/schedule-grid-c6adm.test.mjs
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import * as nodeModule from "node:module";
import { dirname, join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const dir = mkdtempSync(join(tmpdir(), "schedule-grid-c6adm-"));

async function load(rel) {
  const text = readFileSync(resolve(repo, rel), "utf8");
  let js;
  if (typeof nodeModule.stripTypeScriptTypes === "function") js = nodeModule.stripTypeScriptTypes(text);
  else js = (await (await import("esbuild")).transform(text, { loader: "ts", format: "esm" })).code;
  const file = join(dir, rel.replace(/[\\/]/g, "_").replace(/\.ts$/, ".mjs"));
  writeFileSync(file, js);
  return import(pathToFileURL(file).href);
}
const src = (rel) => readFileSync(resolve(repo, rel), "utf8");

const G = await load("src/components/calendar/lib/gridLayout.ts");

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => { const g = JSON.stringify(got), w = JSON.stringify(want); ok(n, g === w, g === w ? "" : `got ${g}, want ${w}`); };

const PX = 32 / 30; // the grid's px per minute (SLOT_H 32 per 30 minutes)
const m = (hhmm) => { const [h, mm] = hhmm.split(":").map(Number); return h * 60 + mm; };
const hm = (minutes) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(Math.round(minutes % 60)).padStart(2, "0")}`;
const L = (day, start, end) => ({ day, start: m(start), end: m(end) });

// What a screen shows at an opening: every box, the top edge, each day's cue, the first lesson.
function check(lessons, first, firstDay, axis, view, plan) {
  const y = (minutes) => (minutes - axis.startMin) * axis.pxPerMin;
  const T = plan.top;
  const bodyEnd = y(Math.min(24 * 60, axis.endMin + plan.extendMin));
  const maxTop = Math.max(0, bodyEnd - view);
  const cut = lessons.filter((l) => !G.endsAbove(l, T, axis.startMin, axis.pxPerMin) && y(l.start) < T - 0.5);
  const days = [...new Set(lessons.map((l) => l.day))];
  const cueOver = days.filter((d) => {
    const own = lessons.filter((l) => l.day === d);
    return own.some((l) => G.endsAbove(l, T, axis.startMin, axis.pxPerMin)) && G.boxUnderCue(own, T, axis.startMin, axis.pxPerMin);
  });
  const anchor = lessons.filter((l) => l.day === firstDay && l.start === first);
  const anchorEnd = Math.max(...anchor.map((l) => y(G.drawnEnd(l.start, l.end))));
  const whole = T <= y(first) - G.OPEN_GAP + 0.5 && T + view >= Math.min(anchorEnd, y(first) - G.OPEN_GAP_CUE + view) - 0.5;
  return { reachable: T <= maxTop + 0.5, cut, cueOver, whole, opensAt: hm(axis.startMin + T / axis.pxPerMin) };
}
const clean = (r) => r.reachable && r.cut.length === 0 && r.cueOver.length === 0 && r.whole;

// ---------------------------------------------------------------- 1. the opening with the clamp (S9)
console.log("1. the grid opens where its box can scroll (R9-ADMIN Major S9)");

// R9's case (d): a box of 370 px with a day row of about 76 px (so about 294 px of hours in view, 4.6 hours: R9's
// week2-1280 opened at 15:24, the furthest that box scrolls), axis 08:00-20:00, first lesson 17:30, a 15:00-16:00
// lesson on another day (and the 09:00 lesson that gives that day its cue).
{
  const axis = { startMin: m("08:00"), endMin: m("20:00"), pxPerMin: PX };
  const lessons = [L("tue", "17:30", "19:00"), L("sat", "09:00", "10:30"), L("sat", "15:00", "16:00")];
  const view = 370 - 76;
  const plan = G.openingPlan(lessons, m("17:30"), axis, view);
  const r = check(lessons, m("17:30"), "tue", axis, view, plan);
  ok("R9 (d): the opening can be scrolled to", r.reachable, JSON.stringify(plan));
  ok("R9 (d): no box crosses the top edge (the 15:00 box was cut under the day row)", r.cut.length === 0, r.opensAt);
  ok("R9 (d): no cue pill over a box (\"↑ 09:00\" sat on the 15:00 box's teacher)", r.cueOver.length === 0, r.opensAt);
  ok("R9 (d): today's 17:30-19:00 lesson is whole on screen", r.whole, r.opensAt);
  // What C5 did with the same box: 28 px above 17:30, which the browser clamped to the furthest the box scrolls.
  const c5 = Math.min(Math.round((m("17:30") - axis.startMin) * PX - G.OPEN_GAP_CUE), (axis.endMin - axis.startMin) * PX - view);
  const before = check(lessons, m("17:30"), "tue", axis, view, { top: c5, extendMin: 0 });
  ok("the case catches the bug: C5's clamped opening cut the 15:00 box", before.cut.length === 1, before.opensAt);
}

// The preview's week-2 (c5adm-schedule-week-2: adminWorld's slots and the long class), today a Tuesday, as in R9's
// captures: the axis 08:00-20:00 (Saturday 09:00 .. 19:00 plus an hour each side). The hours in view under the day
// row, from the box's fit (room = window - top - 16, never below 240 px) with R9's measured tops and day rows:
//   1024: grid box top about y 553, day row about 61 px (R9 week2-1024 opened at 15:47 in a 900 px window: 270 px)
//         -> 1024 x 768: the 240 px floor, 179 px of hours; 1024 x 900: 270 px
//   1280: top about y 530, day row about 60 px (R9 week2-1280 opened at 15:24: 294 px) -> 1280 x 800: 194 px
//   1440: R9 week2-1440 opened at 15:10 in a 900 px window -> 309 px
const WEEK2 = [
  L("mon", "17:30", "19:00"),
  L("tue", "17:30", "19:00"), L("tue", "17:30", "19:00"), // Movers, and the long class (cancelled)
  L("wed", "17:30", "19:00"),
  L("thu", "17:30", "19:00"), L("thu", "18:00", "18:30"),
  L("sat", "09:00", "10:30"), L("sat", "15:00", "16:00"),
  L("sun", "15:00", "16:00"),
];
const AXIS2 = { startMin: m("08:00"), endMin: m("20:00"), pxPerMin: PX };
const SIZES = [
  ["1024 x 768", 179],
  ["1024 x 900", 270],
  ["1280 x 800", 194],
  ["1280 x 900", 294],
  ["1440 x 900", 309],
];
const opened = {};
for (const [size, view] of SIZES) {
  const plan = G.openingPlan(WEEK2, m("17:30"), AXIS2, view);
  const r = check(WEEK2, m("17:30"), "tue", AXIS2, view, plan);
  opened[size] = { ...plan, at: r.opensAt };
  ok(`week-2 at ${size}: reachable, nothing cut at the top, no pill on a box, today's lesson whole (opens ${r.opensAt}${plan.extendMin ? `, axis +${plan.extendMin / 60} h` : ""})`,
    clean(r), JSON.stringify({ plan, ...r }));
}
// What each size does, in words.
ok("1280 x 900 and 1440 x 900 (the box stops at 15:24 / 15:10): open higher, the weekend's 15:00 boxes whole under Saturday's cue band",
  opened["1280 x 900"].top <= Math.floor((m("15:00") - m("08:00")) * PX - G.OPEN_GAP_CUE) && opened["1440 x 900"].top <= Math.floor((m("15:00") - m("08:00")) * PX - G.OPEN_GAP_CUE) &&
  opened["1280 x 900"].extendMin === 0 && opened["1440 x 900"].extendMin === 0, JSON.stringify(opened));
ok("1280 x 800: opens at the furthest the box scrolls (16:00 has ended there: the 15:00 boxes are above, with their cues)",
  opened["1280 x 800"].top === Math.max(0, Math.floor((m("20:00") - m("08:00")) * PX - 194)) && opened["1280 x 800"].extendMin === 0, JSON.stringify(opened["1280 x 800"]));
ok("1024 x 768: today's 17:30 near the top (C5's place, or the furthest the 240 px box scrolls), the 15:00 boxes above with their cues",
  opened["1024 x 768"].top <= Math.floor((m("17:30") - m("08:00")) * PX - G.OPEN_GAP) && opened["1024 x 768"].top >= Math.ceil((m("16:00") - m("08:00")) * PX) &&
  opened["1024 x 768"].extendMin === 0, JSON.stringify(opened["1024 x 768"]));
ok("1024 x 900: no reachable place keeps today's lesson whole with the 15:00 boxes whole, so the axis runs on (whole hours, empty)",
  opened["1024 x 900"].extendMin > 0 && opened["1024 x 900"].extendMin % 60 === 0 && opened["1024 x 900"].top === Math.floor((m("17:30") - m("08:00")) * PX - G.OPEN_GAP),
  JSON.stringify(opened["1024 x 900"]));

// Every view height, for three openings (a weekday's 17:30, Saturday's 09:00 when today is Friday or Saturday, Sunday's
// 15:00): the four rules hold everywhere.
{
  let bad = [];
  for (const [first, day] of [["17:30", "tue"], ["09:00", "sat"], ["15:00", "sun"]]) {
    for (let view = 60; view <= 800; view++) {
      const plan = G.openingPlan(WEEK2, m(first), AXIS2, view);
      const r = check(WEEK2, m(first), day, AXIS2, view, plan);
      if (!clean(r)) bad.push({ first, view, plan, r });
    }
  }
  ok("week-2, every view from 60 to 800 px and three openings: reachable, nothing cut, no pill on a box, the first lesson whole",
    bad.length === 0, JSON.stringify(bad.slice(0, 3)));
}

// The axis never runs past midnight; a plan that would need more is clamped to what can be reached.
{
  const axis = { startMin: m("19:00"), endMin: m("24:00"), pxPerMin: PX };
  const plan = G.openingPlan([L("a", "21:00", "23:00"), L("b", "20:00", "20:30")], m("21:00"), axis, 100);
  ok("never past midnight", plan.extendMin === 0 && plan.top <= (m("24:00") - m("19:00")) * PX - 100, JSON.stringify(plan));
}
// A whole axis that fits the box: no scroll at all.
eq("a box taller than the whole axis opens at its top", G.openingPlan(WEEK2, m("17:30"), AXIS2, 900), { top: 0, extendMin: 0 });

// ---------------------------------------------------------------- 2. the cue is never drawn over a box
console.log("2. the \"↑ earlier\" cue and the boxes of its day");
{
  const axis = m("08:00");
  const y = (t) => (m(t) - axis) * PX;
  const sat = [L("sat", "09:00", "10:30"), L("sat", "15:00", "16:00")];
  ok("a box starting inside the cue's band: no cue", G.boxUnderCue(sat, y("15:00") - 10, axis, PX));
  ok("a box cut at the top edge: no cue", G.boxUnderCue(sat, y("15:30"), axis, PX));
  ok("a box starting just under the band: the cue is drawn", !G.boxUnderCue(sat, y("15:00") - G.OPEN_GAP_CUE, axis, PX));
  ok("boxes all above the top: the cue is drawn", !G.boxUnderCue(sat, y("16:00"), axis, PX));
  const grid = src("src/components/calendar/TimeGridView.tsx");
  ok("the grid draws a day's cue only while none of its boxes is under it",
    /boxUnderCue\(lessons, top, startMin, PX_PER_MIN\)/.test(grid) && /!aboveDay\?\.blocked \? above\[above\.length - 1\] : null/.test(grid));
  ok("the cues are read before the first paint and again after every fit of the box (R9 (c))",
    /useLayoutEffect\(\(\) => \{\s*const el = scrollRef\.current;\s*if \(!el\) return;\s*const perDay/.test(grid) && /reopenRef\.current\(\);/.test(grid) && /readRef\.current\(\);\s*\};/.test(grid));
  ok("the cue's press uses the opening's rule with the earlier lesson first (on its own day)",
    /const showLesson[\s\S]{0,400}openingPlan\(\s*planLessons,\s*toMinutes\(event\.start_time\),[\s\S]{0,120}event\.date,\s*\);\s*el\.scrollTop = plan\.top;/.test(grid));
  // The press's case: two lessons back to back on one day, 15:00-16:00 and 16:00-17:00, the view at 17:30. The cue
  // brings 16:00 in; 8 px above it the 15:00 box would be an 8 px sliver with no cue. Both come in whole instead.
  const day = [L("sat", "15:00", "16:00"), L("sat", "16:00", "17:00")];
  const press = G.openingPlan(day, m("16:00"), { startMin: axis, endMin: m("20:00"), pxPerMin: PX }, 294, "sat");
  ok("the press on back-to-back lessons leaves no sliver: the 15:00 box comes in whole too",
    press.top <= Math.floor(y("15:00") - G.OPEN_GAP) && press.extendMin === 0, JSON.stringify(press));
}

// The first lesson's own day: a longer lesson starting at the same time on another day does not stretch what must be
// whole on screen (code review, C6).
{
  const axis = { startMin: m("08:00"), endMin: m("21:00"), pxPerMin: PX };
  // Wednesday's 16:30-18:00 runs across 17:30, so the opening moves up to 16:30 to show it whole; with Saturday's
  // three hours counted as the first lesson, today's would no longer fit that opening and it would not move.
  const lessons = [L("tue", "17:30", "18:30"), L("sat", "17:30", "20:30"), L("wed", "16:30", "18:00")];
  const withDay = G.openingPlan(lessons, m("17:30"), axis, 200, "tue");
  const anyDay = G.openingPlan(lessons, m("17:30"), axis, 200);
  ok("the first lesson's day decides what must be whole (Saturday's 17:30-20:30 does not)",
    withDay.top === Math.floor((m("16:30") - m("08:00")) * PX - G.OPEN_GAP) && withDay.extendMin === 0 && anyDay.top !== withDay.top,
    JSON.stringify({ withDay, anyDay }));
}

// ---------------------------------------------------------------- 3. names and start times at 1024 (S3b, S10)
console.log("3. what a box leaves for its text at 1024 (R9-ADMIN Minors S3b and S10)");
{
  // Tailwind's spacing scale for the classes used: 0.5 = 2 px, 1 = 4, 1.5 = 6, 2 = 8, px = 1.
  const SCALE = { px: 1, "0.5": 2, "1": 4, "1.5": 6, "2": 8 };
  const side = (cls, which) => SCALE[new RegExp(`\\b${which}-(px|[0-9.]+)\\b`).exec(cls)?.[1]];
  ok("BOX_PADDING's pixels are its classes' pixels",
    Object.values(G.BOX_PADDING).every((p) => side(p.className, "pl") === p.left && side(p.className, "pr") === p.right),
    JSON.stringify(G.BOX_PADDING));
  // One lane of a week at 1024 (R9: the box is 78 px): 64 px for the name at full padding, 68 compact.
  eq("a one-lane box at 1024 (78 px): 64 px for the name, 68 compact", [G.boxTextWidth(78, "full"), G.boxTextWidth(78, "compact")], [64, 68]);
  // "(Mon/Wed)" at 13 px semibold is about 64-65 px (R9: "about 64"), about 62 with tracking-tight (-0.025em on 8
  // gaps): it did not fit 64 and went to a number; compact it fits, so a 1024 week shows names.
  const word = 65, tightened = word - 0.025 * 13 * 8;
  ok("\"(Mon/Wed)\" fits the compact box, not the full one", word > G.boxTextWidth(78, "full") && tightened <= G.boxTextWidth(78, "compact"));
  // Two lanes at 1024 (R9 S10: Thursday's box at x 614-649, a 35-37 px lane): at step 3 the marker sits at 1 + 6 px,
  // 16 px wide; "17:30" (about 30 px) wraps under it and ends at about 37 px, past the content edge at 37 - 1 - 2 = 34.
  const lane = 37, left = G.BOX_BORDER + G.BOX_PADDING.short.left, edge = lane - G.BOX_BORDER - G.BOX_PADDING.short.right;
  ok("a 37 px lane at step 3: the start time does not fit, so the box goes to step 4", !G.rowFits([left + 16, left + 30], edge));
  ok("... and a part ending exactly at the content edge fits (no tolerance either way)", G.rowFits([left + 16, edge], edge) && !G.rowFits([edge + 0.1], edge));
  const grid = src("src/components/calendar/TimeGridView.tsx");
  ok("every step's padding is BOX_PADDING's (one source)", /BOX_PADDING\[short \? \(tight \? "tight" : "short"\) : compact \? "compact" : "full"\]\.className/.test(grid) && !/"py-1 pl-2 pr-1"/.test(grid));
  ok("a name is measured on its text and tried compact before the key", /if \(name && textOverflows\(name\)\)/.test(grid) && /compact \? \{ signature, fit: 3, compact \} : \{ signature, fit, compact: true \}/.test(grid));
  ok("step 3 measures each part of the row against the content edge (rowFits)", /rowFits\(Array\.from\(row\.children, \(part\) => part\.getBoundingClientRect\(\)\.right\), contentRight\(el\)\)/.test(grid));
  ok("names are never cut: no truncate, line-clamp or ellipsis in the grid", !/\btruncate\b|line-clamp|text-ellipsis/.test(grid));
  ok("a box is measured again for a new marker number and when a font finishes loading",
    /\/\/ C6: the marker's number[^\n]*\n\s*marker \?\? "",/.test(grid) && /addEventListener\?\.\("loadingdone", again\)/.test(grid));
  // C5's rules, kept (C6 code review: their checks were exact class strings; here as sets of classes, in any order).
  const classesOf = (re) => (re.exec(grid)?.[1] ?? "").split(/\s+/).filter(Boolean);
  const button = classesOf(/"(absolute flex[^"]*overflow-hidden[^"]*)"/);
  ok("S4: a box's content is a column from its top, never centred",
    ["flex", "flex-col", "justify-start", "overflow-hidden"].every((c) => button.includes(c)) && !button.includes("justify-center"), button.join(" "));
  ok("S5: at step 4 the marker packs a two-digit number", /tight \? "([^"]*)"/.test(grid) && classesOf(/tight \? "([^"]*)"/).includes("tracking-tighter"));
  ok("S3: the state icons float in the box's corner and the name flows round them",
    /<span className="([^"]*)">\{stateIcons\}<\/span>/.test(grid) && classesOf(/<span className="([^"]*)">\{stateIcons\}<\/span>/).includes("float-right"));
}

// ---------------------------------------------------------------- 4. the grid's opening in the component
console.log("4. the opening in TimeGridView");
{
  const grid = src("src/components/calendar/TimeGridView.tsx");
  ok("the view given to openingPlan is the box's height under the day row, and the first lesson's day with it",
    /const viewHeight = \(el: HTMLElement\) => el\.clientHeight - \(dayRowRef\.current\?\.offsetHeight \?\? 0\);/.test(grid) &&
      /ref=\{dayRowRef\}/.test(grid) && /viewHeight\(el\),\s*firstDay,\s*\);/.test(grid));
  ok("the axis runs on by the plan's extendMin and the opening is set again once it is drawn",
    /const endMin = Math\.min\(24 \* 60, lessonsEndMin \+ extendMin\);/.test(grid) && /\}, \[extendMin, anchorKey\]\);/.test(grid));
  ok("the person's own move of the grid stops the re-opening (wheel, touch, press, key, focus)",
    /\["wheel", "touchstart", "pointerdown", "keydown", "focusin"\]/.test(grid) && /opened\.current\.touched = true/.test(grid));
  ok("nothing to open at: the axis drops any longer hours", /if \(!openRef\.current\(\)\) \{\s*setExtendMin\(0\);\s*return;\s*\}/.test(grid));
}

// ---------------------------------------------------------------- 5. the admin home's Today after a change (H8)
console.log("5. what refreshes the admin home's Today (R9-ADMIN Minor H8)");
{
  const today = /queryKey: \["today-agenda"\] \}\)/;
  const cal = src("src/components/schedule/GlobalCalendar.tsx");
  ok("the home's Today key is still [\"today-agenda\", day]", /queryKey: \["today-agenda", today\]/.test(src("src/components/admin/TodayAgenda.tsx")));
  ok("the Schedule's drag move (and its Undo, another checked move) refreshes Today",
    /void refetch\(\);\s*refreshToday\(\);\s*\}\}\s*\/>\s*\)\}\s*\{payDialog/.test(cal) && today.test(cal));
  ok("the pay check refreshes Today", /<PayGuardDialog[\s\S]{0,700}onDone=\{\(\) => \{\s*void refetch\(\);\s*refreshToday\(\);/.test(cal));
  const schedule = src("src/pages/Schedule.tsx");
  ok("Add a lesson and the month's sync refresh Today", (schedule.match(/invalidateQueries\(\{ queryKey: \["today-agenda"\] \}\)/g) || []).length === 2);
  ok("a teacher's schedule transfer refreshes Today", today.test(src("src/components/admin/TeacherScheduleTransfer.tsx")));
}

// ---------------------------------------------------------------- 6. the profile's class facts (P5)
console.log("6. the profile says the class's weekly lessons (R9-ADMIN Minor P5)");
{
  const S = await load("src/lib/classSlotsLine.ts");
  const slot = (dayOfWeek, startTime, endTime) => ({ dayOfWeek, startTime, endTime });
  // C7 (R10-ADMIN consistency): a time range is written with an en dash (U+2013), as the Schedule's boxes write it.
  eq("days and times, Monday first, as the class page writes them",
    S.describeSlots([slot(3, "17:30:00", "19:00:00"), slot(1, "17:30", "19:00")]), "Mon 17:30–19:00, Wed 17:30–19:00");
  eq("Sunday is the week's last day, as on the Schedule", S.describeSlots([slot(0, "15:00", "16:00"), slot(6, "15:00", "16:00")]), "Sat 15:00–16:00, Sun 15:00–16:00");
  eq("no slots: nothing", S.describeSlots([]), null);
  eq("a day's slots by their time, an unpadded \"9:00:00\" written whole", S.describeSlots([slot(6, "10:30", "12:00"), slot(6, "9:00:00", "10:30")]),
    "Sat 09:00–10:30, Sat 10:30–12:00");
  eq("the parts, for a screen that keeps each slot on one line", S.slotParts([slot(4, "17:30", "19:00"), slot(2, "17:30", "19:00")]),
    ["Tue 17:30–19:00", "Thu 17:30–19:00"]);
  eq("no slots: no parts", S.slotParts([]), []);
  const overview = src("src/components/student/StudentOverviewTab.tsx");
  ok("the profile's fact is \"Weekly lessons\" from the class page's own slots; \"Lesson length\" only without slots",
    /label="Weekly lessons"/.test(overview) && /slotParts\(slots\)/.test(overview) && !/\.split\(", "\)/.test(overview) && /label="Lesson length"/.test(overview) && !/label="Pattern"/.test(overview));
  ok("the class page reads the same line", /import \{ describeSlots \} from "@\/lib\/classSlotsLine";/.test(src("src/pages/ClassDetail.tsx")) && !/function describeSlots/.test(src("src/pages/ClassDetail.tsx")));
}

// ---------------------------------------------------------------- 7. carried: the profiles' linked e-mail, the strips
console.log("7. carried items in the profiles");
{
  const pages = ["src/pages/StudentDetail.tsx", "src/pages/FamilyDetail.tsx", "src/pages/TeacherProfile.tsx"].map(src);
  ok("the three profiles find the linked e-mail through one held listUsers call", pages.every((p) => /linkedAccountEmail\(queryClient, data\./.test(p) && !/action: 'listUsers'/.test(p)));
  const held = src("src/components/admin/profile/linkedAccountEmail.ts");
  ok("held under Sign-in accounts' key (its changes mark it stale) and read again on a miss",
    /\["admin-users", "linked-account-email"\]/.test(held) && /if \(!found && age > JUST_READ\)/.test(held) && /action: "listUsers"/.test(held) &&
      (held.match(/retry: false/g) || []).length === 2);
  ok("the family's phone child rows carry the way back to the family, as its table's links do",
    /<RowItem[\s\S]{0,500}title=\{\s*<Link to=\{`\/students\/\$\{student\.id\}`\} state=\{familyReturn\} className=\{ROW_LINK_STRETCH\}>/.test(pages[1]));
  ok("the record pages' tab strips carry the edge shade",
    ["src/pages/StudentDetail.tsx", "src/pages/TeacherProfile.tsx", "src/pages/ClassDetail.tsx"].every((f) => /listClassName=\{TAB_STRIP_EDGE_CUE\}/.test(src(f))));
}

// ---------------------------------------------------------------- 8. capturable states
console.log("8. every state by URL, with a way to stop the harness's scroll");
{
  const screens = src("preview/visual-ux/screens/c6adm.ts");
  ok("the c6adm screens are registered", /import \{ C6ADM_SCREENS \} from "\.\/c6adm";/.test(src("preview/visual-ux/screens/index.ts")) && /\.\.\.C6ADM_SCREENS/.test(src("preview/visual-ux/screens/index.ts")));
  for (const id of ["c6adm-schedule-week-2", "c6adm-schedule-week-3", "c6adm-schedule-day", "c6adm-home-today", "c6adm-student-weekly", "c6adm-student-ended", "c6adm-student-tabs", "c6adm-class-tabs"]) {
    ok(`screen ${id}`, screens.includes(`"${id}"`));
  }
  ok("the harness scrolls the window, never scrollIntoView, and &scroll=0 stops it (c6adm and c5adm)",
    [screens, src("preview/visual-ux/screens/c5adm.ts")].every((s) => /window\.scrollTo\(/.test(s) && !/scrollIntoView\(/.test(s) && /param\("scroll"\) === "0"/.test(s)));
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
