/**
 * Speaking journey (owner, 5 Dec 2026): each child's spoken contribution over a chosen period, from the rows the
 * database keeps per lesson (`speaking_journey_lessons`, migration 20261205140000). This file only adds those rows up
 * and words them; it decides nothing about WHO spoke (the database counted only what a person tied to the child: a
 * voice group the teacher named, a "Who's speaking" tap).
 *
 * Learning-analytics rules it keeps:
 *  - Every figure says how sure it is. Coverage = the share of the children's speech (in the lessons counted) that was
 *    tied to any child at all. A child with 0 s in a lesson where 5 % was tied to anyone was not "silent".
 *  - Averages are per lesson OBSERVED (a recorded lesson the child attended or was heard in), never per calendar day,
 *    so an absence does not read as a quiet child.
 *  - Words per turn is the mean length of utterance in words (MLU-w), the usual measure of how long a child's
 *    sentences are; different words per lesson is a lexical-variety figure. Both are shown only with enough turns.
 *  - A trend needs at least TREND_MIN_LESSONS lessons and coverage that is not low; it is the Theil-Sen slope (the
 *    median of every pairwise slope), which one odd lesson cannot swing.
 *  - A comparison with the period before is shown only when both periods are at least "medium" confidence.
 *  - Children are compared with their own past. A class view is for the teacher only and never ranks children for
 *    a family.
 *
 * Pure: no imports.
 */

/** One child in one recorded lesson, as `speaking_journey_lessons` / `speaking_journey_for_student` return it. */
export interface JourneyRow {
  report_id: string;
  student_id?: string;
  class_id: string;
  session_id: string | null;
  session_date: string; // YYYY-MM-DD
  attended: boolean;
  confirmed_s: number | string;
  named_s: number | string;
  tapped_s: number | string;
  /** Lines heard on a Lark mic where the teacher had seated only this child (20261207090000; absent before it). */
  seat_s?: number | string | null;
  turns: number;
  words: number;
  distinct_words: number;
  questions: number;
  /** Lines that were a full English sentence (20261207150000; absent before it). */
  sentences?: number | null;
  longest_turn_s: number | string;
  other_lang_turns: number;
  /** Staff only (the table); the family function never sends it. */
  likely_s?: number | string | null;
  lesson_duration_s: number | string | null;
  lesson_child_s: number | string;
  lesson_attributed_s: number | string;
  lesson_groups: number;
  lesson_groups_answered: number;
}

export type Confidence = "high" | "medium" | "low" | "none";
export type Direction = "up" | "down" | "steady";
export type PeriodKey = "1w" | "4w" | "2m" | "3m" | "all" | "custom";

export interface Range { from: string; to: string }

export const PERIODS: { key: PeriodKey; label: string; vi: string }[] = [
  { key: "1w", label: "1 week", vi: "1 tuần" },
  { key: "4w", label: "4 weeks", vi: "4 tuần" },
  { key: "2m", label: "2 months", vi: "2 tháng" },
  { key: "3m", label: "3 months", vi: "3 tháng" },
  // Only where the page knows when the child joined (PeriodPicker's sinceJoining).
  { key: "all", label: "Since joining HEC", vi: "Từ khi vào HEC" },
  { key: "custom", label: "Custom", vi: "Tự chọn" },
];

/** The thresholds, in one place so the screens, the help text and the tests agree. */
export const RULES = {
  /** Coverage at or above this, over at least HIGH_MIN_LESSONS lessons: high confidence. */
  highCoverage: 0.6,
  highMinLessons: 4,
  /** Coverage at or above this, over at least 2 lessons: medium. Below it: low. */
  mediumCoverage: 0.3,
  trendMinLessons: 4,
  /** Words per turn and different words are shown only from this many turns in the period. */
  mluMinTurns: 10,
  /** A change smaller than this share of the median lesson (or under minChangeS seconds) is "steady". */
  steadyShare: 0.15,
  minChangeS: 10,
  /** A child present in at least this many well-covered lessons with nothing tied to them is listed for the teacher. */
  notHeardMinLessons: 2,
  maxDays: 400,
  /** The longest period the database serves (speaking_journey_for_student, learning_journey_evidence). */
  maxAllDays: 4000,
} as const;

const n = (v: unknown): number => {
  const x = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  return Number.isFinite(x) ? x : 0;
};

// ---------------------------------------------------------------- dates

const DAY = 86_400_000;
const toDate = (iso: string) => new Date(`${iso}T00:00:00Z`);
const toIso = (d: Date) => d.toISOString().slice(0, 10);
export const addDays = (iso: string, days: number) => toIso(new Date(toDate(iso).getTime() + days * DAY));
export const daysBetween = (a: string, b: string) => Math.round((toDate(b).getTime() - toDate(a).getTime()) / DAY);
export const isIsoDate = (v: unknown): v is string =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(toDate(v).getTime()) && toIso(toDate(v)) === v;

/** Months back from a date, clamped to the month's last day (31 Mar - 1 month = 28/29 Feb). */
function monthsBack(iso: string, months: number): string {
  const d = toDate(iso);
  const y = d.getUTCFullYear(), m = d.getUTCMonth() - months, day = d.getUTCDate();
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return toIso(new Date(Date.UTC(y, m, Math.min(day, last))));
}

/**
 * The period ending today (inclusive both ends). Custom: the dates given, if valid and in order, else 4 weeks.
 * "all": from custom.from (the day the child joined) to today, at most RULES.maxAllDays; without a valid day, 3 months.
 */
export function periodRange(key: PeriodKey, today: string, custom?: Partial<Range>): Range {
  switch (key) {
    case "all": {
      const from = custom?.from;
      if (!isIsoDate(from)) return periodRange("3m", today);
      const earliest = addDays(today, -RULES.maxAllDays);
      return { from: from > today ? today : from < earliest ? earliest : from, to: today };
    }
    case "1w": return { from: addDays(today, -6), to: today };
    case "4w": return { from: addDays(today, -27), to: today };
    case "2m": return { from: addDays(monthsBack(today, 2), 1), to: today };
    case "3m": return { from: addDays(monthsBack(today, 3), 1), to: today };
    case "custom": {
      const { from, to } = custom ?? {};
      if (isIsoDate(from) && isIsoDate(to) && from <= to && daysBetween(from, to) <= RULES.maxDays) return { from, to };
      return periodRange("4w", today);
    }
  }
}

/** The same number of days immediately before. */
export function previousRange(r: Range): Range {
  const len = daysBetween(r.from, r.to) + 1;
  return { from: addDays(r.from, -len), to: addDays(r.from, -1) };
}

export const inRange = (row: { session_date: string }, r: Range) => row.session_date >= r.from && row.session_date <= r.to;

/** Hanoi's date today (the school's day), as YYYY-MM-DD. */
export function hanoiToday(now: Date = new Date()): string {
  return toIso(new Date(now.getTime() + 7 * 3_600_000));
}

// ---------------------------------------------------------------- coverage and confidence

export interface Coverage {
  /** 0..1, or null when the lessons had no children's speech to tie. */
  share: number | null;
  childSeconds: number;
  attributedSeconds: number;
  lessons: number;
  groups: number;
  groupsAnswered: number;
}

/** Coverage over the distinct lessons of some rows (a lesson counted once, whichever child's row carries it). */
export function coverageOf(rows: JourneyRow[]): Coverage {
  const seen = new Map<string, JourneyRow>();
  for (const r of rows) if (!seen.has(r.report_id)) seen.set(r.report_id, r);
  let child = 0, attr = 0, groups = 0, answered = 0;
  for (const r of seen.values()) {
    child += n(r.lesson_child_s);
    attr += Math.min(n(r.lesson_attributed_s), n(r.lesson_child_s));
    groups += r.lesson_groups || 0;
    answered += r.lesson_groups_answered || 0;
  }
  return { share: child > 0 ? attr / child : null, childSeconds: child, attributedSeconds: attr, lessons: seen.size,
    groups, groupsAnswered: answered };
}

export function confidenceOf(share: number | null, lessons: number): Confidence {
  if (!lessons || share === null) return "none";
  if (share >= RULES.highCoverage && lessons >= RULES.highMinLessons) return "high";
  if (share >= RULES.mediumCoverage && lessons >= 2) return "medium";
  return "low";
}

export const CONFIDENCE_WORDS: Record<Confidence, { label: string; vi: string; meaning: string }> = {
  high: { label: "High confidence", vi: "Độ tin cậy cao",
    meaning: "Most of the children's speech in these lessons was tied to a child, over enough lessons to show a pattern." },
  medium: { label: "Medium confidence", vi: "Độ tin cậy trung bình",
    meaning: "Part of the children's speech was tied to a child. The figures are a floor: the child may have said more." },
  low: { label: "Low confidence", vi: "Độ tin cậy thấp",
    meaning: "Little of the children's speech was tied to any child yet. Read these figures as \"at least\", not as how much the child spoke." },
  none: { label: "Not measured yet", vi: "Chưa đo được",
    meaning: "No recorded lesson in this period had children's speech tied to anyone." },
};

// ---------------------------------------------------------------- one child

export interface LessonPoint {
  date: string;
  reportId: string;
  classId: string;
  attended: boolean;
  seconds: number;
  named: number;
  tapped: number;
  seat: number;
  turns: number;
  words: number;
  questions: number;
  sentences: number;
  likely: number;
  /** This lesson's coverage, 0..1 or null. */
  coverage: number | null;
}

export interface Summary {
  lessonsObserved: number;
  lessonsHeard: number;
  seconds: number;
  namedSeconds: number;
  tappedSeconds: number;
  seatSeconds: number;
  turns: number;
  words: number;
  questions: number;
  sentences: number;
  otherLangTurns: number;
  longestTurn: number;
  likelySeconds: number;
  secondsPerLesson: number | null;
  turnsPerLesson: number | null;
  questionsPerLesson: number | null;
  /** Words per turn (MLU-w); null under RULES.mluMinTurns turns. */
  wordsPerTurn: number | null;
  /** Mean different words a lesson heard in; null under RULES.mluMinTurns turns. */
  distinctPerLesson: number | null;
  /** Share of turns written in English; null with no turns. Undercounts other languages (transcriber set to English). */
  englishShare: number | null;
  coverage: Coverage;
  confidence: Confidence;
  points: LessonPoint[];
}

/** One child's rows (any period) summed. Rows of another child are the caller's mistake: pass one child's rows. */
export function summarize(rows: JourneyRow[]): Summary {
  const sorted = [...rows].sort((a, b) => a.session_date.localeCompare(b.session_date) || a.report_id.localeCompare(b.report_id));
  const points: LessonPoint[] = sorted.map((r) => ({
    date: r.session_date, reportId: r.report_id, classId: r.class_id, attended: r.attended,
    seconds: n(r.confirmed_s), named: n(r.named_s), tapped: n(r.tapped_s), seat: n(r.seat_s), turns: r.turns || 0, words: r.words || 0,
    questions: r.questions || 0, sentences: n(r.sentences), likely: n(r.likely_s),
    coverage: n(r.lesson_child_s) > 0 ? Math.min(1, n(r.lesson_attributed_s) / n(r.lesson_child_s)) : null,
  }));
  const observed = points.filter((p) => p.attended || p.seconds > 0);
  const sum = (f: (p: LessonPoint) => number) => points.reduce((a, p) => a + f(p), 0);
  const seconds = sum((p) => p.seconds), turns = sum((p) => p.turns), words = sum((p) => p.words);
  const otherLang = rows.reduce((a, r) => a + (r.other_lang_turns || 0), 0);
  const heard = points.filter((p) => p.turns > 0);
  const distinct = rows.filter((r) => (r.turns || 0) > 0).reduce((a, r) => a + (r.distinct_words || 0), 0);
  const coverage = coverageOf(rows.filter((r) => r.attended || n(r.confirmed_s) > 0));
  const per = (x: number) => (observed.length ? x / observed.length : null);
  return {
    lessonsObserved: observed.length,
    lessonsHeard: heard.length,
    seconds, namedSeconds: sum((p) => p.named), tappedSeconds: sum((p) => p.tapped), seatSeconds: sum((p) => p.seat),
    turns, words, questions: sum((p) => p.questions), sentences: sum((p) => p.sentences), otherLangTurns: otherLang,
    longestTurn: rows.reduce((a, r) => Math.max(a, n(r.longest_turn_s)), 0),
    likelySeconds: sum((p) => p.likely),
    secondsPerLesson: per(seconds), turnsPerLesson: per(turns), questionsPerLesson: per(sum((p) => p.questions)),
    wordsPerTurn: turns >= RULES.mluMinTurns ? words / turns : null,
    distinctPerLesson: turns >= RULES.mluMinTurns && heard.length ? distinct / heard.length : null,
    englishShare: turns ? (turns - otherLang) / turns : null,
    coverage,
    confidence: confidenceOf(coverage.share, coverage.lessons),
    points,
  };
}

// ---------------------------------------------------------------- trend and comparison

const median = (xs: number[]): number => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b), m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** Theil-Sen slope of y over x (median of pairwise slopes). null under 2 distinct x. */
export function theilSen(xs: number[], ys: number[]): number | null {
  const slopes: number[] = [];
  for (let i = 0; i < xs.length; i++) for (let j = i + 1; j < xs.length; j++) {
    if (xs[j] !== xs[i]) slopes.push((ys[j] - ys[i]) / (xs[j] - xs[i]));
  }
  return slopes.length ? median(slopes) : null;
}

export interface Trend {
  direction: Direction;
  /** Seconds a lesson, change across the period by the fitted line. */
  change: number;
  lessons: number;
}

/** The trend of talk time per observed lesson across the period, or null when there is not enough to say. */
export function trendOf(s: Summary): Trend | null {
  const obs = s.points.filter((p) => p.attended || p.seconds > 0);
  if (obs.length < RULES.trendMinLessons || s.confidence === "low" || s.confidence === "none") return null;
  const x0 = toDate(obs[0].date).getTime();
  const xs = obs.map((p) => (toDate(p.date).getTime() - x0) / DAY), ys = obs.map((p) => p.seconds);
  const slope = theilSen(xs, ys);
  if (slope === null) return null;
  const change = slope * (xs[xs.length - 1] - xs[0]);
  const floor = Math.max(RULES.minChangeS, RULES.steadyShare * median(ys));
  return { direction: Math.abs(change) < floor ? "steady" : change > 0 ? "up" : "down", change, lessons: obs.length };
}

export interface Comparison { direction: Direction; before: number; now: number }

/** Talk time per observed lesson, this period against the one before; null unless both are at least medium. */
export function compare(now: Summary, before: Summary): Comparison | null {
  const ok = (c: Confidence) => c === "high" || c === "medium";
  if (!ok(now.confidence) || !ok(before.confidence) || now.secondsPerLesson === null || before.secondsPerLesson === null) return null;
  const d = now.secondsPerLesson - before.secondsPerLesson;
  const floor = Math.max(RULES.minChangeS, RULES.steadyShare * before.secondsPerLesson);
  return { direction: Math.abs(d) < floor ? "steady" : d > 0 ? "up" : "down", before: before.secondsPerLesson, now: now.secondsPerLesson };
}

// ---------------------------------------------------------------- a class (teacher only)

export interface ClassChild {
  studentId: string;
  now: Summary;
  before: Summary;
  trend: Trend | null;
  comparison: Comparison | null;
  /** Present in RULES.notHeardMinLessons+ lessons of at least medium coverage, with nothing tied to them. */
  notHeardYet: boolean;
}

export interface ClassView {
  children: ClassChild[];
  coverage: Coverage;
  confidence: Confidence;
  /** Share of all confirmed talk time held by the most-heard quarter of the children (rounded up). null with < 4 children or no talk. */
  topQuarterShare: number | null;
  medianSecondsPerLesson: number | null;
}

/** Every child of a set of rows (one class, or several), this period and the one before. */
export function classView(rows: JourneyRow[], range: Range): ClassView {
  const prev = previousRange(range);
  const by = new Map<string, JourneyRow[]>();
  for (const r of rows) {
    if (!r.student_id) continue;
    if (!by.has(r.student_id)) by.set(r.student_id, []);
    by.get(r.student_id)!.push(r);
  }
  const children: ClassChild[] = [];
  for (const [sid, rs] of by) {
    const nowRows = rs.filter((r) => inRange(r, range));
    if (!nowRows.length) continue;
    const now = summarize(nowRows), before = summarize(rs.filter((r) => inRange(r, prev)));
    const wellCovered = now.points.filter((p) => p.attended && p.coverage !== null && p.coverage >= RULES.mediumCoverage);
    children.push({
      studentId: sid, now, before, trend: trendOf(now), comparison: compare(now, before),
      notHeardYet: wellCovered.length >= RULES.notHeardMinLessons && wellCovered.every((p) => p.seconds === 0),
    });
  }
  const nowAll = rows.filter((r) => inRange(r, range));
  const coverage = coverageOf(nowAll);
  const totals = children.map((c) => c.now.seconds).sort((a, b) => b - a);
  const total = totals.reduce((a, b) => a + b, 0);
  const q = Math.ceil(children.length / 4);
  const perLesson = children.map((c) => c.now.secondsPerLesson).filter((v): v is number => v !== null);
  return {
    children,
    coverage,
    confidence: confidenceOf(coverage.share, coverage.lessons),
    topQuarterShare: children.length >= 4 && total > 0 ? totals.slice(0, q).reduce((a, b) => a + b, 0) / total : null,
    medianSecondsPerLesson: perLesson.length ? median(perLesson) : null,
  };
}

// ---------------------------------------------------------------- words

/** "2 min 05 s", "45 s", "1 h 02 min". */
export function talkTime(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds)) return "-";
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s} s`;
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  if (h) return `${h} h ${String(m).padStart(2, "0")} min`;
  return `${m} min ${String(r).padStart(2, "0")} s`;
}

export const pct = (share: number | null): string => (share === null ? "-" : `${Math.round(share * 100)} %`);
export const one = (v: number | null): string => (v === null ? "-" : (Math.round(v * 10) / 10).toLocaleString("en-US"));

export const DIRECTION_WORDS: Record<Direction, { label: string; vi: string }> = {
  up: { label: "Speaking more", vi: "Nói nhiều hơn" },
  down: { label: "Speaking less", vi: "Nói ít hơn" },
  steady: { label: "About the same", vi: "Gần như không đổi" },
};

/** The sentence under a trend, true to the numbers. */
export function trendSentence(t: Trend | null): string {
  if (!t) return `Not enough to show a trend yet (needs ${RULES.trendMinLessons} recorded lessons with more of the speech tied to children).`;
  const by = talkTime(Math.abs(t.change));
  return t.direction === "steady"
    ? `About the same across ${t.lessons} lessons.`
    : `Talk time a lesson ${t.direction === "up" ? "rose" : "fell"} by about ${by} from the first to the last of ${t.lessons} lessons.`;
}

export const HOW_COUNTED = [
  "Only speech verified to the child counts: a voice group the teacher named or a \"Who's speaking\" tap. Unverified speech at a child's mic is kept apart for staff only.",
  "A mic shared by two children counts for neither of them. Lines the teacher marked as their own or as several voices never count.",
  "The voice engine's own guesses are never added. Staff see them apart, marked as guesses.",
  "Voice-card reading (setting up a voiceprint) and lines that may not be speech are left out.",
  "Coverage is how much of the children's speech in those lessons was tied to any child. Low coverage means the figures are a floor.",
  "Averages are per recorded lesson the child attended or was heard in, so an absence never reads as a quiet child.",
  "English share counts only lines the transcriber wrote with Vietnamese letters. It is set to English, so other languages are undercounted.",
  "Numbers are kept after a lesson's report is deleted (30 days), so a longer period can be shown. No words, audio or transcript are kept.",
] as const;
