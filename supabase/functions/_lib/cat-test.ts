/**
 * cat-test — one Defend My Level adaptive test, as a state that moves on with
 * each answer (owner, 5 Dec 2026). No database and no network: cefr-defense
 * reads the bank and the test row, calls these, and saves what they return.
 * scripts/pgtest/defend-cat-engine.test.mjs runs whole tests through them.
 *
 * The state lives in cefr_defense_tests.cat_state and never reaches a child:
 * a child is sent the question to answer and how many they have answered.
 */
import {
  CAT_LEVELS,
  CAT_RULES,
  CAT_SKILLS,
  estimate,
  levelCentre,
  levelIndex,
  levelOfTheta,
  selectNext,
  shouldStop,
  type BankItem,
  type CatLevel,
  type CatSkill,
  type Rng,
  type StopReason,
} from "./cat-engine.ts";

export interface CatBankItem extends BankItem {
  level: CatLevel;
}

export interface CatAsked {
  item_id: string;
  skill: CatSkill;
  level: CatLevel;
  b: number;
  scored: boolean;
  answer: number | null;
  correct: boolean;
  theta_before: number;
  at: string;
}

export interface CatState {
  version: 1;
  target_level: CatLevel;
  /** The prior of the REPORTED ability: the same for every child (CAT_RULES.scorePrior), not the level defended. */
  prior_mean: number;
  prior_sd: number;
  /**
   * The ability the next question is chosen at: estimated with a prior around the level being
   * defended, so the test starts near it. It chooses questions and nothing else.
   */
  select_theta?: number;
  theta: number;
  sem: number;
  level_probs: Record<CatLevel, number>;
  asked: CatAsked[];
  /** Question numbers (1-based) at which an unscored pretest question is asked. */
  pretest_at: number[];
  next: { item_id: string; skill: CatSkill; level: CatLevel; b: number; scored: boolean } | null;
  phase: "mcq" | "writing" | "done";
  stop_reason: StopReason | null;
  writing_item_ids: string[];
  /** Writing tasks the assistant wrote because the bank had none checked yet (ids "gen-w1", "gen-w2"). */
  generated_writing?: Array<{ id: string; prompt: string; expected_words: number | null }>;
  started_at: string;
}

/** The bank is ready for the adaptive test when it holds enough checked questions overall and around the level. */
export const CAT_READY = { minLive: 60, minNearLevel: 8 };

export function bankReady(liveByLevel: Partial<Record<string, number>>, target: string): boolean {
  const total = CAT_LEVELS.reduce((s, l) => s + (liveByLevel[l] ?? 0), 0);
  const i = levelIndex(target);
  if (i < 0) return false;
  const near = [i - 1, i, i + 1].filter((k) => k >= 0 && k < CAT_LEVELS.length)
    .reduce((s, k) => s + (liveByLevel[CAT_LEVELS[k]] ?? 0), 0);
  return total >= CAT_READY.minLive && near >= CAT_READY.minNearLevel;
}

export function startState(target: CatLevel, rng: Rng, now = new Date()): CatState {
  const priorMean = CAT_RULES.scorePrior.mean;
  const est = estimate([], priorMean, CAT_RULES.scorePrior.sd);
  // Unscored questions go at random places after the first two, so a child cannot tell them apart.
  const slots = new Set<number>();
  const lastSlot = CAT_RULES.minItems + CAT_RULES.pretestPerTest;
  while (slots.size < CAT_RULES.pretestPerTest) slots.add(3 + Math.floor(rng() * (lastSlot - 2)));
  return {
    version: 1,
    target_level: target,
    prior_mean: priorMean,
    prior_sd: CAT_RULES.scorePrior.sd,
    select_theta: levelCentre(target),
    theta: est.theta,
    sem: est.sem,
    level_probs: est.levelProbs,
    asked: [],
    pretest_at: [...slots].sort((a, b) => a - b),
    next: null,
    phase: "mcq",
    stop_reason: null,
    writing_item_ids: [],
    started_at: now.toISOString(),
  };
}

const scoredOf = (s: CatState) => s.asked.filter((a) => a.scored);

/** Choose the next question, or end the questions (phase -> writing) when the test has measured enough. */
export function advance(state: CatState, bank: CatBankItem[], seenBefore: Set<string>, rng: Rng): CatState {
  if (state.phase !== "mcq" || state.next) return state;
  const scored = scoredOf(state);
  const est = { theta: state.theta, sem: state.sem, levelProbs: state.level_probs };
  const stop = shouldStop(scored.length, est);
  if (stop) return { ...state, phase: "writing", stop_reason: stop };

  const skillCounts = Object.fromEntries(CAT_SKILLS.map((k) => [k, scored.filter((a) => a.skill === k).length])) as Record<CatSkill, number>;
  const pick = selectNext({
    bank,
    asked: new Set(state.asked.map((a) => a.item_id)),
    seenBefore,
    skillCounts,
    theta: state.select_theta ?? state.theta,
    pretestDue: state.pretest_at.includes(state.asked.length + 1),
    rng,
  });
  if (!pick) return { ...state, phase: "writing", stop_reason: "bank_exhausted" };
  const item = pick.item as CatBankItem;
  return { ...state, next: { item_id: item.id, skill: item.skill, level: item.level, b: item.b, scored: pick.scored } };
}

export class StaleAnswer extends Error {}

/** Record the answer to the question asked; re-estimate the ability from every scored answer. */
export function recordAnswer(state: CatState, itemId: string, answer: number | null, correctIndex: number, now = new Date()): CatState {
  if (state.phase !== "mcq" || !state.next || state.next.item_id !== itemId) {
    throw new StaleAnswer("That question is no longer the one being asked");
  }
  const given = Number.isInteger(answer) && (answer as number) >= 0 && (answer as number) <= 3 ? (answer as number) : null;
  const asked: CatAsked = {
    item_id: itemId,
    skill: state.next.skill,
    level: state.next.level,
    b: state.next.b,
    scored: state.next.scored,
    answer: given,
    correct: given !== null && given === correctIndex,
    theta_before: state.theta,
    at: now.toISOString(),
  };
  const all = [...state.asked, asked];
  const scored = all.filter((a) => a.scored).map((a) => ({ b: a.b, correct: a.correct }));
  const est = estimate(scored, state.prior_mean, state.prior_sd);
  // Where to ask next: the same answers, with the prior around the level being defended.
  const select = estimate(scored, levelCentre(state.target_level), CAT_RULES.priorSd);
  return { ...state, asked: all, next: null, select_theta: select.theta, theta: est.theta, sem: est.sem, level_probs: est.levelProbs };
}

export interface CatSkillResult {
  answered: number;
  correct: number;
  /** An indication only: a few questions per skill give a wide margin. Null under 4 answers. */
  level: CatLevel | null;
  theta: number | null;
  sem: number | null;
}

export interface CatReceptiveResult {
  theta: number;
  sem: number;
  receptive_level: CatLevel;
  /** The level band 95% of the time: the estimate minus and plus 1.96 standard errors. */
  interval: [CatLevel, CatLevel];
  level_probs: Record<CatLevel, number>;
  confidence: number;
  items_scored: number;
  correct: number;
  unscored: number;
  stop_reason: StopReason | null;
  by_skill: Record<CatSkill, CatSkillResult>;
  path: Array<{ n: number; level: CatLevel; skill: CatSkill; correct: boolean; scored: boolean }>;
}

/** What the questions measured (before writing). */
export function receptiveResult(state: CatState): CatReceptiveResult {
  const scored = scoredOf(state);
  const level = levelOfTheta(state.theta);
  const by_skill = Object.fromEntries(CAT_SKILLS.map((k) => {
    const mine = scored.filter((a) => a.skill === k);
    const est = mine.length >= 4 ? estimate(mine.map((a) => ({ b: a.b, correct: a.correct })), state.prior_mean, state.prior_sd) : null;
    return [k, {
      answered: mine.length,
      correct: mine.filter((a) => a.correct).length,
      level: est ? levelOfTheta(est.theta) : null,
      theta: est ? est.theta : null,
      sem: est ? est.sem : null,
    }];
  })) as Record<CatSkill, CatSkillResult>;
  return {
    theta: state.theta,
    sem: state.sem,
    receptive_level: level,
    interval: [levelOfTheta(state.theta - 1.96 * state.sem), levelOfTheta(state.theta + 1.96 * state.sem)],
    level_probs: state.level_probs,
    confidence: state.level_probs[level],
    items_scored: scored.length,
    correct: scored.filter((a) => a.correct).length,
    unscored: state.asked.length - scored.length,
    stop_reason: state.stop_reason,
    by_skill,
    path: state.asked.map((a, i) => ({ n: i + 1, level: a.level, skill: a.skill, correct: a.correct, scored: a.scored })),
  };
}

/** What a child is told about where they are: how many they answered, never how they did. */
export function childProgress(state: CatState): { answered: number; phase: CatState["phase"] } {
  return { answered: state.asked.length, phase: state.phase };
}
