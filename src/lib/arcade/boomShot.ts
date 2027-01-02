/**
 * Hushbreakers, Boom Shot: the launcher's rules (owner, 11 Dec 2026: "an angry bird version that also takes my
 * questions"). Pure: no screen, no clock, no physics; boomSim.ts flies the boom and the screen tells these rules
 * how many cages are broken when a shot comes to rest.
 *
 * A turn: the crew's rider rides up to a wall of silence; the wall is a question (QuestionGate, as in every mode).
 * A right answer breaks the wall and loads the crew's horn: two booms for a right first answer, one after a second
 * try or "say it together". The child aims and fires at a fort where the Hush has caged three of the city's bells.
 * A miss holds the wall: no boom, and the question comes back later.
 *
 * What the evidence report asked of every mode, held here:
 *   - the answer pays (crews.ts, one price in every mode); bells are an extra, never more than `BOOM.share` of what
 *     the answer paid, however well the child shoots;
 *   - nothing is scored on speed: there is no clock on the aim;
 *   - a shot that frees nothing takes nothing away; under ten the fort is nearer, the boom bigger and the horn
 *     already points at a cage;
 *   - crews are ranked, never children, and no crew is paid double for being behind (research review, 11 Dec 2026);
 *   - a missed question comes back later.
 */
import { CREW_LOOKS, gemsFor } from "./crews";
import { shuffled } from "./judge";
import { answerKey, backNowIndex, pickBestIndex, pickDueIndex, separateAdjacentAnswers, spaceAnswers } from "./order";
import type { Plan } from "./levels";
import type { AnswerBy, GameAnswers, Question } from "./types";

/** `share`: bells never pay more than this part of what their answer paid. `layouts`: shapes of fort (boomSim). */
export const BOOM = { first: 2, retry: 1, together: 1, bellGems: 10, share: 0.3, bells: 3, backAfter: 3, layouts: 4, gentleLayouts: [0, 1, 3] };

export interface BoomRider { id: string; name: string; turns: number; right: number }
export interface BoomCrew { id: number; name: string; colour: string; riders: BoomRider[]; next: number; gems: number; fromAnswers: number; fromBells: number; streak: number; bells: number }
export type BoomPhase = "ready" | "ask" | "aim" | "held" | "podium";

/** What QuestionGate hands back (GateResult), as far as the rules need it. */
export interface BoomAnswer { ok: boolean; tryNo: number; together: boolean; by: AnswerBy; teacher: boolean; skipped: boolean }
export interface BoomLog { q: string; rider: string; crew: number; ok: boolean; tryNo: number; by: AnswerBy; together: boolean; teacher: boolean; skipped: boolean; booms: number; bells: number }

export interface BoomConfig { players: { id: string; name: string }[]; crews: number; questions: Question[]; plan: Plan; gates: number; answers: GameAnswers; seed: number }

/** The fort in front of the horn this turn: its shape, the booms loaded and fired, the bells free so far. */
export interface BoomTurn { layout: number; gentle: boolean; booms: number; fired: number; bells: number; answerGems: number }

export interface BoomState {
  phase: BoomPhase;
  plan: Plan;
  answers: GameAnswers;
  questions: Question[];
  crews: BoomCrew[];
  turn: number;
  asked: number;
  total: number;
  pool: string[];
  missed: { id: string; at: number }[];
  current: { q: Question; crew: number; rider: string } | null;
  shot: BoomTurn | null;
  last: { ok: boolean; gems: number; bells: number; bellGems: number } | null;
  log: BoomLog[];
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

export function start(cfg: BoomConfig): BoomState {
  const s: BoomState = {
    phase: "ready", plan: cfg.plan, answers: cfg.answers, questions: cfg.questions, crews: [], turn: 0, asked: 0,
    total: Math.max(1, Math.min(Math.round(cfg.gates) || 12, 40, Math.max(1, cfg.questions.length))),
    pool: [], missed: [], current: null, shot: null, last: null, log: [], rs: (cfg.seed >>> 0) || 1,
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
  for (let i = 0; i < n; i++) s.crews.push({ id: i, ...CREW_LOOKS[i], riders: [], next: 0, gems: 0, fromAnswers: 0, fromBells: 0, streak: 0, bells: 0 });
  shuffled(cfg.players, () => rand(s)).forEach((p, i) => s.crews[i % n].riders.push({ id: p.id, name: p.name, turns: 0, right: 0 }));
  for (const c of s.crews) if (!c.riders.length) c.riders.push({ id: `crew-${c.id}`, name: c.name, turns: 0, right: 0 });
  return s;
}

export const riderOf = (s: BoomState, id: string): BoomRider | null => {
  for (const c of s.crews) for (const r of c.riders) if (r.id === id) return r;
  return null;
};

function pick(s: BoomState): Question | null {
  const find = (id: string) => s.questions.find((q) => q.id === id) ?? null;
  const prevQ = s.current?.q ?? (s.log.length ? find(s.log[s.log.length - 1].q) : null);
  const lastKey = answerKey(prevQ);
  const back = backNowIndex(s.pool, find, lastKey, s.asked, s.total);
  if (back >= 0) return find(s.pool.splice(back, 1)[0]);
  const due = pickDueIndex(s.missed, find, lastKey, (m) => s.asked - m.at >= BOOM.backAfter);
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

function nextTurn(s: BoomState): void {
  s.shot = null;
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
export function begin(state: BoomState): BoomState {
  if (state.phase !== "ready") return state;
  const s = copy(state);
  nextTurn(s);
  return s;
}

/** The gate handed back a result: a right answer loads the horn, a miss holds the wall. */
export function answered(state: BoomState, a: BoomAnswer): BoomState {
  if (state.phase !== "ask" || !state.current) return state;
  const s = copy(state);
  const t = s.current!;
  const crew = s.crews[t.crew];
  const rider = riderOf(s, t.rider)!;
  s.log.push({ q: t.q.id, rider: rider.id, crew: crew.id, ok: a.ok, tryNo: a.tryNo, by: a.by, together: a.together, teacher: a.teacher, skipped: a.skipped, booms: 0, bells: 0 });
  if (!a.ok) {
    crew.streak = 0;
    if (!a.skipped) s.missed.push({ id: t.q.id, at: s.asked });
    s.last = { ok: false, gems: 0, bells: 0, bellGems: 0 };
    s.phase = "held";
    return s;
  }
  const gems = gemsFor(t.q, a, crew.streak);
  if (a.tryNo === 1 && !a.together) { crew.streak++; rider.right++; } else crew.streak = 0;
  crew.gems += gems; crew.fromAnswers += gems;
  const gentle = s.plan.gentle;
  const shapes = gentle ? BOOM.gentleLayouts : Array.from({ length: BOOM.layouts }, (_, i) => i);
  s.shot = {
    layout: shapes[Math.floor(rand(s) * shapes.length)], gentle,
    booms: a.together ? BOOM.together : a.tryNo > 1 ? BOOM.retry : BOOM.first,
    fired: 0, bells: 0, answerGems: gems,
  };
  s.last = { ok: true, gems, bells: 0, bellGems: 0 };
  s.phase = "aim";
  return s;
}

/** What the bells of a turn are worth: capped by the answer. */
export const bellsWorth = (t: Pick<BoomTurn, "answerGems">, bells: number): number =>
  Math.min(Math.max(0, bells) * BOOM.bellGems, Math.round(t.answerGems * BOOM.share));

/** True when the turn has no boom left to fire, or no bell left to free. */
export const turnOver = (t: BoomTurn): boolean => t.fired >= t.booms || t.bells >= BOOM.bells;

/**
 * A boom has come to rest: `bells` are free in this fort now (it never goes down). The turn goes on while a boom
 * and a caged bell are left; otherwise the bells are paid and the next crew rides up.
 */
export function landed(state: BoomState, bells: number): BoomState {
  if (state.phase !== "aim" || !state.shot || !state.current) return state;
  const s = copy(state);
  const t = s.shot!;
  t.fired++;
  t.bells = Math.max(t.bells, Math.min(BOOM.bells, Math.max(0, Math.round(bells) || 0)));
  const entry = s.log[s.log.length - 1];
  entry.booms = t.fired; entry.bells = t.bells;
  if (!turnOver(t)) return s;
  const worth = bellsWorth(t, t.bells);
  const crew = s.crews[s.current!.crew];
  crew.gems += worth; crew.fromBells += worth; crew.bells += t.bells;
  s.last = { ok: true, gems: t.answerGems, bells: t.bells, bellGems: worth };
  nextTurn(s);
  return s;
}

/** After a held wall: on to the next crew. */
export function released(state: BoomState): BoomState {
  if (state.phase !== "held") return state;
  const s = copy(state);
  nextTurn(s);
  return s;
}

export interface BoomStanding { crew: BoomCrew; place: number }
/** Crews by gems; equal gems share a place. */
export function standings(s: BoomState): BoomStanding[] {
  const sorted = [...s.crews].sort((a, b) => b.gems - a.gems || a.id - b.id);
  return sorted.map((crew) => ({ crew, place: 1 + sorted.filter((c) => c.gems > crew.gems).length }));
}

/** The share of all gems that came from bells, not answers. */
export function bellShare(s: BoomState): number {
  const all = s.crews.reduce((n, c) => n + c.gems, 0);
  return all ? s.crews.reduce((n, c) => n + c.fromBells, 0) / all : 0;
}

export interface BoomSummary {
  mode: "boom_shot";
  band: number;
  asked: number;
  right: number;
  bells: number;
  bellShare: number;
  crews: { name: string; gems: number; riders: string[] }[];
  riders: { id: string; turns: number; right: number }[];
  answers: BoomLog[];
}

/** What is kept of a finished game: crews and gems, and each answer; no ranking of children. */
export function summary(s: BoomState): BoomSummary {
  return {
    mode: "boom_shot", band: s.plan.band, asked: s.log.length, right: s.log.filter((l) => l.ok && l.tryNo === 1 && !l.together).length,
    bells: s.crews.reduce((n, c) => n + c.bells, 0),
    bellShare: Math.round(bellShare(s) * 100) / 100,
    crews: s.crews.map((c) => ({ name: c.name, gems: c.gems, riders: c.riders.map((r) => r.id) })),
    riders: s.crews.flatMap((c) => c.riders.filter((r) => !r.id.startsWith("crew-")).map((r) => ({ id: r.id, turns: r.turns, right: r.right }))),
    answers: s.log,
  };
}
