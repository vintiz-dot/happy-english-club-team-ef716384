// The games' screens, drawn for real in a pretend browser (bug audit, 2 Jan 2027).
//   guards.ts         the safety timers of a ride, a dash and a shot stand still while the game is paused
//   StudentGames.tsx  a list of games that could not be read says so, with "Try again"; never "nothing set"
//   arcade/api.ts     a set is "saved" only when the database changed a row
//   CrewRun.tsx       the key that marks the last answer does not also end the class shout
//   speakGames        "Save again" sends the same game under the same id, and the old way before the update is in
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { tmpdir } from "node:os";
import { build } from "esbuild";
import { JSDOM } from "jsdom";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want), JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

const dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", { url: "https://app.test/student/games", pretendToBeVisual: true });
for (const k of ["window", "document", "HTMLElement", "Element", "Node", "localStorage", "sessionStorage", "MutationObserver", "getComputedStyle", "requestAnimationFrame", "cancelAnimationFrame", "CustomEvent", "Event", "SVGElement"]) globalThis[k] ??= dom.window[k];
Object.defineProperty(globalThis, "navigator", { value: dom.window.navigator, configurable: true });
dom.window.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
globalThis.matchMedia = dom.window.matchMedia;
globalThis.ResizeObserver = dom.window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

/** The page's surroundings as plain stand-ins; the page itself, its words and the design system are the real files. */
const STUB = {
  "@/integrations/supabase/client": "export const supabase = globalThis.__db;",
  "@/components/Layout": "export default ({ children }) => children;",
  "@/components/arcade/home/Missions": "export const Missions = () => null; export const missionsOf = () => [];",
  "@/components/student/CustomAvatarStudio": "export const CustomAvatarStudio = () => null;",
  "@/components/family/FamilyNoChildShown": "export const FamilyNoChildShown = () => null;",
  "@/components/family/useRememberedChildShown": "export const useRememberedChildShown = () => ({ studentId: 'kid-1', view: 'child' });",
  "@/components/speakGames/SpeakGames": "import React from 'react'; export const SpeakGames = ({ allowed }) => React.createElement('p', { 'data-games': '' }, (allowed ?? ['all']).join(','));",
  "@/components/student/familyAudience": "export const useChildAudience = () => ({ family: false, childName: '' });",
  "@/hooks/useAgeBand": "export const useAgeBand = () => ({ viBeneath: false });",
  "@/hooks/useAuth": "export const useAuth = () => ({ user: { id: 'u-1' }, role: 'student', loading: false });",
  "@/contexts/StudentProfileContext": "export const useStudentProfile = () => ({ studentId: 'kid-1', setStudentId() {} });",
  "@/lib/lessonDecks/views": "export const classBook = () => null;",
  "@/lib/speakGames/pip": "export const databasePip = () => undefined;",
};
const entry = resolve(tmpdir(), `games-screens.${process.pid}.tsx`), out = resolve(tmpdir(), `games-screens.${process.pid}.mjs`);
writeFileSync(entry, `
  export { default as React, act } from "react"; export { createRoot } from "react-dom/client"; export { MemoryRouter } from "react-router-dom";
  export { QueryClient, QueryClientProvider } from "@tanstack/react-query";
  export { default as StudentGames } from "@/pages/StudentGames";
  export { useGuards } from "@/components/arcade/guards";
  export { saveSet, renameSet } from "@/lib/arcade/api";
  export { databaseStore } from "@/lib/speakGames/api";
`);
await build({
  entryPoints: [entry], bundle: true, format: "esm", platform: "node", outfile: out, logLevel: "silent", jsx: "automatic", nodePaths: [resolve(repo, "node_modules")],
  define: { "import.meta.env": "{}", "process.env.NODE_ENV": '"development"' }, loader: { ".css": "empty", ".png": "empty", ".svg": "empty", ".webp": "empty" },
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
  plugins: [{ name: "stand-ins", setup(b) {
    b.onResolve({ filter: /^@\// }, (a) => (STUB[a.path] ? { path: a.path, namespace: "stub" } : b.resolve("./" + a.path.slice(2), { resolveDir: resolve(repo, "src"), kind: a.kind })));
    b.onLoad({ filter: /.*/, namespace: "stub" }, (a) => ({ contents: STUB[a.path], loader: "js", resolveDir: repo }));
  } }],
});
// the pretend database: every table and call answers from ANSWER, which each part sets
let ANSWER = {}; const asked = [];
const row = (name) => { const a = ANSWER[name]; return typeof a === "function" ? a() : a ?? { data: [], error: null }; };
const chain = (name) => { const p = new Proxy(function () {}, { get: (_t, k) => (k === "then" ? (res, rej) => Promise.resolve(row(name)).then(res, rej) : (...a) => { asked.push([name, k, ...a]); return p; }) }); return p; };
globalThis.__db = { from: (t) => chain(t), rpc: (fn, args) => { asked.push([fn, args]); return Promise.resolve(typeof ANSWER[fn] === "function" ? ANSWER[fn](args) : ANSWER[fn] ?? { data: null, error: null }); } };
const M = await import(pathToFileURL(out).href);
const { React, act, createRoot } = M;
const h = React.createElement;
const settle = async () => { for (let i = 0; i < 8; i++) await act(async () => { await new Promise((r) => setTimeout(r, 5)); }); };

console.log("the safety timers stand still while the game is paused");
{
  // a clock the test moves by hand
  const real = { set: globalThis.setTimeout, clear: globalThis.clearTimeout, now: Date.now };
  let t = 1_000_000, n = 0; const due = new Map();
  const forward = (ms) => { const end = t + ms; for (;;) { const next = [...due].filter(([, d]) => d.at <= end).sort((a, b) => a[1].at - b[1].at)[0]; if (!next) break; due.delete(next[0]); t = next[1].at; next[1].fn(); } t = end; };
  const box = document.createElement("div"), root = createRoot(box);
  let guard; const Game = ({ paused }) => { guard = M.useGuards(paused); return null; };
  const show = (paused) => act(async () => root.render(h(Game, { paused })));
  await show(false);
  {
    const fakeSet = (fn, ms) => { due.set(++n, { fn, at: t + ms }); return n; }, fakeClear = (id) => { due.delete(id); };
    const fake = (fn) => { globalThis.setTimeout = fakeSet; globalThis.clearTimeout = fakeClear; Date.now = () => t; try { return fn(); } finally { globalThis.setTimeout = real.set; globalThis.clearTimeout = real.clear; Date.now = real.now; } };
    // effects must run on the pretend clock too: render inside it, synchronously
    const render = (paused) => fake(() => act(() => { root.render(h(Game, { paused })); }));
    const fired = [];
    fake(() => guard(() => fired.push("ride"), 12000));
    fake(() => forward(5000)); render(true); fake(() => forward(60000));
    eq("a minute of pause in the middle of a ride ends nothing", fired, []);
    render(false); fake(() => forward(6900));
    eq("after the pause the time that was left is still to come", fired, []);
    fake(() => forward(200));
    eq("and then the timer does its work", fired, ["ride"]);
    render(true); fake(() => guard(() => fired.push("late"), 1000)); fake(() => forward(5000));
    eq("one started while paused waits for the game to go on", fired, ["ride"]);
    render(false); fake(() => forward(1000));
    eq("and runs then", fired, ["ride", "late"]);
    const stop = fake(() => guard(() => fired.push("never"), 1000)); fake(() => stop()); render(true); render(false); fake(() => forward(5000));
    eq("a stopped one never runs, whatever is paused later", fired, ["ride", "late"]);
    fake(() => guard(() => fired.push("gone"), 1000)); fake(() => act(() => root.unmount())); fake(() => forward(5000));
    eq("nor one of a game that was closed", fired, ["ride", "late"]);
  }
  for (const f of ["LaneDash", "BoomShot", "CrewRun"]) {
    const src = readFileSync(resolve(repo, `src/components/arcade/${f}.tsx`), "utf8");
    ok(`${f} starts its safety timers this way`, /const guard = useGuards\(paused\)/.test(src) && !/setTimeout\((arrive|arriveNow|\(\) => endDash|\(\) => \{ if \(flyingRef)/.test(src));
  }
}

console.log("the child's page: a list that could not be read is not an empty list");
{
  const CLASS = { data: [{ class_id: "c1", start_date: null, end_date: null, classes: { id: "c1", name: "Venus", curriculum: null, age_range: null } }], error: null };
  const open = async (answer) => {
    ANSWER = { enrollments: CLASS, students: { data: { full_name: "Ruby", avatar_url: null }, error: null }, ...answer };
    const box = document.createElement("div"); document.body.append(box);
    const root = createRoot(box), client = new M.QueryClient({ defaultOptions: { queries: { retry: false } } });
    await act(async () => root.render(h(M.QueryClientProvider, { client }, h(M.MemoryRouter, { initialEntries: ["/student/games"] }, h(M.StudentGames)))));
    await settle();
    return { box, text: () => box.textContent, close: () => act(async () => root.unmount()) };
  };
  const down = { data: null, error: { message: "Failed to fetch" } };
  let p = await open({ arcade_assigned: down });
  ok("the list could not be read: the page says so", !!p.box.querySelector("[data-games-list-failed]") && /could not read your games/i.test(p.text()), p.text().slice(0, 200));
  ok("and never that nothing is set", !p.box.querySelector("[data-games-not-set]"));
  ANSWER.arcade_assigned = { data: [{ id: "a1", class_id: "c1", class_name: "Venus", game: "sprint", place: "home", set_id: null, set_title: null, config: {}, due_on: null, created_at: "2027-01-01T00:00:00Z", done: 0 }], error: null };
  await act(async () => [...p.box.querySelectorAll("button")].find((b) => /try again/i.test(b.textContent)).click());
  await settle();
  ok("Try again reads it, and the game is there", p.box.querySelector("[data-games]")?.textContent === "sprint", p.text().slice(0, 200));
  await p.close();
  p = await open({ arcade_assigned: { data: [], error: null } });
  ok("a list that was read and is empty still says nothing is set", !!p.box.querySelector("[data-games-not-set]") && !p.box.querySelector("[data-games-list-failed]"));
  await p.close();
  p = await open({ arcade_assigned: { data: null, error: { code: "PGRST202", message: "Could not find the function" } } });
  ok("a server without assigning yet: all games, as before", p.box.querySelector("[data-games]")?.textContent === "all");
  await p.close();
  p = await open({ enrollments: down, arcade_assigned: { data: [], error: null } });
  ok("the child's classes could not be read: the same message, not \"no games for this class\"", !!p.box.querySelector("[data-games-list-failed]"));
  await p.close();
}

console.log("a set is saved only when the database changed it");
{
  const said = async (fn) => { try { return await fn(); } catch (e) { return `! ${e.message}`; } };
  const set = { id: "s1", title: "Unit 3", questions: [] };
  ANSWER = { arcade_sets: { data: [{ id: "s1" }], error: null } };
  eq("changed: its id comes back", await said(() => M.saveSet(set)), "s1");
  ANSWER = { arcade_sets: { data: [], error: null } };
  ok("no row changed: an error, never saved", /^! Nothing was saved/.test(await said(() => M.saveSet(set))) && /^! Nothing was saved/.test(await said(() => M.renameSet("s1", "New name"))));
  ANSWER = { arcade_sets: { data: null, error: { message: "permission denied" } } };
  eq("a refusal keeps its own words", await said(() => M.saveSet(set)), "! permission denied");
}

console.log("a finished speaking game keeps its id");
{
  const sent = () => asked.filter(([fn]) => fn === "speak_finish").map(([, a]) => a.p_play ?? null);
  const store = M.databaseStore("kid-1", "c1"), play = () => store.finish("sprint", 60, 900, 2, [], "id-1");
  asked.length = 0; ANSWER = { speak_finish: { data: null, error: { message: "Failed to fetch" } } };
  await play().catch(() => {}); await play().catch(() => {});
  eq("sent twice, the same id twice; a lost answer is not sent again by itself", sent(), ["id-1", "id-1"]);
  asked.length = 0; ANSWER = { speak_finish: (a) => (a.p_play ? { data: null, error: { code: "PGRST202", message: "Could not find the function" } } : { data: { points_awarded: 5 }, error: null }) };
  eq("before the update is in, the game is saved the old way", [(await play()).pointsAwarded, sent()], [5, ["id-1", null]]);
  const results = readFileSync(resolve(repo, "src/components/speakGames/Results.tsx"), "utf8"), show = readFileSync(resolve(repo, "src/components/speakGames/TeamShowdown.tsx"), "utf8");
  ok("the two screens make the id once for a game, not once for a press of the button", /const playId = useRef\(newPlayId\(\)\)/.test(results) && /playId\.current\)/.test(results) && /if \(!playIds\.current\.has\(g\)\) playIds\.current\.set\(g, newPlayId\(\)\)/.test(show));
}

console.log("the class shout");
{
  const crew = readFileSync(resolve(repo, "src/components/arcade/CrewRun.tsx"), "utf8");
  ok("a held key never ends it, nor any key in its first half second", /s\.phase === "shout" && space && !e\.repeat && Date\.now\(\) - shoutAt\.current >= 500\) wake\(\)/.test(crew));
  ok("the half second is counted from the moment the shout begins", /if \(run\.phase === "shout"\) shoutAt\.current = Date\.now\(\)/.test(crew));
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
