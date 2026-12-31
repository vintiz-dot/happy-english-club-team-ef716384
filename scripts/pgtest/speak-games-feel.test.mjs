// Speaking games, game feel (11 Dec 2026): the cheers, the Sprint's seconds won back, the golden chest, the speaker
// rank and the near miss, as arithmetic; and the rules the screens must keep while they add sound and motion.
//   games.ts   isRunMilestone, sprintBonus, goldenHand, speakerRank, nearBest
//   sfx.ts     follows the app's sound setting; the screens play it only when nothing is listening
//   screens    no colours of their own, every line they ask for exists, the speaker button on the stage
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { build } from "esbuild";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (rel) => readFileSync(resolve(repo, rel), "utf8");
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want),
  JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
async function bundle(rel, name) {
  const out = resolve(tmpdir(), `${name}.${process.pid}.mjs`);
  await build({ entryPoints: [resolve(repo, rel)], bundle: true, format: "esm", outfile: out, logLevel: "silent", alias: { "@": resolve(repo, "src") } });
  return import(pathToFileURL(out).href);
}
const G = await bundle("src/lib/speakGames/games.ts", "sgf-games");
const C = await bundle("src/lib/speakGames/copy.ts", "sgf-copy");

console.log("feel: runs, the clock, the golden chest");
{
  eq("runs of 3, 5, 8 and 12 are cheered, then every 5", [3, 5, 8, 12, 17, 22].map(G.isRunMilestone).concat([1, 2, 4, 6, 9, 13].map(G.isRunMilestone)), [true, true, true, true, true, true, false, false, false, false, false, false]);
  eq("every 5 right in a row wins 5 seconds back, and nothing else does", [0, 4, 5, 6, 10].map(G.sprintBonus), [0, 0, 5, 0, 5]);
  ok("the Sprint is still 90 seconds to start, and the clock never shows more than two minutes", G.SPRINT_SECONDS === 90 && G.SPRINT_MAX_SECONDS === 120);
  let bad = 0;
  for (let seed = 1; seed <= 300; seed++) for (const stars of [1, 2, 3]) {
    const h = G.chestHand(stars, seed), g = G.goldenHand(h);
    if (g.hand[g.golden] !== G.GOLDEN_COINS || g.hand.some((c) => c < 10 || c > 60) || g.hand.some((c, i) => i !== g.golden && c !== h[i])) bad++;
  }
  ok("a golden chest holds the most one right answer may bring (the database's 60), the other two stay as dealt", bad === 0 && G.GOLDEN_COINS === 60);
}

console.log("feel: the speaker rank and the near miss");
{
  const ns = [0, 9, 10, 29, 30, 99, 100, 999, 1000, 5000];
  const ranks = ns.map((n) => G.speakerRank(n).index);
  ok("the rank only grows with what was said right", ranks.every((r, i) => i === 0 || r >= ranks[i - 1]), ranks.join(","));
  eq("10 said right is the second rank; 1000 is the top, with nothing further", [G.speakerRank(10).index, G.speakerRank(1000).nextKey, G.speakerRank(1000).share], [1, null, 1]);
  eq("how far to the next rank", [G.speakerRank(25).toNext, G.speakerRank(20).share], [5, 0.5]);
  ok("every rank has its line", G.RANKS.every((r) => r.key in C.speakCopy));
  eq("a near miss is named within 30% of the child's own best, and only below it", [G.nearBest(800, 1000), G.nearBest(600, 1000), G.nearBest(1000, 1000), G.nearBest(50, 0)], [200, null, null, null]);
}

console.log("feel: the screens keep the games' rules");
{
  const names = ["Stage", "TaskTurn", "Chests", "SpeakSprint", "TreasureTalk", "Results", "SpeakGames", "MicRing", "Juice", "TeamShowdown"];
  const src = Object.fromEntries(names.map((f) => [f, read(`src/components/speakGames/${f}.tsx`)]));
  ok("no colours of their own", !/#[0-9a-f]{3,6}\b/i.test(Object.values(src).join("")));
  const all = Object.values(src).join("\n");
  const used = [...all.matchAll(/\bk=\{?"([a-z0-9.\-]+)"/gi), ...all.matchAll(/\ben\("([a-z0-9.\-]+)"/gi), ...all.matchAll(/\? "([a-z][a-z0-9]*\.[a-z0-9.\-]+)"/gi)].map((m) => m[1]);
  ok("every line the screens ask for exists", used.every((k) => k in C.speakCopy), used.filter((k) => !(k in C.speakCopy)).join(", "));
  ok("the stage carries the speaker button, which is the app's own sound setting", /<SoundButton \/>/.test(src.Stage) && /soundManager\.toggle\(\)/.test(src.Juice));
  const sfx = read("src/lib/speakGames/sfx.ts");
  ok("game sounds follow the app's sound setting and its volume", /soundManager\.isEnabled\(\)/.test(sfx) && /soundManager\.getVolume\(\)/.test(sfx));
  ok("TaskTurn plays no game sound (it is where the microphone listens)", !/sfx\./.test(src.TaskTurn));
  ok("a pop or a cheer never takes a press, so it cannot stand for an answer", (src.Juice.match(/pointer-events-none/g) ?? []).length >= 2 && !/onClick/.test(src.Juice.split("export function SoundButton")[0]));
  ok("the Sprint's countdown is silent once the first task opens", /else say\(<T k="go" noVi \/>\)/.test(src.SpeakSprint));
}

console.log("feel: a cheer and a score pop leave by themselves (owner asked to check, 31 Dec 2026)");
{
  // Seen playing the preview: the games re-render ten times a second while the clock runs, and each render handed the
  // banner a new onDone, so its timer started again every tenth of a second and "5 in a row!" never left the screen;
  // the "+180" pop stayed over the next task until another right answer. Rendered in jsdom, with a parent that
  // re-renders every 50 ms the way the Sprint's clock does.
  const { JSDOM } = await import("jsdom");
  const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/games", pretendToBeVisual: true });
  const setG = (n, v) => Object.defineProperty(globalThis, n, { value: v, configurable: true, writable: true });
  for (const n of ["window", "document", "HTMLElement", "Node", "Element", "getComputedStyle", "DocumentFragment", "MutationObserver", "requestAnimationFrame", "cancelAnimationFrame", "Event", "MouseEvent", "localStorage"]) {
    if (dom.window[n] !== undefined) setG(n, dom.window[n]);
  }
  setG("navigator", dom.window.navigator);
  dom.window.matchMedia = globalThis.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const requireHere = createRequire(import.meta.url);
  const out = resolve(tmpdir(), `sgf-juice.${process.pid}.cjs`);
  await build({
    absWorkingDir: repo, bundle: true, format: "cjs", platform: "node", jsx: "automatic", outfile: out, logLevel: "silent",
    alias: { "@": resolve(repo, "src") },
    stdin: { resolveDir: repo, loader: "ts", contents: `export { Cheer, ScorePop } from "./src/components/speakGames/Juice";` },
    plugins: [{ name: "externals", setup(b) {
      // framer-motion's leaving animation never finishes in jsdom, so what is on screen here is what the component holds
      b.onResolve({ filter: /^framer-motion$/ }, () => ({ path: "framer-stub", namespace: "stub" }));
      b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ resolveDir: repo, loader: "js", contents: `
        const React = require("react");
        const strip = ({ initial, animate, exit, transition, whileTap, whileHover, layout, variants, ...rest }) => rest;
        export const motion = new Proxy({}, { get: (_, tag) => React.forwardRef((p, ref) => React.createElement(tag, { ...strip(p), ref })) });
        export const AnimatePresence = ({ children }) => React.createElement(React.Fragment, null, children);
        export const useReducedMotion = () => false;
        export const MotionConfig = ({ children }) => children;
      ` }));
      b.onResolve({ filter: /^(?:[^.@/]|@[^/])/ }, ({ path }) => ({ path: requireHere.resolve(path), external: true }));
    } }],
  });
  const J = requireHere(out);
  const { act, createElement: h, useEffect, useState } = requireHere("react");
  const { createRoot } = requireHere("react-dom/client");
  let doneAt = null;
  const started = Date.now();
  function Busy() {
    const [, tick] = useState(0);
    const [cheer, setCheer] = useState({ id: 1, content: "5 in a row!" });
    useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 50); return () => clearInterval(t); }, []);
    return h("div", null,
      h(J.ScorePop, { pop: { id: 1, text: "+180" }, ms: 500 }),
      h(J.Cheer, { cheer, ms: 400, onDone: () => { doneAt ??= Date.now() - started; setCheer(null); } }));
  }
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  await act(async () => root.render(h(Busy)));
  const popText = () => host.querySelector(".top-24")?.textContent ?? "";
  const popThen = popText();
  // outside act, so the parent's ticks render as they come, as they do on a phone
  globalThis.IS_REACT_ACT_ENVIRONMENT = false;
  await new Promise((r) => setTimeout(r, 2500));
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  ok("a cheer leaves by itself while the game keeps re-rendering", doneAt !== null && doneAt < 1200, `onDone after ${doneAt} ms`);
  ok("a score pop shows, then leaves by itself while the game keeps re-rendering", popThen.includes("+180") && !popText().includes("+180"), `before "${popThen}", after "${popText()}"`);
  await act(() => root.unmount());
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
