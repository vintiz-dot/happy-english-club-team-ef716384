/**
 * What every game of the arcade shares about crews: their names and colours, and what an answer is worth.
 * One place, so a crew looks the same and a right answer scores the same in Crew Run, the runner, the launcher
 * and every mode another builder adds. A mode may give its own extras (a boss hit, a crate), never its own
 * price for a plain right answer.
 *
 * Pure: imports only types.
 */
import type { Question } from "./types";

export const CREW_LOOKS: { name: string; colour: string }[] = [
  { name: "Tigers", colour: "#39e6ff" },
  { name: "Dragons", colour: "#ff4fd8" },
  { name: "Comets", colour: "#ffd166" },
  { name: "Foxes", colour: "#7cff6b" },
];

export const GEMS = { perLevel: 100, streak: 10, streakCap: 5, retry: 0.5, together: 25, bossHit: 150, fullCrew: 100, small: 30, medium: 50, large: 80, jackpot: 150 };

/**
 * Gems for one answered question, the same in every mode. Accuracy is paid, never speed (the evidence report):
 * a harder question is worth more, a second try half, an answer the class said together a few, a miss nothing.
 * `streak` is the crew's run of first-try right answers BEFORE this one (so the first right answer has no bonus).
 */
export function gemsFor(q: Pick<Question, "level">, r: { ok: boolean; tryNo: number; together: boolean }, streak = 0): number {
  if (!r.ok) return 0;
  if (r.together) return GEMS.together;
  const base = GEMS.perLevel * q.level;
  return r.tryNo > 1 ? Math.round(base * GEMS.retry) : base + GEMS.streak * Math.min(streak, GEMS.streakCap);
}
