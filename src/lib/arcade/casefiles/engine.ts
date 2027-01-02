/**
 * Case Files: the rules of an investigation (owner, 11 Dec 2026; the case itself is data, types.ts).
 *
 * How a game goes:
 *   brief    the case is told
 *   scene    what was lying at the scene: every detective starts with it
 *   lineup   the suspects, and what each of them says in public
 *   lock     a crew's detective answers one of the TEACHER'S questions (the arcade's QuestionGate). A right answer
 *            earns the crew a LEAD; a miss moves the hotel's clock and earns nothing.
 *   pick     the crew spends the lead: one more piece of evidence, or one question to one suspect
 *   read     everybody reads it. "Does this catch someone out?" The crew may name a statement and the evidence
 *            that proves it false (until they are wrong once; they may also do it from the notebook before they pick).
 *   caught   they were right: what it proves, and what the suspect says now
 *   scare    they were wrong: the lights, and the clock moves
 *   twist    half way (or as soon as the first batch is used up): new evidence arrives
 *   handover the Inspector hands over what the detectives still need, so the case can always be reasoned out
 *   report   the detective's report, line by line: who, why, the evidence, the alibi, the order of the night
 *   say      the accusation said aloud (class: the teacher judges; alone: built from its words)
 *   reveal   the truth, and the report marked line by line out of 40 (the owner's table: reasoning, not speed)
 *   podium   crews and awards; never a ranking of children
 *
 * What the owner's notes ask of the rules, and where it is kept:
 *   - "teams shouldn't automatically receive every clue at once": leads, the two batches, `needs`
 *   - interrogation by chosen questions, answers that depend on evidence found: Statement.needs
 *   - "don't let students just click the suspect": the report has six lines and the culprit is ten points of forty
 *   - "a team that guesses the culprit should not automatically beat a team that carefully analyses": `mark`
 *   - "the mystery must be genuinely solvable": check.ts, and the handover
 *
 * Pure: no React, no clock, no network; the screen plays what the state says, and the suite plays whole games.
 */
import { CREW_LOOKS, gemsFor } from "../crews";
import { shuffled } from "../judge";
import { answerKey, backNowIndex, pickBestIndex, pickDueIndex, spaceAnswers } from "../order";
import type { Plan } from "../levels";
import type { AnswerBy, Question } from "../types";
import type { CaseFile, Contradiction, Evidence, ReportLine, Statement } from "./types";

export type Phase = "brief" | "scene" | "lineup" | "lock" | "pick" | "read" | "caught" | "scare" | "twist" | "handover" | "report" | "say" | "reveal" | "podium";

export interface Detective { id: string; name: string; turns: number; right: number }
export interface Crew {
  id: number; name: string; colour: string; riders: Detective[]; next: number;
  gems: number; streak: number;
  /** leads earned, contradictions caught, evidence and answers this crew brought to the board, and times it cried "a lie!" and was wrong */
  leads: number; catches: number; brought: number; slips: number;
}
export interface Turn { crew: number; rider: string; q: Question | null }

export const BONUS = { catch: 150, keyCatch: 250, perPoint: 10 };
/** What a game alone at home can bring: the database keeps no more for each question asked (arcade_mission_finish). */
export const HOME = { gemsPerQuestion: 400 };
/** The order of the report. */
export const LINES: ReportLine[] = ["culprit", "motive", "evidence", "alibi", "timeline", "say"];

export interface Report { culprit: string | null; motive: string | null; evidence: string[]; alibi: string | null; timeline: string[]; said: { ok: boolean; tryNo: number } | null }
export interface Mark { line: ReportLine; got: number; of: number; right: boolean }
export interface Score { marks: Mark[]; total: number; of: number; stars: 0 | 1 | 2 | 3 }

export interface FileState {
  phase: Phase;
  plan: Plan;
  file: CaseFile;
  questions: Question[];
  crews: Crew[];
  /** whose turn comes next */
  turn: number;
  /** turns in this game (the arcade's length), and how many are over */
  turns: number;
  done: number;
  pool: string[];
  missed: { id: string; at: number }[];
  asked: number;
  current: Turn | null;
  /** the crew on turn holds a lead it has not spent */
  lead: boolean;
  /** this turn's challenge is used up: a wrong one ends it, a right one does not */
  challenged: boolean;
  /** where a challenge was made from, to go back to */
  back: "pick" | "read" | null;
  /** evidence on the board, in the order it came */
  found: string[];
  /** of those, handed over by the Inspector at the end */
  given: string[];
  /** statements the detectives have heard, in order */
  heard: string[];
  /** of those, told by the Inspector at the end */
  told: string[];
  reading: { kind: "evidence" | "statement"; id: string } | null;
  /** contradictions caught, in order */
  caught: string[];
  lastCatch: string | null;
  scare: { line: string } | null;
  twisted: boolean;
  /** why the investigation ended: every turn played, the clock, or nothing left to find */
  ended: "turns" | "midnight" | "all" | null;
  strikes: number;
  limit: number | null;
  /** the line of the report being written */
  step: ReportLine | null;
  report: Report;
  score: Score | null;
  ending: "caught" | "escaped" | null;
  log: { q: string; rider: string; crew: number; ok: boolean; tryNo: number; by: AnswerBy; together: boolean; teacher: boolean; skill: string }[];
  rs: number;
}

export interface Config { players: { id: string; name: string }[]; crews: number; questions: Question[]; plan: Plan; file: CaseFile; gates: number; seed: number }

const copy = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
function rand(s: { rs: number }): number {
  let a = s.rs | 0; a = (a + 0x6d2b79f5) | 0; s.rs = a;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

// ------------------------------------------------------------------ reading a case

export const evidenceOf = (f: CaseFile, id: string): Evidence | null => f.evidence.find((e) => e.id === id) ?? null;
export const statementOf = (f: CaseFile, id: string): Statement | null => f.statements.find((x) => x.id === id) ?? null;
export const suspectOf = (f: CaseFile, id: string) => f.suspects.find((x) => x.id === id) ?? null;
/** A suspect's public statement: the first one written for them, the one with no question. */
export const publicOf = (f: CaseFile, suspect: string): Statement | null => f.statements.find((x) => x.by === suspect && !x.ask) ?? null;
export const linesOf = (f: CaseFile): ReportLine[] => LINES.filter((l) => (f.rubric[l] ?? 0) > 0);
/** The turns a game of "about this many questions" has: never fewer than five. */
export const turnsFor = (gates: number): number => Math.max(5, Math.min(24, Math.round(gates) || 12));

const has = (s: FileState, ids?: string[]) => !ids || ids.every((id) => s.found.includes(id));

/** What a lead can be spent on now. */
export function available(s: FileState): { evidence: Evidence[]; questions: Statement[] } {
  const f = s.file;
  return {
    evidence: f.evidence.filter((e) => !s.found.includes(e.id) && e.batch > 0 && (e.batch === 1 || s.twisted) && has(s, e.needs)),
    questions: f.statements.filter((x) => !!x.ask && !s.heard.includes(x.id) && has(s, x.needs)),
  };
}
const anything = (s: FileState) => { const a = available(s); return a.evidence.length + a.questions.length > 0; };

/** The contradiction a statement and a piece of evidence make, if they make one. */
export const contradictionOf = (f: CaseFile, statement: string, evidence: string): Contradiction | null =>
  f.contradictions.find((c) => c.statement === statement && c.evidence === evidence) ?? null;

/** Contradictions that are on the board now and not yet caught: both halves known. */
export function waiting(s: FileState): Contradiction[] {
  return s.file.contradictions.filter((c) => !s.caught.includes(c.id) && s.found.includes(c.evidence) && s.heard.includes(c.statement));
}

/** The events the report asks the detectives to put in order, shuffled, and never handed over already in order. */
export function timelineAsk(s: FileState): { id: string; time: string; text: string }[] {
  const asked = s.file.timeline.filter((t) => t.ask);
  let r = { rs: (s.rs ^ 0x51ed270b) | 0 };
  for (let i = 0; i < 6; i++) {
    const out = shuffled(asked, () => rand(r));
    if (asked.length < 2 || out.some((t, k) => t.id !== asked[k].id)) return out;
    r = { rs: r.rs + 17 };
  }
  return asked.slice().reverse();
}
/** A report line's options in the order the screen shows them (the same every time for one game). */
export function shown<T extends { id: string }>(s: FileState, items: T[], salt: number): T[] {
  const r = { rs: (s.rs ^ salt) | 0 };
  return shuffled(items, () => rand(r));
}
/** How many evidence cards the report asks for: three, or fewer in a case that has fewer to give. */
export const evidenceAsk = (s: FileState) => Math.min(3, s.found.length, Math.max(1, s.file.supports.length));

/** The accusation as a question for a child alone: its words to put in order (asked through QuestionGate). */
export function sayQuestion(f: CaseFile, accused: string | null): Question {
  // the detective's own accusation: the guest THEY named, right or wrong (the report is marked afterwards)
  const name = suspectOf(f, accused ?? "")?.name ?? "Somebody";
  return {
    id: "report-say", q: "Finish your report. Put the words in order.", type: "order", answer: f.say.answer.replace("{name}", name), accept: [], options: [], explain: "",
    picture: "", level: 2, seconds: null, keywords: [], by: "build",
  };
}

// ------------------------------------------------------------------ start

export function start(cfg: Config): FileState {
  const seed = (cfg.seed >>> 0) || 1;
  const turns = turnsFor(cfg.gates);
  const band = cfg.plan.band;
  const s: FileState = {
    phase: "brief", plan: cfg.plan, file: cfg.file, questions: cfg.questions, crews: [], turn: 0, turns, done: 0,
    pool: [], missed: [], asked: 0, current: null, lead: false, challenged: false, back: null,
    found: [], given: [], heard: [], told: [], reading: null, caught: [], lastCatch: null, scare: null, twisted: false, ended: null,
    strikes: 0,
    // the youngest never run out of time: their clock is only there to be heard
    limit: band === 0 ? null : Math.max(3, Math.round(turns * (band === 1 ? 0.6 : 0.5))),
    step: null, report: { culprit: null, motive: null, evidence: [], alibi: null, timeline: [], said: null }, score: null, ending: null, log: [], rs: seed ^ 0x2f6b1d35,
  };
  const n = Math.max(1, Math.min(4, Math.round(cfg.crews) || 2, Math.max(1, cfg.players.length)));
  const order = shuffled(cfg.players, () => rand(s));
  for (let i = 0; i < n; i++) s.crews.push({ id: i, ...CREW_LOOKS[i], riders: [], next: 0, gems: 0, streak: 0, leads: 0, catches: 0, brought: 0, slips: 0 });
  order.forEach((p, i) => s.crews[i % n].riders.push({ id: p.id, name: p.name, turns: 0, right: 0 }));
  for (const c of s.crews) if (!c.riders.length) c.riders.push({ id: `crew-${c.id}`, name: c.name, turns: 0, right: 0 });
  s.pool = spaceAnswers(cfg.questions, () => rand(s)).map((q) => q.id);
  return s;
}

export const detectiveOf = (s: FileState, id: string): Detective | null => {
  for (const c of s.crews) for (const r of c.riders) if (r.id === id) return r;
  return null;
};

function homeCap(s: FileState) {
  if (!s.plan.solo) return;
  const most = HOME.gemsPerQuestion * Math.max(1, new Set(s.log.map((l) => l.q)).size);
  for (const c of s.crews) if (c.gems > most) c.gems = most;
}

/** The next question: a missed one whose turn has come back, else the next of the shuffled set (which refills). */
function pickQuestion(s: FileState): Question | null {
  if (!s.questions.length) return null;
  const find = (id: string) => s.questions.find((q) => q.id === id) ?? null;
  const prevQ = s.current?.q ?? (s.log.length ? find(s.log[s.log.length - 1].q) : null);
  const lastKey = answerKey(prevQ);
  const back = backNowIndex(s.pool, find, lastKey, s.asked, s.turns);
  if (back >= 0) return find(s.pool.splice(back, 1)[0]);
  const due = pickDueIndex(s.missed, find, lastKey, (m) => s.asked - m.at >= 3);
  let id: string | undefined;
  if (due >= 0 && (s.pool.length === 0 || s.asked % 2 === 0)) id = s.missed.splice(due, 1)[0].id;
  else {
    if (!s.pool.length) {
      const last = s.log.slice(-2).map((l) => l.q);
      const fresh = s.questions.filter((q) => !last.includes(q.id));
      s.pool = spaceAnswers(fresh.length ? fresh : s.questions, () => rand(s), lastKey).map((q) => q.id);
    }
    const idx = pickBestIndex(s.pool, find, lastKey, (_q, i) => i);
    id = s.pool.splice(idx, 1)[0];
  }
  return find(id ?? "") ?? s.questions[0];
}

function nextTurn(s: FileState) {
  const crew = s.crews[s.turn];
  const rider = crew.riders[crew.next];
  crew.next = (crew.next + 1) % crew.riders.length;
  rider.turns++;
  const q = pickQuestion(s);
  s.current = { crew: crew.id, rider: rider.id, q };
  s.turn = (s.turn + 1) % s.crews.length;
  s.lead = false; s.challenged = false; s.back = null; s.reading = null; s.lastCatch = null; s.scare = null;
  if (q) { s.asked++; s.phase = "lock"; return; }
  // no questions at all: the lead is given
  crew.leads++;
  s.lead = true;
  s.phase = anything(s) ? "pick" : "lock";
  if (s.phase === "lock") endTurn(s);
}

const midnight = (s: FileState) => s.limit != null && s.strikes >= s.limit;
const strike = (s: FileState) => { s.strikes = s.limit == null ? Math.min(s.strikes + 1, 11) : Math.min(s.limit, s.strikes + 1); };

/** What the detectives still need for the case to be reasoned out: the two halves of a contradiction that breaks the culprit's alibi. */
export function owed(s: FileState): { evidence: string[]; statements: string[] } {
  const f = s.file;
  const keys = f.contradictions.filter((c) => c.key);
  if (keys.some((c) => s.found.includes(c.evidence) && s.heard.includes(c.statement))) return { evidence: [], statements: [] };
  // the one nearest to hand: fewest things missing
  const missing = (c: Contradiction) => {
    const ev: string[] = [];
    const add = (id: string) => { if (s.found.includes(id) || ev.includes(id)) return; for (const n of evidenceOf(f, id)?.needs ?? []) add(n); ev.push(id); };
    add(c.evidence);
    const st = s.heard.includes(c.statement) ? [] : [c.statement];
    for (const n of statementOf(f, c.statement)?.needs ?? []) add(n);
    return { evidence: ev, statements: st };
  };
  return keys.map(missing).sort((a, b) => a.evidence.length + a.statements.length - (b.evidence.length + b.statements.length))[0] ?? { evidence: [], statements: [] };
}

function toReport(s: FileState) {
  s.current = null; s.reading = null; s.lead = false;
  const first = linesOf(s.file).find((l) => l !== "say") ?? null;
  s.step = first;
  if (first) s.phase = "report";
  else if (linesOf(s.file).includes("say")) s.phase = "say";
  else { s.score = mark(s); finish(s); }
}

function endInvestigation(s: FileState, why: "turns" | "midnight" | "all") {
  s.ended = why;
  s.current = null; s.reading = null; s.lead = false;
  const o = owed(s);
  if (o.evidence.length + o.statements.length === 0) { toReport(s); return; }
  for (const id of o.evidence) { s.found.push(id); s.given.push(id); }
  for (const id of o.statements) { s.heard.push(id); s.told.push(id); }
  s.phase = "handover";
}

function endTurn(s: FileState) {
  s.done++;
  s.reading = null; s.lead = false;
  if (midnight(s)) { endInvestigation(s, "midnight"); return; }
  if (s.done >= s.turns) { endInvestigation(s, "turns"); return; }
  // half way, or sooner when the first batch is used up: the second batch arrives
  if (!s.twisted && (s.done >= Math.ceil(s.turns / 2) || !anything(s))) {
    s.twisted = true;
    if (s.file.evidence.some((e) => e.batch === 2)) { s.current = null; s.phase = "twist"; return; }
  }
  // everything is on the board and every question is asked: a lead would buy nothing, so the report is next
  if (!anything(s)) { endInvestigation(s, "all"); return; }
  nextTurn(s);
}

// ------------------------------------------------------------------ moves

export function begin(state: FileState): FileState {
  if (state.phase !== "brief") return state;
  const s = copy(state);
  s.found = s.file.evidence.filter((e) => e.batch === 0).map((e) => e.id);
  s.phase = "scene";
  return s;
}

/** How the arcade's question card ended (QuestionGate's result, or the same from a test). */
export interface Result { ok: boolean; tryNo: number; together: boolean; by?: AnswerBy; teacher?: boolean; skipped?: boolean }

export function resolve(state: FileState, r: Result): FileState {
  const t0 = state.current;
  if (state.phase !== "lock" || !t0?.q) return state;
  const s = copy(state);
  const t = s.current!;
  const crew = s.crews[t.crew];
  const rider = detectiveOf(s, t.rider)!;
  if (r.skipped) { endTurn(s); return s; }
  s.log.push({ q: t.q!.id, rider: rider.id, crew: crew.id, ok: r.ok, tryNo: r.tryNo, by: r.by ?? "say", together: r.together, teacher: !!r.teacher, skill: t.q!.skill ?? "" });
  if (!r.ok) {
    crew.streak = 0;
    strike(s);
    s.missed.push({ id: t.q!.id, at: s.asked });
    endTurn(s);
    return s;
  }
  crew.gems += gemsFor(t.q!, r, crew.streak);
  if (!r.together) { rider.right++; crew.streak = r.tryNo === 1 ? crew.streak + 1 : 0; }
  crew.leads++;
  homeCap(s);
  if (!anything(s)) { endTurn(s); return s; }
  s.lead = true;
  s.phase = "pick";
  return s;
}

/** Spend the lead on a piece of evidence. */
export function open(state: FileState, id: string): FileState {
  if (state.phase !== "pick" || !state.lead || !available(state).evidence.some((e) => e.id === id)) return state;
  const s = copy(state);
  s.found.push(id);
  s.crews[s.current!.crew].brought++;
  s.lead = false;
  s.reading = { kind: "evidence", id };
  s.phase = "read";
  return s;
}

/** Spend the lead on a question to a suspect. */
export function ask(state: FileState, id: string): FileState {
  if (state.phase !== "pick" || !state.lead || !available(state).questions.some((x) => x.id === id)) return state;
  const s = copy(state);
  s.heard.push(id);
  s.crews[s.current!.crew].brought++;
  s.lead = false;
  s.reading = { kind: "statement", id };
  s.phase = "read";
  return s;
}

/** "This catches someone out": a statement, and the evidence that proves it false. A crew goes on until it is wrong once. */
export function challenge(state: FileState, statement: string, evidence: string): FileState {
  if ((state.phase !== "pick" && state.phase !== "read") || state.challenged || !state.current) return state;
  if (!state.heard.includes(statement) || !state.found.includes(evidence)) return state;
  const c = contradictionOf(state.file, statement, evidence);
  // one already caught is not a mistake: nothing happens, and the crew keeps its challenge
  if (c && state.caught.includes(c.id)) return state;
  const s = copy(state);
  const crew = s.crews[s.current!.crew];
  s.back = s.phase as "pick" | "read";
  if (c) {
    s.caught.push(c.id);
    s.lastCatch = c.id;
    crew.catches++;
    crew.gems += c.key ? BONUS.keyCatch : BONUS.catch;
    homeCap(s);
    s.phase = "caught";
    return s;
  }
  s.challenged = true;
  strike(s);
  crew.slips++;
  crew.streak = 0;
  s.scare = { line: "That proves nothing. The clock moves." };
  s.phase = "scare";
  return s;
}

/** Nothing to challenge: on to the next crew. */
export function pass(state: FileState): FileState {
  if (state.phase !== "read") return state;
  const s = copy(state);
  endTurn(s);
  return s;
}

/** On from a screen that only shows something. */
export function proceed(state: FileState): FileState {
  const p = state.phase;
  if (p !== "scene" && p !== "lineup" && p !== "caught" && p !== "scare" && p !== "twist" && p !== "handover" && p !== "reveal") return state;
  const s = copy(state);
  if (p === "scene") {
    s.heard = s.file.suspects.map((x) => publicOf(s.file, x.id)?.id).filter((id): id is string => !!id);
    s.phase = "lineup";
    return s;
  }
  if (p === "lineup" || p === "twist") { nextTurn(s); return s; }
  if (p === "caught" || p === "scare") {
    s.scare = null;
    if (p === "scare" && midnight(s)) { s.done++; endInvestigation(s, "midnight"); return s; }
    if (s.back === "pick" && s.lead && anything(s)) { s.phase = "pick"; return s; }
    // right, from the card they were reading: one card can catch two guests out, so they may look again
    if (p === "caught" && s.back === "read" && s.reading) { s.phase = "read"; return s; }
    endTurn(s);
    return s;
  }
  if (p === "handover") { toReport(s); return s; }
  s.phase = "podium";
  return s;
}

// ------------------------------------------------------------------ the report

function finish(s: FileState) {
  s.ending = s.report.culprit === s.file.culprit ? "caught" : "escaped";
  // the class wrote one report, so every crew is paid for it together
  const pay = (s.score?.total ?? 0) * BONUS.perPoint;
  for (const c of s.crews) c.gems += pay;
  homeCap(s);
  s.step = null;
  s.phase = "reveal";
}

/** One line of the report is written: a suspect, a motive, the evidence cards, the alibi's sentence, the order of events. */
export function write(state: FileState, value: string | string[]): FileState {
  if (state.phase !== "report" || !state.step) return state;
  const f = state.file;
  const line = state.step;
  const one = typeof value === "string" ? value : "";
  const many = Array.isArray(value) ? value : [];
  if (line === "culprit" && !f.suspects.some((x) => x.id === one)) return state;
  if (line === "motive" && !f.motives.some((m) => m.id === one)) return state;
  if (line === "alibi" && !f.alibi.options.some((o) => o.id === one)) return state;
  if (line === "evidence" && (many.length !== evidenceAsk(state) || new Set(many).size !== many.length || many.some((id) => !state.found.includes(id)))) return state;
  if (line === "timeline") {
    const want = f.timeline.filter((t) => t.ask).map((t) => t.id);
    if (many.length !== want.length || new Set(many).size !== many.length || many.some((id) => !want.includes(id))) return state;
  }
  if (line === "say") return state;
  const s = copy(state);
  if (line === "culprit") s.report.culprit = one;
  else if (line === "motive") s.report.motive = one;
  else if (line === "alibi") s.report.alibi = one;
  else if (line === "evidence") s.report.evidence = many;
  else s.report.timeline = many;
  const lines = linesOf(f);
  const next = lines[lines.indexOf(line) + 1] ?? null;
  if (next && next !== "say") { s.step = next; return s; }
  if (next === "say") { s.step = "say"; s.phase = "say"; return s; }
  s.score = mark(s);
  finish(s);
  return s;
}

/** The accusation was said aloud (the teacher judged it) or built (the game did). */
export function said(state: FileState, r: { ok: boolean; tryNo: number }): FileState {
  if (state.phase !== "say") return state;
  const s = copy(state);
  s.report.said = { ok: r.ok, tryNo: r.tryNo };
  s.score = mark(s);
  finish(s);
  return s;
}

/** The report marked, line by line. Reasoning is most of it: the culprit alone is a quarter. */
export function mark(s: FileState): Score {
  const f = s.file;
  const r = s.report;
  const marks: Mark[] = [];
  for (const line of linesOf(f)) {
    const of = f.rubric[line] ?? 0;
    let got = 0;
    if (line === "culprit") got = r.culprit === f.culprit ? of : 0;
    else if (line === "motive") got = !!r.motive && f.motives.find((m) => m.id === r.motive)?.suspect === f.culprit ? of : 0;
    else if (line === "alibi") got = r.alibi === f.alibi.right ? of : 0;
    else if (line === "evidence") {
      const n = Math.max(1, Math.min(3, f.supports.length));
      got = Math.round((of * Math.min(n, r.evidence.filter((id) => f.supports.includes(id)).length)) / n);
    } else if (line === "timeline") {
      const want = f.timeline.filter((t) => t.ask).map((t) => t.id);
      const wrong = want.filter((id, i) => r.timeline[i] !== id).length;
      // all in order, or two neighbours the wrong way round
      const swapped = wrong === 2 && want.some((id, i) => r.timeline[i + 1] === id && r.timeline[i] === want[i + 1]);
      got = wrong === 0 ? of : swapped ? Math.round(of * 0.6) : 0;
    } else if (line === "say") got = r.said?.ok ? (r.said.tryNo <= 1 ? of : Math.round(of * 0.6)) : 0;
    marks.push({ line, got, of, right: got === of });
  }
  const total = marks.reduce((n, m) => n + m.got, 0);
  const of = marks.reduce((n, m) => n + m.of, 0);
  const named = r.culprit === f.culprit;
  const stars = !named ? 0 : total >= of * 0.8 ? 3 : total >= of * 0.55 ? 2 : 1;
  return { marks, total, of, stars };
}

// ------------------------------------------------------------------ the end

export function standings(s: FileState): { crew: Crew; place: number }[] {
  const sorted = s.crews.slice().sort((a, b) => b.gems - a.gems || a.id - b.id);
  let place = 0;
  return sorted.map((crew, i) => { if (i === 0 || crew.gems < sorted[i - 1].gems) place = i + 1; return { crew, place }; });
}

/** Crew awards (the owner's list). Only with two crews or more, only where one crew is clearly ahead; never a child. */
export function awards(s: FileState): { title: string; crew: number; why: string }[] {
  if (s.crews.length < 2) return [];
  const out: { title: string; crew: number; why: string }[] = [];
  const top = (title: string, n: (c: Crew) => number, why: (v: number) => string) => {
    const best = Math.max(...s.crews.map(n));
    const who = s.crews.filter((c) => n(c) === best);
    // crews that tie share an award; one that every crew would get says nothing, so nobody gets it
    if (best > 0 && who.length < s.crews.length) for (const c of who) out.push({ title, crew: c.id, why: why(best) });
  };
  top("Most Observant", (c) => c.catches, (v) => `${v} ${v === 1 ? "lie" : "lies"} caught`);
  top("Best Reasoning", (c) => (c.catches > 0 && c.slips === 0 ? 1 : 0), () => "never wrong about a lie");
  top("Evidence Experts", (c) => c.brought, (v) => `${v} finds brought to the board`);
  top("Best Detectives", (c) => c.gems, (v) => `${v} gems`);
  return out;
}

/** Minutes to midnight on the hotel's clock: 12 at the start, 0 when time is up. */
export function minutesLeft(s: FileState): number {
  if (s.limit == null) return Math.max(1, 12 - s.strikes);
  return Math.max(0, Math.round(12 * (1 - s.strikes / s.limit)));
}

export interface FileSummary {
  game: "case_files"; case: string; cover: string; band: number; ending: string | null; score: number; of: number; stars: number;
  marks: { line: string; got: number; of: number }[];
  asked: number; right: number;
  crews: { name: string; gems: number; riders: string[] }[];
  riders: { id: string; turns: number; right: number }[];
  found: number; given: number; caught: string[]; strikes: number; ended: string | null;
  skills: Record<string, { asked: number; right: number }>;
}

/** What is kept of a finished game. Nothing in it ranks a child. */
export function summary(s: FileState): FileSummary {
  const ids = [...new Set(s.log.map((l) => l.q))];
  const firstRight = (id: string) => { const l = s.log.find((x) => x.q === id); return !!l && l.ok && l.tryNo === 1 && !l.together; };
  const skills: FileSummary["skills"] = {};
  for (const id of ids) {
    const k = (s.log.find((l) => l.q === id)?.skill ?? "").trim();
    if (!k) continue;
    skills[k] ??= { asked: 0, right: 0 };
    skills[k].asked++;
    if (firstRight(id)) skills[k].right++;
  }
  return {
    game: "case_files", case: s.file.id, cover: s.file.cover, band: s.plan.band, ending: s.ending, score: s.score?.total ?? 0, of: s.score?.of ?? 0, stars: s.score?.stars ?? 0,
    marks: (s.score?.marks ?? []).map(({ line, got, of }) => ({ line, got, of })),
    asked: ids.length, right: ids.filter(firstRight).length,
    crews: s.crews.map((c) => ({ name: c.name, gems: c.gems, riders: c.riders.map((r) => r.id) })),
    riders: s.crews.flatMap((c) => c.riders.filter((r) => !r.id.startsWith("crew-")).map((r) => ({ id: r.id, turns: r.turns, right: r.right }))),
    found: s.found.length - s.given.length, given: s.given.length, caught: s.caught, strikes: s.strikes, ended: s.ended,
    skills,
  };
}
