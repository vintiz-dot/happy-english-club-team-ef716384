/**
 * Speaking games: what the device HEARD against what the child was asked to SAY (owner, 10 Dec 2026: games that
 * "push for" fluent speaking, where the voice is the controller and nothing is won by tapping).
 *
 * Pure and imports nothing, so the suite loads it on its own (scripts/pgtest/speak-games.test.mjs). The listening
 * itself is src/lib/speakGames/listen.ts; this file only decides, from the words that came back, whether the child
 * said it. Three rules shape every decision here:
 *
 *   1. A speech engine writes "it's" where a child said "it is" and "3" where they said "three". Those are the same
 *      answer, so both sides are folded to one spelling before they are compared (`normalise`).
 *   2. A child is never failed for the engine's small mishearing: in "say it" tasks a word of five letters or more
 *      may differ by one letter, and one word in five may be missing. The exception is a grammar FIX, where the
 *      small word or the -s IS the answer: there every word must be there, exactly (`strict`).
 *   3. An open answer ("say a sentence with 'because'") is judged on what can be counted: the word is in it, it is
 *      long enough, and it is not the question read back. Nothing here pretends to judge ideas; that is Teach Pip's
 *      job, with a teacher behind it.
 */

/** Words a child says while thinking; never counted for or against them. */
const FILLERS = new Set(["um", "uh", "er", "erm", "ah", "hmm", "mm", "eh", "oh"]);

const WHOLE: Record<string, string> = {
  "can't": "can not", cannot: "can not", "won't": "will not", "shan't": "shall not", "ain't": "is not",
  "let's": "let us", "i'm": "i am", "y'all": "you all", gonna: "going to", wanna: "want to", gotta: "got to",
  okay: "ok", mum: "mom", mummy: "mom", mommy: "mom", daddy: "dad", grandma: "grandmother", grandpa: "grandfather",
  granny: "grandmother", colour: "color", colours: "colors", favourite: "favorite", centre: "center", metre: "meter",
  metres: "meters", grey: "gray", neighbour: "neighbor", neighbours: "neighbors", travelling: "traveling",
  programme: "program", theatre: "theater", "o'clock": "oclock",
};

/** he's / it's / what's ... : "is" (a child who said "he has" for "he's" is still matched: see `same`). */
const IS_WORDS = new Set(["he", "she", "it", "that", "what", "there", "here", "who", "where", "how", "when", "why", "this", "everyone", "everybody", "someone", "nobody", "something", "nothing", "everything", "one"]);

const SMALL = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const ORDINALS: Record<string, string> = { "1st": "first", "2nd": "second", "3rd": "third", "4th": "fourth", "5th": "fifth", "6th": "sixth", "7th": "seventh", "8th": "eighth", "9th": "ninth", "10th": "tenth" };

/** 0-999 in words; anything else is left as it was written. */
export function numberWords(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n > 999) return String(n);
  if (n < 20) return SMALL[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? " " + SMALL[n % 10] : "");
  const rest = n % 100;
  return SMALL[Math.floor(n / 100)] + " hundred" + (rest ? " " + numberWords(rest) : "");
}

/**
 * One spelling for both sides: lower case, no punctuation, contractions opened, digits as words. Letters with marks
 * become plain ones ("Hà Nội" is "ha noi", never "h n i"), and a number written in groups is one number ("20,000").
 */
export function normalise(text: string | null | undefined): string {
  const raw = String(text ?? "")
    .toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d")
    .replace(/\b\d{1,3}(?:[,.]\d{3})+\b(?![,.]?\d)/g, (n) => n.replace(/[,.]/g, ""))
    .replace(/[‘’ʼ`]/g, "'")
    .replace(/[–—-]+/g, " ")
    .replace(/[^a-z0-9'\s]+/g, " ");
  const out: string[] = [];
  for (let w of raw.split(/\s+/)) {
    w = w.replace(/^'+|'+$/g, "");
    if (!w) continue;
    if (WHOLE[w]) { out.push(WHOLE[w]); continue; }
    if (ORDINALS[w]) { out.push(ORDINALS[w]); continue; }
    if (/^\d{1,3}$/.test(w)) { out.push(numberWords(Number(w))); continue; }
    // whole thousands are said as they are written in words; anything else longer (a year) stays as digits on both sides
    if (/^[1-9]\d{0,2}000$/.test(w)) { out.push(numberWords(Number(w.slice(0, -3))), "thousand"); continue; }
    let m: RegExpExecArray | null;
    if ((m = /^(.+)n't$/.exec(w))) { out.push(m[1], "not"); continue; }
    if ((m = /^(.+)'m$/.exec(w))) { out.push(m[1], "am"); continue; }
    if ((m = /^(.+)'re$/.exec(w))) { out.push(m[1], "are"); continue; }
    if ((m = /^(.+)'ve$/.exec(w))) { out.push(m[1], "have"); continue; }
    if ((m = /^(.+)'ll$/.exec(w))) { out.push(m[1], "will"); continue; }
    if ((m = /^(.+)'d$/.exec(w))) { out.push(m[1], "would"); continue; }
    if ((m = /^(.+)'s$/.exec(w))) {
      // "he's" is "he is"; "mother's" is one word, compared as "mothers" (the engine drops the mark at will).
      if (IS_WORDS.has(m[1])) out.push(m[1], "is"); else out.push(m[1] + "s");
      continue;
    }
    out.push(w.replace(/'/g, ""));
  }
  return out.join(" ");
}

/** The words that count: normalised, thinking sounds dropped. */
export function spokenWords(text: string | null | undefined): string[] {
  return normalise(text).split(" ").filter((w) => w && !FILLERS.has(w));
}

/** Letters that differ between two words (insert, delete, swap one for another), stopping once past `max`. */
export function editDistance(a: string, b: string, max = 2): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (cur[j] < best) best = cur[j];
    }
    if (best > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

/** "had" and "would" both come back from "'d"; "is" and "has" both from "'s". Never told apart. */
const TWINS: [string, string][] = [["would", "had"], ["is", "has"]];

/** The same word, as far as a listener can tell. `strict` is for grammar fixes: the exact word or nothing. */
export function same(target: string, heard: string, strict = false): boolean {
  if (target === heard) return true;
  if (TWINS.some(([x, y]) => (target === x && heard === y) || (target === y && heard === x))) return true;
  if (strict) return false;
  return target.length >= 5 && heard.length >= 4 && editDistance(target, heard, 1) <= 1;
}

export interface Match {
  /** target words found in what was heard, in order, out of all target words (0-1) */
  ratio: number;
  /** the target words that were not heard, in order */
  missing: string[];
  /** words heard that are no part of the target */
  extra: number;
  /** each target word: heard or not (for the word-by-word reveal on screen) */
  marks: { word: string; heard: boolean }[];
}

/** How much of `target` is inside `heard`, in order (longest common run of words, with `same` as equality). */
export function matchWords(target: string, heard: string, strict = false): Match {
  const t = spokenWords(target);
  const h = spokenWords(heard);
  const n = t.length, m = h.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = same(t[i], h[j], strict) ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const marks: Match["marks"] = [];
  let i = 0, j = 0;
  while (i < n) {
    if (j < m && same(t[i], h[j], strict) && dp[i][j] === dp[i + 1][j + 1] + 1) { marks.push({ word: t[i], heard: true }); i++; j++; }
    else if (j < m && dp[i][j + 1] >= dp[i + 1][j]) j++;
    else { marks.push({ word: t[i], heard: false }); i++; }
  }
  const found = dp[0][0];
  return { ratio: n ? found / n : 0, missing: marks.filter((x) => !x.heard).map((x) => x.word), extra: m - found, marks };
}

/** A word's other forms a child may fairly say for it: cat / cats, watch / watches, carry / carries, play / played / playing. */
function forms(word: string): string[] {
  const out = [word + "s", word + "es", word + "ing", word.endsWith("e") ? word + "d" : word + "ed"];
  if (word.endsWith("y")) out.push(word.slice(0, -1) + "ies", word.slice(0, -1) + "ied");
  if (word.endsWith("e")) out.push(word.slice(0, -1) + "ing");
  if (word.endsWith("es")) out.push(word.slice(0, -2));
  else if (word.endsWith("s")) out.push(word.slice(0, -1));
  return out;
}

/** Is this word or phrase somewhere in what was heard? A phrase must come as a run, in order. */
export function saidPhrase(heard: string, phrase: string): boolean {
  const p = spokenWords(phrase);
  const h = spokenWords(heard);
  if (!p.length || !h.length) return false;
  for (let start = 0; start + p.length <= h.length; start++) {
    let all = true;
    for (let k = 0; k < p.length; k++) {
      const last = k === p.length - 1;
      // The word itself may be misheard by a letter; its other forms must be heard exactly.
      const ok = same(p[k], h[start + k]) || (last && forms(p[k]).includes(h[start + k]));
      if (!ok) { all = false; break; }
    }
    if (all) return true;
  }
  return false;
}

/** What a task asks the voice to do. See bank.ts for where each comes from. */
export type SpeakKind = "name" | "echo" | "recall" | "fix" | "join" | "use" | "answer" | "talk";

export interface Heard {
  /** the words the engine wrote down */
  text: string;
  /** how clearly it was said, 0-100, when the engine measured it (Azure pronunciation assessment) */
  clarity?: number | null;
  /** seconds of speech, for a long talk */
  seconds?: number | null;
  /** non-fatal recognition cancellation code when Azure stopped early */
  error?: string | null;
}

export interface Task {
  kind: SpeakKind;
  /** the exact words wanted (name, echo, recall, fix, join) */
  say?: string | null;
  /** other wordings that are also right */
  accept?: string[] | null;
  /** words an open answer must use (use) */
  must?: string[] | null;
  /** the fewest words an open answer may have (use, answer, talk) */
  minWords?: number | null;
  /** what is on screen: the question, so reading it back is not an answer (answer); the mistake, so saying it again is not a fix (fix) */
  show?: string | null;
}

export type Why = "silent" | "not-it" | "nearly" | "missing-word" | "too-short" | "read-back" | "ok";

export interface Verdict {
  ok: boolean;
  /** 0 = not yet, 1 = said it, 2 = said it well, 3 = said it whole and clearly */
  stars: 0 | 1 | 2 | 3;
  why: Why;
  /** the wanted sentence word by word, for showing which words were heard (say-it tasks) */
  marks?: Match["marks"];
  /** words counted in an open answer */
  words?: number;
}

/** How much of a sentence must be heard for "said it": every word of a short one, four in five of a longer one. */
export function passRatio(targetWords: number): number {
  return targetWords <= 3 ? 1 : 0.8;
}

const CLEAR = 80;
const FAIR = 60;

function starsFor(ratio: number, clarity: number | null | undefined): 1 | 2 | 3 {
  if (clarity == null) return ratio >= 1 ? 2 : 1;
  if (ratio >= 1 && clarity >= CLEAR) return 3;
  if (clarity >= FAIR) return 2;
  return 1;
}

/** Did the child say it? The one place a spoken answer is judged. */
export function judge(task: Task, heard: Heard): Verdict {
  const words = spokenWords(heard.text);
  if (words.length === 0) return { ok: false, stars: 0, why: "silent" };

  if (task.kind === "name") {
    const wanted = [task.say ?? "", ...(task.accept ?? [])].filter(Boolean);
    const hit = wanted.some((w) => saidPhrase(heard.text, w));
    return hit ? { ok: true, stars: heard.clarity == null ? 2 : heard.clarity >= CLEAR ? 3 : heard.clarity >= FAIR ? 2 : 1, why: "ok" } : { ok: false, stars: 0, why: "not-it" };
  }

  if (task.kind === "echo" || task.kind === "recall" || task.kind === "fix" || task.kind === "join") {
    const strict = task.kind === "fix";
    const wanted = [task.say ?? "", ...(task.accept ?? [])].filter(Boolean);
    let best: Match | null = null;
    for (const w of wanted) {
      const m = matchWords(w, heard.text, strict);
      if (!best || m.ratio > best.ratio) best = m;
    }
    if (!best) return { ok: false, stars: 0, why: "not-it" };
    const n = best.marks.length;
    // A fix is right only whole, without a pile of other words around it (reading out both versions is not a fix),
    // and only when what was heard is closer to the right sentence than to the mistake on screen: "I'd rather to
    // eat" holds every word of "I'd rather eat", and is still the mistake.
    let ok = strict ? best.ratio >= 1 && best.extra <= 2 : best.ratio >= passRatio(n);
    if (ok && strict && task.show) {
      const wrong = matchWords(task.show, heard.text, true);
      if (wrong.ratio >= 1 && wrong.extra <= best.extra) ok = false;
    }
    if (ok) return { ok: true, stars: starsFor(best.ratio, heard.clarity), why: "ok", marks: best.marks };
    return { ok: false, stars: 0, why: best.ratio >= 0.5 ? "nearly" : "not-it", marks: best.marks };
  }

  if (task.kind === "use") {
    const min = task.minWords ?? 4;
    const must = task.must ?? [];
    if (!must.every((w) => saidPhrase(heard.text, w))) return { ok: false, stars: 0, why: "missing-word", words: words.length };
    if (words.length < min) return { ok: false, stars: 0, why: "too-short", words: words.length };
    return { ok: true, stars: words.length >= min + 3 ? (heard.clarity != null && heard.clarity >= CLEAR ? 3 : 2) : 1, why: "ok", words: words.length };
  }

  // answer, talk: long enough, and not the question read back
  const min = task.minWords ?? (task.kind === "talk" ? 20 : 4);
  if (task.show && words.length <= spokenWords(task.show).length + 1 && matchWords(heard.text, task.show).ratio >= 0.8) {
    return { ok: false, stars: 0, why: "read-back", words: words.length };
  }
  if (words.length < min) return { ok: false, stars: 0, why: "too-short", words: words.length };
  const stars = words.length >= min * 2 ? 3 : words.length >= Math.ceil(min * 1.4) ? 2 : 1;
  return { ok: true, stars, why: "ok", words: words.length };
}
