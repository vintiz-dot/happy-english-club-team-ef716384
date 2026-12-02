// C9 ADM (Project Aurelia, corrective round 9): R12-ADMIN's Schedule, profile and data-tool findings.
//
// 1. Major S18, pure and in the grid: the key of numbered boxes is in the grid box's sticky header with the day row,
//    counted in `dayRow`: after the page scroll a window-sized box needs (S15), the key is on screen with the days
//    (it was always off screen), the four-hour floor and the opening rule still hold.
// 2. Minor S17, pure (gridLayout.belowWindowCue) and in the grid: "↓ Today 17:30" on the first screen at 1024 x 768,
//    1280 x 720 and on a phone; gone once the page is scrolled; never for a box fitted to the first screen; its press
//    scrolls the page (smooth only at motion full), and nothing scrolls the page on arrival.
// 3. Process P-1, pure and in the preview: the after-scroll capture measures the box as a real scroll does.
// 4. Minor P9 (src/lib/pointsBreakdown.ts, PointsBreakdownChart): no orphan figure, a day-of-month axis, the last
//    level run on, one retry for one failure.
// 5. Minor P10 (ClassLeaderboardShared's heading level) and Minor D1 (src/lib/schoolDateTime.ts, the audit log).
// 6. Code quality (R10, R11, R12): Thead's scroll-box case, as DataTab's audit log and FamilyMembersManager's "Add a
//    child" box use it, in a DOM (jsdom): inside a box that scrolls, `top-0`; on the page, the shell's variable.
// 7. The capturable states (preview/visual-ux/screens/c9adm.ts).
// Pure: no database, no browser (jsdom for section 6). Run: node scripts/pgtest/schedule-grid-c9adm.test.mjs
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import * as nodeModule from "node:module";
import { dirname, join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const dir = mkdtempSync(join(tmpdir(), "schedule-grid-c9adm-"));

async function stripTs(text) {
  if (typeof nodeModule.stripTypeScriptTypes === "function") return nodeModule.stripTypeScriptTypes(text);
  return (await (await import("esbuild")).transform(text, { loader: "ts", format: "esm" })).code;
}
async function load(rel) {
  const js = await stripTs(readFileSync(resolve(repo, rel), "utf8"));
  const file = join(dir, rel.replace(/[\\/]/g, "_").replace(/\.ts$/, ".mjs"));
  writeFileSync(file, js);
  return import(pathToFileURL(file).href);
}
const src = (rel) => readFileSync(resolve(repo, rel), "utf8").replace(/\r\n/g, "\n");

const G = await load("src/components/calendar/lib/gridLayout.ts");
const P = await load("src/lib/pointsBreakdown.ts");
const D = await load("src/lib/schoolDateTime.ts");

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => { const g = JSON.stringify(got), w = JSON.stringify(want); ok(n, g === w, g === w ? "" : `got ${g}, want ${w}`); };

const PX = 32 / 30; // the grid's px per minute
const m = (hhmm) => { const [h, mm] = hhmm.split(":").map(Number); return h * 60 + mm; };
const L = (day, start, end) => ({ day, start: m(start), end: m(end) });
const round1 = (n) => Math.round(n * 10) / 10;

// The preview's week 2 (c5adm-schedule-week-2), today a Tuesday, axis 08:00-20:00, as C7 and C8 modelled it.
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

// R11's measures (C8's suite): the grid box's top on the page with the key ABOVE it, the bar, the day row. The key's
// text is about 25 px on one line and 50 on two (R12-ADMIN S18: two at 1024; one from 1280). Above the box it took
// its text plus 17 px (pb-2, its rule, mb-2); in the header it takes its text plus 13 px (py-1.5, its rule). On a phone
// it is one line now (it scrolls sideways).
const SIZES = {
  "1024 x 768": { viewport: 768, docTop: 531, stickyTop: 61, dayRow: 84, key: 50 },
  "1280 x 720": { viewport: 720, docTop: 506, stickyTop: 61, dayRow: 84, key: 25 },
  "1280 x 800": { viewport: 800, docTop: 506, stickyTop: 61, dayRow: 84, key: 25 },
  "1366 x 650": { viewport: 650, docTop: 506, stickyTop: 61, dayRow: 84, key: 25 },
  "390 x 844": { viewport: 844, docTop: 580, stickyTop: 56, dayRow: 83, key: 25, keyBefore: 50 },
  "1024 x 900": { viewport: 900, docTop: 531, stickyTop: 61, dayRow: 84, key: 50 },
  "1280 x 900": { viewport: 900, docTop: 506, stickyTop: 61, dayRow: 84, key: 25 },
  "1440 x 900": { viewport: 900, docTop: 491, stickyTop: 61, dayRow: 84, key: 25 },
};
const KEY_ABOVE = 17;
const KEY_INSIDE = 13;
/** The C9 geometry: the box starts where the key used to; the header is the key and the day row. */
const c9 = (s) => ({
  viewport: s.viewport,
  stickyTop: s.stickyTop,
  docTop: s.docTop - ((s.keyBefore ?? s.key) + KEY_ABOVE),
  dayRow: s.dayRow + s.key + KEY_INSIDE,
  keyBlock: s.key + KEY_INSIDE,
});

/** The box as the grid's fit makes it, the cue line, the view under the header and the opening. */
function atSize(g, first = m("17:30"), firstDay = "tue") {
  const box = G.gridBoxHeight({ viewport: g.viewport, docTop: g.docTop, stickyTop: g.stickyTop, dayRow: g.dayRow, pxPerMin: PX });
  const height = box.mode === "window"
    ? G.windowBoxHeight({ lessons: WEEK2, first, firstDay, axis: AXIS2, height: box.height, dayRow: g.dayRow,
      minHeight: Math.max(G.MIN_BOX, Math.round(g.dayRow + G.USEFUL_HOURS * 60 * PX)) })
    : box.height;
  const line = G.cueLineNeeded(WEEK2, AXIS2.startMin, PX, BODY + g.dayRow - height) ? G.CUE_LINE : 0;
  const view = height - g.dayRow - line;
  const plan = G.openingPlan(WEEK2, first, AXIS2, view, firstDay);
  return { mode: box.mode, height, line, view, hours: round1(G.hoursInView(height, g.dayRow, line, PX)), plan };
}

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

// ---------------------------------------------------------------- 1. the key in the header (S18)
console.log("1. the key of numbered boxes in the grid's sticky header (R12-ADMIN Major S18)");
{
  for (const size of ["1024 x 768", "1280 x 720", "1280 x 800", "1366 x 650", "390 x 844"]) {
    const s = SIZES[size];
    const g = c9(s);
    const r = atSize(g);
    // One page scroll brings the window-sized box under the bar: its header (the key, then the day row) is at its top.
    const keyTop = g.stickyTop;
    const keyBottom = keyTop + g.keyBlock;
    // C8: the key sat above the box; with the box under the bar its bottom was above the bar's bottom edge.
    const c8KeyBottom = s.stickyTop - 8;
    ok(`${size}: after the page scroll the key is on screen with the days (${keyTop}-${keyBottom} px; C8 ended at ${c8KeyBottom}, under the bar)`,
      r.mode === "window" && r.height <= s.viewport - s.stickyTop - G.BOX_GAP && keyTop >= s.stickyTop && keyBottom + (g.dayRow - g.keyBlock) < s.viewport &&
        c8KeyBottom <= s.stickyTop, JSON.stringify({ r, keyTop, keyBottom }));
    ok(`${size}: with the key counted, ${r.hours} hours in view under the header (four or more; 7.5+ from 1024 x 768, 10 on the phone)`,
      r.hours >= (size === "1366 x 650" ? 6.5 : size === "390 x 844" ? 10 : 7.5) && r.height - r.line - g.dayRow >= G.USEFUL_HOURS * 60 * PX,
      `${r.hours} h, line ${r.line}`);
    const c = check(WEEK2, m("17:30"), "tue", AXIS2, r.view, r.plan);
    ok(`${size}: the opening rule holds in that view (reachable, no box cut, today's 17:30 whole, no empty hours added)`,
      c.reachable && c.cut === 0 && c.whole && r.plan.extendMin === 0, JSON.stringify({ plan: r.plan, ...c }));
  }
  // The 900 px windows: the room still holds the header and four hours, so the box still fits the first screen, with
  // as many hours under its header as C8 gave (the key moved from above the box into it; 4 px less of its padding).
  for (const size of ["1024 x 900", "1280 x 900", "1440 x 900"]) {
    const s = SIZES[size];
    const g = c9(s);
    const now = G.gridBoxHeight({ viewport: g.viewport, docTop: g.docTop, stickyTop: g.stickyTop, dayRow: g.dayRow, pxPerMin: PX });
    const before = G.gridBoxHeight({ viewport: s.viewport, docTop: s.docTop, stickyTop: s.stickyTop, dayRow: s.dayRow, pxPerMin: PX });
    const hoursNow = now.height - g.dayRow;
    const hoursBefore = before.height - s.dayRow;
    ok(`${size}: still fitted to the first screen, ${hoursNow} px of hours under the header (C8: ${hoursBefore})`,
      now.mode === "first-screen" && before.mode === "first-screen" && Math.abs(hoursNow - hoursBefore) <= 4, JSON.stringify({ now, before }));
  }
  // Every scroll of the page from the top to the box under the bar: wherever the hours show, the key shows above them.
  {
    const g = c9(SIZES["1024 x 768"]);
    const bad = [];
    for (let s = 0; s <= g.docTop - g.stickyTop; s += 4) {
      const boxTop = g.docTop - s;
      const hoursTop = boxTop + g.dayRow;
      const hoursShow = hoursTop < g.viewport;
      const keyShows = boxTop >= g.stickyTop - 0.5 && boxTop + g.keyBlock <= g.viewport;
      if (hoursShow && !keyShows) bad.push(s);
    }
    ok("1024 x 768: at every page scroll up to the box under the bar, the key is on screen whenever the hours are", bad.length === 0, bad.slice(0, 5).join(","));
  }

  const grid = src("src/components/calendar/TimeGridView.tsx");
  const at = (re) => { const i = grid.search(re); return i < 0 ? Infinity : i; };
  const box = at(/ref=\{scrollRef\}/);
  const header = at(/<div ref=\{dayRowRef\} data-grid-header="" className="sticky top-0 z-40 bg-hec-surface">/);
  const key = at(/data-grid-key=""/);
  const days = at(/className="grid border-b border-hec-line"/);
  ok("the key is inside the grid's scroll box, in the sticky header the fit measures (dayRowRef), above the day row",
    box < header && header < key && key < days && days < Infinity, JSON.stringify({ box, header, key, days }));
  ok("nothing of the key is left above the box (its old margin and rule outside the box are gone)",
    !/mb-2 flex items-start gap-x-3 border-b border-hec-line px-1 pb-2/.test(grid) && (grid.match(/Numbered boxes:/g) ?? []).length === 1);
  ok("the fit's dayRow is the header less its cue line (the key counted)",
    /const dayRow = Math\.max\(0, \(row\?\.offsetHeight \?\? 0\) - cueLine\);/.test(grid) && /const row = dayRowRef\.current;/.test(grid));
  ok("on a phone the key is one line that scrolls sideways, held at the box's left edge at the box's width",
    /isMobile && "sticky left-0"/.test(grid) && /width: "var\(--grid-box-w, 100%\)"/.test(grid) && /flex-nowrap overflow-x-auto/.test(grid) &&
      /el\.style\.setProperty\("--grid-box-w", boxWidth\)/.test(grid) && /tabIndex=\{isMobile \? 0 : undefined\}/.test(grid));
  ok("a name in the key is never cut: it wraps between words on a wide screen, and scrolls whole on a phone",
    /isMobile \? "whitespace-nowrap" : "whitespace-normal break-words"/.test(grid) && !/truncate|text-ellipsis|line-clamp/.test(grid));
}

// ---------------------------------------------------------------- 2. "↓ Today 17:30" (S17)
console.log("2. \"↓ Today 17:30\" on the first screen (R12-ADMIN Minor S17)");
{
  /** The cue on the first screen (the page at its top) and after the page scroll, as the grid decides them. */
  function cueAt(size) {
    const s = SIZES[size];
    const g = c9(s);
    const r = atSize(g);
    const lessonY = (m("17:30") - AXIS2.startMin) * PX;
    // The header as the grid draws it (the cue line only when the "↑" cues need it), the opening for that view.
    const header = g.dayRow + r.line;
    const top = r.plan.top;
    const first = G.belowWindowCue({ mode: r.mode, room: g.viewport - g.docTop, header, top, lessonY });
    const scrolled = G.belowWindowCue({ mode: r.mode, room: g.viewport - g.stickyTop, header, top, lessonY });
    // Where the lesson is on the first screen: below the window's bottom edge.
    const lessonOnScreen = g.docTop + header + lessonY - top;
    return { first, scrolled, lessonOnScreen, viewport: g.viewport };
  }
  for (const size of ["1024 x 768", "1280 x 720", "1280 x 800", "390 x 844"]) {
    const c = cueAt(size);
    ok(`${size}: on the first screen today's 17:30 is below the window (at ${Math.round(c.lessonOnScreen)} px of ${c.viewport}): the cue shows`,
      c.first && c.lessonOnScreen > c.viewport - G.CUE_PEEK, JSON.stringify(c));
    ok(`${size}: once the page is scrolled to the box, the lesson is in view: the cue goes`, !c.scrolled, JSON.stringify(c));
  }
  for (const size of ["1024 x 900", "1280 x 900", "1440 x 900"]) {
    const g = c9(SIZES[size]);
    const box = G.gridBoxHeight({ viewport: g.viewport, docTop: g.docTop, stickyTop: g.stickyTop, dayRow: g.dayRow, pxPerMin: PX });
    ok(`${size}: a box fitted to the first screen ends on it: no cue`, box.mode === "first-screen" &&
      !G.belowWindowCue({ mode: box.mode, room: 0, header: 200, top: 0, lessonY: 900 }));
  }
  eq("the cue goes once CUE_PEEK (32 px, the lesson's first half hour) of the lesson is above the window's edge",
    [31, 32, 33].map((peek) => G.belowWindowCue({ mode: "window", room: 500, header: 100, top: 0, lessonY: 400 - peek })), [true, false, false]);
  eq("... and is never shown without a box sized to the window", G.belowWindowCue({ mode: null, room: 0, header: 0, top: 0, lessonY: 999 }), false);

  const grid = src("src/components/calendar/TimeGridView.tsx");
  ok("the cue is in the opening day's column, the same button as \"↑ earlier\" (44 px, the ring round the pill)",
    /data-below-cue="" className=\{CUE_BUTTON\}/.test(grid) && /<span ref=\{pillRef\} className=\{CUE_PILL\}>/.test(grid) &&
      /!nearest && belowNow && belowAnchor && belowAnchor\.day === dayKey/.test(grid));
  ok("in the cue line when it is drawn; else in a line of the same height under the header that takes no room",
    /\{cueRoom \? \(\s*<div data-cue-line className="relative min-w-0" style=\{\{ height: CUE_LINE \}\}>[\s\S]{0,1600}\) : \(\s*belowCue\s*\)\}/.test(grid) &&
      /\{!cueRoom && belowCue \? \(\s*<div data-below-line="" className="absolute inset-x-0 top-full min-w-0" style=\{\{ height: CUE_LINE \}\}>/.test(grid) &&
      /<div key=\{dayKey\} className="relative flex min-w-0 flex-col">/.test(grid));
  ok("the cue never draws the cue line itself (no empty band under every day after the page scroll; the grid never moves for it)",
    /const needed = cueLineNeeded\(planLessons, startMin, PX_PER_MIN, el\.scrollHeight - line - el\.clientHeight\);\s*setCueRoom\(\(was\) => \(was === needed \? was : needed\)\);\s*\};/.test(grid) &&
      /\}, \[cueRoom\]\);/.test(grid) && !/belowLine|lineDrawn/.test(grid));
  ok("shown from where the box and the lesson are now (the page's scroll and the grid's own)",
    /room: window\.innerHeight - el\.getBoundingClientRect\(\)\.top,\s*header: dayRowRef\.current\?\.offsetHeight \?\? 0,\s*top: el\.scrollTop,/.test(grid));
  ok("its press scrolls the page so the box sits under the bar, smooth only at motion \"full\" without reduced motion",
    /const top = Math\.max\(0, Math\.round\(el\.getBoundingClientRect\(\)\.top \+ window\.scrollY - stickyTopPx\(\)\)\);\s*window\.scrollTo\(\{ top, behavior: reduce \? "auto" : "smooth" \}\);/.test(grid) &&
      /motion !== "full" \|\|/.test(grid) && /prefers-reduced-motion: reduce/.test(grid));
  ok("the page is never scrolled on arrival: the one window.scrollTo is the press's", (grid.match(/window\.scrollTo\(/g) ?? []).length === 1 &&
    /const showBelow = \(\) => \{[\s\S]{0,1200}window\.scrollTo\(/.test(grid));
  ok("the page's scroll only reads the cue (no fit, no opening, so nothing in the grid moves as the page scrolls)",
    /frame = requestAnimationFrame\(\(\) => readBelowRef\.current\(\)\);\s*\};\s*window\.addEventListener\("scroll", onMove, \{ passive: true \}\);/.test(grid));
  ok("the day's word goes before the pill is cut (\"↓ 17:30\" in a narrow column), measured before the paint",
    /function BelowCue\(/.test(grid) && /const fits = \(full\.current\?\.width \?\? 0\) <= button\.clientWidth - 4;/.test(grid) &&
      /\{withWord \? `\$\{word\} \$\{time\}` : time\}/.test(grid));
  ok("its name says the day, the time and the class, and that it is below the window",
    /label=\{`Show \$\{isToday \? "today's first lesson" : `the first lesson on \$\{day\.format\("dddd D MMMM"\)\}`\}, below the window: /.test(grid));
}

// ---------------------------------------------------------------- 3. the after-scroll capture (P-1)
console.log("3. the after-scroll capture measures what a real scroll does (R12-ADMIN Process P-1)");
{
  // The fit measures the box's top from the document's top: rect.top + window.scrollY. A real scroll by d moves
  // rect.top up by d and scrollY up by d. C8's lift moved rect.top only.
  const s = SIZES["1024 x 768"];
  const g = c9(s);
  const d = g.docTop - g.stickyTop;
  const fitWith = (rectTop, scrollY, previous) =>
    G.gridBoxHeight({ viewport: g.viewport, docTop: rectTop + scrollY, stickyTop: g.stickyTop, dayRow: g.dayRow, pxPerMin: PX, previous });
  const production = fitWith(g.docTop, 0, null);
  const realScroll = fitWith(g.docTop - d, d, production.mode);
  const c8Lift = fitWith(g.docTop - d, 0, production.mode);
  const c9Lift = fitWith(g.docTop - d, d, production.mode); // the lift with window.scrollY answering it
  ok(`a real scroll keeps production's box (${production.mode}, ${production.height} px)`, JSON.stringify(realScroll) === JSON.stringify(production));
  ok(`C8's lift re-fitted it (${c8Lift.mode}, ${c8Lift.height} px: R12's 547 px capture)`, c8Lift.mode === "first-screen" && c8Lift.height < production.height);
  ok("C9's lift (window.scrollY answering the lift) measures as the real scroll", JSON.stringify(c9Lift) === JSON.stringify(production));
  const screens = src("preview/visual-ux/screens/c8adm.ts");
  ok("both -scrolled screens are realScroll plans", /"c8adm-schedule-week-scrolled": \{ find: gridBox, lift: 0, realScroll: true \}/.test(screens) &&
    /"c8adm-schedule-phone-scrolled": \{ find: gridBox, lift: 0, realScroll: true \}/.test(screens));
  ok("window.scrollY and pageYOffset answer the lift, which is a real scroll's distance (under the bar, never past the page's end)",
    /for \(const key of \["scrollY", "pageYOffset"\] as const\)/.test(screens) && /Object\.defineProperty\(window, key, \{ configurable: true, get: \(\) => emulatedScroll \}\)/.test(screens) &&
      /Math\.min\(Math\.round\(el\.getBoundingClientRect\(\)\.top - stickyTop\(\)\), maxScroll\)/.test(screens));
  ok("before data-preview-ready the box's mode and height are checked unchanged (else data-preview-error)",
    /const before = \{ mode: el\.dataset\.boxMode \?\? "", height: el\.style\.maxHeight \};/.test(screens) && /data-preview-error/.test(screens) &&
      /el\.style\.maxHeight !== before\.height/.test(screens));
}

// ---------------------------------------------------------------- 4. Points and rankings (P9)
console.log("4. Points and rankings' residue (R12-ADMIN Minor P9)");
{
  eq("figures per row: never one alone on a last row (5 is 3 + 2)", [2, 3, 4, 5, 6, 7, 8, 9].map(P.statColumns), [2, 3, 4, 3, 3, 4, 4, 3]);
  const series = P.runningTotalByDay([
    { points: 10, type: "homework", date: "2026-12-04" },
    { points: 3, type: "bonus", date: "2026-12-08" },
    { points: 18, type: "homework", date: "2026-12-15" },
  ]);
  eq("the last day drawn: today in this month", P.chartLastDay("2026-12", "2026-12-20", series), 20);
  eq("... the month's end for an earlier month", P.chartLastDay("2026-11", "2026-12-20", [{ day: "2026-11-03" }]), 30);
  eq("... never before the last day with points", P.chartLastDay("2026-12", "2026-12-10", series), 15);
  eq("... February's end", P.chartLastDay("2028-02", "2028-03-01", []), 29);
  const drawn = P.chartPoints(series, 20);
  eq("drawn on the month's days: 0 from the 1st, each day with points, the last level run on to the last day",
    drawn.map((p) => [p.d, p.total, p.entry]), [[1, 0, false], [4, 10, true], [8, 13, true], [15, 31, true], [20, 31, false]]);
  ok("the fill ends at the total (the last point drawn is the month's total)", drawn[drawn.length - 1].total === P.pointsTotal([{ points: 10 }, { points: 3 }, { points: 18 }]));
  eq("a month whose points start on the 1st and end today has no added points", P.chartPoints([{ day: "2026-12-01", total: 5 }], 1).map((p) => [p.d, p.entry]), [[1, true]]);
  eq("the ticks: the 1st and every seventh day, and the last when three or more days on",
    [P.dayTicks(31), P.dayTicks(25), P.dayTicks(2), P.dayTicks(1)], [[1, 8, 15, 22, 29], [1, 8, 15, 22, 25], [1], [1]]);
  eq("a day of the month named as the axis names it", [P.monthDayLabel("2026-12", 8), P.monthDayLabel("2026-09", 30)], ["8 Dec", "30 Sep"]);

  const chart = src("src/components/student/PointsBreakdownChart.tsx");
  ok("the chart's x axis is the month's days (numeric), not equally spaced categories",
    /<XAxis\s+type="number"\s+dataKey="d"\s+domain=\{\[1, Math\.max\(2, lastDay\)\]\}\s+ticks=\{dayTicks\(lastDay\)\}/.test(chart) && !/dataKey="label"/.test(chart) &&
      /<AreaChart data=\{drawn\}/.test(chart));
  ok("a dot only on days with points", /props\.payload\?\.entry &&/.test(chart));
  ok("figures per row by statColumns", /const columns = statColumns\(kinds\.length \+ 1\);/.test(chart) && !/Math\.min\(4, Math\.max\(2, kinds\.length \+ 1\)\)/.test(chart));
  ok("one failure, one retry: Try again reads the months too, and the months line is hidden beside the error",
    /onRetry=\{\(\) => \{\s*void refetch\(\);\s*if \(monthsFailed\) void refetchMonths\(\);\s*\}\}/.test(chart) && /\{monthsFailed && !isError \? \(/.test(chart));
  ok("\"Running total\" a step below the class's name (the h3 size)", /className="\[&_h4\]:text-hec-h3"/.test(chart));
}

// ---------------------------------------------------------------- 5. P10 and D1
console.log("5. the board's heading level (P10), the school's date and time (D1)");
{
  const board = src("src/components/shared/ClassLeaderboardShared.tsx");
  ok("the board's heading level is a prop, h2 by default (the teacher pages unchanged)",
    /headingAs\?: "h2" \| "h3" \| "h4";/.test(board) && /headingAs = "h2",/.test(board) && /<Heading\s/.test(board) && !/<h2[^>]*>Leaderboard<\/h2>/.test(board));
  const overview = src("src/components/student/StudentOverviewTab.tsx");
  ok("the profile's class block passes h4 (inside the class's h3, under the section's h2)", /<ClassLeaderboardShared classId=\{cls\.id\} headingAs="h4" \/>/.test(overview));

  eq("a moment on Hanoi's clock, day first, 24-hour, seconds when asked",
    [D.dateTimeText("2026-12-02T00:27:34Z", { seconds: true }), D.dateTimeText("2026-12-02T00:27:34Z"), D.dateTimeText("2026-12-02T12:05:00Z")],
    ["2 Dec 2026, 07:27:34", "2 Dec 2026, 07:27", "2 Dec 2026, 19:05"]);
  eq("Hanoi's day, not UTC's or the device's (17:30 UTC on 30 Nov is 1 Dec in Hanoi)", D.dateText("2026-11-30T17:30:00Z"), "1 Dec 2026");
  eq("the portal's month names (\"Sep\", never \"Sept\"), midnight as 00", [D.dateText("2026-09-05T03:00:00Z"), D.dateTimeText("2026-09-04T17:00:00Z")],
    ["5 Sep 2026", "5 Sep 2026, 00:00"]);
  eq("nothing for a missing or unreadable value", [D.dateText(null), D.dateText(""), D.dateTimeText("not a date")], ["", "", ""]);
  const data = src("src/components/admin/tabs/DataTab.tsx");
  ok("the raw log writes both its times with dateTimeText (seconds), never the device's toLocaleString",
    (data.match(/dateTimeText\(log\.occurred_at, \{ seconds: true \}\)/g) ?? []).length === 2 && !/toLocaleString\(\)/.test(data));
  ok("the log's View sits on the row's line, its 44 px target reaching up into the cell's padding",
    /<summary className="-mt-3 flex min-h-hec-target items-start rounded-hec-sm pt-3 /.test(data));
  const requests = src("src/components/admin/EnrollmentRequestsManager.tsx");
  ok("enrolment requests write their dates with dateText (Hanoi's day)", /const dateOf = \(iso\?: string \| null\) => dateText\(iso\);/.test(requests) &&
    /const askedOn = dateOf;/.test(requests) && !/toLocaleDateString/.test(requests));
}

// ---------------------------------------------------------------- 6. Thead's scroll-box case, in a DOM
console.log("6. Thead in its own scroll box and on the page (R10/R11/R12 code quality; the primitive is the lead's)");
{
  let JSDOM = null;
  try { ({ JSDOM } = await import("jsdom")); } catch { /* not installed */ }
  if (!JSDOM) {
    ok("jsdom is available for the DOM case", false, "jsdom could not be imported");
  } else {
    const table = src("src/components/aurelia/DataTable.tsx");
    const fn = /function insideScrollBox\(el: HTMLElement\): boolean \{[\s\S]*?\n\}/.exec(table)?.[0] ?? "";
    ok("Thead decides by insideScrollBox, then top-0 in a box and the shell's variable on the page",
      !!fn && /sticky && \(inBox \? "sticky top-0 z-10" : "sticky top-\[var\(--hec-sticky-top,0px\)\] z-10"\)/.test(table));
    const js = (await stripTs(fn)).trim();
    // The two scroll boxes as the screens write them, and the Table's own wrapper (overflow: clip, not a box).
    const auditBox = /<div className="([^"]*overflow-auto[^"]*)">\s*<Table caption="Recent system activity">/.exec(src("src/components/admin/tabs/DataTab.tsx"))?.[1];
    const addChildBox = /<div className="([^"]*overflow-y-auto[^"]*)">/.exec(src("src/components/admin/FamilyMembersManager.tsx"))?.[1];
    const wrapper = "w-full min-w-0 overflow-clip rounded-hec-lg";
    const dom = new JSDOM(`<!doctype html><html><head><style>
      .overflow-auto { overflow: auto; } .overflow-y-auto { overflow-y: auto; } .overflow-clip { overflow: clip; }
      .overflow-x-clip { overflow-x: clip; }
    </style></head><body>
      <main class="min-w-0 flex-1 overflow-x-clip px-4"><section>
        <div id="audit" class="${auditBox}"><div class="${wrapper}"><table><thead id="h1"></thead></table></div></div>
        <div id="add" class="${addChildBox}"><div class="${wrapper}"><table><thead id="h2"></thead></table></div></div>
        <div class="${wrapper}"><table><thead id="h3"></thead></table></div>
      </section></main></body></html>`);
    const win = dom.window;
    const insideScrollBox = new Function("getComputedStyle", `${js}\nreturn insideScrollBox;`)(win.getComputedStyle.bind(win));
    const head = (id) => win.document.getElementById(id);
    ok(`the audit log's box (${auditBox}) is a scroll box: its head sticks to the box's top (top-0)`, !!auditBox && insideScrollBox(head("h1")) === true);
    ok(`the family's "Add a child" box (${addChildBox}) too`, !!addChildBox && insideScrollBox(head("h2")) === true);
    ok("a Table on the page (its wrapper clips, <main> clips sideways): its head sticks under the shell's bar (the variable)", insideScrollBox(head("h3")) === false);
  }
}

// ---------------------------------------------------------------- 7. capturable states
console.log("7. the states R12 asked to see, from the URL alone");
{
  const index = src("preview/visual-ux/screens/index.ts");
  ok("the c9adm screens are registered", /import \{ C9ADM_SCREENS \} from "\.\/c9adm";/.test(index) && /\.\.\.C9ADM_SCREENS,/.test(index));
  const screens = src("preview/visual-ux/screens/c9adm.ts");
  ok("c9adm-home-today lifts to the decisions-and-Today pair from 1280, to Today below it",
    /"c9adm-home-today": C4ADM_SCREENS\["c4adm-home-register"\]/.test(screens) && /return beside \? pair\.grid : pair\.aside;/.test(screens));
  ok("... waits until nothing above the pair is loading, and holds the lift after ready",
    /for \(let n = grid\.previousElementSibling; n; n = n\.previousElementSibling\) if \(!settled\(n\)\) return null;/.test(screens) &&
      /if \(!todayInView\(now\.today\)\) liftTo\(liftTarget\(now\)\);/.test(screens));
  ok("the window never scrolls there: a lift on #root", /root\.style\.marginTop/.test(screens) && !/scrollIntoView|scrollTo\(\{/.test(screens));
  const points = src("preview/visual-ux/screens/c8adm.ts");
  ok("the made-up points are never dated after today (P-4)", /const today = Number\(hanoiToday\(\)\.slice\(8, 10\)\);/.test(points));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
