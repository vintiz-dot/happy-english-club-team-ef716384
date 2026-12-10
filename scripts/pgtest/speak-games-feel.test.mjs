// Speaking games, game feel (11 Dec 2026): the cheers, the Sprint's seconds won back, the golden chest, the speaker
// rank and the near miss, as arithmetic; and the rules the screens must keep while they add sound and motion.
//   games.ts   isRunMilestone, sprintBonus, goldenHand, speakerRank, nearBest
//   sfx.ts     follows the app's sound setting; the screens play it only when nothing is listening
//   screens    no colours of their own, every line they ask for exists, the speaker button on the stage
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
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

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
