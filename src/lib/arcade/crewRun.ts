/**
 * Hushbreakers, Crew Run: the rules of the class-screen game, with no screen in them (owner, 11 Dec 2026).
 *
 * The class is split into crews. Crews take turns at a GATE: the game names the next rider of the crew whose turn
 * it is, and shows one of the teacher's questions. A right answer breaks the gate and earns gems; the crew then
 * picks one of three mystery crates. A miss gets a hint and one more try (for half the gems); a second miss either
 * becomes "say it together" (the younger bands: the gate opens for a few gems) or the gate holds and the question
 * comes back later. After the last gate every crew fights the Hush together: each right answer is a hit, and the
 * crew in last place hits for double. The game ends with the whole class shouting the city awake.
 *
 * What the evidence report asked of these rules (levels.ts names it): accuracy is scored, never speed; chance
 * follows effort (a crate only after a right answer) and stays small beside the answers (`crateShare` is there to
 * check it); nobody is ranked alone (crews only); the answering child rotates and a crew is paid when every rider
 * has had a turn; a missed question returns after at least three others; each rider's next question follows their
 * own form (harder after two right in a row, easier after a miss).
 *
 * The state is plain data and every function returns a new one, so the screen, the tests and a saved game all read
 * the same thing. Randomness comes from the seed alone.
 */
import { frameOf, shuffled, wayFor, type Way } from "./judge";
import type { Plan } from "./levels";
import type { AnswerBy, GameAnswers, Question } from "./types";

export interface RiderIn { id: string; name: string }

export interface Rider {
  id: string;
  name: string;
  /** turns taken */
  turns: number;
  /** questions answered right (first or second try) */
  right: number;
  /** right answers in a row */
  run: number;
  /** the level of question this rider gets next: 1 easy, 2 medium, 3 hard */
  form: 1 | 2 | 3;
}

export interface Crew {
  id: number;
  name: string;
  colour: string;
  riders: Rider[];
  /** index of the rider who answers next */
  next: number;
  gems: number;
  fromAnswers: number;
  fromCrates: number;
  streak: number;
  shield: boolean;
  /** the "every rider has had a turn" bonus was paid */
  fullCrew: boolean;
}

export type CrateKind = "gems_s" | "gems_m" | "gems_l" | "double" | "jackpot" | "shield" | "steal" | "swap" | "trap";

export interface Prize {
  kind: CrateKind;
  /** gems the picking crew gained (negative for a trap) */
  amount: number;
  /** the other crew it touched, if any */
  other: number | null;
  /** the other crew's shield stopped it */
  blocked: boolean;
  /** what the screen says */
  text: string;
}

export type Phase = "ready" | "ride" | "gate" | "echo" | "crate" | "prize" | "shout" | "podium";

export interface Turn {
  gate: number;
  crew: number;
  rider: string;
  q: Question;
  way: Way;
  tryNo: number;
  /** the clock for this try, or null */
  seconds: number | null;
  /** the help under the question after a miss */
  frame: string | null;
  /** tap options no longer offered (one wrong one goes after a miss) */
  struck: string[];
  /** part of the fight with the Hush */
  boss: boolean;
  /** "say it together": the answer is on screen and any answer opens the gate */
  together: boolean;
}

export interface Outcome {
  ok: boolean;
  gems: number;
  tryNo: number;
  together: boolean;
  /** the gate held: the question will come back */
  held: boolean;
  /** the full-crew bonus was paid with this answer */
  fullCrew: boolean;
  crew: number;
  rider: string;
}

export interface AnswerLog { q: string; rider: string; crew: number; ok: boolean; tryNo: number; by: AnswerBy; together: boolean; boss: boolean; teacher: boolean }

export interface Config {
  players: RiderIn[];
  crews: number;
  questions: Question[];
  plan: Plan;
  gates: number;
  answers: GameAnswers;
  /** a working microphone was opened for this game */
  mic: boolean;
  seed: number;
}

export interface RunState {
  phase: Phase;
  plan: Plan;
  answers: GameAnswers;
  mic: boolean;
  questions: Question[];
  crews: Crew[];
  /** the crew whose turn is next */
  turn: number;
  gate: number;
  gates: number;
  /** questions not asked yet, in sheet order */
  pool: string[];
  /** questions whose gate held, with the gate they were missed at */
  missed: { id: string; at: number }[];
  current: Turn | null;
  last: Outcome | null;
  crates: CrateKind[] | null;
  picked: number | null;
  prize: Prize | null;
  /** crates that take (steal, swap, trap) still allowed in this game */
  sharpLeft: number;
  boss: { hp: number; max: number; tries: number; maxTries: number } | null;
  log: AnswerLog[];
  /** the random number state */
  rs: number;
}

export const CREW_LOOKS: { name: string; colour: string }[] = [
  { name: "Tigers", colour: "#39e6ff" },
  { name: "Dragons", colour: "#ff4fd8" },
  { name: "Comets", colour: "#ffd166" },
  { name: "Foxes", colour: "#7cff6b" },
];

export const GEMS = { perLevel: 100, streak: 10, streakCap: 5, retry: 0.5, together: 25, bossHit: 150, fullCrew: 100, small: 30, medium: 50, large: 80, jackpot: 150 };
export const SHOUT = "Wake up, Echo City!";

const copy = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

function rand(s: RunState): number {
  let a = s.rs | 0; a = (a + 0x6d2b79f5) | 0; s.rs = a;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function start(cfg: Config): RunState {
  const s: RunState = {
    phase: "ready", plan: cfg.plan, answers: cfg.answers, mic: cfg.mic, questions: cfg.questions, crews: [], turn: 0, gate: 0,
    gates: Math.max(1, Math.min(Math.round(cfg.gates) || 12, 40, Math.max(1, cfg.questions.length))),
    pool: cfg.questions.map((q) => q.id), missed: [], current: null, last: null, crates: null, picked: null, prize: null,
    sharpLeft: cfg.plan.gentle ? 0 : 2, boss: null, log: [], rs: (cfg.seed >>> 0) || 1,
  };
  const n = Math.max(1, Math.min(4, Math.round(cfg.crews) || 2, Math.max(1, cfg.players.length)));
  const order = shuffled(cfg.players, () => rand(s));
  for (let i = 0; i < n; i++) {
    s.crews.push({ id: i, ...CREW_LOOKS[i], riders: [], next: 0, gems: 0, fromAnswers: 0, fromCrates: 0, streak: 0, shield: false, fullCrew: false });
  }
  order.forEach((p, i) => s.crews[i % n].riders.push({ id: p.id, name: p.name, turns: 0, right: 0, run: 0, form: 2 }));
  // nobody on the list (the teacher trying it alone): each crew answers as itself
  for (const c of s.crews) if (!c.riders.length) c.riders.push({ id: `crew-${c.id}`, name: c.name, turns: 0, right: 0, run: 0, form: 2 });
  return s;
}

export const riderOf = (s: RunState, id: string): Rider | null => {
  for (const c of s.crews) for (const r of c.riders) if (r.id === id) return r;
  return null;
};
const question = (s: RunState, id: string) => s.questions.find((q) => q.id === id) ?? null;

/** The next question for this rider: a missed one whose turn has come back, else the unused one nearest their form. */
function pickQuestion(s: RunState, form: number, boss: boolean): Question | null {
  const due = s.missed.findIndex((m) => boss || s.gate - m.at >= 4);
  if (due >= 0 && (boss || s.pool.length === 0 || s.gate % 4 === 0)) {
    const [m] = s.missed.splice(due, 1);
    return question(s, m.id);
  }
  if (s.pool.length) {
    let best = 0, gap = 9;
    s.pool.forEach((id, i) => { const g = Math.abs((question(s, id)?.level ?? 2) - form); if (g < gap) { gap = g; best = i; } });
    const [id] = s.pool.splice(best, 1);
    return question(s, id);
  }
  if (s.missed.length) { const [m] = s.missed.splice(0, 1); return question(s, m.id); }
  if (boss && s.questions.length) {
    // every question has been asked and answered: the fight is a review, of the ones missed most first
    const wrong = new Map<string, number>();
    for (const l of s.log) if (!l.ok) wrong.set(l.q, (wrong.get(l.q) ?? 0) + 1);
    const asked = new Set(s.log.filter((l) => l.boss).map((l) => l.q));
    const fresh = s.questions.filter((q) => !asked.has(q.id) && q.type !== "talk");
    const from = fresh.length ? fresh : s.questions;
    const top = from.slice().sort((a, b) => (wrong.get(b.id) ?? 0) - (wrong.get(a.id) ?? 0));
    const ties = top.filter((q) => (wrong.get(q.id) ?? 0) === (wrong.get(top[0].id) ?? 0));
    return ties[Math.floor(rand(s) * ties.length)];
  }
  return null;
}

function secondsFor(s: RunState, q: Question, way: Way): number | null {
  if (q.type === "act") return null;
  if (q.type === "talk") return q.seconds ?? s.plan.talkSeconds;
  if (q.seconds != null) return s.plan.seconds == null ? null : q.seconds;
  void way;
  return s.plan.seconds;
}

function nextTurn(s: RunState, boss: boolean): boolean {
  const crew = s.crews[s.turn];
  const rider = crew.riders[crew.next];
  const q = pickQuestion(s, rider.form, boss);
  if (!q) return false;
  crew.next = (crew.next + 1) % crew.riders.length;
  rider.turns++;
  const way = wayFor(q, s.answers, s.questions, () => rand(s), s.mic && s.plan.mic);
  s.current = { gate: s.gate, crew: crew.id, rider: rider.id, q, way, tryNo: 1, seconds: secondsFor(s, q, way), frame: null, struck: [], boss, together: false };
  return true;
}

/** Ready -> the first ride. */
export function begin(state: RunState): RunState {
  if (state.phase !== "ready") return state;
  const s = copy(state);
  s.gate = 1;
  if (!nextTurn(s, false)) { s.phase = "podium"; return s; }
  s.phase = "ride";
  return s;
}

/** The riders have reached the gate: the question opens. */
export function arrive(state: RunState): RunState {
  if (state.phase !== "ride" || !state.current) return state;
  return { ...copy(state), phase: "gate" };
}

export interface Answer { ok: boolean; by?: AnswerBy; teacher?: boolean; picked?: string }

const lastPlace = (s: RunState, crew: number) => s.crews.length > 1 && s.crews.every((c) => c.id === crew || c.gems > s.crews[crew].gems);

/** An answer came in (from the game's own judging or the teacher's key). */
export function answer(state: RunState, a: Answer): RunState {
  const t0 = state.current;
  if (state.phase !== "gate" || !t0) return state;
  const s = copy(state);
  const t = s.current!;
  const crew = s.crews[t.crew];
  const rider = riderOf(s, t.rider)!;
  const by = a.by ?? t.way.by;
  const log = (ok: boolean) => s.log.push({ q: t.q.id, rider: rider.id, crew: crew.id, ok, tryNo: t.tryNo, by, together: t.together, boss: t.boss, teacher: !!a.teacher });
  const out = (o: Partial<Outcome>) => { s.last = { ok: false, gems: 0, tryNo: t.tryNo, together: t.together, held: false, fullCrew: false, crew: crew.id, rider: rider.id, ...o }; s.phase = "echo"; };

  if (t.together) {
    // everyone said it with the screen: the gate opens, for a few gems, and nobody's streak is touched
    log(true);
    crew.gems += GEMS.together; crew.fromAnswers += GEMS.together;
    if (t.boss && s.boss) s.boss.hp = Math.max(0, s.boss.hp - 1);
    out({ ok: true, gems: GEMS.together });
    return s;
  }

  if (a.ok) {
    log(true);
    let gems: number;
    if (t.boss) {
      gems = GEMS.bossHit * (lastPlace(s, crew.id) ? 2 : 1);
      if (s.boss) s.boss.hp = Math.max(0, s.boss.hp - 1);
    } else {
      gems = GEMS.perLevel * t.q.level;
      if (t.tryNo > 1) gems = Math.round(gems * GEMS.retry);
      else gems += GEMS.streak * Math.min(crew.streak, GEMS.streakCap);
    }
    if (t.tryNo === 1) { crew.streak++; rider.run++; if (rider.run >= 2 && rider.form < 3) rider.form = (rider.form + 1) as 2 | 3; }
    rider.right++;
    crew.gems += gems; crew.fromAnswers += gems;
    let full = false;
    if (!crew.fullCrew && crew.riders.length > 1 && crew.riders.every((r) => r.turns > 0)) {
      crew.fullCrew = true; full = true;
      crew.gems += GEMS.fullCrew; crew.fromAnswers += GEMS.fullCrew;
    }
    out({ ok: true, gems, fullCrew: full });
    return s;
  }

  // a miss
  log(false);
  crew.streak = 0; rider.run = 0;
  if (t.tryNo === 1 && rider.form > 1) rider.form = (rider.form - 1) as 1 | 2;
  if (t.boss && s.boss) s.boss.tries++;
  if (t.tryNo < s.plan.tries) {
    t.tryNo++;
    if (t.q.answer && (t.q.type === "say" || t.q.type === "order" || t.q.type === "read" || (s.plan.frame && t.q.type !== "choose"))) t.frame = frameOf(t.q.answer);
    if (t.way.by === "tap" && t.way.options && t.way.options.length > 2) {
      // one wrong option goes: the one just tapped, or else any wrong one
      const wrong = t.way.options.filter((o) => !t.struck.includes(o) && o !== a.picked);
      if (a.picked && !t.struck.includes(a.picked)) t.struck.push(a.picked);
      else if (wrong.length > 1) t.struck.push(wrong[Math.floor(rand(s) * wrong.length)]);
    }
    return s;
  }
  if (s.plan.rescue && t.q.answer) {
    t.together = true;
    t.frame = null;
    return s;
  }
  if (!t.boss) s.missed.push({ id: t.q.id, at: s.gate });
  out({ ok: false, held: true });
  return s;
}

const WEIGHTS: Record<CrateKind, number> = { gems_s: 30, gems_m: 30, gems_l: 18, double: 14, jackpot: 8, shield: 8, steal: 9, swap: 3, trap: 5 };
const SHARP: CrateKind[] = ["steal", "swap", "trap"];

function drawCrates(s: RunState, crew: Crew): CrateKind[] {
  const others = s.crews.filter((c) => c.id !== crew.id);
  const ahead = others.filter((c) => c.gems > crew.gems);
  const kinds: CrateKind[] = ["gems_s", "gems_m", "gems_l", "double", "jackpot"];
  if (!s.plan.gentle && others.length) {
    kinds.push("shield");
    if (s.sharpLeft > 0) {
      if (others.some((c) => c.gems >= 100)) kinds.push("steal");
      if (ahead.length) kinds.push("swap");
      if (crew.gems >= 200) kinds.push("trap");
    }
  }
  const out: CrateKind[] = [];
  for (let i = 0; i < 3; i++) {
    // at most one crate that takes among the three
    const pool = kinds.filter((k) => !(SHARP.includes(k) && out.some((o) => SHARP.includes(o))) && !(k === "shield" && (crew.shield || out.includes("shield"))));
    const total = pool.reduce((n, k) => n + WEIGHTS[k], 0);
    let roll = rand(s) * total;
    let got = pool[0];
    for (const k of pool) { roll -= WEIGHTS[k]; if (roll < 0) { got = k; break; } }
    out.push(got);
  }
  return out;
}

/** The answer and its explanation have been seen: on to the crates, the next gate, or the fight. */
export function proceed(state: RunState): RunState {
  if (state.phase === "echo") {
    const s = copy(state);
    const last = s.last!;
    const t = s.current!;
    if (t.boss) return afterBoss(s);
    if (last.ok && !last.together) {
      s.crates = drawCrates(s, s.crews[last.crew]);
      s.picked = null; s.prize = null;
      s.phase = "crate";
      return s;
    }
    return advance(s);
  }
  if (state.phase === "prize") return advance(copy(state));
  return state;
}

const round10 = (n: number) => Math.round(n / 10) * 10;

/** The crew picked crate 0, 1 or 2. */
export function pick(state: RunState, i: number): RunState {
  if (state.phase !== "crate" || !state.crates || i < 0 || i >= state.crates.length) return state;
  const s = copy(state);
  const kind = s.crates![i];
  const crew = s.crews[s.last!.crew];
  const others = s.crews.filter((c) => c.id !== crew.id);
  const richest = others.slice().sort((a, b) => b.gems - a.gems)[0] ?? null;
  const prize: Prize = { kind, amount: 0, other: null, blocked: false, text: "" };
  const give = (n: number) => { prize.amount = n; crew.gems = Math.max(0, crew.gems + n); crew.fromCrates += n; };
  if (kind === "gems_s") { give(GEMS.small); prize.text = `+${GEMS.small} gems`; }
  else if (kind === "gems_m") { give(GEMS.medium); prize.text = `+${GEMS.medium} gems`; }
  else if (kind === "gems_l") { give(GEMS.large); prize.text = `+${GEMS.large} gems`; }
  else if (kind === "jackpot") { give(GEMS.jackpot); prize.text = `Jackpot! +${GEMS.jackpot} gems`; }
  else if (kind === "double") { const n = Math.max(GEMS.small, s.last!.gems); give(n); prize.text = `Double! +${n} gems`; }
  else if (kind === "shield") { crew.shield = true; prize.text = "Shield! The next steal bounces off"; }
  else if (kind === "trap") {
    s.sharpLeft--;
    if (crew.shield) { crew.shield = false; prize.blocked = true; prize.text = "A Hush trap! Your shield took it"; }
    else { const n = round10(crew.gems * 0.1); give(-n); prize.text = `A Hush trap! ${n} gems fade`; }
  } else if (richest && (kind === "steal" || kind === "swap")) {
    s.sharpLeft--;
    prize.other = richest.id;
    if (richest.shield) { richest.shield = false; prize.blocked = true; prize.text = `Blocked! ${richest.name} had a shield`; }
    else if (kind === "steal") {
      const n = Math.max(10, round10(richest.gems * 0.1));
      richest.gems = Math.max(0, richest.gems - n); richest.fromCrates -= n;
      give(n); prize.text = `Steal! ${n} gems from ${richest.name}`;
    } else {
      // swap places with the crew just ahead, never further
      const ahead = others.filter((c) => c.gems > crew.gems).sort((a, b) => a.gems - b.gems)[0];
      if (ahead) {
        const d = ahead.gems - crew.gems;
        prize.other = ahead.id; prize.amount = d;
        crew.gems += d; crew.fromCrates += d; ahead.gems -= d; ahead.fromCrates -= d;
        prize.text = `Swap! ${crew.name} and ${ahead.name} trade places`;
      } else { give(GEMS.medium); prize.text = `+${GEMS.medium} gems`; }
    }
  } else { give(GEMS.medium); prize.text = `+${GEMS.medium} gems`; }
  s.picked = i; s.prize = prize; s.phase = "prize";
  return s;
}

function startBoss(s: RunState): RunState {
  const hp = s.gates <= 8 ? 3 : 4;
  s.boss = { hp, max: hp, tries: 0, maxTries: hp + 2 };
  s.crates = null; s.prize = null; s.picked = null;
  if (!nextTurn(s, true)) { s.phase = "shout"; s.current = null; return s; }
  s.phase = "ride";
  return s;
}

function advance(s: RunState): RunState {
  s.crates = null; s.prize = null; s.picked = null;
  s.turn = (s.turn + 1) % s.crews.length;
  if (s.gate >= s.gates) return startBoss(s);
  s.gate++;
  if (!nextTurn(s, false)) return startBoss(s);
  s.phase = "ride";
  return s;
}

function afterBoss(s: RunState): RunState {
  const b = s.boss!;
  s.turn = (s.turn + 1) % s.crews.length;
  if (b.hp <= 0 || b.tries >= b.maxTries || !nextTurn(s, true)) { s.phase = "shout"; s.current = null; return s; }
  s.phase = "ride";
  return s;
}

/** The class shouted (or the teacher pressed the key): the Hush falls. */
export function shouted(state: RunState): RunState {
  if (state.phase !== "shout") return state;
  const s = copy(state);
  if (s.boss) s.boss.hp = 0;
  s.phase = "podium";
  return s;
}

/** Leave the question unanswered and unscored (the teacher's S key): it is simply not counted. */
export function skip(state: RunState): RunState {
  if (state.phase !== "gate" || !state.current) return state;
  const s = copy(state);
  if (s.current!.boss) { s.boss!.tries++; return afterBoss(s); }
  return advance(s);
}

export interface Standing { crew: Crew; place: number }

/** Crews by gems; equal gems share a place. */
export function standings(s: RunState): Standing[] {
  const sorted = s.crews.slice().sort((a, b) => b.gems - a.gems || a.id - b.id);
  return sorted.map((crew) => ({ crew, place: 1 + sorted.filter((c) => c.gems > crew.gems).length }));
}

/** The part of all gems that came from crates (the evidence rule: about a quarter at most). */
export function crateShare(s: RunState): number {
  const total = s.crews.reduce((n, c) => n + c.gems, 0);
  const crates = s.crews.reduce((n, c) => n + Math.max(0, c.fromCrates), 0);
  return total > 0 ? crates / total : 0;
}

export interface RunSummary {
  gates: number;
  band: number;
  asked: number;
  right: number;
  crateShare: number;
  crews: { name: string; gems: number; riders: string[] }[];
  riders: { id: string; turns: number; right: number }[];
  answers: { q: string; rider: string; ok: boolean; tryNo: number; by: AnswerBy; together: boolean; boss: boolean; teacher: boolean }[];
}

/** What is kept of a finished game. */
export function summary(s: RunState): RunSummary {
  const firsts = s.log.filter((l) => l.tryNo === 1 && !l.together);
  return {
    gates: s.gate, band: s.plan.band, asked: firsts.length, right: firsts.filter((l) => l.ok).length, crateShare: Math.round(crateShare(s) * 100) / 100,
    crews: s.crews.map((c) => ({ name: c.name, gems: c.gems, riders: c.riders.map((r) => r.id) })),
    riders: s.crews.flatMap((c) => c.riders.filter((r) => !r.id.startsWith("crew-")).map((r) => ({ id: r.id, turns: r.turns, right: r.right }))),
    answers: s.log.map(({ q, rider, ok, tryNo, by, together, boss, teacher }) => ({ q, rider, ok, tryNo, by, together, boss, teacher })),
  };
}
