/**
 * Hushbreakers, Loudling Keep: the rules of the tower-defence game, with no screen in them (owner, 11 Dec 2026:
 * "something like a tower defense", "kids love monsters", "give the students dopamine rush"; and after seeing the
 * first build: "needs more adventure, let students answer 5 questions get points for correct answers, then use the
 * money to buy a defence item, offer 15 defense items with different cost and powers").
 *
 * The story is Hushbreakers' own. The Hush took the sound and the colour out of the monsters of the Wild Edge: they
 * walk the road to the Echo Heart as grey, silent HUSHLINGS. The class's monsters, the LOUDLINGS, stand on towers
 * by the road and sing. A Hushling that is sung to is not hurt: it WAKES UP, gets its colour back and dances.
 *
 * The game is played in rounds:
 *   1. QUESTIONS. The class answers a handful of the teacher's questions (five when the length divides by five,
 *      else the nearest even share: `roundSizes`), crew after crew, on the shared question card. A right answer
 *      pays the crew its gems (crews.ts, the one price) and COINS into the crew's purse: 100 at the first try, 50
 *      at the second, 25 when the class answered together. Coins are the same for every class, whatever the level
 *      of its questions, so the shop's prices mean the same thing to five-year-olds and to twelve-year-olds.
 *   2. THE SHOP. Every crew gets a little pocket money, then each crew in turn (the crew that is behind chooses
 *      first) spends its purse on defences: fifteen of them (`ITEMS`), each with its own price and power. Coins not
 *      spent are kept for the next shop.
 *   3. THE WAVE. The Hushlings walk the road and every defence sings. Who is woken is worked out here, from the
 *      defences alone, so the picture on the screen is only ever a picture of answers given and choices made.
 * After the last round each crew answers one more (the last round, missed questions first, the same
 * price for every crew) and the whole class shouts the Big Hush awake.
 *
 * What keeps it inside the evidence rules (core.ts):
 *   - coins come from right answers (and a small, equal pocket money), never from speed and never from another
 *     crew; nothing a crew owns is ever taken away: a Loudling that leaves a tower sings on in the keep's choir;
 *   - a wave is sized by the coins the questions COULD have paid (`potential`), not by a clock, so every class
 *     meets a wave it can wake;
 *   - the only chance is the mystery egg, which is bought with coins from right answers and costs little;
 *   - nobody loses. A Hushling that gets past just sits down by the Echo Heart, still asleep, and is woken with
 *     everyone else at the end. There are no lives and no "game over". The class's stars count how many Hushlings
 *     the defences woke by themselves; a crew gets a few gems for each one its own Loudlings woke.
 *
 * The numbers are starting settings to tune from real plays (the suite's "whole games" section shows what they
 * give a class that gets three in four right).
 */
import type { Plan } from "../levels";
import type { Question } from "../types";
import { chanceShare, copy, coreSummary, nextBoss, nextGate, nextTurn, passBoss, rand, score, startCore, weighted, type Core, type CoreConfig, type CoreSummary, type Done, type Scored } from "./core";
import { LOUDLINGS, RARITY_WEIGHT, loudling, type Rarity } from "../monsters/roster";

export type KeepPhase = "ready" | "ask" | "shop" | "bought" | "wave" | "roar" | "shout" | "podium";

// ---------------------------------------------------------------------------------------------- powers and the shop

/** What a Loudling on a tower does in a wave. */
export interface Power {
  /** songs it sings in one wave at its first size */
  songs: number;
  /** how much one song counts: a deep song (2) wakes a big Hushling in one go */
  hit: 1 | 2;
  /** how many Hushlings in a row one song reaches */
  reach: 1 | 2 | 3;
  /** it can sing to the ones that fly */
  sky: boolean;
  /** louder: one more song for every wave it has stood; coins: pays its crew for each one it wakes; band: the crew's other Loudlings sing one more */
  extra?: "louder" | "coins" | "band";
}

const pw = (songs: number, hit: 1 | 2 = 1, reach: 1 | 2 | 3 = 1, sky = false, extra?: Power["extra"]): Power => ({ songs, hit, reach, sky, ...(extra ? { extra } : {}) });

/** The Loudlings the shop sells by name. Every other Loudling comes only out of a mystery egg (`powerOf`). */
const SOLD: Record<string, Power> = {
  tootle: pw(2),
  gigglet: pw(1, 1, 1, false, "louder"),
  chirrup: pw(2, 1, 1, true),
  purrum: pw(2, 1, 1, false, "coins"),
  rumblo: pw(2, 2),
  blubbop: pw(2, 1, 2),
  wobblehorn: pw(2, 1, 1, true, "band"),
  zingaroo: pw(4, 1, 1, true),
  thumpet: pw(3, 2),
  boomble: pw(3, 1, 3),
  kaboomba: pw(5, 1, 2, true),
  fortissimo: pw(4, 2, 2, true),
};

/** The power of any Loudling: its own when the shop sells it, else one by its rarity (and whether it flies). */
export function powerOf(id: string): Power {
  if (SOLD[id]) return SOLD[id];
  const m = loudling(id);
  if (!m) return pw(1);
  return m.rarity === 3 ? pw(4, 1, 2, true) : m.rarity === 2 ? pw(2, 1, 2, !!m.flies) : pw(2);
}

export type ItemKind = "loudling" | "egg" | "bell" | "drum";

export interface Item {
  id: string;
  kind: ItemKind;
  name: string;
  cost: number;
  /** the Loudling it is (roster id), for kind "loudling" */
  monster?: string;
  /** what it does, in a few words a child can read */
  line: string;
}

const sold = (monster: string, cost: number, line: string): Item => ({ id: monster, kind: "loudling", name: loudling(monster)?.name ?? monster, cost, monster, line });

/** The fifteen defences, cheapest first. */
export const ITEMS: Item[] = [
  sold("tootle", 50, "Sings 2 songs."),
  sold("gigglet", 80, "1 song, and 1 more every wave."),
  sold("chirrup", 100, "2 songs. Reaches the fliers."),
  sold("purrum", 110, "2 songs. 20 coins for each one it wakes."),
  { id: "egg", kind: "egg", name: "Mystery Egg", cost: 120, line: "A surprise Loudling. It could be a legend!" },
  sold("rumblo", 130, "2 deep songs. Each counts double."),
  { id: "drum", kind: "drum", name: "Double Drum", cost: 140, line: "Next wave only: every Loudling sings double." },
  sold("blubbop", 150, "2 bubble songs. Each reaches two."),
  sold("wobblehorn", 180, "2 songs to the sky. Your other Loudlings sing 1 more."),
  { id: "bell", kind: "bell", name: "Echo Bell", cost: 200, line: "On the keep: wakes 2 that slip past, every wave." },
  sold("zingaroo", 230, "4 quick songs. Reaches the fliers."),
  sold("thumpet", 260, "3 deep songs. Each counts double."),
  sold("boomble", 280, "3 booms. Each reaches three."),
  sold("kaboomba", 380, "5 booms to the sky. Each reaches two."),
  sold("fortissimo", 500, "4 deep roars to the sky. Each reaches two."),
];

const ITEM = new Map(ITEMS.map((i) => [i.id, i]));
export const item = (id: string): Item | undefined => ITEM.get(id);

/** What a Loudling is worth: its price in the shop, or one by its rarity when only an egg holds it. */
export const worth = (monster: string): number => ITEM.get(monster)?.cost ?? (loudling(monster)?.rarity === 3 ? 340 : loudling(monster)?.rarity === 2 ? 160 : 60);

export const KEEP = {
  /** questions in a round, as the owner asked; a length that does not divide by five is shared out evenly */
  round: 5,
  /** coins for a right answer: at the first try, at the second, and when the class answered together */
  coins: { right: 100, retry: 50, together: 25 },
  /** coins every crew gets when the shop opens, so no crew ever stands there with nothing */
  pocket: 50,
  /** gems for a Loudling the class has never had before */
  newGems: 20,
  /** gems a crew gets for each Hushling its own Loudlings wake */
  wakeGems: 5,
  /** coins a Purrum pays its crew for each Hushling it wakes */
  purrCoins: 20,
  maxBells: 3,
  bellCatches: 2,
  /** songs a wave needs for every 100 coins the questions so far could have paid */
  pressure: 2.4,
  /** the first waves are lighter, so every class starts by winning: the part of the pressure in round 1, round 2 */
  warmUp: [0.75, 0.9],
  minWave: 4,
  maxWave: 16,
  louderCap: 4,
  eggLooks: 6,
};

/** How a tower's songs grow with its size. */
const GROW = [0, 1, 1.5, 2] as const;

// ---------------------------------------------------------------------------------------------- state

export interface Tower {
  crew: number;
  /** place along the road, 0 = nearest where the Hushlings come in */
  pad: number;
  /** the Loudling on it (roster id) */
  monster: string;
  level: 1 | 2 | 3;
  /** waves it has stood through on this tower */
  age: number;
}

/** What the shop did with the coins: for the screen's show and the name card. */
export interface Bought {
  item: string;
  kind: ItemKind;
  crew: number;
  cost: number;
  /** the Loudling that arrived, for "loudling" and "egg" */
  monster: string | null;
  rarity: Rarity | null;
  /** the first of its kind this class has ever had */
  isNew: boolean;
  /** where it went: a new tower, a tower that grew, a tower it took over, the keep's choir; null for a bell or a drum */
  went: "tower" | "grew" | "swap" | "choir" | null;
  /** index in `towers`, -1 when there is none */
  tower: number;
  level: 1 | 2 | 3;
  /** the Loudling that left the tower for the choir, on a swap */
  moved: string | null;
  /** the egg pattern to draw: only a look */
  look: number;
  gems: number;
}

export type Size = "small" | "big" | "snorer";

export interface Hushling {
  /** the monster it will be once awake (roster id): the screen draws it grey until then */
  look: string;
  /** songs it needs */
  need: number;
  /** how it is drawn: a big one needs twice a small one's songs, a Snorer four times */
  size: Size;
  flies: boolean;
  /** what woke it: a tower (index in `towers`), -1 the keep's choir, -2 an Echo Bell; null when it gets past */
  by: number | null;
}

export interface Wave {
  n: number;
  hush: Hushling[];
  woken: number;
  slipped: number;
  /** every Loudling sang double */
  drum: boolean;
  /** what each crew's own Loudlings woke, and what that paid */
  crews: { woke: number; gems: number; coins: number }[];
}

export interface Shop {
  /** the crews in the order they choose: the crew that is behind first */
  order: number[];
  at: number;
}

export interface KeepState extends Core {
  game: "keep";
  phase: KeepPhase;
  /** towers a crew can hold */
  padsPer: number;
  /** how many questions each round asks */
  rounds: number[];
  /** the round being played, from 1 */
  round: number;
  /** questions of this round that are done */
  asked: number;
  /** coins of each crew */
  purse: number[];
  /** the coins the questions asked so far could have paid, if every one had been right at once */
  potential: number;
  towers: Tower[];
  /** Loudlings with no tower: they sing from the keep's wall, one song each */
  choir: { crew: number; monster: string }[];
  bells: number;
  /** a Double Drum is waiting for the next wave */
  drum: boolean;
  shop: Shop | null;
  bought: Bought | null;
  /** everything bought in this game, in order */
  buys: { crew: number; item: string; round: number }[];
  wave: Wave | null;
  /** what follows the wave, when the questions ran out in the middle of a round */
  after: "boss" | "end" | null;
  last: Scored | null;
  /** coins the last answer put in the purse */
  lastCoins: number;
  /** Hushlings woken by the defences, and all that walked, over the whole game */
  woken: number;
  walked: number;
  /** Hushlings sitting asleep by the Echo Heart */
  asleep: number;
  /** roster ids the class had before this game, and those that arrived in it (in order, with repeats) */
  known: string[];
  hatched: string[];
}

export interface KeepConfig extends CoreConfig {
  /** roster ids of the Loudlings this class has had before, so a new one can be called new */
  known?: string[];
}

export const padsFor = (crews: number) => (crews <= 1 ? 6 : crews === 2 ? 4 : crews === 3 ? 3 : 2);

/** The place along the road of a crew's nth tower: the crews' towers alternate, so every crew guards the whole road. */
export const padOf = (crews: number, crew: number, nth: number) => nth * crews + crew;

/** Share the questions out into rounds: fives where the length divides by five, else the nearest even share. */
export function roundSizes(gates: number): number[] {
  const n = Math.max(1, Math.ceil(gates / KEEP.round));
  const base = Math.floor(gates / n), extra = gates % n;
  return Array.from({ length: n }, (_, i) => base + (i < extra ? 1 : 0));
}

export function start(cfg: KeepConfig): KeepState {
  const core = startCore(cfg);
  return {
    ...core, game: "keep", phase: "ready", padsPer: padsFor(core.crews.length), rounds: roundSizes(core.gates), round: 1, asked: 0,
    purse: core.crews.map(() => 0), potential: 0, towers: [], choir: [], bells: 0, drum: false, shop: null, bought: null, buys: [], wave: null, after: null,
    last: null, lastCoins: 0, woken: 0, walked: 0, asleep: 0, known: (cfg.known ?? []).filter((id) => !!loudling(id)), hatched: [],
  };
}

/** Ready -> the first question. */
export function begin(state: KeepState): KeepState {
  if (state.phase !== "ready") return state;
  const s = copy(state);
  s.gate = 1;
  s.phase = nextTurn(s, false) ? "ask" : "shout";
  return s;
}

// ---------------------------------------------------------------------------------------------- questions

/** The shared card finished the question. */
export function answered(state: KeepState, d: Done): KeepState {
  if (state.phase !== "ask" || !state.current) return state;
  const s = copy(state);
  const t = s.current!;
  s.bought = null; s.lastCoins = 0;
  if (d.skipped) {
    // not asked, not scored: straight on, and the question is simply not counted
    s.last = null;
    if (t.boss) passBoss(s);
    return t.boss ? afterRoar(s) : afterQuestion(s);
  }
  if (!t.boss) s.potential += KEEP.coins.right;
  s.last = score(s, d);
  if (t.boss) { s.phase = "roar"; return s; }
  // the gems are the score (crews.ts); the coins are the same for every class
  s.lastCoins = !s.last.ok ? 0 : s.last.together ? KEEP.coins.together : s.last.tryNo > 1 ? KEEP.coins.retry : KEEP.coins.right;
  s.purse[s.last.crew] += s.lastCoins;
  return afterQuestion(s);
}

function afterQuestion(s: KeepState): KeepState {
  s.asked++;
  const size = s.rounds[Math.min(s.round, s.rounds.length) - 1] ?? KEEP.round;
  if (s.asked < size && s.gate < s.gates) {
    const next = nextGate(s);
    if (next === "ask") { s.phase = "ask"; return s; }
    // the questions ran out early: the shop and the wave still come, then what the rules had ready
    s.after = next;
  }
  return openShop(s);
}

// ---------------------------------------------------------------------------------------------- the shop

/** The crew that is choosing now, or -1. */
export const shopper = (s: Pick<KeepState, "shop">): number => (s.shop ? s.shop.order[s.shop.at] ?? -1 : -1);

function openShop(s: KeepState): KeepState {
  s.current = s.after === "boss" ? s.current : null;
  for (let c = 0; c < s.purse.length; c++) s.purse[c] += KEEP.pocket;
  // fewest gems first; equal crews in their own order
  const order = s.crews.slice().sort((a, b) => a.gems - b.gems || a.id - b.id).map((c) => c.id);
  s.shop = { order, at: 0 };
  s.phase = "shop";
  return s;
}

export interface Offer {
  item: Item;
  ok: boolean;
  /** why not, in the screen's words; or what will happen, when that is not plain */
  note: string;
  /** what a Loudling would do with this crew's towers as they stand */
  went: Bought["went"];
}

const mine = (s: KeepState, crew: number) => s.towers.map((t, idx) => ({ t, idx })).filter((x) => x.t.crew === crew);
const towerWorth = (t: Tower) => worth(t.monster) * GROW[t.level];

/** Where a Loudling would go for this crew. */
function placeFor(s: KeepState, crew: number, monster: string): { went: NonNullable<Bought["went"]>; idx: number } {
  const own = mine(s, crew);
  const same = own.find((x) => x.t.monster === monster);
  if (same) return same.t.level < 3 ? { went: "grew", idx: same.idx } : { went: "choir", idx: -1 };
  if (own.length < s.padsPer) return { went: "tower", idx: -1 };
  // every tower is taken: it takes over the crew's weakest tower, but never one that is worth more than itself
  const weakest = own.slice().sort((a, b) => towerWorth(a.t) - towerWorth(b.t) || a.t.pad - b.t.pad)[0];
  return towerWorth(weakest.t) < worth(monster) ? { went: "swap", idx: weakest.idx } : { went: "choir", idx: -1 };
}

/** One item as the shopping crew sees it: can it be bought, and what would happen. */
export function offer(s: KeepState, crew: number, id: string): Offer | null {
  const it = item(id);
  if (!it || crew < 0 || crew >= s.crews.length) return null;
  const short = it.cost - s.purse[crew];
  let went: Bought["went"] = null;
  let note = "";
  let ok = true;
  if (it.kind === "loudling") {
    const p = placeFor(s, crew, it.monster!);
    went = p.went;
    const own = mine(s, crew).find((x) => x.t.monster === it.monster);
    if (own && own.t.level >= 3) { ok = false; note = "Full-grown already"; }
    else if (p.went === "grew") note = "Yours grows bigger";
    else if (p.went === "swap") note = `Takes ${loudling(s.towers[p.idx].monster)?.name ?? "a"}'s tower`;
    else if (p.went === "choir") note = "Towers full: joins the choir";
  } else if (it.kind === "bell") {
    if (s.bells >= KEEP.maxBells) { ok = false; note = "The keep has three bells"; }
  } else if (it.kind === "drum") {
    if (s.drum) { ok = false; note = "A drum is ready already"; }
  }
  if (ok && short > 0) { ok = false; note = `${short} more coins`; }
  return { item: it, ok, note, went };
}

/** Everything in the shop, as the crew that is choosing sees it. */
export const offers = (s: KeepState, crew = shopper(s)): Offer[] => (crew < 0 ? [] : ITEMS.map((i) => offer(s, crew, i.id)!));

function drawEgg(s: KeepState): string {
  const seen = new Set([...s.known, ...s.hatched]);
  const rarity = Number(weighted(s, { "1": RARITY_WEIGHT[1], "2": RARITY_WEIGHT[2], "3": RARITY_WEIGHT[3] })) as Rarity;
  const pool = LOUDLINGS.filter((m) => m.rarity === rarity);
  // one the class has not met yet is twice as likely, so the collection keeps growing
  const weights: Record<string, number> = {};
  for (const m of pool) weights[m.id] = seen.has(m.id) ? 1 : 2;
  return weighted(s, weights);
}

/** The crew that is choosing buys one thing. Nothing happens when it cannot (not enough coins, or no use). */
export function buy(state: KeepState, id: string): KeepState {
  const crew = shopper(state);
  if (state.phase !== "shop" || crew < 0) return state;
  const o = offer(state, crew, id);
  if (!o || !o.ok) return state;
  const s = copy(state);
  const it = o.item;
  s.purse[crew] -= it.cost;
  s.buys.push({ crew, item: it.id, round: s.round });
  const b: Bought = { item: it.id, kind: it.kind, crew, cost: it.cost, monster: null, rarity: null, isNew: false, went: null, tower: -1, level: 1, moved: null, look: Math.floor(rand(s) * KEEP.eggLooks), gems: 0 };
  if (it.kind === "bell") s.bells++;
  else if (it.kind === "drum") s.drum = true;
  else {
    const monster = it.kind === "egg" ? drawEgg(s) : it.monster!;
    const m = loudling(monster)!;
    b.monster = m.id; b.rarity = m.rarity;
    b.isNew = !s.known.includes(m.id) && !s.hatched.includes(m.id);
    s.hatched.push(m.id);
    if (b.isNew) {
      b.gems = KEEP.newGems;
      s.crews[crew].gems += b.gems;
      // only an egg is luck: a Loudling bought by name was a choice
      if (it.kind === "egg") s.crews[crew].fromChance += b.gems;
    }
    const p = placeFor(s, crew, m.id);
    b.went = p.went;
    if (p.went === "tower") {
      s.towers.push({ crew, pad: padOf(s.crews.length, crew, mine(s, crew).length), monster: m.id, level: 1, age: 0 });
      b.tower = s.towers.length - 1;
    } else if (p.went === "grew") {
      const t = s.towers[p.idx];
      t.level = (t.level + 1) as 2 | 3;
      b.tower = p.idx; b.level = t.level;
    } else if (p.went === "swap") {
      const t = s.towers[p.idx];
      b.moved = t.monster;
      s.choir.push({ crew, monster: t.monster });
      t.monster = m.id; t.level = 1; t.age = 0;
      b.tower = p.idx;
    } else {
      s.choir.push({ crew, monster: m.id });
    }
  }
  s.bought = b;
  s.phase = "bought";
  return s;
}

const canBuyAny = (s: KeepState, crew: number) => ITEMS.some((i) => offer(s, crew, i.id)?.ok);

function nextShopper(s: KeepState): KeepState {
  s.bought = null;
  if (!s.shop) return s;
  s.shop.at++;
  if (s.shop.at >= s.shop.order.length) return toWave(s);
  s.phase = "shop";
  return s;
}

/** What was bought has been seen: the same crew chooses again while it can afford something, else the next crew. */
export function shown(state: KeepState): KeepState {
  if (state.phase !== "bought") return state;
  const s = copy(state);
  s.bought = null;
  if (canBuyAny(s, shopper(s))) { s.phase = "shop"; return s; }
  return nextShopper(s);
}

/** The crew that is choosing is done (it keeps its coins for the next shop): the next crew, or the wave. */
export function leaveShop(state: KeepState): KeepState {
  if (state.phase !== "shop") return state;
  return nextShopper(copy(state));
}

// ---------------------------------------------------------------------------------------------- the wave

/** Songs a tower sings in the next wave, with everything that changes it. */
export function songsOf(s: Pick<KeepState, "towers" | "drum">, idx: number): number {
  const t = s.towers[idx];
  if (!t) return 0;
  const p = powerOf(t.monster);
  let songs = Math.ceil(p.songs * GROW[t.level]);
  if (p.extra === "louder") songs += Math.min(KEEP.louderCap, t.age);
  // a band leader on another tower of the same crew
  songs += s.towers.filter((o, i) => i !== idx && o.crew === t.crew && powerOf(o.monster).extra === "band").length;
  return s.drum ? songs * 2 : songs;
}

const WEIGHT: Record<Size, number> = { small: 1, big: 2, snorer: 4 };

/**
 * Who walks in round n, without their looks: as many songs' worth as the coins the questions so far could have
 * bought. Nothing here is random, so the shop can show the crews what is coming before they choose.
 *
 * The first wave is small ones only. From the second round every fourth one flies and every third is a big one;
 * from the third the last walker in is a Snorer. When the road is full (sixteen) and the wave must be stronger
 * still, everyone sleeps deeper: `depth` songs for a small one, twice that for a big one, four times for a Snorer.
 */
export function forecast(s: Pick<KeepState, "potential" | "crews">, n: number): { need: number; size: Size; flies: boolean }[] {
  const pressure = KEEP.pressure * (KEEP.warmUp[n - 1] ?? 1);
  const want = Math.max(KEEP.minWave, Math.round((pressure * (s.potential + KEEP.pocket * s.crews.length * n)) / 100));
  const out: { need: number; size: Size; flies: boolean }[] = [];
  // the Snorer's extra weight is counted before anyone walks in, so the wave does not come out too strong
  let total = n >= 3 ? WEIGHT.snorer - 1 : 0;
  for (let i = 0; out.length < KEEP.maxWave && (out.length < KEEP.minWave || total < want); i++) {
    const flies = n >= 2 && i % 4 === 3;
    const size: Size = !flies && n >= 2 && i % 3 === 1 ? "big" : "small";
    out.push({ need: 0, size, flies });
    total += WEIGHT[size];
  }
  if (n >= 3) {
    const last = out.map((h) => !h.flies && h.size === "small").lastIndexOf(true);
    if (last >= 0) out[last].size = "snorer"; else total -= WEIGHT.snorer - 1;
  }
  const depth = Math.max(1, Math.floor(want / Math.max(1, total)));
  let sum = 0;
  for (const h of out) { h.need = WEIGHT[h.size] * depth; sum += h.need; }
  // what is still missing: one more song each, from the back of the line
  for (let i = out.length - 1; sum < want; i = i > 0 ? i - 1 : out.length - 1) { out[i].need++; sum++; }
  return out;
}

const WALKERS = LOUDLINGS.filter((m) => !m.flies).map((m) => m.id);
const FLIERS = LOUDLINGS.filter((m) => m.flies).map((m) => m.id);

/** The Hushlings of round n, with the monsters they will turn out to be. */
function gather(s: KeepState, n: number): Hushling[] {
  return forecast(s, n).map((h) => {
    const from = h.flies ? FLIERS : WALKERS;
    return { look: from[Math.floor(rand(s) * from.length)], need: h.need, size: h.size, flies: h.flies, by: null };
  });
}

/** Work out the wave for the defences as they stand: who sings to whom, and who gets past. */
export function makeWave(s: KeepState, n: number): Wave {
  const hush = gather(s, n);
  const left = hush.map((h) => h.need);
  const crews = s.crews.map(() => ({ woke: 0, gems: 0, coins: 0 }));
  const sing = (songs: number, p: Pick<Power, "hit" | "reach" | "sky">, by: number, onWake?: () => void) => {
    for (let k = 0; k < songs; k++) {
      let reached = 0;
      for (let i = 0; i < hush.length && reached < p.reach; i++) {
        if (left[i] <= 0 || (hush[i].flies && !p.sky)) continue;
        left[i] -= p.hit;
        reached++;
        if (left[i] <= 0) { hush[i].by = by; onWake?.(); }
      }
      if (!reached) return;
    }
  };
  // the towers sing in their order along the road, from the doorway to the keep
  s.towers.map((t, i) => ({ t, i })).sort((a, b) => a.t.pad - b.t.pad).forEach(({ t, i }) => {
    const p = powerOf(t.monster);
    sing(songsOf(s, i), p, i, () => {
      crews[t.crew].woke++;
      crews[t.crew].gems += KEEP.wakeGems;
      if (p.extra === "coins") crews[t.crew].coins += KEEP.purrCoins;
    });
  });
  // then the choir on the keep's wall, one song each, and the bells catch the last ones
  sing(s.choir.length * (s.drum ? 2 : 1), { hit: 1, reach: 1, sky: true }, -1);
  for (let k = 0, i = 0; k < s.bells * KEEP.bellCatches && i < hush.length; i++) {
    if (left[i] > 0) { left[i] = 0; hush[i].by = -2; k++; }
  }
  const woken = hush.filter((h) => h.by !== null).length;
  return { n, hush, woken, slipped: hush.length - woken, drum: s.drum, crews };
}

/**
 * What the next wave would be if nobody bought anything more: for the shop, so a crew can see what is coming and
 * what its coins could change. Exact, because nothing in a wave is chance but the Hushlings' looks.
 */
export function preview(state: KeepState): { walk: number; woken: number; big: number; fly: number; snorers: number; depth: number } {
  const w = makeWave(copy(state), state.round);
  return {
    walk: w.hush.length, woken: w.woken,
    big: w.hush.filter((h) => h.size === "big").length, fly: w.hush.filter((h) => h.flies).length, snorers: w.hush.filter((h) => h.size === "snorer").length,
    // how many songs a small one needs
    depth: Math.min(...w.hush.filter((h) => h.size === "small").map((h) => h.need), 99),
  };
}

function toWave(s: KeepState): KeepState {
  s.shop = null; s.bought = null;
  s.wave = makeWave(s, s.round);
  s.woken += s.wave.woken; s.walked += s.wave.hush.length; s.asleep += s.wave.slipped;
  s.wave.crews.forEach((c, i) => { s.crews[i].gems += c.gems; s.purse[i] += c.coins; });
  s.drum = false;
  for (const t of s.towers) t.age++;
  s.phase = "wave";
  return s;
}

function afterWave(s: KeepState): KeepState {
  s.wave = null;
  s.round++; s.asked = 0;
  const next = s.after ?? nextGate(s);
  s.after = null;
  s.phase = next === "end" ? "shout" : "ask";
  return s;
}

function afterRoar(s: KeepState): KeepState {
  s.phase = nextBoss(s) ? "ask" : "shout";
  return s;
}

/** The wave has been watched: the next round's first question, or the last round. */
export function waveDone(state: KeepState): KeepState {
  if (state.phase !== "wave") return state;
  return afterWave(copy(state));
}

/** The Loudlings have sung at the Big Hush: the next crew's question, or the shout. */
export function roarDone(state: KeepState): KeepState {
  if (state.phase !== "roar") return state;
  return afterRoar(copy(state));
}

/** The class shouted (or the teacher pressed the key): the Big Hush wakes, and every sleeper with it. */
export function shouted(state: KeepState): KeepState {
  if (state.phase !== "shout") return state;
  const s = copy(state);
  s.asleep = 0;
  s.current = null;
  s.phase = "podium";
  return s;
}

/** One to three stars for the class: the part of the Hushlings the defences woke by themselves. */
export function stars(s: { woken: number; walked: number }): 1 | 2 | 3 {
  const share = s.walked > 0 ? s.woken / s.walked : 0;
  return share >= 0.85 ? 3 : share >= 0.55 ? 2 : 1;
}

/** Songs all the towers and the choir sing in the next wave. */
export const voiceOf = (s: KeepState) => s.towers.reduce((n, _t, i) => n + songsOf(s, i), 0) + s.choir.length * (s.drum ? 2 : 1);

export interface KeepSummary extends CoreSummary {
  game: "keep";
  stars: number;
  woken: number;
  walked: number;
  towers: { crew: number; monster: string; level: number }[];
  /** what each crew bought, by item id, in order */
  bought: { crew: number; item: string; round: number }[];
  /** every Loudling that arrived in this game (roster ids, in order): the class's collection grows by these */
  hatched: string[];
}

export function summary(s: KeepState): KeepSummary {
  return {
    ...coreSummary(s), game: "keep", stars: stars(s), woken: s.woken, walked: s.walked,
    towers: s.towers.map((t) => ({ crew: t.crew, monster: t.monster, level: t.level })), bought: s.buys.slice(), hatched: s.hatched.slice(),
  };
}

export { chanceShare, standings, memberOf, turnKey, type Done, type Scored } from "./core";
export type { Plan, Question };
