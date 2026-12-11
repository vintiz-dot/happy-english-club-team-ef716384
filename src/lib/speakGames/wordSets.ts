/**
 * Speaking games for the youngest classes: picture and say (owner, 11 Dec 2026).
 *
 * Stars, Stars 2 (Oxford Phonics, ages 4 to 7) and Mars (Look 1, 5 to 6) have no lesson decks in the app, so
 * bank.ts has nothing to lift their tasks from. The owner chose "Use common first words" on a card: everyday
 * words in small themes (src/content/speakWords/firstWords.ts), each with a REAL photo checked by eye
 * (lessonDecks/pictures.ts and content/speakWords/photos.ts; never emoji, clipart or a photo of something else). These children cannot read yet,
 * so every task is a photo, a question the screen says aloud, and the child's voice:
 *
 *   name   the photo and "What is it?"; the child says the word ("cat", "a cat" and "it's a cat" all count)
 *   echo   the photo and the sentence, said aloud; the child says it back ("It's a cat.")
 *
 * A word with no photo makes NO task (no picture beats a misleading one); speak-first-words.test.mjs fails if a
 * word in the content has none, so nothing is dropped quietly.
 *
 * Pure; imports only types and hear.ts through bank.ts's types.
 */
import type { SpeakItem } from "./bank";

export interface FirstWord {
  /** the word the child says for the photo */
  word: string;
  /** the sentence said back: "It's a cat.", "They are shoes.", "It's red." */
  say: string;
  /** other words that are right for the same photo ("bike" for bicycle) */
  accept?: string[];
  /** the question for this photo when it is not the theme's ("What are they?" for shoes) */
  ask?: string;
  /** the photo's key when it is not the word itself */
  photo?: string;
}

export interface WordSet {
  /** the theme's number in the picker, 1 upwards, in teaching order */
  unit: number;
  title: string;
  /** the question the screen asks and says aloud */
  ask: string;
  words: FirstWord[];
}

/** May this class play from the first words? Only classes with no decks of their own, still learning to read. */
export const FIRST_WORDS_TOP_LEVEL = 1;
export const usesFirstWords = (deckUnits: number, classLevel: number) => deckUnits === 0 && classLevel <= FIRST_WORDS_TOP_LEVEL;

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(n)));
const wordsOf = (s: string) => s.trim().split(/\s+/).filter(Boolean);

function hash(s: string): string {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36);
}

export const setDeckId = (unit: number) => `first-words-u${String(unit).padStart(2, "0")}`;

/** The photo for a first word, or undefined when there is no honest one. */
export function photoFor(w: FirstWord, pictures: Record<string, string>): string | undefined {
  return pictures[(w.photo ?? w.word).toLowerCase()];
}

/** One theme's tasks: for each word with a photo, name it, then say the sentence. */
export function wordSetBank(set: WordSet, pictures: Record<string, string>): SpeakItem[] {
  const out: SpeakItem[] = [];
  const deckId = setDeckId(set.unit);
  const seen = new Set<string>();
  for (const w of set.words) {
    const picture = photoFor(w, pictures);
    const key = w.word.toLowerCase();
    if (!picture || seen.has(key)) continue;
    seen.add(key);
    const base = { unit: set.unit, lesson: 1, deckId, picture, rung: 1 as const };
    out.push({
      ...base, id: `${deckId}:name:${hash(key)}`, kind: "name", level: clamp(16 + w.word.length * 1.2, 18, 32),
      show: w.ask ?? set.ask, say: w.word, ...(w.accept?.length ? { accept: w.accept } : {}), seconds: 10,
    });
    const n = wordsOf(w.say).length;
    out.push({
      ...base, id: `${deckId}:echo:${hash(w.say.toLowerCase())}`, kind: "echo", level: clamp(26 + n * 3, 30, 44),
      show: w.say, say: w.say, seconds: clamp(8 + n, 9, 14),
    });
  }
  return out;
}

/** Several themes as one bank, in theme order. */
export function firstWordsBank(sets: WordSet[], pictures: Record<string, string>): SpeakItem[] {
  return [...sets].sort((a, b) => a.unit - b.unit).flatMap((s) => wordSetBank(s, pictures));
}
