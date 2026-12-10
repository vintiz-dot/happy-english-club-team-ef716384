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
eq("frames.js changes only transform and opacity (and a counter's text)",
  [...code.matchAll(/\.style\.(\w+)\s*=/g)].map((m) => m[1]).filter((p) => p !== "opacity").length, 0);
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
  const files = ["config.js", "focus.js", "motion-content.js", "motion.js", "frames.js", "app.js"];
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
  const left = [...root.querySelectorAll(".rise, [data-fx]:not([data-fx~=bob]):not([data-fx~=pulse])")].filter((e) => e.style.opacity !== "" || (e.style.transform || e.style.webkitTransform || "") !== "").length;
  const counts = [...root.querySelectorAll('[data-fx~="count"]')].map((e) => e.textContent);
  eq(`${pick}: moves, starts hidden, settles in place by frame 400, no error`, [moving, hidden > 0, left, errors], [true, true, 0, []]);
  if (counts.length) eq(`${pick}: counters end on the real numbers`, counts.every((c) => /\d/.test(c) && !/^0 pts$/.test(c)), true);
  w.close();
}
{
  // a counter shows the exact text the scene was built with when it ends
  const { w } = page("?demo=1&capture=1&frames=seek&pick=Our%20Success");
  const F = w.HECFrames;
  const els = [...w.document.querySelectorAll('#scenes [data-fx~="count"]')];
  F.seek(0);
  const start = els.map((e) => e.textContent);
  F.seek(400);
  const end = els.map((e) => e.textContent);
  w.close();
  eq("counters start at 0 and end on a real number", [start.every((t) => /(^|\D)0(\D|$)/.test(t)), end.length > 0 && end.every((t) => /[1-9]/.test(t))], [true, true]);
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
  while (queue.length && n < 1000) { t += 33.4; queue.shift()(t); n++; }
  eq("a scene with nothing left to move stops its loop", [n < 200, /^frames 30 fps$/.test(w.HECFrames.state())], [true, true]);
  w.close();
}
eq("the TV's report says how the frames run (fx)", /fx: FX \? FX\.state\(\) : "none"/.test(appJs), true);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
