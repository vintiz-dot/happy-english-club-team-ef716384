/**
 * _lib/quiz-level.ts - how hard a class's review quiz is (owner, 10 Dec 2026: Venus's paper quiz was "TOOOO EASY",
 * and nothing set its level: the old prompt said only "5 to 8 questions from this lesson's words").
 *
 * The level is worked out from records, never by the model:
 *   1. a BASE level 0-8 from the class's book (classes.curriculum) and the children's ages (classes.age_range);
 *   2. a STEP of -2..+2 from how the class's last three quizzes went: the teacher's "too easy / about right /
 *      too hard" after marking the paper recall check, else the children's own online scores (3 or more children);
 *      a simple up-and-down staircase, so a class that finds the quizzes easy gets harder ones, and the reverse;
 *   3. the PLAN for the level: how many questions, how many of each rung of the ladder (warm up: written from
 *      memory; think: find the mistake; stretch: rewrite, join, build), how long an "order" sentence and the
 *      paragraph must be. lesson-report-draft.ts asks the model for exactly this and checks the reply against it.
 *
 * Why this shape (sources checked 10 Dec 2026): practice quizzing beats rereading, in primary school too, and a mix
 * of formats works best (Adesope, Trevisan & Sundararajan 2017, Review of Educational Research); pulling an answer
 * from memory helps more than recognising it (Rowland 2014, Psychological Bulletin); effort helps as long as the
 * learner can still succeed ("desirable difficulties", Bjork & Bjork 2011); and coming back after a gap beats
 * massing it (Cepeda et al. 2006). The numbers in LEVELS are the school's own starting choices, to be tuned from
 * the scores this file reads; they are not from a study.
 *
 * Imports nothing, so the tests load it in Node.
 */

export interface QuizProfile {
  /** total questions, write included */
  questions: number;
  /** warm up: "gap" written from memory (a few may be "choice") */
  warm: number;
  /** most "choice" questions allowed (they count as warm up) */
  choice_max: number;
  /** think: "fix" (the class's own mistakes) */
  fix: number;
  /** stretch: "transform", "combine" and at most one "order" */
  stretch: number;
  /** an "order" question has at least this many single words */
  order_min_words: number;
  /** the paragraph ("write"): at least this many sentences and words */
  write_sentences: number;
  write_words: number;
  /** Children who cannot read or write yet (levels 0 and 1): the quiz is only these, and nothing above applies. */
  floor?: QuizFloor;
}

/**
 * The quiz for children who cannot read or write yet (owner's research review, 11 Dec 2026: "a pre-reader floor";
 * levels 0-1 listen, point, match and trace, with no written recall). How many of each kind:
 *   listen  the word is said (the teacher on paper, the device at home); the child circles or taps its picture.
 *           `listen_words` of them show the words instead of pictures ("circle the word you hear": level 1 only)
 *   match   three pictures and their three words, joined by a line (the words are read aloud)
 *   trace   one word in grey letters to trace over
 *   copy    one word to copy under its model (level 1 only): copied, never from memory
 *   say     one answer said to the teacher (to a parent at home), ticked by the adult
 */
export interface QuizFloor { listen: number; listen_words: number; match: number; trace: number; copy: number; say: number }
/** Levels up to this one are the floor: a class that starts there never gets a written quiz, whatever its scores. */
export const FLOOR_TOP = 1;
export const FLOOR_KINDS = ["listen", "match", "trace", "copy", "say"];

/** Level 0 = first words (age 4-6), 2 = short sentences (Oxford Discover 1), 4 = linked sentences (Oxford Discover 3,
 * Reach Higher 3), 6 = paragraphs (IELTS Year 1), 8 = the top. From level 2: questions = warm + fix + stretch +
 * 1 write. Levels 0 and 1 are the floor: questions = listen + match + trace + copy + say, and nothing is written
 * from memory (the table in "Research: Teaching and games", Piece 3). */
export const LEVELS: QuizProfile[] = [
  { questions: 6, warm: 0, choice_max: 0, fix: 0, stretch: 0, order_min_words: 0, write_sentences: 0, write_words: 0,
    floor: { listen: 3, listen_words: 0, match: 1, trace: 1, copy: 0, say: 1 } },
  { questions: 8, warm: 0, choice_max: 0, fix: 0, stretch: 0, order_min_words: 0, write_sentences: 0, write_words: 0,
    floor: { listen: 4, listen_words: 2, match: 1, trace: 1, copy: 1, say: 1 } },
  { questions: 10, warm: 3, choice_max: 1, fix: 3, stretch: 3, order_min_words: 6, write_sentences: 3, write_words: 18 },
  { questions: 10, warm: 3, choice_max: 1, fix: 3, stretch: 3, order_min_words: 6, write_sentences: 3, write_words: 24 },
  { questions: 11, warm: 3, choice_max: 1, fix: 3, stretch: 4, order_min_words: 7, write_sentences: 4, write_words: 35 },
  { questions: 11, warm: 3, choice_max: 1, fix: 3, stretch: 4, order_min_words: 8, write_sentences: 5, write_words: 45 },
  { questions: 12, warm: 2, choice_max: 1, fix: 4, stretch: 5, order_min_words: 9, write_sentences: 6, write_words: 70 },
  { questions: 12, warm: 2, choice_max: 1, fix: 4, stretch: 5, order_min_words: 10, write_sentences: 7, write_words: 90 },
  { questions: 12, warm: 2, choice_max: 1, fix: 4, stretch: 5, order_min_words: 10, write_sentences: 8, write_words: 120 },
];
export const TOP_LEVEL = LEVELS.length - 1;
/** Used when the class's book and ages say nothing (and by cleanDraft when it is given no plan). */
export const DEFAULT_LEVEL = 3;
export const STEP_MAX = 2;

const BANDS = [
  "first words, for children who cannot read or write yet: listen, point, match and trace",
  "first words, for children who are starting to read: listen, point, match, trace and copy one word",
  "short sentences",
  "short sentences",
  "linked sentences and short paragraphs",
  "linked sentences and short paragraphs",
  "paragraphs and longer sentences",
  "paragraphs and longer sentences",
  "paragraphs and longer sentences",
];

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** "5 - 6", "9-12", "11–14 years" -> [5, 6]; anything else null. */
export function ageRange(v: unknown): [number, number] | null {
  const m = str(v).match(/(\d{1,2})\s*(?:-|–|to)\s*(\d{1,2})/);
  if (m) { const a = Number(m[1]), b = Number(m[2]); return a <= b ? [a, b] : [b, a]; }
  const one = str(v).match(/^(\d{1,2})\b/);
  return one ? [Number(one[1]), Number(one[1])] : null;
}

/**
 * The class's base level from its book and ages, with the reason in plain words. `book` is the class's
 * curriculum text ("Oxford Discover 2nd edition, Level 1", "Reach Higher, Level 3", "Look 1", "Oxford phonics",
 * "HEC IELTS Speaking & Listening, Year 1"); `planned` is the lesson plan's book line when the class has none.
 */
export function baseLevel(curriculum: unknown, ages: unknown, planned?: unknown): { level: number; why: string } {
  const book = str(curriculum) || str(planned);
  const n = Number(book.match(/(?:level|year)\s*(\d)/i)?.[1] ?? book.match(/\b(\d)\s*[AB]?\s*$/)?.[1] ?? NaN);
  const range = ageRange(ages);
  let level: number | null = null;
  let why = "";
  if (/phonics/i.test(book)) { level = 0; why = `${book}: phonics`; }
  else if (/\blook\b/i.test(book) && Number.isFinite(n)) { level = clamp(n, 0, TOP_LEVEL); why = book; }
  else if (/oxford discover/i.test(book) && Number.isFinite(n)) { level = clamp(n + 1, 0, TOP_LEVEL); why = book; }
  else if (/reach higher/i.test(book) && Number.isFinite(n)) { level = clamp(n + 1, 0, TOP_LEVEL); why = book; }
  else if (/ielts/i.test(book)) { level = 6; why = book; }
  if (level === null && range) {
    const [lo] = range;
    level = lo <= 6 ? 0 : lo <= 8 ? 2 : lo <= 10 ? 3 : lo <= 13 ? 4 : 6;
    why = `ages ${range[0]}-${range[1]}`;
  }
  if (level === null) return { level: DEFAULT_LEVEL, why: "the class has no book or ages in the app" };
  // Ages bound the book: a 5-year-old does not write a paragraph whatever the book; older children at a low
  // book can write more.
  if (range) {
    const [lo, hi] = range;
    const cap = hi <= 6 ? 1 : hi <= 7 ? 2 : TOP_LEVEL;
    const floor = lo >= 14 ? 5 : lo >= 11 ? 3 : 0;
    const bounded = clamp(level, floor, cap);
    if (bounded !== level) why += `, ages ${lo}-${hi}`;
    else if (!why.includes("ages")) why += `, ages ${lo}-${hi}`;
    level = bounded;
  }
  return { level, why };
}

/** One earlier quiz of the class: the teacher's feel after marking it (1 too easy, 0 about right, -1 too hard),
 * and the children's online results. */
export interface QuizSignal { date: string; teacher?: number | null; online?: { n: number; pct: number } | null }

/** The children's online scores count only with this many children... */
export const ONLINE_MIN_CHILDREN = 3;
/** ...and move the level at these averages (70-85% target -> <70% easier, >=85% harder; 70-85% about right). */
export const ONLINE_EASY = 0.85;
export const ONLINE_HARD = 0.7;

/**
 * The step from the class's last quizzes, newest first. Each quiz votes +1 (too easy: harder next time), 0 or -1
 * (too hard): the teacher's word when there is one, else the children's own average online. The newest three
 * votes are added up and kept within -2..+2.
 */
export function quizStep(signals: QuizSignal[]): { step: number; why: string[] } {
  const votes: { v: number; why: string }[] = [];
  for (const s of signals) {
    if (votes.length >= 3) break;
    const t = s.teacher;
    if (t === 1 || t === 0 || t === -1) {
      votes.push({ v: t, why: `the teacher said the quiz from ${s.date} was ${t === 1 ? "too easy" : t === -1 ? "too hard" : "about right"}` });
      continue;
    }
    const o = s.online;
    if (o && o.n >= ONLINE_MIN_CHILDREN && Number.isFinite(o.pct)) {
      const pct = Math.round(o.pct * 100);
      const v = o.pct >= ONLINE_EASY ? 1 : o.pct < ONLINE_HARD ? -1 : 0;
      votes.push({ v, why: `${o.n} children scored ${pct}% on average on the quiz from ${s.date}` });
    }
  }
  const step = clamp(votes.reduce((a, b) => a + b.v, 0), -STEP_MAX, STEP_MAX);
  return { step, why: votes.map((x) => x.why) };
}

export interface QuizPlan extends QuizProfile {
  level: number;
  base: number;
  step: number;
  band: string;
  /** plain words for the teacher: where the level came from */
  why: string[];
}

/** The plan for a class's next quiz. */
export function quizPlan(cls: { curriculum?: unknown; age_range?: unknown }, planned: unknown, signals: QuizSignal[]): QuizPlan {
  const base = baseLevel(cls.curriculum, cls.age_range, planned);
  const s = quizStep(signals);
  // The floor is the class's (its book and ages), not its scores': a class that cannot read yet never steps up into
  // a written quiz, and a class that reads never steps down into pictures and tracing.
  const young = base.level <= FLOOR_TOP;
  const wanted = clamp(base.level + s.step, 0, TOP_LEVEL);
  const level = young ? Math.min(wanted, FLOOR_TOP) : Math.max(wanted, FLOOR_TOP + 1);
  const step = level - base.level;
  const held = level !== wanted
    ? [young ? "kept at the level for children who cannot read or write yet: no written quiz until the class's book or ages change"
      : "not made easier than level 2: lower levels are for children who cannot read yet"] : [];
  return {
    ...LEVELS[level], level, base: base.level, step, band: BANDS[level],
    why: [`level ${base.level} of ${TOP_LEVEL} from ${base.why}`,
      ...(step ? [`${step > 0 ? "harder" : "easier"} by ${Math.abs(step)}: ${s.why.join("; ")}`] : s.why.length ? [`kept: ${s.why.join("; ")}`] : []),
      ...held],
  };
}

/** The plan cleanDraft uses when it is given none (a test, or an older caller). */
export function defaultPlan(): QuizPlan {
  return { ...LEVELS[DEFAULT_LEVEL], level: DEFAULT_LEVEL, base: DEFAULT_LEVEL, step: 0, band: BANDS[DEFAULT_LEVEL], why: [] };
}

/** "7/10" (homework_submissions.grade for a review quiz) -> 0.7; anything else null. */
export function gradeFraction(grade: unknown): number | null {
  const m = str(grade).match(/^(\d+)\s*\/\s*(\d+)$/);
  if (!m || Number(m[2]) <= 0) return null;
  return Math.min(1, Number(m[1]) / Number(m[2]));
}
