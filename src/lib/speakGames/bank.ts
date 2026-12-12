/**
 * Speaking games: the bank of things a class can be asked to SAY, built from that class's own lesson decks
 * (owner, 10 Dec 2026: games "for different classes that will cover all the content").
 *
 * Nothing here is written by a model and nothing is stored: every task is lifted from a slide the teacher already
 * teaches from (src/content/lessonDecks), so a game can only ask for what the class has met, in the deck's own
 * words. A unit that changes changes its games with it.
 *
 *   name    a word from its meaning (and its real photo, when pictures.ts has one)      vocab slides
 *   echo    read a whole phrase aloud, clearly                                           fluency chunks, examples
 *   recall  the phrase is shown, then hidden: say it from memory                         fluency chunks
 *   fix     a sentence with the class's usual mistake: say it right                      grammar pitfalls, "fix it"
 *   join    two short sentences: say them as one                                         sentence combining
 *   use     say your own sentence with this word                                         vocab slides
 *   answer  answer a question from the lesson in a whole sentence                        speaking prompts
 *   talk    keep talking about the unit's Big Question                                   the unit
 *
 * The rungs follow the review quiz's ladder (quiz-level.ts: warm up, think, stretch), with the long talk on top.
 * `level` is how hard a task is on a 0-100 scale INSIDE its own book: the books already differ by class, so the
 * ladder only has to order the tasks of one class (ladder.ts picks by it).
 *
 * Pure; imports only hear.ts (also pure) and types; the suite bundles the two. A task never carries a child's name: a line with a
 * roster slot ({s1}) is left out, because a speech engine cannot be trusted with Vietnamese names.
 */
import type { Deck, Slide, Unit } from "../lessonDecks/types";
import { normalise, type SpeakKind } from "./hear";

export type Rung = 1 | 2 | 3 | 4;

export interface SpeakItem {
  /** stable across builds: deck, kind and the words themselves */
  id: string;
  kind: SpeakKind;
  rung: Rung;
  level: number;
  unit: number;
  lesson: number;
  deckId: string;
  /** what the screen shows */
  show: string;
  /** a second line under it: the sentence frame, the first words, "from memory" */
  hint?: string;
  /** the exact words wanted (name, echo, recall, fix, join) */
  say?: string;
  accept?: string[];
  /** words an open answer must use */
  must?: string[];
  minWords?: number;
  /** a photo in /deck-photos (name only) */
  picture?: string;
  /** seconds the child has to answer */
  seconds: number;
  /**
   * Grammar Coach only (coach.ts): the sentence with its gap and the words to choose from. The task is a `fix` to
   * the ear (`show` is the sentence with the wrong word, or with none), and the screen draws this instead.
   */
  gap?: { text: string; answer: string; options: string[] };
  /** Grammar Coach only: the deck's own reason why the right sentence is right */
  why?: string;
}

/** How long and how much, by class level (quiz-level.ts 0-8: 0 first words ... 4 linked sentences ... 6 paragraphs). */
export interface BankSize {
  /** the fewest words in "say a sentence with ..." */
  useWords: number;
  /** the fewest words in an answer to a question */
  answerWords: number;
  /** a long talk: seconds, and the fewest words that count as having talked */
  talkSeconds: number;
  talkWords: number;
  /** the longest phrase asked from memory */
  recallWords: number;
}

export function sizeFor(classLevel: number): BankSize {
  const l = Math.max(0, Math.min(8, Math.round(classLevel)));
  return {
    useWords: l <= 1 ? 3 : l <= 3 ? 4 : l <= 5 ? 6 : 8,
    answerWords: l <= 1 ? 3 : l <= 3 ? 5 : l <= 5 ? 7 : 10,
    talkSeconds: l <= 1 ? 20 : l <= 3 ? 30 : l <= 5 ? 45 : 60,
    talkWords: l <= 1 ? 10 : l <= 3 ? 20 : l <= 5 ? 40 : 70,
    recallWords: l <= 1 ? 5 : l <= 3 ? 7 : l <= 5 ? 9 : 11,
  };
}

const wordsOf = (s: string) => s.trim().split(/\s+/).filter(Boolean);

/** A line a child can be asked to say exactly: plain words, no blank, no roster slot, no stage direction. */
export function sayable(text: string | null | undefined, maxWords = 14): text is string {
  if (!text) return false;
  const t = text.trim();
  if (!t || /_{2,}|\{s\d\}|[()[\]<>=+*#@]|\.{3}|…|\s\/\s|\d{4,}|:/.test(t)) return false;
  if (!/[a-z]/i.test(t)) return false;
  const n = wordsOf(t).length;
  return n >= 1 && n <= maxWords;
}

/** A line shown but not said: may carry a blank, never a roster slot. */
function showable(text: string | null | undefined): text is string {
  return !!text && !!text.trim() && !/\{s\d\}/.test(text);
}

function hash(s: string): string {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36);
}

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(n)));

/** Seconds to say `n` words: time to read the task, then about a word a second for a child, never rushed. */
export function secondsFor(kind: SpeakKind, n: number): number {
  if (kind === "name") return 8;
  if (kind === "echo") return clamp(5 + n * 0.9, 6, 18);
  if (kind === "recall") return clamp(6 + n * 1.1, 8, 20);
  if (kind === "fix" || kind === "join") return clamp(9 + n * 1.1, 12, 26);
  if (kind === "use") return 15;
  if (kind === "answer") return 18;
  return 30;
}

type Pictures = Record<string, string>;
/**
 * The photo list, or how to get the list as ONE UNIT sees it: a word can mean two things ("watch" on a wrist,
 * "watch" an ant), so the decks' photos are looked up by the unit as well as the word (pictures.ts picturesOf).
 */
type PicturesFor = Pictures | ((unit: Unit) => Pictures);

/** Words that sound the same: a mistake between them cannot be heard, so it cannot be fixed aloud. */
const SOUNDS: Record<string, string> = { youre: "your", theyre: "there", their: "there", too: "to", two: "to", whose: "whos", then: "than" };
const bySound = (text: string) =>
  text.toLowerCase().replace(/['\u2018\u2019]/g, "").replace(/[^a-z0-9\s]+/g, " ").split(/\s+/).filter(Boolean).map((w) => SOUNDS[w] ?? w).join(" ");

/**
 * Can this correction be HEARD? A fix whose only change is a comma, a capital letter, an apostrophe or a word
 * that sounds the same ("your" for "you're") is a writing task; said aloud, wrong and right are one sentence.
 */
export function audibleFix(wrong: string, right: string): boolean {
  // "Yes, I'm." for "Yes, I am." is a real mistake on paper, and the same answer to a speech engine.
  return bySound(wrong) !== bySound(right) && normalise(wrong) !== normalise(right);
}

/** A question a child can answer about themselves with nothing else on screen ("Do you fly a kite?"). */
export function standsAlone(question: string): boolean {
  return /\byou(r|rs|rself)?\b/i.test(question) && !/\b(partner|picture|page|card|story|text|book|box|board|sentence|above|below)\b/i.test(question);
}

/** The photo for a word, when there is an honest one (pictures.ts keys are lower case; "a / b" keys name several). */
export function pictureFor(word: string, pictures: Pictures): string | undefined {
  const w = word.trim().toLowerCase();
  if (pictures[w]) return pictures[w];
  const single = w.replace(/^(a|an|the|to)\s+/, "");
  return pictures[single];
}

/** Does the clue hold the word it asks for ("a day with snow" for snowy, "short pants" for shorts)? */
export function givesAway(clue: string, words: string[]): boolean {
  const c = ` ${clue.toLowerCase().replace(/[^a-z\s]+/g, " ").replace(/\s+/g, " ")} `;
  return words.some((w) =>
    w.toLowerCase().split(/\s+/).filter((part) => part.length >= 4).some((part) => {
      const stems = ["ies", "es", "ed", "ing", "ly", "y", "s"].filter((x) => part.endsWith(x)).map((x) => part.slice(0, -x.length));
      return c.includes(` ${part}`) || stems.some((stem) => (stem.length >= 4 && c.includes(` ${stem}`)) || (stem.length === 3 && c.includes(` ${stem} `)));
    }) || c.includes(` ${w.toLowerCase()} `),
  );
}

/** A task's key inside its deck: its kind and the words themselves (the wanted words, or what is shown). */
export const itemKey = (kind: string, words: string) => `${kind}|${words.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()}`;
/** A task's id: stable across builds, and the same wherever the same task is made (bank.ts, coach.ts). */
export const itemId = (deckId: string, kind: string, words: string) => `${deckId}:${kind}:${hash(itemKey(kind, words))}`;

function push(out: SpeakItem[], seen: Set<string>, deck: Deck, item: Omit<SpeakItem, "id" | "unit" | "lesson" | "deckId">) {
  const key = itemKey(item.kind, item.say ?? item.show);
  // The same phrase is taught in several lessons: it is one task, filed under the lesson that met it first.
  if (seen.has(key)) return;
  seen.add(key);
  out.push({ id: `${deck.id}:${item.kind}:${hash(key)}`, unit: deck.unit, lesson: deck.lesson, deckId: deck.id, ...item });
}

function fromSlide(out: SpeakItem[], seen: Set<string>, deck: Deck, s: Slide, size: BankSize, pictures: Pictures) {
  if (s.kind === "vocab") {
    for (const w of s.words) {
      if (!sayable(w.word, 4) && !/\s\/\s/.test(w.word)) continue;
      const forms = w.word.split(/\s\/\s/).map((x) => x.trim()).filter((x) => sayable(x, 4));
      if (!forms.length) continue;
      const word = forms[0];
      const n = wordsOf(word).length;
      const picture = pictureFor(w.word, pictures) ?? pictureFor(word, pictures);
      if (showable(w.meaning) && !givesAway(w.meaning, forms)) {
        push(out, seen, deck, {
          kind: "name", rung: 1, level: clamp(8 + word.length * 0.8 + (n - 1) * 6 - (picture ? 4 : 0), 5, 30),
          show: w.meaning, say: word, ...(forms.length > 1 ? { accept: forms.slice(1) } : {}), ...(picture ? { picture } : {}),
          seconds: secondsFor("name", n),
        });
      }
      push(out, seen, deck, {
        kind: "use", rung: 3, level: clamp(52 + size.useWords * 1.5 + (n - 1) * 4, 50, 72),
        show: word, hint: sayable(w.example, 16) ? w.example : undefined, must: [word], minWords: Math.max(size.useWords, n + 2),
        seconds: secondsFor("use", size.useWords),
      });
      if (sayable(w.example, 12) && wordsOf(w.example).length >= 3) {
        const m = wordsOf(w.example).length;
        push(out, seen, deck, { kind: "echo", rung: 1, level: clamp(12 + m * 3, 15, 45), show: w.example, say: w.example, seconds: secondsFor("echo", m) });
      }
    }
    return;
  }
  if (s.kind === "fluency") {
    for (const c of [...s.chunks, ...(s.recycle ?? [])]) {
      if (!sayable(c, 14)) continue;
      const m = wordsOf(c).length;
      if (m < 2) continue;
      push(out, seen, deck, { kind: "echo", rung: 1, level: clamp(12 + m * 3, 15, 45), show: c, say: c, seconds: secondsFor("echo", m) });
      if (m >= 3 && m <= size.recallWords) {
        push(out, seen, deck, { kind: "recall", rung: 2, level: clamp(26 + m * 4, 34, 66), show: c, say: c, hint: "from memory", seconds: secondsFor("recall", m) });
      }
    }
    return;
  }
  if (s.kind === "grammar") {
    for (const p of s.pitfalls ?? []) {
      if (!sayable(p.wrong, 14) || !sayable(p.right, 14)) continue;
      if (!audibleFix(p.wrong, p.right)) continue;
      const m = wordsOf(p.right).length;
      if (m < 3) continue;
      push(out, seen, deck, { kind: "fix", rung: 2, level: clamp(46 + m * 2.2, 50, 76), show: p.wrong, say: p.right, hint: s.title, seconds: secondsFor("fix", m) });
    }
    for (const e of s.examples) {
      if (!sayable(e.text, 12)) continue;
      const m = wordsOf(e.text).length;
      if (m < 3) continue;
      push(out, seen, deck, { kind: "echo", rung: 1, level: clamp(12 + m * 3, 15, 45), show: e.text, say: e.text, seconds: secondsFor("echo", m) });
    }
    return;
  }
  if (s.kind === "writing") {
    if (s.routine !== "fix it" && s.routine !== "sentence combining") return;
    for (const it of s.items ?? []) {
      if (!showable(it.q) || !sayable(it.answer, 16)) continue;
      const m = wordsOf(it.answer).length;
      if (m < 3 || wordsOf(it.q).length > 22) continue;
      if (s.routine === "fix it") {
        if (!sayable(it.q, 16) || !audibleFix(it.q, it.answer)) continue;
        push(out, seen, deck, { kind: "fix", rung: 2, level: clamp(46 + m * 2.2, 50, 76), show: it.q, say: it.answer, seconds: secondsFor("fix", m) });
      } else {
        push(out, seen, deck, { kind: "join", rung: 3, level: clamp(54 + m * 1.8, 58, 80), show: it.q, say: it.answer, seconds: secondsFor("join", m) });
      }
    }
    return;
  }
  if (s.kind === "speaking") {
    for (const p of s.prompts) {
      // Only a question about the child stands on its own; "Does Kiki have a ball?" needs the page it was asked on.
      if (!sayable(p, 14) || !/\?\s*$/.test(p) || wordsOf(p).length < 4 || !standsAlone(p)) continue;
      push(out, seen, deck, {
        kind: "answer", rung: 3, level: clamp(60 + size.answerWords * 1.2, 60, 78),
        show: p, minWords: size.answerWords, seconds: secondsFor("answer", size.answerWords),
      });
    }
    if (s.ielts?.cueCard && showable(s.ielts.cueCard.topic)) {
      push(out, seen, deck, {
        kind: "talk", rung: 4, level: 90, show: s.ielts.cueCard.topic,
        hint: s.ielts.cueCard.points.filter(showable).slice(0, 4).join(" · ") || undefined,
        minWords: size.talkWords, seconds: size.talkSeconds,
      });
    }
  }
}

/** Every speaking task a unit's decks hold, in lesson order. `classLevel` is quiz-level's 0-8 for the class. */
export function unitBank(unit: Unit, classLevel: number, picturesFor: PicturesFor = {}): SpeakItem[] {
  const pictures = typeof picturesFor === "function" ? picturesFor(unit) : picturesFor;
  const size = sizeFor(classLevel);
  const out: SpeakItem[] = [];
  const seen = new Set<string>();
  const decks = [...unit.decks].sort((a, b) => a.lesson - b.lesson);
  for (const deck of decks) for (const s of deck.slides) fromSlide(out, seen, deck, s, size, pictures);
  if (decks.length && showable(unit.bigQuestion) && /\?\s*$/.test(unit.bigQuestion)) {
    const last = decks[decks.length - 1];
    push(out, seen, last, { kind: "talk", rung: 4, level: 85, show: unit.bigQuestion, hint: unit.title, minWords: size.talkWords, seconds: size.talkSeconds });
  }
  return out;
}

/** Several units' tasks as one bank; a phrase taught in two units is kept once, under the earlier unit. */
export function classBank(units: Unit[], classLevel: number, pictures: PicturesFor = {}): SpeakItem[] {
  const seen = new Set<string>();
  const out: SpeakItem[] = [];
  for (const u of [...units].sort((a, b) => a.unit - b.unit)) {
    for (const it of unitBank(u, classLevel, pictures)) {
      const key = `${it.kind}|${(it.say ?? it.show).toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(it);
    }
  }
  return out;
}

/** How many tasks of each kind a bank holds (for the teacher's "what this game covers" line and the suite). */
export function bankCounts(items: SpeakItem[]): Record<SpeakKind, number> {
  const c: Record<SpeakKind, number> = { name: 0, echo: 0, recall: 0, fix: 0, join: 0, use: 0, answer: 0, talk: 0 };
  for (const it of items) c[it.kind]++;
  return c;
}
