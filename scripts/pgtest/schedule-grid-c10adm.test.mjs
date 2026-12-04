// C10 ADM (Project Aurelia, corrective round 10): R13-ADMIN's admin findings.
//
// 1. Major S19, pure and in the grid: on a phone the key of numbered boxes wraps onto lines (every entry readable, no
//    sideways scroll); a long period lists the classes numbered on the day columns in view; the key's lines are counted
//    in `dayRow` (the box's width is set before the header is measured), and the hours after the page scroll still hold.
// 2. Minor S20 (gridLayout.belowCueChoice / belowCueLabel): the "↓" cue names the lessons that run, "lessons" for two,
//    "(cancelled)" only when nothing at that time runs.
// 3. Minor P11 (src/lib/pointsBreakdown.ts, PointsBreakdownChart): a day is an interval; the last day's step has a
//    day's width at the total (points given today included); the whole month's axis; the last day drawn always
//    labelled; no figure alone on a phone's last row.
// 4. Minor P12 (src/lib/personTitle.ts, the Ended table): the teacher's title kept with the name; the rate's note held.
// 5. Minor H10 (TodayAgenda): the time above the name below 26rem, so the long name takes two lines at 1280.
// 6. Minors D2 and D3: the teacher profile's audit log (and three other admin screens) on Hanoi's clock; every "View"
//    in the raw log named for its row.
// 7. Process (R13 P-2, P-6): the preview screens set data-preview-error when their state is not in place.
// Pure: no database, no browser. Run: node scripts/pgtest/schedule-grid-c10adm.test.mjs
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import * as nodeModule from "node:module";
import { dirname, join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const dir = mkdtempSync(join(tmpdir(), "schedule-grid-c10adm-"));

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
const T = await load("src/lib/personTitle.ts");

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => { const g = JSON.stringify(got), w = JSON.stringify(want); ok(n, g === w, g === w ? "" : `got ${g}, want ${w}`); };

const PX = 32 / 30; // the grid's px per minute
const m = (hhmm) => { const [h, mm] = hhmm.split(":").map(Number); return h * 60 + mm; };
const L = (day, start, end) => ({ day, start: m(start), end: m(end) });
const round1 = (n) => Math.round(n * 10) / 10;

// The captured week (c8adm-schedule-week: c5adm's week 2), today a Wednesday as in R13's captures; axis 08:00-20:00.
// Mon and Wed 17:30 hold Starters Stars and the long class (Wed's cancelled); Sat 09:00, Sat and Sun 15:00.
const WEEK = [
  L("mon", "17:30", "19:00"), L("mon", "17:30", "19:00"),
  L("tue", "17:30", "19:00"),
  L("wed", "17:30", "19:00"), L("wed", "17:30", "19:00"),
  L("thu", "17:30", "19:00"),
  L("fri", "18:00", "18:30"),
  L("sat", "09:00", "10:30"), L("sat", "15:00", "16:00"),
  L("sun", "15:00", "16:00"),
];
const AXIS = { startMin: m("08:00"), endMin: m("20:00"), pxPerMin: PX };
const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

// ---------------------------------------------------------------- 1. the phone's key (S19)
console.log("1. the key of numbered boxes on a phone: every entry readable, no sideways scroll (R13-ADMIN Major S19)");
{
  // R13's 390 capture: the box from x 42 to 349 (307 px), the hour gutter 56 px, columns 112 px, opened at Wednesday.
  const phone = { scrollLeft: 2 * 112, viewWidth: 307, contentWidth: 7 * 112 + 56, gutter: 56, count: 7 };
  const shown = G.daysInView(phone).map((i) => DAYS[i]);
  eq("at 390, opened at Wednesday: Wednesday, Thursday and the edge of Friday are in view", shown, ["wed", "thu", "fri"]);
  eq("scrolled to the week's end: Friday's edge, Saturday and Sunday", G.daysInView({ ...phone, scrollLeft: 7 * 112 + 56 - 307 }).map((i) => DAYS[i]), ["fri", "sat", "sun"]);
  eq("nothing measured yet (no width): every day, so the key never lists less than the view shows",
    [G.daysInView({ ...phone, viewWidth: 0 }).length, G.daysInView({ ...phone, contentWidth: 56 }).length], [7, 7]);
  eq("a wide screen's week (no sideways scroll): every day", G.daysInView({ scrollLeft: 0, viewWidth: 900, contentWidth: 900, gutter: 56, count: 7 }).length, 7);

  // The captured week's numbered boxes at 390: 1 Starters Stars (Mon, Wed), 2 the long class (Mon, Wed, Fri).
  const two = [
    { key: "starters", n: 1, days: ["mon", "wed"] },
    { key: "long", n: 2, days: ["mon", "wed", "fri"] },
  ];
  const inView = new Set(shown);
  const listed = G.phoneKeyEntries(two, inView);
  const drawnInView = new Set(two.filter((e) => e.days.some((d) => inView.has(d))).map((e) => e.n));
  ok("two numbered classes at 390: every number drawn in the view has its entry in the key (C9 showed entry 1 only)",
    [...drawnInView].every((n) => listed.entries.some((e) => e.n === n)) && listed.entries.length === 2 && !listed.filtered,
    JSON.stringify({ drawnInView: [...drawnInView], listed }));
  // A long period: five numbered classes (c8adm-schedule-phone-crowded: three to a slot on Sunday).
  const five = [...two, { key: "movers", n: 3, days: ["sun"] }, { key: "flyers", n: 4, days: ["sun"] }, { key: "kindy", n: 5, days: ["sun"] }];
  const crowded = G.phoneKeyEntries(five, inView);
  eq("five numbered classes: the key lists those numbered on the days in view, and says it is filtered",
    [crowded.entries.map((e) => e.n), crowded.filtered], [[1, 2], true]);
  const weekEnd = G.phoneKeyEntries(five, new Set(["fri", "sat", "sun"]));
  eq("... scrolled to Sunday: the long class (Friday's edge) and Sunday's three", weekEnd.entries.map((e) => e.n), [2, 3, 4, 5]);
  eq("... until the view is measured, every entry", G.phoneKeyEntries(five, null).entries.length, 5);
  for (const set of [inView, new Set(["fri", "sat", "sun"]), new Set(["mon", "tue"])]) {
    const r = G.phoneKeyEntries(five, set);
    const need = five.filter((e) => e.days.some((d) => set.has(d))).map((e) => e.n);
    ok(`... every number drawn on ${[...set].join("/")} is named (${need.join(", ") || "none"})`, need.every((n) => r.entries.some((e) => e.n === n)));
  }
  eq("up to KEY_PHONE_ALL (3) classes the key lists all of them", [G.KEY_PHONE_ALL, G.phoneKeyEntries(five.slice(0, 3), new Set(["tue"])).entries.length], [3, 3]);

  // The phone after the page scroll, the key now wrapped: its title, entry 1 on one line, entry 2 on two (R13: "Tiếng Anh
  // Giao Tiếp Thiếu Niên Nâng Cao (tối thứ Hai và thứ Tư, phòng 2)" at about 300 px). C9's suite: the day row 83 px, the
  // key block its text plus 13 px; caption lines of about 18 px, 4 px between them.
  const keyText = 18 + 4 + 18 + 4 + 36;
  const g = { viewport: 844, stickyTop: 56, dayRow: 83 + keyText + 13 };
  const box = G.gridBoxHeight({ viewport: g.viewport, docTop: 600, stickyTop: g.stickyTop, dayRow: g.dayRow, pxPerMin: PX });
  const height = box.mode === "window"
    ? G.windowBoxHeight({ lessons: WEEK, first: m("17:30"), firstDay: "wed", axis: AXIS, height: box.height, dayRow: g.dayRow,
      minHeight: Math.max(G.MIN_BOX, Math.round(g.dayRow + G.USEFUL_HOURS * 60 * PX)) })
    : box.height;
  const body = (AXIS.endMin - AXIS.startMin) * PX;
  const line = G.cueLineNeeded(WEEK, AXIS.startMin, PX, body + g.dayRow - height) ? G.CUE_LINE : 0;
  const view = height - g.dayRow - line;
  const plan = G.openingPlan(WEEK, m("17:30"), AXIS, view, "wed");
  const hours = round1(G.hoursInView(height, g.dayRow, line, PX));
  ok(`390 x 844 after the page scroll, the key on four lines: ${hours} hours in view under the header (C9: 10.2 with one line)`,
    box.mode === "window" && hours >= 8.5 && height <= g.viewport - g.stickyTop - G.BOX_GAP, JSON.stringify({ box, height, line, hours }));
  const y = (mm) => (mm - AXIS.startMin) * PX;
  ok("... and the opening rule holds: today's 17:30 whole in view, no empty hours added",
    plan.extendMin === 0 && plan.top <= y(m("17:30")) - G.OPEN_GAP + 0.5 && plan.top + view >= y(m("19:00")) - 0.5, JSON.stringify({ plan, view }));

  const grid = src("src/components/calendar/TimeGridView.tsx");
  const keyBlock = grid.slice(grid.indexOf('data-grid-key=""'), grid.indexOf('data-day-grid=""'));
  ok("on a phone the key wraps: no sideways scroll, no one-line list, no nowrap name",
    !!keyBlock && !/overflow-x-auto|flex-nowrap|whitespace-nowrap|shrink-0" : "max-w-full"/.test(keyBlock) &&
      /className="flex min-w-0 flex-1 flex-wrap gap-x-4 gap-y-1"/.test(keyBlock) && /className="flex min-w-0 max-w-full items-start gap-1\.5"/.test(keyBlock) &&
      /<span className="min-w-0 whitespace-normal break-words \[hyphens:none\] text-hec-caption font-medium text-hec-ink">/.test(keyBlock));
  ok("its title above the names on a phone, beside them on a wide screen; held at the box's left edge at the box's width",
    /isMobile \? "sticky left-0 flex-col gap-y-1" : "items-start gap-x-3"/.test(keyBlock) && /style=\{isMobile \? \{ width: "var\(--grid-box-w, 100%\)" \} : undefined\}/.test(keyBlock));
  ok("a filtered key says so, in its title and its list's name",
    /\{phoneKey\.filtered \? "Numbered boxes on the days in view:" : "Numbered boxes:"\}/.test(keyBlock) &&
      /phoneKey\.filtered \? "Class names for the numbered boxes on the days in view" : "Class names for the numbered boxes"/.test(keyBlock) &&
      /data-key-filtered=\{phoneKey\.filtered \? "" : undefined\}/.test(keyBlock));
  const fit = grid.slice(grid.indexOf("const fit = (force: boolean) => {"), grid.indexOf("fitRef.current = fit;"));
  ok("the fit sets the box's width before it measures the header, so the phone key's lines are counted in dayRow",
    fit.indexOf('el.style.setProperty("--grid-box-w", boxWidth)') > 0 &&
      fit.indexOf('el.style.setProperty("--grid-box-w", boxWidth)') < fit.indexOf("const row = dayRowRef.current;") &&
      fit.indexOf("const row = dayRowRef.current;") < fit.indexOf("const dayRow = Math.max(0, (row?.offsetHeight ?? 0) - cueLine);"));
  ok("the days in view are read on the box's scroll (a phone only), set only when they change",
    /if \(isMobile\) \{\s*const gutterCell = dayRowRef\.current\?\.querySelector<HTMLElement>\("\[data-day-grid\]"\)\?\.firstElementChild;\s*const shown = daysInView\(\{\s*scrollLeft: el\.scrollLeft,/.test(grid) &&
      /setInViewSig\(\(was\) => \(was === shown \? was : shown\)\);/.test(grid) && /\}, \[dayKeys, byDate, startMin, isMobile\]\);/.test(grid));
  ok("the phone's key is phoneKeyEntries of every entry (each with its days); a wide screen's lists every entry",
    /isMobile \? phoneKeyEntries\(allKeyEntries, inViewDays\) : \{ entries: allKeyEntries, filtered: false \}/.test(grid) &&
      /entry\.days\.add\(event\.date\);/.test(grid) && /const keyEntries = phoneKey\.entries;/.test(grid));
  ok("the box's markers carry data-class-marker for the preview's own check", /data-class-marker=""/.test(grid));
}

// ---------------------------------------------------------------- 2. the "↓" cue's name (S20)
console.log("2. the \"↓\" cue names the lessons that run (R13-ADMIN Minor S20)");
{
  const starters = { name: "Starters Stars (Mon/Wed)", cancelled: false };
  const long = { name: "Tiếng Anh Giao Tiếp Thiếu Niên Nâng Cao (tối thứ Hai và thứ Tư, phòng 2)", cancelled: true };
  const movers = { name: "Movers Sparks (Tue/Thu)", cancelled: false };
  eq("the captured Wednesday (17:30 Starters Stars and a cancelled lesson): only the running one", G.belowCueChoice([starters, long]), [starters]);
  eq("... named as today's first lesson, the cancelled one left out",
    G.belowCueLabel({ day: null, time: "17:30", lessons: G.belowCueChoice([starters, long]) }),
    "Show today's first lesson, below the window: 17:30, Starters Stars (Mon/Wed)");
  eq("two running lessons: \"lessons\", joined with \"and\"",
    G.belowCueLabel({ day: null, time: "17:30", lessons: G.belowCueChoice([starters, movers, long]) }),
    "Show today's first lessons, below the window: 17:30, Starters Stars (Mon/Wed) and Movers Sparks (Tue/Thu)");
  eq("only cancelled lessons at that time: they are named, each said to be cancelled",
    G.belowCueLabel({ day: null, time: "17:30", lessons: G.belowCueChoice([long]) }),
    `Show today's first lesson, below the window: 17:30, ${long.name} (cancelled)`);
  eq("another day: its words, three names as a list",
    G.belowCueLabel({ day: "Thursday 3 December", time: "17:30", lessons: [starters, movers, { name: "Flyers Comets", cancelled: false }] }),
    "Show the first lessons on Thursday 3 December, below the window: 17:30, Starters Stars (Mon/Wed), Movers Sparks (Tue/Thu) and Flyers Comets");

  const grid = src("src/components/calendar/TimeGridView.tsx");
  ok("the cue's lessons are belowCueChoice of those at the opening's minute, cancelled by the boxes' own status",
    /const lessons = belowCueChoice\(at\.map\(\(event\) => \(\{ event, cancelled: getStatusKey\(event\) === "canceled" \}\)\)\);/.test(grid));
  ok("its name is belowCueLabel; its time and its focus are the chosen lessons'",
    /label=\{belowCueLabel\(\{\s*day: isToday \? null : day\.format\("dddd D MMMM"\),\s*time: formatTime\(belowAnchor\.lessons\[0\]\.event\.start_time\),\s*lessons: belowAnchor\.lessons\.map\(\(lesson\) => \(\{ name: lesson\.event\.class_name, cancelled: lesson\.cancelled \}\)\),/.test(grid) &&
      /const ids = new Set\(belowAnchor\.lessons\.map\(\(lesson\) => lesson\.event\.id\)\);/.test(grid));
  ok("the grid's opening keeps its rule (openingMinutes, cancelled lessons counted)", /const first = openingMinutes\(events, todayKey\);/.test(grid));
}

// ---------------------------------------------------------------- 3. the running total (P11)
console.log("3. the running total's last step and the figures on a phone (R13-ADMIN Minor P11)");
{
  // Points given today (the 2nd): R13's c9-points-1280, the fill at 25, the total 31.
  const series = [{ day: "2026-12-01", total: 25 }, { day: "2026-12-02", total: 31 }];
  const lastDay = P.chartLastDay("2026-12", "2026-12-02", series);
  const drawn = P.chartPoints(series, lastDay);
  eq("points given today: the last level runs to the end of today, a day wide, at the total",
    drawn.map((p) => [p.d, p.total, p.entry]), [[1, 25, true], [2, 31, true], [3, 31, false]]);
  const lastStep = drawn[drawn.length - 1].d - drawn[drawn.length - 2].d;
  ok("... the step to 31 has a day's width (C9: none, an edge at the chart's right side)", lastStep === 1 && drawn[drawn.length - 1].total === 31);
  eq("a past month whose last points are on its last day: run on to the month's end", P.chartPoints([{ day: "2026-11-30", total: 9 }], 30).map((p) => [p.d, p.total]),
    [[1, 0], [30, 9], [31, 9]]);
  eq("the axis is the whole month (the end of its last day): December, February 2028, an unreadable key",
    [P.chartDomain("2026-12"), P.chartDomain("2028-02"), P.chartDomain("x")], [[1, 32], [1, 30], [1, 32]]);
  ok("nothing is drawn after the last day drawn (today in this month)", drawn.every((p) => p.d <= lastDay + 1));
  eq("the ticks always name the last day drawn: the 2nd, the 25th, the month's end",
    [P.dayTicks(31, 2), P.dayTicks(31, 25), P.dayTicks(30)], [[2, 8, 15, 22, 29], [1, 8, 15, 25, 29], [1, 8, 15, 22, 30]]);
  let tooClose = [];
  for (const daysIn of [28, 29, 30, 31]) {
    for (let last = 1; last <= daysIn; last++) {
      const ticks = P.dayTicks(daysIn, last);
      if (!ticks.includes(last)) tooClose.push(`${daysIn}/${last}: no last`);
      for (let i = 1; i < ticks.length; i++) if (ticks[i] - ticks[i - 1] < 4) tooClose.push(`${daysIn}/${last}: ${ticks.join(",")}`);
    }
  }
  ok("for every month length and every last day: the last day drawn is a tick, and no two ticks are under four days apart",
    tooClose.length === 0, tooClose.slice(0, 4).join(" | "));

  // The figures: StatRow is two to a row on a phone, and from sm to lg for 2 or 4 columns.
  const phoneRows = (n, span) => {
    const cells = n + (span ? 1 : 0);
    return cells % 2 === 0 ? "full" : "one alone";
  };
  const alone = [];
  for (let n = 2; n <= 9; n++) {
    const columns = P.statColumns(n);
    const spans = P.totalSpans(n, columns);
    if (phoneRows(n, spans.phone) !== "full") alone.push(`phone ${n}`);
    if (columns !== 3 && phoneRows(n, spans.small) !== "full") alone.push(`sm ${n}`);
  }
  ok("no figure alone on a last row on a phone or from sm to lg, two to nine figures (five: 1 + 2 + 2)", alone.length === 0, alone.join(", "));
  eq("five figures: Total spans the phone's row; three to a row from sm", P.totalSpans(5, P.statColumns(5)), { phone: true, small: false });

  const chart = src("src/components/student/PointsBreakdownChart.tsx");
  ok("the chart's axis is chartDomain, its ticks dayTicks of the month and the last day drawn, today named \"Today\"",
    // C11 (R14-ADMIN Minor P13): chartAxis wraps chartDomain and dayTicks (the month's first half on a narrow frame).
    /const axis = chartAxis\(selectedMonth, lastDay, frameWidth\);/.test(chart) && /return \{ domain: whole, ticks \};/.test(src("src/lib/pointsBreakdown.ts")) &&
      /domain=\{axis\.domain\}\s+ticks=\{axis\.ticks\}/.test(chart) && /const tickLabel = \(d: number\) => \(d === todayDay \? "Today" : monthDayLabel\(selectedMonth, d\)\);/.test(chart));
  ok("the tooltip names the closing point as the last day drawn, never the day after",
    /labelFormatter=\{\(d\) => monthDayLabel\(selectedMonth, Math\.min\(Number\(d\), lastDay\)\)\}/.test(chart));
  ok("Total spans the row where the count is odd (literal classes, so Tailwind builds them)",
    /spans\.phone && "max-sm:\[&>\*:first-child\]:col-span-2"/.test(chart) && /spans\.small && "sm:max-lg:\[&>\*:first-child\]:col-span-2"/.test(chart) &&
      /const spans = totalSpans\(kinds\.length \+ 1, columns\);/.test(chart));
  const stat = src("src/components/aurelia/Stat.tsx");
  ok("StatRow is as totalSpans assumes: two to a phone row, sm two for 2 and 4, three for 3",
    /phoneColumns === 1 \? "grid-cols-1" : "grid-cols-2"/.test(stat) && /2: "sm:grid-cols-2",\s*3: "sm:grid-cols-3",\s*4: "sm:grid-cols-2",/.test(stat));
}

// ---------------------------------------------------------------- 4. the Ended table (P12)
console.log("4. the teacher's title kept with the name in the Ended table (R13-ADMIN Minor P12)");
{
  const NB = " ";
  eq("a leading title is joined to the next word by a no-break space",
    ["Thầy Hoàng Minh Tuấn", "Cô Trần Thu Hà", "Ms. Anna Lee", "MR John Smith"].map(T.keepTitleWithName),
    [`Thầy${NB}Hoàng Minh Tuấn`, `Cô${NB}Trần Thu Hà`, `Ms.${NB}Anna Lee`, `MR${NB}John Smith`]);
  eq("a decomposed (NFD) title is still a title, the text kept as it came",
    T.keepTitleWithName("Thầy Hoàng".normalize("NFD")), `${"Thầy".normalize("NFD")}${NB}${"Hoàng".normalize("NFD")}`);
  eq("a name without a title, a title alone, nothing: unchanged",
    [T.keepTitleWithName("Nguyễn Văn An"), T.keepTitleWithName("Thầy"), T.keepTitleWithName(null), T.keepTitleWithName("")], ["Nguyễn Văn An", "Thầy", "", ""]);
  ok("only one space changes; the name's text is the same", T.keepTitleWithName("Thầy Hoàng Minh Tuấn").replace(NB, " ") === "Thầy Hoàng Minh Tuấn");
  const overview = src("src/components/student/StudentOverviewTab.tsx");
  ok("the Ended table's Teacher cell keeps the title with the name and balances its lines",
    /<Td className="text-balance">\{keepTitleWithName\(enrollment\.class\?\.default_teacher\?\.full_name\) \|\| "Not set"\}<\/Td>/.test(overview) &&
      /import \{ keepTitleWithName \} from "@\/lib\/personTitle";/.test(overview));
  ok("the session rate's stacked note is held to 11rem, so it no longer claims the table's width",
    /<TdNum className="whitespace-normal">\s*<span className="inline-block max-w-\[11rem\] align-top">\s*<SessionRate enrollment=\{enrollment\}/.test(overview));
}

// ---------------------------------------------------------------- 5. Today at 1280 (H10)
console.log("5. Today's rows at 1280 (R13-ADMIN Minor H10)");
{
  const agenda = src("src/components/admin/TodayAgenda.tsx");
  const code = agenda.replace(/\/\*[\s\S]*?\*\//g, "");
  ok("the row is side by side from a 26rem container (its five classes), never from 20rem",
    (code.match(/\[@container\(min-width:26rem\)\]/g) ?? []).length === 5 && !/min-width:20rem/.test(code));
  // R13's measures: Today's column about 360 px at 1280 (the 7-5 split's narrowest width), about 425 px at 1440, the
  // whole width (about 700 px) at 1024. The time column 5.5rem and a 12 px gap; the chevron 1rem and a 12 px gap.
  const REM = 16;
  const nameWidth = (container) => (container >= 26 * REM ? container - 5.5 * REM - 12 - 1 * REM - 12 : container - 1 * REM - 12);
  const LONG = 540; // the long class name's width in px (R13: about 540)
  const lines = (w) => Math.ceil(LONG / w);
  eq("at 1280 the time sits above the name: about 332 px for it, two lines (C9: about 240 px, three)", [nameWidth(360), lines(nameWidth(360))], [332, 2]);
  eq("at 1440 the time stays beside the name (two lines, as R13 saw); at 1024 too", [nameWidth(425) < 425 - 100, lines(nameWidth(425)), nameWidth(700) > 500], [true, 2, true]);
}

// ---------------------------------------------------------------- 6. D2 and D3
console.log("6. the school's clock in the admin screens (D2) and the raw log's View names (D3)");
{
  const audit = src("src/components/admin/teacher/TeacherProfileAudit.tsx");
  ok("the teacher profile's audit log writes its times with dateTimeText (seconds), never the device's",
    (audit.match(/dateTimeText\(log\.occurred_at, \{ seconds: true \}\)/g) ?? []).length === 2 && !/toLocale(Date)?String\(/.test(audit) &&
      /import \{ dateTimeText \} from "@\/lib\/schoolDateTime";/.test(audit));
  for (const [file, fn] of [
    ["src/components/admin/assignments/AssignmentByStudentView.tsx", "dateText"],
    ["src/components/admin/tabs/AuditClipsTab.tsx", "dateText"],
    ["src/components/admin/DemoAccessManager.tsx", "dateTimeText"],
  ]) {
    const text = src(file);
    ok(`${file.split("/").pop()} writes its date with ${fn} (Hanoi's clock), not toLocale*String`,
      new RegExp(`import \\{ ${fn} \\} from "@/lib/schoolDateTime";`).test(text) && !/\.toLocale(Date)?String\(/.test(text));
  }
  const data = src("src/components/admin/tabs/DataTab.tsx");
  ok("each table View is named for its row: the action, the entity and the time",
    /View\s*<span className="sr-only">\s*\{` the change: \$\{log\.action\} \$\{log\.entity\}, \$\{dateTimeText\(log\.occurred_at, \{ seconds: true \}\)\}`\}\s*<\/span>\s*<\/summary>/.test(data));
  ok("the phone rows' View details too, with the focus ring the table's View has",
    /View details\s*<span className="sr-only">\s*\{` of the change: \$\{log\.action\} \$\{log\.entity\}, \$\{dateTimeText\(log\.occurred_at, \{ seconds: true \}\)\}`\}/.test(data) &&
      /<summary className="flex min-h-hec-target items-center rounded-hec-sm text-hec-caption text-hec-brass focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring">/.test(data));
}

// ---------------------------------------------------------------- 7. the screens' own checks (Process)
console.log("7. the preview screens say when their state is not in place (R13 Process P-2, P-6)");
{
  const c7 = src("preview/visual-ux/screens/c7adm.ts");
  const c8 = src("preview/visual-ux/screens/c8adm.ts");
  const c9 = src("preview/visual-ux/screens/c9adm.ts");
  for (const [name, text] of [["c7adm", c7], ["c8adm", c8], ["c9adm", c9]]) {
    ok(`${name}: a part that never settles sets data-preview-error (not only a console line)`,
      /fail\("the (part to show|home's decisions and Today) never settled in 20 s"\);/.test(text) &&
        /document\.documentElement\.setAttribute\("data-preview-error", reason\);/.test(text));
  }
  ok("c8adm: the box must be under the bar whatever stopped the scroll (the cap no longer exempts it), nor past the window's bottom",
    !/distance < maxScroll &&/.test(c8) && /if \(Math\.abs\(rect\.top - bar\) > 1\) \{\s*return distance >= maxScroll/.test(c8) &&
      /before\.mode === "window" && rect\.bottom > window\.innerHeight \+ 0\.5/.test(c8));
  ok("c8adm: the three Schedule screens check every number in view is named by the key on screen",
    /"c8adm-schedule-week": \{ find: gridBox, lift: null, check: keyUncovered \}/.test(c8) &&
      /"c8adm-schedule-week-scrolled": \{ find: gridBox, lift: 0, realScroll: true, check: keyUncovered \}/.test(c8) &&
      /"c8adm-schedule-phone-scrolled": \{ find: gridBox, lift: 0, realScroll: true, check: keyUncovered \}/.test(c8) &&
      /box\.querySelectorAll<HTMLElement>\("\[data-event-id\] \[data-class-marker\]"\)/.test(c8));
  ok("c8adm-schedule-phone-crowded: five numbered classes, its key filtered to the days in view, else an error",
    /"c8adm-schedule-phone-crowded": \{ find: gridBox, lift: 0, realScroll: true, check: crowdedKey \}/.test(c8) &&
      /"c8adm-schedule-phone-crowded": \{ \.\.\.C5ADM_SCREENS\["c5adm-schedule-week-2"\], build: crowdedWeek \}/.test(c8) &&
      /lessonOf\(tables, "ses-c10-sun-flyers", CLASSES\.flyers\.id, sunday, "15:00", "16:00"\)/.test(c8) &&
      /\[data-grid-key\]\[data-key-filtered\]/.test(c8));
  ok("c9adm-home-today is ready only once Today's heading and first row are on the first screen, else an error with the reason",
    /const why = notOnFirstScreen\(now\.today\);\s*if \(why === null\) \{\s*window\.clearInterval\(confirm\);\s*document\.documentElement\.setAttribute\("data-preview-ready", ""\);/.test(c9) &&
      /fail\(`Today is not on the first screen: \$\{why\}/.test(c9));
  ok("c7adm: a lifted part not on the first screen is an error", /fail\(`the part is not on the first screen: its top is at y/.test(c7) && /finish\(again\);/.test(c7));
  ok("nothing scrolls the window in these screens (lifts on #root only)", ![c7, c8, c9].some((t) => /scrollIntoView|scrollTo\(\{/.test(t)));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
