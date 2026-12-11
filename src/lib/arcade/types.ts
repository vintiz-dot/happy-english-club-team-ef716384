/**
 * The games arcade (owner, 11 Dec 2026): one bank of the TEACHER'S questions, played in every game.
 *
 * The owner's rules this folder serves:
 *   - the teacher uploads a spreadsheet of questions (or types them in); a template can be downloaded;
 *   - a question carries its right answer where it has one, and an explanation shown after every answer;
 *   - an answer is not always spoken: the teacher chooses say / tap / type / build per question or per game;
 *   - one machine for every class, with the difficulty set by the class's level (levels.ts);
 *   - only a teacher can assign a game, and children see only what was assigned.
 *
 * Pure: this file imports nothing, so the suite loads it alone (scripts/pgtest/arcade.test.mjs).
 */

/** What a question asks for. `order` is "put the words in order"; `act` is shown with the body and the teacher confirms it. */
export type QType = "say" | "choose" | "fix" | "read" | "talk" | "order" | "act";

/** How the answer is given: aloud, by tapping an option, by typing, or by putting word tiles in order. */
export type AnswerBy = "say" | "tap" | "type" | "build";

export interface Question {
  /** stable inside its set: "q1", "q2" ... in sheet order */
  id: string;
  /** what the class sees (and, in classes still learning to read, hears) */
  q: string;
  type: QType;
  /** the right answer; may be empty for `talk` and `act` */
  answer: string;
  /** other wordings that are also right */
  accept: string[];
  /** `choose`: two to four options, the right one among them */
  options: string[];
  /** why the answer is right: shown after every answer, right or wrong */
  explain: string;
  /** an https link to a picture, or "" */
  picture: string;
  /** 1 easy, 2 medium, 3 hard, inside this set */
  level: 1 | 2 | 3;
  /** the teacher's own time for this question, or null for the class's time */
  seconds: number | null;
  /** `talk`: words a good answer uses */
  keywords: string[];
  /** the teacher's choice for this question, or null for the type's usual way */
  by: AnswerBy | null;
}

/** A named set of questions, as the database keeps it. */
export interface QuestionSet {
  id: string;
  title: string;
  questions: Question[];
  updatedAt?: string;
}

/** How a whole game is answered: as each question says, all aloud, or with no microphone at all. */
export type GameAnswers = "question" | "say" | "quiet";

export const TYPE_LABEL: Record<QType, string> = {
  say: "Say it", choose: "Choose", fix: "Fix it", read: "Read aloud", talk: "Talk", order: "Put in order", act: "Act it out",
};
export const BY_LABEL: Record<AnswerBy, string> = { say: "Say", tap: "Tap", type: "Type", build: "Build" };

/** Every game the arcade knows. The first is this folder's own; the rest are the older Speak & Play games. */
export type GameId = "crew_run" | "sprint" | "treasure" | "grammar" | "pip";

export interface GameInfo {
  id: GameId;
  name: string;
  /** one line for the teacher */
  about: string;
  /** takes the teacher's own question set */
  usesSet: boolean;
  /** where it can be played */
  places: ("class" | "home")[];
}

export const GAMES: GameInfo[] = [
  { id: "crew_run", name: "Hushbreakers: Crew Run", about: "Crews ride through the silent city and break each gate with an answer. Your own questions.", usesSet: true, places: ["class"] },
  { id: "sprint", name: "Speak Sprint", about: "Sixty seconds of saying it right, from the class's own lessons.", usesSet: false, places: ["home"] },
  { id: "treasure", name: "Treasure Talk", about: "Say it to open the chest, from the class's own lessons.", usesSet: false, places: ["home"] },
  { id: "grammar", name: "Grammar Coach", about: "One grammar rule at a time: see it, say it, choose it, fix it.", usesSet: false, places: ["home"] },
  { id: "pip", name: "Teach Pip", about: "The child teaches Pip an idea. Works only while Teach Pip is switched on for the school.", usesSet: false, places: ["home"] },
];

export const gameInfo = (id: string): GameInfo | undefined => GAMES.find((g) => g.id === id);
