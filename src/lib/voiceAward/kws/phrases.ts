/**
 * What the phrase spotter listens for (10 Dec 2026): "HEC" followed by the first word of a command.
 *
 * Why the phrase and not the word: "HEC" alone is one short syllable, the hardest thing there is to
 * spot (on 384 test sentences in 11 voices it was caught 83% of the time with 5-9% false alarms; with
 * the command word after it, 93% with 0-2%). The teacher says nothing new: every command already
 * starts "HEC add ...", "HEC give ...", "HEC take ...", "HEC yes", "HEC undo", "HEC cancel".
 *
 * The model spells with 500 word pieces (public/voice-kws/tokens.txt). The pieces below were made
 * with its own SentencePiece model, so nothing has to be spelled on the device; the suite checks that
 * every piece is in tokens.txt. Several spellings of the wake word cover how it comes out of
 * different mouths ("heck", "hek", "hack", the letters H-E-C).
 *
 * Pure: imports only ./contextGraph (types).
 */
import type { GraphPhrase } from "./contextGraph";

/** Spellings of the wake word, as the model's word pieces. */
export const WAKE_SPELLINGS: Record<string, string[]> = {
  HECK: ["▁HE", "CK"],
  "H E C": ["▁", "H", "▁E", "▁C"],
  HEC: ["▁HE", "C"],
  HEK: ["▁HE", "K"],
  HACK: ["▁HA", "CK"],
  HEG: ["▁HE", "G"],
  HECT: ["▁HE", "C", "T"],
};

/** First words of a command, as the model's word pieces. */
export const COMMAND_WORDS: Record<string, string[]> = {
  ADD: ["▁A", "D", "D"],
  GIVE: ["▁GIVE"],
  TAKE: ["▁TAKE"],
  PLUS: ["▁P", "LU", "S"],
  MINUS: ["▁MIN", "US"],
  AWARD: ["▁A", "WARD"],
  REMOVE: ["▁RE", "MO", "VE"],
  DEDUCT: ["▁DE", "D", "U", "C", "T"],
  SUBTRACT: ["▁SU", "B", "T", "R", "ACT"],
  YES: ["▁YES"],
  NO: ["▁NO"],
  UNDO: ["▁UN", "D", "O"],
  CANCEL: ["▁CAN", "CE", "L"],
  CONFIRM: ["▁CON", "F", "IR", "M"],
  OKAY: ["▁OKAY"],
  STOP: ["▁ST", "O", "P"],
};

/** Boost per word piece and the mean acoustic probability a phrase must reach: the values the test set was run with. */
export const KWS_BOOST = 2.0;
export const KWS_THRESHOLD = 0.1;

export interface SpotPhrase {
  /** "HEC ADD": what is reported (the spelling that matched is not). */
  phrase: string;
  pieces: string[];
  /** How many of the pieces are the wake word. */
  wakePieces: number;
}

export function spotPhrases(): SpotPhrase[] {
  const out: SpotPhrase[] = [];
  const seen = new Set<string>();
  for (const wake of Object.values(WAKE_SPELLINGS)) {
    for (const [word, pieces] of Object.entries(COMMAND_WORDS)) {
      const all = [...wake, ...pieces];
      const key = all.join(" ");
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ phrase: `HEC ${word}`, pieces: all, wakePieces: wake.length });
    }
  }
  return out;
}

/** tokens.txt ("piece id" a line) as a map. */
export function parseTokens(text: string): Map<string, number> {
  const m = new Map<string, number>();
  for (const line of text.split(/\r?\n/)) {
    const i = line.lastIndexOf(" ");
    if (i <= 0) continue;
    const id = Number(line.slice(i + 1));
    if (Number.isInteger(id)) m.set(line.slice(0, i), id);
  }
  return m;
}

/**
 * The phrases as token ids for the keyword graph. The reported phrase carries how many pieces are the
 * wake word ("HEC ADD|2"), so a hit can say where the wake word ended (see hitWake).
 */
export function graphPhrases(tokens: Map<string, number>): GraphPhrase[] {
  return spotPhrases().map((p) => {
    const ids = p.pieces.map((s) => {
      const id = tokens.get(s);
      if (id === undefined) throw new Error(`The listening model has no word piece "${s}".`);
      return id;
    });
    return { tokens: ids, phrase: `${p.phrase}|${p.wakePieces}` };
  });
}

/** "HEC ADD|2" -> the phrase and the number of wake-word pieces. */
export function hitWake(reported: string): { phrase: string; wakePieces: number } {
  const i = reported.lastIndexOf("|");
  if (i < 0) return { phrase: reported, wakePieces: 1 };
  return { phrase: reported.slice(0, i), wakePieces: Math.max(1, Number(reported.slice(i + 1)) || 1) };
}
