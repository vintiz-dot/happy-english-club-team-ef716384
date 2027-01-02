/**
 * A mission: one of the arcade's games on the teacher's question set, played by one child at home (owner,
 * 11 Dec 2026; only the teacher sets one, on the Games page, with a date). This file turns the teacher's assignment
 * and the child's class into what a mode is started with. The rules for a child with no teacher beside them are in
 * levels.ts (soloPlan) and ask.ts (soloWay): the game is the only judge, it is asked only what it can check, and
 * the microphone never marks a child wrong.
 *
 * Pure: the suite loads it with ask.ts, judge.ts and levels.ts (scripts/pgtest/arcade.test.mjs).
 */
import { soloQuestions } from "./ask";
import { isYoung, planFor, soloPlan, withChoices, type Plan, type Shift } from "./levels";
import type { GameAnswers, Question } from "./types";

export const MISSION = {
  /** questions in one game of a mission: short enough for a phone at home */
  gates: 10,
  /** fewer questions than this that can be asked at home, and the mission is not offered */
  fewest: 3,
};

export interface MissionChoices { shift: Shift; answers: GameAnswers; clock: "auto" | "off" | "relaxed" | "fast" }

/**
 * Should the page open a microphone for this mission? Never when the teacher chose "quiet"; never when the day's
 * listening time is used up; and for the youngest classes (whose plan keeps the microphone off, at "Harder" too:
 * levels.ts planFor) only when the teacher chose "everything aloud".
 */
export function missionWantsMic(level: number, c: MissionChoices, micLeft: number): boolean {
  if (c.answers === "quiet" || micLeft <= 0) return false;
  return c.answers === "say" || planFor(level, c.shift).mic;
}

export interface MissionSetup {
  plan: Plan;
  /** the questions of the set this child can be asked at home, in the set's order */
  questions: Question[];
  gates: number;
  answers: GameAnswers;
  /** false: too few of the set's questions can be asked here (the page says so instead of starting) */
  playable: boolean;
}

/** What a mode is started with. `mic` = a microphone was opened on this device for this game. */
export function missionSetup(level: number, c: MissionChoices, set: Question[], mic: boolean): MissionSetup {
  const base = planFor(level, c.shift);
  const plan = soloPlan(withChoices(base, { clock: base.seconds == null || c.clock === "auto" ? null : c.clock }), mic);
  // with no microphone every answer is by hand, whatever each question says
  const answers: GameAnswers = mic ? c.answers : "quiet";
  // the floor is the class's own (levels.ts isYoung), not the band this mission is played at
  const questions = soloQuestions(set, answers, mic, isYoung(plan));
  return { plan, questions, gates: Math.max(1, Math.min(MISSION.gates, Math.max(questions.length, 5))), answers, playable: questions.length >= MISSION.fewest };
}

/**
 * For the teacher, before setting a mission: how many of a set's questions can be asked at home. `quiet` is what a
 * child with no microphone (or none left today) meets; `aloud` is with one, or null when the teacher chose quiet.
 */
export function missionFit(answers: GameAnswers, set: Question[]): { all: number; quiet: number; aloud: number | null } {
  return { all: set.length, quiet: soloQuestions(set, "quiet", false).length, aloud: answers === "quiet" ? null : soloQuestions(set, answers, true).length };
}
