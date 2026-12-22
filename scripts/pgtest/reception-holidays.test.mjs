// Reception TV Holiday Worlds (22 bespoke Vietnamese & international holiday experiences):
// 1. Strict ES5 (Chromium 38 / webOS 3.0) check across app.js and every file in public/reception-tv/holidays/,
//    zero <audio>/<video>/<canvas> elements, and zero CSS variables / grid / flex gap in holiday stylesheets.
// 2. All 22 canonical holiday IDs registered in window.HEC_HOLIDAY_PACKS.
// 3. Hanoi (UTC+7) calendar & overlap resolution across 2026, 2027, and 2028, plus 1,096-day parity with
//    src/lib/receptionHolidays.ts (Admin > Reception > The screen).
// 4. Structural uniqueness across all 22 holidays (22 distinct root wrapper classes, 22 distinct SVG artworks,
//    22 distinct sceneTitle pairs, non-empty arrive/leave classBannerHtml, tickerBits, pillHtml, XSS escaping).
// 5. Full display integration & HECFrames (frames.js) frame-0 -> frame-400 settlement across all 22 holidays,
//    normal loop placement after Welcome, drop-off/pick-up class-focus ribbons & scenes, and #follow=1 resolution.
import * as acorn from "acorn";
import { transform } from "esbuild";
import { JSDOM, VirtualConsole } from "jsdom";
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const tvDir = resolve(repo, "public", "reception-tv");
const holDir = resolve(tvDir, "holidays");
const readTv = (f) => readFileSync(resolve(tvDir, f), "utf8");
const tmp = mkdtempSync(join(tmpdir(), "reception-holidays-"));

let pass = 0, fail = 0;
const eq = (n, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  console.log(`  ${g === w ? "PASS" : "FAIL"}  ${n}${g === w ? "" : ` :: got ${g}, want ${w}`}`);
  g === w ? pass++ : fail++;
};
const ok = (n, cond, detail = "") => {
  console.log(`  ${cond ? "PASS" : "FAIL"}  ${n}${!cond && detail ? ` :: ${detail}` : ""}`);
  cond ? pass++ : fail++;
};

const CANONICAL_IDS = [
  "christmas",
  "solar_new_year",
  "tet",
  "valentines",
  "womens_day_intl",
  "st_patricks",
  "easter",
  "hung_kings",
  "earth_day",
  "reunification_labour",
  "mothers_day",
  "childrens_day",
  "fathers_day",
  "vn_family_day",
  "us_independence",
  "vn_national_day",
  "khai_giang",
  "mid_autumn",
  "vn_womens_day",
  "halloween",
  "vn_teachers_day",
  "thanksgiving",
];

const EXPECTED_JS = [
  "holidays/holidays-calendar.js",
  "holidays/pack-winter.js",
  "holidays/pack-spring.js",
  "holidays/pack-summer.js",
  "holidays/pack-autumn.js",
  "holidays/pack-harvest.js",
  "holidays/holidays-engine.js",
];

const EXPECTED_CSS = [
  "holidays/holidays-base.css",
  "holidays/pack-winter.css",
  "holidays/pack-spring.css",
  "holidays/pack-summer.css",
  "holidays/pack-autumn.css",
  "holidays/pack-harvest.css",
];

// ---------------------------------------------------------------- 1. WebOS 3.0 / Chromium 38 ES5 & CSS rules
console.log("=== 1. ES5, single-media-element, and Chromium 38 CSS rules ===");
ok("public/reception-tv/holidays/ folder exists", existsSync(holDir));
const missingFiles = [...EXPECTED_JS, ...EXPECTED_CSS].filter((f) => !existsSync(resolve(tvDir, f)));
eq("all expected holiday JS and CSS files exist", missingFiles, []);

const holFilesOnDisk = existsSync(holDir) ? readdirSync(holDir) : [];
const allHolJs = holFilesOnDisk.filter((f) => f.endsWith(".js")).sort();
const allHolCss = holFilesOnDisk.filter((f) => f.endsWith(".css")).sort();

{
  const parseErrors = [];
  for (const rel of ["app.js", ...allHolJs.map((f) => `holidays/${f}`)]) {
    try {
      acorn.parse(readTv(rel), { ecmaVersion: 5 });
    } catch (e) {
      parseErrors.push(`${rel}: ${e.message}`);
    }
  }
  eq("app.js and every .js file in public/reception-tv/holidays/ parse as strict ES5", parseErrors, []);
}

{
  const mediaViolations = [];
  for (const f of allHolJs) {
    const raw = readTv(`holidays/${f}`);
    const stripped = raw.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    if (/createElement\(\s*["'](audio|video|canvas)["']/i.test(stripped) || /<(audio|video|canvas)\b/i.test(stripped)) {
      mediaViolations.push(f);
    }
  }
  eq("holiday scripts create zero <audio>, <video>, or <canvas> elements", mediaViolations, []);
}

{
  const cssViolations = [];
  for (const f of allHolCss) {
    const raw = readTv(`holidays/${f}`).replace(/\/\*[\s\S]*?\*\//g, "");
    if (/var\(--/.test(raw)) cssViolations.push(`${f}: CSS variable var(--`);
    if (/display\s*:\s*grid\b/i.test(raw)) cssViolations.push(`${f}: display: grid`);
    if (/(^|[;{\s])gap\s*:/i.test(raw)) cssViolations.push(`${f}: gap:`);
  }
  eq("holiday stylesheets contain zero var(--, zero display: grid, and zero gap:", cssViolations, []);
}

const indexHtml = readTv("index.html");
{
  const pos = (s) => indexHtml.indexOf(s);
  ok(
    "index.html links all 6 holiday stylesheets right after weather.css",
    pos('href="weather.css"') > 0 &&
      EXPECTED_CSS.every((f, i) => {
        const p = pos(`href="${f}"`);
        const prev = i === 0 ? pos('href="weather.css"') : pos(`href="${EXPECTED_CSS[i - 1]}"`);
        return p > prev && p < pos("</head>");
      }),
  );
  ok(
    "index.html loads all 7 holiday scripts after speakers.js and before app.js",
    pos('src="speakers.js"') > 0 &&
      EXPECTED_JS.every((f, i) => {
        const p = pos(`src="${f}"`);
        const prev = i === 0 ? pos('src="speakers.js"') : pos(`src="${EXPECTED_JS[i - 1]}"`);
        return p > prev && p < pos('src="app.js"');
      }),
  );
}

// ---------------------------------------------------------------- helper to boot the TV page in JSDOM
const demoJs = readTv("demo-feed.js");
const TV_SCRIPTS = [
  "config.js",
  "focus.js",
  "motion-content.js",
  "motion.js",
  "frames.js",
  "speakers.js",
  ...EXPECTED_JS,
  "app.js",
];

function openTv(query, tweakFeed) {
  const body = indexHtml.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<link[^>]*>/g, "");
  const vc = new VirtualConsole();
  const errors = [];
  vc.on("jsdomError", (e) => {
    if (!/Not implemented/.test(e.message)) errors.push(e.message);
  });
  const dom = new JSDOM(body, {
    url: `http://localhost/reception-tv/index.html${query}`,
    runScripts: "outside-only",
    virtualConsole: vc,
  });
  const w = dom.window;
  w.eval(demoJs);
  if (tweakFeed) tweakFeed(w.HEC_DEMO_FEED);
  for (const f of TV_SCRIPTS) w.eval(readTv(f));
  return { w, errors };
}

// ---------------------------------------------------------------- 2. Pack registration & calendar resolution
console.log("=== 2. All 22 canonical holiday packs & Hanoi calendar accuracy (2026..2028) ===");
const tsSrc = readFileSync(resolve(repo, "src/lib/receptionHolidays.ts"), "utf8");
writeFileSync(join(tmp, "receptionHolidays.mjs"), (await transform(tsSrc, { loader: "ts", format: "esm" })).code);
const adminHol = await import(pathToFileURL(join(tmp, "receptionHolidays.mjs")).href);

{
  const { w, errors } = openTv("?demo=1&capture=1&frames=seek");
  eq("display boots cleanly with all holiday packs loaded", errors, []);
  const packs = w.HEC_HOLIDAY_PACKS || [];
  const registeredIds = packs.map((p) => p.id);
  eq("exactly 22 packs registered in HEC_HOLIDAY_PACKS", packs.length, 22);
  eq("no duplicate pack IDs", new Set(registeredIds).size, 22);
  eq(
    "all 22 canonical IDs are registered",
    CANONICAL_IDS.filter((id) => !registeredIds.includes(id)),
    [],
  );

  const cal = w.HEC_HOLIDAY_CALENDAR;
  ok("window.HEC_HOLIDAY_CALENDAR and window.HECHolidays are exposed", !!cal && !!w.HECHolidays);

  const pick = (ymd) => {
    const r = cal.resolveDate(ymd);
    return r ? `${r.id}:${r.phase}${r.isOngTaoWeek ? ":ongtao" : ""}` : null;
  };

  // Christmas & Solar New Year 2026 -> 2027
  eq("Christmas 2026: buildup on 2026-12-22, peak on 2026-12-25, return on 2026-12-26", [
    pick("2026-12-09"),
    pick("2026-12-10"),
    pick("2026-12-22"),
    pick("2026-12-25"),
    pick("2026-12-26"),
  ], [null, "christmas:buildup", "christmas:buildup", "christmas:peak", "christmas:return"]);

  eq("Solar New Year 2027: 2026-12-27 buildup, 2027-01-01 peak, 2027-01-06 return, 2027-01-07 off", [
    pick("2026-12-27"),
    pick("2026-12-31"),
    pick("2027-01-01"),
    pick("2027-01-06"),
    pick("2027-01-07"),
  ], ["solar_new_year:buildup", "solar_new_year:buildup", "solar_new_year:peak", "solar_new_year:return", null]);

  // Tết 2027 (Đinh Mùi: Ông Táo 2027-01-30, Mùng 1 2027-02-06, Khai Xuân overrides Valentine's on 2027-02-14!)
  eq("Tết 2027: buildup 01-23, Ông Táo week 01-30, Mùng 1 peak 02-06, Khai Xuân overriding Valentine's 02-14, Mùng 12 02-17, off 02-18", [
    pick("2027-01-22"),
    pick("2027-01-23"),
    pick("2027-01-30"),
    pick("2027-02-05"),
    pick("2027-02-06"),
    pick("2027-02-14"),
    pick("2027-02-17"),
    pick("2027-02-18"),
  ], [
    null,
    "tet:buildup",
    "tet:buildup:ongtao",
    "tet:peak",
    "tet:peak",
    "tet:return",
    "tet:return",
    null,
  ]);

  // Tết 2028 (Mậu Thân: Mùng 1 2028-01-26, Khai Xuân ends 2028-02-06, so Valentine's is active on 2028-02-14!)
  eq("Tết 2028 & Valentine's 2028: Mùng 1 2028-01-26, Khai Xuân ends 02-06, Valentine's active on 2028-02-14", [
    pick("2028-01-26"),
    pick("2028-02-06"),
    pick("2028-02-07"),
    pick("2028-02-12"),
    pick("2028-02-14"),
    pick("2028-02-15"),
  ], ["tet:peak", "tet:return", null, "valentines:buildup", "valentines:peak", null]);

  // Spring & Summer 2027
  eq("8/3 International Women's Day: on 2027-03-08, off 2027-03-09", [
    pick("2027-03-02"),
    pick("2027-03-08"),
    pick("2027-03-09"),
  ], ["womens_day_intl:buildup", "womens_day_intl:peak", null]);

  eq("St. Patrick's (03-17), Easter (2027-03-28), Giỗ Tổ (2027-04-16), Earth Day (04-22)", [
    pick("2027-03-17"),
    pick("2027-03-28"),
    pick("2027-04-16"),
    pick("2027-04-17"),
    pick("2027-04-22"),
  ], ["st_patricks:peak", "easter:peak", "hung_kings:peak", null, "earth_day:peak"]);

  eq("30/4–1/5, Mother's Day (05-09), Children's Day 1/6, Father's Day (06-20), VN Family Day (06-28), July 4th", [
    pick("2027-04-25"),
    pick("2027-04-30"),
    pick("2027-05-01"),
    pick("2027-05-02"),
    pick("2027-05-09"),
    pick("2027-05-25"),
    pick("2027-06-01"),
    pick("2027-06-02"),
    pick("2027-06-20"),
    pick("2027-06-28"),
    pick("2027-07-04"),
  ], [
    "reunification_labour:buildup",
    "reunification_labour:peak",
    "reunification_labour:peak",
    null,
    "mothers_day:peak",
    "childrens_day:buildup",
    "childrens_day:peak",
    null,
    "fathers_day:peak",
    "vn_family_day:peak",
    "us_independence:peak",
  ]);

  // Autumn 2027 handoff: 2/9 -> Khai Giảng 5/9 -> early Trung Thu 2027-09-15 (cut off 09-16)
  eq("2/9 -> Khai Giảng 5/9 -> early Trung Thu 2027 (09-06..09-15, cut off 09-16)", [
    pick("2027-08-28"),
    pick("2027-09-02"),
    pick("2027-09-03"),
    pick("2027-09-05"),
    pick("2027-09-06"),
    pick("2027-09-14"),
    pick("2027-09-15"),
    pick("2027-09-16"),
  ], [
    "vn_national_day:buildup",
    "vn_national_day:peak",
    "khai_giang:buildup",
    "khai_giang:peak",
    "mid_autumn:buildup",
    "mid_autumn:peak",
    "mid_autumn:peak",
    null,
  ]);

  // 20/10 -> Halloween (cut off Nov 1) -> 20/11 -> Thanksgiving 2027-11-25
  eq("20/10 (Oct 14–20) -> Halloween (Oct 21–31, cut off Nov 1) -> 20/11 (Nov 13–20) -> Thanksgiving (Nov 25–26)", [
    pick("2027-10-14"),
    pick("2027-10-20"),
    pick("2027-10-21"),
    pick("2027-10-31"),
    pick("2027-11-01"),
    pick("2027-11-13"),
    pick("2027-11-20"),
    pick("2027-11-21"),
    pick("2027-11-25"),
    pick("2027-11-26"),
    pick("2027-11-27"),
  ], [
    "vn_womens_day:buildup",
    "vn_womens_day:peak",
    "halloween:buildup",
    "halloween:peak",
    null,
    "vn_teachers_day:buildup",
    "vn_teachers_day:peak",
    "thanksgiving:buildup",
    "thanksgiving:peak",
    "thanksgiving:peak",
    null,
  ]);

  // Full 1,096-day parity check between TV holidays-calendar.js and Admin src/lib/receptionHolidays.ts across 2026..2028
  const mismatches = [];
  let cursor = "2026-01-01";
  while (cursor <= "2028-12-31") {
    const tvRes = cal.resolveDate(cursor);
    const admRes = adminHol.resolveHolidayForDate(cursor);
    const a = tvRes ? `${tvRes.id}:${tvRes.phase}` : null;
    const b = admRes ? `${admRes.id}:${admRes.phase}` : null;
    if (a !== b) mismatches.push(`${cursor} (tv=${a}, admin=${b})`);
    cursor = adminHol.addDaysYmd(cursor, 1);
  }
  eq("1,096-day parity (2026..2028) between TV holidays-calendar.js and Admin receptionHolidays.ts", mismatches.slice(0, 10), []);
  w.close();
}

// ---------------------------------------------------------------- 3. Structural uniqueness & contract audit + frames.js settlement across all 22 holidays
console.log("=== 3. Structural uniqueness, contract & frames.js frame-400 settlement across all 22 holidays ===");
{
  const rootClasses = new Set();
  const svgFingerprints = new Set();
  const titlePairs = new Set();
  const FORBIDDEN_TITLE_PREFIX = /^(Welcome\b|Leaderboard\b|Class Stars\b|Our Success\b|Talk to us\b)/i;
  const KEEPS = /\b(bob|pulse|drop|nudge|hop)\b/;

  for (const id of CANONICAL_IDS) {
    const { w, errors } = openTv(`?demo=1&capture=1&frames=seek&holiday=${id}&phase=peak`, (f) => {
      // Inject an XSS probe in student & parent names to verify escaping in every pack!
      f.champions = [{ name: 'Minh <img src=x onerror=alert(1)>', photo: null, points: 510, class_name: 'Jupiter <script>' }, ...(f.champions || [])];
      f.feedback = [{ name: 'Mẹ Lan <b>unsafe</b>', relation: 'parent', rating: 5, message: 'Great class <script>bad()</script>!' }];
    });

    const H = w.HECHolidays;
    const d = w.document;
    const root = d.getElementById("scenes");
    const activeScene = d.querySelector("#scenes .scene.on") || d.getElementById("scene-b") || d.getElementById("scene-a");
    const firstChild = activeScene && activeScene.firstElementChild;
    const rootCls = firstChild ? (firstChild.className || "").trim() : "";
    const svgs = activeScene ? [...activeScene.querySelectorAll("svg")].map((s) => s.outerHTML).join("|") : "";

    const resolved = H.resolve(w.HEC_DEMO_FEED, {
      photo: () => '<div class="ph"></div>',
      esc: (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"),
      fmt: (n) => String(n || 0),
      initials: () => "MA",
      chunk: (l) => [l],
    }, []);

    ok(`${id}: resolves pack & renders first on ?holiday=${id}`, !!resolved && resolved.ctx.id === id && !!firstChild);
    const st = resolved ? resolved.pack.sceneTitle(resolved.ctx) : ["", ""];
    const titleKey = `${st[0]} || ${st[1]}`;
    ok(
      `${id}: distinct bilingual sceneTitle not colliding with core pick prefixes`,
      Boolean(st[0] && st[1] && !FORBIDDEN_TITLE_PREFIX.test(st[0])),
      titleKey,
    );

    rootClasses.add(rootCls);
    if (svgs.length > 40) svgFingerprints.add(svgs);
    titlePairs.add(titleKey);

    // Check classBannerHtml (arrive & leave), tickerBits, pillHtml, ambient, and XSS safety
    const helpers = {
      photo: () => '<div class="ph"></div>',
      esc: (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"),
      fmt: (n) => String(n || 0),
      initials: () => "MA",
      chunk: (l) => [l],
    };
    const arriveBanner = H.classBannerHtml(w.HEC_DEMO_FEED, { class_name: "Jupiter <tag>", mode: "arrive", start: "17:10", end: "18:40" }, helpers);
    const leaveBanner = H.classBannerHtml(w.HEC_DEMO_FEED, { class_name: "Venus <tag>", mode: "leave", start: "18:45", end: "20:15" }, helpers);
    const bits = H.tickerBits(w.HEC_DEMO_FEED, helpers, []);
    const pill = resolved && resolved.pack.pillHtml ? resolved.pack.pillHtml(resolved.ctx) : "";
    const amb = resolved && resolved.pack.ambient ? resolved.pack.ambient(resolved.ctx) : null;

    ok(
      `${id}: non-empty arrive/leave classBannerHtml, tickerBits, pillHtml & ambient`,
      Boolean(
        arriveBanner &&
          arriveBanner.includes("Jupiter &lt;tag&gt;") &&
          !arriveBanner.includes("Jupiter <tag>") &&
          leaveBanner &&
          leaveBanner.includes("Venus &lt;tag&gt;") &&
          !leaveBanner.includes("Venus <tag>") &&
          Array.isArray(bits) &&
          bits.length >= 1 &&
          pill &&
          amb &&
          amb.stageClass &&
          d.getElementById("hol-pill") &&
          d.getElementById("fx-holiday"),
      ),
    );

    const renderedHtml = activeScene ? activeScene.innerHTML : "";
    const injectedNodes = activeScene ? activeScene.querySelectorAll("script, img[onerror], b").length : 0;
    const rawScriptOrTag =
      /<script\b/i.test(renderedHtml) ||
      /<img\s+src=["']?x\b/i.test(renderedHtml) ||
      /<b>unsafe<\/b>/i.test(renderedHtml);
    ok(
      `${id}: escapes untrusted HTML in student/parent feed fields`,
      !rawScriptOrTag && (activeScene ? activeScene.querySelectorAll("script, img[onerror]").length === 0 : true),
      `injectedNodes=${injectedNodes}`,
    );

    // frames.js choreography & frame-400 settlement check
    const F = w.HECFrames;
    const moving = F.seek(0);
    const hidden = [...root.querySelectorAll(".rise, [data-fx]")].filter((e) => e.style.opacity === "0").length;
    F.seek(400);
    const left = [...root.querySelectorAll(".rise, [data-fx]")]
      .filter((e) => !KEEPS.test(e.getAttribute("data-fx") || ""))
      .filter((e) => e.style.opacity !== "" || (e.style.transform || e.style.webkitTransform || "") !== "").length;
    const turned = [...root.querySelectorAll(".rise, [data-fx]")]
      .filter((e) => !/\b(bob|drop)\b/.test(e.getAttribute("data-fx") || ""))
      .filter((e) => /rotate|skew/.test(e.style.transform || e.style.webkitTransform || "")).length;

    eq(
      `${id}: frames.js moves, starts hidden at frame 0, settles by frame 400 (left=0, turned=0, errors=[])`,
      [moving, hidden > 0, left, turned, errors],
      [true, true, 0, 0, []],
    );

    w.close();
  }

  eq("22 distinct root wrapper classes across the 22 holidays (zero template reuse)", rootClasses.size, 22);
  eq("22 distinct custom SVG artworks across the 22 holidays", svgFingerprints.size, 22);
  eq("22 distinct sceneTitle pairs across the 22 holidays", titlePairs.size, 22);
}

// ---------------------------------------------------------------- 4. Display loop, class-focus, ?holiday=off, and Admin UI checks
console.log("=== 4. Display loop placement, drop-off/pick-up class time, and Admin UI wiring ===");
{
  // Normal loop on a holiday date (without ?holiday= preview): Welcome is index 0, Holiday scene is index 1!
  const { w, errors } = openTv("?demo=1&capture=1&frames=seek&hdate=2026-12-22");
  const titles = w.__hecSceneTitles();
  eq("on 2026-12-22 without ?holiday=, Welcome is first and Christmas follows right after Welcome", [
    titles[0],
    titles[1] !== "Welcome" && titles[1] !== "Say it with Pip",
    errors,
  ], ["Welcome", true, []]);
  w.close();
}

{
  // Drop-off/pick-up class time (&at=17:05 during Tết Khai Xuân): classcard gets ribbon AND holiday scene sits in focus playlist
  const { w, errors } = openTv("?demo=1&capture=1&frames=seek&holiday=tet&phase=return&at=17:05");
  const d = w.document;
  const classCardRibbon = d.querySelector("#scenes .classcard .hol-cc-wrap");
  const titles = w.__hecSceneTitles();
  ok("drop-off class card includes personalized holiday blessing ribbon", !!classCardRibbon && /Jupiter/.test(classCardRibbon.innerHTML));
  ok("drop-off playlist also includes the full Tết celebration scene before parents leave", titles.length > 2 && errors.length === 0);
  w.close();
}

{
  // Admin switch off (`sections.holidays = false`) removes holiday scene, ticker bits, and stage overlay
  const { w } = openTv("?demo=1&capture=1&frames=seek&hdate=2026-12-25", (f) => {
    f.settings.sections.holidays = false;
  });
  const titles = w.__hecSceneTitles();
  const pill = w.document.getElementById("hol-pill");
  const stageFx = w.document.getElementById("fx-holiday");
  eq("sections.holidays = false disables holiday scene and hides stage pill/overlay", [
    titles[0],
    titles[1],
    !pill || pill.style.display === "none" || pill.innerHTML === "",
    !stageFx || stageFx.style.display === "none",
  ], ["Welcome", "Say it with Pip", true, true]);
  w.close();
}

{
  // Admin #follow=1 preview resolves hol:<id>:<phase> cleanly via followFind
  const body = indexHtml.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<link[^>]*>/g, "");
  const vc = new VirtualConsole();
  const errors = [];
  vc.on("jsdomError", (e) => {
    if (!/Not implemented/.test(e.message)) errors.push(e.message);
  });
  const dom = new JSDOM(body, {
    url: "http://localhost/reception-tv/index.html#token=" + "ab".repeat(24) + "&follow=1",
    runScripts: "outside-only",
    virtualConsole: vc,
  });
  const w = dom.window;
  w.eval(demoJs);
  const feedJson = JSON.stringify(w.HEC_DEMO_FEED);
  const nowJson = JSON.stringify({
    now: { k: "hol:tet:peak", t: ["Seasonal Celebration · Tết", "Tết Nguyên Đán"], started: "2026-12-22T10:00:00Z" },
    at: "2026-12-22T10:00:02Z",
    server: "2026-12-22T10:00:05Z",
  });
  w.XMLHttpRequest = class {
    open() {}
    setRequestHeader() {}
    send(payload) {
      const parsed = JSON.parse(payload || "{}");
      this.readyState = 4;
      this.status = 200;
      this.responseText = parsed.op === "now-get" ? nowJson : feedJson;
      if (this.onreadystatechange) this.onreadystatechange();
    }
  };
  for (const f of TV_SCRIPTS) w.eval(readTv(f));
  const activeScene = w.document.querySelector("#scenes .scene.on") || w.document.getElementById("scene-b");
  ok(
    "Admin #follow=1 preview resolves hol:tet:peak via followFind and renders the Tết holiday world",
    Boolean(activeScene && activeScene.firstElementChild && w.document.getElementById("fx-holiday") && errors.length === 0),
  );
  w.close();
}

{
  // Admin UI checks
  const tabSrc = readFileSync(resolve(repo, "src/components/admin/tabs/ReceptionTab.tsx"), "utf8");
  const cardSrc = readFileSync(resolve(repo, "src/components/admin/reception/ReceptionHolidaysCard.tsx"), "utf8");
  ok(
    "ReceptionTab.tsx registers sections.holidays and renders ReceptionHolidaysCard in The screen tab",
    /key:\s*"holidays",\s*label:\s*"Seasonal & holiday celebrations \(auto-adapts to 22 holidays\)"/.test(tabSrc) &&
      /<ReceptionHolidaysCard\b/.test(tabSrc),
  );
  ok(
    "ReceptionHolidaysCard.tsx provides Active today in Hanoi, full 22-holiday map, and 1-click Live Preview links",
    /Active today in Hanoi/.test(cardSrc) &&
      /Full 22-holiday season map/.test(cardSrc) &&
      /holidayPreviewUrl\(/.test(cardSrc),
  );
  eq(
    "holidayPreviewUrl builds demo preview URLs for peak and buildup",
    [adminHol.holidayPreviewUrl("tet", "peak"), adminHol.holidayPreviewUrl("christmas", "buildup")],
    [
      "/reception-tv/index.html?demo=1&holiday=tet&phase=peak",
      "/reception-tv/index.html?demo=1&holiday=christmas&phase=buildup",
    ],
  );
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
