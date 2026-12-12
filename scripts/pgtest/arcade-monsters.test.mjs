// The arcade's monster modes (owner, 11 Dec 2026): the pure rules.
//   monsters/roster.ts  the Loudlings: one list, own names
//   modes/core.ts       crews, turns, the question that comes back, scoring (the same numbers as Crew Run)
//   modes/keep.ts       Loudling Keep, the tower defence: eggs, towers that grow, waves, the last round
//   modes/ring.ts       Roar Ring, the arena: champions that grow, giants woken by roars, the last round
//   monsters/album.ts   the class's album of Loudlings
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
const G = await bundle("src/lib/arcade/modes/ring.ts", "arcade-ring");
const A = await bundle("src/lib/arcade/monsters/album.ts", "arcade-album");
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

/** Let every crew in the shop choose with `pick(s)` (an item id, or null to leave), then stop at the wave. */
function shopAll(s, pick = () => null) {
  let guard = 0;
  while ((s.phase === "shop" || s.phase === "bought") && guard++ < 400) {
    if (s.phase === "bought") { s = K.shown(s); continue; }
    const id = pick(s);
    const next = id ? K.buy(s, id) : s;
    s = next === s ? K.leaveShop(s) : next;
  }
  return s;
}
/** Play one question to the next "ask" (or the end): answer, shop when the round is over, watch the wave. */
function turn(s, done, pick) {
  s = K.answered(s, done);
  s = shopAll(s, pick);
  if (s.phase === "wave") s = K.waveDone(s);
  if (s.phase === "roar") s = K.roarDone(s);
  return s;
}
/** A buyer that takes any one thing it can afford, by the roll of a die; now and then it keeps its coins. */
const anyBuyer = (roll) => (s) => { const can = K.offers(s).filter((o) => o.ok); return can.length && roll() > 0.15 ? can[Math.floor(roll() * can.length)].item.id : null; };
/** A whole game where each answer is right with the given chance. */
function play({ crews = 2, players = 8, gates = 12, plan = L.planFor(4), questions = set, seed = 7, chance = 0.75, known = [], buyer = anyBuyer, watch = null } = {}) {
  let s = K.begin(K.start({ players: kids(players), crews, questions, plan, gates, seed, known }));
  let x = seed * 7919;
  const roll = () => { x = (x * 1103515245 + 12345) & 0x7fffffff; return x / 0x7fffffff; };
  const pick = buyer ? buyer(roll) : () => null;
  let guard = 0;
  while (s.phase === "ask" && guard++ < 200) {
    const r = roll();
    const before = s;
    s = K.answered(s, r < chance ? RIGHT : r < chance + 0.1 ? RETRY : MISS);
    watch?.(before, s);
    let inner = 0;
    while ((s.phase === "shop" || s.phase === "bought") && inner++ < 400) {
      const was = s;
      if (s.phase === "bought") s = K.shown(s);
      else { const id = pick(s); const next = id ? K.buy(s, id) : s; s = next === s ? K.leaveShop(s) : next; }
      watch?.(was, s);
    }
    if (s.phase === "wave") { const was = s; s = K.waveDone(s); watch?.(was, s); }
    if (s.phase === "roar") s = K.roarDone(s);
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

console.log("keep: the shop's fifteen defences");
{
  eq("fifteen things to buy", K.ITEMS.length, 15);
  eq("every id is its own", new Set(K.ITEMS.map((i) => i.id)).size, 15);
  eq("every name is its own", new Set(K.ITEMS.map((i) => i.name)).size, 15);
  eq("fifteen prices, no two alike", new Set(K.ITEMS.map((i) => i.cost)).size, 15);
  ok("the cheapest first", K.ITEMS.every((i, k) => k === 0 || i.cost > K.ITEMS[k - 1].cost));
  ok("pocket money alone buys the cheapest", K.ITEMS[0].cost <= K.KEEP.pocket);
  const sold = K.ITEMS.filter((i) => i.kind === "loudling");
  eq("twelve are Loudlings, with a mystery egg, a bell and a drum", [sold.length, ...["egg", "bell", "drum"].map((k) => K.ITEMS.filter((i) => i.kind === k).length)], [12, 1, 1, 1]);
  ok("every Loudling sold is in the roster, under its own name", sold.every((i) => M.loudling(i.monster)?.name === i.name && i.id === i.monster));
  eq("no two Loudlings in the shop do the same thing", new Set(sold.map((i) => JSON.stringify(K.powerOf(i.monster)))).size, 12);
  ok("every Loudling of the roster has a power, so any egg is of use", M.LOUDLINGS.every((m) => { const p = K.powerOf(m.id); return p.songs >= 1 && p.hit >= 1 && p.reach >= 1; }));
  ok("what a thing does fits on its card", K.ITEMS.every((i) => i.line.length >= 10 && i.line.length <= 56), K.ITEMS.filter((i) => i.line.length > 56).map((i) => i.id).join(","));
  ok("a dearer Loudling is never weaker on its tower", sold.every((a) => sold.every((b) => { const pa = K.powerOf(a.monster), pb = K.powerOf(b.monster); return a.cost <= b.cost || pa.songs * pa.hit * pa.reach >= pb.songs * pb.hit * pb.reach || pa.sky || pa.extra; })));
  ok("some reach the fliers and some do not", sold.some((i) => K.powerOf(i.monster).sky) && sold.some((i) => !K.powerOf(i.monster).sky));
  eq("an unknown item is no item", [K.item("sword"), K.item("tootle").cost], [undefined, 50]);
}

console.log("keep: rounds of five");
{
  eq("twenty questions are four rounds of five", K.roundSizes(20), [5, 5, 5, 5]);
  eq("ten are two rounds of five", K.roundSizes(10), [5, 5]);
  eq("twelve are shared out evenly", K.roundSizes(12), [4, 4, 4]);
  eq("eight too", K.roundSizes(8), [4, 4]);
  eq("a very short game is one round", K.roundSizes(3), [3]);
  ok("no question is lost or added", [1, 4, 5, 6, 8, 11, 12, 15, 20, 33, 40].every((g) => K.roundSizes(g).reduce((a, b) => a + b, 0) === g && Math.max(...K.roundSizes(g)) <= 5));
}

console.log("keep: a right answer puts coins in the purse");
{
  let s = K.start({ players: kids(6), crews: 2, questions: set, plan: L.planFor(4), gates: 8, seed: 3 });
  eq("it starts ready, with empty purses and no towers", [s.phase, s.purse, s.towers.length, s.rounds], ["ready", [0, 0], 0, [4, 4]]);
  s = K.begin(s);
  const t1 = s.current;
  const price = R.gemsFor(t1.q, { ok: true, tryNo: 1, together: false }, 0);
  s = K.answered(s, RIGHT);
  eq("a right answer pays its gems, and a hundred coins whatever the question's level", [s.crews[t1.crew].gems, s.purse[t1.crew], s.lastCoins, s.potential], [price, 100, K.KEEP.coins.right, 100]);
  eq("and the next crew is asked: no shop yet", [s.phase, s.asked, s.current.crew !== t1.crew], ["ask", 1, true]);
  const t2 = s.current;
  s = K.answered(s, MISS);
  eq("a miss pays nothing and costs nothing", [s.crews[t2.crew].gems, s.purse[t2.crew], s.lastCoins], [0, 0, 0]);
  eq("and the question will come back", s.missed.map((m) => m.id), [t2.q.id]);
  const t3 = s.current;
  const had = s.purse[t3.crew];
  s = K.answered(s, RETRY);
  eq("the second try pays half the coins", [s.purse[t3.crew] - had, K.KEEP.coins.retry], [50, 50]);
  const t4 = s.current;
  const before = s.purse.slice();
  s = K.answered(s, TOGETHER);
  eq("the fourth answer ends the round: the shop opens", [s.phase, s.round, s.asked], ["shop", 1, 4]);
  eq("an answer given together pays a few coins", [s.lastCoins, s.potential], [K.KEEP.coins.together, 400]);
  eq("everyone gets the same pocket money", s.purse.map((p, i) => p - before[i] - (i === t4.crew ? s.lastCoins : 0)), [K.KEEP.pocket, K.KEEP.pocket]);
  const order = s.crews.slice().sort((a, b) => a.gems - b.gems || a.id - b.id).map((c) => c.id);
  eq("the crew that is behind chooses first", [s.shop.order, K.shopper(s)], [order, order[0]]);
  eq("nothing is asked while the shop is open", [s.current, K.answered(s, RIGHT) === s], [null, true]);
  eq("the wave waits for every crew to choose", K.waveDone(s) === s, true);
}

console.log("keep: buying");
{
  let s = K.begin(K.start({ players: kids(6), crews: 2, questions: set, plan: L.planFor(4), gates: 8, seed: 3 }));
  for (let i = 0; i < 4; i++) s = K.answered(s, MISS);
  eq("four misses: the shop opens all the same, with pocket money", [s.phase, s.purse], ["shop", [50, 50]]);
  const c = K.shopper(s);
  const dear = K.offer(s, c, "fortissimo");
  eq("what costs too much says how much is missing", [dear.ok, dear.note], [false, "450 more coins"]);
  eq("and cannot be bought", K.buy(s, "fortissimo") === s, true);
  eq("nor a thing that is not in the shop", K.buy(s, "sword") === s, true);
  ok("pocket money buys one thing: a Tootle", K.offers(s).filter((o) => o.ok).map((o) => o.item.id).join() === "tootle");
  const b = K.buy(s, "tootle");
  eq("it is paid for and stands on the crew's first tower", [b.phase, b.purse[c], b.towers.length, b.towers[0].crew, b.towers[0].monster, b.towers[0].level, b.towers[0].pad], ["bought", 0, 1, c, "tootle", 1, K.padOf(2, c, 0)]);
  eq("the screen is told what happened", [b.bought.item, b.bought.kind, b.bought.monster, b.bought.went, b.bought.tower, b.bought.isNew, b.bought.cost], ["tootle", "loudling", "tootle", "tower", 0, true, 50]);
  eq("a Loudling the class never had is worth a few gems, and a choice is not luck", [b.crews[c].gems, b.crews[c].fromChance], [K.KEEP.newGems, 0]);
  eq("nothing else can be bought until it has been seen", K.buy(b, "tootle") === b, true);
  const n = K.shown(b);
  eq("with the purse empty the next crew chooses", [n.phase, K.shopper(n) !== c, n.bought], ["shop", true, null]);
  const saved = K.leaveShop(n);
  eq("a crew may keep its coins: then the wave comes", [saved.phase, saved.purse[K.shopper(n)], saved.shop], ["wave", 50, null]);
  const woke = saved.wave.woken;
  ok("the Tootle sang, and what it woke is its crew's", woke >= 1 && woke <= 2 && saved.wave.hush.filter((h) => h.by === 0).length === woke && saved.wave.crews[c].woke === woke, String(woke));
  eq("and its crew is paid a few gems for each", saved.crews[c].gems, K.KEEP.newGems + woke * K.KEEP.wakeGems);
  const seen = K.preview(n);
  eq("the shop could say beforehand what the wave would be", [seen.walk, seen.woken, seen.big + seen.fly + seen.snorers <= seen.walk], [saved.wave.hush.length, saved.wave.woken, true]);
  eq("and looking ahead changes nothing", [n.phase, n.wave, n.woken], ["shop", null, 0]);
  const after = K.waveDone(saved);
  eq("round two begins with a question; the coins are still there", [after.phase, after.round, after.asked, after.purse[K.shopper(n)]], ["ask", 2, 0, 50]);

  // a rich crew chooses again and again
  let r = K.begin(K.start({ players: kids(6), crews: 2, questions: set, plan: L.planFor(4), gates: 8, seed: 3 }));
  for (let i = 0; i < 4; i++) r = K.answered(r, MISS);
  r.purse = [400, 400];
  const who = K.shopper(r);
  r = K.shown(K.buy(r, "rumblo"));
  eq("a crew with coins left chooses again", [r.phase, K.shopper(r), r.purse[who]], ["shop", who, 270]);
  r = K.shown(K.buy(r, "zingaroo"));
  eq("until it can afford nothing more", [r.phase, K.shopper(r) !== who, r.purse[who]], ["shop", true, 40]);
  eq("the game remembers what was bought", r.buys.map((x) => x.item), ["rumblo", "zingaroo"]);
}

console.log("keep: a Loudling grows, takes a tower over, or joins the choir");
{
  const rich = (crews = 4) => {
    let s = K.begin(K.start({ players: kids(8), crews, questions: set, plan: L.planFor(4), gates: 8, seed: 5 }));
    for (let i = 0; i < 4; i++) s = K.answered(s, MISS);
    s.purse = s.purse.map(() => 5000);
    return s;
  };
  let s = rich();
  const c = K.shopper(s);
  eq("four crews have two towers each", s.padsPer, 2);
  s = K.shown(K.buy(s, "rumblo"));
  eq("the same Loudling again: the offer says it will grow", K.offer(s, c, "rumblo").note, "Yours grows bigger");
  s = K.buy(s, "rumblo");
  eq("it grows, on the same tower", [s.towers.length, s.towers[0].level, s.bought.went, s.bought.level], [1, 2, "grew", 2]);
  eq("a bigger Loudling sings more songs", [K.songsOf({ towers: [{ ...s.towers[0], level: 1 }], drum: false }, 0), K.songsOf(s, 0)], [2, 3]);
  s = K.buy(K.shown(s), "rumblo");
  eq("three sizes", [s.towers[0].level, K.songsOf(s, 0)], [3, 4]);
  s = K.shown(s);
  eq("a full-grown one cannot be bought again", [K.offer(s, c, "rumblo").ok, K.offer(s, c, "rumblo").note, K.buy(s, "rumblo") === s], [false, "Full-grown already", true]);
  s = K.shown(K.buy(s, "tootle"));
  eq("the second tower", [s.towers.length, s.towers[1].pad, s.towers[1].monster], [2, K.padOf(4, c, 1), "tootle"]);
  eq("both towers taken: a stronger one says whose tower it takes", K.offer(s, c, "boomble").note, "Takes Tootle's tower");
  s = K.buy(s, "boomble");
  eq("it takes over the weakest tower", [s.towers.length, s.towers[1].monster, s.towers[1].level, s.bought.went, s.bought.moved], [2, "boomble", 1, "swap", "tootle"]);
  eq("and the one that left sings on in the choir: nothing is lost", s.choir, [{ crew: c, monster: "tootle" }]);
  s = K.shown(s);
  eq("a weaker one would join the choir, and the offer says so", [K.offer(s, c, "gigglet").ok, K.offer(s, c, "gigglet").note], [true, "Towers full: joins the choir"]);
  s = K.buy(s, "gigglet");
  eq("so it does", [s.towers.map((t) => t.monster), s.choir.length, s.bought.went, s.bought.tower], [["rumblo", "boomble"], 2, "choir", -1]);
  ok("no crew ever holds more towers than it has places", s.towers.filter((t) => t.crew === c).length <= s.padsPer);
  eq("one crew alone has six towers, two crews four each, three crews three", [K.padsFor(1), K.padsFor(2), K.padsFor(3), K.padsFor(4)], [6, 4, 3, 2]);
  const pads = [];
  for (let crews = 1; crews <= 4; crews++) for (let crew = 0; crew < crews; crew++) for (let n = 0; n < K.padsFor(crews); n++) pads.push(K.padOf(crews, crew, n));
  ok("the road never has more than nine places and no two towers share one", Math.max(...pads) <= 8 && [1, 2, 3, 4].every((crews) => { const seen = new Set(); for (let crew = 0; crew < crews; crew++) for (let n = 0; n < K.padsFor(crews); n++) seen.add(K.padOf(crews, crew, n)); return seen.size === crews * K.padsFor(crews); }));
}

console.log("keep: the mystery egg, the bell and the drum");
{
  const rich = (seed) => {
    let s = K.begin(K.start({ players: kids(6), crews: 2, questions: set, plan: L.planFor(4), gates: 8, seed }));
    for (let i = 0; i < 4; i++) s = K.answered(s, MISS);
    s.purse = s.purse.map(() => 100000);
    return s;
  };
  const seen = new Set(), rar = { 1: 0, 2: 0, 3: 0 };
  let s = rich(11);
  for (let i = 0; i < 400; i++) {
    s = K.buy(s, "egg");
    const b = s.bought;
    seen.add(b.monster); rar[b.rarity]++;
    if (i === 0) eq("an egg hatches a Loudling of the roster and it finds a place", [!!M.loudling(b.monster), b.kind, ["tower", "grew", "swap", "choir"].includes(b.went), b.cost], [true, "egg", true, K.item("egg").cost]);
    s = K.shown(s);
    if (s.phase !== "shop") break;
  }
  ok("eggs hold every Loudling there is, in time", seen.size === M.LOUDLINGS.length, `${seen.size}`);
  ok("mostly common ones, a legend now and then", rar[1] > rar[2] && rar[2] > rar[3] && rar[3] >= 1, JSON.stringify(rar));
  ok("with eggs alone a crew still never has more towers than places", [0, 1].every((c) => s.towers.filter((t) => t.crew === c).length <= s.padsPer));
  const twice = [rich(4), rich(4)].map((g) => K.buy(g, "egg").bought.monster);
  eq("the same seed hatches the same egg", twice[0], twice[1]);

  let b = rich(2);
  b = K.shown(K.buy(b, "bell"));
  eq("a bell goes on the keep, not on a tower", [b.bells, b.towers.length, b.buys[0].item], [1, 0, "bell"]);
  b = K.shown(K.buy(K.shown(K.buy(b, "bell")), "bell"));
  eq("the keep holds three bells and no more", [b.bells, K.offer(b, K.shopper(b), "bell").ok, K.offer(b, K.shopper(b), "bell").note], [3, false, "The keep has three bells"]);
  b = K.shown(K.buy(b, "drum"));
  eq("one drum waits for the next wave", [b.drum, K.offer(b, K.shopper(b), "drum").ok], [true, false]);
  b = K.shown(K.buy(b, "tootle"));
  eq("the drum doubles every Loudling's songs", [K.songsOf({ ...b, drum: false }, 0), K.songsOf(b, 0)], [2, 4]);
  let w = b; let guard = 0;
  while (w.phase === "shop" && guard++ < 5) w = K.leaveShop(w);
  eq("the wave is played with the drum, and then the drum is gone", [w.phase, w.wave.drum, w.drum], ["wave", true, false]);
  eq("three bells wake six that slipped past", w.wave.hush.filter((h) => h.by === -2).length, Math.min(6, w.wave.hush.length - w.wave.hush.filter((h) => h.by === 0).length));
}

console.log("keep: who wakes whom");
{
  const base = K.start({ players: kids(6), crews: 2, questions: set, plan: L.planFor(4), gates: 8, seed: 9 });
  const T = (monster, pad, crew = 0, level = 1, age = 0) => ({ crew, pad, monster, level, age });
  const wave = (over, n = 1) => K.makeWave({ ...JSON.parse(JSON.stringify(base)), ...over }, n);
  const none = wave({});
  eq("with no defences everyone gets past", [none.woken, none.slipped, none.hush.length], [0, K.KEEP.minWave, K.KEEP.minWave]);
  ok("the first round has no fliers and no big ones", none.hush.every((h) => !h.flies && h.need === 1));
  const one = wave({ towers: [T("tootle", 0)] });
  eq("a Tootle wakes the first two on the road", one.hush.map((h) => h.by), [0, 0, null, null]);
  // a made-up road: small, big, flier, small, snorer
  const road = (towers, extra = {}) => {
    const s = { ...JSON.parse(JSON.stringify(base)), towers, ...extra };
    const w = K.makeWave({ ...s, potential: 5000 }, 3);
    return w;
  };
  const r3 = road([]);
  ok("from the second round some fly and some are big; from the third a Snorer comes", (() => { const w2 = wave({ potential: 3000 }, 2); return w2.hush.some((h) => h.flies) && w2.hush.some((h) => h.size === "big") && w2.hush.every((h) => h.size !== "snorer") && r3.hush.filter((h) => h.size === "snorer" && !h.flies).length === 1; })());
  ok("a big one needs twice a small one's songs and a Snorer four times, or one or two more", (() => { const d = Math.min(...r3.hush.filter((h) => h.size === "small").map((h) => h.need)); return d >= 2 && r3.hush.every((h) => { const base = (h.size === "snorer" ? 4 : h.size === "big" ? 2 : 1) * d; return h.need >= base && h.need <= base + 3; }); })());
  ok("the first waves are light: nobody needs more than a song or two for a small one", wave({ potential: 400 }, 1).hush.every((h) => h.need === 1) && wave({ potential: 800 }, 2).hush.filter((h) => h.size === "small").every((h) => h.need <= 2));
  ok("a flier is a Loudling that flies, a walker one that walks", r3.hush.every((h) => !!M.loudling(h.look).flies === h.flies));
  ok("the road never holds more than sixteen", r3.hush.length <= K.KEEP.maxWave && r3.hush.length >= K.KEEP.minWave);
  const f = K.forecast({ potential: 5000, crews: base.crews }, 3);
  eq("the shop's forecast is the wave that comes", f, r3.hush.map((h) => ({ need: h.need, size: h.size, flies: h.flies })));
  const want = Math.round((K.KEEP.pressure * (5000 + K.KEEP.pocket * 2 * 3)) / 100);
  ok("a wave is as strong as the coins the questions so far could have paid", f.reduce((n, h) => n + h.need, 0) >= want && f.reduce((n, h) => n + h.need, 0) <= want + 4, `${f.reduce((n, h) => n + h.need, 0)} for ${want}`);
  ok("more questions answered, a stronger wave", K.forecast({ potential: 2000, crews: base.crews }, 2).reduce((n, h) => n + h.need, 0) > K.forecast({ potential: 800, crews: base.crews }, 2).reduce((n, h) => n + h.need, 0));
  const ground = wave({ potential: 600, towers: [T("boomble", 0, 0, 3)] }, 2);
  ok("songs from the ground never reach a flier", ground.hush.some((h) => h.flies) && ground.hush.filter((h) => h.flies).every((h) => h.by === null));
  const sky = wave({ potential: 600, towers: [T("zingaroo", 0, 0, 3)] }, 2);
  ok("songs to the sky do", sky.hush.filter((h) => h.flies).some((h) => h.by === 0));
  const big = wave({ potential: 600, towers: [T("tootle", 0), T("rumblo", 1, 1)] }, 2);
  eq("a deep song wakes a big one in one go; a plain song is only half of it", [big.hush[0].by, big.hush[1].need, big.hush[1].by], [0, 2, 1]);
  const reach = wave({ towers: [T("boomble", 0)] });
  eq("one boom reaches three in a row", reach.hush.map((h) => h.by), [0, 0, 0, 0]);
  eq("a Gigglet sings one more song for every wave it has stood", [0, 1, 3, 9].map((age) => K.songsOf({ towers: [T("gigglet", 0, 0, 1, age)], drum: false }, 0)), [1, 2, 4, 1 + K.KEEP.louderCap]);
  eq("a Wobblehorn gives its own crew's other Loudlings one more song, not the other crew's", [0, 1, 2].map((i) => K.songsOf({ towers: [T("wobblehorn", 0, 0), T("tootle", 2, 0), T("tootle", 1, 1)], drum: false }, i)), [2, 3, 2]);
  const purr = wave({ towers: [T("purrum", 0, 1)] });
  eq("a Purrum pays its crew coins for each one it wakes", [purr.crews[1].woke, purr.crews[1].coins, purr.crews[1].gems, purr.crews[0].coins], [2, 2 * K.KEEP.purrCoins, 2 * K.KEEP.wakeGems, 0]);
  const order = wave({ towers: [T("tootle", 5, 1), T("tootle", 0, 0)] });
  eq("the towers sing in their order along the road", order.hush.map((h) => h.by), [1, 1, 0, 0]);
  const choir = wave({ choir: [{ crew: 0, monster: "tootle" }, { crew: 1, monster: "gigglet" }] });
  eq("the choir sings one song each, after the towers", choir.hush.map((h) => h.by), [-1, -1, null, null]);
  const bell = wave({ bells: 1, towers: [T("tootle", 0)] });
  eq("a bell wakes two that slipped past", bell.hush.map((h) => h.by), [0, 0, -2, -2]);
  eq("the choir and the bells pay no crew", [choir.crews.map((c) => c.gems), bell.crews.map((c) => c.woke)], [[0, 0], [2, 0]]);
  eq("the same towers and the same seed: the same wave", JSON.stringify(wave({ towers: [T("blubbop", 0)], potential: 900 }, 2)), JSON.stringify(wave({ towers: [T("blubbop", 0)], potential: 900 }, 2)));
  eq("songs all told", K.voiceOf({ towers: [T("tootle", 0), T("thumpet", 1, 1, 2)], choir: [{ crew: 0, monster: "tootle" }], drum: false }), 2 + 5 + 1);
}

console.log("keep: the last round and the shout");
{
  let s = K.begin(K.start({ players: kids(6), crews: 3, questions: set, plan: L.planFor(4), gates: 8, seed: 21 }));
  let guard = 0;
  while (s.phase === "ask" && !s.current.boss && guard++ < 50) s = turn(s, guard % 3 === 0 ? MISS : RIGHT, (g) => { const can = K.offers(g).filter((o) => o.ok); return can.length ? can[0].item.id : null; });
  eq("eight questions were two rounds, two shops and two waves", [s.round, s.walked > 0, s.buys.length > 0, new Set(s.buys.map((b) => b.round)).size], [3, true, true, 2]);
  eq("then the last round: one question for each crew", [s.phase, s.current.boss, s.boss.rounds], ["ask", true, 3]);
  const purse = s.purse.slice();
  const lastCrew = s.current.crew;
  const gems = s.crews[lastCrew].gems;
  s = K.answered(s, RIGHT);
  eq("a right answer sings at the Big Hush", [s.phase, s.crews[lastCrew].gems - gems - (s.last.fullCrew ? R.GEMS.fullCrew : 0)], ["roar", R.GEMS.bossHit]);
  eq("the last round pays no coins: the shop is shut", s.purse, purse);
  s = K.roarDone(s);
  s = K.answered(s, MISS);
  eq("a miss there costs nothing either", [s.phase, s.last.gems], ["roar", 0]);
  s = K.roarDone(s);
  s = K.roarDone(K.answered(s, RIGHT));
  eq("after every crew's turn: the shout", [s.phase, s.boss.asked, s.boss.hits], ["shout", 3, 2]);
  const done = K.shouted(s);
  eq("the shout wakes every sleeper and ends the game", [done.phase, done.asleep, done.current], ["podium", 0, null]);
  eq("the stars are for what the defences woke", [K.stars({ woken: 9, walked: 10 }), K.stars({ woken: 6, walked: 10 }), K.stars({ woken: 1, walked: 10 }), K.stars({ woken: 0, walked: 0 })], [3, 2, 1, 1]);
  const sum = K.summary(done);
  eq("the summary is the game's", [sum.game, sum.stars, sum.woken, sum.walked, sum.bought.length, sum.hatched.length, sum.crews.length], ["keep", K.stars(done), done.woken, done.walked, done.buys.length, done.hatched.length, 3]);
  let sk = K.begin(K.start({ players: kids(4), crews: 2, questions: set, plan: L.planFor(4), gates: 8, seed: 2 }));
  const q0 = sk.current.q.id;
  sk = K.answered(sk, { ok: false, tryNo: 1, skipped: true });
  eq("a skipped question is not scored and not counted as asked of the class", [sk.log.length, sk.potential, sk.missed.length, sk.phase, sk.current.q.id !== q0], [0, 0, 0, "ask", true]);
}

console.log("keep: whole games, many times over");
{
  let ended = 0, games = 0, purseOk = true, padsOk = true, gemsOk = true, moneyOk = true, wavesOk = true, sizeOk = true, shareOk = true, logOk = true;
  const starsAt = { good: [0, 0, 0, 0], weak: [0, 0, 0, 0] };
  for (const crews of [1, 2, 3, 4]) for (const gates of [8, 12, 20]) for (let seed = 1; seed <= 10; seed++) for (const chance of [0.75, 0.3]) {
    let spent = 0, earned = 0;
    const s = play({ crews, gates, seed, chance, questions: seed % 2 ? set : first, plan: L.planFor(seed % 2 ? 4 : 1), watch: (a, b) => {
      if (b.purse.some((p) => p < 0)) purseOk = false;
      if (b.crews.some((c, i) => c.gems < a.crews[i].gems)) gemsOk = false;
      if (b.crews.some((c) => b.towers.filter((t) => t.crew === c.id).length > b.padsPer)) padsOk = false;
      if (b.buys.length > a.buys.length) spent += K.item(b.buys[b.buys.length - 1].item).cost;
      if (a.phase === "ask" && !a.current.boss) earned += b.lastCoins;
      if (a.phase === "ask" && b.phase === "shop") earned += K.KEEP.pocket * b.crews.length;
      if (b.phase === "wave" && a.phase !== "wave") { earned += b.wave.crews.reduce((n, c) => n + c.coins, 0); if (b.wave.hush.length > K.KEEP.maxWave || b.wave.woken + b.wave.slipped !== b.wave.hush.length) wavesOk = false; }
    } });
    games++;
    const end = s.phase === "shout" ? K.shouted(s) : s;
    if (end.phase === "podium") ended++;
    if (spent + end.purse.reduce((a, b) => a + b, 0) !== earned) moneyOk = false;
    if (new Set(end.buys.map((b) => b.round)).size > end.rounds.length) wavesOk = false;
    if (JSON.stringify(K.summary(end)).length > 60000) sizeOk = false;
    if (K.chanceShare(end) > 0.12) shareOk = false;
    if (end.log.filter((l) => !l.boss).length !== end.gates) logOk = false;
    starsAt[chance > 0.5 ? "good" : "weak"][K.stars(end)]++;
  }
  eq("every game reaches the stars", ended, games);
  ok("a purse never goes below nothing", purseOk);
  ok("gems never go down: buying costs coins, not score", gemsOk);
  ok("every coin spent was earned by an answer, pocket money or a Purrum", moneyOk);
  ok("no crew ever holds more towers than it has places", padsOk);
  ok("no wave is longer than the road, and everyone is woken or sits down", wavesOk);
  ok("every question the teacher asked for was asked", logOk);
  ok("the summary stays small", sizeOk);
  ok("gems that came by chance stay a small part", shareOk);
  ok("three right in four, bought at random: two or three stars nearly always", starsAt.good[2] + starsAt.good[3] >= 0.8 * (games / 2), JSON.stringify(starsAt.good));
  ok("one right in three: fewer stars, and still never none", starsAt.weak[1] > starsAt.good[1] && starsAt.weak[0] === 0, JSON.stringify(starsAt.weak));
  const idle = play({ crews: 3, gates: 12, seed: 4, chance: 0.9, buyer: null });
  eq("a class that buys nothing wakes nobody by itself, keeps all its coins, and still ends with the shout", [idle.phase, idle.woken, idle.towers.length, K.stars(idle), idle.purse.every((p) => p >= K.KEEP.pocket * 3)], ["shout", 0, 0, 1, true]);
  const a = play({ crews: 3, gates: 12, seed: 6 }), b = play({ crews: 3, gates: 12, seed: 6 });
  eq("the same seed and the same choices: the same game", JSON.stringify(K.summary(a)), JSON.stringify(K.summary(b)));
  const young = play({ crews: 3, gates: 12, seed: 8, questions: first, plan: L.planFor(1), chance: 0.8 });
  const old = play({ crews: 3, gates: 12, seed: 8, questions: set, plan: L.planFor(4), chance: 0.8 });
  ok("easy questions pay less, and meet smaller waves: the youngest class gets its stars too", K.stars(young) >= 2 && young.walked <= old.walked, `${young.woken}/${young.walked} vs ${old.woken}/${old.walked}`);
}

console.log("keep: the collection");
{
  const fresh = play({ crews: 2, gates: 12, seed: 3, chance: 0.9 });
  ok("everything that arrived is a Loudling of the roster", fresh.hatched.length > 0 && fresh.hatched.every((id) => !!M.loudling(id)));
  eq("the summary carries them for the class's album", K.summary(fresh).hatched, fresh.hatched);
  const known = [...new Set(fresh.hatched)];
  const again = play({ crews: 2, gates: 12, seed: 3, chance: 0.9, known });
  ok("a class that had them before gets no gems for 'new' on the same ones", again.crews.reduce((n, c) => n + c.fromChance, 0) < fresh.crews.reduce((n, c) => n + c.fromChance, 0));
  let s = K.begin(K.start({ players: kids(4), crews: 2, questions: set, plan: L.planFor(4), gates: 8, seed: 3, known: ["tootle", "notamonster"] }));
  eq("only real Loudlings are remembered", s.known, ["tootle"]);
  for (let i = 0; i < 4; i++) s = K.answered(s, MISS);
  const b = K.buy(s, "tootle");
  eq("a Tootle the class already had is not called new", [b.bought.isNew, b.bought.gems], [false, 0]);
}

/** Roar Ring: play one question to the next "ask" (or the end). */
function ringTurn(s, done) {
  s = G.answered(s, done);
  if (s.phase === "roar") s = G.roarDone(s);
  if (s.phase === "woke") s = G.wokeDone(s);
  return s;
}
function ringStart(o = {}) {
  return G.met(G.begin(G.start({ players: kids(o.players ?? 8), crews: o.crews ?? 2, questions: o.questions ?? set, plan: o.plan ?? L.planFor(4), gates: o.gates ?? 8, seed: o.seed ?? 7, known: o.known ?? [] })));
}
function ringPlay({ chance = 0.75, seed = 7, ...o } = {}) {
  let s = ringStart({ seed, ...o });
  let x = seed * 7919;
  const roll = () => { x = (x * 1103515245 + 12345) & 0x7fffffff; return x / 0x7fffffff; };
  let guard = 0;
  while (s.phase === "ask" && guard++ < 200) { const r = roll(); s = ringTurn(s, r < chance ? RIGHT : r < chance + 0.1 ? RETRY : MISS); }
  return s;
}

console.log("ring: champions and the first giant");
{
  const s0 = G.start({ players: kids(9), crews: 4, questions: set, plan: L.planFor(4), gates: 8, seed: 3 });
  eq("one champion for every crew", s0.champs.map((c) => c.crew), [0, 1, 2, 3]);
  ok("every champion is a different Loudling", new Set(s0.champs.map((c) => c.monster)).size === 4);
  ok("a champion walks and has a grown-up form", s0.champs.every((c) => { const m = M.loudling(c.monster); return m && m.grown && !m.flies; }));
  eq("nothing happens before START", [s0.phase, s0.giant, s0.gate], ["ready", null, 0]);
  const s1 = G.begin(s0);
  eq("START shows the champions first", s1.phase, "meet");
  const s2 = G.met(s1);
  eq("then the first giant drops in and the first child is asked", [s2.phase, s2.giant.n, s2.giant.need, s2.giant.got, !!s2.current], ["ask", 1, 2, 0, true]);
  ok("the giant is one of the Loudlings", !!M.loudling(s2.giant.look));
  eq("giants need a little more each time, up to seven", [1, 2, 3, 4, 5, 6, 7, 20].map(G.needOf), [2, 3, 4, 5, 6, 7, 7, 7]);
  eq("a champion grows at two and at four right answers", [0, 1, 2, 3, 4, 9].map(G.levelAt), [1, 1, 2, 2, 3, 3]);
}

console.log("ring: a right answer is a roar");
{
  let s = ringStart({ crews: 2 });
  const crew = s.current.crew;
  s = G.answered(s, RIGHT);
  eq("the crew's champion roars with its size", [s.phase, s.roar.crew, s.roar.power, s.roar.woke, s.giant.got], ["roar", crew, 1, false, 1]);
  ok("the answer is paid as in every game of the arcade", s.crews[crew].gems > 0 && s.crews[crew].fromChance === 0);
  s = G.roarDone(s);
  eq("then the other crew is asked", [s.phase, s.current.crew], ["ask", 1 - crew]);
  s = G.answered(s, RIGHT);
  eq("the second roar wakes the first giant", [s.roar.woke, s.giant.got], [true, 2]);
  const before = s.crews.map((c) => c.gems);
  const look = s.giant.look;
  s = G.roarDone(s);
  eq("it turns out to be a Loudling, and is new to the class", [s.phase, s.woke.monster, s.woke.isNew, s.woke.n], ["woke", look, !s.champs.some((c) => c.monster === look), 1]);
  eq("waking a giant pays every crew the same", s.crews.map((c, i) => c.gems - before[i]), [G.RING.wakeBonus, G.RING.wakeBonus]);
  s = G.wokeDone(s);
  eq("then the next giant drops in, a bigger one", [s.phase, s.giant.n, s.giant.need, s.giant.got, s.wokenGiants.length], ["ask", 2, 3, 0, 1]);
}

console.log("ring: a champion grows with its crew's answers");
{
  let s = ringStart({ crews: 1, gates: 8, players: 3 });
  s = ringTurn(s, RIGHT);
  eq("one right answer: still small", [s.champs[0].right, s.champs[0].level], [1, 1]);
  s = G.answered(s, RIGHT);
  eq("the second right answer: it grows, and the roar is the bigger one", [s.roar.grew, s.roar.level, s.roar.power, s.champs[0].level], [true, 2, 2, 2]);
  s = G.roarDone(s);
  if (s.phase === "woke") s = G.wokeDone(s);
  s = ringTurn(s, RETRY);
  eq("a retry counts for growing too", s.champs[0].right, 3);
  s = G.answered(s, RIGHT);
  eq("the fourth: full size", [s.roar.grew, s.roar.level, s.roar.power], [true, 3, 3]);
}

console.log("ring: a miss, say it together, a skip");
{
  let s = ringStart({ crews: 2 });
  const q = s.current.q.id, crew = s.current.crew;
  s = G.answered(s, MISS);
  eq("a miss: no roar, nothing lost, the giant snores on", [s.phase, s.roar.power, s.roar.woke, s.giant.got, s.crews[crew].gems, s.champs[crew].right], ["roar", 0, false, 0, 0, 0]);
  ok("the missed question is kept for later", s.missed.some((m) => m.id === q));
  s = G.roarDone(s);
  eq("and the game goes on", s.phase, "ask");
  s = G.answered(s, TOGETHER);
  eq("said together: a small roar, the champion does not grow from it", [s.roar.power, s.champs[s.roar.crew].right, s.giant.got], [1, 0, 1]);
  s = G.roarDone(s);
  const log = s.log.length, gate = s.gate;
  s = G.answered(s, { ok: false, tryNo: 1, skipped: true });
  eq("a skip: not counted, straight on", [s.phase, s.log.length, s.gate], ["ask", log, gate + 1]);
  let seen = false, guard = 0;
  while (s.phase === "ask" && !s.current.boss && guard++ < 30) { if (s.current.q.id === q) seen = true; s = ringTurn(s, RIGHT); }
  ok("the missed question comes back in the same game", seen || s.log.some((l, i) => l.q === q && i > 0));
}

console.log("ring: the last round and the shout");
{
  let s = ringStart({ crews: 3, gates: 6, players: 9 });
  let guard = 0;
  while (s.phase === "ask" && !s.current.boss && guard++ < 40) s = ringTurn(s, RIGHT);
  eq("after the last question the Big Hush comes: one question for each crew", [s.phase, s.current.boss, s.boss.rounds], ["ask", true, 3]);
  const giant = { ...s.giant };
  const last = C.standings(s).slice(-1)[0].crew.id;
  while (s.phase === "ask" && s.current.crew !== last) s = ringTurn(s, RIGHT);
  const gems = s.crews[last].gems;
  s = G.answered(s, RIGHT);
  eq("a roar at the Big Hush leaves the giant as it was", [s.roar.boss, s.roar.woke, s.giant.got], [true, false, giant.got]);
  ok("the crew in last place scores the same as any crew there (no double)", !("doubled" in s.last) && s.crews[last].gems - gems - (s.last.fullCrew ? R.GEMS.fullCrew : 0) === R.GEMS.bossHit, `+${s.crews[last].gems - gems}`);
  while (s.phase !== "shout" && guard++ < 80) s = s.phase === "roar" ? G.roarDone(s) : ringTurn(s, RIGHT);
  eq("then the whole class shouts", s.phase, "shout");
  s = G.shouted(s);
  eq("and it is over, with nobody out", [s.phase, s.current], ["podium", null]);
  const sum = G.summary(s);
  eq("the summary is the arcade's, with the ring's own lines", [sum.game, sum.giants, sum.best, sum.champions.length, sum.asked === s.log.length], ["arena", s.wokenGiants.length, s.best, 3, true]);
  ok("the album gets the champions, the giants woken, and the one woken at the end", s.champs.every((c) => sum.hatched.includes(c.monster)) && s.wokenGiants.every((g) => sum.hatched.includes(g)) && (s.giant.got >= s.giant.need || sum.hatched.includes(s.giant.look)));
  ok("no Loudling is in the album twice", new Set(sum.hatched).size === sum.hatched.length);
  eq("every answer right: three stars, as many giants as a perfect game", [G.stars(s), s.wokenGiants.length], [3, s.best]);
  ok("nothing in the ring is chance", C.chanceShare(s) === 0);
}

console.log("ring: whole games, many times over");
{
  for (const [crews, gates] of [[1, 8], [2, 8], [3, 9], [4, 12], [2, 20]]) {
    const best = G.bestGiants(crews, gates);
    ok(`${crews} crew(s), ${gates} questions: a perfect game wakes ${best} giants`, best >= 2 && best <= gates);
    const tally = { 1: 0, 2: 0, 3: 0 };
    let woken = 0, ended = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const s = ringPlay({ crews, gates, seed, chance: 0.75, players: 9 });
      if (s.phase === "shout") ended++;
      tally[G.stars(s)]++; woken += s.wokenGiants.length;
    }
    ok(`  three in four right: every game reaches the shout, mostly two or three stars`, ended === 60 && tally[1] <= 12, `stars ${JSON.stringify(tally)}, giants ${(woken / 60).toFixed(1)} of ${best}`);
  }
  const low = { 1: 0, 2: 0, 3: 0 };
  for (let seed = 1; seed <= 60; seed++) low[G.stars(ringPlay({ crews: 3, gates: 9, seed, chance: 0.3, players: 9 }))]++;
  ok("a class that misses most still finishes, with one star or two", low[3] <= 6, JSON.stringify(low));
  const a = ringPlay({ crews: 3, gates: 9, seed: 5 }), b = ringPlay({ crews: 3, gates: 9, seed: 5 });
  eq("the same seed gives the same game", [a.wokenGiants, a.crews.map((c) => c.gems)], [b.wokenGiants, b.crews.map((c) => c.gems)]);
  const firstWords = ringPlay({ crews: 2, gates: 8, seed: 9, plan: L.planFor(1), questions: first });
  eq("the youngest classes play it too", firstWords.phase, "shout");
}

// Audit, 12 Dec 2026: skipping a Big Hush question changed nothing the two screens tell one turn from the next by
// (phase, gate, answers logged, last-round answers), and the review could hand the same question straight back, so
// the screen kept the old question card, which had already reported and swallowed every key: only Leave worked and
// the class's game was never saved.
console.log("the last round: a skipped question (audit, 12 Dec 2026)");
{
  const SKIP = { ok: false, tryNo: 1, skipped: true };
  const src = (rel) => readFileSync(resolve(repo, rel), "utf8");
  // every turn has its own number, a skipped one too
  let s = ringStart({ crews: 2, gates: 4, questions: set.slice(0, 8) });
  eq("the first turn dealt is turn 1", s.dealt, 1);
  const d0 = s.dealt;
  s = G.answered(s, SKIP);
  eq("a skipped question: the next turn has the next number", [s.phase, s.dealt], ["ask", d0 + 1]);
  let k = K.begin(K.start({ players: kids(8), crews: 2, questions: set.slice(0, 8), plan: L.planFor(4), gates: 4, seed: 7 }));
  eq("the keep counts its turns the same way", k.dealt, 1);
  k = K.answered(k, SKIP);
  eq("and after a skip there", [k.phase, k.dealt], ["ask", 2]);

  // whole games on short sets (8 to 12 questions, 12 turns), the teacher skipping about half of the last round
  const games = { ring: 0, keep: 0 }, same = { ring: 0, keep: 0 }, again = { ring: 0, keep: 0 }, ended = { ring: 0, keep: 0 }, skips = { ring: 0, keep: 0 };
  for (const game of ["ring", "keep"]) {
    for (let seed = 1; seed <= 300; seed++) {
      let x = seed * 7919;
      const roll = () => { x = (x * 1103515245 + 12345) & 0x7fffffff; return x / 0x7fffffff; };
      const cfg = { players: kids(8), crews: 2 + (seed % 3), questions: set.slice(0, 8 + (seed % 5)), plan: L.planFor(4), gates: 12, seed };
      let g = game === "ring" ? G.met(G.begin(G.start(cfg))) : K.begin(K.start(cfg));
      const step = (v, done) => (game === "ring" ? ringTurn(v, done) : turn(v, done));
      let guard = 0, left = 0;
      const out = new Set();
      while (g.phase === "ask" && guard++ < 400) {
        if (g.current.boss && roll() < 0.5 && left++ < 6) {
          const was = g;
          out.add(was.current.q.id);
          g = step(g, SKIP);
          skips[game]++;
          if (g.phase !== "ask") continue;
          if (g.dealt === was.dealt) same[game]++;
          // while a question is left that was neither skipped nor asked in this round, a skipped one stays away
          const logged = new Set(g.log.filter((l) => l.boss).map((l) => l.q));
          const open = g.questions.some((q) => q.type !== "talk" && !out.has(q.id) && !logged.has(q.id));
          if (open && out.has(g.current.q.id)) again[game]++;
          continue;
        }
        const r = roll();
        g = step(g, r < 0.7 ? RIGHT : r < 0.8 ? RETRY : MISS);
      }
      games[game]++;
      if (g.phase === "shout") ended[game]++;
    }
  }
  ok("the last round was skipped in often enough to tell", skips.ring > 150 && skips.keep > 150, JSON.stringify(skips));
  eq("after a skip in the last round the next turn is never taken for the same turn", same, { ring: 0, keep: 0 });
  eq("a skipped question does not come straight back in the review", again, { ring: 0, keep: 0 });
  eq("every game still reaches the shout", ended, games);

  // every question of a tiny set skipped: the round still hands out a question, each a turn of its own
  let tiny = ringStart({ crews: 2, gates: 2, questions: set.slice(0, 2) });
  let guard = 0;
  while (tiny.phase === "ask" && !tiny.current.boss && guard++ < 10) tiny = ringTurn(tiny, RIGHT);
  const seen = [];
  for (let i = 0; i < 5 && tiny.phase === "ask"; i++) { seen.push(tiny.dealt); tiny = G.answered(tiny, SKIP); }
  ok("skipping everything never stops the round, and no two turns share a number", seen.length === 5 && new Set(seen).size === 5 && tiny.phase === "ask", JSON.stringify(seen));
  while (tiny.phase !== "shout" && guard++ < 40) tiny = tiny.phase === "roar" ? G.roarDone(tiny) : ringTurn(tiny, RIGHT);
  eq("and answering ends it", tiny.phase, "shout");

  // the screens tell turns apart by that number: the lead-in (beat) and the question card (key)
  for (const file of ["src/components/arcade/RoarRing.tsx", "src/components/arcade/LoudlingKeep.tsx"]) {
    const text = src(file);
    const beat = (text.match(/const beat = `([^`]*)`/) ?? [])[1] ?? "";
    const key = (text.match(/<QuestionGate\s+key=\{`([^`]*)`\}/) ?? [])[1] ?? "";
    ok(`${file.split("/").pop()}: the beat and the question card's key both carry the turn's number`, beat.includes("${run.dealt}") && key.includes("${run.dealt}"), `beat ${beat} key ${key}`);
  }
}

console.log("album: the class's Loudlings");
{
  const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); } }; };
  const st = mem();
  eq("an empty album", A.readAlbum("c1", st), []);
  eq("hatches are added once each, in order", A.addToAlbum(["tootle", "gigglet", "tootle"], "c1", st), ["tootle", "gigglet"]);
  eq("and stay", A.readAlbum("c1", st), ["tootle", "gigglet"]);
  eq("another class has its own", A.readAlbum("c2", st), []);
  eq("what is not a Loudling is not kept", A.addToAlbum(["dragonzilla", "rumblo"], "c1", st), ["tootle", "gigglet", "rumblo"]);
  st.setItem("hec.arcade.loudlings.v1.c3", "not json");
  eq("a broken record reads as empty", A.readAlbum("c3", st), []);
  eq("no storage at all: the game still plays", [A.readAlbum("c1", null), A.addToAlbum(["tootle"], "c1", null)], [[], ["tootle"]]);
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
