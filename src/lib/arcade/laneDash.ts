/**
 * Hushbreakers, Lane Dash: the three-lane runner (owner, 11 Dec 2026: a runner "with questions", on the same
 * question sets and the same teacher-only rules as every mode). An original game in the arcade's own city.
 *
 * How a turn goes: a rider of the crew whose turn it is meets a wall of silence and a question (QuestionGate, so
 * it is asked, judged and explained as in every mode). A right answer breaks the wall and EARNS the dash: a few
 * seconds of steering between three lanes through the waking street, picking up sparks. A miss holds the wall;
 * the question comes back later. Crews are ranked, never children.
 *
 * What the evidence report asked for, kept here:
 *   - the answer is what pays (crews.ts gemsFor); the dash's sparks are small beside it, and never more than
 *     three tenths of what the answer itself paid;
 *   - nothing is scored on speed: a dash lasts a fixed time, and a bump takes nothing away;
 *   - under ten (a gentle plan) the lanes hold no blocks at all;
 *   - a missed question returns a few turns later.
 *
 * Pure: the suite plays whole games with it (scripts/pgtest/arcade-dash.test.mjs).
 */
import { CREW_LOOKS, gemsFor } from "./crews";
import { shuffled } from "./judge";
import { answerKey, backNowIndex, pickBestIndex, pickDueIndex, separateAdjacentAnswers, spaceAnswers } from "./order";
import type { Plan } from "./levels";
import type { AnswerBy, GameAnswers, Question } from "./types";

/** `share`: a dash never pays more than this part of what its answer paid, however many sparks are picked up. */
export const DASH = { first: 12, retry: 8, together: 5, sparkGems: 2, share: 0.3, rowEvery: 0.5, lead: 1.5, backAfter: 3 };

export interface DashRider { id: string; name: string; turns: number; right: number }
export interface DashCrew { id: number; name: string; colour: string; riders: DashRider[]; next: number; gems: number; fromAnswers: number; fromSparks: number; streak: number }
export type Lane = 0 | 1 | 2;
export type Cell = "spark" | "block" | null;
/** One row across the three lanes, `at` seconds into the dash. */
export interface Row { at: number; cells: [Cell, Cell, Cell] }
export interface Course { seconds: number; rows: Row[]; sparks: number }
export type DashPhase = "ready" | "ask" | "dash" | "held" | "podium";

/** What QuestionGate hands back (GateResult), as far as the rules need it. */
export interface DashAnswer { ok: boolean; tryNo: number; together: boolean; by: AnswerBy; teacher: boolean; skipped: boolean }
export interface DashLog { q: string; rider: string; crew: number; ok: boolean; tryNo: number; by: AnswerBy; together: boolean; teacher: boolean; skipped: boolean; sparks: number }

export interface DashConfig { players: { id: string; name: string }[]; crews: number; questions: Question[]; plan: Plan; gates: number; answers: GameAnswers; seed: number }

export interface DashState {
  phase: DashPhase;
  plan: Plan;
  answers: GameAnswers;
  questions: Question[];
  crews: DashCrew[];
  /** the crew whose turn it is */
  turn: number;
  /** questions begun so far, and how many the game asks */
  asked: number;
  total: number;
  pool: string[];
  missed: { id: string; at: number }[];
  current: { q: Question; crew: number; rider: string } | null;
  /** the dash being run, with the gems its answer earned */
  dash: (Course & { answerGems: number }) | null;
  last: { ok: boolean; gems: number; sparks: number; sparkGems: number } | null;
  log: DashLog[];
  rs: number;
}

const copy = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
function rand(s: { rs: number }): number {
  s.rs = (s.rs + 0x6d2b79f5) >>> 0;
  let t = s.rs;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function start(cfg: DashConfig): DashState {
  const s: DashState = {
    phase: "ready", plan: cfg.plan, answers: cfg.answers, questions: cfg.questions, crews: [], turn: 0, asked: 0,
    total: Math.max(1, Math.min(Math.round(cfg.gates) || 12, 40, Math.max(1, cfg.questions.length))),
    pool: [], missed: [], current: null, dash: null, last: null, log: [], rs: (cfg.seed >>> 0) || 1,
  };
  // easy questions first, then harder; space matching answers across turns
  const order = shuffled(cfg.questions, () => rand(s));
  const poolItems: Question[] = [];
  let tailKey = "";
  for (const lv of [1, 2, 3]) {
    const spaced = spaceAnswers(order.filter((q) => q.level === lv), undefined, tailKey);
    poolItems.push(...spaced);
    for (let i = spaced.length - 1; i >= 0; i--) {
      const k = answerKey(spaced[i]);
      if (k) { tailKey = k; break; }
    }
  }
  const rest = order.filter((q) => ![1, 2, 3].includes(q.level));
  if (rest.length) poolItems.push(...spaceAnswers(rest, undefined, tailKey));
  s.pool = separateAdjacentAnswers(poolItems).map((q) => q.id);
  const n = Math.max(1, Math.min(4, Math.round(cfg.crews) || 2, Math.max(1, cfg.players.length)));
  for (let i = 0; i < n; i++) s.crews.push({ id: i, ...CREW_LOOKS[i], riders: [], next: 0, gems: 0, fromAnswers: 0, fromSparks: 0, streak: 0 });
  shuffled(cfg.players, () => rand(s)).forEach((p, i) => s.crews[i % n].riders.push({ id: p.id, name: p.name, turns: 0, right: 0 }));
  for (const c of s.crews) if (!c.riders.length) c.riders.push({ id: `crew-${c.id}`, name: c.name, turns: 0, right: 0 });
  return s;
}

export const riderOf = (s: DashState, id: string): DashRider | null => {
  for (const c of s.crews) for (const r of c.riders) if (r.id === id) return r;
  return null;
};

function pick(s: DashState): Question | null {
  const find = (id: string) => s.questions.find((q) => q.id === id) ?? null;
  const prevQ = s.current?.q ?? (s.log.length ? find(s.log[s.log.length - 1].q) : null);
  const lastKey = answerKey(prevQ);
  const back = backNowIndex(s.pool, find, lastKey, s.asked, s.total);
  if (back >= 0) return find(s.pool.splice(back, 1)[0]);
  const due = pickDueIndex(s.missed, find, lastKey, (m) => s.asked - m.at >= DASH.backAfter);
  if (due >= 0) return find(s.missed.splice(due, 1)[0].id);
  if (s.pool.length) {
    const idx = pickBestIndex(s.pool, find, lastKey, (_q, i) => i);
    return find(s.pool.splice(idx, 1)[0]);
  }
  if (s.missed.length) {
    const idx = pickDueIndex(s.missed, find, lastKey, () => true);
    return find(s.missed.splice(Math.max(0, idx), 1)[0].id);
  }
  return null;
}

function nextTurn(s: DashState): void {
  s.dash = null;
  if (s.asked >= s.total) { s.phase = "podium"; s.current = null; return; }
  const q = pick(s);
  if (!q) { s.phase = "podium"; s.current = null; return; }
  if (s.asked > 0) s.turn = (s.turn + 1) % s.crews.length;
  const crew = s.crews[s.turn];
  const rider = crew.riders[crew.next];
  crew.next = (crew.next + 1) % crew.riders.length;
  rider.turns++;
  s.asked++;
  s.current = { q, crew: crew.id, rider: rider.id };
  s.phase = "ask";
}

/** Ready -> the first question. */
export function begin(state: DashState): DashState {
  if (state.phase !== "ready") return state;
  const s = copy(state);
  nextTurn(s);
  return s;
}

/**
 * The lanes of one dash. Rows come every half second after a short lead. A lane holds a spark, a block or
 * nothing. The sparks lie in one line that moves one lane at a time and never has a block on it, so the course
 * can always be run clean and a row never blocks all three lanes. A gentle plan has no blocks.
 */
export function course(seconds: number, gentle: boolean, next: () => number): Course {
  const rows: Row[] = [];
  let sparks = 0;
  let lane = 1; // the line of sparks wanders one lane at a time, and no block is ever laid on it
  for (let at = DASH.lead; at <= seconds - 0.75; at += DASH.rowEvery) {
    const i = rows.length;
    const cells: [Cell, Cell, Cell] = [null, null, null];
    if (i > 0 && i % 4 === 0) {
      const step = next() < 0.5 ? -1 : 1;
      lane = lane + step < 0 || lane + step > 2 ? lane - step : lane + step;
    }
    if (!gentle && i % 3 === 2) {
      const others = [0, 1, 2].filter((l) => l !== lane);
      const blocked = next() < 0.35 ? others : [others[next() < 0.5 ? 0 : 1]];
      for (const l of blocked) cells[l] = "block";
    }
    cells[lane] = "spark";
    sparks++;
    rows.push({ at: Math.round(at * 100) / 100, cells });
  }
  return { seconds, rows, sparks };
}

/** The gate handed back a result: a right answer starts the dash, a miss holds the wall. */
export function answered(state: DashState, a: DashAnswer): DashState {
  if (state.phase !== "ask" || !state.current) return state;
  const s = copy(state);
  const t = s.current!;
  const crew = s.crews[t.crew];
  const rider = riderOf(s, t.rider)!;
  const entry: DashLog = { q: t.q.id, rider: rider.id, crew: crew.id, ok: a.ok, tryNo: a.tryNo, by: a.by, together: a.together, teacher: a.teacher, skipped: a.skipped, sparks: 0 };
  s.log.push(entry);
  if (!a.ok) {
    crew.streak = 0;
    if (!a.skipped) s.missed.push({ id: t.q.id, at: s.asked });
    s.last = { ok: false, gems: 0, sparks: 0, sparkGems: 0 };
    s.phase = "held";
    return s;
  }
  const gems = gemsFor(t.q, a, crew.streak);
  if (a.tryNo === 1 && !a.together) { crew.streak++; rider.right++; } else crew.streak = 0;
  crew.gems += gems; crew.fromAnswers += gems;
  const seconds = a.together ? DASH.together : a.tryNo > 1 ? DASH.retry : DASH.first;
  s.dash = { ...course(seconds, s.plan.gentle, () => rand(s)), answerGems: gems };
  s.last = { ok: true, gems, sparks: 0, sparkGems: 0 };
  s.phase = "dash";
  return s;
}

/** The dash is over: `sparks` picked up (never more than the course held). On to the next crew. */
export function dashed(state: DashState, sparks: number): DashState {
  if (state.phase !== "dash" || !state.dash || !state.current) return state;
  const s = copy(state);
  const got = Math.max(0, Math.min(Math.round(sparks) || 0, s.dash!.sparks));
  const worth = Math.min(got * DASH.sparkGems, Math.round(s.dash!.answerGems * DASH.share));
  const crew = s.crews[s.current!.crew];
  crew.gems += worth; crew.fromSparks += worth;
  s.log[s.log.length - 1].sparks = got;
  s.last = { ok: true, gems: s.dash!.answerGems, sparks: got, sparkGems: worth };
  nextTurn(s);
  return s;
}

/** After a held wall: on to the next crew. */
export function released(state: DashState): DashState {
  if (state.phase !== "held") return state;
  const s = copy(state);
  nextTurn(s);
  return s;
}

export interface DashStanding { crew: DashCrew; place: number }
/** Crews by gems; equal gems share a place. */
export function standings(s: DashState): DashStanding[] {
  const sorted = [...s.crews].sort((a, b) => b.gems - a.gems || a.id - b.id);
  return sorted.map((crew) => ({ crew, place: 1 + sorted.filter((c) => c.gems > crew.gems).length }));
}

/** The share of all gems that came from sparks, not answers. */
export function sparkShare(s: DashState): number {
  const all = s.crews.reduce((n, c) => n + c.gems, 0);
  return all ? s.crews.reduce((n, c) => n + c.fromSparks, 0) / all : 0;
}

export interface DashSummary {
  mode: "lane_dash";
  band: number;
  asked: number;
  right: number;
  sparkShare: number;
  crews: { name: string; gems: number; riders: string[] }[];
  riders: { id: string; turns: number; right: number }[];
  answers: DashLog[];
}

/** What is kept of a finished game: crews and gems, and each answer; no ranking of children. */
export function summary(s: DashState): DashSummary {
  return {
    mode: "lane_dash", band: s.plan.band, asked: s.log.length, right: s.log.filter((l) => l.ok && l.tryNo === 1 && !l.together).length,
    sparkShare: Math.round(sparkShare(s) * 100) / 100,
    crews: s.crews.map((c) => ({ name: c.name, gems: c.gems, riders: c.riders.map((r) => r.id) })),
    riders: s.crews.flatMap((c) => c.riders.filter((r) => !r.id.startsWith("crew-")).map((r) => ({ id: r.id, turns: r.turns, right: r.right }))),
    answers: s.log,
  };
}
