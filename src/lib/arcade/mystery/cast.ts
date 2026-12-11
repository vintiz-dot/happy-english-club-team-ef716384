/**
 * The Midnight Guest (the arcade's mystery game; owner, 11 Dec 2026: "something like 100 suspects, each clue
 * reduces the suspects by half till there's just one left").
 *
 * This file makes the GUESTS. Every guest is drawn by the app from seven things a class can SEE on a portrait:
 * a hat, glasses, a red scarf, the colour of the coat, what is in the hand, a cat, and rain on them. Seven
 * yes-or-no things give 2 x 2 x 2 x 2 x 2 x 2 x 2 = 128 different guests, one of each, so every clue about one of
 * those things sends exactly half of the guests still in the room home, and seven clues leave one. A shorter game
 * uses five or six of the seven (32 or 64 guests); the others are still drawn, and mean nothing.
 *
 * Everything here is made up for this game: the names, the jobs, the faces. Nothing is copied from a published
 * game, and no guest is a real person.
 *
 * Pure: imports only the arcade's seeded shuffle.
 */
import { rng, shuffled } from "../judge";

export type TraitId = "hat" | "glasses" | "scarf" | "coat" | "item" | "cat" | "wet";

/** In the order a portrait is read: head, face, neck, body, hand, shoulder, weather. */
export const TRAITS: TraitId[] = ["hat", "glasses", "scarf", "coat", "item", "cat", "wet"];

/**
 * What `true` means for each trait. Two of them are not "has / has not" but "this or that":
 *   coat  true = a green coat,   false = a purple coat
 *   item  true = holds a lantern, false = holds an umbrella
 */
export type Bits = Record<TraitId, boolean>;

export type Size = 32 | 64 | 128;

export interface Look {
  /** indexes into the palettes and shapes Portrait.tsx draws */
  skin: number; hair: number; hairStyle: number; hatStyle: number; face: number; brow: number; mouth: number; nose: number;
  /** the wall behind the face inside the frame */
  back: number;
}

export interface Suspect {
  id: number;
  name: string;
  /** "baker", "pilot": what the guest says they are */
  job: JobId;
  bits: Bits;
  look: Look;
  /** the screen's voice for this guest: higher or lower, quicker or slower */
  voice: { pitch: number; rate: number };
}

export interface Cast {
  suspects: Suspect[];
  /** the traits the clues are about, in the order the clues come */
  order: TraitId[];
  culprit: number;
}

export type JobId = "baker" | "pilot" | "painter" | "singer" | "doctor" | "magician" | "gardener" | "sailor" | "teacher" | "dancer" | "writer" | "clockmaker" | "explorer" | "librarian" | "drummer" | "chef";

export const JOBS: JobId[] = ["baker", "pilot", "painter", "singer", "doctor", "magician", "gardener", "sailor", "teacher", "dancer", "writer", "clockmaker", "explorer", "librarian", "drummer", "chef"];

const FIRST = [
  "Ada", "Ben", "Cleo", "Dan", "Elsa", "Finn", "Gigi", "Hugo", "Ivy", "Jack", "Kiki", "Leo", "Mimi", "Ned", "Olive", "Pablo",
  "Queenie", "Remy", "Suki", "Theo", "Uma", "Vince", "Wanda", "Xavi", "Yuki", "Zack", "Bella", "Coco", "Dora", "Enzo", "Flora", "Gus",
];
const LAST = [
  "Crumb", "Gale", "Moth", "Thimble", "Pond", "Marsh", "Finch", "Wren", "Bramble", "Fig", "Tumble", "Pickle", "Button", "Sparrow", "Frost", "Ember",
  "Cobble", "Nettle", "Puddle", "Whistle", "Dapple", "Mint", "Clover", "Biscuit", "Marble", "Ripple", "Thistle", "Acorn", "Pebble", "Twig", "Noodle", "Bell",
];

export const SIZES: Size[] = [32, 64, 128];
export const cluesFor = (size: Size): number => (size === 32 ? 5 : size === 64 ? 6 : 7);

/** The whole hotel for one game: the same seed always gives the same guests, clue order and culprit. */
export function makeCast(size: Size, seed: number): Cast {
  const rand = rng((seed >>> 0) || 1);
  const k = cluesFor(size);
  const order = shuffled(TRAITS, rand).slice(0, k);
  const free = TRAITS.filter((t) => !order.includes(t));
  const first = shuffled(FIRST, rand), last = shuffled(LAST, rand), jobs = shuffled(JOBS, rand);
  const seats = shuffled(Array.from({ length: size }, (_, i) => i), rand);
  const suspects: Suspect[] = seats.map((combo, id) => {
    const bits = {} as Bits;
    order.forEach((t, i) => { bits[t] = ((combo >> i) & 1) === 1; });
    for (const t of free) bits[t] = rand() < 0.5;
    const pick = (n: number) => Math.floor(rand() * n);
    return {
      id,
      // 32 x 32 pairs, never the same pair twice inside 128
      name: `${first[id % 32]} ${last[(id + 5 * Math.floor(id / 32)) % 32]}`,
      job: jobs[id % jobs.length],
      bits,
      look: { skin: pick(6), hair: pick(7), hairStyle: pick(6), hatStyle: pick(4), face: pick(3), brow: pick(3), mouth: pick(4), nose: pick(3), back: pick(5) },
      voice: { pitch: Math.round((0.7 + rand() * 0.9) * 100) / 100, rate: Math.round((0.86 + rand() * 0.2) * 100) / 100 },
    };
  });
  return { suspects, order, culprit: Math.floor(rand() * size) };
}

/** The guests a clue about `trait` clears: everyone who is NOT like the culprit there. */
export function cleared(cast: Cast, still: number[], trait: TraitId): number[] {
  const want = cast.suspects[cast.culprit].bits[trait];
  return still.filter((id) => cast.suspects[id].bits[trait] !== want);
}
