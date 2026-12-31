/**
 * Hushbreakers, Roar Ring: the rules of the monster-arena game, with no screen in them (owner, 11 Dec 2026: "kids
 * love monsters, so build around that", and a monster-arena version of the question game).
 *
 * The story is Hushbreakers' own. In the Roar Ring on the Wild Edge a sleeping giant sits in the middle: a grey
 * SNORER, a Loudling the Hush put to sleep and blew up big. Every crew has one CHAMPION Loudling at the ring's edge.
 * Nobody fights and nobody is hurt: a champion ROARS (it is a song, really), and every roar puts some of the
 * giant's colour back. When all of it is back the giant wakes, shrinks to its own size, turns out to be one of the
 * Loudlings (which one is the surprise), and dances off to the stands. Then the next Snorer drops in.
 *
 * One question is one turn:
 *   1. the game names the next child of the crew whose turn it is and the shared card asks one of the teacher's
 *      questions (think time, hint, retry, the answer and its explanation: all the card's);
 *   2. a right answer makes the crew's champion roar. A champion GROWS with its crew's right answers (at two and at
 *      four), and a bigger champion's roar wakes more: so what the ring shows is only ever answers already given;
 *   3. a miss costs nothing: the giant just snores on, and the question comes back later.
 * After the last question the Big Hush itself rises over the ring; each crew answers one more (the same
 * price for every crew) and the whole class shouts it awake, and every sleeper with it.
 *
 * The class works together on the giants, so there is nothing to take from another crew. The stars count how many
 * giants the class woke, against how many a game with every answer right would have woken.
 */
import type { Plan } from "../levels";
import type { Question } from "../types";
import { GEMS, copy, coreSummary, nextBoss, nextGate, nextTurn, passBoss, rand, score, startCore, weighted, type Core, type CoreConfig, type CoreSummary, type Done, type Scored } from "./core";
import { LOUDLINGS, RARITY_WEIGHT, loudling, type Rarity } from "../monsters/roster";

export type RingPhase = "ready" | "meet" | "ask" | "roar" | "woke" | "shout" | "podium";

export interface Champion {
  crew: number;
  /** roster id */
  monster: string;
  level: 1 | 2 | 3;
  /** the crew's right answers so far (not counting "say it together") */
  right: number;
}

export interface Giant {
  /** 1 for the first giant of the game, 2 for the next ... */
  n: number;
  /** the Loudling it will turn out to be (the screen must not show it before it wakes) */
  look: string;
  /** roars it needs, counted in roar power */
  need: number;
  got: number;
}

export interface Roar {
  crew: number;
  /** 0 = the answer was missed: no roar, the giant snores on */
  power: number;
  /** the champion grew with this answer, to this level */
  grew: boolean;
  level: 1 | 2 | 3;
  /** this roar woke the giant */
  woke: boolean;
  /** the roar was at the Big Hush (the last round) */
  boss: boolean;
}

export interface Woke {
  monster: string;
  rarity: Rarity;
  /** the first of its kind this class has ever met */
  isNew: boolean;
  /** the crew whose roar finished it (the bonus is everyone's) */
  crew: number;
  n: number;
}

export interface RingState extends Core {
  game: "arena";
  phase: RingPhase;
  champs: Champion[];
  giant: Giant | null;
  roar: Roar | null;
  woke: Woke | null;
  last: Scored | null;
  /** roster ids of the giants woken by roars, in order */
  wokenGiants: string[];
  /** giants a game with every answer right would wake: what the stars are measured against */
  best: number;
  /** roster ids the class had before this game */
  known: string[];
}

export interface RingConfig extends CoreConfig { known?: string[] }

export const RING = {
  /** right answers at which a champion grows to size 2 and to size 3 */
  growAt: [2, 4] as const,
  /** every crew gets this when a giant wakes: the class did it together */
  wakeBonus: GEMS.small,
  /** a giant never needs more than this */
  maxNeed: 7,
};

/** Roar power the nth giant needs: 2, 3, 4 ... so the first wakes fast and the later ones take the whole class. */
export const needOf = (n: number) => Math.min(RING.maxNeed, 1 + n);
/** A champion's size after so many right answers. */
export const levelAt = (right: number): 1 | 2 | 3 => (right >= RING.growAt[1] ? 3 : right >= RING.growAt[0] ? 2 : 1);

/** Champions are Loudlings that walk and have a grown-up form, so growing shows. */
const CHAMPIONS = LOUDLINGS.filter((m) => m.grown && !m.flies).map((m) => m.id);

/** How many giants a game wakes when every answer is right at the first try (crews take turns, as in the game). */
export function bestGiants(crews: number, gates: number): number {
  const right = Array.from({ length: crews }, () => 0);
  let n = 1, got = 0, woken = 0;
  for (let g = 0; g < gates; g++) {
    const c = g % crews;
    right[c]++;
    got += levelAt(right[c]);
    if (got >= needOf(n)) { woken++; n++; got = 0; }
  }
  return woken;
}

function newGiant(s: RingState, n: number): Giant {
  const seen = new Set([...s.known, ...s.wokenGiants, ...s.champs.map((c) => c.monster)]);
  const rarity = Number(weighted(s, { "1": RARITY_WEIGHT[1], "2": RARITY_WEIGHT[2], "3": RARITY_WEIGHT[3] })) as Rarity;
  const pool = LOUDLINGS.filter((m) => m.rarity === rarity && !s.wokenGiants.includes(m.id));
  // one the class has not met yet is twice as likely, so the album keeps growing
  const weights: Record<string, number> = {};
  for (const m of pool.length ? pool : LOUDLINGS) weights[m.id] = seen.has(m.id) ? 1 : 2;
  return { n, look: weighted(s, weights), need: needOf(n), got: 0 };
}

export function start(cfg: RingConfig): RingState {
  const core = startCore(cfg);
  const s: RingState = {
    ...core, game: "arena", phase: "ready", champs: [], giant: null, roar: null, woke: null, last: null, wokenGiants: [],
    best: 0, known: (cfg.known ?? []).filter((id) => !!loudling(id)),
  };
  const pool = CHAMPIONS.slice();
  for (const c of s.crews) {
    const [monster] = pool.splice(Math.floor(rand(s) * pool.length), 1);
    s.champs.push({ crew: c.id, monster, level: 1, right: 0 });
  }
  s.best = bestGiants(s.crews.length, s.gates);
  return s;
}

/** Ready -> the champions come out. */
export function begin(state: RingState): RingState {
  if (state.phase !== "ready") return state;
  const s = copy(state);
  s.phase = "meet";
  return s;
}

/** The champions have been met: the first giant drops in and the first question is asked. */
export function met(state: RingState): RingState {
  if (state.phase !== "meet") return state;
  const s = copy(state);
  s.gate = 1;
  s.giant = newGiant(s, 1);
  s.phase = nextTurn(s, false) ? "ask" : "shout";
  return s;
}

/** The shared card finished the question. */
export function answered(state: RingState, d: Done): RingState {
  if (state.phase !== "ask" || !state.current) return state;
  const s = copy(state);
  const t = s.current!;
  s.woke = null;
  if (d.skipped) {
    // not asked, not scored: straight on
    s.last = null; s.roar = null;
    if (t.boss) passBoss(s);
    return t.boss ? afterBoss(s) : afterTurn(s);
  }
  s.last = score(s, d);
  const champ = s.champs[t.crew];
  const roar: Roar = { crew: t.crew, power: 0, grew: false, level: champ.level, woke: false, boss: t.boss };
  if (s.last.ok) {
    if (!s.last.together) {
      champ.right++;
      const level = levelAt(champ.right);
      roar.grew = level > champ.level;
      champ.level = level;
    }
    roar.level = champ.level;
    // everyone saying it together is a small roar, whatever the champion's size
    roar.power = s.last.together ? 1 : champ.level;
    if (!t.boss && s.giant) {
      s.giant.got = Math.min(s.giant.need, s.giant.got + roar.power);
      roar.woke = s.giant.got >= s.giant.need;
    }
  }
  s.roar = roar;
  s.phase = "roar";
  return s;
}

/** The roar (or the snore) has been watched. */
export function roarDone(state: RingState): RingState {
  if (state.phase !== "roar" || !state.roar) return state;
  const s = copy(state);
  const r = s.roar!;
  if (r.boss) return afterBoss(s);
  if (r.woke && s.giant) {
    const m = loudling(s.giant.look)!;
    const isNew = !s.known.includes(m.id) && !s.wokenGiants.includes(m.id) && !s.champs.some((c) => c.monster === m.id);
    s.wokenGiants.push(m.id);
    for (const c of s.crews) { c.gems += RING.wakeBonus; c.fromAnswers += RING.wakeBonus; }
    s.woke = { monster: m.id, rarity: m.rarity, isNew, crew: r.crew, n: s.giant.n };
    s.phase = "woke";
    return s;
  }
  return afterTurn(s);
}

/** The woken giant has been met: the next one drops in, and the next crew's question is asked. */
export function wokeDone(state: RingState): RingState {
  if (state.phase !== "woke" || !state.giant) return state;
  const s = copy(state);
  s.giant = newGiant(s, s.giant!.n + 1);
  return afterTurn(s);
}

function afterTurn(s: RingState): RingState {
  const next = nextGate(s);
  s.phase = next === "end" ? "shout" : "ask";
  return s;
}

function afterBoss(s: RingState): RingState {
  s.phase = nextBoss(s) ? "ask" : "shout";
  return s;
}

/** The class shouted (or the teacher pressed the key): the Big Hush wakes, and the giant still asleep with it. */
export function shouted(state: RingState): RingState {
  if (state.phase !== "shout") return state;
  const s = copy(state);
  s.current = null;
  s.phase = "podium";
  return s;
}

/** One to three stars for the class: giants woken by roars, against a game with every answer right. */
export function stars(s: { wokenGiants: string[]; best: number }): 1 | 2 | 3 {
  const share = s.best > 0 ? s.wokenGiants.length / s.best : 1;
  return share >= 0.8 ? 3 : share >= 0.45 ? 2 : 1;
}

/** Every Loudling this game adds to the class's album: the giants woken, the one woken at the end, the champions. */
export function albumOf(s: RingState): string[] {
  const out = [...s.champs.map((c) => c.monster), ...s.wokenGiants];
  if (s.phase === "podium" && s.giant && s.giant.got < s.giant.need) out.push(s.giant.look);
  return out.filter((id, i, all) => all.indexOf(id) === i);
}

export interface RingSummary extends CoreSummary {
  game: "arena";
  stars: number;
  giants: number;
  best: number;
  champions: { crew: number; monster: string; level: number }[];
  /** every Loudling met in this game (roster ids): the class's album grows by these, as with Loudling Keep's hatches */
  hatched: string[];
}

export function summary(s: RingState): RingSummary {
  return {
    ...coreSummary(s), game: "arena", stars: stars(s), giants: s.wokenGiants.length, best: s.best,
    champions: s.champs.map((c) => ({ crew: c.crew, monster: c.monster, level: c.level })), hatched: albumOf(s),
  };
}

export { chanceShare, standings, memberOf, turnKey, type Done, type Scored } from "./core";
export type { Plan, Question };
