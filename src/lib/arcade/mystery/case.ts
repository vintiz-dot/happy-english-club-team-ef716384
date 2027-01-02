/**
 * The Midnight Guest: the rules of the class-screen mystery, with no screen in them (owner, 11 Dec 2026: "a murder
 * mystery game ... the clues must test for conceptual understanding, sentence structures grammar ... something
 * like 100 suspects, each clue reduces the suspects by half till there's just one left ... if the class tries to
 * eliminate the wrong suspect something scary happens ... have the suspects pleading their case when it's down to
 * 4 suspects. have them try to trick the students").
 *
 * Kept child-safe: nobody is hurt in this hotel. Something has been taken, or someone has vanished and is found
 * safe at the end; the fright is thunder, the lights going out and the culprit nearly getting away.
 *
 * One game:
 *   brief   the case is told; 32, 64 or 128 guests hang on the wall, one of each kind (cast.ts).
 *   lock    each clue is locked. Crews take turns: the game names the next detective and shows one of the TEACHER'S
 *           questions on the arcade's own question card (QuestionGate: think time, a hint and one more try, "say
 *           it together" in the younger bands, the teacher's keys, then the answer with its explanation). A right
 *           answer opens a lock. A question that ends unanswered forces the lock: the clock moves one strike
 *           nearer midnight, and the question comes back later.
 *   echo    final rounds only: the right answer and its reason after a guest's answer was trusted or believed.
 *   clue    the clue is read: one English sentence about the culprit (clues.ts, at the class's level). The whole
 *           class decides which half of the room can go home.
 *   scare   they sent the wrong half home: the lights go out. The Inspector stops it, the key words are lit, and
 *           the class reads again. A second wrong reading and the Inspector reads it for them.
 *   sweep   the innocent leave; what the sentence meant is said. The guests left grow on the wall.
 *   pleas   four guests left: each pleads. From here the GUESTS shout out answers to the questions, some true and
 *           some a trick (trap.ts), and a guest may lie about what everyone can see to slip out with the innocent.
 *   the last clue is an ACCUSATION: two guests, and the class points at the culprit.
 *   unmask  the culprit is caught and owns up; or
 *   escape  the clock reached midnight first and the culprit got away (never in the youngest band).
 *   podium  the crews by evidence. Only crews are ranked, never a child.
 *
 * What the evidence report asked of these rules (deep-research/reports/"Game based learning for young ESL.md"):
 * accuracy is scored and never speed; the answer and its reason follow every question and every clue; a wrong
 * answer a guest pushed is always corrected on screen; one retry after a hint; the class answers the clues
 * together and crews are paid together for it; the answering child rotates and a crew is paid when every
 * detective has had a turn; no crew is paid double for being behind (research review, 11 Dec 2026); a missed question returns
 * after at least three others.
 *
 * The state is plain data and every function returns a new one. Randomness comes from the seed alone.
 */
import { CREW_LOOKS, GEMS, gemsFor } from "../crews";
import { shuffled } from "../judge";
import { answerKey, backNowIndex, pickBestIndex, pickDueIndex, spaceAnswers } from "../order";
import type { Band, Plan } from "../levels";
import type { AnswerBy, Question } from "../types";
import { cleared, cluesFor, makeCast, type Cast, type JobId, type Size, type TraitId } from "./cast";
import { clueLine, fib, groupName, iAm, withCulprit } from "./clues";
import { inSentence, trapOf, truthOf } from "./trap";

export type Tone = "gentle" | "spooky" | "thriller" | "murder";

export interface ToneText {
  /** who did it, as the clues name them */
  culprit: string;
  title: string;
  /** the case, three short lines */
  brief: string[];
  /** how hard the fright is: 1 a giggle in the dark, 2 thunder and a blackout, 3 the full storm */
  scare: 1 | 2 | 3;
  wrongRelease: string;
  wrongAccuse: string;
  fooled: string;
  confession: string;
  caught: string;
  escaped: string;
}

export const TONES: Record<Tone, ToneText> = {
  gentle: {
    culprit: "the Cake Snatcher", title: "The Case of the Missing Cake", scare: 1,
    brief: ["It is a stormy night at Hotel Midnight.", "The giant birthday cake is GONE!", "One of the guests took it. Who?"],
    wrongRelease: "Uh-oh! The Cake Snatcher is giggling in the dark!",
    wrongAccuse: "Not me! The Cake Snatcher is still giggling!",
    fooled: "Hee hee! You believed it!",
    confession: "I only wanted one bite... and then I ate it all! I'm sorry!",
    caught: "The Cake Snatcher bakes a new cake for everyone.",
    escaped: "The Cake Snatcher tiptoes away with the last slice!",
  },
  spooky: {
    culprit: "the thief", title: "The Case of the Moon Diamond", scare: 2,
    brief: ["At midnight the lights went out at Hotel Midnight.", "When they came back, the Moon Diamond was gone.", "The thief is still in this room."],
    wrongRelease: "The lights go out! The thief almost slipped away!",
    wrongAccuse: "It wasn't me! The real thief is laughing in the dark!",
    fooled: "Ha ha! You believed me!",
    confession: "I wanted to see it shine, just once. I'll put it back!",
    caught: "The Moon Diamond is back in its case.",
    escaped: "A window bangs open. The thief is gone... for now.",
  },
  thriller: {
    culprit: "the Midnight Guest", title: "The Case of the Vanishing Professor", scare: 3,
    brief: ["At midnight every light in Hotel Midnight went out.", "When they came back, Professor Quill had vanished.", "Nobody has left the building. One of these guests knows where he is."],
    wrongRelease: "WRONG GUESTS, DETECTIVES.",
    wrongAccuse: "YOU HAVE THE WRONG ONE.",
    fooled: "You believed every word. Tick, tock, detectives.",
    confession: "He's in the clock tower, safe and sound! I only wanted to win the chess final.",
    caught: "Professor Quill is found in the clock tower, safe, and rather hungry.",
    escaped: "The clock strikes twelve. A door slams. The Midnight Guest is gone, and the case stays open.",
  },
  // Owner, 11 Dec 2026, on the card "Keep the mystery harmless, or make it a real murder story?": "Real murder,
  // oldest classes only" (SKY 1, Jupiter, Sun). A guest is found dead; nothing is shown and nothing is described:
  // no body on the screen, no weapon, no blood, no method. It is never the default: the screen asks for it only for
  // a class whose OWN level is in the two top bands (storyFor), and the teacher can switch it off before the start.
  murder: {
    culprit: "the murderer", title: "Murder at Hotel Midnight", scare: 3,
    brief: ["At midnight every light in Hotel Midnight went out.", "When they came back, Lord Ashby lay dead in the library.", "Nobody has left the building. The murderer is in this room."],
    wrongRelease: "WRONG GUESTS. THE MURDERER IS STILL HERE.",
    wrongAccuse: "YOU HAVE THE WRONG ONE.",
    fooled: "You believed every word. Tick, tock, detectives.",
    confession: "Yes, it was me. He was going to close the hotel for ever. I could not let him.",
    caught: "Inspector Wick leads the murderer away. Hotel Midnight is safe again.",
    escaped: "The clock strikes twelve. A door slams. The murderer is gone, and the case stays open.",
  },
};

/** The tone a class gets unless the teacher asks for a softer one. */
export const toneFor = (band: Band): Tone => (band === 0 ? "gentle" : band === 1 ? "spooky" : "thriller");
/** The youngest band is always gentle, the next never gets the full storm, and only the two top bands may be given the murder story. */
export function toneAllowed(band: Band, want: Tone | null | undefined): Tone {
  const base = toneFor(band);
  if (!want) return base;
  const rank: Tone[] = ["gentle", "spooky", "thriller", "murder"];
  const cap = band === 0 ? 0 : band === 1 ? 1 : 3;
  return rank[Math.min(cap, rank.indexOf(want))];
}
/**
 * The story a class starts with. `ownBand` is the band of the class's OWN level (its book and ages), which is not
 * always the band it plays at: a younger class set to "Harder" plays at a higher band and must still not get the
 * murder story. Unknown (null) counts as young.
 */
export function storyFor(band: Band, ownBand: Band | null): Tone {
  return band >= 2 && ownBand != null && ownBand >= 2 ? "murder" : toneFor(band);
}

export interface Detective { id: string; name: string; turns: number; right: number; run: number; form: 1 | 2 | 3 }

export interface Crew {
  id: number;
  name: string;
  colour: string;
  riders: Detective[];
  next: number;
  /** the crew's score, in the arcade's gems (crews.ts prices a right answer) */
  gems: number;
  fromLocks: number;
  fromClues: number;
  /** first-try right answers in a row */
  streak: number;
  fullCrew: boolean;
}

export type Phase = "brief" | "lock" | "echo" | "clue" | "scare" | "sweep" | "pleas" | "unmask" | "escape" | "podium";

/** A guest shouting out an answer in the final rounds. */
export interface Claim {
  by: number;
  /** what the guest says the answer is */
  text: string;
  /** it is the wrong answer */
  trick: boolean;
  /** what the crew decided, once it has */
  ruled: "trust" | "trick" | null;
}

export interface Turn {
  round: number;
  lock: number;
  crew: number;
  rider: string;
  q: Question;
  claim: Claim | null;
}

export interface Outcome {
  ok: boolean;
  gems: number;
  /** the lock was forced: the clock moved, and the question will come back */
  forced: boolean;
  fullCrew: boolean;
  crew: number;
  rider: string;
  /** final rounds: a trick was caught / the crew fell for one / a true answer was called a trick */
  caught: boolean;
  fooled: boolean;
  falseAlarm: boolean;
  skipped: boolean;
}

export interface Group { value: boolean; name: string; ids: number[] }

export interface Clue {
  round: number;
  trait: TraitId;
  /** what is true of the culprit */
  value: boolean;
  text: string;
  key: string[];
  explain: string;
  focus: string;
  /** the two halves of the room, in the order the buttons show them */
  groups: [Group, Group];
  /** the last clue: two guests, and the class points at the culprit */
  accuse: boolean;
  /** a guest who speaks up while the class decides */
  heckle: { by: number; text: string; trick: boolean } | null;
}

export interface Scare {
  kind: "wrong-release" | "wrong-accuse" | "fooled" | "false-alarm";
  level: 1 | 2 | 3;
  line: string;
  /** the guest at the middle of it, if there is one */
  by: number | null;
}

export interface Plea { by: number; text: string }

export interface AnswerLog { q: string; rider: string; crew: number; ok: boolean; tryNo: number; by: AnswerBy; together: boolean; cross: boolean; teacher: boolean; skill: string }
export interface ReadLog { round: number; trait: TraitId; focus: string; tries: number; ok: boolean }

export interface Config {
  players: { id: string; name: string }[];
  crews: number;
  questions: Question[];
  plan: Plan;
  seed: number;
  /** guests on the wall; fewer if the set is too short */
  size?: Size;
  /** questions to earn each clue, 1 to 3 */
  locks?: number;
  /** a softer story than the class's own */
  tone?: Tone | null;
}

export interface CaseState {
  phase: Phase;
  plan: Plan;
  tone: Tone;
  size: Size;
  rounds: number;
  locks: number;
  questions: Question[];
  cast: Cast;
  /** guests still in the room */
  still: number[];
  /** the clue being earned, from 1 */
  round: number;
  /** locks done in this round */
  lock: number;
  crews: Crew[];
  turn: number;
  pool: string[];
  missed: { id: string; at: number }[];
  /** questions asked so far (a missed one coming back counts again) */
  asked: number;
  recent: string[];
  current: Turn | null;
  last: Outcome | null;
  clue: Clue | null;
  clueTries: number;
  scare: Scare | null;
  sweep: { gone: number[]; forced: boolean; tries: number } | null;
  pleas: Plea[] | null;
  pleasDone: boolean;
  /** strikes of the clock; at `limit` it is midnight */
  strikes: number;
  limit: number | null;
  /** guests who have not shouted an answer yet */
  speakers: number[];
  tricks: number;
  truths: number;
  log: AnswerLog[];
  reads: ReadLog[];
  ending: "caught" | "escaped" | null;
  rs: number;
}

/** This game's own extras, beside the arcade's price for a right answer: catching a trick, and reading a clue. */
export const BONUS = { caught: 100, clueFirst: 100, clueRetry: 50 };

const copy = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

function rand(s: { rs: number }): number {
  let a = s.rs | 0; a = (a + 0x6d2b79f5) | 0; s.rs = a;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** The game that fits a set: as many guests and locks as asked for, fewer when there are not the questions. */
export function fit(questions: number, size: Size = 128, locks = 2): { size: Size; locks: number; rounds: number } {
  let sz: Size = size === 32 || size === 64 ? size : 128;
  while (sz > 32 && questions < cluesFor(sz)) sz = (sz / 2) as Size;
  const rounds = cluesFor(sz);
  const want = Math.max(1, Math.min(3, Math.round(locks) || 2));
  return { size: sz, rounds, locks: Math.max(1, Math.min(want, Math.floor(questions / rounds) || 1)) };
}

/** The guests and locks for "about this many questions" (the arcade's one length setting, ModeProps.gates). */
export function fitGates(questions: number, gates: number, band: Band = 2, solo = false): { size: Size; locks: number; rounds: number } {
  const g = Math.max(5, Math.round(gates) || 14);
  // one child at home (a mission, ten questions at most): the small hotel, whose faces can be read on a phone, and
  // never more questions than the mission was given
  if (solo) return fit(questions, 32, g >= 2 * cluesFor(32) ? 2 : 1);
  // the youngest classes always get the small hotel: five clues, and faces big enough to point at from the mat
  const size: Size = band === 0 || g < 8 ? 32 : g < 12 ? 64 : 128;
  const rounds = cluesFor(size);
  return fit(questions, size, Math.max(1, Math.min(3, Math.round(g / rounds))));
}

export function start(cfg: Config): CaseState {
  const f = fit(cfg.questions.length, cfg.size, cfg.locks);
  const seed = (cfg.seed >>> 0) || 1;
  const band = cfg.plan.band;
  const turns = f.rounds * f.locks + f.rounds;
  const s: CaseState = {
    phase: "brief", plan: cfg.plan, tone: toneAllowed(band, cfg.tone), size: f.size, rounds: f.rounds, locks: f.locks,
    questions: cfg.questions, cast: makeCast(f.size, seed), still: Array.from({ length: f.size }, (_, i) => i), round: 0, lock: 0,
    crews: [], turn: 0, pool: spaceAnswers(cfg.questions).map((q) => q.id), missed: [], asked: 0, recent: [], current: null, last: null, clue: null, clueTries: 0,
    scare: null, sweep: null, pleas: null, pleasDone: false, strikes: 0,
    // the youngest band cannot lose the culprit: the clock is only there to be heard
    limit: band === 0 ? null : Math.max(4, Math.round(turns * (band === 1 ? 0.6 : band === 2 ? 0.5 : 0.45))),
    speakers: [], tricks: 0, truths: 0, log: [], reads: [], ending: null, rs: seed ^ 0x9e3779b9,
  };
  const n = Math.max(1, Math.min(4, Math.round(cfg.crews) || 2, Math.max(1, cfg.players.length)));
  const order = shuffled(cfg.players, () => rand(s));
  for (let i = 0; i < n; i++) s.crews.push({ id: i, ...CREW_LOOKS[i], riders: [], next: 0, gems: 0, fromLocks: 0, fromClues: 0, streak: 0, fullCrew: false });
  order.forEach((p, i) => s.crews[i % n].riders.push({ id: p.id, name: p.name, turns: 0, right: 0, run: 0, form: 2 }));
  for (const c of s.crews) if (!c.riders.length) c.riders.push({ id: `crew-${c.id}`, name: c.name, turns: 0, right: 0, run: 0, form: 2 });
  return s;
}

export const detectiveOf = (s: CaseState, id: string): Detective | null => {
  for (const c of s.crews) for (const r of c.riders) if (r.id === id) return r;
  return null;
};
const question = (s: CaseState, id: string) => s.questions.find((q) => q.id === id) ?? null;
export const culpritOf = (s: CaseState) => s.cast.suspects[s.cast.culprit];
export const toneOf = (s: CaseState): ToneText => TONES[s.tone];
/** The final rounds: four guests or fewer, and the guests have taken over the questions. */
export const crossExam = (s: CaseState) => s.still.length <= 4;

/** Could a guest push a wrong answer to this one? (No dice are rolled: only what the question itself allows.) */
const canTrick = (q: Question) => truthOf(q) != null && (!!q.trap || q.type === "choose" || q.type === "fix" || q.type === "order");

/** The next question: a missed one whose turn has come back, else the unused one nearest the detective's form. */
function pickQuestion(s: CaseState, form: number, cross: boolean): Question | null {
  const prevQ = s.current?.q ?? (s.recent.length ? question(s, s.recent[s.recent.length - 1]) : null);
  const lastKey = answerKey(prevQ);
  const back = backNowIndex(s.pool, (id) => question(s, id), lastKey, s.asked, s.rounds * s.locks);
  if (back >= 0) return question(s, s.pool.splice(back, 1)[0]);
  const due = pickDueIndex(s.missed, (id) => question(s, id), lastKey, (m) => s.asked - m.at >= 4);
  if (due >= 0 && (s.pool.length === 0 || s.asked % 3 === 0)) {
    const [m] = s.missed.splice(due, 1);
    return question(s, m.id);
  }
  if (!s.pool.length && !s.missed.length) {
    // every question has been asked: they come round again, the ones just asked last
    const fresh = s.questions.filter((q) => !s.recent.includes(q.id));
    s.pool = spaceAnswers(fresh.length ? fresh : s.questions, () => rand(s), lastKey).map((q) => q.id);
  }
  if (s.pool.length) {
    // a guest needs a wrong answer to push: in the final rounds a question that has one comes first
    const best = pickBestIndex(
      s.pool,
      (id) => question(s, id),
      lastKey,
      (q) => Math.abs((q.level ?? 2) - form) + (cross && !canTrick(q) ? 5 : 0),
    );
    const [id] = s.pool.splice(best, 1);
    return question(s, id);
  }
  if (s.missed.length) {
    const idx = pickDueIndex(s.missed, (id) => question(s, id), lastKey, () => true);
    const [m] = s.missed.splice(Math.max(0, idx), 1);
    return question(s, m.id);
  }
  return null;
}


function nextLock(s: CaseState): boolean {
  const crew = s.crews[s.turn];
  const rider = crew.riders[crew.next];
  const cross = crossExam(s);
  const q = pickQuestion(s, rider.form, cross);
  if (!q) return false;
  s.asked++;
  s.recent = [...s.recent, q.id].slice(-3);
  crew.next = (crew.next + 1) % crew.riders.length;
  rider.turns++;
  let claim: Claim | null = null;
  if (cross) {
    const truth = truthOf(q);
    if (truth != null) {
      const trap = trapOf(q, s.questions, () => rand(s));
      // about half are tricks, and never three of one kind in a row
      const trick = trap != null && (s.tricks <= s.truths - 1 ? true : s.tricks >= s.truths + 2 ? false : rand(s) < 0.6);
      if (trick) s.tricks++; else s.truths++;
      if (!s.speakers.length) s.speakers = shuffled(s.still, () => rand(s));
      // guests about to leave speak first, so that all four are heard and the last two face each other
      const leaving = s.clue ? new Set(cleared(s.cast, s.still, s.clue.trait)) : new Set<number>();
      const at = Math.max(0, s.speakers.findIndex((id) => s.still.length > 2 && leaving.has(id)));
      const [by] = s.speakers.splice(at, 1);
      claim = { by, text: inSentence(q, trick ? trap! : truth), trick, ruled: null };
    }
  }
  s.current = { round: s.round, lock: s.lock, crew: crew.id, rider: rider.id, q, claim };
  s.turn = (s.turn + 1) % s.crews.length;
  return true;
}

function buildClue(s: CaseState): Clue {
  const trait = s.cast.order[s.round - 1];
  const value = culpritOf(s).bits[trait];
  const band = s.plan.band;
  const line = clueLine(trait, value, band, rand(s));
  const name = toneOf(s).culprit;
  const ids = (v: boolean) => s.still.filter((id) => s.cast.suspects[id].bits[trait] === v);
  const g = (v: boolean): Group => ({ value: v, name: groupName(trait, v, band), ids: ids(v) });
  const groups: [Group, Group] = rand(s) < 0.5 ? [g(true), g(false)] : [g(false), g(true)];
  const accuse = s.still.length === 2;
  let heckle: Clue["heckle"] = null;
  if (s.still.length <= 4) {
    // a guest speaks up: an innocent one says a true thing, or a guest who fits the clue lies about what all can see
    const trick = rand(s) < 0.6;
    const from = ids(trick ? value : !value);
    const by = from[Math.floor(rand(s) * from.length)];
    const text = trick
      ? `${fib(trait, value, band)} ${accuse ? "It wasn't me!" : "So I can go home!"}`
      : `${iAm(trait, !value, band)}. ${accuse ? "It wasn't me!" : "Can I go home now?"}`;
    heckle = { by, text, trick };
  }
  return { round: s.round, trait, value, text: withCulprit(line.text, name), key: line.key, explain: withCulprit(line.explain, name), focus: line.focus, groups, accuse, heckle };
}

function openRound(s: CaseState) {
  s.round++;
  s.lock = 0;
  s.clueTries = 0;
  s.sweep = null;
  s.scare = null;
  s.last = null;
  s.clue = buildClue(s);
  if (!nextLock(s)) { s.current = null; s.phase = "clue"; return; }
  s.phase = "lock";
}

/** The case has been told: the first lock. */
export function begin(state: CaseState): CaseState {
  if (state.phase !== "brief") return state;
  const s = copy(state);
  openRound(s);
  return s;
}

const midnight = (s: CaseState) => s.limit != null && s.strikes >= s.limit;
const strike = (s: CaseState) => { s.strikes = s.limit == null ? Math.min(s.strikes + 1, 11) : Math.min(s.limit, s.strikes + 1); };

function pay(crew: Crew, gems: number): number {
  crew.gems += gems; crew.fromLocks += gems;
  return gems;
}

/**
 * What a game played alone at home can bring: the database keeps no more than this for each question asked
 * (arcade_mission_finish, `gems_per_question`), so the screen never shows a child more than is kept.
 */
export const HOME = { gemsPerQuestion: 400 };
function homeCap(s: CaseState) {
  if (!s.plan.solo) return;
  const most = HOME.gemsPerQuestion * Math.max(1, new Set(s.log.map((l) => l.q)).size);
  for (const c of s.crews) if (c.gems > most) c.gems = most;
}

function fullCrew(crew: Crew): boolean {
  if (crew.fullCrew || crew.riders.length < 2 || !crew.riders.every((r) => r.turns > 0)) return false;
  crew.fullCrew = true;
  crew.gems += GEMS.fullCrew; crew.fromLocks += GEMS.fullCrew;
  return true;
}

const blank = (t: Turn): Outcome => ({ ok: false, gems: 0, forced: false, fullCrew: false, crew: t.crew, rider: t.rider, caught: false, fooled: false, falseAlarm: false, skipped: false });

/** After a lock is done with: the next lock of this clue, or the clue itself, or midnight. */
function advance(s: CaseState) {
  s.lock++;
  if (midnight(s)) { s.ending = "escaped"; s.current = null; s.phase = "escape"; return; }
  if (s.lock < s.locks && nextLock(s)) { s.phase = "lock"; return; }
  s.current = null;
  s.phase = "clue";
}

/** How the arcade's question card ended (QuestionGate's result, or the same from a test). */
export interface Result { ok: boolean; tryNo: number; together: boolean; by?: AnswerBy; teacher?: boolean; skipped?: boolean }

/** The question card has finished: the class has seen the answer and its explanation. */
export function resolve(state: CaseState, r: Result): CaseState {
  const t0 = state.current;
  if (state.phase !== "lock" || !t0) return state;
  if (t0.claim && !t0.claim.ruled) return state;
  const s = copy(state);
  const t = s.current!;
  const crew = s.crews[t.crew];
  const rider = detectiveOf(s, t.rider)!;
  const cross = !!t.claim;
  if (r.skipped) {
    // the teacher passed it on (a slip in the sheet): no gems, no strike
    s.last = { ...blank(t), skipped: true, caught: cross };
    advance(s);
    return s;
  }
  s.log.push({ q: t.q.id, rider: rider.id, crew: crew.id, ok: r.ok, tryNo: r.tryNo, by: r.by ?? "say", together: r.together, cross, teacher: !!r.teacher, skill: t.q.skill ?? "" });
  if (r.ok) {
    const gems = pay(crew, gemsFor(t.q, r, crew.streak));
    if (!r.together) {
      rider.right++;
      if (r.tryNo === 1) { crew.streak++; rider.run++; if (rider.run >= 2 && rider.form < 3) rider.form = (rider.form + 1) as 2 | 3; }
      else { crew.streak = 0; rider.run = 0; }
    }
    s.last = { ...blank(t), ok: true, gems, caught: cross, fullCrew: fullCrew(crew) };
  } else {
    // the lock is forced: it costs the class a strike of the clock, and the question will come back
    crew.streak = 0; rider.run = 0;
    if (rider.form > 1) rider.form = (rider.form - 1) as 1 | 2;
    strike(s);
    s.missed.push({ id: t.q.id, at: s.asked });
    s.last = { ...blank(t), forced: true, caught: cross };
  }
  homeCap(s);
  advance(s);
  return s;
}

/** Final rounds: the crew says whether the guest's answer is to be trusted. */
export function rule(state: CaseState, verdict: "trust" | "trick"): CaseState {
  const t0 = state.current;
  if (state.phase !== "lock" || !t0?.claim || t0.claim.ruled) return state;
  const s = copy(state);
  const t = s.current!;
  const claim = t.claim!;
  const crew = s.crews[t.crew];
  const rider = detectiveOf(s, t.rider)!;
  claim.ruled = verdict;
  if (claim.trick && verdict === "trick") {
    // caught: paid for the catch, and now the crew must give the right answer on the question card
    pay(crew, BONUS.caught);
    homeCap(s);
    return s;
  }
  const log = (ok: boolean) => s.log.push({ q: t.q.id, rider: rider.id, crew: crew.id, ok, tryNo: 1, by: "tap", together: false, cross: true, teacher: false, skill: t.q.skill ?? "" });
  if (!claim.trick && verdict === "trust") {
    log(true);
    const gems = pay(crew, gemsFor(t.q, { ok: true, tryNo: 1, together: false }, crew.streak));
    rider.right++; rider.run++; crew.streak++;
    s.last = { ...blank(t), ok: true, gems, fullCrew: fullCrew(crew) };
    homeCap(s);
    s.phase = "echo";
    return s;
  }
  // the crew believed a trick, or called a true answer a trick: the clock moves, and the fright comes first
  log(false);
  rider.run = 0; crew.streak = 0;
  strike(s);
  if (claim.trick) s.missed.push({ id: t.q.id, at: s.asked });
  s.last = { ...blank(t), fooled: claim.trick, falseAlarm: !claim.trick, forced: true };
  const tone = toneOf(s);
  s.scare = claim.trick
    ? { kind: "fooled", level: tone.scare, line: tone.fooled, by: claim.by }
    : { kind: "false-alarm", level: 1, line: "But I was telling the truth!", by: claim.by };
  s.phase = "scare";
  return s;
}

function sweepOut(s: CaseState, forced: boolean) {
  const clue = s.clue!;
  const gone = cleared(s.cast, s.still, clue.trait);
  s.still = s.still.filter((id) => !gone.includes(id));
  s.speakers = s.speakers.filter((id) => s.still.includes(id));
  s.sweep = { gone, forced, tries: s.clueTries + (forced ? 0 : 1) };
  s.reads.push({ round: clue.round, trait: clue.trait, focus: clue.focus, tries: s.sweep.tries, ok: !forced });
  if (!forced) {
    // the class read it together, so every crew is paid together
    const g = s.clueTries === 0 ? BONUS.clueFirst : BONUS.clueRetry;
    for (const c of s.crews) { c.gems += g; c.fromClues += g; }
    homeCap(s);
  }
  s.scare = null;
  s.phase = "sweep";
}

function wrongRead(s: CaseState, kind: "wrong-release" | "wrong-accuse", by: number | null) {
  const tone = toneOf(s);
  s.clueTries++;
  strike(s);
  s.scare = { kind, level: tone.scare, line: kind === "wrong-accuse" ? tone.wrongAccuse : tone.wrongRelease, by };
  s.phase = "scare";
}

/** The class sends one half of the room home: `value` names the half (the guests for whom the trait is `value`). */
export function release(state: CaseState, value: boolean): CaseState {
  if (state.phase !== "clue" || !state.clue || state.clue.accuse) return state;
  const s = copy(state);
  if (value !== s.clue!.value) sweepOut(s, false);
  else wrongRead(s, "wrong-release", null);
  return s;
}

/** The last clue: the class points at one of the two guests left. */
export function accuse(state: CaseState, id: number): CaseState {
  if (state.phase !== "clue" || !state.clue?.accuse || !state.still.includes(id)) return state;
  const s = copy(state);
  if (id === s.cast.culprit) sweepOut(s, false);
  else wrongRead(s, "wrong-accuse", id);
  return s;
}

function plead(s: CaseState) {
  s.pleas = shuffled(s.still, () => rand(s)).map((by) => ({ by, text: PLEAS[s.cast.suspects[by].job] }));
  s.speakers = [];
  s.current = null;
  s.phase = "pleas";
}

/** On from a screen that only shows something: the answer, the fright, the guests leaving, the pleas, the ending. */
export function proceed(state: CaseState): CaseState {
  const p = state.phase;
  if (p !== "echo" && p !== "scare" && p !== "sweep" && p !== "pleas" && p !== "unmask" && p !== "escape") return state;
  const s = copy(state);
  if (p === "scare") {
    const k = s.scare!.kind;
    s.scare = null;
    // a trick believed is never left standing: the right answer and its reason come next
    if (k === "fooled" || k === "false-alarm") { s.phase = "echo"; return s; }
    if (midnight(s)) { s.ending = "escaped"; s.phase = "escape"; return s; }
    if (s.clueTries >= 2) sweepOut(s, true);
    else s.phase = "clue";
    return s;
  }
  if (p === "echo") { advance(s); return s; }
  if (p === "sweep") {
    if (s.still.length <= 1) { s.ending = "caught"; s.phase = "unmask"; return s; }
    if (s.still.length === 4 && !s.pleasDone) { plead(s); return s; }
    openRound(s);
    return s;
  }
  if (p === "pleas") { s.pleasDone = true; openRound(s); return s; }
  s.phase = "podium";
  return s;
}

/** One line from each of the last four. Short, and in words the class knows. */
export const PLEAS: Record<JobId, string> = {
  baker: "I was baking bread all night. Smell my hands!",
  pilot: "I fly planes. I never walked past that room!",
  painter: "I was painting the storm. Look, the paint is still wet!",
  singer: "I was singing in my room. Everybody heard me!",
  doctor: "I am a doctor. I help people. It wasn't me!",
  magician: "I make rabbits disappear. Nothing else, I promise!",
  gardener: "I was in the garden with my flowers. Ask the roses!",
  sailor: "I only came here by boat an hour ago!",
  teacher: "I am a teacher. Teachers never tell lies!",
  dancer: "I was dancing in the ballroom all evening!",
  writer: "I was writing my book. I didn't leave my desk once!",
  clockmaker: "I was fixing the big clock. It wasn't me, tick-tock!",
  explorer: "I climb mountains. I don't need to do bad things!",
  librarian: "Shh! I was reading quietly in the library.",
  drummer: "I was playing my drums. You must have heard me!",
  chef: "I was cooking soup for everyone. Soup, not trouble!",
};

export const JOB_NAME: Record<JobId, string> = {
  baker: "the baker", pilot: "the pilot", painter: "the painter", singer: "the singer", doctor: "the doctor", magician: "the magician", gardener: "the gardener", sailor: "the sailor",
  teacher: "the teacher", dancer: "the dancer", writer: "the writer", clockmaker: "the clockmaker", explorer: "the explorer", librarian: "the librarian", drummer: "the drummer", chef: "the chef",
};

// ------------------------------------------------------------------ the end

export function standings(s: CaseState): { crew: Crew; place: number }[] {
  const sorted = s.crews.slice().sort((a, b) => b.gems - a.gems || a.id - b.id);
  let place = 0;
  return sorted.map((crew, i) => {
    if (i === 0 || crew.gems < sorted[i - 1].gems) place = i + 1;
    return { crew, place };
  });
}

/** How well the CLASS did, one to three: the culprit caught with the clock hardly moved is three. Escaped is none. */
export function classStars(s: CaseState): 0 | 1 | 2 | 3 {
  if (s.ending !== "caught") return 0;
  const room = s.limit ?? s.rounds * s.locks + s.rounds;
  return s.strikes <= Math.max(1, Math.round(room * 0.2)) ? 3 : s.strikes <= Math.round(room * 0.6) ? 2 : 1;
}

/** Minutes to midnight on the hotel's clock: 12 at the start, 0 when the culprit gets away. */
export function minutesLeft(s: CaseState): number {
  const room = s.limit ?? 12;
  return Math.max(0, Math.round((12 * (room - Math.min(room, s.strikes))) / room));
}

export interface CaseSummary {
  game: "midnight_guest";
  band: number;
  tone: Tone;
  guests: number;
  clues: number;
  ending: "caught" | "escaped" | null;
  stars: number;
  strikes: number;
  /** questions asked, counted once each, and those right on the first try (the arcade's two numbers) */
  asked: number;
  right: number;
  crews: { name: string; gems: number; riders: string[] }[];
  riders: { id: string; turns: number; right: number }[];
  answers: { q: string; rider: string; ok: boolean; tryNo: number; by: AnswerBy; together: boolean; cross: boolean; teacher: boolean }[];
  /** how the class read each clue: the language it turned on, and on which try they had it */
  reads: ReadLog[];
  /** right first time out of asked, by the teacher's own Skill column */
  skills: Record<string, { asked: number; right: number }>;
}

/** What is kept of a finished game (arcade_plays.summary). */
export function summary(s: CaseState): CaseSummary {
  const ids = [...new Set(s.log.map((l) => l.q))];
  const firstRight = (id: string) => { const l = s.log.find((x) => x.q === id); return !!l && l.ok && l.tryNo === 1 && !l.together; };
  const skills: CaseSummary["skills"] = {};
  for (const id of ids) {
    const k = (s.log.find((l) => l.q === id)?.skill ?? "").trim();
    if (!k) continue;
    skills[k] ??= { asked: 0, right: 0 };
    skills[k].asked++;
    if (firstRight(id)) skills[k].right++;
  }
  return {
    game: "midnight_guest", band: s.plan.band, tone: s.tone, guests: s.size, clues: s.reads.length, ending: s.ending, stars: classStars(s), strikes: s.strikes,
    asked: ids.length, right: ids.filter(firstRight).length,
    crews: s.crews.map((c) => ({ name: c.name, gems: c.gems, riders: c.riders.map((r) => r.id) })),
    riders: s.crews.flatMap((c) => c.riders.filter((r) => !r.id.startsWith("crew-")).map((r) => ({ id: r.id, turns: r.turns, right: r.right }))),
    answers: s.log.map(({ q, rider, ok, tryNo, by, together, cross, teacher }) => ({ q, rider, ok, tryNo, by, together, cross, teacher })),
    reads: s.reads,
    skills,
  };
}
