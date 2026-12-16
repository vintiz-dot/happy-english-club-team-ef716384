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
