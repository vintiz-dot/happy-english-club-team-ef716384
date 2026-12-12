import type { Mode } from "./mode";

/**
 * Spell Vault (owner, 11 Dec 2026: "a grid maybe 6x7 where 6 means number of letters in the word and 7 = number of
 * trials ... must use english and correct spelling"). Rules in src/lib/arcade/spellVault.ts, screen ../SpellVault.
 * The hidden words are the one-word answers of the teacher's set, the question is the clue.
 */
const mode: Mode = {
  id: "spell_vault",
  order: 70,
  name: "Hushbreakers: Spell Vault",
  about: "Find the hidden word in a grid: one column for each letter, one row for each try. Every try must be a real English word, spelled right.",
  usesSet: true,
  places: ["class", "home"],
  noMic: true,
  // every try is typed: never for ages 4-6 (Phase 1 floor)
  minBand: 1,
  lengths: [{ value: 3, label: "Short: 3 words" }, { value: 4, label: "Usual: 4 words" }, { value: 6, label: "Long: 6 words" }],
  load: () => import("../SpellVault").then((m) => m.SpellVault),
};
export default mode;
