/**
 * Speaking games: a class's bank of tasks, built in the browser from that class's own lesson decks.
 *
 * A class's book comes from its label (classes.curriculum, views.ts classBook). Only a few unit files are
 * downloaded: the unit in play and the ones 1, 2, 4 and 8 units before it (the review quiz's spacing), so a game
 * meets this week's lesson most and older lessons less and less, and a phone on mobile data fetches five small
 * files, not a whole book. The unit in play is the one the teacher last presented, until the child picks another.
 *
 * A class with no decks that is still learning to read (Stars, Stars 2, Mars) plays from the first words instead
 * (wordSets.ts, owner 11 Dec 2026): each theme stands for a unit, and nothing is downloaded.
 */
import { useMemo } from "react";
import { CATALOG, type UnitEntry } from "@/lib/lessonDecks/catalog.generated";
import type { Unit } from "@/lib/lessonDecks/types";
import { PICTURES, picturesOf, unitKey } from "@/lib/lessonDecks/pictures";
import { shelfUnits } from "@/lib/lessonDecks/studentShelf";
import { entryForDeck, useUnits } from "@/lib/lessonDecks/useUnits";
import { classBook } from "@/lib/lessonDecks/views";
import { classBank, type SpeakItem } from "./bank";
import { unitsInPlay } from "./games";
import { classLevel } from "./level";
import { FIRST_WORDS } from "@/content/speakWords/firstWords";
import { FIRST_PHOTOS } from "@/content/speakWords/photos";
import { firstWordsBank, usesFirstWords } from "./wordSets";

/** The first words' photos: the decks' own, and the ones only these words have (their list wins). */
const FIRST_WORD_PICTURES: Record<string, string> = { ...PICTURES, ...FIRST_PHOTOS };

export interface GameClass { id: string; name: string; curriculum: string | null; ageRange?: string | null }

export interface ClassBank {
  /** "none": this class's book has no lesson decks in the app yet */
  status: "none" | "loading" | "ready";
  /** every unit of the class's book, in teaching order (for a first-words class: the themes) */
  units: Array<Pick<UnitEntry, "unit" | "title">>;
  /** the unit number the teacher last presented, when known */
  nowUnit: number | null;
  /** the unit number in play */
  focusUnit: number | null;
  /** the review quiz's 0-8 size of the class */
  level: number;
  bank: SpeakItem[];
  /** the unit in play, loaded (its big question and the teacher's understandings are what Pip asks about) */
  focus: Unit | null;
  /** true when the tasks are the first words' photos, not the class's own lesson decks */
  firstWords: boolean;
}

export function useClassBank(cls: GameClass | null, nowDeckId: string | null, chosenUnit: number | null): ClassBank {
  const book = useMemo(() => classBook(cls?.curriculum), [cls?.curriculum]);
  const units = useMemo(() => shelfUnits(CATALOG, book), [book]);
  const level = useMemo(() => classLevel(cls?.curriculum, cls?.ageRange), [cls?.curriculum, cls?.ageRange]);

  const nowEntry = entryForDeck(nowDeckId);
  const nowUnit = nowEntry && units.includes(nowEntry) ? nowEntry.unit : null;
  const focusUnit = units.length === 0 ? null : chosenUnit !== null && units.some((u) => u.unit === chosenUnit) ? chosenUnit : nowUnit ?? units[0].unit;

  const wanted = useMemo(() => {
    if (focusUnit === null) return [];
    const numbers = unitsInPlay(units.map((u) => u.unit), focusUnit);
    return units.filter((u) => numbers.includes(u.unit));
  }, [units, focusUnit]);

  const loaded = useUnits(wanted);
  // Each unit's words get the photo of the meaning that unit teaches (pictures.ts UNIT_PICTURES).
  const bank = useMemo(() => (loaded && loaded.length ? classBank(loaded, level, (u) => picturesOf(unitKey(u))) : []), [loaded, level]);

  // No decks, and too young to read: the first words. The theme in play and the ones 1, 2, 4 and 8 before it.
  const first = usesFirstWords(units.length, level) && cls !== null;
  const themes = useMemo(() => {
    if (!first) return null;
    const focus = chosenUnit !== null && FIRST_WORDS.some((s) => s.unit === chosenUnit) ? chosenUnit : FIRST_WORDS[0].unit;
    const numbers = unitsInPlay(FIRST_WORDS.map((s) => s.unit), focus);
    return { focus, bank: firstWordsBank(FIRST_WORDS.filter((s) => numbers.includes(s.unit)), FIRST_WORD_PICTURES) };
  }, [first, chosenUnit]);
  if (themes) {
    return { status: "ready", units: FIRST_WORDS, nowUnit: null, focusUnit: themes.focus, level, bank: themes.bank, focus: null, firstWords: true };
  }

  return {
    status: units.length === 0 ? "none" : loaded === null ? "loading" : "ready",
    units, nowUnit, focusUnit, level, bank,
    focus: loaded?.find((u) => u.unit === focusUnit) ?? null,
    firstWords: false,
  };
}
