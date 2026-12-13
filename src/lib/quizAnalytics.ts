/**
 * Phase 3 Review Quiz Analytics (docs/ENGINEERING_BACKLOG.md items 3.2 & 3.5):
 *   - 3.2 Track each child's misconceptions (error type per wrong answer on review quizzes)
 *   - 3.5 Compare scores on items asked again 2–4 weeks later (delayed retention)
 *
 * Pure module (no React / Supabase runtime imports) so unit tests exercise every rule directly.
 */
import { normaliseAnswer, type QuizKind, type QuizQuestion, type QuizQuestionResult } from "./lessonQuiz";

/* ------------------------------------------- 3.2 Misconception / Error-Type Classifier */

export type QuizErrorType =
  | "blank"
  | "spelling"
  | "word_order"
  | "grammar_form"
  | "vocabulary_meaning"
  | "writing_criteria";

export const ERROR_TYPE_LABEL: Record<QuizErrorType, { label: string; tip: string }> = {
  blank: { label: "Left blank", tip: "Needed a prompt or sentence starter before answering." },
  spelling: { label: "Spelling slip", tip: "Knew the right word but missed 1–2 letters." },
  word_order: { label: "Word order", tip: "Used the right words in the wrong English order." },
  grammar_form: { label: "Grammar form", tip: "Verb tense, plural -s, article, or sentence structure." },
  vocabulary_meaning: { label: "Word meaning", tip: "Picked or wrote a different word or distractor." },
  writing_criteria: { label: "Paragraph criteria", tip: "Short on length or missed a target writing check." },
};

const GRAMMAR_KINDS = new Set<QuizKind>(["fix", "transform", "combine", "gap"]);
const VOCAB_KINDS = new Set<QuizKind>(["choice", "listen", "match", "say", "copy", "trace"]);

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp = Array.from({ length: m + 1 }, (_, i) => i);
  for (let j = 1; j <= n; j++) {
    let prev = dp[0];
    dp[0] = j;
    for (let i = 1; i <= m; i++) {
      const tmp = dp[i];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i] = Math.min(dp[i] + 1, dp[i - 1] + 1, prev + cost);
      prev = tmp;
    }
  }
  return dp[m];
}

function sameWordsDifferentOrder(a: string, b: string): boolean {
  const wa = a.split(/\s+/).filter(Boolean);
  const wb = b.split(/\s+/).filter(Boolean);
  if (wa.length < 2 || wa.length !== wb.length) return false;
  if (wa.join(" ") === wb.join(" ")) return false;
  return wa.slice().sort().join(" ") === wb.slice().sort().join(" ");
}

const GRAMMAR_FAMILIES: readonly (readonly string[])[] = [
  ["is", "are", "am", "was", "were", "be", "been"],
  ["has", "have", "had"],
  ["do", "does", "did", "don't", "doesn't", "didn't"],
  ["go", "goes", "went", "gone", "going"],
  ["see", "sees", "saw", "seen", "seeing"],
  ["eat", "eats", "ate", "eaten", "eating"],
  ["a", "an", "the"],
  ["in", "on", "at", "under", "between", "behind"],
  ["he", "she", "it", "they", "we", "him", "her", "them"],
  ["my", "your", "his", "her", "their", "our"],
  ["can", "can't", "could", "couldn't", "must", "mustn't"],
];

function isGrammarMorphPair(a: string, b: string): boolean {
  if (!a || !b) return false;
  if (GRAMMAR_FAMILIES.some((fam) => fam.includes(a) && fam.includes(b))) return true;
  // Same stem with -s / -es / -ed / -ing / -er / -est suffix difference
  const stem = (w: string) => w.replace(/(ies|ied|ing|ers|est|es|ed|er|s)$/i, "");
  const sa = stem(a);
  const sb = stem(b);
  if (sa.length >= 3 && sa === sb && a !== b) return true;
  return false;
}

/**
 * Deterministically classify the error type of a missed review-quiz answer.
 * Returns null when the answer is correct.
 */
export function classifyQuizError(
  question: Pick<QuizQuestion, "kind" | "prompt" | "options">,
  result: Pick<QuizQuestionResult, "correct" | "your_answer" | "answer" | "checks">,
): QuizErrorType | null {
  if (result.correct) return null;
  const mine = normaliseAnswer(result.your_answer);
  const want = normaliseAnswer(result.answer);

  if (!mine) return "blank";
  if (question.kind === "write") return "writing_criteria";
  if (question.kind === "order" || sameWordsDifferentOrder(mine, want)) return "word_order";

  // Check if mine and want share most words in a sentence (grammar form slip vs meaning)
  const mineWords = mine.split(" ");
  const wantWords = want.split(" ");
  if (mineWords.length === 1 && wantWords.length === 1) {
    if (isGrammarMorphPair(mine, want)) return "grammar_form";
    const dist = levenshtein(mine, want);
    const maxLen = Math.max(mine.length, want.length);
    // Close orthographic match on typed answers -> spelling slip
    if (question.kind !== "choice" && question.kind !== "listen" && question.kind !== "match" && dist <= 2 && maxLen >= 4 && dist / maxLen <= 0.35) {
      return "spelling";
    }
    if (GRAMMAR_KINDS.has(question.kind)) return "grammar_form";
    return "vocabulary_meaning";
  }

  // Multi-word sentence answers
  const shared = mineWords.filter((w) => wantWords.includes(w)).length;
  const overlap = shared / Math.max(1, Math.max(mineWords.length, wantWords.length));
  if (overlap >= 0.5) {
    const dist = levenshtein(mine, want);
    if (dist <= 2 && mineWords.length === wantWords.length) return "spelling";
    return "grammar_form";
  }
  if (GRAMMAR_KINDS.has(question.kind)) return "grammar_form";
  if (VOCAB_KINDS.has(question.kind)) return "vocabulary_meaning";
  return "grammar_form";
}

export interface QuizMetaRecord {
  homeworkId: string;
  lessonDate: string;
  title?: string;
  questions: (QuizQuestion & { answer?: string; spaced_from?: string | null })[];
}

export interface QuizSubmissionRecord {
  homeworkId: string;
  studentId: string;
  submittedAt: string;
  results: QuizQuestionResult[];
}

export interface StudentMisconceptionRow {
  studentId: string;
  name: string;
  answered: number;
  wrong: number;
  byType: Partial<Record<QuizErrorType, number>>;
  topType: QuizErrorType | null;
  examples: { prompt: string; yourAnswer: string; rightAnswer: string; errorType: QuizErrorType }[];
}

export interface MisconceptionSummary {
  totalWrong: number;
  byType: { type: QuizErrorType; count: number; share: number }[];
  students: StudentMisconceptionRow[];
}

/**
 * Aggregate quiz misconceptions by error type across the class and per child (A to Z, never ranked).
 */
export function buildMisconceptionSummary(
  students: readonly { id: string; name: string }[],
  quizzes: readonly QuizMetaRecord[],
  submissions: readonly QuizSubmissionRecord[],
): MisconceptionSummary {
  const quizByHw = new Map(quizzes.map((q) => [q.homeworkId, q]));
  const classCounts = new Map<QuizErrorType, number>();
  const byStudent = new Map<string, StudentMisconceptionRow>();

  for (const s of students) {
    byStudent.set(s.id, {
      studentId: s.id,
      name: s.name,
      answered: 0,
      wrong: 0,
      byType: {},
      topType: null,
      examples: [],
    });
  }

  let totalWrong = 0;
  for (const sub of submissions) {
    const qz = quizByHw.get(sub.homeworkId);
    if (!qz) continue;
    const qMap = new Map(qz.questions.map((q) => [q.id, q]));
    const row = byStudent.get(sub.studentId);

    for (const res of sub.results) {
      if (row) row.answered++;
      if (res.correct) continue;
      const q = qMap.get(res.id);
      if (!q) continue;
      const errType = classifyQuizError(q, res);
      if (!errType) continue;
      totalWrong++;
      classCounts.set(errType, (classCounts.get(errType) ?? 0) + 1);
      if (row) {
        row.wrong++;
        row.byType[errType] = (row.byType[errType] ?? 0) + 1;
        if (row.examples.length < 6) {
          row.examples.push({
            prompt: q.prompt,
            yourAnswer: res.your_answer ?? "(blank)",
            rightAnswer: res.answer,
            errorType: errType,
          });
        }
      }
    }
  }

  const studentRows = [...byStudent.values()]
    .map((r) => {
      const top = (Object.entries(r.byType) as [QuizErrorType, number][]).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
      return { ...r, topType: top };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  const byType = [...classCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([type, count]) => ({ type, count, share: totalWrong > 0 ? count / totalWrong : 0 }));

  return { totalWrong, byType, students: studentRows };
}

/* ------------------------------------------- 3.5 Spaced-Recall Quiz Comparison (2–4 Weeks) */

export interface SpacedQuizRetentionReport {
  initialCount: number;
  initialRate: number | null;
  delayedCount: number;
  delayedRate: number | null;
  /** delayedRate - initialRate in percentage points (e.g. -0.06 = -6%) */
  delta: number | null;
  ready: boolean;
  summaryLine: string;
}

const DAY_MS = 86_400_000;

/** Canonical concept key so a quiz item repeated 2–4 weeks later matches its original encounter. */
export function quizConceptKey(q: Pick<QuizQuestion, "kind" | "prompt"> & { answer?: string }): string {
  const ans = normaliseAnswer(q.answer ?? "");
  if (ans.length >= 2) return `${q.kind}|${ans}`;
  return `${q.kind}|${normaliseAnswer(q.prompt).slice(0, 60)}`;
}

/**
 * Compare accuracy on quiz items asked for the first time vs items asked again 14–28 days (2–4 weeks) later.
 */
export function buildQuizSpacedRetention(
  quizzes: readonly QuizMetaRecord[],
  submissions: readonly QuizSubmissionRecord[],
): SpacedQuizRetentionReport {
  const quizByHw = new Map(quizzes.map((q) => [q.homeworkId, q]));
  type Attempt = { studentId: string; concept: string; at: number; correct: boolean; forcedDelayed: boolean };
  const attempts: Attempt[] = [];

  for (const sub of submissions) {
    const qz = quizByHw.get(sub.homeworkId);
    if (!qz) continue;
    const at = Date.parse(sub.submittedAt || `${qz.lessonDate}T00:00:00Z`);
    if (!Number.isFinite(at)) continue;
    const qMap = new Map(qz.questions.map((q) => [q.id, q]));
    for (const res of sub.results) {
      const q = qMap.get(res.id);
      if (!q) continue;
      attempts.push({
        studentId: sub.studentId,
        concept: quizConceptKey({ ...q, answer: res.answer || q.answer }),
        at,
        correct: !!res.correct,
        forcedDelayed: !!q.spaced_from,
      });
    }
  }

  attempts.sort((a, b) => a.at - b.at);
  const firstSeen = new Map<string, number>();
  let initialOk = 0;
  let initialTotal = 0;
  let delayedOk = 0;
  let delayedTotal = 0;

  for (const a of attempts) {
    const key = `${a.studentId}|${a.concept}`;
    const prev = firstSeen.get(key);
    if (prev == null) {
      firstSeen.set(key, a.at);
      if (a.forcedDelayed) {
        delayedTotal++;
        if (a.correct) delayedOk++;
      } else {
        initialTotal++;
        if (a.correct) initialOk++;
      }
      continue;
    }
    const gapDays = (a.at - prev) / DAY_MS;
    if (a.forcedDelayed || (gapDays >= 14 && gapDays <= 35)) {
      delayedTotal++;
      if (a.correct) delayedOk++;
    }
  }

  const initialRate = initialTotal > 0 ? initialOk / initialTotal : null;
  const delayedRate = delayedTotal > 0 ? delayedOk / delayedTotal : null;
  const ready = initialTotal >= 3 && delayedTotal >= 3;
  const delta = initialRate != null && delayedRate != null ? delayedRate - initialRate : null;

  let summaryLine = "Waiting for quiz items repeated 2–4 weeks later to measure delayed retention.";
  if (ready && initialRate != null && delayedRate != null && delta != null) {
    const iPct = Math.round(initialRate * 100);
    const dPct = Math.round(delayedRate * 100);
    const diff = Math.round(delta * 100);
    const sign = diff >= 0 ? `+${diff}%` : `${diff}%`;
    summaryLine = `First-time items: ${iPct}% (${initialTotal}) vs. 2–4 week delayed recall: ${dPct}% (${delayedTotal}, ${sign}).`;
  }

  return { initialCount: initialTotal, initialRate, delayedCount: delayedTotal, delayedRate, delta, ready, summaryLine };
}
