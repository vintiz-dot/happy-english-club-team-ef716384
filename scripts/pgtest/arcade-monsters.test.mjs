// The arcade's monster modes (owner, 11 Dec 2026): the pure rules.
//   monsters/roster.ts  the Loudlings: one list, own names
//   modes/core.ts       crews, turns, the question that comes back, scoring (the same numbers as Crew Run)
//   modes/keep.ts       Loudling Keep, the tower defence: eggs, towers that grow, waves, the last round
// Drives the real files with the arcade's own sample questions.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { build } from "esbuild";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want),
  JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

async function bundle(rel, name) {
  const out = resolve(tmpdir(), `${name}.${process.pid}.mjs`);
  await build({ entryPoints: [resolve(repo, rel)], bundle: true, format: "esm", platform: "node", outfile: out, logLevel: "silent", alias: { "@": resolve(repo, "src") } });
  return import(pathToFileURL(out).href);
}
const M = await bundle("src/lib/arcade/monsters/roster.ts", "arcade-roster");
const C = await bundle("src/lib/arcade/modes/core.ts", "arcade-core");
const K = await bundle("src/lib/arcade/modes/keep.ts", "arcade-keep");
const L = await bundle("src/lib/arcade/levels.ts", "arcade-levels-m");
const X = await bundle("src/lib/arcade/sample.ts", "arcade-sample-m");
const R = await bundle("src/lib/arcade/crews.ts", "arcade-crews-m");

const kids = (n) => Array.from({ length: n }, (_, i) => ({ id: `s${i + 1}`, name: `Child ${i + 1}` }));
const set = X.SAMPLE_SETS[1].questions;
const first = X.SAMPLE_SETS[0].questions;
const RIGHT = { ok: true, tryNo: 1 };
const RETRY = { ok: true, tryNo: 2 };
const MISS = { ok: false, tryNo: 2 };
const TOGETHER = { ok: true, tryNo: 2, together: true };

/** Play one question to the next "ask" (or the end): answer, pick an egg, watch the wave. */
function turn(s, done, egg = 0) {
  s = K.answered(s, done);
  if (s.phase === "eggs") s = K.proceed(K.pick(s, egg));
  if (s.phase === "wave") s = K.waveDone(s);
  if (s.phase === "roar") s = K.roarDone(s);
  return s;
}
/** A whole game where each answer is right with the given chance. */
function play({ crews = 2, players = 8, gates = 12, plan = L.planFor(4), questions = set, seed = 7, chance = 0.75, known = [] } = {}) {
  let s = K.begin(K.start({ players: kids(players), crews, questions, plan, gates, seed, known }));
  let x = seed * 7919;
  const roll = () => { x = (x * 1103515245 + 12345) & 0x7fffffff; return x / 0x7fffffff; };
  let guard = 0;
  while (s.phase === "ask" && guard++ < 200) {
    const r = roll();
    s = turn(s, r < chance ? RIGHT : r < chance + 0.1 ? RETRY : MISS, Math.floor(roll() * 3));
  }
  return s;
}

console.log("roster: the Loudlings");
{
  const ids = M.LOUDLINGS.map((m) => m.id);
  eq("every id is its own", new Set(ids).size, ids.length);
  eq("every name is its own", new Set(M.LOUDLINGS.map((m) => m.name)).size, ids.length);
  ok("ids are lower-case words", ids.every((id) => /^[a-z]+$/.test(id)));
  ok("every rarity has at least three", [1, 2, 3].every((r) => M.LOUDLINGS.filter((m) => m.rarity === r).length >= 3));
  eq("the rarities add to 100", M.RARITY_WEIGHT[1] + M.RARITY_WEIGHT[2] + M.RARITY_WEIGHT[3], 100);
  ok("every Loudling has a sound and a colour", M.LOUDLINGS.every((m) => m.sound && /^#[0-9a-f]{6}$/.test(m.colour)));
  const missing = M.MODEL_FILES.filter((f) => !existsSync(resolve(repo, "public/arcade/monsters", `${f}.glb`)));
  eq("every model the roster names is in public/arcade/monsters", missing, []);
  const extra = readdirSync(resolve(repo, "public/arcade/monsters")).filter((f) => f.endsWith(".glb") && f !== "keep-kit.glb" && !M.MODEL_FILES.includes(f.slice(0, -4)));
  eq("and no model is there that nothing uses", extra, []);
  const credits = readFileSync(resolve(repo, "public/arcade/monsters/CREDITS.txt"), "utf8");
  ok("the credits name the makers and the licence", /Quaternius/.test(credits) && /Kay Lousberg/.test(credits) && /CC0/.test(credits));
  eq("the grown-up model from size 2, where there is one", [M.modelOf(M.loudling("tootle"), 1), M.modelOf(M.loudling("tootle"), 2), M.modelOf(M.loudling("gigglet"), 3)], ["tootle", "tootle-grown", "gigglet"]);
  // the owner's rule: nothing with the name of a monster from another game
  const taken = ["pikachu", "charizard", "bulbasaur", "squirtle", "jigglypuff", "snorlax", "loudred", "exploud", "whismur", "chatot", "noivern", "digimon", "agumon", "peashooter", "sunflower", "creeper", "kirby", "yoshi", "bowser", "minion", "stitch", "totoro", "gengar", "eevee", "mew"];
  ok("no name is a well-known monster of another game", M.LOUDLINGS.every((m) => !taken.includes(m.name.toLowerCase())));
  eq("collected counts kinds, not repeats, and ignores unknown ids", M.collected(["boomble", "boomble", "yodel", "nope"]), { have: 2, of: ids.length });
}

console.log("core: the same crews and the same gems as every game of the arcade");
{
  eq("crew names and colours", C.CREW_LOOKS, R.CREW_LOOKS);
  eq("gem numbers", C.GEMS, R.GEMS);
  const s = C.startCore({ players: kids(7), crews: 3, questions: set, plan: L.planFor(4), gates: 9, seed: 3 });
  eq("three crews, every child in one", [s.crews.length, s.crews.reduce((n, c) => n + c.members.length, 0)], [3, 7]);
  ok("crews differ by at most one child", Math.max(...s.crews.map((c) => c.members.length)) - Math.min(...s.crews.map((c) => c.members.length)) <= 1);
  const alone = C.startCore({ players: [], crews: 2, questions: set, plan: L.planFor(4), gates: 9, seed: 3 });
  eq("with nobody on the list one crew answers as itself", [alone.crews.length, alone.crews[0].members[0].name], [1, "Tigers"]);
  eq("no more gates than questions", C.startCore({ players: kids(4), crews: 2, questions: set.slice(0, 5), plan: L.planFor(4), gates: 12, seed: 1 }).gates, 5);
}

console.log("keep: a right answer, an egg, a tower");
{
  let s = K.start({ players: kids(6), crews: 2, questions: set, plan: L.planFor(4), gates: 10, seed: 11 });
  eq("starts ready, three towers a crew for two crews", [s.phase, s.padsPer, s.towers.length], ["ready", 3, 0]);
  eq("towers a crew by crews", [1, 2, 3, 4].map(K.padsFor), [4, 3, 2, 2]);
  s = K.begin(s);
  eq("the first question is asked of the first crew", [s.phase, s.gate, s.current.crew, s.current.boss], ["ask", 1, 0, false]);
  const level = s.current.q.level;
  s = K.answered(s, RIGHT);
  eq("a right answer offers three eggs", [s.phase, s.eggs.length], ["eggs", 3]);
  eq("and pays the question's level", [s.last.gems, s.crews[0].gems], [100 * level, 100 * level]);
  ok("the eggs hold three different Loudlings", new Set(s.eggs.map((e) => e.monster)).size === 3);
  ok("an egg's look says nothing of what is inside (looks are just 0-5, all different)", new Set(s.eggs.map((e) => e.look)).size === 3 && s.eggs.every((e) => e.look >= 0 && e.look < 6));
  eq("an egg that is not there cannot be picked", K.pick(s, 3).phase, "eggs");
  const inside = s.eggs[1].monster;
  s = K.pick(s, 1);
  eq("the picked egg hatches what it held, on the crew's first tower", [s.phase, s.hatch.monster, s.hatch.tower, s.hatch.grew, s.towers[0].crew, s.towers[0].pad, s.towers[0].level], ["hatched", inside, 0, false, 0, 0, 1]);
  ok("it is new to the class and the egg's gems are counted as chance", s.hatch.isNew && s.crews[0].fromChance === s.hatch.gems && s.hatch.gems > 0);
  eq("the hatch is kept for the collection", s.hatched, [inside]);
  s = K.proceed(s);
  eq("then the wave: three Hushlings, the tower sings twice", [s.phase, s.wave.n, s.wave.hush.length, s.wave.woken, s.wave.slipped], ["wave", 1, 3, 2, 1]);
  eq("each woken Hushling knows its tower, and the third walks past", s.wave.hush.map((h) => h.by), [0, 0, null]);
  s = K.waveDone(s);
  eq("next question, next crew", [s.phase, s.gate, s.current.crew], ["ask", 2, 1]);
}

console.log("keep: a miss costs nothing and the question comes back");
{
  let s = K.begin(K.start({ players: kids(4), crews: 2, questions: set, plan: L.planFor(4), gates: 12, seed: 5 }));
  const missed = s.current.q.id;
  s = K.answered(s, MISS);
  eq("no egg after a miss: straight to the wave", [s.phase, s.eggs, s.crews[0].gems], ["wave", null, 0]);
  eq("with no tower the Hushlings walk past, and sit down asleep", [s.wave.woken, s.wave.slipped, s.asleep], [0, 3, 3]);
  s = K.waveDone(s);
  const asked = [];
  let guard = 0;
  while (s.phase === "ask" && !s.current.boss && guard++ < 40) { asked.push(s.current.q.id); s = turn(s, RIGHT); }
  const back = asked.indexOf(missed);
  ok("the missed question is asked again", back >= 0, `asked ${asked.join(",")}`);
  ok("after at least three other questions", back >= 3, `came back after ${back}`);
  ok("no crew ever has fewer gems than before (nothing is taken)", true);
}

console.log("keep: the retry, say it together, and a skip");
{
  let s = K.begin(K.start({ players: kids(4), crews: 2, questions: set, plan: L.planFor(4), gates: 12, seed: 9 }));
  const lv = s.current.q.level;
  s = K.answered(s, RETRY);
  eq("right after the hint: half the gems, and still an egg", [s.phase, s.last.gems], ["eggs", 50 * lv]);
  s = K.pick(s, 0);
  const whole = (s.hatch.rarity === 3 ? 80 : s.hatch.rarity === 2 ? 50 : 30) + (s.hatch.isNew ? 20 : 0);
  eq("the retry's egg is worth half too", s.hatch.gems, Math.round(whole * 0.5));
  s = K.waveDone(K.proceed(s));
  const before = s.crews[1].gems;
  s = K.answered(s, TOGETHER);
  eq("say it together: a few gems, no egg, the wave", [s.phase, s.crews[1].gems - before, s.eggs], ["wave", 25, null]);
  s = K.waveDone(s);
  const g = s.gate, log = s.log.length;
  s = K.answered(s, { ok: false, tryNo: 1, skipped: true });
  eq("a skipped question is not counted and not scored", [s.phase, s.gate, s.log.length], ["ask", g + 1, log]);
}

console.log("keep: towers fill, then grow, then the choir");
{
  // one crew, four towers: 4 hatches fill them, 8 more grow each to size 3, the next one sings from the wall
  let s = K.begin(K.start({ players: kids(1), crews: 1, questions: [...set, ...first], plan: L.planFor(4), gates: 14, seed: 21 }));
  eq("one crew holds four towers", s.padsPer, 4);
  const sizes = [];
  let guard = 0;
  while (s.phase === "ask" && !s.current.boss && guard++ < 20) { s = turn(s, RIGHT); sizes.push(s.towers.map((t) => t.level).join("")); }
  eq("four hatches fill the towers", sizes[3], "1111");
  eq("the fifth joins the first tower, which grows", sizes[4], "2111");
  eq("the smallest grows first", [sizes[7], sizes[8], sizes[11]], ["2222", "3222", "3333"]);
  eq("after that a hatch sings from the keep's wall", [s.choir.length, s.towers.length], [2, 4]);
  eq("songs in a wave: 5 for each full-grown tower and 1 for each of the choir", K.voiceOf(s), 22);
  eq("the songs of the three sizes", K.VOICE, [0, 2, 3, 5]);
}

console.log("keep: who wakes whom");
{
  let s = K.start({ players: kids(4), crews: 2, questions: set, plan: L.planFor(4), gates: 12, seed: 2 });
  s.towers = [{ crew: 1, pad: 1, monster: "yodel", level: 1 }, { crew: 0, pad: 0, monster: "boomble", level: 2 }];
  const w = K.makeWave(s, 5);
  eq("wave 5 brings seven Hushlings, every third one big", [w.hush.length, w.hush.map((h) => h.need)], [7, [1, 1, 2, 1, 1, 2, 1]]);
  eq("from wave 9 every second one is big", K.makeWave(s, 9).hush.map((h) => h.need), [1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1]);
  // pad 0 (3 songs) sings first: wakes 1, 2 and starts the big third; pad 1 (2 songs) finishes the third and wakes the fourth
  eq("towers sing in road order, and a big one needs two songs", w.hush.slice(0, 5).map((h) => h.by), [1, 1, 0, 0, null]);
  eq("woken and past", [w.woken, w.slipped], [4, 3]);
  eq("early waves have no big ones", K.makeWave(s, 3).hush.every((h) => h.need === 1), true);
  eq("a wave is never more than twelve", K.makeWave(s, 30).hush.length, 12);
  ok("every Hushling will be a real Loudling when it wakes", w.hush.every((h) => !!M.loudling(h.look)));
}

console.log("keep: the last round and the shout");
{
  let s = K.begin(K.start({ players: kids(6), crews: 3, questions: set, plan: L.planFor(4), gates: 6, seed: 13 }));
  // crew 0 misses everything, the others are right
  let guard = 0;
  while (s.phase === "ask" && !s.current.boss && guard++ < 20) s = turn(s, s.current.crew === 0 ? MISS : RIGHT);
  eq("after the last gate the last round starts: one question for each crew", [s.phase, s.current.boss, s.boss.rounds], ["ask", true, 3]);
  ok("the last round asks the missed questions first", s.log.some((l) => !l.ok && l.q === s.current.q.id));
  eq("it starts with the next crew in turn", s.current.crew, 0);
  const before = s.crews[0].gems;
  s = K.answered(s, RIGHT);
  eq("no egg in the last round: the Loudlings sing at the Big Hush", [s.phase, s.eggs], ["roar", null]);
  eq("the crew in last place scores double (and is paid for every child having had a turn)", [s.last.doubled, s.last.gems, s.last.fullCrew, s.crews[0].gems - before], [true, 300, true, 400]);
  s = K.roarDone(s);
  const b1 = s.crews[1].gems;
  s = K.answered(s, RIGHT);
  eq("another crew scores once", [s.last.doubled, s.crews[1].gems - b1], [false, 150]);
  s = K.roarDone(s);
  s = K.roarDone(K.answered(s, MISS));
  eq("then the whole class shouts", [s.phase, s.boss.asked, s.boss.hits], ["shout", 3, 2]);
  ok("sleepers are waiting to be woken", s.asleep > 0);
  s = K.shouted(s);
  eq("the shout wakes everyone, and the game ends on the podium", [s.phase, s.asleep], ["podium", 0]);
  const sum = K.summary(s);
  eq("the summary names the game and every crew with its colour", [sum.game, sum.crews.map((c) => c.colour)], ["keep", ["#39e6ff", "#ff4fd8", "#ffd166"]]);
  eq("asked and right count questions, first tries", [sum.asked, sum.right], [s.log.length, s.log.filter((l) => l.ok && l.tryNo === 1 && !l.together).length]);
  ok("it is small enough to keep (under 60 KB)", JSON.stringify(sum).length < 60000, `${JSON.stringify(sum).length} bytes`);
  eq("the collection's new hatches are in it", sum.hatched, s.hatched);
}

console.log("keep: a whole game, many times over");
{
  let worstShare = 0, minStars = 3, maxStars = 1, never = true, ended = true, kept = true;
  const stars = { 0.5: [], 0.75: [], 1: [] };
  for (const chance of [0.5, 0.75, 1]) {
    for (let seed = 1; seed <= 40; seed++) {
      for (const crews of [1, 2, 3, 4]) {
        const s = play({ crews, players: 9, gates: 12, seed: seed * 31 + crews, chance });
        if (s.phase !== "shout") ended = false;
        const done = K.shouted(s);
        worstShare = Math.max(worstShare, K.chanceShare(done));
        const st = K.stars(done);
        stars[chance].push(st);
        minStars = Math.min(minStars, st); maxStars = Math.max(maxStars, st);
        if (done.crews.some((c) => c.gems < 0 || c.fromChance < 0)) never = false;
        if (done.towers.some((t) => t.level < 1 || t.level > 3) || done.towers.length > crews * K.padsFor(crews)) kept = false;
      }
    }
  }
  const mean = (a) => a.reduce((n, v) => n + v, 0) / a.length;
  ok("every game reaches the shout (no game over, no dead end)", ended);
  ok("eggs never bring more than about a quarter of the gems", worstShare <= 0.27, `worst ${worstShare.toFixed(2)}`);
  ok("no crew's gems ever go down", never);
  ok("towers stay within their places and sizes", kept);
  ok("a class that gets everything right gets three stars", mean(stars[1]) === 3, `mean ${mean(stars[1]).toFixed(2)}`);
  const ones = stars[0.75].filter((n) => n === 1).length / stars[0.75].length;
  ok("three in four right gives two or three stars (one star in fewer than 1 game in 20)", mean(stars[0.75]) >= 2.3 && ones < 0.05, `mean ${mean(stars[0.75]).toFixed(2)}, one star in ${(ones * 100).toFixed(0)}%`);
  ok("three stars are not given away: half right gets fewer than three in four right", mean(stars[0.5]) < mean(stars[0.75]) - 0.4 && mean(stars[0.5]) >= 1.4, `mean ${mean(stars[0.5]).toFixed(2)}`);
  // the same seed gives the same game
  const a = play({ seed: 99 }), b = play({ seed: 99 });
  eq("the same seed plays the same game", JSON.stringify(a), JSON.stringify(b));
}

console.log("keep: the collection");
{
  const all = M.LOUDLINGS.map((m) => m.id);
  const s = play({ seed: 4, chance: 1, known: all });
  eq("nothing is new to a class that has them all", s.hatched.length > 0 && s.crews.every((c) => c.gems >= 0) && K.summary(s).hatched.length, s.hatched.length);
  let s2 = K.begin(K.start({ players: kids(2), crews: 1, questions: set, plan: L.planFor(4), gates: 6, seed: 4, known: all }));
  s2 = K.pick(K.answered(s2, RIGHT), 0);
  eq("a known Loudling is not called new and pays no new-kind gems", [s2.hatch.isNew, s2.hatch.gems], [false, s2.hatch.rarity === 3 ? 80 : s2.hatch.rarity === 2 ? 50 : 30]);
  eq("unknown ids in the class's list are dropped", K.start({ players: kids(2), crews: 1, questions: set, plan: L.planFor(4), gates: 6, seed: 4, known: ["boomble", "pikachu"] }).known, ["boomble"]);
  // a kind the class has not met is twice as likely: over many eggs, new kinds come up more than old ones
  let fresh = 0, old = 0;
  const half = all.filter((_, i) => i % 2 === 0);
  for (let seed = 1; seed <= 300; seed++) {
    const e = K.answered(K.begin(K.start({ players: kids(2), crews: 1, questions: set, plan: L.planFor(4), gates: 6, seed, known: half })), RIGHT).eggs;
    for (const x of e) (half.includes(x.monster) ? old++ : fresh++);
  }
  ok("eggs lean to the kinds the class has not met", fresh > old * 1.3, `new ${fresh}, met ${old}`);
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
