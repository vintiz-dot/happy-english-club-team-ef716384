/**
 * Grammar Coach: a grammar teacher built as a game (owner, 11 Dec 2026: "I need a grammar teacher built as a game
 * also. It has to be very illustrative and highly explanatory").
 *
 * One rule at a time, from a `grammar` slide of the class's own lesson decks. Nothing here is written by a model:
 * the hook, the pattern, the reasons, the examples and the usual mistakes are the teacher's slide, and the gap
 * sentences are that slide's own worksheet. A rule is one lesson:
 *
 *   see it     the rule in one line, its pattern as blocks, why we say it so, examples with the part that matters lit
 *   say it     an example said back                                          (bank.ts `echo`, the same task and id)
 *   choose it  a sentence with a gap and two words: say the WHOLE sentence   (the worksheet's Support and Core rows)
 *   fix it     the class's usual mistake: say it right                       (bank.ts `fix`, the same task and id)
 *
 * After every choose-it and fix-it the screen shows WHY: the wrong and the right sentence side by side with the
 * changed words marked (`wordDiff`), and the slide's own reason. A miss is then said once more with the right
 * words in view; only the first try is filed.
 *
 * Every task is an ordinary SpeakItem, so the ear, the ladder, the boxes, the coins and the class points treat the
 * Coach as any other game. Pure; imports only types, bank.ts and ladder.ts.
 */
import type { Deck, Slide, Unit, Worksheet } from "@/lib/lessonDecks/types";
import { audibleFix, itemId, itemKey, sayable, secondsFor, type SpeakItem } from "./bank";
import { isMastered, type MasteryMap } from "./ladder";

type GrammarSlide = Extract<Slide, { kind: "grammar" }>;

export const COACH_ECHO = 2;
export const COACH_GAPS = 4;
export const COACH_FIXES = 4;
/** A rule is a lesson only when there is enough to DO with it: this many tasks, some of them more than repeating. */
export const COACH_MIN_TASKS = 4;
export const COACH_MIN_THINKING = 2;
/** Examples shown in "see it". */
export const COACH_EXAMPLES = 3;

export interface CoachExample {
  text: string;
  /** the slide's own note beside it: "I am -> I'm", "more than one -> are" */
  note: string | null;
  /** one flag per word of `text`: the part the note points at */
  marks: boolean[];
}

export interface CoachLesson {
  /** stable: the deck and the rule's title */
  id: string;
  unit: number;
  lesson: number;
  deckId: string;
  title: string;
  hook: string | null;
  /** the pattern, each row cut into its blocks: "I'm" + "age or word" */
  form: { label: string; parts: string[] }[];
  /** why and when, in the teacher's words, a paragraph each */
  explanation: string[];
  examples: CoachExample[];
  /** every task this rule can ask, in teaching order: say it, choose it, fix it */
  tasks: SpeakItem[];
}

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(n)));
const wordsOf = (s: string) => s.trim().split(/\s+/).filter(Boolean);
const bare = (w: string) => w.toLowerCase().replace(/[‘’]/g, "'").replace(/[^a-z0-9']+/g, "");
const hasSlot = (s: string) => /\{s\d\}/.test(s);

/** "Be: I'm, he's, she's (SB 13 D)" without the page reference: a child needs the rule's name, not its page. */
export function ruleTitle(title: string): string {
  return title.replace(/\s*\((?:SB|WB|PB|TB|AB|p\.|pp\.|page|pages)\b[^)]*\)\s*$/i, "").replace(/^\s*(?:grammar(?: focus| review| lab)?|review|revision)\s*:\s*/i, "").trim();
}

/** A pattern cut at its plus signs: "My family + is + word" is three blocks. */
export function patternParts(pattern: string): string[] {
  const parts = pattern.split(/\s+\+\s+/).map((p) => p.trim()).filter(Boolean);
  return parts.length ? parts : [pattern.trim()];
}

/** A note's two sides when it is written as a change: "I am -> I'm". */
export function noteSides(note: string | null | undefined): { from: string; to: string } | null {
  if (!note) return null;
  const m = note.split(/\s*(?:→|->|=>)\s*/);
  return m.length === 2 && m[0].trim() && m[1].trim() ? { from: m[0].trim(), to: m[1].trim() } : null;
}

/**
 * Which words of an example to light: the words on the right side of its note when the note is written as a change
 * ("... -> are"), and the rule's own words (`ruleWords`: the words the slide's usual mistakes get wrong, from
 * `ruleWords` below). Nothing is lit when that would be most of the sentence: a highlight that covers everything
 * shows nothing.
 */
export function exampleMarks(text: string, note: string | null | undefined, ruleWords: ReadonlySet<string> = new Set()): boolean[] {
  const words = wordsOf(text);
  const sides = noteSides(note);
  const lit = new Set([...(sides ? wordsOf(sides.to).map(bare) : []), ...ruleWords].filter(Boolean));
  if (lit.size === 0) return words.map(() => false);
  const marks = words.map((w) => lit.has(bare(w)));
  const n = marks.filter(Boolean).length;
  return n === 0 || n > Math.max(1, Math.floor(words.length / 2)) ? words.map(() => false) : marks;
}

export interface DiffWord { word: string; changed: boolean }

/**
 * The wrong and the right sentence, word by word, with the words that differ marked on each side (the longest run
 * of words they share is left plain). "My friends is kind." / "My friends are kind." marks "is" and "are".
 */
export function wordDiff(wrong: string, right: string): { wrong: DiffWord[]; right: DiffWord[] } {
  const a = wordsOf(wrong), b = wordsOf(right);
  const x = a.map(bare), y = b.map(bare);
  const dp: number[][] = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) {
    dp[i][j] = x[i] === y[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  }
  const keptA = new Set<number>(), keptB = new Set<number>();
  let i = 0, j = 0;
  while (i < a.length && j < b.length) {
    if (x[i] === y[j]) { keptA.add(i); keptB.add(j); i++; j++; } else if (dp[i + 1][j] >= dp[i][j + 1]) i++; else j++;
  }
  return { wrong: a.map((word, k) => ({ word, changed: !keptA.has(k) })), right: b.map((word, k) => ({ word, changed: !keptB.has(k) })) };
}

/**
 * The words a rule is about, read off its usual mistakes: every word that the right sentence has and the wrong one
 * lacks ("are" in "My friends is kind." / "My friends are kind."). They are the words to light in its examples.
 */
export function ruleWords(pitfalls: { wrong: string; right: string }[]): Set<string> {
  const out = new Set<string>();
  for (const p of pitfalls) {
    if (hasSlot(p.wrong) || hasSlot(p.right) || /\s\/\s|\.{3}|\u2026/.test(p.right)) continue;
    for (const w of wordDiff(p.wrong, p.right).right) if (w.changed && bare(w.word)) out.add(bare(w.word));
  }
  return out;
}

const BLANK = /_{2,}/g;
/** Does `wrong` hold every word of `right`, in order? Then saying it is also saying the right sentence. */
function holdsAll(wrong: string, right: string): boolean {
  const w = wordsOf(wrong).map(bare), r = wordsOf(right).map(bare);
  let i = 0;
  for (const x of w) if (i < r.length && x === r[i]) i++;
  return i === r.length;
}

/**
 * A worksheet row as a spoken task: one gap, one short answer. The child sees the sentence with its gap and the
 * words to choose from, and says the whole sentence. Null for a row that cannot be said (two gaps, an open "write
 * your own", an answer that sounds the same as the wrong word).
 */
export function gapTask(deck: Deck, q: string, answer: string, options: string[] | undefined, core: boolean, why: string | undefined): SpeakItem | null {
  const blanks = q.match(BLANK);
  if (!blanks || blanks.length !== 1 || hasSlot(q)) return null;
  const a = answer.trim();
  if (!a || /^e\.g\.|[,;/]|\.{3}|…/i.test(a) || wordsOf(a).length > 3) return null;
  const fill = (w: string) => q.replace(BLANK, w).replace(/\s+/g, " ").replace(/\s+([.,!?])/g, "$1").trim();
  const say = fill(a);
  if (!sayable(say, 14) || wordsOf(say).length < 3) return null;
  const choices = (options ?? []).map((o) => o.trim()).filter((o) => o && wordsOf(o).length <= 3 && !/[,;/]/.test(o));
  let others = choices.filter((o) => bare(o) !== bare(a));
  // A wrong word that only ADDS to the right one ("might TO go") leaves every right word in the sentence, so the
  // ear can refuse it only as the mistake on screen (hear.ts guards that one sentence). One such word at most, and
  // it is the one shown.
  const adds = others.filter((o) => holdsAll(fill(o), say));
  if (adds.length) others = [adds[0], ...others.filter((o) => !adds.includes(o))];
  // With no words to choose from, the mistake is the sentence with nothing in the gap.
  const wrong = fill(others[0] ?? "");
  if (!audibleFix(wrong, say)) return null;
  if (others.some((o) => !audibleFix(fill(o), say))) return null;
  const n = wordsOf(say).length;
  return {
    id: itemId(deck.id, "gap", say), kind: "fix", rung: 2, level: clamp(36 + n * 1.6 + (core ? 10 : 0), 40, 70),
    unit: deck.unit, lesson: deck.lesson, deckId: deck.id, show: wrong, say, seconds: secondsFor("fix", n),
    gap: { text: q.trim(), answer: a, options: others.length ? [a, ...others].sort((p, r) => p.localeCompare(r)) : [] },
    ...(why ? { why } : {}),
  };
}

/** A worksheet's "Fix it: ..." row as a fix task, when its correction can be heard. */
function fixRow(deck: Deck, q: string, answer: string, why: string | undefined): SpeakItem | null {
  const m = q.match(/^\s*fix(?: it| the mistake)?\s*:\s*(.+)$/i);
  if (!m) return null;
  const wrong = m[1].trim(), right = answer.trim();
  if (!sayable(wrong, 14) || !sayable(right, 14) || wordsOf(right).length < 3 || !audibleFix(wrong, right)) return null;
  const n = wordsOf(right).length;
  return {
    id: itemId(deck.id, "fix", right), kind: "fix", rung: 2, level: clamp(46 + n * 2.2, 50, 76),
    unit: deck.unit, lesson: deck.lesson, deckId: deck.id, show: wrong, say: right, seconds: secondsFor("fix", n),
    ...(why ? { why } : {}),
  };
}

/** One rule as a lesson, or null when the slide has too little that can be said aloud. */
export function coachLesson(deck: Deck, slide: GrammarSlide, sheets: Worksheet[], bank: SpeakItem[]): CoachLesson | null {
  const byKey = new Map(bank.map((b) => [itemKey(b.kind, b.say ?? b.show), b]));
  const seen = new Set<string>();
  const take = (list: SpeakItem[], it: SpeakItem | null | undefined) => { if (it && !seen.has(it.id)) { seen.add(it.id); list.push(it); } };

  // say it: the slide's examples that the class's bank already asks (same task, same id, so one record of it)
  const echoes: SpeakItem[] = [];
  for (const e of slide.examples) take(echoes, byKey.get(itemKey("echo", e.text)));
  // a plain sentence before "a → b" pairs, which are two sentences to say
  const pair = (t: SpeakItem) => Number(/→|->|=>/.test(t.show));
  echoes.sort((a, b) => pair(a) - pair(b));

  // fix it: the slide's usual mistakes, each with the slide's own reason
  const fixes: SpeakItem[] = [];
  for (const p of slide.pitfalls ?? []) {
    const it = byKey.get(itemKey("fix", p.right));
    if (it && it.show === p.wrong) take(fixes, { ...it, why: p.why });
  }

  // choose it: the worksheet that follows this slide, Support rows first, then Core; its "Fix it" rows join fix it
  const gaps: SpeakItem[] = [];
  for (const w of sheets.filter((s) => s.deckId === deck.id && s.slide === slide.title)) {
    for (const tier of w.tiers) {
      for (const row of tier.items) {
        if (tier.level !== "Challenge") take(gaps, gapTask(deck, row.q, row.answer, row.options, tier.level === "Core", w.intro));
        take(fixes, fixRow(deck, row.q, row.answer, w.intro));
      }
    }
  }

  const tasks = [...echoes, ...gaps, ...fixes];
  if (tasks.length < COACH_MIN_TASKS || gaps.length + fixes.length < COACH_MIN_THINKING) return null;
  const lit = ruleWords(slide.pitfalls ?? []);
  const examples = slide.examples.filter((e) => !hasSlot(e.text) && wordsOf(e.text).length <= 16).slice(0, COACH_EXAMPLES)
    .map((e) => ({ text: e.text, note: e.note ?? null, marks: exampleMarks(e.text, e.note, lit) }));
  return {
    id: itemId(deck.id, "rule", slide.title), unit: deck.unit, lesson: deck.lesson, deckId: deck.id,
    title: ruleTitle(slide.title), hook: slide.hook?.trim() || null,
    form: slide.form.filter((f) => !hasSlot(f.pattern)).map((f) => ({ label: f.label, parts: patternParts(f.pattern) })),
    explanation: slide.explanation.filter((p) => p.trim() && !hasSlot(p)),
    examples, tasks,
  };
}

/** Every rule of a unit that can be played, in teaching order. `bank` is the class's bank with this unit in it. */
export function coachLessons(unit: Unit, bank: SpeakItem[]): CoachLesson[] {
  const out: CoachLesson[] = [];
  const titles = new Map<string, CoachLesson>();
  for (const deck of [...unit.decks].sort((a, b) => a.lesson - b.lesson)) {
    for (const slide of deck.slides) {
      if (slide.kind !== "grammar") continue;
      const lesson = coachLesson(deck, slide, unit.worksheets ?? [], bank);
      if (!lesson) continue;
      // A rule met again in a later lesson under the same name is one rule: it is shown as it was first taught,
      // and the later slide's tasks join it.
      const first = titles.get(lesson.title.toLowerCase());
      if (first) {
        const have = new Set(first.tasks.map((t) => t.id));
        first.tasks.push(...lesson.tasks.filter((t) => !have.has(t.id)));
        continue;
      }
      titles.set(lesson.title.toLowerCase(), lesson);
      out.push(lesson);
    }
  }
  return out;
}

const isGap = (t: SpeakItem) => !!t.gap;
const isEcho = (t: SpeakItem) => t.kind === "echo";

/**
 * The tasks of one play of a rule: a couple to say, then to choose, then to fix. Of each kind, the ones missed
 * last time come first, then the ones not yet tried, and the ones already learned last, so a second play of a rule
 * is not the first play again.
 */
export function lessonRound(lesson: CoachLesson, mastery: MasteryMap): SpeakItem[] {
  const rank = (t: SpeakItem) => { const m = mastery[t.id]; return !m || !m.tries ? 1 : m.box === 0 ? 0 : isMastered(m) ? 3 : 2; };
  const pick = (list: SpeakItem[], n: number) => list.map((t, i) => ({ t, i, r: rank(t) })).sort((a, b) => a.r - b.r || a.i - b.i).slice(0, n)
    .sort((a, b) => a.i - b.i).map((x) => x.t);
  return [
    ...pick(lesson.tasks.filter(isEcho), COACH_ECHO),
    ...pick(lesson.tasks.filter(isGap), COACH_GAPS),
    ...pick(lesson.tasks.filter((t) => !isEcho(t) && !isGap(t)), COACH_FIXES),
  ];
}

export interface RuleProgress { tasks: number; tried: number; learned: number; stars: 0 | 1 | 2 | 3 }

/**
 * How far a child is with a rule, from their own record: one star once it has been played, two when at least half
 * of its tasks were last said right, three when every task has been said right on three separate days or more
 * (the boxes). Nothing compares the child with anyone else.
 */
export function ruleProgress(lesson: CoachLesson, mastery: MasteryMap): RuleProgress {
  const ms = lesson.tasks.map((t) => mastery[t.id]);
  const tried = ms.filter((m) => !!m && m.tries > 0).length;
  const right = ms.filter((m) => !!m && m.tries > 0 && m.box > 0).length;
  const learned = ms.filter((m) => isMastered(m)).length;
  const n = lesson.tasks.length;
  const stars = tried === 0 ? 0 : learned === n ? 3 : right * 2 >= n ? 2 : 1;
  return { tasks: n, tried, learned, stars };
}

/** The rule to offer first: the first one not yet finished, else the first. */
export function nextRule(lessons: CoachLesson[], mastery: MasteryMap): CoachLesson | null {
  return lessons.find((l) => ruleProgress(l, mastery).stars < 2) ?? lessons[0] ?? null;
}

/**
 * "See it" as single-idea screens (owner, 11 Dec 2026: one screen held the whole rule, "that's cognitive overload.
 * Breaking it down to one piece per screen would make more sense"). One thing on each screen, in this order:
 *
 *   hook      the rule in one line
 *   pattern   one row of the pattern as blocks ("One thing: There is + a + color + thing")
 *   example   the example that row makes, right after it, with its words lit
 *   example   any example no row claimed
 *   why       one of the teacher's reasons, a paragraph a screen
 *   tip       the "Vietnamese speakers" paragraph, last, on its own
 *
 * An example goes after the row that shares the most of its words (at least one), one example a row; the rest
 * follow the rows. Nothing is cut or rewritten: every piece is the slide's own, only spread out.
 */
export type SeeScreen =
  | { kind: "hook"; text: string }
  | { kind: "pattern"; row: CoachLesson["form"][number] }
  | { kind: "example"; example: CoachExample }
  | { kind: "why"; text: string }
  | { kind: "tip"; text: string };

const TIP_LINE = /^vietnamese tip:\s*/i;

export function seeScreens(lesson: CoachLesson): SeeScreen[] {
  const out: SeeScreen[] = [{ kind: "hook", text: lesson.hook ?? lesson.title }];
  const rowWords = lesson.form.map((r) => new Set(r.parts.flatMap(wordsOf).map(bare).filter(Boolean)));
  const claimed = new Map<number, CoachExample>();
  const loose: CoachExample[] = [];
  for (const ex of lesson.examples) {
    const words = new Set(wordsOf(ex.text).map(bare));
    let best = -1, score = 0;
    rowWords.forEach((set, r) => {
      const s = [...set].filter((w) => words.has(w)).length;
      if (s > score) { best = r; score = s; }
    });
    if (best >= 0 && !claimed.has(best)) claimed.set(best, ex); else loose.push(ex);
  }
  lesson.form.forEach((row, r) => {
    out.push({ kind: "pattern", row });
    const ex = claimed.get(r);
    if (ex) out.push({ kind: "example", example: ex });
  });
  for (const ex of loose) out.push({ kind: "example", example: ex });
  const tips: SeeScreen[] = [];
  for (const p of lesson.explanation) {
    if (TIP_LINE.test(p)) tips.push({ kind: "tip", text: p.replace(TIP_LINE, "") });
    else out.push({ kind: "why", text: p });
  }
  return [...out, ...tips];
}

/** What a screen says when Listen is tapped (and, for a class still learning to read, by itself). */
export function screenLines(s: SeeScreen): string[] {
  switch (s.kind) {
    case "hook": case "why": case "tip": return [s.text];
    case "pattern": return [s.row.label, s.row.parts.join(", ")];
    case "example": return [s.example.text];
  }
}

export type FeedbackPart = "diff" | "reason" | "rule";

/**
 * The feedback pieces after an answer, in the order they are shown, one at a time. A right answer gets the reason
 * (or, with no reason on the slide, the right sentence marked); a miss first sees what changed, then why.
 */
export function feedbackParts(item: SpeakItem, ok: boolean): FeedbackPart[] {
  if (!item.gap && item.kind !== "fix") return [];
  if (ok) return [item.why ? "reason" : "diff"];
  return item.why ? ["diff", "reason"] : ["diff"];
}
