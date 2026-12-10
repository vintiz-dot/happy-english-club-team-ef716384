// Reception TV, "Top speakers this week" (owner, 10 Dec 2026: the speaking games show "each class's top speaker
// of the week on the reception TV"). Runs the pure rule (_lib/reception-speakers.ts), the real reception-feed
// against a fake database, the TV's own scene builder (public/reception-tv/speakers.js, ES5) and the display's
// loop in jsdom.
import * as acorn from "acorn";
import { build, transform } from "esbuild";
import { JSDOM, VirtualConsole } from "jsdom";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import vm from "node:vm";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const tv = (f) => readFileSync(resolve(repo, "public", "reception-tv", f), "utf8");
const tmp = mkdtempSync(join(tmpdir(), "reception-speakers-"));

let pass = 0, fail = 0;
const eq = (n, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  console.log(`  ${g === w ? "PASS" : "FAIL"}  ${n}${g === w ? "" : ` :: got ${g}, want ${w}`}`);
  g === w ? pass++ : fail++;
};
const ok = (n, c) => eq(n, !!c, true);

// ------------------------------------------------------------------------------------------------ the rule
console.log("=== who is a class's top speaker (_lib/reception-speakers.ts) ===");
const libSrc = readFileSync(resolve(repo, "supabase/functions/_lib/reception-speakers.ts"), "utf8");
writeFileSync(join(tmp, "s.mjs"), (await transform(libSrc, { loader: "ts", format: "esm" })).code);
const { topSpeakers, weekStart, MIN_SAID } = await import(pathToFileURL(join(tmp, "s.mjs")).href);

eq("the week starts on Monday (Hanoi's date is handed in)",
  ["2026-12-07", "2026-12-10", "2026-12-13", "2026-12-14", "2027-01-01"].map(weekStart),
  ["2026-12-07", "2026-12-07", "2026-12-07", "2026-12-14", "2026-12-28"]);
eq("a class needs five things said before it names anyone", MIN_SAID, 5);
{
  const classes = [{ id: "cV", name: "Venus" }, { id: "cJ", name: "Jupiter" }, { id: "cS", name: "Sanrio" }];
  const people = { ann: ["Ann", "a.jpg"], ben: ["Ben", null], cat: ["Cat", null], dan: ["Dan", null], eve: ["Eve", null] };
  const rosterOf = { cJ: ["ann", "ben", "cat"], cV: ["dan", "eve"], cS: ["eve"] };
  const kid = (id) => (people[id] ? { name: people[id][0], photo: people[id][1] } : undefined);
  const inClass = (c, s) => (rosterOf[c] ?? []).includes(s);
  const play = (student_id, class_id, rights, day) => ({ student_id, class_id, rights, day });
  const top = (plays) => topSpeakers(plays, classes, kid, inClass, "2026-12-07");
  eq("the child who said the most, one a class, classes by name", top([
    play("ann", "cJ", 6, "2026-12-07"), play("ann", "cJ", 5, "2026-12-08"), play("ben", "cJ", 9, "2026-12-08"),
    play("dan", "cV", 7, "2026-12-09"), play("eve", "cV", 3, "2026-12-09"),
  ]), [{ class_name: "Jupiter", name: "Ann", photo: "a.jpg", said: 11, days: 2 }, { class_name: "Venus", name: "Dan", photo: null, said: 7, days: 1 }]);
  eq("a tie goes to the child who played on more days, then by name", [
    top([play("ben", "cJ", 8, "2026-12-07"), play("ann", "cJ", 4, "2026-12-07"), play("ann", "cJ", 4, "2026-12-09")])[0].name,
    top([play("cat", "cJ", 8, "2026-12-07"), play("ben", "cJ", 8, "2026-12-07")])[0].name,
  ], ["Ann", "Ben"]);
  eq("under five said: the class is left out", top([play("ann", "cJ", 4, "2026-12-08"), play("dan", "cV", 5, "2026-12-08")]).map((s) => s.class_name), ["Venus"]);
  eq("last week's games do not count", top([play("ann", "cJ", 40, "2026-12-06"), play("ben", "cJ", 5, "2026-12-07")]).map((s) => [s.name, s.said]), [["Ben", 5]]);
  eq("a child who has left the class, or the centre, is not named",
    top([play("dan", "cJ", 30, "2026-12-08"), play("zed", "cJ", 30, "2026-12-08"), play("cat", "cJ", 6, "2026-12-08")]).map((s) => s.name), ["Cat"]);
  eq("a child in two classes is counted in each class by what was said there",
    top([play("eve", "cV", 5, "2026-12-08"), play("eve", "cS", 9, "2026-12-08")]).map((s) => [s.class_name, s.said]), [["Sanrio", 9], ["Venus", 5]]);
  eq("a Teach Pip talk (nothing marked right) and bad rows add nothing",
    top([play("ann", "cJ", 0, "2026-12-08"), play("ann", "cJ", null, "2026-12-09"), play("ann", "cJ", -3, "2026-12-09"), null, play("ann", "cJ", 5, "2026-12-10")]).map((s) => [s.said, s.days]), [[5, 3]]);
  eq("nobody has played: nothing", [top([]), top(null)], [[], []]);
  eq("only what the screen shows: class, name, photo, how many, days", Object.keys(top([play("dan", "cV", 7, "2026-12-09")])[0]).sort(), ["class_name", "days", "name", "photo", "said"]);
}

// ------------------------------------------------------------------------------------------------ the real feed
console.log("=== reception-feed (the real function, a fake database) ===");
const TOKEN = "ab".repeat(24);
const today = new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);
const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const monday = weekStart(today);
const enr = (sid, cls, name) => ({ student_id: sid, class_id: cls, start_date: "2026-01-01", end_date: null, allowed_days: null,
  students: { id: sid, full_name: name, avatar_url: null, is_active: true, family_id: `fam-${sid}` } });
const sp = (student_id, class_id, rights, day, extra = {}) => ({ id: `${student_id}-${day}-${rights}`, student_id, class_id, rights, day, game: "sprint", place: "home",
  seconds: 120, tasks: 12, stars: 2, score: 900, coins: 14, points: 20, run_by: "SECRET-TEACHER", ...extra });
function world(over = {}) {
  return {
    tables: {
      reception_settings: [{ id: true, display_token: TOKEN, scene_seconds: 14, sections: {}, feedback_url: null, zalo_url: null, google_review_url: null }],
      classes: [{ id: "cJ", name: "Jupiter", curriculum: "Reach Higher", age_range: "8-9", description: "", max_students: 12, is_active: true },
        { id: "cS", name: "SKY 1", curriculum: "Oxford", age_range: "10-11", description: "", max_students: 12, is_active: true }],
      enrollments: [enr("ann", "cJ", "Demo Ann"), enr("ben", "cJ", "Demo Ben"), enr("eve", "cS", "Demo Eve")],
      student_points: [], monthly_leaders: [], reception_items: [], reception_feedback: [], homework_submissions: [], attendance: [], class_highlights: [], sessions: [],
      speak_plays: [sp("ann", "cJ", 6, monday), sp("ben", "cJ", 4, monday), sp("ann", "cJ", 3, today), sp("eve", "cS", 3, today),
        sp("ben", "cJ", 50, addDays(monday, -1)), sp("gone", "cJ", 99, today)],
    },
    queries: [], ...over,
  };
}
let W = null;
const MISSING = { code: "PGRST205", message: "Could not find the table in the schema cache" };
function fromTable(name) {
  const q = { select: null, filters: [], head: false };
  const api = {
    select(cols, opts) { q.select = cols; q.head = !!opts?.head; return api; },
    eq(c, v) { q.filters.push((r) => r[c] === v); return api; },
    neq(c, v) { q.filters.push((r) => r[c] !== v); return api; },
    in(c, a) { q.filters.push((r) => a.includes(r[c])); return api; },
    gte(c, v) { if (!/\./.test(c)) q.filters.push((r) => r[c] != null && r[c] >= v); return api; },
    gt(c, v) { q.filters.push((r) => r[c] != null && r[c] > v); return api; },
    lte(c, v) { if (!/\./.test(c)) q.filters.push((r) => r[c] != null && r[c] <= v); return api; },
    lt(c, v) { q.filters.push((r) => r[c] != null && r[c] < v); return api; },
    or() { return api; }, not() { return api; }, order() { return api; }, limit() { return api; }, update() { return api; },
    maybeSingle() { q.single = true; return api; },
    then(res, rej) {
      W.queries.push({ table: name, select: q.select });
      const rows = W.tables[name];
      let out;
      if (W.throwing && W.throwing.includes(name)) return Promise.reject(new Error("network")).then(res, rej);
      if (rows === undefined) out = { data: null, error: MISSING, count: null };
      else {
        const hit = rows.filter((r) => q.filters.every((f) => f(r)));
        out = { data: q.head ? null : q.single ? (hit[0] ?? null) : hit, error: null, count: hit.length };
      }
      return Promise.resolve(out).then(res, rej);
    },
  };
  return api;
}
globalThis.__fakeCreateClient = () => ({ from: fromTable, rpc: async () => ({ data: null, error: { message: "no leaderboard" } }) });
const env = { SUPABASE_URL: "https://example.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "service-key" };
let handler = null;
globalThis.Deno = { serve: (h) => { handler = h; }, env: { get: (k) => env[k] } };
const bundled = await build({
  entryPoints: [resolve(repo, "supabase/functions/reception-feed/index.ts")],
  bundle: true, format: "esm", platform: "neutral", write: false, logLevel: "silent",
  plugins: [{
    name: "remote-imports",
    setup(b) {
      b.onResolve({ filter: /^npm:/ }, (a) => ({ path: a.path, namespace: "stub" }));
      b.onLoad({ filter: /.*/, namespace: "stub" }, (a) => ({ loader: "js",
        contents: /supabase-js/.test(a.path) ? "export const createClient = (...a) => globalThis.__fakeCreateClient(...a);"
          : "export default { toString: async () => '<svg/>' };" }));
    },
  }],
});
writeFileSync(join(tmp, "reception-feed.mjs"), bundled.outputFiles[0].text);
await import(pathToFileURL(join(tmp, "reception-feed.mjs")).href);
ok("the feed registered its handler", typeof handler === "function");
const realErr = console.error, realWarn = console.warn;
async function feed(body = { token: TOKEN }) {
  console.error = () => {}; console.warn = () => {};
  try {
    const res = await handler(new Request("https://example.supabase.co/functions/v1/reception-feed", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));
    return { status: res.status, body: await res.json() };
  } finally { console.error = realErr; console.warn = realWarn; }
}
{
  W = world();
  const r = await feed();
  eq("the feed answers", r.status, 200);
  eq("Jupiter's top speaker this week; SKY 1 has not said five yet; last week and a child who left do not count",
    r.body.top_speakers, [{ class_name: "Jupiter", name: "Demo Ann", photo: null, said: 9, days: today === monday ? 1 : 2 }]);
  const q = W.queries.find((x) => x.table === "speak_plays");
  eq("it reads only who, which class, how many right and the day", q && q.select, "student_id, class_id, rights, day");
  ok("no id, score, coins or teacher reaches the screen", !/SECRET-TEACHER|"score"|"coins"|"student_id"|fam-ann/.test(JSON.stringify(r.body.top_speakers)));
  eq("no token: refused before anything is read", (await feed({})).status, 401);
}
{
  W = world(); delete W.tables.speak_plays; // the games' migration not in yet
  const r = await feed();
  eq("no speak_plays table: the feed still answers, with no top speakers", [r.status, r.body.top_speakers, r.body.class_boards.length > 0], [200, [], true]);
}
{
  W = world({ throwing: ["speak_plays"] });
  const r = await feed();
  eq("the read fails outright: the feed still answers", [r.status, r.body.top_speakers], [200, []]);
}
{
  W = world(); W.tables.speak_plays = [];
  eq("nobody has played this week: an empty list", (await feed()).body.top_speakers, []);
}

// ------------------------------------------------------------------------------------------------ the TV's scene
console.log("=== the scene (public/reception-tv/speakers.js) ===");
const speakersJs = tv("speakers.js"), appJs = tv("app.js"), indexHtml = tv("index.html"), css = tv("styles.css"), demoJs = tv("demo-feed.js");
let es5 = true;
try { acorn.parse(speakersJs, { ecmaVersion: 5 }); acorn.parse(appJs, { ecmaVersion: 5 }); } catch (e) { es5 = e.message; }
eq("speakers.js and app.js parse as ES5 (Chromium 38)", es5, true);
const code = speakersJs.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
eq("speakers.js makes no media element, canvas or request", /<(audio|video|canvas)\b|createElement|XMLHttpRequest|fetch\(/.test(code), false);
const box = { window: {} };
vm.runInNewContext(speakersJs, box);
const S = box.window.HEC_SPEAKERS;
const h = {
  photo: (p, size) => `<ph n="${p.name}" s="${size}">`,
  esc: (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;"),
  fmt: (n) => String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ","),
  chunk: (list, n) => { const out = []; for (let i = 0; i < list.length; i += n) out.push(list.slice(i, i + n)); return out; },
};
const one = (class_name, name, said, days = 1) => ({ class_name, name, photo: null, said, days });
eq("no top speakers: no scene", [S.scenes([], h), S.scenes(undefined, h), S.scenes([one("Venus", "Ann", 0)], h)].map((x) => x.length), [0, 0, 0]);
{
  const sc = S.scenes([one("Jupiter", "Ann <b>", 1204, 5), one("Venus", "Ben", 7)], h);
  eq("one scene, titled in English and Vietnamese", [sc.length, sc[0].t], [1, ["Top speakers this week", "Bạn nói tiếng Anh nhiều nhất tuần"]]);
  ok("each card: the class, the child's photo and name, how many, said out loud", /Jupiter[\s\S]*<ph n="Ann <b>" s="160">[\s\S]*Ann &lt;b>[\s\S]*>1,204<[\s\S]*said out loud in English/.test(sc[0].html));
  ok("a name is escaped", !/Ann <b></.test(sc[0].html));
  eq("days of practice only from the second day", [(sc[0].html.match(/days of practice/g) || []).length, /5 days of practice/.test(sc[0].html)], [1, true]);
  eq("the cards pop in one after another and the number counts up (frames.js marks)",
    [...sc[0].html.matchAll(/data-fx="(\w+)" data-at="(\d+)"/g)].map((m) => `${m[1]}@${m[2]}`), ["pop@8", "count@18", "pop@12", "count@22"]);
  ok("nothing hidden by CSS for the engine to reveal, nothing turned", !/opacity\s*:\s*0|rotate|skew/.test(sc[0].html + css.slice(css.indexOf("top speakers this week"))));
}
{
  const many = Array.from({ length: 11 }, (_, i) => one(`Class ${i + 1}`, `Child ${i + 1}`, 20 - i, 2));
  const sc = S.scenes(many, h);
  eq("more than eight classes carry on on a second scene", sc.map((x) => [x.t[0], (x.html.match(/sp-card card/g) || []).length]),
    [["Top speakers this week (1/2)", 8], ["Top speakers this week (2/2)", 3]]);
  eq("five or more cards use the smaller card, four or fewer the big one",
    [/sp-card card col small/.test(sc[0].html), /sp-card card col small/.test(sc[1].html)], [true, false]);
}
const styles = css.slice(css.indexOf("top speakers this week"));
ok("its styles are in styles.css, with no CSS variables, grid or gap", /\.sp-card \{/.test(styles) && !/var\(--|display:\s*grid|[^-]gap:/.test(styles));
const at = (s) => indexHtml.indexOf(s);
eq("index.html loads speakers.js before app.js", at('src="speakers.js"') > 0 && at('src="speakers.js"') < at('src="app.js"'), true);
ok("app.js adds the scene after the leaderboard, only while that section is on",
  /html: leaderboard\(f\)[^\n]*\n[^\n]*\n\s*if \(on\("leaderboard"\) && window\.HEC_SPEAKERS\) \{\s*var sp = window\.HEC_SPEAKERS\.scenes\(f\.top_speakers, \{ photo: photo, esc: esc, fmt: fmt, chunk: chunk \}\);/.test(appJs));
ok("Remotion Studio lists the scene", /\{ id: "TopSpeakers", pick: "Top speakers", seconds: 12 \}/.test(readFileSync(resolve(repo, "remotion/src/scenes.ts"), "utf8")));

// ------------------------------------------------------------------------------------------------ the display's loop
console.log("=== the display (app.js in jsdom, the demo feed) ===");
function page(query, edit) {
  const body = indexHtml.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<link[^>]*>/g, "");
  const vc = new VirtualConsole(), errors = [];
  vc.on("jsdomError", (e) => { if (!/Not implemented/.test(e.message)) errors.push(e.message); });
  const dom = new JSDOM(body, { url: `http://localhost/index.html${query}`, runScripts: "outside-only", virtualConsole: vc });
  const w = dom.window;
  w.eval(demoJs);
  if (edit) edit(w.HEC_DEMO_FEED);
  for (const f of ["config.js", "focus.js", "motion-content.js", "motion.js", "frames.js", "speakers.js", "app.js"]) w.eval(tv(f));
  return { w, errors };
}
{
  const { w, errors } = page("?demo=1&capture=1&frames=seek");
  const titles = w.__hecSceneTitles();
  const where = (re) => titles.findIndex((t) => re.test(t));
  eq("the demo loop has the scene once, after the leaderboard and before the list of every student",
    [titles.filter((t) => /^Top speakers/.test(t)).length, where(/^Leaderboard/) < where(/^Top speakers/), where(/^Top speakers/) < where(/^Every Student/)], [1, true, true]);
  eq("no error", errors, []);
  w.close();
}
{
  const { w, errors } = page("?demo=1&capture=1&frames=seek&pick=Top%20speakers");
  const cards = w.document.querySelectorAll(".scene .sp-card");
  eq("picked: five demo classes on screen, their numbers settled by frame 400",
    [cards.length, (w.HECFrames.seek(400), [...w.document.querySelectorAll(".scene .sp-n")].map((n) => n.textContent.trim()))], [5, ["64", "51", "47", "38", "29"]]);
  eq("no error", errors, []);
  w.close();
}
{
  const { w } = page("?demo=1&capture=1&frames=seek", (f) => { f.top_speakers = []; });
  eq("nobody has played: the loop has no such scene", w.__hecSceneTitles().filter((t) => /^Top speakers/.test(t)).length, 0);
  w.close();
}
{
  const { w } = page("?demo=1&capture=1&frames=seek", (f) => { delete f.top_speakers; });
  eq("an older feed without the field: no scene, no error", w.__hecSceneTitles().filter((t) => /^Top speakers/.test(t)).length, 0);
  w.close();
}
{
  const { w } = page("?demo=1&capture=1&frames=seek", (f) => { f.settings = f.settings || {}; f.settings.sections = Object.assign({}, f.settings.sections, { leaderboard: false }); });
  eq("leaderboards switched off in Admin > Reception: the scene goes with them", w.__hecSceneTitles().filter((t) => /^Top speakers/.test(t)).length, 0);
  w.close();
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
