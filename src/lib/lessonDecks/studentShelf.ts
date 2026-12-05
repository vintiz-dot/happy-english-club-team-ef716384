// The student's shelf of lesson slides (Resources page, owner 5 Dec 2026: "share all
// lesson slides, student facing version, with all the enrolled students ... for Sun
// especially list all the debate topics for each class").
//
// Pure, and imports nothing at run time (the suite loads it on its own). Which
// units a class sees comes from its course book label (classes.curriculum, read by
// views.ts classBook); the decks themselves are always passed through
// audience.ts studentDeck / studentUnit by the screen before they are shown, so a
// child never sees an answer, a script or a teacher note.
import type { Curriculum, Deck, Slide, Unit } from "./types";

export type ShelfBook = { curriculum: Curriculum; level: number };

/** The units a class's book has decks for, in teaching order (unit number). */
export function shelfUnits<U extends Pick<Unit, "curriculum" | "level" | "unit">>(units: U[], book: ShelfBook | null): U[] {
  if (!book) return [];
  return units
    .filter((u) => u.curriculum === book.curriculum && u.level === book.level)
    .sort((a, b) => a.unit - b.unit);
}

/** Where a deck id sits on the shelf: its unit's index and its own, or null. */
export function findDeck(units: Pick<Unit, "decks">[], deckId: string | null | undefined): { unit: number; deck: number } | null {
  if (!deckId) return null;
  for (let u = 0; u < units.length; u++) {
    const d = units[u].decks.findIndex((x) => x.id === deckId);
    if (d >= 0) return { unit: u, deck: d };
  }
  return null;
}

type Debate = Extract<Slide, { kind: "debate" }>;

/** The debate slide of a deck (its motion and running order), or null. */
export function debateOf(deck: Pick<Deck, "slides">): { slide: Debate; index: number } | null {
  const index = deck.slides.findIndex((s) => s.kind === "debate");
  return index < 0 ? null : { slide: deck.slides[index] as Debate, index };
}

export type DebateTopic = {
  n: number; // programme lesson number (1..100)
  term: number;
  termTitle: string;
  theme: string;
  stage: string;
  motion: string | null;
  deckId: string | null; // the lesson's deck, when one is written
  slide: number | null; // the debate slide inside it
};

type ProgrammeRow = { n: number; year: number; term: number; theme: string; debate: string; motion?: string };
type TermRow = { term: number; year: number; title: string; from: number; to: number };

/**
 * Every Sun Class debate topic of one programme year, lesson by lesson. The motion
 * is the deck's own debate slide when that lesson's deck exists (what the class
 * really debates), else the pacing guide's. Lessons are matched to decks by order
 * across the year's terms: term t lesson k is programme lesson TERMS[t].from + k - 1.
 */
export function debateTopics(lessons: ProgrammeRow[], terms: TermRow[], units: { curriculum: string; level: number; unit: number; decks: Pick<Deck, "id" | "slides" | "lesson">[] }[], year: number): DebateTopic[] {
  const decks = new Map<number, Pick<Deck, "id" | "slides" | "lesson">>();
  for (const u of units) {
    if (u.curriculum !== "hec-ielts-sl" || u.level !== year) continue;
    const term = terms.find((t) => t.year === year && t.term === u.unit + (year - 1) * 4) ?? terms.filter((t) => t.year === year)[u.unit - 1];
    if (!term) continue;
    for (const d of u.decks) decks.set(term.from + d.lesson - 1, d);
  }
  return lessons
    .filter((l) => l.year === year)
    .sort((a, b) => a.n - b.n)
    .map((l) => {
      const deck = decks.get(l.n) ?? null;
      const debate = deck ? debateOf(deck) : null;
      const motion = (debate?.slide.motion || l.motion || "").trim();
      return {
        n: l.n,
        term: l.term,
        termTitle: terms.find((t) => t.term === l.term)?.title ?? "",
        theme: l.theme,
        stage: debate?.slide.stage || l.debate,
        motion: motion || null,
        deckId: deck?.id ?? null,
        slide: debate?.index ?? null,
      };
    });
}
