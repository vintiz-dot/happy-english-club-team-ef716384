// A lesson's talk phrases as flashcards (fluency revamp, owner 9 Dec 2026): the
// whole sentences children practise in the deck's fluency routines go into each
// present child's Fix-It deck (srs_cards, SuperMemo-2), so they come back days and
// weeks later, which is when recalling them does the most good.
//
// A card shows the sentence with one word left out ("Say the whole sentence: The
// eagle ... in a nest."), a hint with the word's first letter, and the whole
// sentence on the back. The left-out word is a unit word when the sentence has
// one, else its last word. Cards use source "vocab", so the younger bands get the
// Listen button; no name is ever written into a card.
//
// Pure; imports only types.

import type { Deck, Unit } from "./types";

export type PhraseCard = { front: string; back: string; hint: string };

const LONG = new Set(["4-3-2", "retell", "task repeat", "chunk sprint", "question chain"]);
export const PHRASE_CARD_PREFIX = "Say the whole sentence:";

function gap(sentence: string, words: string[]): { front: string; word: string } | null {
  const lower = sentence.toLowerCase();
  const hit = words
    .filter((w) => !w.includes("/") && w.length > 2)
    .map((w) => ({ w, i: lower.search(new RegExp(`\\b${w.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`)) }))
    .filter((x) => x.i >= 0)
    .sort((a, b) => b.w.length - a.w.length)[0];
  if (hit) return { front: `${sentence.slice(0, hit.i)}…${sentence.slice(hit.i + hit.w.length)}`, word: sentence.slice(hit.i, hit.i + hit.w.length) };
  const m = sentence.match(/^(.*\s)([A-Za-z'-]{3,})([.!]?)$/);
  return m ? { front: `${m[1]}…${m[3]}`, word: m[2] } : null;
}

/** Up to `max` cards from a deck's talk routines: whole statements of 4-14 words, each once. */
export function phraseCards(deck: Deck, unit: Unit, max = 6): PhraseCard[] {
  const words = unit.decks.flatMap((d) => d.slides.flatMap((s) => (s.kind === "vocab" ? s.words.map((w) => w.word) : [])));
  const seen = new Set<string>();
  const out: PhraseCard[] = [];
  for (const s of deck.slides) {
    if (s.kind !== "fluency" || !LONG.has(s.routine)) continue;
    for (const c of s.chunks) {
      const t = c.trim();
      const n = t.split(/\s+/).length;
      if (seen.has(t) || t.includes("?") || /_{2,}|\{s\d\}|^\(/.test(t) || n < 4 || n > 14) continue;
      const g = gap(t, words);
      if (!g) continue;
      seen.add(t);
      out.push({ front: `${PHRASE_CARD_PREFIX} ${g.front.replace(/…\.$/, "…")}`, back: t, hint: `Unit ${unit.unit}: the missing word starts with "${g.word[0].toLowerCase()}".` });
      if (out.length >= max) return out;
    }
  }
  return out;
}
