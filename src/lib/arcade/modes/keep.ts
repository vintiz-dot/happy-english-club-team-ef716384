/**
 * Hushbreakers, Loudling Keep: the rules of the tower-defence game, with no screen in them (owner, 11 Dec 2026:
 * "something like a tower defense", "kids love monsters", "give the students dopamine rush").
 *
 * The story is Hushbreakers' own. The Hush took the sound and the colour out of the monsters of the Wild Edge: they
 * walk the road to the Echo Heart as grey, silent HUSHLINGS. The class's monsters, the LOUDLINGS, stand on towers
 * by the road and sing. A Hushling that is sung to is not hurt: it WAKES UP, gets its colour back and dances.
 *
 * One question is one wave:
 *   1. the game names the next child of the crew whose turn it is and the shared card asks one of the teacher's
 *      questions (think time, hint, retry, the answer and its explanation: all the card's);
 *   2. a right answer lets the crew pick one of three eggs. A Loudling hatches and takes the crew's next tower;
 *      when the crew's towers are full it joins the smallest one, which GROWS (three sizes). Every hatch is kept
 *      for the class's collection;
 *   3. the wave walks the road and every tower sings. Who is woken is worked out here, from the towers alone, so
 *      the picture on the screen is only ever a picture of answers already given.
 * After the last question each crew answers one more (the last round, missed questions first; the crew in last
 * place scores double) and the whole class shouts the Big Hush awake.
 *
 * Nobody loses. A Hushling that gets past the towers just sits down by the Echo Heart, still asleep, and is woken
 * with everyone else at the end. There are no lives, no "game over" and nothing is taken from a crew. The class's
 * stars count how many Hushlings the towers woke by themselves.
 *
 * The numbers are starting settings to tune from real plays (keep.test section "a whole game" shows what they
 * give a class that gets three in four right).
 */
import type { Plan } from "../levels";
import type { Question } from "../types";
import { GEMS, chanceShare, copy, coreSummary, nextBoss, nextGate, nextTurn, rand, score, startCore, weighted, type Core, type CoreConfig, type CoreSummary, type Done, type Scored } from "./core";
import { LOUDLINGS, RARITY_WEIGHT, loudling, type Rarity } from "../monsters/roster";

export type KeepPhase = "ready" | "ask" | "eggs" | "hatched" | "wave" | "roar" | "shout" | "podium";

export interface Tower {
  crew: number;
  /** place along the road, 0 = nearest where the Hushlings come in */
  pad: number;
  /** the Loudling on it (roster id) */
  monster: string;
  level: 1 | 2 | 3;
}

export interface Egg {
  /** which of the egg patterns to draw: only a look, it says nothing about what is inside */
  look: number;
  /** what is inside (the screen must not show it before the pick) */
  monster: string;
}

export interface Hatch {
  monster: string;
  rarity: Rarity;
  /** the first of its kind this class has ever hatched */
  isNew: boolean;
  crew: number;
  /** index in `towers` of the tower it stands on or joined; -1 when it went to the keep's choir */
  tower: number;
  /** it joined a tower, which grew */
  grew: boolean;
  level: 1 | 2 | 3;
  gems: number;
}

export interface Hushling {
  /** the monster it will be once awake (roster id): the screen draws it grey until then */
  look: string;
  /** songs it needs: 1, or 2 for a big one */
  need: 1 | 2;
  /** the tower whose song wakes it (index in `towers`), -1 for the keep's choir, null when it gets past */
  by: number | null;
}

export interface Wave { n: number; hush: Hushling[]; woken: number; slipped: number }

export interface KeepState extends Core {
  game: "keep";
  phase: KeepPhase;
  /** towers a crew can hold */
  padsPer: number;
  towers: Tower[];
  /** Loudlings hatched after every tower was full-grown: they sing from the keep's wall, one song each */
  choir: { crew: number; monster: string }[];
  eggs: Egg[] | null;
  picked: number | null;
  hatch: Hatch | null;
  wave: Wave | null;
  last: Scored | null;
  /** Hushlings woken by the towers, and all that walked, over the whole game */
  woken: number;
  walked: number;
  /** Hushlings sitting asleep by the Echo Heart */
  asleep: number;
  /** roster ids the class had before this game, and those hatched in it (in order, with repeats) */
  known: string[];
  hatched: string[];
}

export interface KeepConfig extends CoreConfig {
  /** roster ids of the Loudlings this class has hatched before, so a new one can be called new */
  known?: string[];
}

/** Songs a tower sings in one wave, by its size. */
export const VOICE = [0, 2, 3, 5] as const;
export const KEEP = { eggCommon: GEMS.small, eggRare: GEMS.medium, eggLegend: GEMS.large, eggNew: 20, maxWave: 12, bigFrom: 4, manyBigFrom: 9, eggLooks: 6 };

/** Hushlings in wave n: two more than the wave's number, never more than twelve on the road. */
export const waveSize = (n: number) => Math.min(KEEP.maxWave, 2 + n);
/** From wave four every third Hushling is a big one that needs two songs; from wave nine every second one. */
export const isBig = (n: number, i: number) => (n >= KEEP.manyBigFrom ? i % 2 === 1 : n >= KEEP.bigFrom && i % 3 === 2);

export const padsFor = (crews: number) => (crews <= 1 ? 4 : crews === 2 ? 3 : 2);

export function start(cfg: KeepConfig): KeepState {
  const core = startCore(cfg);
  return {
    ...core, game: "keep", phase: "ready", padsPer: padsFor(core.crews.length), towers: [], choir: [], eggs: null, picked: null, hatch: null, wave: null,
    last: null, woken: 0, walked: 0, asleep: 0, known: (cfg.known ?? []).filter((id) => !!loudling(id)), hatched: [],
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

/** The place along the road of a crew's nth tower: the crews' towers alternate, so every crew guards the whole road. */
export const padOf = (crews: number, crew: number, nth: number) => nth * crews + crew;

function drawEggs(s: KeepState): Egg[] {
  const seen = new Set([...s.known, ...s.hatched]);
  const out: Egg[] = [];
  const looks = Array.from({ length: KEEP.eggLooks }, (_, i) => i);
  for (let i = 0; i < 3; i++) {
    const rarity = Number(weighted(s, { "1": RARITY_WEIGHT[1], "2": RARITY_WEIGHT[2], "3": RARITY_WEIGHT[3] })) as Rarity;
    const pool = LOUDLINGS.filter((m) => m.rarity === rarity && !out.some((e) => e.monster === m.id));
    // one the class has not met yet is twice as likely, so the collection keeps growing
    const weights: Record<string, number> = {};
    for (const m of pool.length ? pool : LOUDLINGS) weights[m.id] = seen.has(m.id) ? 1 : 2;
    const [look] = looks.splice(Math.floor(rand(s) * looks.length), 1);
    out.push({ look, monster: weighted(s, weights) });
  }
  return out;
}

/** Work out the wave for the towers as they stand: who sings to whom, and who gets past. */
export function makeWave(s: KeepState, n: number): Wave {
  const size = waveSize(n);
  const hush: Hushling[] = [];
  for (let i = 0; i < size; i++) {
    const look = LOUDLINGS[Math.floor(rand(s) * LOUDLINGS.length)].id;
    hush.push({ look, need: isBig(n, i) ? 2 : 1, by: null });
  }
  // every tower sings its songs at the first Hushling still asleep, from the start of the road to the keep
  const left = hush.map((h) => h.need as number);
  let at = 0;
  const sing = (songs: number, by: number) => {
    for (let k = 0; k < songs && at < hush.length; k++) {
      left[at]--;
      if (left[at] <= 0) { hush[at].by = by; at++; }
    }
  };
  s.towers.map((t, i) => ({ t, i })).sort((a, b) => a.t.pad - b.t.pad).forEach(({ t, i }) => sing(VOICE[t.level], i));
  sing(s.choir.length, -1);
  const woken = hush.filter((h) => h.by !== null).length;
  return { n, hush, woken, slipped: hush.length - woken };
}

function toWave(s: KeepState): KeepState {
  s.eggs = null; s.picked = null;
  s.wave = makeWave(s, s.gate);
  s.woken += s.wave.woken; s.walked += s.wave.hush.length; s.asleep += s.wave.slipped;
  s.phase = "wave";
  return s;
}

/** The shared card finished the question. */
export function answered(state: KeepState, d: Done): KeepState {
  if (state.phase !== "ask" || !state.current) return state;
  const s = copy(state);
  const t = s.current!;
  if (d.skipped) {
    // not asked, not scored: straight on, and the question is simply not counted
    s.last = null; s.hatch = null;
    return t.boss ? afterRoar(s) : afterWave(s);
  }
  s.last = score(s, d);
  s.hatch = null;
  if (t.boss) { s.phase = "roar"; return s; }
  if (s.last.ok && !s.last.together) {
    s.eggs = drawEggs(s);
    s.picked = null;
    s.phase = "eggs";
    return s;
  }
  return toWave(s);
}

/** The crew picked egg 0, 1 or 2: a Loudling hatches and takes its place. */
export function pick(state: KeepState, i: number): KeepState {
  if (state.phase !== "eggs" || !state.eggs || i < 0 || i >= state.eggs.length || !state.last) return state;
  const s = copy(state);
  const crew = s.crews[s.last!.crew];
  const m = loudling(s.eggs![i].monster)!;
  const isNew = !s.known.includes(m.id) && !s.hatched.includes(m.id);
  let gems = m.rarity === 3 ? KEEP.eggLegend : m.rarity === 2 ? KEEP.eggRare : KEEP.eggCommon;
  if (isNew) gems += KEEP.eggNew;
  // the retry's egg is worth half, like the retry itself
  if (s.last!.tryNo > 1) gems = Math.round(gems * GEMS.retry);
  crew.gems += gems; crew.fromChance += gems;
  s.hatched.push(m.id);

  const mine = s.towers.map((t, idx) => ({ t, idx })).filter((x) => x.t.crew === crew.id);
  const hatch: Hatch = { monster: m.id, rarity: m.rarity, isNew, crew: crew.id, tower: -1, grew: false, level: 1, gems };
  if (mine.length < s.padsPer) {
    s.towers.push({ crew: crew.id, pad: padOf(s.crews.length, crew.id, mine.length), monster: m.id, level: 1 });
    hatch.tower = s.towers.length - 1;
  } else {
    const small = mine.filter((x) => x.t.level < 3).sort((a, b) => a.t.level - b.t.level || a.t.pad - b.t.pad)[0];
    if (small) {
      small.t.level = (small.t.level + 1) as 2 | 3;
      hatch.tower = small.idx; hatch.grew = true; hatch.level = small.t.level;
    } else {
      s.choir.push({ crew: crew.id, monster: m.id });
    }
  }
  s.picked = i; s.hatch = hatch; s.phase = "hatched";
  return s;
}

/** The hatch has been seen: the wave comes. */
export function proceed(state: KeepState): KeepState {
  if (state.phase !== "hatched") return state;
  return toWave(copy(state));
}

function afterWave(s: KeepState): KeepState {
  s.wave = null; s.eggs = null; s.picked = null;
  const next = nextGate(s);
  s.phase = next === "end" ? "shout" : "ask";
  return s;
}

function afterRoar(s: KeepState): KeepState {
  s.phase = nextBoss(s) ? "ask" : "shout";
  return s;
}

/** The wave has been watched: the next crew's question, or the last round. */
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

/** One to three stars for the class: the part of the Hushlings the towers woke by themselves. */
export function stars(s: { woken: number; walked: number }): 1 | 2 | 3 {
  const share = s.walked > 0 ? s.woken / s.walked : 0;
  return share >= 0.85 ? 3 : share >= 0.55 ? 2 : 1;
}

/** Songs all the towers and the choir sing in one wave. */
export const voiceOf = (s: KeepState) => s.towers.reduce((n, t) => n + VOICE[t.level], 0) + s.choir.length;

export interface KeepSummary extends CoreSummary {
  game: "keep";
  stars: number;
  woken: number;
  walked: number;
  towers: { crew: number; monster: string; level: number }[];
  /** every Loudling hatched in this game (roster ids, in order): the class's collection grows by these */
  hatched: string[];
}

export function summary(s: KeepState): KeepSummary {
  return {
    ...coreSummary(s), game: "keep", stars: stars(s), woken: s.woken, walked: s.walked,
    towers: s.towers.map((t) => ({ crew: t.crew, monster: t.monster, level: t.level })), hatched: s.hatched.slice(),
  };
}

export { chanceShare, standings, memberOf, type Done, type Scored } from "./core";
export type { Plan, Question };
