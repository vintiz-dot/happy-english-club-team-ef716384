// The display boards on Remotion (10 Dec 2026): src/components/leaderboard/remotion.
// keyframes.ts reads each board's CSS @keyframes and draws them from the
// frame number; these cases hold the reader to what the CSS says, and the
// boards and wrapper to the rules that keep a projector working.
import { readFileSync, mkdtempSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { tmpdir } from "node:os";
import * as esbuild from "esbuild";

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const near = (a, b, e = 0.02) => Math.abs(a - b) <= e;

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..", "..");
const read = (p) => readFileSync(join(root, p), "utf8");

const out = join(mkdtempSync(join(tmpdir(), "lb-remotion-")), "keyframes.mjs");
await esbuild.build({
  entryPoints: [join(root, "src/components/leaderboard/remotion/keyframes.ts")],
  bundle: true, format: "esm", platform: "node", outfile: out, logLevel: "silent",
  nodePaths: [join(root, "node_modules")],
});
const K = await import(pathToFileURL(out).href);

const xf = (t) => {
  const m = /translate\(([-\d.]+)(px|%), ([-\d.]+)(px|%)\) rotate\(([-\d.]+)deg\) scale\(([-\d.]+), ([-\d.]+)\)/.exec(t ?? "");
  return m ? { tx: +m[1], unit: m[2], ty: +m[3], rot: +m[5], sx: +m[6], sy: +m[7] } : t === "none" ? { tx: 0, ty: 0, rot: 0, sx: 1, sy: 1 } : null;
};

console.log("reading @keyframes");
const T = K.parseKeyframes("@keyframes a{0%{opacity:0;transform:translateY(26px)}100%{opacity:1;transform:none}}@keyframes b{0%,49.9%{opacity:1}50%,100%{opacity:.22}}@keyframes c{from{transform:translateX(-120%)}to{transform:translateX(330%)}}");
ok("three blocks read", Object.keys(T).join() === "a,b,c");
ok("a shared selector gives two stops", T.b.length === 4);
const a0 = K.sampleKeyframes(T.a, 0, "linear"), a5 = K.sampleKeyframes(T.a, 0.5, "linear"), a1 = K.sampleKeyframes(T.a, 1, "linear");
ok("start is the first stop", a0.opacity === 0 && xf(a0.transform).ty === 26);
ok("halfway is halfway (linear)", near(a5.opacity, 0.5) && near(xf(a5.transform).ty, 13));
ok("end is the element's own transform", a1.opacity === 1 && a1.transform === "none");
ok("before its delay a move holds its first frame", K.sampleKeyframes(T.a, -3).opacity === 0);
ok("a percent translate stays a percent", xf(K.sampleKeyframes(T.c, 0.5, "linear").transform).unit === "%");
ok("ease-out is ahead of linear at the midpoint", K.sampleKeyframes(T.a, 0.5, "ease-out").opacity > 0.5);

console.log("landings on a spring");
const drop = K.parseKeyframes("@keyframes d{0%{opacity:0;transform:translateY(-150px) scale(.5)}55%{opacity:1;transform:translateY(12px) scale(1.06)}100%{opacity:1;transform:none}}").d;
const s0 = K.sampleSpring(drop, 0, 720, 30, K.BOUNCY);
const sEnd = K.sampleSpring(drop, 2000, 720, 30, K.BOUNCY);
ok("a spring starts at the first stop", xf(s0.transform).ty === -150 && s0.opacity === 0);
ok("a spring comes to rest at the element's own place", sEnd.transform === "none" || near(xf(sEnd.transform).ty, 0, 0.5));
let over = false;
for (let ms = 0; ms <= 720; ms += 20) if (xf(K.sampleSpring(drop, ms, 720, 30, K.BOUNCY).transform)?.ty > 0.5) over = true;
ok("the bouncy spring overshoots (a landing)", over);
let calmOver = false;
for (let ms = 0; ms <= 720; ms += 20) if (xf(K.sampleSpring(drop, ms, 720, 30, K.SETTLE).transform)?.ty > 0.5) calmOver = true;
ok("the settle spring never overshoots (Night League)", !calmOver);
let opOk = true;
for (let ms = 0; ms <= 720; ms += 20) { const o = K.sampleSpring(drop, ms, 720, 30, K.BOUNCY).opacity; if (o < 0 || o > 1) opOk = false; }
ok("opacity never leaves 0..1 on a spring", opOk);

console.log("every board's entrance keyframes are understood");
for (const [file, names] of [
  ["src/components/leaderboard/HighScores.tsx", ["hs-rise", "hs-drop", "hs-up", "hs-pop", "hs-conf"]],
  ["src/components/leaderboard/StarBoard.tsx", ["sb-rise", "sb-drop", "sb-up", "sb-pop", "sb-conf"]],
  ["src/components/leaderboard/NightLeague.tsx", ["nl-rise", "nl-card", "nl-pop", "nl-sweep", "nl-beam", "nl-flare", "nl-conf"]],
]) {
  const src = read(file);
  const css = /const (?:NL_)?CSS = `([\s\S]*?)`;/.exec(src)?.[1] ?? "";
  const t = K.parseKeyframes(css);
  ok(`${file.split("/").pop()}: ${names.length} entrance moves found`, names.every((n) => t[n] && t[n].length >= 2), names.filter((n) => !t[n]).join());
  ok(`${file.split("/").pop()}: no entrance left on a CSS animation string`, !/animation:\s*(anim|an)\(/.test(src) && !/animation: `\w+-conf/.test(src));
  ok(`${file.split("/").pop()}: draws from the Remotion clock`, /useRunTime\(/.test(src) && /makeAnimator\(/.test(src));
  ok(`${file.split("/").pop()}: podium scores use the live counter`, /useLiveNumber\(/.test(src));
}

console.log("the wrapper");
const player = read("src/components/leaderboard/remotion/BoardPlayer.tsx");
ok("Player is muted, so it never waits for a click to allow audio", /\binitiallyMuted\b/.test(player));
ok("Player ignores clicks, double clicks and the space bar", /clickToPlay=\{false\}/.test(player) && /doubleClickToFullscreen=\{false\}/.test(player) && /spaceKeyToPlayOrPause=\{false\}/.test(player));
ok("Player pauses when no hold is left (frameupdate)", /frameupdate/.test(player) && /p\.pause\(\)/.test(player));
const styled = read("src/components/leaderboard/StyledClassBoard.tsx");
ok("StyledClassBoard loads the Player lazily (phones never download it)", /lazy\(\(\) =>\s*import\("\.\/remotion\/BoardPlayer"\)/.test(styled) && !/^import .*remotion\/BoardPlayer/m.test(styled));
ok("a Reveal press starts a new Player", /<BoardPlayer[\s\S]*?key=\{revealKey\}/.test(styled));
const pkg = JSON.parse(read("package.json"));
ok("remotion and @remotion/player pinned to one version", pkg.dependencies.remotion && pkg.dependencies.remotion === pkg.dependencies["@remotion/player"] && /^\d/.test(pkg.dependencies.remotion));
ok("bun.lock carries both", /"remotion": \["remotion@/.test(read("bun.lock")) && /"@remotion\/player": \["@remotion\/player@/.test(read("bun.lock")));

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
