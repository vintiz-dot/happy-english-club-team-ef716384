/**
 * The arcade: one machine for every class. A class's level (the app's 0-8 scale, src/lib/speakGames/level.ts) picks
 * one of four BANDS, and the band sets everything that makes a game easier or harder without touching the
 * teacher's questions: the clock, the help after a miss, how an answer is judged, whether the microphone judges at
 * all, whether crates can take from another crew. The teacher can shift a class one band down or up (Easier /
 * Harder) and can change the clock and the crates for one game.
 *
 *   band 0  First words   Stars, Stars 2, Mars   no clock; the microphone is OFF unless the teacher turns it on (the
 *                                                teacher confirms what was said or acted); a key word is enough;
 *                                                a second miss becomes "say it together"; crates only give
 *   band 1  Sentences     Venus, Sanrio          no clock; a frame after a miss, then "say it together"; crates
 *                                                only give
 *   band 2  Fluent        SKY 1, Jupiter         a relaxed clock (30 s); one retry; crates may take, twice a game
 *   band 3  Open talk     Sun (IELTS)            the same, with long talks judged on length and key words
 *
 * These settings follow the evidence report the owner asked for on 11 Dec 2026 (project files, deep-research/
 * reports/"Game based learning for young ESL.md", section "Design rules for Hushbreakers"): think time before every
 * answer, no countdown under 10, speech recognition never the only judge and off for ages 4-6, one retry after a
 * hint, the right answer and its explanation after EVERY question, accuracy scored and never speed, no steal /
 * swap / trap under 10. The numbers are starting settings to tune from real plays.
 *
 * Pure; imports nothing.
 */
export type Band = 0 | 1 | 2 | 3;
export type Shift = -1 | 0 | 1;

export type Clock = "off" | "relaxed" | "fast";

export interface Plan {
  band: Band;
  name: string;
  /** seconds for a question with one right answer; null = no clock */
  seconds: number | null;
  /** seconds for an open talk */
  talkSeconds: number;
  /** seconds the question is shown before answers open: think time, at every age */
  think: number;
  /** tries a rider gets before the gate holds (or, with `rescue`, before "say it together") */
  tries: number;
  /** the screen reads each question aloud */
  readAloud: boolean;
  /** after a miss the answer is shown with its key words blanked */
  frame: boolean;
  /** after the last miss everyone says the answer together and the gate opens, for a few gems */
  rescue: boolean;
  /** crates only give: no stealing, no swapping, no traps */
  gentle: boolean;
  /** the microphone judges spoken answers (the teacher's key still wins); false = the teacher confirms them */
  mic: boolean;
  /** a spoken short answer passes on its key word alone ("cat" for "It's a cat.") */
  keyWordPass: boolean;
  /** fewest words in an open talk */
  talkWords: number;
  /**
   * Nobody in the room judges: a mission at home (soloPlan below). The game is then the only judge, so a question
   * is asked only in a way the game can check (ask.ts soloWay), and an answer the microphone did not catch is
   * never a wrong mark: the same question comes back to tap or build.
   */
  solo?: boolean;
  /**
   * The class itself is aged 4 to 6 (its own band is 0), whatever band this game is played at. "Harder" moves the
   * questions, never the children's age: the floor (ask.ts floorWay) and the microphone's default stay the class's
   * own (audit, 12 Dec 2026). Read it through `isYoung`.
   */
  young?: boolean;
}

const PLANS: Plan[] = [
  { band: 0, name: "First words", seconds: null, talkSeconds: 20, think: 3, tries: 2, readAloud: true, frame: true, rescue: true, gentle: true, mic: false, keyWordPass: true, talkWords: 3 },
  { band: 1, name: "Sentences", seconds: null, talkSeconds: 25, think: 3, tries: 2, readAloud: true, frame: true, rescue: true, gentle: true, mic: true, keyWordPass: true, talkWords: 6 },
  { band: 2, name: "Fluent", seconds: 30, talkSeconds: 30, think: 3, tries: 2, readAloud: false, frame: false, rescue: false, gentle: false, mic: true, keyWordPass: false, talkWords: 12 },
  { band: 3, name: "Open talk", seconds: 30, talkSeconds: 40, think: 4, tries: 2, readAloud: false, frame: false, rescue: false, gentle: false, mic: true, keyWordPass: false, talkWords: 20 },
];

/** The teacher's choices for one game, laid over the class's plan. */
export interface PlanChoices { clock?: Clock | null; friendlyCrates?: boolean | null; mic?: boolean | null }

export function withChoices(plan: Plan, c: PlanChoices = {}): Plan {
  const out = { ...plan };
  if (c.clock === "off") out.seconds = null;
  else if (c.clock === "relaxed") out.seconds = 30;
  else if (c.clock === "fast") out.seconds = 12;
  // under ten the crates only ever give, whatever is asked for
  if (c.friendlyCrates != null) out.gentle = plan.band <= 1 ? true : c.friendlyCrates;
  if (c.mic != null) out.mic = c.mic;
  return out;
}

export function bandFor(classLevel: number, shift: Shift = 0): Band {
  const base = classLevel <= 1 ? 0 : classLevel <= 3 ? 1 : classLevel <= 5 ? 2 : 3;
  return Math.min(3, Math.max(0, base + shift)) as Band;
}

export function planFor(classLevel: number, shift: Shift = 0): Plan {
  const plan: Plan = { ...PLANS[bandFor(classLevel, shift)] };
  // Stars, Stars 2 and Mars set to "Harder" play the next band's game, but they are still 4 to 6: the floor stays
  // and the microphone stays off until the teacher turns it on (until 12 Dec 2026 both followed the band played)
  if (bandFor(classLevel) === 0) { plan.young = true; plan.mic = false; }
  return plan;
}

/** Does the floor for ages 4-6 hold for this game? The class's own age, or a game played at band 0 ("Easier"). */
export const isYoung = (plan: Plan): boolean => plan.young ?? plan.band === 0;

export const planOfBand = (band: Band): Plan => ({ ...PLANS[band] });

/**
 * A class's plan for one child playing alone at home. `mic` = a microphone is open on this device for this game
 * (the page opens one only where the class's plan uses it, the teacher did not choose "quiet", and the day's
 * listening time is not used up). Crates only give: there is no other crew to take from.
 */
export function soloPlan(plan: Plan, mic: boolean): Plan {
  return { ...plan, solo: true, mic, gentle: true };
}
