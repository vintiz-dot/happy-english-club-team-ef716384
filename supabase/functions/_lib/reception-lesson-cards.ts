/**
 * Reception TV, lesson highlights at pick-up (owner, 1 Dec 2026;
 * docs/LESSON_HIGHLIGHTS_BUILD.md, WP3).
 *
 * Turns the rows reception-feed read (plain data, already fetched by the
 * service role) into the optional fields each of today's lessons carries to
 * the screen:
 *
 *   recap    A  "Today we learned": the lesson name, up to 5 new words, the
 *               grammar point and a line to ask the child. No child's data.
 *   cards    B  star sentences: an APPROVED card of a child still in the
 *               class and not opted out. Name, photo, the child's own words,
 *               the Vietnamese line, the tag. Never an id, never `why`.
 *   numbers  C  the run's class-level figures, only while a card is shown.
 *   stars    D  each child's NET points for this lesson (deductions and
 *               corrections included; listed only above 0), labelled by the
 *               kind of award. Never the free-text notes, never a skill score.
 *   last     the class's most recent EARLIER lesson's approved cards, for
 *               the next drop-off ("Last lesson in X").
 *
 * Rules kept here, independently of the database's own checks:
 *   - only status = 'approved' and show_until >= today (Hanoi) is ever sent;
 *   - a child whose family said no to the reception screen
 *     (`students.reception_video_opt_out`) is dropped, and when that cannot
 *     be told (`optedOut` null) every child is dropped;
 *   - a child no longer enrolled in the class today is dropped;
 *   - nothing leaves this module that names an id, a score, a family, money,
 *     contact details, `why` or an award's notes.
 *
 * Pure and imports nothing. Tested by reception-lesson-cards.test.mjs.
 */

export type SessionRow = { id: string; class_id: string; date: string; start_time: string };
export type Kid = { name: string; photo: string | null };
export type CardRow = {
  session_id: string; class_id: string; student_id: string;
  quote_en: string | null; quote_vi?: string | null; tag: string; tag_word?: string | null;
  status: string; show_until: string | null;
  // Anything else on the row (why, source, timings, ids) is ignored and never copied.
  [extra: string]: unknown;
};
export type RunRow = { session_id: string; status: string; stats?: unknown };
export type PlanLesson = {
  lesson?: string | null; unit_from?: number | null; unit_to?: number | null;
  vocabulary?: string[] | null; words_in_context?: string[] | null;
  grammar?: string | null; big_question?: string | null;
};
export type PlanRow = { session_id: string; position?: number | null; lesson: PlanLesson | PlanLesson[] | null };
export type PointRow = { session_id: string; student_id: string; points: number; type?: string | null };

export type PublicCard = { name: string; photo: string | null; quote_en: string; quote_vi: string | null; tag: string; tag_word: string | null };
export type Recap = { lesson: string; words: string[]; grammar: string | null; ask_en: string | null; ask_vi: string | null };
export type Numbers = { children_spoke: number; english_lines: number; words_count: number; words: string[] };
export type StarKid = { name: string; photo: string | null; points: number; skills: { en: string; vi: string }[] };
export type LessonFields = {
  recap?: Recap;
  cards?: PublicCard[];
  numbers?: Numbers;
  stars?: StarKid[];
  last?: { lesson_date: string; cards: PublicCard[] };
};

export type LessonCardsInput = {
  today: string; // YYYY-MM-DD, Hanoi
  sessions: SessionRow[]; // today's lessons the feed shows (not cancelled)
  /** class -> children enrolled in it today (active children only) */
  roster: Map<string, Set<string>>;
  kids: Map<string, Kid>;
  /** children whose family said no; null = could not be read: show no child */
  optedOut: Set<string> | null;
  cards: CardRow[];
  /** date and start of the sessions the cards belong to, when they are not today's */
  otherSessions?: SessionRow[];
  runs?: RunRow[];
  plans?: PlanRow[];
  /** every point row of today's lessons, deductions included */
  points?: PointRow[];
};

export const MAX_CARDS = 12;
export const MAX_WORDS = 5;
export const MAX_STARS = 16;
const TAGS = new Set(["target_word", "full_sentence", "question", "own_idea", "long_answer", "teacher_star"]);

// A child is called by the given name, the LAST word of a Vietnamese full name (family name first). This restates
// src/lib/givenName.ts, which Deno cannot import; keep the two in step.
const givenName = (fullName: string): string => {
  const words = fullName.trim().split(/\s+/).filter(Boolean);
  return words.length ? words[words.length - 1] : "";
};

const text = (v: unknown, max: number): string =>
  typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "";
const count = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.min(Math.round(v), 9999) : null;

// ----------------------------------------------------------------------------------------------- B: the cards

/** One card as the screen may see it, or null when it must not be shown. */
export function publicCard(row: CardRow, input: Pick<LessonCardsInput, "today" | "roster" | "kids" | "optedOut">): PublicCard | null {
  if (!row || row.status !== "approved") return null;
  if (typeof row.show_until !== "string" || row.show_until < input.today) return null;
  if (!TAGS.has(row.tag)) return null;
  if (input.optedOut === null || input.optedOut.has(row.student_id)) return null;
  if (!input.roster.get(row.class_id)?.has(row.student_id)) return null;
  const kid = input.kids.get(row.student_id);
  if (!kid || !givenName(kid.name || "")) return null;
  const en = text(row.quote_en, 220);
  if (en.length < 3) return null;
  return {
    name: givenName(kid.name),
    photo: kid.photo ?? null,
    quote_en: en,
    quote_vi: text(row.quote_vi, 300) || null,
    tag: row.tag,
    tag_word: text(row.tag_word, 60) || null,
  };
}

const byName = (a: PublicCard, b: PublicCard) => a.name.localeCompare(b.name) || a.quote_en.localeCompare(b.quote_en);

function cardsOf(rows: CardRow[], input: LessonCardsInput): PublicCard[] {
  const seen = new Set<string>();
  const out: PublicCard[] = [];
  for (const r of rows) {
    if (seen.has(r.student_id)) continue; // one card per child per lesson
    const c = publicCard(r, input);
    if (!c) continue;
    seen.add(r.student_id);
    out.push(c);
  }
  return out.sort(byName).slice(0, MAX_CARDS);
}

// ----------------------------------------------------------------------------------------------- A: the recap

function lessonsOf(plan: PlanRow): PlanLesson[] {
  const l = plan.lesson;
  return (Array.isArray(l) ? l : l ? [l] : []).filter((x) => x && typeof x === "object");
}

export function recapOf(plans: PlanRow[]): Recap | null {
  const ordered = [...plans].sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
  const lessons = ordered.flatMap(lessonsOf);
  if (!lessons.length) return null;
  const names: string[] = [];
  const words: string[] = [];
  const seen = new Set<string>();
  let grammar: string | null = null;
  let question: string | null = null;
  for (const l of lessons) {
    const unit = Number.isInteger(l.unit_from)
      ? ` (Unit ${l.unit_from}${l.unit_to && l.unit_to !== l.unit_from ? "-" + l.unit_to : ""})` : "";
    const name = text(l.lesson, 60);
    if (name && names.length < 2) names.push(name + (names.length === 0 ? unit : ""));
    for (const w of [...(l.vocabulary ?? []), ...(l.words_in_context ?? [])]) {
      const t = text(w, 40);
      const k = t.toLowerCase();
      if (t && !seen.has(k) && words.length < MAX_WORDS) { seen.add(k); words.push(t); }
    }
    if (!grammar) grammar = text(l.grammar, 140) || null;
    if (!question) question = text(l.big_question, 160) || null;
  }
  const lesson = names.join(" · ");
  if (!lesson && !words.length) return null;
  // The line a parent can say: the lesson's own big question, else a word to explain.
  // The Vietnamese is a fixed wrapper around the English line; the model never writes it.
  let ask_en: string | null = null, ask_vi: string | null = null;
  if (question) {
    ask_en = question;
    ask_vi = `Ba mẹ hỏi con bằng tiếng Anh: “${question}”`;
  } else if (words.length) {
    ask_en = `What does '${words[0]}' mean?`;
    ask_vi = `Ba mẹ hỏi con: “${words[0]}” nghĩa là gì?`;
  }
  return { lesson: lesson || "Today's lesson", words, grammar, ask_en, ask_vi };
}

// ----------------------------------------------------------------------------------------------- C: the numbers

export function numbersOf(run: RunRow | undefined, shownCards: number): Numbers | null {
  if (!run || run.status !== "ready" || shownCards < 1) return null;
  const s = run.stats && typeof run.stats === "object" ? (run.stats as Record<string, unknown>) : {};
  const spoke = count(s.children_spoke), lines = count(s.english_lines);
  if (spoke === null && lines === null) return null;
  const all = (Array.isArray(s.target_words_used) ? s.target_words_used : []).map((w) => text(w, 40)).filter(Boolean);
  // the real count, whatever is drawn; only the chips are capped
  return { children_spoke: spoke ?? 0, english_lines: lines ?? 0, words_count: all.length, words: all.slice(0, 6) };
}

// ----------------------------------------------------------------------------------------------- D: the stars

const SKILL_LABELS: Record<string, [string, string]> = {
  speaking: ["Speaking", "Nói"],
  listening: ["Listening", "Nghe"],
  reading: ["Reading", "Đọc"],
  writing: ["Writing", "Viết"],
  focus: ["Focus", "Tập trung"],
  teamwork: ["Teamwork", "Làm việc nhóm"],
};
// point_transactions has no skill column, and a skill score (a low focus mark, say) must never read as praise: a star
// is labelled by the kind of award only. A correction or an adjustment still counts in the net, but names no star.
const TYPE_LABELS: Record<string, [string, string]> = {
  participation: ["Class participation", "Tham gia lớp"],
  homework: ["Homework", "Bài tập về nhà"],
  early_submission: ["Early work", "Nộp bài sớm"],
  reading_theory: ["Reading Theory", "Reading Theory"],
  vocabulary_quiz: ["Vocabulary quiz", "Từ vựng"],
};

export function starsOf(sessionId: string, classId: string, input: LessonCardsInput): StarKid[] {
  if (input.optedOut === null) return [];
  const net = new Map<string, number>();
  const types = new Map<string, Set<string>>();
  for (const p of input.points ?? []) {
    if (p.session_id !== sessionId || typeof p.points !== "number" || !Number.isFinite(p.points)) continue;
    net.set(p.student_id, (net.get(p.student_id) ?? 0) + p.points);
    const t = p.type ?? "";
    if (p.points > 0 && TYPE_LABELS[t]) {
      if (!types.has(p.student_id)) types.set(p.student_id, new Set());
      types.get(p.student_id)!.add(t);
    }
  }
  const out: StarKid[] = [];
  for (const [id, pts] of net) {
    if (!(pts > 0)) continue; // listed only when the lesson's net is above 0
    if (input.optedOut.has(id) || !input.roster.get(classId)?.has(id)) continue;
    const kid = input.kids.get(id);
    if (!kid || !kid.name) continue;
    const labels = [...(types.get(id) ?? [])].map((t) => TYPE_LABELS[t]);
    // the full name, as the points scenes show it
    out.push({ name: kid.name, photo: kid.photo ?? null, points: Math.round(pts),
      skills: labels.slice(0, 2).map(([en, vi]) => ({ en, vi })) });
  }
  // Alphabetical, not by points: the screen shows what each child earned, never a ranking.
  return out.sort((a, b) => a.name.localeCompare(b.name)).slice(0, MAX_STARS);
}

// ----------------------------------------------------------------------------------------------- arrive mode

const before = (a: { date: string; start_time: string }, b: { date: string; start_time: string }) =>
  a.date < b.date || (a.date === b.date && String(a.start_time) < String(b.start_time));

/**
 * The class's most recent EARLIER lesson that has at least one card the screen may show.
 * "Earlier" is by date, then start time; a lesson is never its own predecessor.
 */
function lastLessonCards(s: SessionRow, input: LessonCardsInput): { lesson_date: string; cards: PublicCard[] } | null {
  const known = new Map<string, SessionRow>();
  for (const x of [...input.sessions, ...(input.otherSessions ?? [])]) known.set(x.id, x);
  const bySession = new Map<string, CardRow[]>();
  for (const r of input.cards) {
    if (r.class_id !== s.class_id || r.session_id === s.id) continue;
    if (!bySession.has(r.session_id)) bySession.set(r.session_id, []);
    bySession.get(r.session_id)!.push(r);
  }
  const candidates = [...bySession.keys()].map((id) => known.get(id))
    .filter((x): x is SessionRow => !!x && x.class_id === s.class_id && before(x, s))
    .sort((a, b) => (before(a, b) ? 1 : before(b, a) ? -1 : 0)); // newest first
  for (const c of candidates) {
    const cards = cardsOf(bySession.get(c.id)!, input);
    if (cards.length) return { lesson_date: c.date, cards };
  }
  return null;
}

// ----------------------------------------------------------------------------------------------- the whole

/** What each of today's lessons carries to the screen, by session id. The ids stay here. */
export function lessonFieldsForToday(input: LessonCardsInput): Map<string, LessonFields> {
  const out = new Map<string, LessonFields>();
  for (const s of input.sessions) {
    const f: LessonFields = {};
    const recap = recapOf((input.plans ?? []).filter((p) => p.session_id === s.id));
    if (recap) f.recap = recap;
    const cards = cardsOf(input.cards.filter((r) => r.session_id === s.id && r.class_id === s.class_id), input);
    if (cards.length) {
      f.cards = cards;
      const numbers = numbersOf((input.runs ?? []).find((r) => r.session_id === s.id), cards.length);
      if (numbers) f.numbers = numbers;
    }
    const stars = starsOf(s.id, s.class_id, input);
    if (stars.length) f.stars = stars;
    const last = lastLessonCards(s, input);
    if (last) f.last = last;
    out.set(s.id, f);
  }
  return out;
}
