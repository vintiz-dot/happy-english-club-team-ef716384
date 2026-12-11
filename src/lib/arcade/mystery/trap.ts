/**
 * The Midnight Guest: the last guests TRY TO TRICK the class (owner, 11 Dec 2026: "have them try to trick the
 * students"). When four guests are left, they take over the questions: a guest shouts out an answer, and the crew
 * must decide whether to TRUST it or call it a TRICK. A trick is the tempting wrong answer; a class that catches it
 * must then give the right one.
 *
 * Where the wrong answer comes from, best first:
 *   1. the teacher's own "Trap answer" column in the shared sheet (the mistake this class really makes);
 *   2. Choose: one of the wrong options;
 *   3. Fix it: the sentence left as it was ("Nothing wrong with it!");
 *   4. Put in order: the answer with two neighbouring words swapped;
 *   5. Say it: the answer of another question in the set that looks like it.
 * Read aloud, Talk and Act it out have no wrong answer to push, so they are asked the usual way.
 *
 * The evidence report's warning is kept: a wrong answer seen and never corrected is LEARNED (Marsh 2012). So every
 * trick ends on the right answer and the reason, on screen and aloud, whatever the crew decided.
 *
 * Pure.
 */
import { normalise } from "../../speakGames/hear";
import { shuffled, tapOptions, tilesOf } from "../judge";
import { rightOption } from "../sheet";
import type { Question } from "../types";

/** The right answer as a guest would say it. Null where a question has none. */
export function truthOf(q: Question): string | null {
  if (q.type === "talk" || q.type === "act" || q.type === "read") return null;
  if (q.type === "choose") return rightOption(q) ?? (q.answer || null);
  return q.answer || null;
}

const isRight = (q: Question, text: string) => {
  const t = normalise(text);
  if (!t) return true;
  const right = [q.answer, ...q.accept, q.type === "choose" ? rightOption(q) ?? "" : ""].map(normalise).filter(Boolean);
  return right.includes(t);
};

/** The wrong answer a guest pushes for this question, or null when there is none worth pushing. */
export function trapOf(q: Question, set: Question[], rand: () => number): string | null {
  if (truthOf(q) == null) return null;
  if (q.trap && !isRight(q, q.trap)) return q.trap;
  if (q.type === "choose") {
    const right = rightOption(q);
    const wrong = q.options.filter((o) => o !== right && !isRight(q, o));
    return wrong.length ? wrong[Math.floor(rand() * wrong.length)] : null;
  }
  if (q.type === "fix") return isRight(q, q.q) ? null : q.q;
  if (q.type === "order") {
    const tiles = tilesOf(q.answer);
    if (tiles.length < 3) return null;
    const starts = shuffled(Array.from({ length: tiles.length - 1 }, (_, i) => i), rand);
    for (const i of starts) {
      const t = tiles.slice();
      [t[i], t[i + 1]] = [t[i + 1], t[i]];
      const made = t.join(" ") + (/[.!?]$/.test(q.answer.trim()) ? q.answer.trim().slice(-1) : "");
      if (!isRight(q, made)) return made;
    }
    return null;
  }
  // say: another answer from the set that looks like this one
  const options = tapOptions(q, set, rand);
  const wrong = options?.filter((o) => !isRight(q, o)) ?? [];
  return wrong.length ? wrong[0] : null;
}

/** The whole sentence a gap-fill makes with this word in it; anything else as it is. */
export function inSentence(q: Question, text: string): string {
  return q.type === "choose" && /_{2,}/.test(q.q) && tilesOf(text).length < 3 ? q.q.replace(/_{2,}/g, text) : text;
}
