/**
 * One question, asked the same way in every game of the arcade (owner, 11 Dec 2026: one bank of the teacher's
 * questions, played in every mode). A mode decides WHEN a question comes and what a right answer is worth; how the
 * question is asked, retried, helped and ended is here, so no mode can drift from the rules the evidence report
 * set (levels.ts names them): one more try after a hint, a tapped wrong option goes away, and in the classes that
 * have it the whole class says the answer together instead of the question ending on a miss.
 *
 * Pure: the suite loads it with judge.ts and levels.ts (scripts/pgtest/arcade.test.mjs).
 */
import { frameOf, rng, wayFor, type Way } from "./judge";
import type { Plan } from "./levels";
import type { AnswerBy, GameAnswers, Question } from "./types";

/** A question while it is being asked. */
export interface Ask {
  q: Question;
  way: Way;
  tryNo: number;
  /** the clock for this try, or null */
  seconds: number | null;
  /** the help under the question after a miss */
  frame: string | null;
  /** tap options no longer offered (one wrong one goes after a miss) */
  struck: string[];
  /** "say it together": the answer is on screen and any answer ends the question as right */
  together: boolean;
  /** alone at home: the way this question is asked again when the microphone did not catch a spoken answer */
  fallback?: Way;
  /** words for the child above the next try, when the usual "Not yet" would be unfair */
  note?: string;
}

/** An answer as a screen reports it: from the game's own judging, or the teacher's key. */
export interface Answer {
  ok: boolean; by?: AnswerBy; teacher?: boolean; picked?: string;
  /** alone at home: the microphone stepped back without hearing the answer (not the same as a wrong answer) */
  unheard?: boolean;
}

/** The clock for a question under a class's plan: never one where the plan has none (except a talk's own length). */
export function secondsFor(plan: Plan, q: Question): number | null {
  if (q.type === "act") return null;
  if (q.type === "talk") return q.seconds ?? plan.talkSeconds;
  if (q.seconds != null) return plan.seconds == null ? null : q.seconds;
  return plan.seconds;
}

/**
 * How a question is answered when the game is the only judge (a mission at home), or null when it cannot be asked
 * there at all: something acted out needs a person watching, and a read-aloud or a talk needs a microphone.
 * With a microphone the teacher's choices hold as on the class screen; without one every answer is tapped, built
 * or typed.
 */
export function soloWay(q: Question, answers: GameAnswers, set: Question[], rand: () => number, mic: boolean): Way | null {
  if (q.type === "act") return null;
  if (mic && answers !== "quiet") {
    const w = wayFor(q, answers, set, rand, true);
    return w.teacherOnly ? null : w;
  }
  if (q.type === "read" || q.type === "talk") return null;
  const w = wayFor(q, "quiet", set, rand, false);
  return w.teacherOnly || w.by === "say" ? null : w;
}

/** The questions of a set a child can be asked alone at home, in the set's order. */
export function soloQuestions(set: Question[], answers: GameAnswers, mic: boolean): Question[] {
  const rand = rng(7);
  return set.filter((q) => soloWay(q, answers, set, rand, mic) !== null);
}

/** Open a question: the way it is answered in this game, its clock, first try. `mic` = a microphone is open AND the plan uses it. */
export function openAsk(q: Question, plan: Plan, answers: GameAnswers, set: Question[], rand: () => number, mic: boolean): Ask {
  const ask: Ask = { q, way: { by: "say" }, tryNo: 1, seconds: secondsFor(plan, q), frame: null, struck: [], together: false };
  if (!plan.solo) { ask.way = wayFor(q, answers, set, rand, mic); return ask; }
  const way = soloWay(q, answers, set, rand, mic);
  if (!way) {
    // a question the page should have left out: never a dead end and never left to a teacher who is not there.
    // It is shown to say (or do) along with, and "I said it" ends it.
    ask.together = true;
    return ask;
  }
  ask.way = way;
  // a spoken answer the microphone does not catch comes back in a way the game can check by itself
  if (way.by === "say") ask.fallback = soloWay(q, "quiet", set, rand, false) ?? undefined;
  return ask;
}

/**
 * A miss came in. Changes `ask` for what happens next and says whether the question goes on:
 * true  = another try (with the frame as a hint and one wrong option gone), or "say it together";
 * false = the question is over, not answered.
 */
export function afterMiss(ask: Ask, plan: Plan, a: Answer, rand: () => number): boolean {
  if (ask.together) return false;
  ask.note = undefined;
  if (ask.tryNo < plan.tries) {
    ask.tryNo++;
    const q = ask.q;
    if (plan.solo && ask.way.by === "say" && ask.fallback) {
      // the microphone never marks a child wrong: the same question, answered by hand this time
      ask.way = ask.fallback;
      ask.fallback = undefined;
      ask.note = a.unheard ? "We could not hear it. Try it this way!" : "Not yet. Try it this way!";
    }
    if (q.answer && (q.type === "say" || q.type === "order" || q.type === "read" || (plan.frame && q.type !== "choose"))) ask.frame = frameOf(q.answer);
    if (ask.way.by === "tap" && ask.way.options && ask.way.options.length > 2) {
      // one wrong option goes: the one just tapped, or else any wrong one
      const wrong = ask.way.options.filter((o) => !ask.struck.includes(o) && o !== a.picked);
      if (a.picked && !ask.struck.includes(a.picked)) ask.struck.push(a.picked);
      else if (wrong.length > 1) ask.struck.push(wrong[Math.floor(rand() * wrong.length)]);
    }
    return true;
  }
  if (plan.rescue && ask.q.answer) {
    ask.together = true;
    ask.frame = null;
    return true;
  }
  return false;
}
