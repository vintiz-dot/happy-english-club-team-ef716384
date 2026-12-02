// C8 ADM (Project Aurelia, corrective round 8): R11-ADMIN's Schedule, profile and home findings.
//
// 1. Major S15, pure (src/components/calendar/lib/gridLayout.ts, gridBoxHeight): the week grid's box on short windows
//    and phones. The visible hours at 1024 x 768, 1280 x 720, 1280 x 800, 1366 x 650 and 390 x 844 (once a page scroll
//    brings the box under the shell's bar), against the 240 px porthole they had; the 900 px windows keep C3/C7's
//    first-screen fit with C7's own view heights; a sweep of windows: a box that does not fit the first screen is never
//    shorter than the window under the bar; the mode cannot flip back and forth; the opening rule (C6/C7) holds in the
//    taller views: reachable, nothing cut, today's lesson whole, no empty hours added.
// 2. Minor S16, pure and in the grid: the cue's press area is 44 px, the line stays 28 px.
// 3. TimeGridView: the box is sized by gridBoxHeight (a few source checks; the layout itself needs a browser).
// 4. Major P8, pure (src/lib/pointsBreakdown.ts) and in PointsBreakdownChart: the four states, the kinds, the running
//    total by day, the spoken summary, no draw-in, no own palette, no "0" for a failed read.
// 5. Minor P7, the home's split and h1, Reception's count grammar.
// 6. The capturable states (preview/visual-ux/screens/c8adm.ts).
// The enrolment dates (R11-FINANCE Minor 5) are school-month-stamps.test.mjs section 4; FamilyDetail's phone rows are
// schedule-grid-c6adm.test.mjs section 7.
// Pure: no database, no browser. Run: node scripts/pgtest/schedule-grid-c8adm.test.mjs
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import * as nodeModule from "node:module";
import { dirname, join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const dir = mkdtempSync(join(tmpdir(), "schedule-grid-c8adm-"));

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
const P = await load("src/lib/pointsBreakdown.ts");

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => { const g = JSON.stringify(got), w = JSON.stringify(want); ok(n, g === w, g === w ? "" : `got ${g}, want ${w}`); };

const PX = 32 / 30; // the grid's px per minute (SLOT_H 32 per 30 minutes)
const m = (hhmm) => { const [h, mm] = hhmm.split(":").map(Number); return h * 60 + mm; };
const L = (day, start, end) => ({ day, start: m(start), end: m(end) });
const round1 = (n) => Math.round(n * 10) / 10;

// The preview's week-2 (c5adm-schedule-week-2), today a Tuesday, axis 08:00-20:00 (768 px of hours), as C7 modelled it.
const WEEK2 = [
  L("mon", "17:30", "19:00"),
  L("tue", "17:30", "19:00"), L("tue", "17:30", "19:00"),
  L("wed", "17:30", "19:00"),
  L("thu", "17:30", "19:00"), L("thu", "18:00", "18:30"),
  L("sat", "09:00", "10:30"), L("sat", "15:00", "16:00"),
  L("sun", "15:00", "16:00"),
];
const AXIS2 = { startMin: m("08:00"), endMin: m("20:00"), pxPerMin: PX };
const BODY = (AXIS2.endMin - AXIS2.startMin) * PX;

// What the browser gives the fit at each size, from R11's captures (the measures in R11-ADMIN S15): the grid's top on
// the page (docTop: 531 at 1024, about 506 from 1280, about 491 at 1440 where the controls share a row), the admin top
// bar (about 61 px) or the phone's header (about 56), the day row without its cue line (84 px; 83 on the phone).
// The 900 px windows are the sizes C7's suite modelled: their day row plus C7's view heights is the room they had.
const SIZES = {
  "1024 x 768": { viewport: 768, docTop: 531, stickyTop: 61, dayRow: 84 },
  "1280 x 720": { viewport: 720, docTop: 506, stickyTop: 61, dayRow: 84 },
  "1280 x 800": { viewport: 800, docTop: 506, stickyTop: 61, dayRow: 84 },
  "1366 x 650": { viewport: 650, docTop: 506, stickyTop: 61, dayRow: 84 },
  "390 x 844": { viewport: 844, docTop: 580, stickyTop: 56, dayRow: 83 },
  "1024 x 900": { viewport: 900, docTop: 531, stickyTop: 61, dayRow: 84 },
  "1280 x 900": { viewport: 900, docTop: 506, stickyTop: 61, dayRow: 84 },
  "1440 x 900": { viewport: 900, docTop: 491, stickyTop: 61, dayRow: 84 },
};

/**
 * The box at a size as TimeGridView's fit makes it (gridBoxHeight; sized to the window, then windowBoxHeight), the cue
 * line as the grid decides it, the hours in view under the day row, and the opening.
 */
function atSize(size) {
  const s = SIZES[size];
  const box = G.gridBoxHeight({ ...s, pxPerMin: PX });
  const height = box.mode === "window"
    ? G.windowBoxHeight({ lessons: WEEK2, first: m("17:30"), firstDay: "tue", axis: AXIS2, height: box.height, dayRow: s.dayRow,
      minHeight: Math.max(G.MIN_BOX, Math.round(s.dayRow + G.USEFUL_HOURS * 60 * PX)) })
    : box.height;
  const maxTopNoLine = BODY + s.dayRow - height;
  const line = G.cueLineNeeded(WEEK2, AXIS2.startMin, PX, maxTopNoLine) ? G.CUE_LINE : 0;
  const view = height - s.dayRow - line;
  const plan = G.openingPlan(WEEK2, m("17:30"), AXIS2, view, "tue");
  return { mode: box.mode, window: box.height, height, line, view, hours: round1(G.hoursInView(height, s.dayRow, line, PX)), plan };
}

/** The old rule (C3-C7), for the comparison: the room left on the first screen, never under 240, else the cap. */
function oldBox(s) {
  const cap = Math.round(Math.max(416, s.viewport * 0.7));
  const room = Math.round(s.viewport - s.docTop - 16);
  return s.docTop < s.viewport - 120 ? Math.max(240, Math.min(room, cap)) : cap;
}

/** What a screen shows at an opening (C7's check): reachable, boxes cut by the top edge, the first lesson whole. */
function check(lessons, first, firstDay, axis, view, plan) {
  const y = (minutes) => (minutes - axis.startMin) * axis.pxPerMin;
  const T = plan.top;
  const maxTop = Math.max(0, y(Math.min(24 * 60, axis.endMin + plan.extendMin)) - view);
  const cut = lessons.filter((l) => !G.endsAbove(l, T, axis.startMin, axis.pxPerMin) && y(l.start) < T - 0.5);
  const anchor = lessons.filter((l) => l.day === firstDay && l.start === first);
  const anchorEnd = Math.max(...anchor.map((l) => y(G.drawnEnd(l.start, l.end))));
  const whole = T <= y(first) - G.OPEN_GAP + 0.5 && T + view >= Math.min(anchorEnd, y(first) - G.OPEN_GAP + view) - 0.5;
  return { reachable: T <= maxTop + 0.5, cut: cut.length, whole };
}

// ---------------------------------------------------------------- 1. the box (S15)
console.log("1. the week grid's box on short windows and phones (R11-ADMIN Major S15)");
{
  const floor = (s) => s.dayRow + G.USEFUL_HOURS * 60 * PX;
  for (const size of ["1024 x 768", "1280 x 720", "1280 x 800", "1366 x 650", "390 x 844"]) {
    const s = SIZES[size];
    const r = atSize(size);
    const before = oldBox(s);
    const beforeHours = round1(G.hoursInView(before, s.dayRow, G.CUE_LINE, PX));
    ok(`${size}: the first screen holds under four hours, so the box is the window under the bar (${r.height} px, was ${before})`,
      r.mode === "window" && r.window === s.viewport - s.stickyTop - G.BOX_GAP && Math.round(s.viewport - s.docTop - 16) < floor(s) &&
        r.height <= r.window && r.height >= r.window - 64,
      JSON.stringify({ r, before }));
    ok(`${size}: once a page scroll brings it under the bar, ${r.hours} hours in view (they were ${beforeHours})`,
      r.hours >= (size === "1366 x 650" ? 7 : size === "390 x 844" ? 10 : 8) && beforeHours <= 2.6, `${r.hours} h, line ${r.line}`);
    const c = check(WEEK2, m("17:30"), "tue", AXIS2, r.view, r.plan);
    ok(`${size}: the opening rule holds in that view (reachable, no box cut, today's 17:30-19:00 whole, no empty hours added)`,
      c.reachable && c.cut === 0 && c.whole && r.plan.extendMin === 0, JSON.stringify({ plan: r.plan, ...c }));
  }
  // The 900 px windows: the room holds four hours, so the box fits the first screen as C3-C7 had it: the same view
  // heights C7's suite opened (270, 294, 309 before the cue line), so C7's openings stand.
  const c7Views = { "1024 x 900": 270, "1280 x 900": 294, "1440 x 900": 309 };
  for (const [size, view] of Object.entries(c7Views)) {
    const s = SIZES[size];
    const r = G.gridBoxHeight({ ...s, pxPerMin: PX });
    ok(`${size}: fitted to the first screen as before (${r.height} px; ${r.height - s.dayRow} px of hours, C7 modelled ${view})`,
      r.mode === "first-screen" && Math.abs(r.height - s.dayRow - view) <= 1 && r.height === oldBox(s), JSON.stringify(r));
  }
  // A phone whose grid starts below the first screen: the window under its header too (the old rule gave 70%).
  const low = G.gridBoxHeight({ viewport: 844, docTop: 1200, stickyTop: 56, dayRow: 83, pxPerMin: PX });
  eq("a grid whose top is below the first screen: the window under the header", low, { height: 844 - 56 - G.BOX_GAP, mode: "window" });
}

// A view nearly as tall as the axis: at 1280 x 800 (723 px, 639 of hours) the opening has one hour of room to move in,
// and the weekend's 09:00-10:30 box lies across all of it, so the rule's last resort ran the axis on by four empty
// hours. windowBoxHeight takes a few pixels off the box instead.
{
  const s = SIZES["1280 x 800"];
  const full = s.viewport - s.stickyTop - G.BOX_GAP;
  const fullPlan = G.openingPlan(WEEK2, m("17:30"), AXIS2, full - s.dayRow, "tue");
  const r = atSize("1280 x 800");
  ok(`1280 x 800: the full window's view would add ${fullPlan.extendMin / 60} empty hours; ${full - r.height} px less adds none`,
    fullPlan.extendMin > 0 && r.plan.extendMin === 0 && full - r.height <= 64 && r.hours >= 9, JSON.stringify({ fullPlan, r }));
  const bad = [];
  for (const [first, day] of [["17:30", "tue"], ["09:00", "sat"], ["15:00", "sun"]]) {
    for (let height = 380; height <= 900; height++) {
      const minHeight = Math.max(G.MIN_BOX, Math.round(84 + G.USEFUL_HOURS * 60 * PX));
      const h = G.windowBoxHeight({ lessons: WEEK2, first: m(first), firstDay: day, axis: AXIS2, height, dayRow: 84, minHeight });
      const line = G.cueLineNeeded(WEEK2, AXIS2.startMin, PX, BODY + 84 - h) ? G.CUE_LINE : 0;
      const plan = G.openingPlan(WEEK2, m(first), AXIS2, h - 84 - line, day);
      if (h > height || (h !== height && (h < minHeight || plan.extendMin !== 0)) || plan.extendMin !== 0) bad.push({ first, height, h, plan });
    }
  }
  ok("every window box 380-900 px, three openings: never taller than the window, never under the floor, no empty hours added",
    bad.length === 0, JSON.stringify(bad.slice(0, 3)));
}

// Every window from 360 to 1400 px tall, the grid's top anywhere from above the page to past the first screen, three
// bars and three day rows: a box that does not fit the first screen is never shorter than the window under the bar,
// a fitted box always holds four hours, and none is under MIN_BOX.
{
  const bad = [];
  let windows = 0, fitted = 0;
  for (let viewport = 360; viewport <= 1400; viewport += 20) {
    for (let docTop = -200; docTop <= viewport + 300; docTop += 25) {
      for (const stickyTop of [0, 56, 61, 120]) {
        for (const dayRow of [56, 84, 112]) {
          const r = G.gridBoxHeight({ viewport, docTop, stickyTop, dayRow, pxPerMin: PX });
          const room = Math.round(viewport - docTop - G.BOX_GAP);
          const floor = Math.round(dayRow + G.USEFUL_HOURS * 60 * PX);
          if (r.height < G.MIN_BOX) bad.push({ viewport, docTop, stickyTop, dayRow, r, why: "under MIN_BOX" });
          if (room < floor && !(r.mode === "window" && r.height >= Math.max(G.MIN_BOX, viewport - stickyTop - G.BOX_GAP)))
            bad.push({ viewport, docTop, stickyTop, dayRow, r, why: "a porthole" });
          if (r.mode === "first-screen" && !(r.height >= floor && r.height <= Math.max(room, G.MIN_BOX)))
            bad.push({ viewport, docTop, stickyTop, dayRow, r, why: "a fitted box without four hours" });
          if (r.mode === "window") windows++; else fitted++;
        }
      }
    }
  }
  ok(`a sweep of ${windows + fitted} windows (${windows} sized to the window, ${fitted} fitted): no porthole, four hours in a fitted box, never under MIN_BOX`,
    bad.length === 0 && windows > 0 && fitted > 0, JSON.stringify(bad.slice(0, 3)));
}

// The mode cannot flip: the day row is part of the floor and can change with the box (a scrollbar narrows the columns
// and a count wraps, at most a caption line). A box sized to the window goes back only past the band.
{
  const base = { viewport: 900, stickyTop: 61, pxPerMin: PX };
  const floor = Math.round(84 + G.USEFUL_HOURS * 60 * PX);
  const docTopFor = (room) => base.viewport - G.BOX_GAP - room;
  eq("sized to the window, the room 10 px past the floor: it stays sized to the window",
    G.gridBoxHeight({ ...base, docTop: docTopFor(floor + 10), dayRow: 84, previous: "window" }).mode, "window");
  eq("... and goes back to the first screen once the room is the band past it",
    G.gridBoxHeight({ ...base, docTop: docTopFor(floor + G.BOX_MODE_BAND), dayRow: 84, previous: "window" }).mode, "first-screen");
  eq("fitted, the room 1 px short of the floor: the window (no porthole kept by the band)",
    G.gridBoxHeight({ ...base, docTop: docTopFor(floor - 1), dayRow: 84, previous: "first-screen" }).mode, "window");
  // A day row 18 px taller while the box is fitted (a scrollbar, a wrapped count) than while it is the window.
  const flips = [];
  for (let room = floor - 40; room <= floor + 60; room++) {
    let mode = null;
    const seen = [];
    for (let i = 0; i < 8; i++) {
      const dayRow = mode === "first-screen" ? 84 + 18 : 84;
      mode = G.gridBoxHeight({ ...base, docTop: docTopFor(room), dayRow, previous: mode }).mode;
      seen.push(mode);
    }
    const changes = seen.slice(1).filter((x, i) => x !== seen[i]).length;
    if (changes > 1) flips.push({ room, seen });
  }
  ok("a day row that grows with the fitted box never makes the box flip back and forth (at most one change)", flips.length === 0,
    JSON.stringify(flips.slice(0, 2)));
}

// ---------------------------------------------------------------- 2. the cue's target (S16)
console.log("2. the \"↑ earlier\" cue's press area (R11-ADMIN Minor S16)");
{
  eq("the line stays 28 px, the press area is 44 px: 16 px of it reach up into the day's button", [G.CUE_LINE, G.CUE_LINE + G.CUE_TARGET_OVERLAP], [28, 44]);
  const grid = src("src/components/calendar/TimeGridView.tsx");
  const classesOf = (re) => (re.exec(grid)?.[1] ?? "").split(/\s+/).filter(Boolean);
  const cue = classesOf(/"(group absolute[^"]*)"/);
  ok("the cue's button sits on the line's bottom and is at least the target's height (it grows up, never down over a lesson)",
    ["absolute", "inset-x-0", "bottom-0", "min-h-hec-target", "items-end"].every((c) => cue.includes(c)) && !cue.includes("top-full"), cue.join(" "));
  ok("the line is its positioning box, 28 px tall", /<div data-cue-line className="relative min-w-0" style=\{\{ height: CUE_LINE \}\}>/.test(grid));
  const count = classesOf(/<span className="(relative z-\[1\][^"]*)">\s*<span className="inline-block">\{countParts\.lessons\}/);
  ok("the day's count stays above the cue's press area (a press on it opens the day)", count.includes("relative") && count.includes("z-[1]"), count.join(" "));
  ok("the focus ring is drawn round the pill", /group-focus-visible:outline-hec-ring/.test(grid) && /focus-visible:outline-none/.test(grid));
}

// ---------------------------------------------------------------- 3. the grid sizes its box by the rule
console.log("3. TimeGridView sizes its box with gridBoxHeight");
{
  const grid = src("src/components/calendar/TimeGridView.tsx");
  ok("the fit asks gridBoxHeight, with the bar's height, the day row without its cue line and the mode it had",
    /const dayRow = Math\.max\(0, \(row\?\.offsetHeight \?\? 0\) - cueLine\);\s*const box = gridBoxHeight\(\{[\s\S]{0,200}stickyTop: stickyTopPx\(\),\s*dayRow,[\s\S]{0,120}previous: boxMode\.current,/.test(grid));
  ok("a box sized to the window goes through windowBoxHeight with the opening's own lesson and day (no empty hours)",
    /const height = box\.mode === "window" \? windowFitRef\.current\(box\.height, dayRow\) : box\.height;/.test(grid) &&
      /windowBoxHeight\(\{\s*lessons: planLessons,\s*first: anchor\.first,\s*firstDay: anchor\.firstDay,/.test(grid) &&
      /const anchor = openingAnchor\(\);\s*if \(anchor === null\) return false;/.test(grid));
  ok("other lessons or a new period size a window box again, before the opening", /if \(boxMode\.current === "window"\) fitRef\.current\(true\);\s*\}, \[lessonsSig\]\);/.test(grid));
  ok("the bar's height is Layout's --hec-sticky-top, measured as Layout does until it is set",
    /getPropertyValue\("--hec-sticky-top"\)/.test(grid) && /querySelectorAll<HTMLElement>\("\[data-hec-sticky-top\]"\)/.test(grid));
  ok("the old first-screen-only rule is gone (no onFirstScreen, no local MIN_BOX)", !/onFirstScreen|const MIN_BOX/.test(grid));
  ok("the box says which rule sized it (data-box-mode) and can be found (data-grid-box)", /el\.dataset\.boxMode = box\.mode/.test(grid) && /data-grid-box=""/.test(grid));
  ok("the opening and the cues still follow every fit", /if \(el\.style\.maxHeight !== next\) el\.style\.maxHeight = next;\s*\/\/[^\n]*\n\s*reopenRef\.current\(\);/.test(grid));
  ok("the stale comment about a cue band over the grid is gone (R11 code quality)", !/leaves the cue's band free/.test(grid));
}

// ---------------------------------------------------------------- 4. Points and rankings (P8)
console.log("4. Points and rankings on the design system (R11-ADMIN Major P8)");
{
  const rows = [
    { points: 10, type: "homework", date: "2026-12-01" },
    { points: 5, type: "participation", date: "2026-12-04" },
    { points: 7, type: "participation", date: "2026-12-04" },
    { points: 3, type: "bonus", date: "2026-12-08" },
    { points: -2, type: "penalty", date: "2026-12-12T09:00:00+07:00" },
    { points: 4, type: "reading_log", date: "2026-12-15" },
  ];
  eq("every kind, in the school's order, others after by name (the old block showed the first two)",
    P.pointsByKind(rows).map((k) => [k.type, k.points, k.count]),
    [["homework", 10, 1], ["participation", 12, 2], ["bonus", 3, 1], ["penalty", -2, 1], ["reading_log", 4, 1]]);
  eq("the total keeps a penalty's minus", P.pointsTotal(rows), 27);
  eq("kinds in sentence case", ["homework", "reading_log", "EXTRA-credit", ""].map(P.kindLabel), ["Homework", "Reading log", "Extra credit", "Other"]);
  eq("a negative figure with a minus sign, never rounded", [P.pointsText(-2), P.pointsText(0), P.pointsText(12)], ["−2", "0", "12"]);
  eq("one entry, two entries", [P.entriesText(1), P.entriesText(2)], ["1 entry", "2 entries"]);
  eq("the month and the axis's days, written out", [P.monthLabel("2026-12"), P.monthLabel("2026-01"), P.dayLabel("2026-12-04"), P.dayLabel("2026-12-12T09:00:00+07:00")],
    ["December 2026", "January 2026", "4 Dec", "12 Dec"]);
  const series = P.runningTotalByDay(rows);
  eq("the running total: one point per day (two entries on 4 Dec are one step)", series.map((p) => [p.label, p.total]),
    [["1 Dec", 10], ["4 Dec", 22], ["8 Dec", 25], ["12 Dec", 23], ["15 Dec", 27]]);
  eq("what a screen reader hears: the figures drawn", P.runningTotalSummary(series, "December 2026"),
    "Running total in December 2026: 10 on 1 Dec, 27 by 15 Dec, on 5 days with points.");
  eq("... one day", P.runningTotalSummary([{ label: "3 Dec", total: 5 }], "December 2026"), "5 points in December 2026, all on 3 Dec.");
  eq("the picker lists the month shown and this month, newest first, each once (its value never blank)",
    P.pickerMonths(["2026-10", null, "2026-12", "2026-10"], "2026-09", "2026-12"), ["2026-12", "2026-10", "2026-09"]);

  const chart = src("src/components/student/PointsBreakdownChart.tsx");
  // C9 (R12-ADMIN P9): the Try again reads the months list again too (one failure, one retry).
  ok("a failed read is an ErrorState with Try again (the read's refetch), never a 0",
    /\} else if \(isError\) \{[\s\S]{0,400}<ErrorState[\s\S]{0,300}onRetry=\{(?:\(\) => void refetch\(\)|\(\) => \{\s*void refetch\(\);)/.test(chart) && !/\|\| 0;/.test(chart) && !/transactions\?\.length \|\| 0/.test(chart));
  ok("loading is a skeleton shaped like the figures and the chart, one spoken status, no spinner",
    /function PointsSkeleton/.test(chart) && /hec-skeleton/.test(chart) && /Loading points/.test(chart) && !/Loader2|animate-spin/.test(chart));
  ok("no month with points is its own state", /<EmptyState[\s\S]{0,120}title=\{`No points in \$\{month\}`\}/.test(chart));
  ok("the figures are Stats in a StatRow and the chart is in ChartFrame; no shadcn cards",
    /<StatRow/.test(chart) && /<Stat\s/.test(chart) && /<ChartFrame/.test(chart) && !/@\/components\/ui\/card|<Card\b/.test(chart));
  ok("the chart's colours are the tokens (chartTheme), never its own palette", /chartTheme\(\)/.test(chart) && !/--chart-\d|var\(--primary\)|text-primary|muted-foreground/.test(chart));
  ok("no recharts draw-in: the chart is revealed once by DataReveal (the fx rules: off under reduced motion and Off)",
    /isAnimationActive=\{false\}/.test(chart) && /<DataReveal id=/.test(chart) && !/<Area(?![^>]*isAnimationActive=\{false\})[^>]*\/>/.test(chart));
  const code = chart.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  ok("no Title Case left (outside the comments that quote the old block)",
    !/Points Breakdown|Total Points|Points Over Time|Points by Type|\(This Class\)|\(All Classes\)/.test(code) && /title="Running total"/.test(code));
  ok("the month picker sizes to its value, which stays on one line", /className="w-auto min-w-\[11rem\] \[&>span\]:whitespace-nowrap"/.test(chart) && !/w-\[180px\]/.test(chart));
  ok("the reads are unchanged (the same keys the points dialogs invalidate)",
    /queryKey: \["point-breakdown", studentId, classId, selectedMonth\]/.test(chart) && /queryKey: \["available-months", studentId, classId\]/.test(chart) &&
      /\.from\("point_transactions"\)\s*\.select\("\*"\)/.test(chart));
  const overview = src("src/components/student/StudentOverviewTab.tsx");
  ok("the class names over each block are headed as \"In class now\" heads them",
    /<h3 className="whitespace-normal break-words font-display text-hec-h2 font-medium text-hec-ink \[hyphens:none\]">\{cls\.name\}<\/h3>/.test(overview));
}

// ---------------------------------------------------------------- 5. the other Minors
console.log("5. the Ended dates (P7), the home, Reception's strip");
{
  const overview = src("src/components/student/StudentOverviewTab.tsx");
  ok("P7: each Ended date stays on one line, the range breaks only before \"to\"",
    /<span className="whitespace-nowrap">\{shortDate\(enrollment\.start_date\)\}<\/span>\{" "\}\s*<span className="whitespace-nowrap">\s*\{enrollment\.end_date \? `to \$\{shortDate\(enrollment\.end_date\)\}` : "to now"\}/.test(overview));
  const home = src("src/components/admin/tabs/OverviewTab.tsx");
  ok("the home's Today has five twelfths from 1280 (a long class name wraps once at 1440)", /stackBelow="xl"\s*ratio="7-5"/.test(home));
  ok("the home's h1 says the page's job to a screen reader", /<span className="sr-only">\. The school today<\/span>/.test(home));
  const reception = src("src/components/admin/tabs/ReceptionTab.tsx");
  ok("Reception's strip: one count grammar (\"On the screen 1 item\", \"Feedback 2 unread\")",
    /label: "On the screen",\s*count: data\.items\.length,\s*countSuffix: data\.items\.length === 1 \? "item" : "items",/.test(reception) && /countSuffix: "unread"/.test(reception));
}

// ---------------------------------------------------------------- 6. capturable states
console.log("6. the states R11 asked to see, from the URL alone");
{
  const index = src("preview/visual-ux/screens/index.ts");
  ok("the c8adm screens are registered", /import \{ C8ADM_SCREENS \} from "\.\/c8adm";/.test(index) && /\.\.\.C8ADM_SCREENS,/.test(index));
  const screens = src("preview/visual-ux/screens/c8adm.ts");
  for (const id of ["c8adm-schedule-week", "c8adm-schedule-week-scrolled", "c8adm-schedule-phone-scrolled", "c8adm-points", "c8adm-points-loading",
    "c8adm-points-failed", "c8adm-points-empty", "c8adm-audit-log", "c8adm-family-add-child"]) {
    ok(`screen ${id} is defined and has a plan`, new RegExp(`"${id}": \\{ find: `).test(screens) && new RegExp(`"${id}": (C\\dADM_SCREENS|C1_PROFILE_SCREENS|\\{)`).test(screens));
  }
  ok("the window never scrolls: a lift on #root, never scrollIntoView; only a part's own box is scrolled",
    /root\.style\.marginTop/.test(screens) && /window\.scrollTo\(0, 0\)/.test(screens) && !/scrollIntoView|scrollTo\(\{/.test(screens) &&
      /el\.scrollTop = plan\.boxScroll/.test(screens) && /setAttribute\("data-preview-ready", ""\)/.test(screens));
  ok("the points states pause and fail only the points read", /pause: \["point_transactions"\]/.test(screens) && /fail: \["point_transactions"\]/.test(screens));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
