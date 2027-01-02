/**
 * The monster modes of the arcade (owner, 11 Dec 2026: "kids love monsters, so build around that ... something like
 * a tower defense"): what Loudling Keep (keep.ts) and Roar Ring (ring.ts) share. No screen in here.
 *
 * Both are class-screen games on the teacher's own question set, like Crew Run: the class is split into crews, the
 * game names the child whose turn it is, and ONE shared question card (QuestionGate) asks, judges, helps and
 * explains. A mode never judges an answer itself: it is told how the question ended (`Done`) and decides only what
 * happens in its world. So every mode keeps the evidence rules the card keeps (think time, the teacher as last
 * judge, one retry after a hint, the answer and its explanation after every question).
 *
 * What these rules add, from the same evidence report (project files, deep-research/reports/"Game based learning
 * for young ESL.md"):
 *   - accuracy is scored, never speed: nothing here reads a clock;
 *   - chance follows effort and stays small: an egg is offered only after a right answer, its gems are a small
 *     part of the total (`chanceShare` checks it) and nothing is ever taken from another crew, at any age;
 *   - nobody loses: there is no game over, no lives and no streak that can be lost. A missed question comes back
 *     after at least three others, and the ending is always the class waking the Big Hush together;
 *   - only crews are ranked; the child who answers rotates, and a crew is paid once every child has had a turn;
 *   - the last round pays every crew the same: no doubling for the crew behind (research review, 11 Dec 2026:
 *     right answers decide the winner).
 *
 * Plain data in, plain data out; randomness comes from the seed alone.
 */
import { CREW_LOOKS, GEMS, gemsFor } from "../crews";
import { shuffled } from "../judge";
import { answerKey, backNowIndex, pickBestIndex, pickDueIndex, spaceAnswers } from "../order";
import type { Plan } from "../levels";
import type { AnswerBy, Question } from "../types";

export interface PlayerIn { id: string; name: string }

export interface Member {
  id: string;
  name: string;
  turns: number;
  /** questions answered right (first or second try) */
  right: number;
  /** right first-try answers in a row: only moves the level of the next question */
  run: number;
  /** the level of question this child gets next: 1 easy, 2 medium, 3 hard */
  form: 1 | 2 | 3;
}

export interface Crew {
  id: number;
  name: string;
  colour: string;
  members: Member[];
  /** index of the child who answers next */
  next: number;
  gems: number;
  fromAnswers: number;
  /** gems that came from an egg or a treat: chance, kept small */
  fromChance: number;
  streak: number;
  fullCrew: boolean;
}

/** How a question ended, as the shared question card reports it. */
export interface Done {
  ok: boolean;
  /** 1 = right at once, 2 = right after the hint */
  tryNo: number;
  /** everyone said it with the screen ("say it together") */
  together?: boolean;
  by?: AnswerBy;
  /** the teacher skipped it: not asked, not scored */
  skipped?: boolean;
  /** the teacher's key decided */
  teacher?: boolean;
}

export interface AnswerLog { q: string; member: string; crew: number; ok: boolean; tryNo: number; by: AnswerBy | null; together: boolean; boss: boolean; teacher: boolean }

export interface Turn { gate: number; crew: number; member: string; q: Question; boss: boolean }

/** What every monster mode's state holds. */
export interface Core {
  plan: Plan;
  questions: Question[];
  crews: Crew[];
  /** the crew whose turn is next */
  turn: number;
  gate: number;
  gates: number;
  /** questions not asked yet, in sheet order */
  pool: string[];
  /** questions missed, with the gate they were missed at */
  missed: { id: string; at: number }[];
  current: Turn | null;
  log: AnswerLog[];
  /** the last round: how many questions it has, how many were asked and how many were right */
  boss: { rounds: number; asked: number; hits: number } | null;
  /** the last-round questions the teacher skipped: never asked again in it, and each skip makes a fresh card */
  passed?: string[];
  /** the random number state */
  rs: number;
}

export { CREW_LOOKS, GEMS };

export const copy = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

export function rand(s: { rs: number }): number {
  let a = s.rs | 0; a = (a + 0x6d2b79f5) | 0; s.rs = a;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** One of `weights`' keys, by weight. */
export function weighted<K extends string>(s: { rs: number }, weights: Record<K, number>): K {
  const keys = Object.keys(weights) as K[];
  const total = keys.reduce((n, k) => n + Math.max(0, weights[k]), 0);
  let roll = rand(s) * total;
  for (const k of keys) { roll -= Math.max(0, weights[k]); if (roll < 0) return k; }
  return keys[keys.length - 1];
}

export interface CoreConfig { players: PlayerIn[]; crews: number; questions: Question[]; plan: Plan; gates: number; seed: number }

export function startCore(cfg: CoreConfig): Core {
  const s: Core = {
    plan: cfg.plan, questions: cfg.questions, crews: [], turn: 0, gate: 0,
    gates: Math.max(1, Math.min(Math.round(cfg.gates) || 12, 40, Math.max(1, cfg.questions.length))),
    pool: spaceAnswers(cfg.questions).map((q) => q.id), missed: [], current: null, log: [], boss: null, rs: (cfg.seed >>> 0) || 1,
  };
  const n = Math.max(1, Math.min(4, Math.round(cfg.crews) || 2, Math.max(1, cfg.players.length)));
  const order = shuffled(cfg.players, () => rand(s));
  for (let i = 0; i < n; i++) s.crews.push({ id: i, ...CREW_LOOKS[i], members: [], next: 0, gems: 0, fromAnswers: 0, fromChance: 0, streak: 0, fullCrew: false });
  order.forEach((p, i) => s.crews[i % n].members.push({ id: p.id, name: p.name, turns: 0, right: 0, run: 0, form: 2 }));
  // nobody on the list (the teacher trying it alone): each crew answers as itself
  for (const c of s.crews) if (!c.members.length) c.members.push({ id: `crew-${c.id}`, name: c.name, turns: 0, right: 0, run: 0, form: 2 });
  return s;
}

export const memberOf = (s: Core, id: string): Member | null => {
  for (const c of s.crews) for (const m of c.members) if (m.id === id) return m;
  return null;
};
const question = (s: Core, id: string) => s.questions.find((q) => q.id === id) ?? null;

/** The next question for this child: a missed one whose turn has come back, else the unused one nearest their form. */
function pickQuestion(s: Core, form: number, boss: boolean): Question | null {
  const prevQ = s.current?.q ?? (s.log.length ? question(s, s.log[s.log.length - 1].q) : null);
  const lastKey = answerKey(prevQ);
  const back = boss ? -1 : backNowIndex(s.pool, (id) => question(s, id), lastKey, s.gate - 1, s.gates);
  if (back >= 0) return question(s, s.pool.splice(back, 1)[0]);
  const due = pickDueIndex(s.missed, (id) => question(s, id), lastKey, (m) => boss || s.gate - m.at >= 4);
  if (due >= 0 && (boss || s.pool.length === 0 || s.gate % 4 === 0)) {
    const [m] = s.missed.splice(due, 1);
    return question(s, m.id);
  }
  if (s.pool.length) {
    const best = pickBestIndex(s.pool, (id) => question(s, id), lastKey, (q) => Math.abs((q.level ?? 2) - form));
    const [id] = s.pool.splice(best, 1);
    return question(s, id);
  }
  if (s.missed.length) {
    const idx = pickDueIndex(s.missed, (id) => question(s, id), lastKey, () => true);
    const [m] = s.missed.splice(Math.max(0, idx), 1);
    return question(s, m.id);
  }
  if (boss && s.questions.length) {
    // every question has been asked and answered: the last round is a review, of the ones missed most first
    const wrong = new Map<string, number>();
    for (const l of s.log) if (!l.ok) wrong.set(l.q, (wrong.get(l.q) ?? 0) + 1);
    const asked = new Set(s.log.filter((l) => l.boss).map((l) => l.q));
    const passed = new Set(s.passed ?? []);
    const open = s.questions.filter((q) => !passed.has(q.id));
    if (!open.length) return null;   // every one skipped: the round is over
    const fresh = open.filter((q) => !asked.has(q.id) && q.type !== "talk");
    const nonRepeat = fresh.filter((q) => !lastKey || answerKey(q) === "" || answerKey(q) !== lastKey);
    const from = nonRepeat.length ? nonRepeat : fresh.length ? fresh : open;
    const top = from.slice().sort((a, b) => (wrong.get(b.id) ?? 0) - (wrong.get(a.id) ?? 0));
    const ties = top.filter((q) => (wrong.get(q.id) ?? 0) === (wrong.get(top[0].id) ?? 0));
    return ties[Math.floor(rand(s) * ties.length)];
  }
  return null;
}

/** Name the next child of the crew whose turn it is and give them a question. False when there is none left. */
export function nextTurn(s: Core, boss: boolean): boolean {
  const crew = s.crews[s.turn];
  const member = crew.members[crew.next];
  const q = pickQuestion(s, member.form, boss);
  if (!q) { s.current = null; return false; }
  crew.next = (crew.next + 1) % crew.members.length;
  member.turns++;
  s.current = { gate: s.gate, crew: crew.id, member: member.id, q, boss };
  return true;
}

export const lastPlace = (s: Core, crew: number) => s.crews.length > 1 && s.crews.every((c) => c.id === crew || c.gems > s.crews[crew].gems);

export interface Scored {
  ok: boolean;
  gems: number;
  tryNo: number;
  together: boolean;
  /** the question will come back */
  held: boolean;
  /** the "every child has had a turn" bonus was paid with this answer */
  fullCrew: boolean;
  crew: number;
  member: string;
}

/**
 * Score the question that just ended. A right answer pays its level; the retry pays half; "say it together" pays a
 * little; a miss pays nothing, costs nothing, and puts the question back for later.
 */
export function score(s: Core, d: Done): Scored {
  const t = s.current!;
  const crew = s.crews[t.crew];
  const member = memberOf(s, t.member)!;
  const together = !!d.together;
  s.log.push({ q: t.q.id, member: member.id, crew: crew.id, ok: d.ok, tryNo: d.tryNo, by: d.by ?? null, together, boss: t.boss, teacher: !!d.teacher });
  const out: Scored = { ok: d.ok, gems: 0, tryNo: d.tryNo, together, held: false, fullCrew: false, crew: crew.id, member: member.id };
  if (t.boss && s.boss) s.boss.asked++;
  if (d.ok && together) {
    out.gems = gemsFor(t.q, { ok: true, tryNo: d.tryNo, together: true });
    if (t.boss && s.boss) s.boss.hits++;
  } else if (d.ok) {
    if (t.boss) {
      // the last round is this mode's own extra: one price for every crew
      out.gems = GEMS.bossHit;
      if (s.boss) s.boss.hits++;
    } else {
      // a plain right answer costs the same in every game of the arcade (crews.ts)
      out.gems = gemsFor(t.q, { ok: true, tryNo: d.tryNo, together: false }, crew.streak);
    }
    if (d.tryNo === 1) { crew.streak++; member.run++; if (member.run >= 2 && member.form < 3) member.form = (member.form + 1) as 2 | 3; }
    else { crew.streak = 0; member.run = 0; }
    member.right++;
  } else {
    crew.streak = 0; member.run = 0;
    if (member.form > 1) member.form = (member.form - 1) as 1 | 2;
    if (!t.boss) s.missed.push({ id: t.q.id, at: s.gate });
    out.held = true;
  }
  crew.gems += out.gems; crew.fromAnswers += out.gems;
  if (d.ok && !crew.fullCrew && crew.members.length > 1 && crew.members.every((m) => m.turns > 0)) {
    crew.fullCrew = true; out.fullCrew = true;
    crew.gems += GEMS.fullCrew; crew.fromAnswers += GEMS.fullCrew;
  }
  return out;
}

/** Start the last round: one review question for each crew (two when there is one crew). */
export function startBoss(s: Core): boolean {
  s.boss = { rounds: Math.max(2, s.crews.length), asked: 0, hits: 0 };
  return nextTurn(s, true);
}

/** The teacher skipped a last-round question: it is not scored, and it does not come back in this round. */
export function passBoss(s: Core): void {
  if (s.current) s.passed = [...(s.passed ?? []), s.current.q.id];
}

/** A key that is new for every question asked, also when the same question comes straight back after a skip. */
export const turnKey = (s: Pick<Core, "gate" | "log" | "passed" | "current">): string =>
  `${s.gate}:${s.log.length}:${s.passed?.length ?? 0}:${s.current?.q.id ?? ""}`;

/** After a last-round answer: the next crew's question, or false when the round is over. */
export function nextBoss(s: Core): boolean {
  s.turn = (s.turn + 1) % s.crews.length;
  if (!s.boss || s.boss.asked >= s.boss.rounds) { s.current = null; return false; }
  return nextTurn(s, true);
}

/** After an ordinary question: the next crew's question. "boss" when the gates are done, false when nothing is left. */
export function nextGate(s: Core): "ask" | "boss" | "end" {
  s.turn = (s.turn + 1) % s.crews.length;
  if (s.gate >= s.gates) return startBoss(s) ? "boss" : "end";
  s.gate++;
  if (nextTurn(s, false)) return "ask";
  return startBoss(s) ? "boss" : "end";
}

export interface Standing { crew: Crew; place: number }

/** Crews by gems; equal gems share a place. */
export function standings(s: { crews: Crew[] }): Standing[] {
  const sorted = s.crews.slice().sort((a, b) => b.gems - a.gems || a.id - b.id);
  return sorted.map((crew) => ({ crew, place: 1 + sorted.filter((c) => c.gems > crew.gems).length }));
}

/** The part of all gems that came from chance (the evidence rule: about a quarter at most). */
export function chanceShare(s: { crews: Crew[] }): number {
  const total = s.crews.reduce((n, c) => n + c.gems, 0);
  const chance = s.crews.reduce((n, c) => n + Math.max(0, c.fromChance), 0);
  return total > 0 ? chance / total : 0;
}

export interface CoreSummary {
  gates: number;
  band: number;
  /** questions asked for the first time (a skipped one is not counted) */
  asked: number;
  /** of those, answered right at the first try */
  right: number;
  chanceShare: number;
  crews: { name: string; colour: string; gems: number; riders: string[] }[];
  riders: { id: string; turns: number; right: number }[];
  answers: AnswerLog[];
}

/** What is kept of a finished game: the same shape as Crew Run's, so the teacher's page reads every game alike. */
export function coreSummary(s: Core): CoreSummary {
  const firsts = s.log.filter((l) => !l.together);
  return {
    gates: s.gate, band: s.plan.band, asked: s.log.length, right: firsts.filter((l) => l.ok && l.tryNo === 1).length,
    chanceShare: Math.round(chanceShare(s) * 100) / 100,
    crews: s.crews.map((c) => ({ name: c.name, colour: c.colour, gems: c.gems, riders: c.members.map((m) => m.id) })),
    riders: s.crews.flatMap((c) => c.members.filter((m) => !m.id.startsWith("crew-")).map((m) => ({ id: m.id, turns: m.turns, right: m.right }))),
    answers: s.log.slice(),
  };
}
