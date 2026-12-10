/**
 * Speaking games: the rules of the two home games, as plain arithmetic the screens and the suite share.
 *
 *   Speak Sprint    90 seconds on the clock (it runs only while the microphone is open or a phrase is being
 *                   remembered, never while the screen reads a task aloud or shows what was missed). Short tasks only. A run of right answers multiplies the score.
 *   Treasure Talk   ten tasks, no clock. A right answer opens one of three chests. A missed task comes back
 *                   later in the same game (twice at most), and coins buy a second go.
 *
 * Nothing here listens or draws. Pure; imports the bank's and the ladder's types and sums only.
 */
import type { SpeakItem } from "./bank";
import { judge, type Heard, type SpeakKind, type Task, type Verdict } from "./hear";
import { scoreFor, seeded } from "./ladder";
import type { SpeakAnswer } from "./api";

export const SPRINT_SECONDS = 90;
/** Speak Sprint leaves out the long answers: a sprint is many short things said, not one long one. */
export const SPRINT_KINDS: SpeakKind[] = ["name", "echo", "recall", "fix", "join", "use"];
export const SPRINT_BATCH = 12;
export const SPRINT_COINS = 10;

export const TREASURE_TASKS = 10;
/** a missed task returns at most this many times in one game */
export const TREASURE_RETURNS = 2;
export const POWER_PRICE = 20;

/** What hear.ts needs to judge an item. */
export function taskOf(item: SpeakItem): Task {
  return { kind: item.kind, say: item.say ?? null, accept: item.accept ?? null, must: item.must ?? null, minWords: item.minWords ?? null, show: item.show };
}

/** Words the ear may listen out for. Never for a fix or a join: the engine must not be pulled to the right answer. */
export function phrasesFor(item: SpeakItem): string[] {
  if (item.kind === "name") return [item.say ?? "", ...(item.accept ?? [])].filter(Boolean);
  if (item.kind === "use") return item.must ?? [];
  return [];
}

/** May the listening stop early with these words? Only where the wanted words are known and already said. */
export function enoughFor(item: SpeakItem, text: string): boolean {
  if (item.kind !== "name" && item.kind !== "fix" && item.kind !== "join") return false;
  return judge(taskOf(item), { text }).ok;
}

/** How long a phrase stays on screen before it is hidden and asked from memory. */
export function lookSeconds(item: SpeakItem): number {
  const n = (item.say ?? item.show).trim().split(/\s+/).length;
  return Math.min(6, Math.max(2.5, 1.2 + n * 0.45));
}

/** What the screen reads aloud for a class still learning to read (level.ts readsAloud), or null for nothing. */
export function readAloudText(item: SpeakItem): string | null {
  if (item.kind === "name" || item.kind === "echo" || item.kind === "recall" || item.kind === "answer" || item.kind === "talk") return item.show;
  if (item.kind === "use") return item.show;
  return null; // a fix or a join read aloud would give the task's two halves the same voice as its answer
}

/** The right words, for showing and for the "Hear it" power-up; null for an open task. */
export function modelAnswer(item: SpeakItem): string | null {
  return item.say ?? null;
}

// ------------------------------------------------------------------ the log of one game

export interface GameLog {
  answers: SpeakAnswer[];
  score: number;
  coins: number;
  /** right answers in a row, now */
  run: number;
  bestRun: number;
  rights: number;
  /** highest number of stars on any answer, for the end screen */
  stars: number;
}

export const emptyLog = (): GameLog => ({ answers: [], score: 0, coins: 0, run: 0, bestRun: 0, rights: 0, stars: 0 });

export interface AnswerOptions {
  /** Speak Sprint: seconds left of the task's own time, for the quick-answer bonus */
  secondsLeft?: number;
  /** Treasure Talk has no run multiplier */
  runCounts?: boolean;
  /** coins this answer brings by itself (Speak Sprint); Treasure Talk pays through the chest */
  coins?: number;
}

/** A game's log after one more spoken answer. */
export function logAnswer(log: GameLog, item: SpeakItem, verdict: Verdict, o: AnswerOptions = {}): GameLog {
  const run = verdict.ok ? log.run + 1 : 0;
  const gained = verdict.ok ? scoreFor(item, verdict.stars, o.runCounts === false ? 1 : run, o.secondsLeft ?? 0, item.seconds) : 0;
  return {
    answers: [...log.answers, { id: item.id, level: item.level, ok: verdict.ok, stars: verdict.stars }],
    score: log.score + gained,
    coins: log.coins + (verdict.ok ? o.coins ?? 0 : 0),
    run,
    bestRun: Math.max(log.bestRun, run),
    rights: log.rights + (verdict.ok ? 1 : 0),
    stars: log.stars + verdict.stars,
  };
}

/** Coins a right answer brings in Speak Sprint: a little more from the third in a row on. */
export function sprintCoins(run: number): number {
  return SPRINT_COINS + (run >= 3 ? 5 : 0);
}

// ------------------------------------------------------------------ Treasure Talk's chests

const CHEST_VALUES = [10, 15, 20, 25, 30, 40, 60];

/**
 * Three chests for one right answer. A better-said answer (more stars) draws from richer chests, so saying it
 * well is worth more than saying it; one chest in a hand is always clearly the best. Seeded, so a test can open
 * the same hand twice. No chest is ever empty: a child who said it right is never punished by luck.
 */
export function chestHand(stars: number, seed: number): [number, number, number] {
  const rnd = seeded(seed);
  const lift = Math.max(0, Math.min(2, stars - 1));
  const draw = () => CHEST_VALUES[Math.min(CHEST_VALUES.length - 1, Math.floor(rnd() * 4) + lift)];
  const hand: number[] = [draw(), draw(), CHEST_VALUES[Math.min(CHEST_VALUES.length - 1, 3 + lift + Math.floor(rnd() * 2))]];
  for (let i = hand.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [hand[i], hand[j]] = [hand[j], hand[i]]; }
  return hand as [number, number, number];
}

/** Treasure Talk's queue after an answer: a missed task goes to the back, at most TREASURE_RETURNS times. */
export function treasureQueue(queue: SpeakItem[], item: SpeakItem, ok: boolean, returnsSoFar: number): SpeakItem[] {
  const rest = queue.filter((q) => q !== item);
  return !ok && returnsSoFar < TREASURE_RETURNS ? [...rest, item] : rest;
}

/** Judge what was heard for an item (the one call the screens make). */
export function judgeItem(item: SpeakItem, heard: Heard): Verdict {
  return judge(taskOf(item), heard);
}

/** How much of the home day is left, in whole minutes (never negative). */
export function minutesLeft(secondsToday: number, secondsADay: number): number {
  return Math.max(0, Math.ceil((secondsADay - secondsToday) / 60));
}

/** How far back a bank reaches from the unit in play: the review quiz's spacing (1, 2, 4, 8 units ago). */
export const LOOK_BACK = [0, 1, 2, 4, 8];

/** The unit numbers a bank is built from: the one in play, then 1, 2, 4 and 8 before it (those that exist). */
export function unitsInPlay(all: number[], focus: number): number[] {
  const sorted = [...all].sort((a, b) => a - b);
  const at = sorted.indexOf(focus);
  if (at < 0) return [];
  return LOOK_BACK.map((back) => sorted[at - back]).filter((u): u is number => u !== undefined);
}

// ------------------------------------------------------------------ game feel (11 Dec 2026)
// The moments that make a child want one more go: a run that is celebrated as it grows, seconds won back on the
// Sprint clock, a golden chest for a run in Treasure Talk, and a speaker rank that only ever grows. All of it is
// screen-side; every sum that matters (class points, coins, caps) is still the database's.

/** Runs worth a cheer: 3, 5, 8 and 12 in a row, then every 5 after that. */
export function isRunMilestone(run: number): boolean {
  return run === 3 || run === 5 || run === 8 || run === 12 || (run > 12 && (run - 12) % 5 === 0);
}

/** Speak Sprint: seconds won back on the clock at every 5 right in a row. */
export const SPRINT_BONUS_EVERY = 5;
export const SPRINT_BONUS_SECONDS = 5;
/** the clock never shows more than this, whatever the bonus */
export const SPRINT_MAX_SECONDS = 120;

export function sprintBonus(run: number): number {
  return run > 0 && run % SPRINT_BONUS_EVERY === 0 ? SPRINT_BONUS_SECONDS : 0;
}

/** Treasure Talk: from 3 right in a row, each right answer's hand holds a golden chest. */
export const GOLDEN_RUN = 3;
/** a golden chest holds the most one right answer may bring (the database's coins_per_right, 60) */
export const GOLDEN_COINS = 60;

/** The hand with its richest chest made golden, and where it is; the other two chests are left as they were. */
export function goldenHand(hand: [number, number, number]): { hand: [number, number, number]; golden: number } {
  const golden = hand.indexOf(Math.max(...hand));
  const next = [...hand] as [number, number, number];
  next[golden] = GOLDEN_COINS;
  return { hand: next, golden };
}

/**
 * A child's speaker rank, from everything they have ever said right (never from a score, and never compared with
 * a classmate). It only grows: a hard day can never take a rank away.
 */
export const RANKS: { from: number; key: string }[] = [
  { from: 0, key: "rank.0" },
  { from: 10, key: "rank.1" },
  { from: 30, key: "rank.2" },
  { from: 60, key: "rank.3" },
  { from: 100, key: "rank.4" },
  { from: 160, key: "rank.5" },
  { from: 250, key: "rank.6" },
  { from: 400, key: "rank.7" },
  { from: 600, key: "rank.8" },
  { from: 1000, key: "rank.9" },
];

export interface Rank { index: number; key: string; nextKey: string | null; toNext: number; share: number }

export function speakerRank(saidRight: number): Rank {
  const n = Math.max(0, Math.floor(saidRight));
  let index = 0;
  for (let i = 0; i < RANKS.length; i++) if (n >= RANKS[i].from) index = i;
  const here = RANKS[index], next = RANKS[index + 1] ?? null;
  return {
    index,
    key: here.key,
    nextKey: next?.key ?? null,
    toNext: next ? next.from - n : 0,
    share: next ? (n - here.from) / (next.from - here.from) : 1,
  };
}

/** A near miss worth naming on the end screen: within this share of the child's own best, and not past it. */
export function nearBest(score: number, best: number): number | null {
  if (best <= 0 || score >= best) return null;
  return score >= best * 0.7 ? best - score : null;
}
