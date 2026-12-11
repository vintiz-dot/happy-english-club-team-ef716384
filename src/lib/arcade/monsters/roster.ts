/**
 * The Loudlings: the monsters of Hushbreakers' Wild Edge (owner, 11 Dec 2026: "kids love monsters, so build around
 * that ... look for better already made open source 3d models"). One list for every monster mode and for the
 * class's collection.
 *
 * The models are public-domain art (Quaternius, "Ultimate Monsters", CC0: public/arcade/monsters/CREDITS.txt), with
 * the weapons some of them carried taken away. The names, the story and what a Loudling does are the app's own:
 * nothing here is the name or the look of a monster from another game. A Loudling is named for a sound, because
 * sound is what the Hush took.
 *
 * Rarity decides how often a mystery egg holds it. What a Loudling does on a tower is modes/keep.ts's (`powerOf`):
 * the shop sells twelve of them by name, each at its own price, and everything is paid for with coins from answers.
 *
 * Pure; imports nothing.
 */
export type Rarity = 1 | 2 | 3;

export interface Loudling {
  id: string;
  name: string;
  rarity: Rarity;
  /** the sound it makes when it sings: a word for the bubble on the class screen */
  sound: string;
  /** its main colour: the name card, the confetti, and the plain shape drawn if its model cannot be loaded */
  colour: string;
  /** it has a grown-up model too (public/arcade/monsters/<id>-grown.glb), shown once its tower has grown */
  grown?: boolean;
  /** it hovers instead of walking */
  flies?: boolean;
}

export const RARITY_NAME: Record<Rarity, string> = { 1: "Common", 2: "Rare", 3: "Legend" };
/** How often an egg holds each rarity, out of 100. */
export const RARITY_WEIGHT: Record<Rarity, number> = { 1: 72, 2: 23, 3: 5 };

export const LOUDLINGS: Loudling[] = [
  // ------------------------------------------------------------------ common
  { id: "tootle", name: "Tootle", rarity: 1, sound: "TOOT!", colour: "#2ea3d6", grown: true },
  { id: "gigglet", name: "Gigglet", rarity: 1, sound: "HEE HEE!", colour: "#d94f8c" },
  { id: "rumblo", name: "Rumblo", rarity: 1, sound: "RUMBLE!", colour: "#5f8f4e", grown: true },
  { id: "purrum", name: "Purrum", rarity: 1, sound: "PURRR!", colour: "#f0963a" },
  { id: "cluckoo", name: "Cluckoo", rarity: 1, sound: "CLUCK!", colour: "#e9e9ee" },
  { id: "chirrup", name: "Chirrup", rarity: 1, sound: "CHIRP!", colour: "#7b5bd6" },
  { id: "whoopa", name: "Whoopa", rarity: 1, sound: "WHOOP!", colour: "#3f7de0" },
  { id: "blubbop", name: "Blubbop", rarity: 1, sound: "BLUB!", colour: "#27b3e6", grown: true },
  { id: "yodel", name: "Yodel", rarity: 1, sound: "YO-DEL!", colour: "#53b7d1", grown: true },
  { id: "boomble", name: "Boomble", rarity: 1, sound: "BOOM!", colour: "#9ccb3b", grown: true },
  { id: "ribbidum", name: "Ribbidum", rarity: 1, sound: "RIBBIT!", colour: "#f2c318" },
  // ------------------------------------------------------------------ rare
  { id: "zingaroo", name: "Zingaroo", rarity: 2, sound: "ZING!", colour: "#8a3fc4", grown: true },
  { id: "bumblehum", name: "Bumblehum", rarity: 2, sound: "HUMMM!", colour: "#f0b92b", grown: true, flies: true },
  { id: "wobblehorn", name: "Wobblehorn", rarity: 2, sound: "PAARP!", colour: "#f2c230", grown: true, flies: true },
  { id: "murmurl", name: "Murmurl", rarity: 2, sound: "MMMM!", colour: "#5b54a8", grown: true, flies: true },
  { id: "jinglefang", name: "Jinglefang", rarity: 2, sound: "JINGLE!", colour: "#a9c244", grown: true, flies: true },
  { id: "whirloo", name: "Whirloo", rarity: 2, sound: "WHIRRR!", colour: "#a45be0", flies: true },
  { id: "crescenda", name: "Crescenda", rarity: 2, sound: "LA LAAA!", colour: "#d9508f", flies: true },
  { id: "thumpet", name: "Thumpet", rarity: 2, sound: "THUMP!", colour: "#d9e2da" },
  { id: "presto", name: "Presto", rarity: 2, sound: "TA-DAA!", colour: "#6a3fb5" },
  // ------------------------------------------------------------------ legend
  { id: "kaboomba", name: "Kaboomba", rarity: 3, sound: "KA-BOOM!", colour: "#d9418c" },
  { id: "hullabaloo", name: "Hullabaloo", rarity: 3, sound: "HULLA-BALOO!", colour: "#7cc96a" },
  { id: "fortissimo", name: "Fortissimo", rarity: 3, sound: "ROOOAR!", colour: "#35a8dd" },
];

/** The Big Hush: the one who took the sound. Not in any egg; the class wakes it at the end of every game. */
export const BIG_HUSH = { id: "bighush", name: "The Big Hush", colour: "#6b3fa0" };

const BY_ID = new Map(LOUDLINGS.map((m) => [m.id, m]));
export const loudling = (id: string): Loudling | undefined => BY_ID.get(id);

/** The model a Loudling shows at a tower size: the grown-up one from size 2, where it has one. */
export const modelOf = (m: Loudling, level = 1): string => (m.grown && level >= 2 ? `${m.id}-grown` : m.id);

/** Every model file the roster can ask for (without ".glb"): the tests check each is in public/arcade/monsters. */
export const MODEL_FILES: string[] = [...LOUDLINGS.flatMap((m) => (m.grown ? [m.id, `${m.id}-grown`] : [m.id])), BIG_HUSH.id];

/** The class's collection as a count: how many of the Loudlings it has met. */
export function collected(ids: Iterable<string>): { have: number; of: number } {
  const seen = new Set<string>();
  for (const id of ids) if (BY_ID.has(id)) seen.add(id);
  return { have: seen.size, of: LOUDLINGS.length };
}
