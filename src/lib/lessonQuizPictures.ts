/**
 * The photo for a word in the review quiz of the youngest classes (the floor of supabase/functions/_lib/quiz-level.ts:
 * children who cannot read yet listen and choose a PICTURE). Only real photos checked by eye: the first words'
 * (content/speakWords/photos.ts) and the lesson decks' (lessonDecks/pictures.ts). A word with no honest photo has
 * none here, and a question that needs one is then left out of the quiz: no picture beats a misleading one.
 *
 * The edge function cannot import from src, so the words alone are copied to
 * supabase/functions/_lib/picture-words.ts; scripts/pgtest/quiz-floor.test.mjs fails when the two differ and says
 * how to write the copy again.
 *
 * Pure; imports only the two lists.
 */
import { FIRST_PHOTOS } from "@/content/speakWords/photos";
import { PICTURES } from "@/lib/lessonDecks/pictures";

/** "An apple." -> "apple": how a quiz word is looked up (the same rule as hasPicture in lesson-report-draft.ts). */
export function pictureKey(word: string | null | undefined): string {
  return String(word ?? "").toLowerCase().replace(/[^\p{L}\p{N}' -]+/gu, " ").replace(/\s+/g, " ").trim()
    .replace(/^(a|an|the|some) /, "");
}

/** The first words' photo wins: for a small child "train" is the thing on rails, not the deck's verb. */
const fileFor = (key: string): string | undefined => FIRST_PHOTOS[key] ?? PICTURES[key];

/** Every word that has a photo, sorted (what picture-words.ts holds). Deck entries that are several words are left out. */
export function pictureWords(): string[] {
  return [...new Set([...Object.keys(FIRST_PHOTOS), ...Object.keys(PICTURES)])].filter((k) => !k.includes("/")).sort();
}

/** The photo's file name in public/deck-photos ("apple.jpg"), or null. */
export function quizPictureFile(word: string | null | undefined): string | null {
  const key = pictureKey(word);
  return key && !key.includes("/") ? fileFor(key) ?? null : null;
}

/** The photo's address on this site, or null when the word has none. */
export function quizPicture(word: string | null | undefined): string | null {
  const f = quizPictureFile(word);
  return f ? `/deck-photos/${f}` : null;
}
