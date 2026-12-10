// Reception TV screens designed in Remotion (owner, 10 Dec 2026: "use remotion
// to rebuild all the screens of the tv"; chose "Remotion design, live on TV").
// public/reception-tv/frames.js moves every scene frame by frame with
// Remotion's spring() and interpolate() maths; Remotion Studio (remotion/)
// drives the same file through HECFrames.seek(). The TV (Chromium 38) runs no
// Remotion code and plays no video of the screens.
import * as acorn from "acorn";
import { JSDOM, VirtualConsole } from "jsdom";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const tv = resolve(repo, "public", "reception-tv");
const read = (f) => readFileSync(resolve(tv, f), "utf8");
const framesJs = read("frames.js"), appJs = read("app.js"), indexHtml = read("index.html"), css = read("styles.css"), demoJs = read("demo-feed.js");

let pass = 0, fail = 0;
const eq = (n, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  console.log(`  ${g === w ? "PASS" : "FAIL"}  ${n}${g === w ? "" : ` :: got ${g}, want ${w}`}`);
  g === w ? pass++ : fail++;
};

// ---------------------------------------------------------------- the TV's rules
let es5 = true;
try { acorn.parse(framesJs, { ecmaVersion: 5 }); acorn.parse(appJs, { ecmaVersion: 5 }); } catch (e) { es5 = e.message; }
eq("frames.js and app.js parse as ES5 (Chromium 38)", es5, true);
const code = framesJs.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
eq("frames.js makes no media element or canvas (one media element on this TV, its memory)",
  /createElement\(\s*["'](audio|video|canvas)["']/.test(code) || /<(audio|video|canvas)\b/.test(code) || /\.play\(/.test(code), false);
eq("frames.js changes only transform and opacity per frame (visibility of a leaving scene; once per scene a paper's colour and a counting number's width)",
  [...code.matchAll(/\.style\.(\w+)\s*=/g)].map((m) => m[1]).filter((p) => !["opacity", "visibility", "backgroundColor", "width", "textAlign"].includes(p)), []);
// "elements on the right look wonky" (owner, 10 Dec 2026): a card caught half-way through a 3D tilt
// reads as a fault, and so does a wide card that turns. Entrances are straight moves.
eq("nothing tilts in 3D, and no part of a scene's layout turns (only the crown, Pip, a word rising, a star, paper, a spotlight)",
  [/rotateY|perspective\(/.test(code), (code.match(/rotateX\(/g) || []).length, /case "(rise|slide|row|pop|grow|stamp|pulse)":[^]*?break;/g.test(code) &&
    [...code.matchAll(/case "(rise|slide|row|pop|grow|stamp|pulse)":([^]*?)break;/g)].some((m) => /rotate|skew/.test(m[2]))], [false, 1, false]);
eq("one requestAnimationFrame loop", (code.match(/raf\.call\(w, tick\)/g) || []).length, 2);
const at = (s) => indexHtml.indexOf(s);
eq("index.html loads frames.js before app.js", at('src="frames.js"') > 0 && at('src="frames.js"') < at('src="app.js"'), true);
const cssCode = css.replace(/\/\*[\s\S]*?\*\//g, "");
eq("the CSS rise plays only as the fallback (.fx-css)", (cssCode.match(/^[^{}]*\.rise[^{]*\{[^}]*animation:/gm) || []).every((r) => /\.fx-css/.test(r)), true);
eq("no CSS variables, grid or gap added", [/var\(--/.test(cssCode), /display:\s*grid/.test(cssCode)], [false, false]);

// ---------------------------------------------------------------- Remotion's maths
function page(query, opts = {}) {
  const body = indexHtml.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<link[^>]*>/g, "");
  const vc = new VirtualConsole(), errors = [];
  vc.on("jsdomError", (e) => { if (!/Not implemented/.test(e.message)) errors.push(e.message); });
  const dom = new JSDOM(body, { url: `http://localhost/index.html${query}`, runScripts: "outside-only", virtualConsole: vc });
  const w = dom.window;
  if (opts.raf) w.requestAnimationFrame = opts.raf;
  w.eval(demoJs);
  const files = ["config.js", "focus.js", "motion-content.js", "motion.js", "frames.js", "speakers.js", "app.js"];
  for (const f of files) w.eval(read(f));
  return { w, errors };
}
{
  const { w } = page("?demo=1&frames=seek&capture=1&pick=Welcome");
  const F = w.HECFrames;
  // spring({ frame, fps: 30, config }) from remotion 4.0.549, frames 1, 3, 5, 8, 12, 20, 30, 45
  const want = {
    soft: [{ damping: 200 }, [0.044625, 0.264241, 0.496332, 0.745227, 0.908422, 0.990243, 0.999501, 0.999995]],
    snappy: [{ damping: 14, stiffness: 140 }, [0.066133, 0.415502, 0.777482, 1.063963, 1.075362, 0.990097, 1.000982, 0.999985]],
    bouncy: [{ damping: 9, stiffness: 120 }, [0.059816, 0.413264, 0.83234, 1.204942, 1.164792, 0.945456, 1.012066, 1.000525]],
    plain: [{}, [0.049415, 0.3403, 0.695892, 1.06494, 1.153123, 0.978909, 1.00217, 0.999365]],
  };
  for (const [n, [cfg, vals]] of Object.entries(want)) {
    const got = [1, 3, 5, 8, 12, 20, 30, 45].map((f) => F.spring(f, cfg));
    eq(`spring (${n}) matches Remotion's to 5 decimals`, got.every((v, i) => Math.abs(v - vals[i]) < 1e-5), true);
  }
  eq("interpolate clamps and is linear between", [F.interpolate(-5, [0, 10], [0, 100]), F.interpolate(5, [0, 10], [0, 100]), F.interpolate(50, [0, 10], [0, 100])], [0, 50, 100]);
  w.close();
}

// ---------------------------------------------------------------- every screen, through seek()
const { w: w0 } = page("?demo=1&capture=1&frames=seek");
const titles = w0.__hecSceneTitles().filter((t) => t !== "Animation" && !/^Life at HEC|^Class highlights/.test(t));
w0.close();
const picks = [...new Set(titles.map((t) => t.split(/ ·| \(|, /)[0]))];
eq("the demo loop has the main screens", ["Welcome", "Leaderboard", "Class Stars", "Our Success", "Talk to us"].every((p) => picks.includes(p)), true);
for (const pick of picks) {
  const { w, errors } = page(`?demo=1&capture=1&frames=seek&pick=${encodeURIComponent(pick)}`);
  const F = w.HECFrames, root = w.document.getElementById("scenes");
  const moving = F.seek(0);
  const hidden = [...root.querySelectorAll(".rise, [data-fx]")].filter((e) => e.style.opacity === "0").length;
  F.seek(400);
  // what keeps moving for as long as it is shown is allowed a transform: the crown, Pip, a code that breathes, a beat, a hop
  const KEEPS = /\b(bob|pulse|drop|nudge|hop)\b/;
  const left = [...root.querySelectorAll(".rise, [data-fx]")].filter((e) => !KEEPS.test(e.getAttribute("data-fx") || ""))
    .filter((e) => e.style.opacity !== "" || (e.style.transform || e.style.webkitTransform || "") !== "").length;
  const turned = [...root.querySelectorAll(".rise, [data-fx]")].filter((e) => !/\b(bob|drop)\b/.test(e.getAttribute("data-fx") || ""))
    .filter((e) => /rotate|skew/.test(e.style.transform || e.style.webkitTransform || "")).length;
  eq(`${pick}: moves, starts hidden, settles in place by frame 400, nothing left turned, no error`, [moving, hidden > 0, left, turned, errors], [true, true, 0, 0, []]);
  w.close();
}
{
  // a big number counts up in a box of its own, then stops on the real number; a rating never counts
  const { w } = page("?demo=1&capture=1&frames=seek&pick=Leaderboard");
  const F = w.HECFrames, d = w.document;
  const pts = () => [...d.querySelectorAll("#scenes .pod .pts")].map((e) => e.textContent);
  F.seek(30);
  const mid = pts();
  F.seek(400);
  eq("the podium's points count up from below and stop on the real numbers", [mid.every((t) => /^\d+ pts$/.test(t)), mid.some((t, i) => parseInt(t, 10) < [940, 980, 905][i]), pts()], [true, true, ["940 pts", "980 pts", "905 pts"]]);
  w.close();
}
{
  const { w } = page("?demo=1&capture=1&frames=seek&pick=Welcome");
  const F = w.HECFrames, d = w.document;
  const all = [...d.querySelectorAll('#scenes [data-fx~="count"]')];
  const rating = all.filter((e) => /\d\.\d/.test(e.textContent));
  F.seek(20);
  eq("a rating (5.0★) is never counted: a number on the way would read as a real score", [rating.length > 0, rating.every((e) => !e.querySelector(".fx-num") && /5\.0/.test(e.textContent))], [true, true]);
  // the headline: every word in its own window, the gold phrase with a line to draw under it
  const words = d.querySelectorAll("#scenes .fx-m > .fx-w").length, ul = d.querySelectorAll("#scenes .fx-m > .fx-ul");
  F.seek(9);
  const before = [...ul].map((u) => u.style.opacity);
  F.seek(120);
  eq("the headline's words sit in masks and the gold phrase gets its line", [words > 4, ul.length, before, [...ul].map((u) => u.style.opacity)], [true, 1, ["0"], [""]]);
  w.close();
}
{
  // emphasis that repeats: a beat (nudge) grows a part by a few pixels and never turns it
  const { w } = page("?demo=1&capture=1&frames=seek&pick=Talk%20to%20us");
  const F = w.HECFrames, d = w.document;
  const hot = d.querySelector("#scenes .hotline"), qr = d.querySelector("#scenes .bigqr");
  const tf = (e) => e.style.transform || e.style.webkitTransform || "";
  const seen = new Set();
  for (let f = 60; f < 400; f++) { F.seek(f); seen.add(tf(hot)); }
  const scales = [...seen].map((t) => +(/^scale\(([\d.]+)\)$/.exec(t) || [0, t === "" ? 1 : NaN])[1]);
  eq("the hotline beats now and then: a small scale only, at rest in between", [seen.has(""), scales.every((v) => v >= 1 && v <= 1.061), Math.max(...scales) > 1.02], [true, true, true]);
  eq("a code to scan has its rings and never shrinks below its own size (this TV blurs what is drawn small and grown)",
    [qr.querySelectorAll(".fx-ring").length, (() => { let min = 9; for (let f = 0; f < 200; f++) { F.seek(f); const m = /scale\(([\d.]+)\)/.exec(tf(qr)); if (m) min = Math.min(min, +m[1]); } return min >= 0.97; })()], [2, true]);
  w.close();
}

// ---------------------------------------------------------------- too slow for the TV: back to CSS
{
  const queue = [];
  const { w } = page("?demo=1&capture=1&pick=Leaderboard", { raf: (fn) => queue.push(fn) });
  let t = 0;
  for (let i = 0; i < 80 && queue.length; i++) { t += 125; queue.shift()(t); } // 8 frames a second
  eq("a TV slower than 12 fps goes back to the CSS rise and says so", [w.HECFrames.state(), / fx-css/.test(" " + w.document.body.className)], ["css (slow 8 fps)", true]);
  w.close();
}
{
  const queue = [];
  const { w } = page("?demo=1&capture=1&pick=Our%20Success", { raf: (fn) => queue.push(fn) });
  let t = 0, n = 0;
  while (queue.length && n < 300) { t += 33.4; queue.shift()(t); n++; }
  eq("at TV speed the frames keep running and say so", /^frames 30 fps$/.test(w.HECFrames.state()), true);
  w.close();
}
{
  // a highlight plays: once the change of scene is over, nothing moves, so the one video player has the TV
  const queue = [];
  const { w } = page("?demo=1&capture=1&pick=Class%20highlights", { raf: (fn) => queue.push(fn) });
  let t = 0, n = 0;
  while (queue.length && n < 1000) { t += 33.4; queue.shift()(t); n++; }
  eq("during a highlight the loop stops after the change of scene", [n > 20, n < 90], [true, true]);
  const sc = [...w.document.querySelectorAll("#scenes .scene")];
  eq("... and the engine never touches the scene the video is in", [sc.length, sc.every((e) => e.style.opacity === "" && (e.style.transform || e.style.webkitTransform || "") === "")], [2, true]);
  w.close();
}
{
  const { w } = page("?demo=1&capture=1&frames=seek&pick=Leaderboard");
  const d = w.document, F = w.HECFrames;
  eq("the stage's light and the gold sweep are made once", [d.querySelectorAll("#fx-ambient").length, d.querySelectorAll("#fx-wipe").length, d.querySelectorAll(".fx-spark").length], [1, 1, 22]);
  const sweep = d.querySelector("#fx-wipe .fx-wipe-move");
  const xs = [4, 8, 12, 16, 20].map((f) => { F.seek(f); return +(/translate3d\((-?[\d.]+)px/.exec(sweep.style.transform || sweep.style.webkitTransform) || [0, NaN])[1]; });
  F.seek(60);
  const after = sweep.style.transform || sweep.style.webkitTransform;
  // eased, it crossed the screen in four frames and nobody saw it
  eq("the sweep crosses the screen at a steady speed (under 160 px a frame), then goes away",
    [xs.every((x, i) => i === 0 || (x - xs[i - 1] > 0 && x - xs[i - 1] <= 640)), xs[0] < -900, xs[4] > 900, /-3000px/.test(after)], [true, true, true, true]);
  eq("the winner's glow is behind the picture and the paper in front (two parts)", [d.querySelectorAll("#scenes .fx-glow .fx-halo").length, d.querySelectorAll("#scenes .fx-burst .fx-halo").length, d.querySelectorAll("#scenes .fx-glint .fx-star").length], [1, 0, 4]);
  const rk = [...d.querySelectorAll("#scenes .pod .rk")];
  F.seek(9 + 14 + 3);
  const big = rk.map((e) => +(/scale\(([\d.]+)\)/.exec(e.style.transform || e.style.webkitTransform || "") || [0, 1])[1]);
  eq("the ranks land like a stamp: from big to their size", [rk.length, Math.max(...big) > 1.5], [3, true]);
  const bits = [...d.querySelectorAll(".fx-bit")];
  F.seek(60);
  eq("the winner gets a burst of paper, then it is gone", [bits.length, bits.some((b) => b.style.opacity === "")], [48, true]);
  F.seek(400);
  eq("... and none is left on screen", bits.every((b) => b.style.opacity === "0"), true);
  w.close();
}
eq("the TV's report says how the frames run (fx)", /fx: FX \? FX\.state\(\) : "none"/.test(appJs), true);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
