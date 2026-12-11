/**
 * Speaking games: which task a child meets next, and what an answer does to their record (owner, 10 Dec 2026:
 * "stretch ... at their own level", "pushing the students ... to mastery").
 *
 * Two small, well-known pieces of arithmetic, no model:
 *
 *   - a SKILL number per child and class (0-100, the scale of bank.ts `level`), moved after every answer the way a
 *     chess rating moves: a right answer to a hard task lifts it a lot, to an easy one hardly at all. New tasks are
 *     picked a little below it, so a child gets about three in four right: hard enough to stretch, kind enough to
 *     keep going ("desirable difficulties", Bjork & Bjork 2011, as in quiz-level.ts).
 *   - a BOX per task (0-5, Leitner): a right answer moves a task up a box and further into the future (1, 2, 4, 8,
 *     16 days: the review quiz's 2/4/8 spacing, Cepeda et al. 2006); a miss sends it back to box 0, and it comes
 *     back in the same game and again next time until it is said right. Box 3 is "mastered".
 *
 * The numbers (start 35, step 6, target 0.75, the box days) are the school's starting choices, to be tuned from the
 * plays the games record. Pure; imports types only.
 */
import type { Rung, SpeakItem } from "./bank";
import type { SpeakKind } from "./hear";

export const START_SKILL = 35;
export const SKILL_STEP = 6;
export const TARGET = 0.75;
export const MASTERED_BOX = 3;
export const TOP_BOX = 5;
/** days until a task in box n is due again (index = the box it has just reached) */
export const BOX_DAYS = [0, 1, 2, 4, 8, 16];

export interface Mastery {
  box: number;
  tries: number;
  right: number;
  /** ISO time it is next due; a missed task is due at once */
  due: string;
}
export type MasteryMap = Record<string, Mastery | undefined>;

/** The chance a child at `skill` says a task of `level` right (a logistic curve, 25 points = ten to one). */
export function chance(skill: number, level: number): number {
  return 1 / (1 + Math.pow(10, (level - skill) / 25));
}

/** The skill number after one answer. */
export function nextSkill(skill: number, level: number, ok: boolean): number {
  const moved = skill + SKILL_STEP * ((ok ? 1 : 0) - chance(skill, level));
  return Math.max(5, Math.min(98, Math.round(moved * 10) / 10));
}

/** The task level a child should meet to be right about three times in four. */
export function aimLevel(skill: number): number {
  return skill - 25 * Math.log10(TARGET / (1 - TARGET));
}

/** A task's record after one answer at `now`. */
export function nextMastery(prev: Mastery | undefined, ok: boolean, now: Date): Mastery {
  const tries = (prev?.tries ?? 0) + 1;
  const right = (prev?.right ?? 0) + (ok ? 1 : 0);
  if (!ok) return { box: 0, tries, right, due: now.toISOString() };
  const box = Math.min(TOP_BOX, (prev?.box ?? 0) + 1);
  return { box, tries, right, due: new Date(now.getTime() + BOX_DAYS[box] * 86_400_000).toISOString() };
}

export const isMastered = (m: Mastery | undefined) => !!m && m.box >= MASTERED_BOX;
const isMissed = (m: Mastery | undefined) => !!m && m.box === 0 && m.tries > 0;
const isDue = (m: Mastery | undefined, now: Date) => !!m && m.tries > 0 && m.box > 0 && m.box < TOP_BOX && new Date(m.due).getTime() <= now.getTime();

/** A small seeded generator, so a round can be replayed in a test. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface PickOptions {
  count: number;
  skill: number;
  mastery: MasteryMap;
  now: Date;
  /** the unit the class is on: its tasks are three times as likely as an earlier unit's */
  focusUnit?: number | null;
  /** only these kinds (a game for non-readers plays name and echo; Speak Sprint leaves out the long talk) */
  kinds?: SpeakKind[];
  /** leave these out (already asked in this game) */
  skip?: Set<string>;
  seed?: number;
}

/**
 * A round of tasks: first the ones the child missed last time, then the ones that are due again, then new ones
 * near their level. Ordered as a ladder (warm up first, the hardest last), never three of one kind in a row.
 */
export function pickRound(bank: SpeakItem[], o: PickOptions): SpeakItem[] {
  const rnd = seeded(o.seed ?? 1);
  const pool = bank.filter((it) => (!o.kinds || o.kinds.includes(it.kind)) && !o.skip?.has(it.id));
  if (pool.length === 0 || o.count <= 0) return [];
  const chosen: SpeakItem[] = [];
  const taken = new Set<string>();
  const take = (it: SpeakItem) => { if (!taken.has(it.id) && chosen.length < o.count) { taken.add(it.id); chosen.push(it); } };
  const shuffled = <T,>(xs: T[]) => { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // 1. missed last time: at most a third of the round, so a bad day is not all repeats
  const missed = shuffled(pool.filter((it) => isMissed(o.mastery[it.id])));
  for (const it of missed.slice(0, Math.max(1, Math.floor(o.count / 3)))) take(it);
  // 2. due again (spaced), oldest first: at most another third
  const due = pool.filter((it) => isDue(o.mastery[it.id], o.now)).sort((a, b) => o.mastery[a.id]!.due.localeCompare(o.mastery[b.id]!.due));
  for (const it of due.slice(0, Math.max(1, Math.floor(o.count / 3)))) take(it);
  // 3. new (or long-rested) tasks, weighted towards the child's level and the class's current unit. Most are aimed
  //    at three-in-four right; every fourth and fifth reach higher, so each round ends on a stretch (the quiz's
  //    ladder: warm up, think, stretch). A kind with a thousand tasks (echo) must not crowd out one with fifty
  //    (fix), so a task's weight is shared among its kind.
  const aim = aimLevel(o.skill);
  const fresh = pool.filter((it) => !taken.has(it.id) && !o.mastery[it.id]?.tries);
  const rest = pool.filter((it) => !taken.has(it.id) && !!o.mastery[it.id]?.tries && !isMastered(o.mastery[it.id]) && isDue(o.mastery[it.id], o.now));
  const kindSize = new Map<SpeakKind, number>();
  for (const it of pool) kindSize.set(it.kind, (kindSize.get(it.kind) ?? 0) + 1);
  const weigh = (it: SpeakItem, reach: number) => {
    const near = Math.exp(-Math.pow((it.level - (aim + reach)) / 12, 2));
    const unit = o.focusUnit == null ? 1 : it.unit === o.focusUnit ? 3 : it.unit < o.focusUnit ? 1 : 0.15;
    return ((0.01 + near) * unit) / Math.pow(kindSize.get(it.kind) ?? 1, 0.8);
  };
  // No kind takes more than a third of a round while another kind is waiting.
  const cap = Math.max(2, Math.ceil(o.count / 3));
  const kindCount = (k: SpeakKind) => chosen.filter((c) => c.kind === k).length;
  for (const group of [fresh, rest]) {
    const left = [...group];
    let slot = 0;
    while (chosen.length < o.count && left.length) {
      const reach = REACH[slot++ % REACH.length];
      const open = left.filter((it) => kindCount(it.kind) < cap);
      const from = open.length ? open : left;
      const ws = from.map((it) => weigh(it, reach));
      const total = ws.reduce((s, x) => s + x, 0);
      let r = rnd() * total, k = 0;
      while (k < from.length - 1 && (r -= ws[k]) > 0) k++;
      take(from[k]);
      left.splice(left.indexOf(from[k]), 1);
    }
  }
  return ladderOrder(chosen);
}

/** How far above the aimed level each new task of a round reaches, in turn. */
const REACH = [0, 0, 18, 0, 36];

/** Warm up first, the hardest last; inside a rung the kinds take turns, so no kind comes three times running while another waits. */
export function ladderOrder(items: SpeakItem[]): SpeakItem[] {
  const out: SpeakItem[] = [];
  for (const rung of [1, 2, 3, 4] as Rung[]) {
    const byKind = new Map<SpeakKind, SpeakItem[]>();
    for (const it of items.filter((x) => x.rung === rung).sort((a, b) => a.level - b.level || a.id.localeCompare(b.id))) {
      byKind.set(it.kind, [...(byKind.get(it.kind) ?? []), it]);
    }
    const queues = [...byKind.values()].sort((a, b) => b.length - a.length);
    while (queues.some((q) => q.length)) {
      // the kind with the most left goes next, unless it has just gone twice
      queues.sort((a, b) => b.length - a.length);
      const lastTwo = out.slice(-2);
      const blocked = lastTwo.length === 2 && lastTwo[0].kind === lastTwo[1].kind ? lastTwo[0].kind : null;
      const q = queues.find((x) => x.length && x[0].kind !== blocked) ?? queues.find((x) => x.length)!;
      out.push(q.shift()!);
    }
  }
  return out;
}

/** Score inside a game (not class points): the rung sets the base, stars and the run of right answers multiply. */
export const RUNG_SCORE: Record<Rung, number> = { 1: 100, 2: 150, 3: 250, 4: 400 };

export function runMultiplier(run: number): number {
  return Math.min(2, 1 + Math.max(0, run - 1) * 0.1);
}

export function scoreFor(item: Pick<SpeakItem, "rung">, stars: number, run: number, secondsLeft = 0, secondsAllowed = 1): number {
  if (stars <= 0) return 0;
  const starBonus = stars >= 3 ? 1.5 : stars === 2 ? 1.25 : 1;
  const quick = 1 + 0.2 * Math.max(0, Math.min(1, secondsAllowed > 0 ? secondsLeft / secondsAllowed : 0));
  return Math.round((RUNG_SCORE[item.rung] * starBonus * runMultiplier(run) * quick) / 5) * 5;
}

export interface UnitProgress { unit: number; tasks: number; tried: number; mastered: number }

/** How much of each unit a child has said, and how much has stuck (box 3 and up): the map on the games home. */
export function unitProgress(bank: SpeakItem[], mastery: MasteryMap): UnitProgress[] {
  const by = new Map<number, UnitProgress>();
  for (const it of bank) {
    const p = by.get(it.unit) ?? { unit: it.unit, tasks: 0, tried: 0, mastered: 0 };
    p.tasks++;
    const m = mastery[it.id];
    if (m?.tries) p.tried++;
    if (isMastered(m)) p.mastered++;
    by.set(it.unit, p);
  }
  return [...by.values()].sort((a, b) => a.unit - b.unit);
}
