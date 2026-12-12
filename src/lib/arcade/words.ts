/**
 * Spell Vault's word list: is a try a real English word, spelled right? (owner, 11 Dec 2026: "must use english and
 * correct spelling"). The list is public/arcade/words/english-3-10.txt (the public-domain ENABLE list, words of 3 to
 * 10 letters; CREDITS.txt), about 1 MB, fetched once and only when a Spell Vault game starts. British spellings the
 * list lacks are added here, and the game always accepts its own hidden word.
 */
export const WORDS_URL = "/arcade/words/english-3-10.txt";

/** British spellings and school words missing from the list (the classes learn British English too). */
export const EXTRA_WORDS = ["favourite", "favourites", "favouring", "colourful", "mum", "mums", "mummy", "okay", "email", "emails", "online", "website", "internet", "selfie", "laptop", "laptops"];

let loading: Promise<Set<string>> | null = null;

export function wordSet(text: string): Set<string> {
  const set = new Set<string>();
  for (const line of text.split(/\r?\n/)) { const w = line.trim().toLowerCase(); if (/^[a-z]+$/.test(w)) set.add(w); }
  for (const w of EXTRA_WORDS) set.add(w);
  return set;
}

/** The word list, fetched once per visit. Rejects when it cannot be loaded (the screen then says so and stops). */
export function loadWords(fetcher: typeof fetch = fetch): Promise<Set<string>> {
  if (!loading) {
    loading = fetcher(WORDS_URL).then((r) => { if (!r.ok) throw new Error(`word list ${r.status}`); return r.text(); }).then(wordSet);
    loading.catch(() => { loading = null; });
  }
  return loading;
}
