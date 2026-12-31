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
  eh: 0,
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

const NOUN_HOMOPHONES_AFTER_A = new Set(["bee", "be", "see", "sea"]);
const TURN_SEQUENCE_FILLERS = new Set(["no", "not", "wait", "then"]);

const NUMBER_TOKEN_MAP: Record<string, number> = {
  one: 0,
  first: 0,
  two: 1,
  second: 1,
  three: 2,
  third: 2,
  four: 3,
  fourth: 3,
};

const EXPLICIT_LETTER_PREFIX = new Set(["letter", "option", "choice", "answer"]);
const LEADING_CHATTER = new Set(["yes", "yeah", "yep", "ok", "hey", "teacher", "miss", "sir", "well", "so"]);
const TRAILING_CHATTER = new Set(["please", "teacher", "miss", "sir", "mr", "ms"]);
const NON_EH_FILLERS = new Set(["um", "uh", "er", "erm", "ah", "hmm", "mm", "oh"]);
const ALWAYS_ALLOWED_SELECTION_HEADS = new Set([
  "choose",
  "pick",
  "select",
  "i choose",
  "i pick",
  "i select",
  "i think",
  "i say",
]);
const NON_A_SELECTION_HEADS = new Set([
  "it is",
  "that is",
  "i think it is",
  "maybe",
  "probably",
  "it must be",
  "is it",
]);
const FINAL_ONLY_A_SELECTION_HEADS = new Set([
  "answer is",
  "the answer is",
  "my answer is",
]);
const TRAILING_VERDICT_SUFFIXES = [
  ["is", "the", "answer"],
  ["is", "my", "answer"],
  ["is", "correct"],
  ["is", "right"],
  ["for", "sure"],
];

function optionsContainNumber(options: readonly string[]): boolean {
  return options.some((opt) => spokenWords(opt).some((w) => w in NUMBER_TOKEN_MAP));
}

function collidesWithOtherOption(options: readonly string[], idx: number, tok: string): boolean {
  return options.some((opt, j) => j !== idx && normalise(opt) === tok);
}

/**
 * Resolves a spoken utterance ("B", "Option A", "Letter C", "Answer D", "Number 2", "Second one",
 * "I choose B", "C, yellow", including common ASR homophones like "eh", "bee", "see"/"sea", "dee", "ay")
 * to an option index (0..3) against the exact `options` array displayed on screen as A, B, C, D.
 *
 * Guards against false positives:
 *   - "It's a ..." or "a dog" never misfires as Letter A;
 *   - If a standalone homophone ("a", "be", "see", "sea") is literally the text of another option
 *     (e.g. article MCQ ["an", "a", "the"]), bare "a" is not treated as Letter A (use "Option A" / "Letter A");
 *   - Number/ordinal answers ("one", "two", "first one") are ignored when any option contains a number word;
 *   - Multi-letter guesses ("A or B", "Option A or Option B") return null.
 */
export function spokenMcqLetterIndex(
  options: readonly string[],
  heardText: string,
  opts?: { partial?: boolean },
): number | null {
  const max = Math.min(MCQ_LETTERS.length, options.length);
  if (max === 0) return null;
  const normTokens = normalise(heardText).split(" ").filter(Boolean);
  const raw = spokenWords(heardText);
  const explicitTokens = normTokens.filter((w) => !NON_EH_FILLERS.has(w));
  const onlyEh = raw.length === 0 && normTokens.length > 0 && normTokens.every((w) => w === "eh");
  const words = raw.length > 0 ? raw : onlyEh ? normTokens : [];
  if (words.length === 0 && explicitTokens.length === 0) return null;

  const hasNumOpt = optionsContainNumber(options);

  const validIdx = (tok: string | undefined): number | null => {
    if (!tok || !(tok in LETTER_TOKEN_MAP)) return null;
    const idx = LETTER_TOKEN_MAP[tok];
    return idx < max ? idx : null;
  };
  const validNumIdx = (tok: string | undefined): number | null => {
    if (!tok || !(tok in NUMBER_TOKEN_MAP)) return null;
    const idx = NUMBER_TOKEN_MAP[tok];
    return idx < max ? idx : null;
  };
  const validChoiceIdx = (tok: string | undefined): number | null => validIdx(tok) ?? validNumIdx(tok);

  // Reject hedged multi-letter guesses such as "A or B" / "Option A or B"
  for (let i = 0; i < words.length; i++) {
    if (words[i] === "or" || words[i] === "and") {
      const left = validIdx(words[i - 1]) ?? (!hasNumOpt ? validNumIdx(words[i - 1]) : null);
      const right =
        validIdx(words[i + 1]) ??
        (!hasNumOpt ? validNumIdx(words[i + 1]) : null) ??
        (EXPLICIT_LETTER_PREFIX.has(words[i + 1] ?? "") ? validChoiceIdx(words[i + 2]) : null) ??
        (words[i + 1] === "number" ? validNumIdx(words[i + 2]) : null);
      if (left != null && right != null && left !== right) return null;
    }
  }

  // 1. Explicit prefix ("option B", "letter C", "choice A", "answer D", "number 2", "second one")
  // If multiple explicit choices are rattled off in turn without "or"/"and" ("Option A, Option B, Option C"),
  // lock onto the FIRST spoken choice only.
  const explicitSeq: number[] = [];
  for (let i = 0; i + 1 < explicitTokens.length; i++) {
    const tok = explicitTokens[i];
    if (EXPLICIT_LETTER_PREFIX.has(tok)) {
      const idx = validChoiceIdx(explicitTokens[i + 1]);
      if (idx != null) explicitSeq.push(idx);
    } else if (tok === "number") {
      const idx = validNumIdx(explicitTokens[i + 1]);
      if (idx != null) explicitSeq.push(idx);
    }
  }
  if (!hasNumOpt && explicitSeq.length === 0) {
    for (let i = 0; i + 1 < words.length; i++) {
      if (
        (words[i] === "first" || words[i] === "second" || words[i] === "third" || words[i] === "fourth") &&
        words[i + 1] === "one"
      ) {
        const idx = validNumIdx(words[i]);
        if (idx != null) explicitSeq.push(idx);
      }
    }
  }
  if (explicitSeq.length >= 1) return explicitSeq[0];

  if (words.length === 0) return null;

  // Strip leading/trailing classroom chatter ("Yes, C", "Teacher, D", "Hey, B", "B please")
  let start = 0;
  let end = words.length;
  while (end - start > 1 && TRAILING_CHATTER.has(words[end - 1])) end--;
  while (end - start > 1 && LEADING_CHATTER.has(words[start])) start++;
  const core = words.slice(start, end);
  const coreNorm = normalise(core.join(" "));
  const matchesWholeOption = options.some((opt) => normalise(opt) === coreNorm);

  // 2. Single, repeated, or sequential spoken letters ("A", "B, B", "A A A", "A, B, C", "eh"), or number/ordinal
  if (core.length === 1) {
    const tok = core[0];
    if (tok === "eh" && opts?.partial) return null;
    if (tok === "a" && opts?.partial && options.some((o) => spokenWords(o)[0] === "a")) return null;
    const idx = validIdx(tok);
    if (idx != null && !collidesWithOtherOption(options, idx, tok)) return idx;
    if (!hasNumOpt) {
      const nIdx = validNumIdx(tok);
      if (nIdx != null) return nIdx;
    }
    return null;
  }
  if (core.length > 1 && !matchesWholeOption) {
    if (core.every((t) => validIdx(t) != null)) {
      const first = validIdx(core[0])!;
      if (core.every((t) => validIdx(t) === first && !collidesWithOtherOption(options, first, t))) {
        if (onlyEh && opts?.partial) return null;
        return first;
      }
    }
    // Sequential choices spoken in turn ("A, B, C", "A, no B, no C"): lock to the FIRST spoken choice.
    const turnTokens = core.filter((t) => !TURN_SEQUENCE_FILLERS.has(t));
    if (turnTokens.length >= 2) {
      const articleBeforeNounHomophone =
        turnTokens[0] === "a" && NOUN_HOMOPHONES_AFTER_A.has(turnTokens[1]);
      if (
        !articleBeforeNounHomophone &&
        turnTokens.every((t) => {
          const idx = validIdx(t);
          return idx != null && !collidesWithOtherOption(options, idx, t);
        })
      ) {
        if (turnTokens[0] === "eh" && opts?.partial) return null;
        return validIdx(turnTokens[0])!;
      }
      if (!hasNumOpt && turnTokens.every((t) => validNumIdx(t) != null)) {
        return validNumIdx(turnTokens[0])!;
      }
    }
  }

  // 3. Short selection phrase ("I choose B", "pick A", "I think it's C", "B is right", "the answer is A")
  let sel = core;
  for (const suf of TRAILING_VERDICT_SUFFIXES) {
    if (sel.length > suf.length && suf.every((w, k) => sel[sel.length - suf.length + k] === w)) {
      sel = sel.slice(0, -suf.length);
      break;
    }
  }
  if (sel.length === 1) {
    const tok = sel[0];
    const idx = validIdx(tok);
    if (idx != null && !collidesWithOtherOption(options, idx, tok)) return idx;
    if (!hasNumOpt) {
      const nIdx = validNumIdx(tok);
      if (nIdx != null) return nIdx;
    }
  } else if (sel.length >= 2) {
    const lastTok = sel[sel.length - 1];
    const lastIdx = validIdx(lastTok);
    if (lastIdx != null && !collidesWithOtherOption(options, lastIdx, lastTok)) {
      const headWords = sel.slice(0, -1);
      const isA = lastIdx === 0 && lastTok === "a";
      const candidates: string[] = [];
      for (let k = Math.min(4, headWords.length); k >= 1; k--) {
        candidates.push(headWords.slice(-k).join(" "));
      }
      if (headWords.length > 4) candidates.unshift(headWords.join(" "));
      for (const h of candidates) {
        if (ALWAYS_ALLOWED_SELECTION_HEADS.has(h)) return lastIdx;
        if (NON_A_SELECTION_HEADS.has(h) && !isA) return lastIdx;
        if (FINAL_ONLY_A_SELECTION_HEADS.has(h) && (!isA || !opts?.partial)) return lastIdx;
      }
    }
  }

  // 4. Leading letter followed by that option's own words or unique key words ("B, goes", "A, dog" for "a dog")
  const leadTok = core[0];
  const leadIdx = validIdx(leadTok);
  if (leadIdx != null) {
    const rest = core.slice(1).join(" ");
    const target = options[leadIdx];
    const targetKeys = keyWords(target);
    const otherExact = options.some((opt, j) => j !== leadIdx && normalise(rest) === normalise(opt));
    if (!otherExact) {
      if (saidExactly(rest, target) || normalise(rest) === normalise(target)) {
        return leadIdx;
      }
      if (
        targetKeys.length >= 1 &&
        targetKeys.length <= 2 &&
        targetKeys.every((k) => saidExactly(rest, k)) &&
        !options.some((opt, j) => {
          if (j === leadIdx) return false;
          const ok = keyWords(opt);
          return ok.length > 0 && ok.every((k) => saidExactly(rest, k));
        })
      ) {
        return leadIdx;
      }
    } else if (!matchesWholeOption && !collidesWithOtherOption(options, leadIdx, leadTok)) {
      // Child spoke one letter followed by a different option's text ("A, goes" where A is "go"):
      // lock to their first spoken choice (leadIdx) unless "a + rest" is literally that other option ("A, dog" -> "a dog").
      return leadIdx;
    }
  }

  return null;
}

function firstPhraseSpan(heardWords: readonly string[], phraseWords: readonly string[]): { start: number; end: number } | null {
  if (!phraseWords.length) return null;
  for (let s = 0; s + phraseWords.length <= heardWords.length; s++) {
    if (phraseWords.every((w, k) => same(w, heardWords[s + k], true))) {
      return { start: s, end: s + phraseWords.length };
    }
  }
  return null;
}

function resolveEarliestSpokenOption(
  heardWords: readonly string[],
  candidates: readonly { opt: string; span: { start: number; end: number } }[],
): { picked: string; hedged: boolean } | null {
  if (candidates.length === 0) return null;
  // Drop shorter matches whose word span sits strictly inside a longer matched option ("cat" inside "black cat").
  const distinct = candidates.filter(
    (c) =>
      !candidates.some(
        (other) =>
          other.opt !== c.opt &&
          other.span.start <= c.span.start &&
          other.span.end >= c.span.end &&
          other.span.end - other.span.start > c.span.end - c.span.start,
      ),
  );
  if (distinct.length === 0) return null;
  distinct.sort((a, b) => a.span.start - b.span.start || (b.span.end - b.span.start) - (a.span.end - a.span.start));
  if (distinct.length >= 2) {
    for (let i = 0; i + 1 < distinct.length; i++) {
      const between = heardWords.slice(distinct[i].span.end, distinct[i + 1].span.start);
      if (between.includes("or") || between.includes("and")) {
        return { picked: distinct[0].opt, hedged: true };
      }
    }
  }
  return { picked: distinct[0].opt, hedged: false };
}

export interface McqVoiceVerdict extends Verdict {
  picked?: string;
  letterIndex?: number;
}

export interface SpokenMcqChoiceGate {
  readonly lockedVerdict: McqVoiceVerdict | null;
  hear(
    q: Question,
    options: readonly string[],
    heard: Heard,
    plan: Plan,
    struck?: readonly string[],
    opts?: { partial?: boolean },
  ): McqVoiceVerdict & { locked: boolean };
}

/**
 * Stateful per-question gate enforcing at most ONE spoken choice per question across sequential utterances.
 * Once a finalized (`!opts?.partial`) utterance resolves to any option (`picked` or `letterIndex`),
 * subsequent spoken attempts ("B", "C", "D") stay locked on that first choice.
 */
export function createSpokenMcqChoiceGate(): SpokenMcqChoiceGate {
  let locked: McqVoiceVerdict | null = null;
  return {
    get lockedVerdict() {
      return locked;
    },
    hear(q, options, heard, plan, struck = [], opts) {
      if (locked) {
        return { ...locked, locked: true };
      }
      const v = judgeSpokenMcq(q, options, heard, plan, struck, opts);
      if (!opts?.partial && (v.picked !== undefined || v.letterIndex !== undefined)) {
        locked = v;
        return { ...v, locked: true };
      }
      return { ...v, locked: false };
    },
  };
}

/**
 * Judges a spoken response to an on-screen A/B/C/D MCQ (`options` in exact screen display order):
 * accepts EITHER the spoken letter ("A", "Option B", "Letter C", "Number 2") OR the spoken option/sentence,
 * and allows only ONE choice (if multiple options are spoken in turn, only the first choice counts).
 */
export function judgeSpokenMcq(
  q: Question,
  options: readonly string[],
  heard: Heard,
  plan: Plan,
  struck: readonly string[] = [],
  opts?: { partial?: boolean },
): McqVoiceVerdict {
  const heardWords = spokenWords(heard.text);
  const normWords = normalise(heard.text).split(" ").filter(Boolean);
  if (heardWords.length === 0 && !(normWords.length > 0 && normWords.every((w) => w === "eh"))) {
    return { ok: false, why: "silent", stars: 0 };
  }

  const letterIndex = spokenMcqLetterIndex(options, heard.text, opts);
  if (letterIndex != null) {
    const picked = options[letterIndex];
    if (struck.includes(picked)) {
      return { ok: false, why: "other-option", stars: 0, picked, letterIndex };
    }
    const v = judgeTap(q, picked);
    const stars = v.ok ? (heard.clarity != null && heard.clarity >= 80 ? 3 : 2) : 0;
    return { ok: v.ok, why: v.why, stars, picked, letterIndex };
  }

  // Reject multi-letter hedged guesses ("A or B") instead of falling through to judgeSaid
  if (
    heardWords.some(
      (w, i) =>
        (w === "or" || w === "and") &&
        i > 0 &&
        i + 1 < heardWords.length &&
        (heardWords[i - 1] in LETTER_TOKEN_MAP || heardWords[i - 1] in NUMBER_TOKEN_MAP) &&
        (heardWords[i + 1] in LETTER_TOKEN_MAP ||
          heardWords[i + 1] in NUMBER_TOKEN_MAP ||
          EXPLICIT_LETTER_PREFIX.has(heardWords[i + 1])),
    )
  ) {
    return { ok: false, why: "not-it", stars: 0 };
  }

  if (heardWords.length === 0) return { ok: false, why: "silent", stars: 0 };

  const active = options.filter((o) => !struck.includes(o));
  const saidSpans = active
    .map((opt) => ({ opt, span: firstPhraseSpan(heardWords, spokenWords(opt)) }))
    .filter((x): x is { opt: string; span: { start: number; end: number } } => x.span !== null);
  const earliestExact = resolveEarliestSpokenOption(heardWords, saidSpans);
  if (earliestExact) {
    if (earliestExact.hedged) return { ok: false, why: "not-it", stars: 0 };
    const picked = earliestExact.picked;
    const v = judgeTap(q, picked);
    return {
      ok: v.ok,
      why: v.ok ? "ok" : "other-option",
      stars: v.ok ? (heard.clarity != null && heard.clarity >= 80 ? 3 : 2) : 0,
      picked,
      letterIndex: options.indexOf(picked),
    };
  }

  // Keyword & multi-word sentence matching (never for grammar fix / word-order tasks)
  if (q.type !== "fix" && q.type !== "order") {
    // 2b-i. Short article-prefixed options ("dog" for "a dog") or distinctive >=5-char single keyword
    const allKeySigs = options.map((o) => keyWords(o).slice().sort().join(" "));
    const keySpans = active
      .map((opt) => {
        const keys = keyWords(opt);
        const allLen = spokenWords(opt).length;
        const eligible =
          (keys.length >= 1 && keys.length <= 2 && keys.length < allLen) ||
          (keys.length === 1 && keys[0].length >= 5);
        if (!eligible) return null;
        const sig = keys.slice().sort().join(" ");
        if (allKeySigs.filter((s) => s === sig).length > 1) return null;
        let minStart = Infinity;
        let maxEnd = -1;
        for (const k of keys) {
          const sp = firstPhraseSpan(heardWords, [k]);
          if (!sp) return null;
          if (sp.start < minStart) minStart = sp.start;
          if (sp.end > maxEnd) maxEnd = sp.end;
        }
        return { opt, span: { start: minStart, end: maxEnd } };
      })
      .filter((x): x is { opt: string; span: { start: number; end: number } } => x !== null);
    const earliestKey = resolveEarliestSpokenOption(heardWords, keySpans);
    if (earliestKey) {
      if (earliestKey.hedged) return { ok: false, why: "not-it", stars: 0 };
      const picked = earliestKey.picked;
      const v = judgeTap(q, picked);
      return {
        ok: v.ok,
        why: v.ok ? "ok" : "other-option",
        stars: v.ok ? (heard.clarity != null && heard.clarity >= 80 ? 3 : 2) : 0,
        picked,
        letterIndex: options.indexOf(picked),
      };
    }

    // 2b-ii. Multi-word / sentence options (>= 4 words) with minor omissions
    const longActive = active.filter((o) => spokenWords(o).length >= 4);
    if (longActive.length > 0 && heardWords.length >= 3) {
      const scored = longActive
        .map((o) => {
          const m = matchWords(o, heard.text, false);
          return { o, ratio: m.ratio, marks: m.marks, markCount: m.marks.length, matched: m.marks.filter((x) => x.heard).length };
        })
        .sort((a, b) => b.ratio - a.ratio);
      const best = scored[0];
      const secondRatio = scored[1]?.ratio ?? 0;
      if (best.markCount >= 4 && best.matched >= 3 && best.ratio >= 0.65 && best.ratio >= secondRatio + 0.25) {
        const v = judgeTap(q, best.o);
        return {
          ok: v.ok,
          why: v.why,
          stars: v.ok ? (heard.clarity != null && heard.clarity >= 80 ? 3 : 2) : 0,
          picked: best.o,
          letterIndex: options.indexOf(best.o),
          marks: best.marks,
        };
      }
    }
  }

  const fallback = judgeSaid(q, heard, plan);
  if (fallback.ok) {
    const rightOpt = active.find((o) => judgeTap(q, o).ok);
    if (!rightOpt && options.some((o) => struck.includes(o) && judgeTap(q, o).ok)) {
      return { ok: false, why: "other-option", stars: 0 };
    }
    return {
      ...fallback,
      ...(rightOpt ? { picked: rightOpt, letterIndex: options.indexOf(rightOpt) } : {}),
    };
  }
  return fallback;
}

/**
 * Phrase hints for an on-screen A/B/C/D multiple-choice card so Azure PhraseListGrammar
 * recognizes both single-letter/number selections ("A", "Option B", "Letter C", "Number 1") and option words.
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
  const allowKeywords = q.type !== "fix" && q.type !== "order";
  for (let i = 0; i < max; i++) {
    const opt = options[i];
    if (struck.includes(opt)) continue;
    const L = MCQ_LETTERS[i];
    letterCues.push(L, `Option ${L}`, `Letter ${L}`, `Answer ${L}`, `Number ${i + 1}`);
    optCues.push(opt);
    if (allowKeywords) {
      const keys = keyWords(opt);
      if (keys.length >= 1 && keys.length <= 2) {
        optCues.push(keys.join(" "));
        for (const k of keys) optCues.push(k);
      }
    }
  }
  const phrases = q.type === "fix" || q.type === "order"
    ? dedupePhrases(letterCues, 24)
    : dedupePhrases([...optCues, ...letterCues, ...arcadePhrases(q, plan)], 36);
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
    const hw = spokenWords(heard.text);
    const spans = q.options
      .map((opt) => ({ opt, span: firstPhraseSpan(hw, spokenWords(opt)) }))
      .filter((x): x is { opt: string; span: { start: number; end: number } } => x.span !== null);
    const earliest = resolveEarliestSpokenOption(hw, spans);
    if (earliest) {
      if (earliest.hedged) return NO;
      return normalise(earliest.picked) === normalise(right)
        ? { ok: true, why: "ok", stars: heard.clarity != null && heard.clarity >= 80 ? 3 : 2 }
        : { ok: false, why: "other-option", stars: 0 };
    }
    // the whole sentence said right is right, whatever else is in it
    const whole = wanted(q).filter((a) => spokenWords(a).length >= 3);
    for (const a of whole) {
      const m = matchWords(a, heard.text, true);
      if (m.ratio >= 1) return { ok: true, why: "ok", stars: 2, marks: m.marks };
    }
    return NO;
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
