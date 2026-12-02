// C7 ADM (Project Aurelia, corrective round 7): R10-ADMIN's Schedule, profile and home findings.
//
// 1. Minors S12 and S13, pure (src/components/calendar/lib/gridLayout.ts): the "↑ earlier" cue sits in the day row's
//    own line, so the opening keeps no band for it. The preview's week-2 at the five captured sizes, with the cue line
//    taken from the view: nothing cut, today's lesson whole, and no size runs the axis on (1024 x 900 added two empty
//    evening hours). cueLineNeeded: the line is kept only while a lesson can be scrolled above the view.
// 2. Minor S11, pure: an hour's label sits just under its line (hourLabelTop), and the opening prefers a place where no
//    label straddles the top edge.
// 3.-7. The files that draw them (which rule each one uses; the layout itself needs a browser): the cue in the day
//    row, the List view's sticky date headings under the shell's bar (N8), the class page's Add a lesson and the home
//    (H8b), the home's count (H9), the Ended phone row (P6), one dash for a time range, the capturable states.
// Pure: no database, no browser. Run: node scripts/pgtest/schedule-grid-c7adm.test.mjs
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import * as nodeModule from "node:module";
import { dirname, join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const dir = mkdtempSync(join(tmpdir(), "schedule-grid-c7adm-"));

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

// What a screen shows at an opening: every box against the top edge, the first lesson, the hour labels at the edge.
function check(lessons, first, firstDay, axis, view, plan) {
  const y = (minutes) => (minutes - axis.startMin) * axis.pxPerMin;
  const T = plan.top;
  const maxTop = Math.max(0, y(Math.min(24 * 60, axis.endMin + plan.extendMin)) - view);
  const cut = lessons.filter((l) => !G.endsAbove(l, T, axis.startMin, axis.pxPerMin) && y(l.start) < T - 0.5);
  const anchor = lessons.filter((l) => l.day === firstDay && l.start === first);
  const anchorEnd = Math.max(...anchor.map((l) => y(G.drawnEnd(l.start, l.end))));
  const whole = T <= y(first) - G.OPEN_GAP + 0.5 && T + view >= Math.min(anchorEnd, y(first) - G.OPEN_GAP + view) - 0.5;
  const labelsCut = [];
  for (let h = Math.ceil(axis.startMin / 60) * 60; h < axis.endMin + plan.extendMin; h += 60) {
    const labelTop = G.hourLabelTop(h, axis.startMin, axis.pxPerMin);
    if (labelTop < T - 0.5 && T < labelTop + G.HOUR_LABEL_H - 0.5) labelsCut.push(hm(h));
  }
  return { reachable: T <= maxTop + 0.5, cut: cut.length, whole, labelsCut, opensAt: hm(axis.startMin + T / axis.pxPerMin) };
}

// ---------------------------------------------------------------- 1. the cue in the day row (S12, S13)
console.log("1. the opening with the cue in the day row (R10-ADMIN Minors S12, S13)");
// The preview's week-2 (c5adm-schedule-week-2), today a Tuesday, axis 08:00-20:00. The hours in view under the day row
// as C6 modelled them from R9's captures (schedule-grid-c6adm.test.mjs), less the cue line (CUE_LINE): the line is
// drawn at every one of these sizes, since Saturday's 09:00 lesson can always be scrolled above.
const WEEK2 = [
  L("mon", "17:30", "19:00"),
  L("tue", "17:30", "19:00"), L("tue", "17:30", "19:00"),
  L("wed", "17:30", "19:00"),
  L("thu", "17:30", "19:00"), L("thu", "18:00", "18:30"),
  L("sat", "09:00", "10:30"), L("sat", "15:00", "16:00"),
  L("sun", "15:00", "16:00"),
];
const AXIS2 = { startMin: m("08:00"), endMin: m("20:00"), pxPerMin: PX };
const SIZES = [["1024 x 768", 179], ["1024 x 900", 270], ["1280 x 800", 194], ["1280 x 900", 294], ["1440 x 900", 309]];
const opened = {};
for (const [size, before] of SIZES) {
  const view = before - G.CUE_LINE;
  const maxTopNoLine = (m("20:00") - m("08:00")) * PX - before;
  ok(`${size}: the cue line is drawn (a lesson can be scrolled above)`, G.cueLineNeeded(WEEK2, AXIS2.startMin, PX, maxTopNoLine));
  const plan = G.openingPlan(WEEK2, m("17:30"), AXIS2, view, "tue");
  const r = check(WEEK2, m("17:30"), "tue", AXIS2, view, plan);
  opened[size] = { ...plan, at: r.opensAt };
  ok(`${size}: opens ${r.opensAt}, reachable, no box cut, today's 17:30-19:00 whole, no hours added, no hour label cut`,
    r.reachable && r.cut === 0 && r.whole && plan.extendMin === 0 && r.labelsCut.length === 0, JSON.stringify({ plan, ...r }));
}
const y2 = (t) => (m(t) - m("08:00")) * PX;
ok("1024 x 900 (S12): the weekend's 15:00 lessons are above (their cues in the day row), today's whole, nothing invented",
  opened["1024 x 900"].top >= y2("16:00") - 1 && opened["1024 x 900"].extendMin === 0, JSON.stringify(opened["1024 x 900"]));
ok("1280 x 900 and 1440 x 900: the weekend's 15:00 lessons whole in view, 8 px under the day row, today's whole below them",
  ["1280 x 900", "1440 x 900"].every((s) => opened[s].top === Math.floor(y2("15:00") - G.OPEN_GAP)), JSON.stringify(opened));
ok("1024 x 768 and 1280 x 800: today's 17:30 lesson near the top", ["1024 x 768", "1280 x 800"].every((s) => opened[s].top >= y2("17:00")),
  JSON.stringify(opened));

// Every view from 60 to 800 px, three openings: the rules still hold everywhere (the label is a preference only).
{
  const bad = [];
  for (const [first, day] of [["17:30", "tue"], ["09:00", "sat"], ["15:00", "sun"]]) {
    for (let view = 60; view <= 800; view++) {
      const plan = G.openingPlan(WEEK2, m(first), AXIS2, view, day);
      const r = check(WEEK2, m(first), day, AXIS2, view, plan);
      if (!(r.reachable && r.cut === 0 && r.whole)) bad.push({ first, view, plan, r });
    }
  }
  ok("every view 60-800 px, three openings: reachable, nothing cut, the first lesson whole", bad.length === 0, JSON.stringify(bad.slice(0, 3)));
}

// The line is kept only while some lesson can be scrolled wholly above the view.
{
  const axis = m("08:00");
  ok("a grid that does not scroll keeps no cue line", !G.cueLineNeeded(WEEK2, axis, PX, 0) && !G.cueLineNeeded(WEEK2, axis, PX, -28));
  ok("a grid that scrolls, but not far enough for any lesson to go above, keeps none",
    !G.cueLineNeeded([L("tue", "17:30", "19:00")], axis, PX, y2("18:00")));
  ok("a lesson that can go above: the line is kept", G.cueLineNeeded([L("sat", "09:00", "10:30"), L("tue", "17:30", "19:00")], axis, PX, y2("10:30")));
  ok("its end as drawn (at least 30 minutes) is what must go above", !G.cueLineNeeded([L("sat", "09:00", "09:10")], axis, PX, y2("09:20")) &&
    G.cueLineNeeded([L("sat", "09:00", "09:10")], axis, PX, y2("09:30")));
}

// ---------------------------------------------------------------- 2. the hour labels (S11)
console.log("2. the hour labels (R10-ADMIN Minor S11)");
{
  eq("an hour's label is drawn just under its line", G.hourLabelTop(m("16:00"), m("16:00"), PX), G.HOUR_LABEL_GAP);
  // day-1280: the day's axis fits its box, so it opens at the top: "16:00" (the first hour) was half under the day row.
  const day = [L("tue", "17:00", "18:30"), L("tue", "18:30", "19:30")];
  const axis = { startMin: m("16:00"), endMin: m("20:30"), pxPerMin: PX };
  const plan = G.openingPlan(day, m("17:00"), axis, 600, "tue");
  const r = check(day, m("17:00"), "tue", axis, 600, plan);
  ok("the day view opened at its top: the first hour's label is whole", plan.top === 0 && G.hourLabelTop(axis.startMin, axis.startMin, PX) >= 0 && r.labelsCut.length === 0,
    JSON.stringify({ plan, ...r }));
  // A lesson at 17:15 with another at 17:30: 8 px above 17:15 the 17:00 label would straddle the edge.
  const axis2 = { startMin: m("16:00"), endMin: m("21:00"), pxPerMin: PX };
  const two = [L("tue", "17:30", "19:00"), L("wed", "17:15", "18:45")];
  const p2 = G.openingPlan(two, m("17:30"), axis2, undefined, "tue");
  const r2 = check(two, m("17:30"), "tue", axis2, 10_000, p2);
  ok("an opening that would cut the 17:00 label takes the place where it is whole, the 17:15 lesson whole under it",
    r2.labelsCut.length === 0 && r2.cut === 0 && p2.top === Math.floor((m("17:00") - m("16:00")) * PX + G.HOUR_LABEL_GAP), JSON.stringify({ p2, ...r2 }));
  // A lesson starting on the hour: its line's label sits under the line, inside the 8 px gap and the box below.
  const p3 = G.openingPlan([L("tue", "17:00", "18:00")], m("17:00"), axis2, 150, "tue");
  ok("a lesson on the hour: 8 px under the day row, its hour's label whole", p3.top === Math.floor((m("17:00") - m("16:00")) * PX - G.OPEN_GAP) &&
    check([L("tue", "17:00", "18:00")], m("17:00"), "tue", axis2, 150, p3).labelsCut.length === 0, JSON.stringify(p3));
}

// ---------------------------------------------------------------- 3. the grid draws them
console.log("3. TimeGridView: the cue line, the labels, balanced names, one font listener");
{
  const grid = src("src/components/calendar/TimeGridView.tsx");
  ok("the cue is a button inside the day row's line (data-cue-line), the whole line its press area, over no lesson",
    /\{(?:cueRoom|lineDrawn) \? \(\s*<div data-cue-line[^>]*style=\{\{ height: CUE_LINE \}\}/.test(grid) && !/absolute left-1\/2 top-full/.test(grid));
  ok("the line is kept by cueLineNeeded, measured without it, and the grid opens again when it comes or goes",
    /cueLineNeeded\(planLessons, startMin, PX_PER_MIN, el\.scrollHeight - line - el\.clientHeight\)/.test(grid) && /\}, \[(?:cueRoom|lineDrawn)\]\);/.test(grid));
  ok("no cue rule left over the grid (boxUnderCue, the blocked flag)", !/boxUnderCue|blocked/.test(grid));
  ok("each hour's label is drawn by hourLabelTop, not centred on its line",
    /top: hourLabelTop\(m, startMin, PX_PER_MIN\)/.test(grid) && !/right-2 -translate-y-1\/2/.test(grid));
  const classesOf = (re) => (re.exec(grid)?.[1] ?? "").split(/\s+/).filter(Boolean);
  const name = classesOf(/"(min-w-0 whitespace-normal break-normal[^"]*font-semibold[^"]*)"/);
  const teacher = classesOf(/<div className="([^"]*text-hec-ink-soft)">\s*\{event\.teacher_name\}/);
  ok("S14: the class name and the teacher's name are balanced", name.includes("text-balance") && teacher.includes("text-balance"), `${name} | ${teacher}`);
  ok("one font listener for the grid, passed to every box", (grid.match(/addEventListener\?\.\("loadingdone"/g) || []).length === 1 && /fontTick=\{fontTick\}/.test(grid));
  // C9 (R12-ADMIN S18): the day row is in the box's sticky header with the key of numbered boxes (the line is kept as
  // lineDrawn for the "↓ Today" cue too); the header sticks to the grid's own box as the day row did.
  ok("the day row sticks to the grid's own scroll box (top-0), not under the window's bar",
    /className="sticky top-0 z-40 grid/.test(grid) || /<div ref=\{dayRowRef\} data-grid-header="" className="sticky top-0 z-40 bg-hec-surface">/.test(grid));
}

// ---------------------------------------------------------------- 4. sticky headings under the shell's bar (N8)
console.log("4. the List view's date headings (R10-ADMIN Minor N8)");
{
  const agenda = src("src/components/calendar/AgendaView.tsx");
  ok("the date heading sticks below the shell's top bar (--hec-sticky-top, 0 without a shell)",
    /sticky top-\[var\(--hec-sticky-top,0px\)\]/.test(agenda) && !/sticky top-0/.test(agenda));
}

// ---------------------------------------------------------------- 5. the home (H8b, H9)
console.log("5. the admin home's Today and its count (R10-ADMIN Minors H8b, H9)");
{
  const cls = src("src/components/admin/class/ClassCalendarEnhanced.tsx");
  ok("the class page's Add a lesson refreshes the home's Today",
    /<AddSessionModal[\s\S]{0,400}onSuccess=\{\(\) => \{[\s\S]{0,300}invalidateQueries\(\{ queryKey: \["today-agenda"\] \}\)/.test(cls));
  const home = src("src/components/admin/tabs/OverviewTab.tsx");
  const count = (/className=\{cn\(\s*"([^"]*text-hec-brass underline[^"]*)"/.exec(home)?.[1] ?? "").split(/\s+/);
  ok("the count keeps its 44 px press area and cancels it in the sentence's line", ["py-2.5", "-my-2.5", "inline-block"].every((c) => count.includes(c)), count.join(" "));
}

// ---------------------------------------------------------------- 6. the profile (P6) and one dash
console.log("6. the Ended phone row (R10-ADMIN Major P6) and time ranges");
{
  const overview = src("src/components/student/StudentOverviewTab.tsx");
  const phone = /<RowList className="sm:hidden">[\s\S]*?<\/RowList>/.exec(overview.slice(overview.indexOf("otherEnrollments.length > 0")))?.[0] ?? "";
  ok("the phone row's dates are From and To, each its own field", /label: "From"/.test(phone) && /label: "To"/.test(phone) && !/label: "Dates"/.test(phone));
  const rate = /\{\s*label: "Session rate",[\s\S]*?\n\s*\},/.exec(phone)?.[0] ?? "";
  ok("the session rate is not a one-line figure there (its note wraps inside its own half)", rate !== "" && !/numeric: true/.test(rate), rate.slice(0, 80));
  const files = [
    "src/components/admin/class/ClassCalendarEnhanced.tsx",
    "src/components/admin/class/SessionDrawer.tsx",
    "src/components/admin/class/SessionDetailDrawer.tsx",
    "src/components/admin/class/RecurringSessionsManager.tsx",
  ];
  const hyphen = /(start_time\?\.slice\(0, 5\)\}\s?-\s?\{)|(startTime\}\s?-\s?\$?\{)/;
  ok("the class pages write a time range with an en dash, as the Schedule's boxes", files.every((f) => !hyphen.test(src(f))),
    files.filter((f) => hyphen.test(src(f))).join(", "));
}

// ---------------------------------------------------------------- 7. capturable states
console.log("7. the states R10 could not see, at first paint");
{
  const index = src("preview/visual-ux/screens/index.ts");
  ok("the c7adm screens are registered", /import \{ C7ADM_SCREENS \} from "\.\/c7adm";/.test(index) && /\.\.\.C7ADM_SCREENS,/.test(index));
  const screens = src("preview/visual-ux/screens/c7adm.ts");
  for (const id of ["c7adm-home-today", "c7adm-home", "c7adm-student-ended", "c7adm-student-weekly", "c7adm-schedule-week-2", "c7adm-schedule-phone"]) {
    ok(`screen ${id} is defined and waits for its part`, new RegExp(`"${id}": C[45]ADM_SCREENS\\[`).test(screens) && new RegExp(`"${id}": \\{ find: `).test(screens));
  }
  ok("nothing scrolls: a lift on #root, the window kept at 0, never scrollIntoView, then data-preview-ready",
    /root\.style\.marginTop/.test(screens) && /window\.scrollTo\(0, 0\)/.test(screens) && !/scrollIntoView|scrollTo\(\{/.test(screens) &&
      /setAttribute\("data-preview-ready", ""\)/.test(screens));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
