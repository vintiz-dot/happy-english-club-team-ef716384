// Reception TV animations (owner, 9 Dec 2026: "10 seconds animations, 20
// different types, then shuffle it. I want to keep eyes longer on the TV").
// public/reception-tv/motion.js builds twenty 10-second animations as HTML
// moved by CSS keyframes of transform and opacity. No video file: the TV plays
// ONE media element at a time (reception-tv-one-media.test.mjs), so the music
// keeps playing under them and the highlights keep the one player.
//
// Runs the TV's own files: the engine and the words in Node (vm), every
// animation and the display's loop (app.js) in jsdom.
import * as acorn from "acorn";
import { JSDOM, VirtualConsole } from "jsdom";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const tv = resolve(repo, "public", "reception-tv");
const read = (f) => readFileSync(resolve(tv, f), "utf8");
const motionJs = read("motion.js"), contentJs = read("motion-content.js"), css = read("motion.css");
const appJs = read("app.js"), indexHtml = read("index.html"), demoJs = read("demo-feed.js");

let pass = 0, fail = 0;
const eq = (n, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  console.log(`  ${g === w ? "PASS" : "FAIL"}  ${n}${g === w ? "" : ` :: got ${g}, want ${w}`}`);
  g === w ? pass++ : fail++;
};

// ---------------------------------------------------------------- the TV's rules
let es5 = true;
for (const [f, src] of [["motion.js", motionJs], ["motion-content.js", contentJs], ["app.js", appJs]]) {
  try { acorn.parse(src, { ecmaVersion: 5 }); } catch (e) { es5 = `${f}: ${e.message}`; break; }
}
eq("motion.js, motion-content.js and app.js parse as ES5 (Chromium 38)", es5, true);
const code = motionJs.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
eq("motion.js makes no <audio> or <video> element", /createElement\(\s*["'](audio|video)["']/.test(code) || /<(audio|video)\b/.test(code), false);
eq("motion.js never touches #keepawake or plays media", /keepawake|\.play\(/.test(code), false);
const cssCode = css.replace(/\/\*[\s\S]*?\*\//g, "");
eq("motion.css: no CSS variables, grid or gap (Chromium 38)", [/var\(--/.test(cssCode), /display:\s*grid/.test(cssCode), /(^|[;{\s])gap\s*:/.test(cssCode)], [false, false, false]);
eq("motion.css: every flex box has its -webkit- twin",
  (cssCode.match(/display:\s*flex/g) || []).length, (cssCode.match(/display:\s*-webkit-flex/g) || []).length);
eq("motion.css: nothing in it animates (motion.js owns every move)", /animation|transition/.test(cssCode), false);
const at = (s) => indexHtml.indexOf(s);
eq("index.html loads motion.css, then motion-content.js and motion.js before app.js",
  at("motion.css") > at("styles.css") && at("motion-content.js") > 0 && at("motion-content.js") < at("motion.js") && at("motion.js") < at('src="app.js"'), true);
eq("Admin > Reception has the switch for them", /key: "motion", label: "Short animations/.test(readFileSync(resolve(repo, "src/components/admin/tabs/ReceptionTab.tsx"), "utf8")), true);
// owner, 9 Dec 2026: the teacher is US-licensed, never "American" / "Giáo viên Mỹ"
eq("no 'American teacher' wording", /American|Giáo viên Mỹ/i.test(contentJs + motionJs), false);

// ---------------------------------------------------------------- the engine, in Node
function store() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
}
function engine() {
  const box = { window: {}, location: { search: "" }, localStorage: store() };
  vm.runInNewContext(contentJs, box);
  vm.runInNewContext(motionJs, box);
  return { M: box.window.HEC_MOTION, C: box.window.HEC_MOTION_CONTENT, box };
}
const { M, C } = engine();
const _ = M._;
eq("twenty-six animations, each its own", [M.ids.length, new Set(M.ids).size], [26, 26]);
eq("each lasts 10 seconds", M.seconds, 10);

const samples = (fn) => { const out = []; for (let i = 0; i <= 200; i++) out.push(fn(i / 200)); return out; };
const sp = samples(_.spring(1));
eq("critically damped spring: from 0 to 1, never past it, never back", [sp[0], sp[200], sp.every((v, i) => v <= 1 + 1e-9 && (!i || v >= sp[i - 1] - 1e-9))], [0, 1, true]);
const pl = samples(_.spring(0.45));
eq("the playful spring overshoots once and still ends at 1", [Math.max(...pl) > 1.05, pl[200]], [true, 1]);
const bo = samples(_.bounce);
eq("a dropped thing never goes through the floor (bounce <= 1, lands at 1)", [bo.every((v) => v <= 1 + 1e-9), bo[200]], [true, 1]);
const bz = samples(_.bezier(0.16, 1, 0.3, 1));
eq("ease-out curve climbs from 0 to 1", [bz[0], bz[200], bz.every((v, i) => !i || v >= bz[i - 1] - 1e-9)], [0, 1, true]);

const kf = _.compileItem({ x: [[1, 0], [2, 100, _.spring(1)]], o: [[5.44, 1], [5.45, 0]] }, 10);
eq("keys compile to one rule from 0% to 100%", [kf.indexOf("0%{") === 0, /100%\{[^}]*translate3d\(100px,0px,0\)[^}]*opacity:0\}$/.test(kf)], [true, true]);
eq("a jump (two keys at one time) stays a jump", /49\.98%\{opacity:1\}50%\{opacity:0\}/.test(_.compileItem({ o: [[0, 1], [5, 1], [5, 0]] }, 10)), true);
eq("a curve is sampled, a straight line is not", [kf.split("%{").length > 6, _.compileItem({ x: [[0, 0], [10, 500]] }, 10).split("%{").length - 1], [true, 2]);

// words for the clock and the calendar
eq("time in words", [_.timeWords(17, 5), _.timeWords(17, 23)[0], _.timeWords(8, 45), _.timeWords(16, 59)[0], _.timeWords(12, 0)[1], _.timeWords(21, 30)[1]], [
  ["It's five past five.", "Five oh five in the afternoon."], "It's twenty-three minutes past five.",
  ["It's quarter to nine.", "Eight forty-five in the morning."], "It's one minute to five.", "Twelve o'clock noon.", "Nine thirty in the evening."]);
eq("time in Vietnamese", [_.timeVi(17, 5), _.timeVi(9, 0), _.timeVi(20, 15)], ["Bây giờ là 5 giờ 5 phút chiều.", "Bây giờ là 9 giờ sáng.", "Bây giờ là 8 giờ 15 phút tối."]);
eq("dates in words (US: December ninth)", [1, 2, 3, 9, 12, 20, 21, 22, 23, 30, 31].map(_.ordinal),
  ["first", "second", "third", "ninth", "twelfth", "twentieth", "twenty-first", "twenty-second", "twenty-third", "thirtieth", "thirty-first"]);
eq("greeting by the time of day", [_.hello(9)[0], _.hello(14)[0], _.hello(19)[0]], ["Good morning", "Good afternoon", "Good evening"]);

// ---------------------------------------------------------------- the words
const bad = [];
const need = (cond, what) => { if (!cond) bad.push(what); };
const vi = (s) => typeof s === "string" && s.trim().length > 0;
for (const w of C.words) need(new RegExp(`\\b${w[0]}\\b`, "i").test(w[2]) && vi(w[1]) && vi(w[3]), `word ${w[0]}`);
for (const w of C.scrambles) {
  const order = _.scramble(w[0], 7), shown = order.map((i) => w[0][i]).join("");
  need(shown !== w[0] && [...shown].sort().join("") === [...w[0]].sort().join("") && vi(w[1]) && vi(w[2]) && vi(w[3]), `scramble ${w[0]} -> ${shown}`);
}
for (const w of C.missing) need(w[1] >= 0 && w[1] < w[0].length && /[A-Z]/.test(w[0][w[1]]) && vi(w[2]), `missing ${w[0]}`);
for (const o of C.odd) need(o[0].length === 4 && o[1] >= 0 && o[1] < 4 && vi(o[2]) && vi(o[3]), `odd ${o[0]}`);
for (const f of C.flips) need(vi(f[0]) && f[2].toLowerCase().includes(f[1].toLowerCase()) && vi(f[3]), `flip ${f[1]}`);
for (const o of C.opposites) need(o.every(vi), `opposites ${o[0]}`);
for (const r of C.rhymes) need(r[1].length === 4 && [...r[1], r[2]].every((x) => x.endsWith(r[0])), `rhyme -${r[0]}`);
for (const s of C.sentences) need(s[0].length >= 3 && /[.!?]$/.test(s[0][s[0].length - 1]) && vi(s[1]), `sentence ${s[0].join(" ")}`);
for (const c of C.chats) need(c.length === 4 && c.every((l) => (l[0] === "p" || l[0] === "c") && vi(l[1]) && vi(l[2])), `chat ${c[0][1]}`);
for (const L of "ABCDEFGHIJKLMNOPQRSTUVWXYZ") need((C.alphabet[L] || []).length === 3 && C.alphabet[L].every((w) => w[0].toUpperCase().includes(L) && vi(w[1])), `letter ${L}`);
for (const i of C.idioms) need(i.length === 5 && vi(i[1]) && vi(i[2]) && vi(i[3]) && (i[4] === "rain" || i[4] === ""), `idiom ${i[0]}`);
for (const f of C.facts) need(vi(f[0]) && vi(f[1]) && vi(f[2]), `fact ${f[0]}`);
for (const p of C.pip) need(p.length === 3 && p.every((l) => vi(l[0]) && vi(l[1])), `pip ${p[0][0]}`);
need(C.twisters.length >= 10 && C.twisters.every(vi), "twisters");
eq("every word, puzzle and line is complete and right (examples hold their word, rhymes rhyme, scrambles are scrambled)", bad, []);
eq("enough of each to rotate", [C.words.length >= 20, C.scrambles.length >= 20, C.flips.length >= 20, C.idioms.length >= 10, C.facts.length >= 10], [true, true, true, true, true]);

// ---------------------------------------------------------------- shuffled, in turn
const demoBox = { window: {} };
vm.runInNewContext(demoJs, demoBox);
const DEMO = demoBox.window.HEC_DEMO_FEED;
{
  const { M } = engine();
  const first = [];
  for (let i = 0; i < 26; i++) first.push(M.nextPick(DEMO).id);
  eq("all twenty-six play once before any plays again", new Set(first).size, 26);
  let prev = first[25], twice = 0;
  const seen = {};
  for (let i = 0; i < 520; i++) { const p = M.nextPick(DEMO); if (p.id === prev) twice++; prev = p.id; seen[p.id] = p.item; }
  eq("never the same one twice running, across 520 turns", twice, 0);
  eq("each comes back with its next word", seen["word-drop"], 20);
}
{
  const { M } = engine();
  const ids = new Set();
  for (let i = 0; i < 60; i++) ids.add(M.nextPick({}).id);
  eq("without a leaderboard or figures, the animations that need them sit out", ["numbers", "spotlight", "race", "galaxy"].filter((x) => ids.has(x)), []);
  eq("the other twenty-two still play", ids.size, 22);
}

// ---------------------------------------------------------------- every animation, every word, in jsdom
{
  const dom = new JSDOM("<!doctype html><html><head></head><body><div id=host></div></body></html>", { url: "http://localhost/index.html?demo=1&capture=1", runScripts: "outside-only" });
  const w = dom.window;
  w.eval(demoJs); w.eval(contentJs); w.eval(motionJs);
  const MM = w.HEC_MOTION, host = w.document.getElementById("host");
  const problems = [];
  let clips = 0, moving = Infinity;
  for (const T of MM.types) {
    const n = T.list ? T.list.length : 3;
    for (let item = 0; item < n; item++) {
      host.innerHTML = "";
      const el = w.document.createElement("div");
      host.appendChild(el);
      let c;
      try { c = MM.build(el, T.id, item, w.HEC_DEMO_FEED, { nowMs: Date.UTC(2026, 11, 9, 10, 23) }); } catch (e) { problems.push(`${T.id}#${item} throws ${e.message}`); continue; }
      const out = c.css();
      clips++;
      moving = Math.min(moving, c.items.length);
      if (/NaN|Infinity|undefined/.test(out)) problems.push(`${T.id}#${item} has a broken value`);
      for (const body of out.match(/%\{[^}]*\}/g) || []) {
        for (const decl of body.slice(2, -1).split(";")) if (decl && !/^(-webkit-transform|opacity):/.test(decl)) problems.push(`${T.id}#${item} animates ${decl.split(":")[0]}`);
      }
      if (/<(audio|video)\b/i.test(el.innerHTML)) problems.push(`${T.id}#${item} has a media element`);
    }
  }
  eq("every animation builds with every one of its words, moving only transform and opacity", problems.slice(0, 5), []);
  eq("built them all (330+ with today's words), each with plenty that moves", [clips >= 320, moving >= 8], [true, true]);
  const sc = MM.scene(w.HEC_DEMO_FEED, "clock", 2);
  eq("a scene the admin preview follows keeps its animation and words", [sc.k, sc.t[0], sc.kind], ["m:clock:2", "What time is it?", "motion"]);
  w.close();
}

// ---------------------------------------------------------------- the display's loop (app.js) in jsdom
function display(query, tweak) {
  const body = indexHtml.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<link[^>]*>/g, "");
  const vc = new VirtualConsole();
  const errors = [];
  vc.on("jsdomError", (e) => { if (!/Not implemented/.test(e.message)) errors.push(e.message); });
  const dom = new JSDOM(body, { url: `http://localhost/index.html${query}`, runScripts: "outside-only", virtualConsole: vc });
  const w = dom.window;
  w.eval(demoJs);
  if (tweak) tweak(w.HEC_DEMO_FEED);
  for (const f of ["config.js", "focus.js", "motion-content.js", "motion.js", "app.js"]) w.eval(read(f));
  const titles = w.__hecSceneTitles();
  const dots = w.document.querySelectorAll("#dots .d").length;
  w.close();
  return { titles, dots, errors };
}
{
  const { titles, dots, errors } = display("?demo=1");
  const pos = titles.map((t, i) => (t === "Animation" ? i : -1)).filter((i) => i >= 0);
  eq("the loop runs with no error", errors, []);
  eq("an animation after every two scenes", pos.every((p, k) => p === 2 + 3 * k) && pos.length === Math.floor((titles.length + 1) / 3), true);
  eq("the animations get no dot of their own in the footer", dots, titles.length - pos.length);
}
{
  const { titles } = display("?demo=1", (f) => { f.settings.sections.motion = false; });
  eq("Admin's switch off: no animation", titles.includes("Animation"), false);
}
{
  // 18:42: Jupiter's pick-up and SKY 1's drop-off (the demo feed's lessons)
  const { titles } = display("?demo=1&at=18:42");
  const first = titles.indexOf("Animation");
  const lastClass = Math.max(...titles.map((t, i) => (/^(Great work|Welcome,|Today we learned|Star sentences|Our class today|Stars of the lesson|Last lesson|Class highlights|Class Stars ·)/.test(t) ? i : -1)));
  eq("drop-off and pick-up: the class's card, lesson cards, clips and board come first", [first > lastClass, lastClass > 5], [true, true]);
}
{
  const { titles } = display("?demo=1&motion=race&item=1");
  eq("?motion=race previews only that animation", titles, ["Points race", "Points race", "Points race"]);
}
eq("the admin preview can follow an animation on the TV", /m:\(\[a-z-\]\+\):\(\\d\+\)/.test(appJs) && /sc\.kind === "motion"\) \{ sc\.at = into/.test(appJs), true);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
