/**
 * Hushbreakers: Spell Vault, the word grid (owner, 11 Dec 2026: "a grid maybe 6x7 where 6 means number of letters
 * in the word and 7 = number of trials, so the students try to guess the word. but must use english and correct
 * spelling").
 *
 * The Hush has locked a word in a vault. The grid has one column for each letter of the word and one row for each
 * try. A try is accepted only when it is a real English word, spelled right, with the right number of letters
 * (the word list is lib/arcade/words.ts); a try that is not is handed back with the reason and costs no row, so a
 * spelling slip teaches instead of punishing. After a try every letter is lit: in the right place, in the word but
 * somewhere else, or not in the word. When the word is found or the rows run out, the word, the teacher's question
 * and the explanation are shown (the evidence report: the right answer with a short reason after every question).
 *
 * The words come from the teacher's own question set: every answer that is one word (or "a cat", "It's a cat."
 * with "cat" accepted), with the question as the clue and its picture, if it has one. A set with too few one-word
 * answers is filled from a short word list for the class's band, and the screen says so.
 *
 * Crews take turns, one row each, and the child who types for a crew changes every row. Gems follow the language:
 * a letter found, a word solved; never speed (there is no clock), and no crew is paid extra for being behind (Phase 1
 * of the research review: right answers decide the winner). Alone there is one crew of one child.
 *
 * Not for ages 4-6 (band 0): every try is typed, and the Phase 1 floor says the youngest never type (VAULT.minBand).
 *
 * Pure: the suite loads it with judge.ts, levels.ts and crews.ts (scripts/pgtest/arcade-vault.test.mjs).
 */
import { CREW_LOOKS, gemsFor } from "./crews";
import { rng } from "./judge";
import type { Band, Plan } from "./levels";
import type { Question } from "./types";

export const VAULT = {
  /** the lowest band that plays: band 0 (ages 4-6) never types (Phase 1 floor, ask.ts floorWay) */
  minBand: 1,
  shortest: 3,
  longest: 10,
  /** rows are letters + 1 (the owner's 6 x 7), never fewer than this */
  fewestRows: 5,
  mostRows: 8,
  /** words in one game */
  mostWords: 8,
  /** gems for a letter found in the right place for the first time in this word, and for one found elsewhere */
  here: 20,
  near: 10,
  /** a real word spelled right earns a little even when no letter is new: the spelling is the point */
  spelled: 5,
};

export type Mark = "here" | "near" | "out";

export interface Target {
  word: string;
  /** what is shown to find it: the teacher's question with the word blanked, or the word list's clue */
  clue: string;
  picture: string;
  /** said and shown when the word is found or the rows run out */
  explain: string;
  level: 1 | 2 | 3;
  /** the question it came from (the one whose text is the clue), or "" for the word list */
  from: string;
  /** where the word came from: the set in play, an earlier unit of the same book, or the spare list (unset = the set) */
  src?: "set" | "earlier" | "spare";
}

const STRIP = /^(?:it'?s|it is|this is|that is|they'?re|they are|there is|i am|i'?m)\s+/;

/** The one word an answer stands for, or null when it is a phrase or a sentence. */
export function oneWord(text: string): string | null {
  let s = (text ?? "").toLowerCase().replace(/[’`]/g, "'").trim().replace(/[.!?,;:"]+$/g, "").replace(/^["']+|["']+$/g, "").trim();
  s = s.replace(STRIP, "").replace(/^(?:a|an|the|some)\s+/, "").trim();
  return new RegExp(`^[a-z]{${VAULT.shortest},${VAULT.longest}}$`).test(s) ? s : null;
}

/** The question as a clue: the word itself blanked out, so the clue never gives it away. */
export function clueOf(q: string, word: string): string {
  const out = (q ?? "").replace(new RegExp(`\\b${word}\\b`, "gi"), "_".repeat(Math.min(word.length, 6))).trim();
  return out;
}

/** A returning question the Games page mixed in (record.ts mixIn marks it `back`; from another set its id is "r1-q4"). */
const RETURNING = /^r\d+-/;
/** A sentence frame with a blank ("I can ___ a bike."), or the ready-made sets' "say" question of a word ("w-ride-s"). */
const isFrame = (q: Question) => /_{2,}/.test(q.q ?? "") || /-s$/.test(q.id ?? "");

interface Found { target: Target; vocab: boolean; back: boolean }

/**
 * The hidden words of some questions, in their order, each word once. Questions that share a word are ONE word: the
 * ready-made book sets (lib/arcade/ready.ts) ask each of a unit's words twice, "w-<slug>-c" (choose: its photo, or
 * "Which word means ...?") and "w-<slug>-s" (say: a sentence with a blank only that word fits). The clue is the
 * sentence with the blank when there is one, else the first question; the picture is the first any of them has.
 */
function gather(questions: Question[] | null | undefined, src: "set" | "earlier"): Found[] {
  const by = new Map<string, { qs: Question[]; vocab: boolean; back: boolean }>();
  for (const q of questions ?? []) {
    if (!q || q.type === "talk" || q.type === "act" || q.type === "order" || q.type === "read" || q.type === "fix") continue;
    const word = [q.answer, ...(q.accept ?? [])].map(oneWord).find((w): w is string => !!w);
    if (!word) continue;
    const e = by.get(word) ?? { qs: [], vocab: false, back: false };
    e.qs.push(q);
    if (q.skill === "vocabulary") e.vocab = true;
    if (q.back || RETURNING.test(q.id ?? "")) e.back = true;
    by.set(word, e);
  }
  return [...by].map(([word, e]) => {
    const clueQ = e.qs.find(isFrame) ?? e.qs[0];
    return {
      vocab: e.vocab, back: e.back,
      target: {
        word, clue: clueOf(clueQ.q, word),
        picture: e.qs.map((q) => q.picture ?? "").find(Boolean) ?? "",
        explain: clueQ.explain || e.qs.map((q) => q.explain ?? "").find(Boolean) || "",
        level: clueQ.level ?? 2, from: clueQ.id, src,
      },
    };
  });
}

/**
 * The words a question set offers, in the set's order, each once. Only questions whose right answer is one word:
 * a sentence to fix, words to put in order, a read-aloud, a talk or something acted out are left out.
 */
export function wordsFrom(questions: Question[]): Target[] {
  return gather(questions, "set").map((f) => f.target);
}

type Spare = [word: string, clue: string, explain: string, picture?: string];
/** Words for a set with too few one-word answers: a short list for each band, everyday words the books teach. */
const SPARE: Spare[][] = [
  [
    ["cat", "It says meow.", "C-A-T, cat. A cat says meow.", "cat"], ["dog", "It says woof.", "D-O-G, dog. A dog says woof.", "dog"],
    ["bus", "We ride it to school.", "B-U-S, bus. The bus is big.", "bus"], ["egg", "A hen lays it.", "E-G-G, egg. Two letters g.", "egg"],
    ["duck", "It says quack.", "D-U-C-K, duck. The ck says k.", "duck"], ["fish", "It swims in water.", "F-I-S-H, fish. S and h say sh.", "fish"],
    ["tree", "It is tall and green.", "T-R-E-E, tree. Two letters e.", "tree"], ["book", "We read it.", "B-O-O-K, book. Two letters o.", "book"],
    ["cake", "We eat it on a birthday.", "C-A-K-E, cake. The e at the end is quiet.", "cake"], ["milk", "A white drink from a cow.", "M-I-L-K, milk.", "milk"],
    ["frog", "It is green and it jumps.", "F-R-O-G, frog.", "frog"], ["ball", "We kick it.", "B-A-L-L, ball. Two letters l.", "ball"],
  ],
  [
    ["apple", "A red or green fruit.", "A-P-P-L-E. Two letters p.", "apple"], ["horse", "A big animal we can ride.", "H-O-R-S-E. The e at the end is quiet.", "horse"],
    ["house", "A home for a family.", "H-O-U-S-E. O and u together say ow.", "house"], ["zebra", "A horse with black and white stripes.", "Z-E-B-R-A.", "zebra"],
    ["train", "It runs on rails.", "T-R-A-I-N. A and i together say ay.", "train"], ["snake", "A long animal with no legs.", "S-N-A-K-E. The e makes the a say its name.", "snake"],
    ["clock", "It tells the time.", "C-L-O-C-K. The ck says k.", "clock"], ["chair", "We sit on it.", "C-H-A-I-R.", "chair"],
    ["lemon", "A sour yellow fruit.", "L-E-M-O-N.", "lemon"], ["pencil", "We write with it.", "P-E-N-C-I-L. The c says s.", "pencil"],
    ["orange", "A fruit and a colour.", "O-R-A-N-G-E. The g says j.", "orange"], ["table", "We eat at it.", "T-A-B-L-E. The le says l.", "table"],
  ],
  [
    ["friend", "Someone you like and trust.", "F-R-I-E-N-D: i before e in friend."], ["because", "The word that starts a reason.", "B-E-C-A-U-S-E: Big Elephants Can Always Understand Small Elephants."],
    ["weather", "Sunny, rainy or windy.", "W-E-A-T-H-E-R. Whether (if) is a different word."], ["beautiful", "Very, very pretty.", "B-E-A-U-T-I-F-U-L: beauty + ful, and the y becomes i."],
    ["kitchen", "The room where we cook.", "K-I-T-C-H-E-N. The t is quiet."], ["different", "Not the same.", "D-I-F-F-E-R-E-N-T. Two letters f."],
    ["library", "A place full of books to borrow.", "L-I-B-R-A-R-Y. Say both r's: li-brar-y."], ["answer", "What you give to a question.", "A-N-S-W-E-R. The w is quiet."],
    ["thought", "The past of think.", "T-H-O-U-G-H-T: think, thought."], ["holiday", "Days with no school.", "H-O-L-I-D-A-Y."],
    ["climate", "The usual weather of a place.", "C-L-I-M-A-T-E."], ["neighbour", "Someone who lives next door.", "N-E-I-G-H-B-O-U-R. The gh is quiet."],
  ],
  [
    ["necessary", "Needed; you must have it.", "N-E-C-E-S-S-A-R-Y: one collar (c), two sleeves (ss)."], ["recycle", "To use paper or bottles again.", "R-E-C-Y-C-L-E: re (again) + cycle."],
    ["opinion", "What you think about something.", "O-P-I-N-I-O-N. In my opinion, ..."], ["argument", "A reason for or against an idea.", "A-R-G-U-M-E-N-T: argue loses its e."],
    ["evidence", "Facts that show something is true.", "E-V-I-D-E-N-C-E."], ["although", "A word like but, at the start of a clause.", "A-L-T-H-O-U-G-H: one l at the start."],
    ["separate", "Apart; not together.", "S-E-P-A-R-A-T-E: there is a rat in separate."], ["describe", "To say what something is like.", "D-E-S-C-R-I-B-E: de, not di."],
    ["solution", "The answer to a problem.", "S-O-L-U-T-I-O-N: solve, solution."], ["pollution", "Dirty air, water or land.", "P-O-L-L-U-T-I-O-N. Two letters l."],
    ["advantage", "A good point of something.", "A-D-V-A-N-T-A-G-E. Its opposite is disadvantage."], ["increase", "To go up.", "I-N-C-R-E-A-S-E. Its opposite is decrease."],
  ],
];

export const spareWords = (band: Band): Target[] =>
  SPARE[band].map(([word, clue, explain, picture]) => ({ word, clue, explain, picture: picture ? `/deck-photos/${picture}.jpg` : "", level: (band <= 1 ? 1 : 2) as 1 | 2, from: "", src: "spare" as const }));

/** Rows for a word: one more than its letters (6 letters, 7 tries), and one more again for the youngest. */
export function rowsFor(letters: number, band: Band): number {
  return Math.max(VAULT.fewestRows, Math.min(VAULT.mostRows + (band === 0 ? 1 : 0), letters + 1 + (band === 0 ? 1 : 0)));
}

/**
 * Words in a game. The Games page offers 3, 4 or 6 words for this mode; a count of questions meant for the other
 * modes (8, 12, 20) is read as about one word for three questions.
 */
export function wordsForLength(gates: number): number {
  if (gates <= VAULT.mostWords) return Math.max(1, Math.round(gates));
  return Math.max(2, Math.min(VAULT.mostWords, Math.round(gates / 3)));
}

/**
 * Light the letters of a try: the right place first, then each letter of the word used at most once for "near"
 * (so "speed" against "steep" does not light three e's).
 */
export function mark(guess: string, word: string): Mark[] {
  const g = guess.toLowerCase(), w = word.toLowerCase();
  const out: Mark[] = Array.from({ length: g.length }, () => "out");
  const left = new Map<string, number>();
  for (let i = 0; i < w.length; i++) {
    if (g[i] === w[i]) out[i] = "here";
    else left.set(w[i], (left.get(w[i]) ?? 0) + 1);
  }
  for (let i = 0; i < g.length; i++) {
    if (out[i] === "here") continue;
    const n = left.get(g[i]) ?? 0;
    if (n > 0) { out[i] = "near"; left.set(g[i], n - 1); }
  }
  return out;
}

/** What the keyboard shows for each letter after these rows: the best that letter has been. */
export function keysOf(rows: { guess: string; marks: Mark[] }[]): Record<string, Mark> {
  const rank: Record<Mark, number> = { out: 0, near: 1, here: 2 };
  const keys: Record<string, Mark> = {};
  for (const r of rows) r.marks.forEach((m, i) => { const k = r.guess[i]; if (!keys[k] || rank[m] > rank[keys[k]]) keys[k] = m; });
  return keys;
}

// ---------------------------------------------------------------------------------------------- the game

export interface VaultCrew { name: string; colour: string; gems: number; members: string[]; next: number }
export interface VaultRow { guess: string; marks: Mark[]; crew: number; by: string; gems: number }
export interface VaultRound {
  target: Target;
  rows: VaultRow[];
  /** how many rows the grid has */
  of: number;
  /** the crew whose turn it is */
  crew: number;
  /** tries handed back (not a word, wrong length, said before), for the teacher's summary */
  slips: number;
  /** the clue is on screen (at once for bands 0-1; after a third of the rows above) */
  clue: boolean;
  /** letters given before the first row (the first letter for bands 0-1) */
  given: number[];
  done: null | "solved" | "locked";
}
export interface VaultState {
  plan: Plan;
  players: { id: string; name: string }[];
  crews: VaultCrew[];
  words: Target[];
  /** how many of the words came from the spare list, not the teacher's set */
  spare: number;
  /** how many came back from earlier units of the same book (ModeProps.earlier), not the set in play */
  review: number;
  at: number;
  round: VaultRound | null;
  played: { word: string; solved: boolean; tries: number; slips: number }[];
  seed: number;
}

export interface VaultConfig {
  players: { id: string; name: string }[];
  crews: number;
  questions: Question[];
  plan: Plan;
  gates: number;
  seed: number;
  /** the vocabulary questions of the EARLIER units of the same book, nearest unit first (a ready-made set in play) */
  earlier?: Question[];
}

function shuffle<T>(a: T[], rand: () => number): T[] {
  const out = [...a];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

/**
 * The words of a game, in tiers, each shuffled, taken until the game has its number:
 *   1. the returning questions the Games page mixed in (record.ts): a missed word always comes back;
 *   2. a set that marks its vocabulary (the ready-made book sets, or a sheet with the "Skill" column): the set's
 *      own words, then the words of EARLIER units of the same book (`earlier`, nearest first: a window of about
 *      three times what is still needed is shuffled, so the review is recent but not always the same), then the
 *      set's other one-word answers;
 *      a set with no vocabulary mark (a teacher's own sheet, a grammar part): its one-word answers, then `earlier`;
 *   3. the band's spare list, last.
 * Never a later unit: the page passes only earlier ones.
 */
export function pickWords(questions: Question[], band: Band, want: number, rand: () => number, earlier?: Question[]): { words: Target[]; spare: number; review: number } {
  const words: Target[] = [];
  const have = new Set<string>();
  const take = (from: Target[]) => { for (const t of from) { if (words.length >= want) return; if (have.has(t.word)) continue; have.add(t.word); words.push(t); } };
  const own = gather(questions, "set");
  const marked = own.some((f) => f.vocab);
  const ofEarlier = () => {
    const all = gather(earlier, "earlier");
    const pool = (all.some((f) => f.vocab) ? all.filter((f) => f.vocab) : all).map((f) => f.target).filter((t) => !have.has(t.word));
    const need = want - words.length;
    return need > 0 ? shuffle(pool.slice(0, need * 3), rand) : [];
  };
  take(shuffle(own.filter((f) => f.back).map((f) => f.target), rand));
  const rest = own.filter((f) => !f.back);
  if (marked) {
    take(shuffle(rest.filter((f) => f.vocab).map((f) => f.target), rand));
    take(ofEarlier());
    take(shuffle(rest.filter((f) => !f.vocab).map((f) => f.target), rand));
  } else {
    take(shuffle(rest.map((f) => f.target), rand));
    take(ofEarlier());
  }
  take(shuffle(spareWords(band), rand));
  return { words, spare: words.filter((t) => t.src === "spare").length, review: words.filter((t) => t.src === "earlier").length };
}

export function startVault(c: VaultConfig): VaultState {
  const rand = rng(c.seed);
  const n = Math.max(1, Math.min(4, c.crews, Math.max(1, c.players.length)));
  const kids = shuffle(c.players, rand);
  const crews: VaultCrew[] = Array.from({ length: n }, (_, i) => ({ name: CREW_LOOKS[i].name, colour: CREW_LOOKS[i].colour, gems: 0, members: [], next: 0 }));
  kids.forEach((k, i) => crews[i % n].members.push(k.name));
  const { words, spare, review } = pickWords(c.questions, c.plan.band, wordsForLength(c.gates), rand, c.earlier);
  return { plan: c.plan, players: c.players, crews, words, spare, review, at: -1, round: null, played: [], seed: c.seed };
}

/** Open the next word, or return the state unchanged when the game is over. The first crew moves on each word. */
export function nextWord(s: VaultState): VaultState {
  const at = s.at + 1;
  if (at >= s.words.length) return { ...s, at, round: null };
  const target = s.words[at];
  const young = s.plan.band <= 1;
  const round: VaultRound = { target, rows: [], of: rowsFor(target.word.length, s.plan.band), crew: at % s.crews.length, slips: 0, clue: young, given: young ? [0] : [], done: null };
  return { ...s, at, round };
}

export const over = (s: VaultState) => s.at >= s.words.length;

/** Who types for the crew whose turn it is. */
export function speller(s: VaultState): string {
  const r = s.round;
  if (!r) return "";
  const c = s.crews[r.crew];
  return c.members.length ? c.members[c.next % c.members.length] : c.name;
}

export type TryResult =
  | { ok: false; why: "short" | "long" | "letters" | "notword" | "again"; say: string }
  | { ok: true; marks: Mark[]; gems: number; solved: boolean; locked: boolean };

/**
 * One try at the word. `isWord` is the word list's answer (lib/arcade/words.ts); the target itself is always a word.
 * A try that is handed back changes nothing but the slip count, and the same crew tries again.
 */
export function tryWord(s: VaultState, raw: string, isWord: (w: string) => boolean): { state: VaultState; result: TryResult } {
  const r = s.round;
  if (!r || r.done) return { state: s, result: { ok: false, why: "letters", say: "" } };
  const guess = (raw ?? "").trim().toLowerCase();
  const n = r.target.word.length;
  const slip = (why: "short" | "long" | "letters" | "notword" | "again", say: string) =>
    ({ state: { ...s, round: { ...r, slips: r.slips + 1 } }, result: { ok: false as const, why, say } });
  if (!/^[a-z]*$/.test(guess)) return slip("letters", "Only the letters A to Z.");
  if (guess.length < n) return slip("short", `The word has ${n} letters. Fill every box.`);
  if (guess.length > n) return slip("long", `The word has ${n} letters.`);
  if (r.rows.some((x) => x.guess === guess)) return slip("again", `${guess.toUpperCase()} was tried already. Try a new word.`);
  if (guess !== r.target.word && !isWord(guess)) return slip("notword", `${guess.toUpperCase()} is not a word we know. Check the spelling and try again.`);

  const marks = mark(guess, r.target.word);
  const solved = guess === r.target.word;
  // letters new to this word: a place found for the first time, or a letter first seen in the word
  const knownHere = new Set<number>(r.given);
  const knownNear = new Set<string>();
  for (const x of r.rows) x.marks.forEach((m, i) => { if (m === "here") knownHere.add(i); if (m !== "out") knownNear.add(x.guess[i]); });
  for (const i of r.given) knownNear.add(r.target.word[i]);
  let gems = VAULT.spelled;
  marks.forEach((m, i) => {
    if (m === "here" && !knownHere.has(i)) { gems += VAULT.here; knownHere.add(i); knownNear.add(guess[i]); }
    else if (m === "near" && !knownNear.has(guess[i])) { gems += VAULT.near; knownNear.add(guess[i]); }
  });
  if (solved) gems += gemsFor({ level: r.target.level }, { ok: true, tryNo: 1, together: false });

  const by = speller(s);
  const crews = s.crews.map((c, i) => (i === r.crew ? { ...c, gems: c.gems + gems, next: c.next + 1 } : c));
  const rows = [...r.rows, { guess, marks, crew: r.crew, by, gems }];
  const locked = !solved && rows.length >= r.of;
  const clue = r.clue || rows.length >= Math.ceil(r.of / 3);
  const done = solved ? "solved" : locked ? "locked" : null;
  const round: VaultRound = { ...r, rows, crew: done ? r.crew : (r.crew + 1) % s.crews.length, clue, done };
  const played = done ? [...s.played, { word: r.target.word, solved, tries: rows.length, slips: r.slips }] : s.played;
  return { state: { ...s, crews, round, played }, result: { ok: true, marks, gems, solved, locked } };
}

/** The teacher asks for the clue early (a button on the screen). */
export const showClue = (s: VaultState): VaultState => (s.round ? { ...s, round: { ...s.round, clue: true } } : s);

/** Crews by gems, most first (crews are ranked, never children). */
export const standings = (s: VaultState) => s.crews.map((c, i) => ({ ...c, i })).sort((a, b) => b.gems - a.gems || a.i - b.i);

/** What is kept: words played, words solved, crews' gems, and each word's tries and handed-back slips. */
export function vaultSummary(s: VaultState) {
  return {
    asked: s.played.length,
    right: s.played.filter((p) => p.solved).length,
    crews: s.crews.map((c) => ({ name: c.name, gems: c.gems })),
    words: s.played,
    spare: s.spare,
    ...(s.review ? { review: s.review } : {}),
  };
}
