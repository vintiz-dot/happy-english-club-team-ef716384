/**
 * cat-engine — the arithmetic of Defend My Level's adaptive test (owner, 5 Dec 2026).
 *
 * Pure: imports nothing, so the edge function and node tests run the same code
 * (scripts/pgtest/defend-cat-engine.test.mjs simulates thousands of children).
 *
 * THE MODEL. Rasch (one-parameter IRT) with a fixed allowance for guessing.
 * The chance a child of ability theta KNOWS a question of difficulty b is
 * 1 / (1 + e^-(theta - b)) (pKnow). Every question has four answers, so a
 * child who does not know it still gets it right some of the time: the chance
 * of a right answer is GUESS + (1 - GUESS) * pKnow (pCorrect). Ability and
 * difficulty share one scale, in logits.
 *
 * WHY THE GUESSING ALLOWANCE (10 Dec 2026). The first version scored a right
 * answer as knowledge every time. On simulated children who guess when they
 * do not know, it put the ability 0.6 logits too high and about half the
 * children one level too high. With the allowance a lucky guess on a hard
 * question counts for little, and the bias is gone
 * (defend-cat-engine.test.mjs holds both, and that a wrong GUESS of 0.1 or
 * 0.25 in the children still gives the right level).
 *
 * THE SCALE AND CEFR. A child ENTERS level L at theta = LEVEL_CUTS[L]
 * (A1 -2, A2 -1, B1 0, B2 1, C1 2; below -2 is Pre-A1). A question written
 * for level L starts at the difficulty a child just entering L knows 6 times
 * in 10 (ENTRY_P; with guesses that is about 2 right in 3), i.e.
 * b = cut - ln(0.6 / 0.4). That prior is all a new question has;
 * calibrateItem re-measures it from real answers.
 *
 * THE TEST. After each answer the ability is re-estimated (EAP: the mean of
 * the posterior over a grid; the reported one with a prior that is the same
 * for every child, CAT_RULES.scorePrior, never the level being defended). The
 * next question is the one that tells most at that ability (Fisher
 * information, itemInfo), from the skill furthest behind its share of the test,
 * picked at random among the best few so the same questions are not always
 * shown (randomesque exposure control). The test stops when one level is
 * clear or the margin of error is small enough, between MIN and MAX questions.
 * Four-answer questions tell less than the plain Rasch arithmetic says, so
 * most tests run to MAX; a child plainly at the top or bottom stops early.
 */

export const CAT_LEVELS = ["Pre-A1", "A1", "A2", "B1", "B2", "C1"] as const;
export type CatLevel = (typeof CAT_LEVELS)[number];
export type CatSkill = "grammar" | "vocabulary" | "reading" | "listening";
export const CAT_SKILLS: CatSkill[] = ["grammar", "vocabulary", "reading", "listening"];

/** The ability at which a child enters each level. */
export const LEVEL_CUTS: Record<Exclude<CatLevel, "Pre-A1">, number> = { A1: -2, A2: -1, B1: 0, B2: 1, C1: 2 };
/** A child entering a level knows that level's questions this often (before lucky guesses). */
export const ENTRY_P = 0.6;
/**
 * How often a child who does not know a four-answer question gets it right.
 * Blind guessing is 0.25; real children are drawn to the wrong answers a
 * weaker learner would choose, so measured values sit a little lower.
 */
export const GUESS = 0.2;

export const CAT_RULES = {
  /** Fewer than this many scored questions never gives a result. */
  minItems: 12,
  /** The test stops at this many scored questions whatever happens. */
  maxItems: 30,
  /**
   * Stop when the standard error of the ability is at most this. Thirty four-answer questions reach about
   * 0.43 at best (itemInfo tops out near 0.17 a question), so today a test ends on a clear level or at
   * maxItems; this rule starts to bite if questions ever tell more (a longer test, or sharper questions).
   */
  semTarget: 0.32,
  /** ... or when one level holds at least this much of the posterior. */
  classifyProb: 0.9,
  /**
   * The level being defended only chooses WHERE THE TEST STARTS: questions are picked at an ability
   * estimated with a prior this wide around that level, so a child begins near what they are thought
   * to know and is not thrown about by the first answers.
   */
  priorSd: 1.5,
  /**
   * The ability that is REPORTED (and that stops the test) never sees the level being defended: its
   * prior is the same for every child, the middle of the scale and wide. Before 10 Dec 2026 one prior
   * did both jobs, and the same simulated child came out a third of a logit higher defending B2 than
   * defending A1 - the claim was helping to prove itself.
   */
  scorePrior: { mean: -0.5, sd: 2 },
  /** Randomesque: choose among this many most informative questions. */
  topK: 5,
  /** Unscored questions (status pretest) slipped into each test to measure them. */
  pretestPerTest: 3,
  /** The share of the scored test each skill should have. */
  skillMix: { grammar: 0.3, vocabulary: 0.25, reading: 0.25, listening: 0.2 } as Record<CatSkill, number>,
};

/** Writing caps the overall level: nobody is placed more than this many levels above their writing band. */
export const WRITING_CAP_LEVELS = 1;

const GRID: number[] = (() => {
  const g: number[] = [];
  for (let t = -6; t <= 6.0001; t += 0.05) g.push(Math.round(t * 100) / 100);
  return g;
})();

export const levelIndex = (l: string | null | undefined): number => (l ? (CAT_LEVELS as readonly string[]).indexOf(l) : -1);

/** The chance the child knows the answer (the Rasch curve). */
export function pKnow(theta: number, b: number): number {
  return 1 / (1 + Math.exp(-(theta - b)));
}

/** The chance of a right answer: knowing it, or a lucky guess. */
export function pCorrect(theta: number, b: number, guess: number = GUESS): number {
  return guess + (1 - guess) * pKnow(theta, b);
}

/** How much one answer tells about the ability (Fisher information). Less than Rasch's p(1-p): guesses are noise. */
export function itemInfo(theta: number, b: number, guess: number = GUESS): number {
  const p = pCorrect(theta, b, guess);
  const k = (p - guess) / (1 - guess);
  return k * k * ((1 - p) / p);
}

/** The difficulty a new question at this level starts with. */
export function priorDifficulty(level: string): number {
  const i = levelIndex(level);
  if (i < 0) throw new Error(`Unknown level ${level}`);
  const cut = i === 0 ? LEVEL_CUTS.A1 - 1 : LEVEL_CUTS[level as Exclude<CatLevel, "Pre-A1">];
  return round(cut - Math.log(ENTRY_P / (1 - ENTRY_P)), 3);
}

/** The middle of a level's band, where the prior for a child defending it sits. */
export function levelCentre(level: string): number {
  const i = levelIndex(level);
  if (i <= 0) return LEVEL_CUTS.A1 - 0.5;
  if (i === CAT_LEVELS.length - 1) return LEVEL_CUTS.C1 + 0.5;
  return LEVEL_CUTS[level as Exclude<CatLevel, "Pre-A1">] + 0.5;
}

export function levelOfTheta(theta: number): CatLevel {
  let out: CatLevel = "Pre-A1";
  for (const l of CAT_LEVELS.slice(1) as Exclude<CatLevel, "Pre-A1">[]) if (theta >= LEVEL_CUTS[l]) out = l;
  return out;
}

export interface ScoredAnswer {
  b: number;
  correct: boolean;
}

export interface Estimate {
  theta: number;
  sem: number;
  /** The posterior's share in each level band. */
  levelProbs: Record<CatLevel, number>;
}

/** EAP ability estimate from scored answers, with a normal prior. */
export function estimate(answers: ScoredAnswer[], priorMean: number, priorSd: number = CAT_RULES.priorSd): Estimate {
  const logw = GRID.map((t) => {
    let lw = -((t - priorMean) ** 2) / (2 * priorSd * priorSd);
    for (const a of answers) {
      const p = pCorrect(t, a.b);
      lw += Math.log(a.correct ? p : 1 - p);
    }
    return lw;
  });
  const max = Math.max(...logw);
  const w = logw.map((l) => Math.exp(l - max));
  const sum = w.reduce((s, x) => s + x, 0);
  const theta = GRID.reduce((s, t, i) => s + t * w[i], 0) / sum;
  const variance = GRID.reduce((s, t, i) => s + (t - theta) ** 2 * w[i], 0) / sum;
  const levelProbs = Object.fromEntries(CAT_LEVELS.map((l) => [l, 0])) as Record<CatLevel, number>;
  GRID.forEach((t, i) => { levelProbs[levelOfTheta(t)] += w[i] / sum; });
  for (const l of CAT_LEVELS) levelProbs[l] = round(levelProbs[l], 4);
  return { theta: round(theta, 4), sem: round(Math.sqrt(variance), 4), levelProbs };
}

export interface BankItem {
  id: string;
  skill: CatSkill;
  b: number;
  status: "live" | "pretest";
}

export type Rng = () => number;

/** A small seeded generator (mulberry32) for tests and repeatable simulations. */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface SelectInput {
  bank: BankItem[];
  /** Items already asked in this test. */
  asked: Set<string>;
  /** Items this child met in an earlier test: avoided while others remain. */
  seenBefore: Set<string>;
  /** Scored answers so far, by skill. */
  skillCounts: Record<CatSkill, number>;
  theta: number;
  /** Ask an unscored pretest question now. */
  pretestDue: boolean;
  rng: Rng;
}

export interface Selection {
  item: BankItem;
  scored: boolean;
}

/** The next question, or null when the bank has nothing left to ask. */
export function selectNext(input: SelectInput): Selection | null {
  const fresh = (it: BankItem) => !input.asked.has(it.id);
  const unseen = (it: BankItem) => !input.seenBefore.has(it.id);

  if (input.pretestDue) {
    // A pretest question near the child's ability (it tells us most about the question there).
    const near = input.bank.filter((it) => it.status === "pretest" && fresh(it) && unseen(it) && Math.abs(it.b - input.theta) <= 1.5);
    if (near.length) return { item: near[Math.floor(input.rng() * near.length)], scored: false };
  }

  const live = input.bank.filter((it) => it.status === "live" && fresh(it));
  if (!live.length) return null;
  const pool = live.some(unseen) ? live.filter(unseen) : live;

  // The skill furthest behind its share (among skills that still have questions).
  const total = CAT_SKILLS.reduce((s, k) => s + (input.skillCounts[k] || 0), 0) + 1;
  const available = CAT_SKILLS.filter((k) => pool.some((it) => it.skill === k));
  const skill = available
    .map((k) => ({ k, deficit: CAT_RULES.skillMix[k] * total - (input.skillCounts[k] || 0) }))
    .sort((a, b) => b.deficit - a.deficit || CAT_SKILLS.indexOf(a.k) - CAT_SKILLS.indexOf(b.k))[0]?.k;
  const candidates = pool.filter((it) => it.skill === skill);

  const info = (it: BankItem) => itemInfo(input.theta, it.b);
  const ranked = candidates.slice().sort((a, b) => info(b) - info(a)).slice(0, CAT_RULES.topK);
  return { item: ranked[Math.floor(input.rng() * ranked.length)], scored: true };
}

export type StopReason = "precise" | "level_clear" | "max_items" | "bank_exhausted";

/** Whether the test has measured enough, and why. */
export function shouldStop(scoredCount: number, est: Estimate): StopReason | null {
  if (scoredCount >= CAT_RULES.maxItems) return "max_items";
  if (scoredCount < CAT_RULES.minItems) return null;
  if (est.sem <= CAT_RULES.semTarget) return "precise";
  if (Math.max(...Object.values(est.levelProbs)) >= CAT_RULES.classifyProb) return "level_clear";
  return null;
}

/** The overall level after writing: never more than WRITING_CAP_LEVELS above the writing band. */
export function capByWriting(receptive: CatLevel, writingBand: CatLevel | null): { level: CatLevel; capped: boolean } {
  if (!writingBand) return { level: receptive, capped: false };
  const cap = levelIndex(writingBand) + WRITING_CAP_LEVELS;
  return levelIndex(receptive) > cap ? { level: CAT_LEVELS[cap], capped: true } : { level: receptive, capped: false };
}

/** The writing band from the rubric's per-criterion bands: their median, the lower one on a tie. */
export function writingBandOf(bands: string[]): CatLevel | null {
  const idx = bands.map(levelIndex).filter((i) => i >= 0).sort((a, b) => a - b);
  if (!idx.length) return null;
  return CAT_LEVELS[idx[Math.floor((idx.length - 1) / 2)]];
}

// ---- calibration ------------------------------------------------------------

export interface Observation {
  theta: number;
  correct: boolean;
}

export const CALIBRATION = {
  /** How far a teacher's level tag may be off, in logits (the prior on b). */
  priorSd: 1.0,
  /** Answers before a difficulty is re-measured at all. */
  minN: 5,
  /** Answers before a pretest question may become live, and before a fit check counts. */
  promoteN: 30,
  /** A question whose right answers do not go with higher ability is flagged for a person to look at. */
  minPointBiserial: 0.1,
};

export interface Calibration {
  b: number;
  se: number;
  n: number;
  pointBiserial: number | null;
  flagged: boolean;
}

/**
 * A question's difficulty from answers by children of known ability (their
 * final ability in that test): the most likely b given the answers and the
 * prior from its level tag (MAP). The prior matters less as answers come in.
 * Found on a grid of 0.01 logits within 4 of the prior: with the guessing
 * allowance the likelihood is not one smooth hill, and a grid cannot miss it.
 */
export function calibrateItem(priorB: number, obs: Observation[], priorSd: number = CALIBRATION.priorSd): Calibration {
  let best = priorB, bestLp = -Infinity;
  for (let k = -400; k <= 400; k++) {
    const cand = priorB + k / 100;
    let lp = -((cand - priorB) ** 2) / (2 * priorSd * priorSd);
    for (const o of obs) {
      const p = pCorrect(o.theta, cand);
      lp += Math.log(o.correct ? p : 1 - p);
    }
    if (lp > bestLp) { bestLp = lp; best = cand; }
  }
  const b = best;
  let infoSum = 1 / (priorSd * priorSd);
  for (const o of obs) infoSum += itemInfo(o.theta, b);
  const pb = pointBiserial(obs);
  return {
    b: round(b, 4),
    se: round(1 / Math.sqrt(infoSum), 4),
    n: obs.length,
    pointBiserial: pb === null ? null : round(pb, 4),
    flagged: obs.length >= CALIBRATION.promoteN && pb !== null && pb < CALIBRATION.minPointBiserial,
  };
}

/** Correlation between answering right and ability. Null when everyone was right, or wrong. */
export function pointBiserial(obs: Observation[]): number | null {
  const n = obs.length;
  if (n < 3) return null;
  const right = obs.filter((o) => o.correct);
  if (right.length === 0 || right.length === n) return null;
  const mean = obs.reduce((s, o) => s + o.theta, 0) / n;
  const sd = Math.sqrt(obs.reduce((s, o) => s + (o.theta - mean) ** 2, 0) / n);
  if (sd === 0) return null;
  const meanRight = right.reduce((s, o) => s + o.theta, 0) / right.length;
  const p = right.length / n;
  return ((meanRight - mean) / sd) * Math.sqrt(p / (1 - p));
}

/**
 * Keep the scale where the CEFR cut-offs are: after re-measuring, move every
 * live difficulty by the same amount so their mean equals the mean of their
 * priors. Without it, the scale can drift a little with each run and the cut
 * scores would mean something else. Returns the shift to add.
 */
export function anchorShift(items: Array<{ prior: number; b: number }>): number {
  if (!items.length) return 0;
  const meanPrior = items.reduce((s, x) => s + x.prior, 0) / items.length;
  const meanB = items.reduce((s, x) => s + x.b, 0) / items.length;
  return round(meanPrior - meanB, 4);
}

function round(x: number, d: number): number {
  const f = 10 ** d;
  return Math.round(x * f) / f;
}
