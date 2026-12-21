/**
 * The arcade: is the answer right? One place decides it for every game and every way of answering (owner, 11 Dec
 * 2026: "the games must have correct answers for suitable questions"; "it must not always be a spoken answer").
 *
 *   say    what the device heard against the teacher's answer, with the speaking games' rules (hear.ts): the
 *          engine's small mishearings are forgiven, a grammar FIX is not; in the younger bands the key word alone
 *          is enough ("cat" for "It's a cat.");
 *   tap    the option tapped is the right option;
 *   type   the words typed are the answer's words (capitals, commas and full stops never count; a long word may be
 *          one letter out in the younger bands, never in a fix);
 *   build  the tiles in the answer's order.
 *
 * The teacher is always the last judge on the class screen (Space = right, X = not yet): nothing here can be
 * surer than the adult who heard the child. What this file gives is the game's own first call.
 *
 * Pure: hear.ts imports nothing either.
 */
import { judge as judgeSpoken, matchWords, normalise, saidPhrase, same, spokenWords, type Heard, type SpeakKind } from "../speakGames/hear";
import type { Plan } from "./levels";
import { WAYS, rightOption } from "./sheet";
import type { AnswerBy, GameAnswers, Question } from "./types";

export type Why = "ok" | "silent" | "not-it" | "nearly" | "too-short" | "read-back" | "other-option" | "the-mistake" | "time" | "teacher";

export interface Verdict {
  ok: boolean;
  why: Why;
  /** the answer word by word, heard or not: lights the words on screen */
  marks?: { word: string; heard: boolean }[];
  /** 0-3: how well (clarity when measured, length for a talk) */
  stars: number;
}

const NO: Verdict = { ok: false, why: "not-it", stars: 0 };

/** Small words that carry no meaning of their own: the key words of an answer are the others. */
const SMALL = new Set(["a", "an", "the", "it", "is", "this", "that", "these", "those", "they", "are", "am", "i", "he", "she", "we", "you", "there", "its", "my", "your", "his", "her", "to", "of", "in", "on", "at", "and", "yes", "no", "do", "does", "did", "be", "was", "were", "has", "have"]);

/** The words of an answer that carry it: "It's a red apple." -> red, apple. */
export function keyWords(answer: string): string[] {
  const all = spokenWords(answer);
  const keys = all.filter((w) => !SMALL.has(w));
  return keys.length ? keys : all;
}

const wanted = (q: Question) => [q.answer, ...q.accept].filter((a) => spokenWords(a).length > 0);

/** A phrase heard as a run of exactly these words (no "cats" for "cat": options often differ only by an ending). */
function saidExactly(heard: string, phrase: string): boolean {
  const p = spokenWords(phrase), h = spokenWords(heard);
  if (!p.length) return false;
  for (let s = 0; s + p.length <= h.length; s++) if (p.every((w, k) => same(w, h[s + k], true))) return true;
  return false;
}

export const MCQ_LETTERS = ["A", "B", "C", "D"] as const;

const LETTER_TOKEN_MAP: Record<string, number> = {
  a: 0,
  ay: 0,
  aye: 0,
  hey: 0,
  b: 1,
  bee: 1,
  be: 1,
  bi: 1,
  c: 2,
  cee: 2,
  see: 2,
  sea: 2,
  si: 2,
  d: 3,
  dee: 3,
  di: 3,
};

const EXPLICIT_LETTER_PREFIX = new Set(["letter", "option", "choice", "answer"]);

function collidesWithOtherOption(options: readonly string[], idx: number, tok: string): boolean {
  return options.some((opt, j) => j !== idx && normalise(opt) === tok);
}

/**
 * Resolves a spoken utterance ("B", "Option A", "Letter C", "Answer D", "I choose B", "C, yellow",
 * including common ASR homophones like "bee", "see"/"sea", "dee", "ay") to an option index (0..3)
 * against the exact `options` array displayed on screen as A, B, C, D.
 *
 * Guards against false positives:
 *   - "It's a ..." or "a dog" never misfires as Letter A;
 *   - If a standalone homophone ("a", "be", "see", "sea") is literally the text of another option
 *     (e.g. article MCQ ["an", "a", "the"]), bare "a" is not treated as Letter A (use "Option A" / "Letter A");
 *   - Multi-letter guesses ("A or B", "Option A or Option B") return null.
 */
export function spokenMcqLetterIndex(options: readonly string[], heardText: string): number | null {
  const max = Math.min(MCQ_LETTERS.length, options.length);
  if (max === 0) return null;
  const raw = spokenWords(heardText);
  const words = raw.length > 1 && raw[raw.length - 1] === "please" ? raw.slice(0, -1) : raw;
  if (words.length === 0) return null;

  const validIdx = (tok: string | undefined): number | null => {
    if (!tok || !(tok in LETTER_TOKEN_MAP)) return null;
    const idx = LETTER_TOKEN_MAP[tok];
    return idx < max ? idx : null;
  };

  // Reject hedged multi-letter guesses such as "A or B" / "Option A or B"
  for (let i = 0; i < words.length; i++) {
    if (words[i] === "or" || words[i] === "and") {
      const left = validIdx(words[i - 1]);
      const right = validIdx(words[i + 1]) ?? (EXPLICIT_LETTER_PREFIX.has(words[i + 1] ?? "") ? validIdx(words[i + 2]) : null);
      if (left != null && right != null && left !== right) return null;
    }
  }

  // 1. Explicit prefix ("option B", "letter C", "choice A", "my answer is letter D")
  const explicit = new Set<number>();
  for (let i = 0; i + 1 < words.length; i++) {
    if (EXPLICIT_LETTER_PREFIX.has(words[i])) {
      const idx = validIdx(words[i + 1]);
      if (idx != null) explicit.add(idx);
    }
  }
  if (explicit.size > 1) return null;
  if (explicit.size === 1) return [...explicit][0];

  // 2. Single-word spoken letter ("A", "B", "C", "D", "bee", "see", "dee", "ay")
  if (words.length === 1) {
    const idx = validIdx(words[0]);
    if (idx != null && !collidesWithOtherOption(options, idx, words[0])) return idx;
    return null;
  }

  // 3. Short selection phrase ("I choose B", "pick A", "I think C", "it's D", "the answer is B")
  const trimmed = words.length >= 3 && words[0] === "hey" ? words.slice(1) : words;
  const lastTok = trimmed[trimmed.length - 1];
  const lastIdx = validIdx(lastTok);
  if (lastIdx != null && lastTok !== "hey" && !collidesWithOtherOption(options, lastIdx, lastTok)) {
    const head = trimmed.slice(0, -1).join(" ");
    if (
      head === "choose" ||
      head === "pick" ||
      head === "select" ||
      head === "i choose" ||
      head === "i pick" ||
      head === "i select" ||
      head === "i think" ||
      head === "i say"
    ) {
      return lastIdx;
    }
    if (
      (head === "it is" || head === "that is" || head === "answer is" || head === "the answer is") &&
      !(lastIdx === 0 && lastTok === "a")
    ) {
      return lastIdx;
    }
  }

  // 4. Leading letter followed by that option's own words ("B, goes", "A, it's a cat")
  const leadTok = words[0];
  const leadIdx = leadTok !== "hey" ? validIdx(leadTok) : null;
  if (leadIdx != null) {
    const rest = words.slice(1).join(" ");
    const target = options[leadIdx];
    if (
      (saidExactly(rest, target) || normalise(rest) === normalise(target)) &&
      !options.some((opt, j) => j !== leadIdx && normalise(rest) === normalise(opt))
    ) {
      return leadIdx;
    }
  }

  return null;
}

export interface McqVoiceVerdict extends Verdict {
  picked?: string;
  letterIndex?: number;
}

/**
 * Judges a spoken response to an on-screen A/B/C/D MCQ (`options` in exact screen display order):
 * accepts EITHER the spoken letter ("A", "Option B", "Letter C", "D") OR the spoken option/sentence.
 */
export function judgeSpokenMcq(
  q: Question,
  options: readonly string[],
  heard: Heard,
  plan: Plan,
  struck: readonly string[] = [],
): McqVoiceVerdict {
  if (spokenWords(heard.text).length === 0) return { ok: false, why: "silent", stars: 0 };

  const letterIndex = spokenMcqLetterIndex(options, heard.text);
  if (letterIndex != null) {
    const picked = options[letterIndex];
    if (struck.includes(picked)) {
      return { ok: false, why: "other-option", stars: 0, picked, letterIndex };
    }
    const v = judgeTap(q, picked);
    const stars = v.ok ? (heard.clarity != null && heard.clarity >= 80 ? 3 : 2) : 0;
    return { ok: v.ok, why: v.why, stars, picked, letterIndex };
  }

  const active = options.filter((o) => !struck.includes(o));
  const saidOpts = active.filter((o) => saidExactly(heard.text, o));
  const rightSaid = saidOpts.filter((o) => judgeTap(q, o).ok);
  const wrongSaid = saidOpts.filter((o) => !judgeTap(q, o).ok);
  if (rightSaid.length >= 1 && wrongSaid.length === 0) {
    return {
      ok: true,
      why: "ok",
      stars: heard.clarity != null && heard.clarity >= 80 ? 3 : 2,
      picked: rightSaid[0],
    };
  }
  if (wrongSaid.length > 0 && rightSaid.length === 0) {
    return { ok: false, why: "other-option", stars: 0, picked: wrongSaid[0] };
  }

  const fallback = judgeSaid(q, heard, plan);
  if (fallback.ok) {
    const rightOpt = active.find((o) => judgeTap(q, o).ok);
    if (!rightOpt && options.some((o) => struck.includes(o) && judgeTap(q, o).ok)) {
      return { ok: false, why: "other-option", stars: 0 };
    }
    return { ...fallback, ...(rightOpt ? { picked: rightOpt } : {}) };
  }
  return fallback;
}

/**
 * Phrase hints for an on-screen A/B/C/D multiple-choice card so Azure PhraseListGrammar
 * recognizes both single-letter selections ("A", "Option B", "Letter C") and option words.
 */
export function arcadeMcqHearPlan(
  q: Question,
  plan: Plan,
  options: readonly string[],
  struck: readonly string[] = [],
): ArcadeHearPlan {
  const max = Math.min(MCQ_LETTERS.length, options.length);
  const letterCues: string[] = [];
  const optCues: string[] = [];
  for (let i = 0; i < max; i++) {
    const opt = options[i];
    if (struck.includes(opt)) continue;
    const L = MCQ_LETTERS[i];
    letterCues.push(L, `Option ${L}`, `Letter ${L}`, `Answer ${L}`);
    optCues.push(opt);
  }
  const phrases = q.type === "fix" || q.type === "order"
    ? dedupePhrases(letterCues, 20)
    : dedupePhrases([...optCues, ...letterCues, ...arcadePhrases(q, plan)], 24);
  return { kind: "name", say: null, phrases, scripted: false };
}

export interface ArcadeHearPlan {
  kind: SpeakKind;
  say: string | null;
  phrases: string[];
  scripted: boolean;
}

function dedupePhrases(items: string[], max = 16): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of items) {
    const t = raw.trim();
    if (!t || t.length > 120) continue;
    const key = t.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(t);
    if (out.length >= max) break;
  }
  return out;
}

/**
 * Words/phrases to hint to Azure's PhraseListGrammar when listening to an arcade question.
 * Grammar fixes and word-ordering questions return [] so the engine is never pulled toward the fix.
 */
export function arcadePhrases(q: Question, plan: Plan): string[] {
  if (q.type === "fix" || q.type === "order" || q.type === "act") return [];
  if (q.type === "choose") return dedupePhrases(q.options);
  if (q.type === "talk") return dedupePhrases(q.keywords);
  if (q.type === "read") return dedupePhrases([q.answer || q.q], 4);
  const base = [q.answer, ...q.accept];
  const keys = plan.keyWordPass ? base.flatMap((a) => keyWords(a)) : [];
  return dedupePhrases([...base, ...keys]);
}

/**
 * How the arcade asks the microphone to listen for a question:
 * - On the class screen, always use continuous open recognition (`scripted: false`) with PhraseListGrammar
 *   rather than single-shot PronunciationAssessmentConfig, so short words like "cat" in "It's a cat.",
 *   synonyms in `accept`, and answers spoken after a teacher prompt are all kept.
 * - At home (`plan.solo`), only `read` aloud uses scripted assessment.
 */
export function arcadeHearPlan(q: Question, plan: Plan, together = false): ArcadeHearPlan {
  if (together) {
    const ans = (q.answer || q.q).trim();
    return { kind: "name", say: null, phrases: dedupePhrases([ans, ...keyWords(ans)], 12), scripted: false };
  }
  if (q.type === "talk") return { kind: "talk", say: null, phrases: arcadePhrases(q, plan), scripted: false };
  if (q.type === "fix" || q.type === "order") return { kind: "fix", say: null, phrases: [], scripted: false };
  if (q.type === "choose") return { kind: "name", say: null, phrases: arcadePhrases(q, plan), scripted: false };
  if (q.type === "read") {
    return plan.solo
      ? { kind: "echo", say: q.answer || q.q, phrases: [], scripted: true }
      : { kind: "answer", say: null, phrases: arcadePhrases(q, plan), scripted: false };
  }
  const short =
    plan.keyWordPass ||
    spokenWords(q.answer).length <= 4 ||
    q.accept.some((a) => {
      const n = spokenWords(a).length;
      return n > 0 && n <= 3;
    });
  return {
    kind: short ? "name" : "answer",
    say: null,
    phrases: arcadePhrases(q, plan),
    scripted: false,
  };
}

/** The game's call on a SPOKEN answer. */
export function judgeSaid(q: Question, heard: Heard, plan: Plan): Verdict {
  if (spokenWords(heard.text).length === 0) return { ok: false, why: "silent", stars: 0 };

  // acting is seen, not heard: only the teacher can say it was done
  if (q.type === "act") return { ok: false, why: "teacher", stars: 0 };

  if (q.type === "talk") {
    const v = judgeSpoken({ kind: "talk", minWords: plan.talkWords, show: q.q }, heard);
    const used = q.keywords.filter((k) => saidPhrase(heard.text, k)).length;
    const stars = v.ok ? Math.min(3, v.stars + (q.keywords.length && used >= Math.ceil(q.keywords.length / 2) ? 1 : 0)) : 0;
    return { ok: v.ok, why: v.ok ? "ok" : v.why === "read-back" ? "read-back" : "too-short", stars };
  }

  if (q.type === "choose") {
    const right = rightOption(q);
    if (!right) return NO;
    const letterIdx = spokenMcqLetterIndex(q.options, heard.text);
    if (letterIdx != null) {
      const picked = q.options[letterIdx];
      return normalise(picked) === normalise(right)
        ? { ok: true, why: "ok", stars: heard.clarity != null && heard.clarity >= 80 ? 3 : 2 }
        : { ok: false, why: "other-option", stars: 0 };
    }
    // the whole sentence said right is right, whatever else is in it
    const whole = wanted(q).filter((a) => spokenWords(a).length >= 3);
    for (const a of whole) {
      const m = matchWords(a, heard.text, true);
      if (m.ratio >= 1) return { ok: true, why: "ok", stars: 2, marks: m.marks };
    }
    const answerWords = new Set(spokenWords(q.answer));
    const said = q.options.filter((o) => saidExactly(heard.text, o));
    const others = said.filter((o) => o !== right && !spokenWords(o).every((w) => answerWords.has(w)));
    if (said.includes(right) && others.length === 0) return { ok: true, why: "ok", stars: heard.clarity != null && heard.clarity >= 80 ? 3 : 2 };
    return { ok: false, why: said.length ? "other-option" : "not-it", stars: 0 };
  }

  if (q.type === "fix" || q.type === "order") {
    const v = judgeSpoken({ kind: "fix", say: q.answer, accept: q.accept, show: q.type === "fix" ? q.q : null }, heard);
    const mistake = q.type === "fix" && !v.ok && matchWords(q.q, heard.text, true).ratio >= 1;
    return { ok: v.ok, why: v.ok ? "ok" : mistake ? "the-mistake" : v.why === "nearly" ? "nearly" : "not-it", stars: v.stars, marks: v.marks };
  }

  if (q.type === "read") {
    const v = judgeSpoken({ kind: "echo", say: q.answer || q.q }, heard);
    return { ok: v.ok, why: v.ok ? "ok" : v.why === "nearly" ? "nearly" : "not-it", stars: v.stars, marks: v.marks };
  }

  // say: a short answer is a phrase to be heard; a sentence is to be said (four words in five)
  const all = wanted(q);
  const short = all.filter((a) => spokenWords(a).length <= 3);
  if (short.some((a) => saidPhrase(heard.text, a))) return { ok: true, why: "ok", stars: heard.clarity == null ? 2 : heard.clarity >= 80 ? 3 : heard.clarity >= 60 ? 2 : 1 };
  const v = judgeSpoken({ kind: "recall", say: q.answer, accept: q.accept }, heard);
  if (v.ok) return { ok: true, why: "ok", stars: v.stars, marks: v.marks };
  if (plan.keyWordPass) {
    // the younger bands: every key word of one right answer, in any sentence of the child's own
    for (const a of all) {
      const keys = keyWords(a);
      if (keys.length && keys.length <= 3 && keys.every((k) => saidPhrase(heard.text, k))) return { ok: true, why: "ok", stars: 1, marks: v.marks };
    }
  }
  return { ok: false, why: v.why === "nearly" ? "nearly" : "not-it", stars: 0, marks: v.marks };
}

/** The game's call on a TAPPED option. */
export function judgeTap(q: Question, option: string, options?: string[]): Verdict {
  const right = q.type === "choose" ? rightOption(q) : null;
  const ok = right != null ? normalise(option) === normalise(right) : wanted(q).some((a) => normalise(a) === normalise(option));
  void options;
  return ok ? { ok: true, why: "ok", stars: 2 } : { ok: false, why: "other-option", stars: 0 };
}

/** The game's call on a TYPED answer. */
export function judgeTyped(q: Question, text: string, plan: Plan): Verdict {
  const typed = spokenWords(text);
  if (!typed.length) return { ok: false, why: "silent", stars: 0 };
  if (q.type === "choose") {
    const right = rightOption(q);
    return right && (normalise(text) === normalise(right) || wanted(q).some((a) => normalise(a) === normalise(text))) ? { ok: true, why: "ok", stars: 2 } : NO;
  }
  const strict = q.type === "fix" || q.type === "order" || !plan.keyWordPass;
  let best: Verdict = NO;
  for (const a of wanted(q)) {
    const t = spokenWords(a);
    const m = matchWords(a, text, strict);
    if (m.ratio >= 1 && m.extra === 0 && t.length === typed.length) return { ok: true, why: "ok", stars: 2, marks: m.marks };
    if (m.ratio >= 0.5 && best.why !== "nearly") best = { ok: false, why: "nearly", stars: 0, marks: m.marks };
  }
  if (q.type === "fix" && normalise(text) === normalise(q.q)) return { ok: false, why: "the-mistake", stars: 0 };
  if (q.type === "say" && plan.keyWordPass) {
    for (const a of wanted(q)) {
      const keys = keyWords(a);
      if (keys.length && keys.length <= 3 && keys.every((k) => typed.some((w) => same(k, w)))) return { ok: true, why: "ok", stars: 1 };
    }
  }
  return best;
}

/** The game's call on word tiles put in order. */
export function judgeBuilt(q: Question, tiles: string[]): Verdict {
  const built = normalise(tiles.join(" "));
  const ok = wanted(q).some((a) => normalise(a) === built);
  if (ok) return { ok: true, why: "ok", stars: 2 };
  const m = matchWords(q.answer, tiles.join(" "), true);
  return { ok: false, why: m.ratio >= 0.6 ? "nearly" : "not-it", stars: 0, marks: m.marks };
}

// ------------------------------------------------------------------ how a question is answered in this game

/** A tiny seeded random, the same in the browser and the tests. */
export function rng(seed: number): () => number {
  let a = (seed >>> 0) || 1;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffled<T>(items: T[], rand: () => number): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** The answer as tiles, punctuation kept on its word: "She rode her bike." -> She / rode / her / bike. */
export function tilesOf(answer: string): string[] {
  return answer.replace(/[.!?。]+$/g, "").split(/\s+/).map((w) => w.trim()).filter(Boolean);
}

/** Tiles in an order that is never the answer's own. */
export function scrambled(answer: string, rand: () => number): string[] {
  const tiles = tilesOf(answer);
  if (tiles.length < 2) return tiles;
  for (let k = 0; k < 8; k++) {
    const s = shuffled(tiles, rand);
    if (s.join(" ") !== tiles.join(" ")) return s;
  }
  return [...tiles.slice(1), tiles[0]];
}

/**
 * Options to tap for a question that has none of its own: its answer among the answers of other questions in the
 * set that look like it (about as long). Null when the set cannot give two wrong ones.
 */
export function tapOptions(q: Question, set: Question[], rand: () => number): string[] | null {
  if (q.type === "choose") return shuffled(q.options, rand);
  if (q.options.length >= 2) {
    const has = q.options.some((o) => normalise(o) === normalise(q.answer));
    return shuffled(has ? q.options : [q.answer, ...q.options].slice(0, 4), rand);
  }
  if (!q.answer) return null;
  const len = spokenWords(q.answer).length;
  const mine = new Set([q.answer, ...q.accept].map(normalise));
  const seen = new Set<string>();
  const pool: { a: string; d: number }[] = [];
  for (const o of set) {
    if (o.id === q.id || !o.answer || o.type === "talk" || o.type === "read") continue;
    const n = normalise(o.answer);
    if (mine.has(n) || seen.has(n)) continue;
    // an answer the child could also fairly give for THIS question is not a fair wrong option
    if ([o.answer, ...o.accept].some((x) => mine.has(normalise(x)))) continue;
    seen.add(n);
    pool.push({ a: o.answer, d: Math.abs(spokenWords(o.answer).length - len) });
  }
  const near = shuffled(pool.filter((p) => p.d <= 2), rand).slice(0, 3);
  if (near.length < 2) return null;
  return shuffled([q.answer, ...near.map((p) => p.a)], rand);
}

export interface Way {
  by: AnswerBy;
  /** tap: the options on screen */
  options?: string[];
  /** build: the tiles, out of order */
  tiles?: string[];
  /** no way of checking this one without a microphone: the teacher's key decides */
  teacherOnly?: boolean;
}

/**
 * How THIS question is answered in THIS game: the teacher's choice for the question, unless the whole game was
 * set to "all aloud" or "no microphone", and never a way the question cannot be answered.
 */
export function wayFor(q: Question, game: GameAnswers, set: Question[], rand: () => number, mic = true): Way {
  const can = WAYS[q.type];
  const long = tilesOf(q.answer).length >= 3;
  const make = (by: AnswerBy): Way | null => {
    if (!can.includes(by)) return null;
    if (by === "tap") { const options = tapOptions(q, set, rand); return options ? { by, options } : null; }
    if (by === "build") return long ? { by, tiles: scrambled(q.answer, rand) } : null;
    if (by === "say") return mic ? { by } : { by, teacherOnly: true };
    return { by };
  };
  const first = (order: AnswerBy[]): Way => {
    for (const by of order) { const w = make(by); if (w) return w; }
    return { by: "say", teacherOnly: !mic };
  };
  if (q.type === "act") return { by: "say", teacherOnly: true };
  if (game === "say") return first(["say"]);
  // No microphone is NOT a quiet game: the child still says the answer and the teacher confirms it (the rule for
  // the youngest classes, where the microphone is off by default). Only the teacher's "no speaking" choice is quiet.
  if (game === "quiet") {
    // the teacher's own non-spoken choice first; then what fits the answer
    const own = q.by && q.by !== "say" ? [q.by] : [];
    if (q.type === "read" || q.type === "talk") return { by: "say", teacherOnly: true };
    return first([...own, ...(q.type === "choose" ? ["tap" as const] : long ? ["build" as const, "tap" as const, "type" as const] : ["tap" as const, "type" as const])]);
  }
  return first([...(q.by ? [q.by] : []), ...can]);
}

/** The help shown after a miss: the answer with its key words down to a first letter. "It's a c__." */
export function frameOf(answer: string): string {
  const keys = new Set(keyWords(answer));
  return answer.split(/\s+/).map((w) => {
    const bare = normalise(w);
    if (!bare || !bare.split(" ").some((b) => keys.has(b))) return w;
    const m = w.match(/^([^A-Za-z0-9]*)([A-Za-z0-9])([A-Za-z0-9'’-]*)(.*)$/);
    return m ? `${m[1]}${m[2]}${"_".repeat(Math.max(2, Math.min(6, m[3].length)))}${m[4]}` : w;
  }).join(" ");
}
