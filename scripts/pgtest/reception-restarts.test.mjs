// Reception TV restarts (10 Dec 2026). As the 21:00 pick-up began, webOS restarted the display three times in
// 30 seconds, each about 12 s after the page started, and nothing said what the display was showing then. The
// packaged app now notes what it is doing every 5 s (public/reception-tv/restarts.js); a page that starts within
// 3 minutes of the last note, with no planned reload noted, was restarted by the TV, and that note rides on every
// "now" report as a restart (Admin > Reception > Screen lists the last five). After such a restart the first song
// waits a minute (music.js HOLD_MS; reception-music-memory.test.mjs runs that part).
//
// Runs restarts.js with a fake storage, the display (app.js) in jsdom as the TV with a fake feed, the real
// reception-feed (bundled, fake database) for what it keeps of the report, and src/lib/receptionNow.ts for the words.
import * as acorn from "acorn";
import { build, transform } from "esbuild";
import { JSDOM, VirtualConsole } from "jsdom";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import vm from "node:vm";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (rel) => readFileSync(resolve(repo, rel), "utf8");
const tv = (f) => read(`public/reception-tv/${f}`);
const tmp = mkdtempSync(join(tmpdir(), "reception-restarts-"));

let pass = 0, fail = 0;
const eq = (n, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  console.log(`  ${g === w ? "PASS" : "FAIL"}  ${n}${g === w ? "" : ` :: got ${g}, want ${w}`}`);
  g === w ? pass++ : fail++;
};

console.log("the TV's files");
let es5 = true;
for (const f of ["restarts.js", "app.js", "music.js"]) {
  try { acorn.parse(tv(f), { ecmaVersion: 5 }); } catch (e) { es5 = `${f}: ${e.message}`; break; }
}
eq("restarts.js, app.js and music.js parse as ES5 (Chromium 38)", es5, true);
const html = tv("index.html");
const at = (s) => html.indexOf(s);
eq("index.html loads restarts.js before app.js", at('src="restarts.js"') > 0 && at('src="restarts.js"') < at('src="app.js"'), true);

// ---------------------------------------------------------------- restarts.js on its own
console.log("restarts.js");
function store({ refuse = false } = {}) {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { if (refuse) throw new Error("QuotaExceededError"); m.set(k, String(v)); },
  };
}
const box = {};
vm.runInNewContext(tv("restarts.js"), { window: box });
const R = box.HEC_RESTARTS;
const T = Date.parse("2026-12-10T14:00:08Z");
const BUILD = "2026-12-10T12:03Z";
const doing = (over = {}) => ({ up: 5, t: "Great work, Jupiter", kind: "scene", music: "loading", video: "", clip: "", heap: 31, build: BUILD, ...over });

{
  const s = store();
  eq("the first start ever: nothing kept, not a restart", R.start(s, T, BUILD), { list: [], fresh: false });
}
{
  const s = store();
  R.note(s, T, doing());
  const r = R.start(s, T + 12000, BUILD);
  eq("a page starting 12 s after the last note, with no reload asked for, was restarted by the TV", r.fresh, true);
  eq("the restart keeps when, and what the display was doing",
    r.list, [{ at: "2026-12-10T14:00:08.000Z", up: 5, t: "Great work, Jupiter", kind: "scene", music: "loading", video: "", clip: "", heap: 31, nb: false }]);
  eq("it is stored for the pages after it", JSON.parse(s.getItem(R.RESTARTS_KEY)).length, 1);
  const again = R.start(s, T + 25000, BUILD);
  eq("a page that died before writing its own note: the same note is one restart, kept once", [again.list.length, again.fresh], [1, true]);
  R.note(s, T + 30000, doing({ up: 13, t: "Class highlights · Jupiter", kind: "highlight", video: "loading", music: "off for a video", clip: "t=0.0 f=0" }));
  eq("the next restart comes first", R.start(s, T + 38000, BUILD).list.map((x) => x.t), ["Class highlights · Jupiter", "Great work, Jupiter"]);
}
{
  const s = store();
  R.note(s, T, doing({ planned: true }));
  eq("the display's own 6-hourly fresh page is not a restart", R.start(s, T + 4000, BUILD), { list: [], fresh: false });
}
{
  const s = store();
  R.note(s, T, doing());
  eq("a TV switched off, then on more than 3 minutes later, is not a restart", R.start(s, T + R.GAP_MS + 1000, BUILD).fresh, false);
  eq("nor is a note from the future (the clock was set back)", R.start(s, T - 60000, BUILD).fresh, false);
}
{
  const s = store();
  R.note(s, T, doing({ build: "2026-12-09T13:10Z" }));
  eq("a page of another build after the restart: an update was being installed", R.start(s, T + 15000, BUILD).list[0].nb, true);
}
{
  const s = store();
  for (let i = 1; i <= 7; i++) { R.note(s, T + i * 20000, doing({ up: i })); R.start(s, T + i * 20000 + 9000, BUILD); }
  eq(`only the last ${R.KEEP} are kept, newest first`, JSON.parse(s.getItem(R.RESTARTS_KEY)).map((x) => x.up), [7, 6, 5, 4, 3]);
}
{
  const s = store();
  s.setItem(R.LAST_KEY, "{not json");
  s.setItem(R.RESTARTS_KEY, "[1,");
  let threw = false, r = null;
  try { r = R.start(s, T, BUILD); } catch (e) { threw = String(e); }
  eq("a damaged store is ignored and never stops the display", [threw, r], [false, { list: [], fresh: false }]);
  const full = store({ refuse: true });
  threw = false;
  try { R.note(full, T, doing()); r = R.start(full, T + 1000, BUILD); } catch (e) { threw = String(e); }
  eq("a full store (writes refused) never stops the display", [threw, r], [false, { list: [], fresh: false }]);
  const blocked = { getItem() { throw new Error("SecurityError"); }, setItem() { throw new Error("SecurityError"); } };
  threw = false;
  try { R.note(blocked, T, doing()); r = R.start(blocked, T + 1000, BUILD); } catch (e) { threw = String(e); }
  eq("nor does a store that cannot be opened", [threw, r], [false, { list: [], fresh: false }]);
}

// ---------------------------------------------------------------- the display (app.js) as the TV, in jsdom
console.log("the display as the TV");
const TOKEN = "ab".repeat(24);
const SIX_HOURS = 6 * 60 * 60 * 1000;
// One page of the packaged app. saved: the TV's stored notes from the page before (webOS keeps them across restarts).
function tvPage(saved, { build = BUILD, screen = "tv", music = "loading", feedAnswers = true } = {}) {
  const body = html.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<link[^>]*>/g, "");
  const vc = new VirtualConsole();
  const errors = [];
  vc.on("jsdomError", (e) => { if (!/Not implemented/.test(e.message)) errors.push(e.message); });
  const dom = new JSDOM(body, { url: "http://localhost/index.html", runScripts: "outside-only", virtualConsole: vc });
  const w = dom.window;
  for (const [k, v] of saved) w.localStorage.setItem(k, v);
  w.eval(tv("demo-feed.js"));
  const feedJson = JSON.stringify(w.HEC_DEMO_FEED);
  const posts = [];
  // the feed answers at once, so the first scene and its report happen while app.js starts
  w.XMLHttpRequest = class {
    open() {}
    setRequestHeader() {}
    send(b) {
      const sent = JSON.parse(b);
      posts.push(sent);
      if (!sent.op && !feedAnswers) return; // the feed is slow: no scene yet
      this.readyState = 4;
      this.status = 200;
      this.responseText = sent.op ? '{"ok":true}' : feedJson;
      if (this.onreadystatechange) this.onreadystatechange();
    }
  };
  let planned = null;
  const later = w.setTimeout.bind(w);
  w.setTimeout = (fn, ms, ...a) => (ms === SIX_HOURS ? ((planned = fn), 0) : later(fn, ms, ...a));
  w.eval(tv("config.js"));
  Object.assign(w.HEC_RECEPTION, { screen, token: TOKEN, build });
  w.HEC_MUSIC_STATE = music;
  for (const f of ["focus.js", "motion-content.js", "motion.js", "backup.js", "restarts.js", "app.js"]) w.eval(tv(f));
  return {
    errors,
    restarted: w.HEC_RESTARTED,
    now: posts.filter((p) => p.op === "now").map((p) => p.now),
    last: () => JSON.parse(w.localStorage.getItem(R.LAST_KEY) || "null"),
    saved: () => { const out = []; for (let i = 0; i < w.localStorage.length; i++) { const k = w.localStorage.key(i); out.push([k, w.localStorage.getItem(k)]); } return out; },
    sixHours: () => planned && planned(),
    close: () => w.close(),
  };
}
{
  const p1 = tvPage([]);
  eq("the display runs as the TV with no error", p1.errors, []);
  const first = p1.now[0] || {};
  eq("it reported its first scene", p1.now.length >= 1, true);
  eq("a first start: not a restart, and the report lists none", [p1.restarted, first.restarts], [false, []]);
  eq("the report says how long the page has run, and its script memory when the TV can tell (here: unknown)",
    [typeof first.up, first.heap], ["number", null]);
  const note1 = p1.last() || {};
  eq("the display notes what it shows, the music's state and its build",
    [note1.t, note1.kind, note1.music, note1.build, note1.planned], [first.t && first.t[0], first.kind, "loading", BUILD, false]);
  const saved1 = p1.saved();
  p1.close();

  // webOS closes the display and opens it again at once
  const p2 = tvPage(saved1);
  const r2 = ((p2.now[0] || {}).restarts || [])[0] || {};
  eq("restarted by the TV: the new page knows (music.js waits before its first song)", p2.restarted, true);
  eq("its first report carries the restart: when, the scene, the music, the same build",
    [((p2.now[0] || {}).restarts || []).length, r2.at, r2.t, r2.music, r2.nb], [1, new Date(note1.at || 0).toISOString(), note1.t, "loading", false]);
  // the display's own fresh page, 6 hours on
  p2.sixHours();
  eq("the 6-hourly fresh page is noted as planned first", (p2.last() || {}).planned, true);
  const saved2 = p2.saved();
  p2.close();
  const p3 = tvPage(saved2);
  eq("so the page after it is no restart, and the earlier restart is still listed", [p3.restarted, ((p3.now[0] || {}).restarts || []).length], [false, 1]);
  const saved3 = p3.saved();
  p3.close();

  // the helper installs a new build: webOS closes the display and the new one starts
  const p4 = tvPage(saved3, { build: "2026-12-11T10:00Z" });
  const r4 = (p4.now[0] || {}).restarts || [];
  eq("a restart into a new build says an update was being installed", [p4.restarted, r4.length, (r4[0] || {}).nb], [true, 2, true]);
  p4.close();
}
{
  // a page that dies before its first scene still counts: app.js notes once as it starts
  const p = tvPage([], { feedAnswers: false });
  const note = p.last() || {};
  eq("before its first scene (the feed has not answered yet) the page has noted that it is starting",
    [note.t, note.kind, note.up, note.planned, p.now.length], ["", "", 0, false, 0]);
  const saved = p.saved();
  p.close();
  const next = tvPage(saved);
  const listed = ((next.now[0] || {}).restarts || [])[0] || {};
  eq("so if it dies then, the next page lists a restart with no scene (\"starting up\")", [next.restarted, listed.t], [true, ""]);
  next.close();
}
{
  const page = tvPage([], { screen: "" });
  eq("a browser showing the page (not the TV) never notes or reports", [page.last(), page.now.length, page.restarted], [null, 0, undefined]);
  page.close();
}
eq("the app notes at once as it starts, then every 5 s",
  /RESTARTS\.start\(window\.localStorage[\s\S]{0,400}noteState\(false\);\s*setInterval\(function \(\) \{ noteState\(false\); \}, NOTE_MS\)/.test(tv("app.js")), true);

// ---------------------------------------------------------------- what reception-feed keeps of the report
console.log("reception-feed keeps the restarts (the real function, a fake database)");
const updates = [];
globalThis.__fakeCreateClient = () => ({
  from() {
    const api = {
      select() { return api; },
      eq() { return api; },
      maybeSingle() { return api; },
      update(v) { updates.push(v); return api; },
      then(res, rej) { return Promise.resolve({ data: { id: true, display_token: TOKEN }, error: null }).then(res, rej); },
    };
    return api;
  },
});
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
      b.onLoad({ filter: /.*/, namespace: "stub" }, (a) => ({
        loader: "js",
        contents: /supabase-js/.test(a.path) ? "export const createClient = (...a) => globalThis.__fakeCreateClient(...a);"
          : "export default { toString: async () => '<svg/>' };",
      }));
    },
  }],
});
const bundlePath = join(tmp, "reception-feed.mjs");
writeFileSync(bundlePath, bundled.outputFiles[0].text);
await import(pathToFileURL(bundlePath).href);
const report = async (now) => {
  updates.length = 0;
  const res = await handler(new Request("https://example.supabase.co/functions/v1/reception-feed", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: TOKEN, screen: "tv", op: "now", now }),
  }));
  return { status: res.status, kept: (updates.find((u) => "tv_now" in u) || {}).tv_now };
};
{
  const one = (over = {}) => ({ at: "2026-12-10T14:00:08.000Z", up: 5.4, t: "Great work, Jupiter", kind: "scene", music: "loading", video: "", clip: "", heap: 31.2, nb: false, ...over });
  const { status, kept } = await report({
    k: "x#1", i: 0, n: 9, t: ["Great work, Jupiter", "Jupiter giỏi lắm"], kind: "scene", build: BUILD, up: 61.6, heap: 28.4,
    restarts: [one({ secret: "x" }), one({ at: null }), one({ t: "T".repeat(500), music: "m".repeat(90), nb: "yes" }), one(), one(), one(), one()],
  });
  eq("the feed takes the report", [status, !!kept], [200, true]);
  eq("how long the page ran and its memory, in whole numbers", [kept.up, kept.heap], [62, 28]);
  eq("at most 5 restarts looked at; one without a time is left out", kept.restarts.length, 4);
  eq("each keeps only known fields", Object.keys(kept.restarts[0]).sort(), ["at", "clip", "heap", "kind", "music", "nb", "t", "up", "video"]);
  eq("numbers rounded", [kept.restarts[0].up, kept.restarts[0].heap], [5, 31]);
  eq("long words cut; an update is said only when the TV sent true", [kept.restarts[1].t.length, kept.restarts[1].music.length, kept.restarts[1].nb], [120, 40, false]);
}
{
  const { kept } = await report({ k: "x#1", t: ["Proud of today?", "Hôm nay con vui chứ?"], kind: "scene" });
  eq("an older display (sends none of it): no restarts, run time and memory unknown", [kept.restarts, kept.up, kept.heap], [[], null, null]);
}

// ---------------------------------------------------------------- the words on Admin > Reception > Screen
console.log("the words on Admin > Reception > Screen");
const libOut = join(tmp, "now.mjs");
writeFileSync(libOut, (await transform(read("src/lib/receptionNow.ts"), { loader: "ts", format: "esm" })).code);
const { describeRestarts, describeTvNow } = await import(pathToFileURL(libOut).href);
eq("each restart in words, newest first; one without a time is left out", describeRestarts([
  { at: "2026-12-10T14:00:46.000Z", up: 4, t: "", kind: "", music: "", video: "", nb: false },
  { at: "2026-12-10T14:00:33.000Z", up: 13, t: "Class highlights · Jupiter", kind: "highlight", music: "off for a video", video: "loading", nb: false },
  { at: "2026-12-10T14:00:20.000Z", up: 140, t: "Great work, Jupiter", kind: "scene", music: "loading", video: "", nb: true },
  { at: "not a time", t: "x" },
  { up: 3 },
]), [
  { atMs: Date.parse("2026-12-10T14:00:46Z"), afterSeconds: 4, scene: "starting up", doing: "", update: false },
  { atMs: Date.parse("2026-12-10T14:00:33Z"), afterSeconds: 13, scene: "Class highlights · Jupiter", doing: "video loading · music off for a video", update: false },
  { atMs: Date.parse("2026-12-10T14:00:20Z"), afterSeconds: 140, scene: "Great work, Jupiter", doing: "music loading a song", update: true },
]);
eq("a highlight's backup; music waiting after a restart, or quiet for a lesson", describeRestarts([
  { at: "2026-12-10T14:02:00Z", kind: "highlight", video: "backup:playing", music: "quiet: lesson" },
  { at: "2026-12-10T14:01:00Z", t: "Welcome, Venus", kind: "scene", music: "waiting: just started" },
]).map((r) => [r.scene, r.doing, r.afterSeconds]), [
  ["a class highlight", "the highlight's backup on screen · music quiet", null],
  ["Welcome, Venus", "music waiting (just started)", null],
]);
eq("nothing sent (an older display): no list", [describeRestarts(undefined), describeRestarts(null)], [[], []]);
{
  const T1 = Date.parse("2026-12-10T14:10:00Z");
  const row = (now) => ({ tv_now: { k: "x#1", i: 0, n: 3, t: ["Proud of today?", "Hôm nay con vui chứ?"], kind: "scene", started: "2026-12-10T14:09:50Z", ...now }, tv_now_at: "2026-12-10T14:09:55Z" });
  const view = describeTvNow(row({ up: 600, restarts: [{ at: "2026-12-10T14:00:46.000Z", up: 12 }] }), T1);
  eq("live: running without a restart for its run time when it reported, plus since", [view.state, view.runningForSeconds], ["live", 605]);
  eq("live: the restarts listed", view.restarts.map((r) => r.afterSeconds), [12]);
  const older = describeTvNow(row({}), T1);
  eq("an older display: no run time, no restarts", [older.runningForSeconds, older.restarts], [null, []]);
}
const card = read("src/components/admin/reception/NowOnTv.tsx");
eq("the Screen card shows the run time (live only) and the restarts", [
  /v\.state === "live" && v\.runningForSeconds != null/.test(card), /Running without a restart for/.test(card), /v\.restarts\.map/.test(card),
], [true, true, true]);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
