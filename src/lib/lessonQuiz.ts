/**
 * The lesson review quiz (stage C of lesson reports): pure helpers for the
 * child's player and the teacher's read-only view. The DATABASE marks
 * (`submit_lesson_review`); nothing here decides a score. `normaliseAnswer`
 * mirrors the SQL rule only so the player can tell a child "you've written
 * something" and so the rule is tested in one place.
 */
/**
 * choice / gap / order recognise; fix / transform / combine make the child write a whole sentence; write is a
 * short guided paragraph marked against its checks (20261209160000; owner, 9 Dec 2026: grill grammar and writing).
 */
export type QuizKind = "choice" | "gap" | "order" | "fix" | "transform" | "combine" | "write" | "listen" | "match" | "trace" | "copy" | "say";
export const SENTENCE_KINDS: QuizKind[] = ["fix", "transform", "combine"];
/**
 * The kinds for children who cannot read or write yet (20261211220000; owner's research review, 11 Dec 2026): listen
 * (hear a word, choose its picture or, with show "word", the written word), match (pictures to words), trace, copy
 * and say (answered aloud to the adult beside the child). Trace and say count once done; the adult is the judge.
 */
export const FLOOR_KINDS: QuizKind[] = ["listen", "match", "trace", "copy", "say"];
/** What the player sends for a traced word or a said answer (the database only asks that something was sent). */
export const DONE = "done";

export interface QuizCheckLabel { label: string; label_vi?: string | null }

export interface QuizQuestion {
  id: string;
  kind: QuizKind;
  prompt: string;
  prompt_vi?: string | null;
  options?: string[] | null;
  /** transform: the words the answer starts with. */
  start?: string | null;
  /** write: sentence starters, the length asked for and what the paragraph must use. */
  frames?: string[] | null;
  min_words?: number | null;
  min_sentences?: number | null;
  checks?: QuizCheckLabel[] | null;
  /** listen: the words said aloud, and whether the choices are pictures or written words. */
  heard?: string | null;
  show?: "picture" | "word" | null;
  /** match: the words whose pictures are shown, in the pictures' order (options holds the same words, shuffled). */
  pictures?: string[] | null;
  /** trace, copy: the word in front of the child. */
  word?: string | null;
  /** say: the word whose photo is shown with the question. */
  picture?: string | null;
}

export interface QuizQuestionResult {
  id: string;
  correct: boolean;
  your_answer: string | null;
  answer: string;
  explain?: string | null;
  explain_vi?: string | null;
  /** write only: what the database counted and each check, passed or not. */
  words?: number;
  sentences?: number;
  min_words?: number;
  min_sentences?: number;
  checks?: (QuizCheckLabel & { ok: boolean })[];
}

/** What each kind asks of the child, English and Vietnamese, shown above the question. */
export const KIND_HINT: Record<QuizKind, { en: string; vi: string } | null> = {
  choice: null, gap: null, order: null,
  fix: { en: "Find the mistake. Write the whole sentence again, correctly.", vi: "Tìm lỗi sai. Viết lại cả câu cho đúng." },
  transform: { en: "Rewrite the sentence. Start with the words given.", vi: "Viết lại câu, bắt đầu bằng các từ cho sẵn." },
  combine: { en: "Join the sentences into one sentence.", vi: "Nối các câu thành một câu." },
  write: { en: "Write your sentences. Use the sentence starters to help you.", vi: "Viết các câu của con. Dùng các câu mở đầu để giúp con." },
  // For the adult beside a small child (or a Grade 2 listening / home-activity step).
  listen: { en: "Tap the speaker and listen. Then tap the right one.", vi: "Bấm loa để nghe, rồi chọn đáp án đúng." },
  match: { en: "Tap a word to hear it, then tap its picture.", vi: "Bấm vào từ để nghe, rồi bấm vào hình của từ đó." },
  trace: { en: "Trace over the word with a finger.", vi: "Dùng ngón tay tô theo chữ." },
  copy: { en: "Look at the word and copy it.", vi: "Nhìn từ mẫu và chép lại." },
  say: { en: "Ask or do this together. Your child says the answer aloud, then you tap the button.", vi: "Phụ huynh hỏi hoặc cùng con thực hiện. Con nói thành tiếng, rồi phụ huynh bấm nút." },
};

export interface QuizSubmission {
  score: number;
  total: number;
  points_awarded: number;
  attempts: number;
  results: QuizQuestionResult[];
  can_retake: boolean;
}

export interface LessonQuiz {
  homework_id: string;
  title: string;
  due_date: string | null;
  points: number;
  questions: QuizQuestion[];
  submission: QuizSubmission | null;
}

/** The answers the player holds: choice/gap a string, order the tapped pieces in order. */
export type QuizAnswer = string | string[];
export type QuizAnswers = Record<string, QuizAnswer>;

/** Trimmed, case-folded, inner spaces collapsed, trailing . ! ? dropped (the SQL rule). */
export function normaliseAnswer(text: string | null | undefined): string {
  return String(text ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/[.!?]+$/, "")
    .trim();
}

/** What the child has written or tapped, as one string (pieces joined by one space). */
export function answerText(a: QuizAnswer | undefined): string {
  if (Array.isArray(a)) return a.join(" ");
  return a ?? "";
}

export function isAnswered(q: QuizQuestion, a: QuizAnswer | undefined): boolean {
  if (q.kind === "match") return Array.isArray(a) && a.length === (q.pictures?.length ?? 0) && a.length > 0 && a.every((x) => !!x);
  if (q.kind === "order") return Array.isArray(a) && a.length === (q.options?.length ?? 0) && a.length > 0;
  const text = normaliseAnswer(answerText(a));
  // A transform's start words alone are not an answer.
  if (q.kind === "transform" && q.start) return text !== "" && text !== normaliseAnswer(q.start);
  return text !== "";
}

/** Words in a piece of writing, roughly as the database counts them (for the live counter only). */
export function wordCount(text: string | null | undefined): number {
  return String(text ?? "").replace(/[^\p{L}\p{N}'\u2019\s]+/gu, " ").split(/\s+/).filter(Boolean).length;
}

/** Sentences: pieces between . ! ? with at least two letters (the database's rule; the counter only). */
export function sentenceCount(text: string | null | undefined): number {
  return String(text ?? "").split(/[.!?\u2026]+/).filter((p) => /[A-Za-z].*[A-Za-z]/.test(p)).length;
}

/** The starting text for a written answer: a transform starts with its given words. */
export function startText(q: QuizQuestion): string {
  return q.kind === "transform" && q.start ? `${q.start.trim()} ` : "";
}

/** For "Copy the sentence, then fix it": take only the sentence after ":" when a story prompt precedes it. */
export function fixCopyText(prompt: string): string {
  const k = prompt.lastIndexOf(":");
  const after = k >= 0 ? prompt.slice(k + 1).trim() : "";
  return after.split(/\s+/).filter(Boolean).length >= 2 ? after : prompt;
}

/** Move a tapped piece (by its index in the shuffled options) in or out of the sentence being built. */
export function toggleOrderPiece(picked: number[], index: number): number[] {
  return picked.includes(index) ? picked.filter((i) => i !== index) : [...picked, index];
}

export function piecesFor(q: QuizQuestion, picked: number[]): string[] {
  return picked.map((i) => (q.options ?? [])[i]).filter((p) => p !== undefined);
}

export function unansweredCount(questions: QuizQuestion[], answers: QuizAnswers): number {
  return questions.filter((q) => !isAnswered(q, answers[q.id])).length;
}

/** What is sent: only the questions the child answered (a blank is simply wrong in SQL). */
export function answersPayload(questions: QuizQuestion[], answers: QuizAnswers): QuizAnswers {
  const out: QuizAnswers = {};
  for (const q of questions) if (isAnswered(q, answers[q.id])) out[q.id] = answers[q.id];
  return out;
}

export type ResultTone = "perfect" | "good" | "keep-going";

/** The headline a child sees, English first with Vietnamese under it. */
export function resultHeadline(score: number, total: number): { tone: ResultTone; en: string; vi: string; stars: number } {
  const ratio = total > 0 ? score / total : 0;
  if (ratio >= 1) return { tone: "perfect", en: "Perfect! Every answer right!", vi: "Tuyệt vời! Em đúng hết rồi!", stars: 3 };
  if (ratio >= 0.6) return { tone: "good", en: "Great job!", vi: "Giỏi lắm!", stars: 2 };
  return { tone: "keep-going", en: "Good try! Look at the answers and try again.", vi: "Cố gắng lắm! Xem đáp án rồi thử lại nhé.", stars: 1 };
}

/** "7/8" -> 7 of 8, for the teacher's list; null when it is not a quiz grade. */
export function parseQuizGrade(grade: string | null | undefined): { score: number; total: number } | null {
  const m = /^(\d+)\/(\d+)$/.exec(String(grade ?? "").trim());
  return m ? { score: Number(m[1]), total: Number(m[2]) } : null;
}

/**
 * A match being built: `picked[i]` is the index (in the shuffled options) of the word under picture i, or -1.
 * Putting a word that is already under another picture moves it; putting it where it is takes it back.
 */
export function placeMatch(picked: number[], pictures: number, picture: number, option: number): number[] {
  const next = Array.from({ length: pictures }, (_, i) => picked[i] ?? -1);
  const was = next[picture];
  for (let i = 0; i < next.length; i++) if (next[i] === option) next[i] = -1;
  next[picture] = was === option ? -1 : option;
  return next;
}

/** The words under the pictures, in the pictures' order ("" where none yet): what is sent for a match. */
export function matchPieces(q: QuizQuestion, picked: number[]): string[] {
  return Array.from({ length: q.pictures?.length ?? 0 }, (_, i) => (q.options ?? [])[picked[i] ?? -1] ?? "");
}

/** What the result shows as the child's own answer; null when there is nothing worth showing (a traced or said one). */
export function shownAnswer(kind: QuizKind, yours: string | null | undefined): string | null {
  if (kind === "trace" || kind === "say") return null;
  return yours || "(nothing)";
}
