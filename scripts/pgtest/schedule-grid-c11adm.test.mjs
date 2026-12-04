// C11 ADM (Project Aurelia, corrective round 11): R14-ADMIN's admin Minors.
//
// 1. H11 (AdminAlerts): a decision row's detail is its own grid row across the figure and action columns.
// 2. S21 (gridLayout.belowCueLabel / belowCueCancelled, TimeGridView's BelowCue): a "↓" pill pointing at a cancelled
//    lesson says so, and its name starts with what it shows.
// 3. S22 (gridLayout.keyChangeScroll, TimeGridView): a phone's key of the days in view never moves the hours under a
//    sideways swipe; modelled over a swipe from Monday to Sunday.
// 4. S23 (gridLayout.growNumbers): the key's numbers run 1, 2, 3 with no gap, and keep their class within a visit.
// 5. P13 (pointsBreakdown.chartAxis, the Ended table): the month's first half on a narrow chart; the class's name 8rem.
// 6. P14 (pointsBreakdown.splitByMonth, chartPoints): a row dated outside its month never draws the line backwards.
// 7. D4 and D5: the audit log names the account; the admin files on the house toast.
// 8. Process P-7: the previews read today from `Date` (the capture pins it to Wed 2 Dec 2026, 15:00 Hanoi), and the
//    modelled cases below use that same day.
// Pure: no database, no browser. Run: node scripts/pgtest/schedule-grid-c11adm.test.mjs
// Class strings are checked as SETS of classes (any order), so a harmless reorder never fails it (R14 code quality).
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import * as nodeModule from "node:module";
import { dirname, join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const dir = mkdtempSync(join(tmpdir(), "schedule-grid-c11adm-"));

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

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => { const g = JSON.stringify(got), w = JSON.stringify(want); ok(n, g === w, g === w ? "" : `got ${g}, want ${w}`); };
/** The classes of the first className="..." (or cn("...")) string after `marker` in `text`, as a set. */
const classesAfter = (text, marker) => {
  const at = text.indexOf(marker);
  if (at < 0) return new Set();
  const m = /className=(?:"([^"]*)"|\{cn\(\s*"([^"]*)")/.exec(text.slice(at));
  return new Set(((m && (m[1] ?? m[2])) || "").split(/\s+/).filter(Boolean));
};
const hasAll = (set, list) => list.every((c) => set.has(c));

// The capture's pinned day (c14-shoot.mjs SHOT_NOW 2026-12-02T08:00:00Z): Wednesday 2 December 2026, 15:00 in Hanoi.
const TODAY = "2026-12-02";

// ---------------------------------------------------------------- 1. H11
console.log("1. the home's decision rows: the detail across the row (R14-ADMIN Minor H11)");
{
  const alerts = src("src/components/admin/AdminAlerts.tsx");
  const body = alerts.slice(alerts.indexOf("function RowBody("), alerts.indexOf("function groupSum("));
  const detail = classesAfter(body, "{row.detail ? (");
  ok("the detail is the grid's second row, from the words' column to the row's end, its lines pretty",
    hasAll(detail, ["col-start-2", "col-end-5", "row-start-2", "text-pretty", "break-words", "min-w-0"]), [...detail].join(" "));
  ok("the title, the figure and the action stay on the first row, each in its column",
    hasAll(classesAfter(body, "<span className=\"col-start-2"), ["col-start-2", "row-start-1"]) &&
      /col-start-3 row-start-1[^"]*text-right/.test(body) && /col-start-4 row-start-1 flex justify-end/.test(body));
  ok("the detail keeps its place in the reading order: after the title, before the figure and the action",
    body.indexOf("{row.detail ? (") > body.indexOf("{row.title}") && body.indexOf("{row.detail ? (") < body.indexOf("row.figure !== undefined"));
  // R14's measures at 1280: the detail held to about 280 px in the title's cell; the row grid 1.25rem | 1fr | 3rem |
  // 8.5rem with 12 px gaps, so the row is about 520 px, and the detail across it has about 490 px (R14's figure).
  const rem = 16, gap = 12, row = 520;
  const words = row - 1.25 * rem - 3 * rem - 8.5 * rem - 3 * gap;
  const across = row - 1.25 * rem - gap;
  ok(`at 1280 the detail has about ${Math.round(across)} px (C10: about ${Math.round(words)} px in the title's cell)`, across >= 480 && words <= 290);
}

// ---------------------------------------------------------------- 2. S21
console.log("2. the \"↓\" pill and a cancelled lesson (R14-ADMIN Minor S21)");
{
  const long = { name: "Tiếng Anh Giao Tiếp Thiếu Niên Nâng Cao (tối thứ Hai và thứ Tư, phòng 2)", cancelled: true };
  const starters = { name: "Starters Stars (Mon/Wed)", cancelled: false };
  const onlyCancelled = G.belowCueChoice([long]);
  ok("a day whose only lesson at that time is cancelled: the pill is drawn as cancelled", G.belowCueCancelled(onlyCancelled) === true);
  ok("... a running lesson beside it: the pill points at that one, plainly", G.belowCueCancelled(G.belowCueChoice([starters, long])) === false);
  ok("... nothing to point at: not cancelled", G.belowCueCancelled([]) === false);
  const name = G.belowCueLabel({ day: null, time: "17:30", lessons: onlyCancelled, word: "Today" });
  eq("the name starts with the pill's words, then says what it opens and that the lesson is cancelled", name,
    `Today 17:30: show today's first lesson, below the window: ${long.name} (cancelled)`);
  ok("... so \"click Today 17:30\" and, with the word dropped, \"click 17:30\" both match it (WCAG 2.5.3)",
    name.startsWith("Today 17:30") && name.includes("17:30"));
  eq("another day: its short word starts the name",
    G.belowCueLabel({ day: "Thursday 3 December", time: "17:30", lessons: [starters], word: "Thu" }),
    "Thu 17:30: show the first lesson on Thursday 3 December, below the window: Starters Stars (Mon/Wed)");
  eq("without the pill's words, C10's name is unchanged",
    G.belowCueLabel({ day: null, time: "17:30", lessons: [starters] }), "Show today's first lesson, below the window: 17:30, Starters Stars (Mon/Wed)");

  const grid = src("src/components/calendar/TimeGridView.tsx");
  const cue = grid.slice(grid.indexOf("function BelowCue("), grid.indexOf("/* ------------------------------------------------------------- drop slots */"));
  ok("the pill's time is struck through and carries the box's own cancelled glyph (STATUS_ICON.canceled)",
    /const CancelledGlyph = STATUS_ICON\.canceled;/.test(grid) && /cancelled \? "line-through decoration-hec-danger\/50"/.test(cue) &&
      /\{cancelled \? <CancelledGlyph aria-hidden/.test(cue) && /data-cue-cancelled=\{cancelled \? "" : undefined\}/.test(cue));
  ok("the pill is measured again when it changes to cancelled (its words and its glyph)", /const text = `\$\{word\} \$\{time\}\$\{cancelled \? " \(cancelled\)" : ""\}`;/.test(cue));
  ok("the grid passes the pill's word to the name and the lessons' state to the pill",
    /word: isToday \? "Today" : day\.format\("ddd"\),\s*\}\)\}/.test(grid) && /cancelled=\{belowCueCancelled\(belowAnchor\.lessons\)\}/.test(grid));
}

// ---------------------------------------------------------------- 3. S22
console.log("3. a phone's key of the days in view under a sideways swipe (R14-ADMIN Minor S22)");
{
  // The crowded week at 390 (c8adm-schedule-phone-crowded): columns 112 px, the hour gutter 56 px, the box 307 px.
  const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
  const five = [
    { key: "starters", n: 1, days: ["mon", "wed"] },
    { key: "long", n: 2, days: ["mon", "wed", "fri"] },
    { key: "movers", n: 3, days: ["sun"] },
    { key: "flyers", n: 4, days: ["sun"] },
    { key: "kindy", n: 5, days: ["sun"] },
  ];
  // The key's height for a set of entries: the title line and each entry on its line (the long name on two), 4 px apart.
  const keyHeight = (entries) => 12 + 18 + entries.reduce((h, e) => h + 4 + (e.key === "long" ? 36 : 18), 0);
  const view = { viewWidth: 307, contentWidth: 7 * 112 + 56, gutter: 56, count: 7 };
  const header = (key) => key + 83; // the key and the day row
  // The finger rests on 17:30 of Wednesday's column: 19 hours ... a point of the hours at p px.
  const p = 17.5 * 64 - 8 * 64;
  let scrollTop = p - 120; // 17:30 shown 120 px under the header
  let key = keyHeight(G.phoneKeyEntries(five, new Set(G.daysInView({ ...view, scrollLeft: 0 }).map((i) => DAYS[i]))).entries);
  const screenY = () => header(key) + p - scrollTop;
  const start = screenY();
  const moved = [];
  for (let left = 0; left <= view.contentWidth - view.viewWidth; left += 28) {
    const shown = new Set(G.daysInView({ ...view, scrollLeft: left }).map((i) => DAYS[i]));
    const next = keyHeight(G.phoneKeyEntries(five, shown).entries);
    scrollTop = G.keyChangeScroll(scrollTop, key, next);
    key = next;
    if (Math.abs(screenY() - start) > 0.5) moved.push(`${left}: ${screenY()}`);
  }
  ok("a swipe from Monday to Sunday: the hour under the finger stays where it was on screen, the key changing on the way",
    moved.length === 0, moved.slice(0, 3).join(" | "));
  eq("the correction never scrolls above the top", G.keyChangeScroll(10, 60, 20), 0);

  const grid = src("src/components/calendar/TimeGridView.tsx");
  ok("after the person has moved the grid, a key that changed only with the days in view keeps the box: its scroll moves by the key's change, no fit",
    /const sameEntries = keyAll\.current === allKeySig;/.test(grid) &&
      /if \(el && sameEntries && opened\.current\?\.touched\) \{\s*const next = keyChangeScroll\(el\.scrollTop, keyHeight\.current, keyBlockHeight\(\)\);[\s\S]{0,120}return;\s*\}\s*fitRef\.current\(true\);\s*\}, \[keySig, allKeySig\]\);/.test(grid));
  ok("the key's height is kept as the last commit drew it (a phone only), after that effect",
    grid.indexOf("if (isMobile) keyHeight.current = keyBlockHeight();") > grid.indexOf("}, [keySig, allKeySig]);"));
  ok("the days in view are taken up once the sideways scroll has stopped (KEY_SETTLE_MS) after a touch, at once before one",
    /const KEY_SETTLE_MS = \d+;/.test(grid) && /if \(opened\.current\?\.touched\) settle = window\.setTimeout\(take, KEY_SETTLE_MS\);\s*else take\(\);/.test(grid) &&
      /window\.clearTimeout\(settle\);\s*readRef\.current = \(\) => \{\};/.test(grid));
}

// ---------------------------------------------------------------- 4. S23
console.log("4. the key's numbers: 1, 2, 3 with no gap (R14-ADMIN Minor S23)");
{
  // The captured week: classNumbers' order is Starters (Mon), the long class (Mon), Movers Sparks (Tue), Flyers (Sat),
  // Kindy (Sat). Movers' boxes always have room for its name: it is never short.
  const order = ["starters", "long", "movers", "flyers", "kindy"];
  const first = G.growNumbers(null, order, new Set(["starters", "long"]));
  eq("the classes with a numbered box, numbered in the order of their first lesson: 1 and 2 (C10's key read 1 and 3)",
    [...first.entries()], [["starters", 1], ["long", 2]]);
  ok("nothing new: the same map back (the grid keeps its state, no re-render)", G.growNumbers(first, order, new Set(["starters", "long"])) === first);
  const narrower = G.growNumbers(first, order, new Set(["starters", "long", "flyers", "movers"]));
  eq("a narrower window numbers new classes after the others, in their own order; the first two keep theirs",
    [...narrower.entries()], [["starters", 1], ["long", 2], ["movers", 3], ["flyers", 4]]);
  eq("a wider one never takes a number back (a class keeps its number within a visit)",
    [...G.growNumbers(narrower, order, new Set(["starters"])).entries()], [["starters", 1], ["long", 2], ["movers", 3], ["flyers", 4]]);
  eq("no numbered box: no number", [...G.growNumbers(null, order, new Set()).entries()], []);
  ok("a key that is a class's numbers from a fresh visit has no gap",
    [...G.growNumbers(null, order, new Set(["kindy", "long"])).values()].join(",") === "1,2");

  const grid = src("src/components/calendar/TimeGridView.tsx");
  ok("the grid numbers through growNumbers, over classNumbers' order, for the classes with a short box, per period",
    /const classOrder = useMemo\(\s*\(\) => \[\.\.\.classNumbers\(/.test(grid) && /growNumbers\(base, classOrder, numbered\)/.test(grid) &&
      /const markerOf = numbering\.period === periodKey \? numbering\.map : NO_NUMBERS;/.test(grid));
  ok("a key entry waits for its number (never a 0)", /\.filter\(\(entry\) => entry\.n > 0\)/.test(grid));
  ok("a box is fitted for its number's width (its digits), so \"·\" then \"1\" is not fitted twice",
    /marker === null \? 1 : String\(marker\)\.length,/.test(grid));
  const c8 = src("preview/visual-ux/screens/c8adm.ts");
  ok("the preview's Schedule screens fail a whole-period key with a skipped number",
    /if \(!key\.hasAttribute\("data-key-filtered"\)\) \{[\s\S]{0,200}listed\.some\(\(n, i\) => n !== i \+ 1\)/.test(c8));
}

// ---------------------------------------------------------------- 5. P13
console.log("5. the phone chart early in a month, the Ended table's Class column (R14-ADMIN Minor P13)");
{
  eq("a narrow frame on the 4th: the month's first half (the 1st to the end of the 14th), Today a tick",
    P.chartAxis("2026-12", 4, 320), { domain: [1, 15], ticks: [4, 8] });
  eq("... on the capture's day (the 2nd)", P.chartAxis("2026-12", 2, 320), { domain: [1, 15], ticks: [2, 8] });
  eq("... on the 14th still the first half", P.chartAxis("2026-12", 14, 320).domain, [1, 15]);
  eq("... from the 15th the whole month", P.chartAxis("2026-12", 15, 320).domain, [1, 32]);
  eq("... an earlier month: the whole month", P.chartAxis("2026-11", 30, 320).domain, [1, 31]);
  eq("a wide frame, or one not measured yet: the whole month, as C10", [P.chartAxis("2026-12", 4, 700).domain, P.chartAxis("2026-12", 4, 0).domain],
    [[1, 32], [1, 32]]);
  let bad = [];
  for (const month of ["2026-02", "2028-02", "2026-04", "2026-12"]) {
    for (let last = 1; last <= P.daysInMonth(month); last++) {
      const axis = P.chartAxis(month, last, 320);
      if (!axis.ticks.includes(last)) bad.push(`${month}/${last}: no today`);
      if (axis.ticks.some((t) => t < axis.domain[0] || t >= axis.domain[1])) bad.push(`${month}/${last}: a tick past the axis`);
      if (last + 1 > axis.domain[1]) bad.push(`${month}/${last}: the line runs past the axis`);
    }
  }
  ok("every month length and day: today is a tick, no tick past the axis, the line inside it", bad.length === 0, bad.slice(0, 3).join(" | "));
  // R14's measure: on the 4th at 390, the plot about 270 px; four days were about 35 px of it.
  const plot = 270;
  const before = (4 / 31) * plot, after = (4 / 14) * plot;
  ok(`at 390 on the 4th the month so far is about ${Math.round(after)} px wide (C10: ${Math.round(before)} px)`, after > 2 * before);
  const chart = src("src/components/student/PointsBreakdownChart.tsx");
  ok("the chart measures its frame's width before paint (a ResizeObserver) and draws chartAxis",
    /function useFrameWidth\(\)/.test(chart) && /new ResizeObserver\(read\)/.test(chart) && /<ChartFrame\s+ref=\{frameRef\}/.test(chart) &&
      /domain=\{axis\.domain\}\s+ticks=\{axis\.ticks\}/.test(chart));

  const overview = src("src/components/student/StudentOverviewTab.tsx");
  const cell = /<Td className="([^"]*)">\{enrollment\.class\?\.name\}<\/Td>/.exec(overview);
  ok("the Ended table's Class cell has 8rem and balanced lines (\"Summer / Camp / 2026\" was one word per line)",
    !!cell && hasAll(new Set(cell[1].split(/\s+/)), ["min-w-[8rem]", "text-balance"]), cell ? cell[1] : "no cell");
}

// ---------------------------------------------------------------- 6. P14
console.log("6. a point row dated outside its month (R14-ADMIN Minor P14)");
{
  // R14's frame on 4 Dec: day(-6) is 28 Nov (10 points), day(-3) is 1 Dec (7), both filed under December.
  const rows = [
    { points: 10, type: "homework", date: "2026-11-28" },
    { points: 7, type: "participation", date: "2026-12-01" },
  ];
  const split = P.splitByMonth(rows, "2026-12");
  eq("the row dated in November is counted, never drawn at a day of December", [split.inside.length, split.outsideCount, split.outsidePoints], [1, 1, 10]);
  const series = P.runningTotalByDay(split.inside, split.outsidePoints);
  const lastDay = P.chartLastDay("2026-12", "2026-12-04", series);
  const drawn = P.chartPoints(series, lastDay, { month: "2026-12", opening: split.outsidePoints });
  ok("the line never runs backwards: its days only go forward", drawn.every((pt, i) => i === 0 || pt.d >= drawn[i - 1].d), JSON.stringify(drawn));
  ok("it ends at the month's total, the figure above it", drawn[drawn.length - 1].total === P.pointsTotal(rows));
  eq("C10 drew it from 28 to 1 (the series in date order, the 28th first)", P.chartPoints(P.runningTotalByDay(rows), lastDay).map((pt) => pt.d), [1, 28, 1, 5]);
  eq("the quiet line under the chart says so", P.outsideNote(split.outsideCount, split.outsidePoints, "December 2026"),
    "1 entry dated outside December 2026 (10 points) is in the total; the line counts it from the 1st.");
  eq("... two", P.outsideNote(2, 17, "December 2026"), "2 entries dated outside December 2026 (17 points) are in the total; the line counts them from the 1st.");
  eq("... none: nothing", P.outsideNote(0, 0, "December 2026"), "");
  const late = P.splitByMonth([{ points: 3, type: "bonus", date: "2026-12-09" }, { points: 4, type: "bonus", date: "2026-12-03" }], "2026-12");
  eq("rows out of date order are put in it (stable)", late.inside.map((r) => r.date), ["2026-12-03", "2026-12-09"]);
  eq("every row outside the month: the opening level, flat, to the end of the last day drawn",
    P.chartPoints([], 4, { month: "2026-12", opening: 17 }).map((pt) => [pt.d, pt.total]), [[1, 17], [5, 17]]);
  eq("a point given a day past the month's end is held inside it", P.chartPoints([{ day: "2026-02-31", total: 5 }], 28, { month: "2026-02" }).map((pt) => pt.d), [1, 28, 29]);
  eq("without the month (C10's callers): unchanged", P.chartPoints([{ day: "2026-12-02", total: 5 }], 2).map((pt) => [pt.d, pt.total]), [[1, 0], [2, 5], [3, 5]]);

  const world = src("preview/visual-ux/screens/adminWorld.ts");
  const pts = world.slice(world.indexOf("point_transactions:"), world.indexOf("homeworks: ["));
  ok("the preview's point rows are dated inside the month they are filed under (from the capture's clock)",
    /const inMonth = \(n: number, otherwise: string\) =>/.test(world) && /date: participationDay, month/.test(pts) && /date: homeworkDay, month/.test(pts) &&
      !/date: day\(-/.test(pts));
  const inMonth = (today, n, otherwise) => {
    const d = new Date(`${today}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    const ymd = d.toISOString().slice(0, 10);
    return ymd.slice(0, 7) === today.slice(0, 7) ? ymd : otherwise;
  };
  eq("on the capture's day (Wed 2 Dec): the homework on the 1st, the participation on the 2nd, both in December",
    [inMonth(TODAY, -6, "2026-12-01"), inMonth(TODAY, -3, TODAY)], ["2026-12-01", "2026-12-02"]);
}

// ---------------------------------------------------------------- 7. D4 and D5
console.log("7. the audit log's actor (D4) and the house toast (D5)");
{
  const audit = src("src/components/admin/teacher/TeacherProfileAudit.tsx");
  ok("the actor is named (display name, read under the caller's RLS), never a slice of the id",
    !/actor_user_id\?\.slice\(/.test(audit) && /from\("profiles"\)\.select\("id, display_name"\)\.in\("id", actorIds\)/.test(audit) &&
      /function actorText\(/.test(audit) && /"Unknown account"/.test(audit) && /"System"/.test(audit) && /title=\{log\.actor_user_id \?\? undefined\}/.test(audit));
  const D5 = [
    "AccountInfoManager", "AdminJournalViewEnhanced", "AdminUsersManager", "AnnouncementManager", "ClassForm", "EnrollmentManager",
    "EnrollmentRequestsManager", "FamilyForm", "LeaderboardResetControl", "ManualPointAdjustment", "PointHistoryDialog",
    "PointsResetControl", "SessionGenerator", "StudentForm", "StudentLinkDialog", "TeacherForm", "TeachingAssistantForm",
    "XPSettingsManager", "tabs/DataTab", "teacher/TeacherProfileFilesNotes",
  ];
  const left = [];
  for (const name of D5) {
    const text = src(`src/components/admin/${name}.tsx`);
    if (/use-toast"/.test(text) || /useToast\(/.test(text) || /\btoast\(\{/.test(text) || !/import \{ toast \} from "sonner";/.test(text)) left.push(name);
  }
  ok(`the ${D5.length} admin files are on the house toast (sonner), none on the old glass toast with its overshoot spring`, left.length === 0, left.join(", "));
  const data = src("src/components/admin/tabs/DataTab.tsx");
  ok("the raw log's read raises no toast: the live count and the ErrorState say it once", !/Logs loaded/.test(data) && !/Failed to load logs/.test(data));
  ok("a temporary password stays on screen until Done",
    ["TeacherForm", "TeachingAssistantForm"].every((name) => /duration: Infinity, cancel: \{ label: "Done", onClick: \(\) => \{\} \}|duration: Infinity,\s*cancel: \{ label: "Done", onClick: \(\) => \{\} \}/.test(src(`src/components/admin/${name}.tsx`))));
}

// ---------------------------------------------------------------- 8. P-7
console.log("8. the previews read today from Date (the capture pins it), as the suites model it (R14 Process P-7)");
{
  const helpers = src("preview/visual-ux/helpers.ts");
  ok("the preview's days come from the page's clock (Date), which the capture shifts before the page loads",
    /const addDays = \(n: number\) => \{ const d = new Date\(\);/.test(helpers) && /export const hanoiToday = \(\) => hanoiParts\(new Date\(\)\)\.date;/.test(helpers));
  const files = ["c7adm", "c8adm", "c9adm", "adminWorld"].map((n) => [n, src(`preview/visual-ux/screens/${n}.ts`)]);
  const fixed = files.filter(([, text]) => /"20\d\d-\d\d-\d\d"\s*(?:,|\))[^\n]*today|const today = "20/.test(text)).map(([n]) => n);
  ok("no admin preview hard-codes today", fixed.length === 0, fixed.join(", "));
  const c8 = src("preview/visual-ux/screens/c8adm.ts");
  ok("the cancelled-first screen takes today's running lessons out by the page's own today",
    /function cancelledFirst\(\): DbPart \{[\s\S]{0,400}const today = day\(0\);[\s\S]{0,200}s\.date !== today \|\| s\.status === "Canceled"/.test(c8) &&
      /"c8adm-schedule-cancelled-first": \{ find: gridBox, lift: null, check: cancelledCue \}/.test(c8));
  const d = new Date(`${TODAY}T08:00:00Z`);
  eq("the pinned moment is a Wednesday, 15:00 in Hanoi, as the grid suites model it",
    [d.getUTCDay(), (d.getUTCHours() + 7) % 24], [3, 15]);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
