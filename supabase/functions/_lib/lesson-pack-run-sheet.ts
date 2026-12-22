// The lesson pack's rules, in one file that imports nothing (owner, 10 Dec 2026: "sends the teacher a teachers copy of
// what the lesson is about and a concise run sheet").
//
// THE SAME FILE RUNS ON BOTH SIDES: src/lib/lessonPack/runSheet.ts (the page, the build) and
// supabase/functions/_lib/lesson-pack-run-sheet.ts (the 20:00 Zalo message) are byte-for-byte copies; change one, copy
// it to the other (scripts/lessonPack.test.ts fails until you do).
//
// Everything here is a fixed rule over facts the app already holds. Nothing is written by a model and nothing is
// invented: a class with no slides gets its list of children and what the last report said, and the sheet says so.
//
//   deckOutline    what the server keeps of one lesson's slides: the timed steps, the pages, what to prepare.
//   buildCatalog   every book's lessons in teaching order (public/lesson-pack/catalog.json, made at build).
//   suggestDeck    which lesson comes next, and why (the teacher can always choose another).
//   buildRunSheet  one lesson's run sheet from the database's facts (lesson_pack__data) and an outline.
//   runSheetText   the same as a Zalo message, never over 2000 characters.
//   printNoteText  "printed" / "not printed, and why" for the teacher's Zalo.

// ---------------------------------------------------------------- the database's facts (lesson_pack__data)

export interface PackGap { issue: string; kind?: string | null; suggestion?: string | null }
export interface PackQuizQuestion {
  id: string;
  kind: string;
  prompt: string;
  prompt_vi?: string | null;
  options?: string[] | null;
  answer?: string | null;
  accept?: string[] | null;
  start?: string | null;
  frames?: string[] | null;
  min_words?: number | null;
  min_sentences?: number | null;
  checks?: { label: string; label_vi?: string | null }[] | null;
  explain?: string | null;
  /** The youngest classes' kinds (listen, match, trace, copy, say): what is said aloud, photos or words to choose
   * from, the photo beside a spoken question, and the word to trace or copy. */
  heard?: string | null;
  show?: string | null;
  picture?: string | null;
  word?: string | null;
}
export interface PackAssignedHomework {
  id: string;
  title: string;
  body?: string | null;
  due_date?: string | null;
  /** null = assigned to the whole class; otherwise only these student IDs. */
  student_ids?: string[] | null;
  /** Student IDs who already submitted/completed this homework on the app. */
  done?: string[];
  files?: { file_name: string; storage_key: string }[];
}
export type PrevWhy = "no_previous_lesson" | "report_not_approved" | "no_quiz" | null;
export interface PackPrev {
  session_id?: string;
  date?: string;
  report_id?: string;
  why?: PrevWhy;
  lesson?: { title?: string | null; summary?: string | null } | null;
  taught?: { topic?: string | null; detail?: string | null }[];
  class_focus?: { en?: string | null; vi?: string | null }[];
  next_lesson?: { en?: string | null; vi?: string | null } | null;
  gaps?: PackGap[];
  homework?: { id: string; title?: string | null; due_date?: string | null } | null;
  quiz?: PackQuizQuestion[] | null;
  done?: string[];
  assigned_homeworks?: PackAssignedHomework[];
}
export interface PackDeckFacts {
  chosen?: string | null;
  this_lesson?: string | null;
  taught?: { deck_id: string; date: string } | null;
  opened?: { deck_id: string; at?: string; in_lesson?: boolean; lesson_date?: string | null; this_lesson?: boolean; preparing?: boolean } | null;
}
export type PrintState = "none" | "claimed" | "printed" | "nothing" | "skipped" | "failed" | "missed";
/** What the laptop writes down about one lesson's printing (lesson_packs.print_detail). */
export interface PrintDetail {
  printer?: string;
  sheets?: number; // named sheets, one per child
  homework_sheets?: number; // optional unsubmitted homework sheets (at most 1 per child)
  spare?: number;
  key?: boolean;
  run_sheet?: boolean;
  jobs?: number;
  why?: string; // nothing: PrevWhy; missed: laptop | no_click | printer; failed: the printer's own words
  error?: string;
  device?: string;
  by_hand?: boolean;
}
export interface PackData {
  session: { id: string; class_id: string; date: string; start_time: string; end_time: string; status: string; class_name: string; curriculum?: string | null; teacher_name?: string | null };
  staff: { name: string; teacher: boolean }[];
  roster: { id: string; name: string; new?: boolean | null }[];
  away: string[];
  prev: PackPrev;
  deck: PackDeckFacts;
  print: { state: PrintState; at?: string | null; detail?: PrintDetail };
  settings: { print_mode: "off" | "ask" | "auto"; print_minutes_before: number; spare_copies: number; two_sided: boolean; run_sheet_on_paper: boolean; site_base?: string | null };
}

// ---------------------------------------------------------------- small helpers

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const one = (s: unknown, max: number): string => {
  const t = String(s ?? "").replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, Math.max(1, max - 1)).trimEnd()}…` : t;
};

/** "Fri 11 Dec" from "2026-12-11"; "" when it is not a date. No clock is read: the day is the lesson's own. */
export function dayLabel(isoDate: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(isoDate ?? ""));
  if (!m) return "";
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}
/** Minutes after midnight from "17:30" or "17:30:00"; null when it is not a time. */
export function clockMinutes(time: string | null | undefined): number | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(time ?? ""));
  if (!m) return null;
  const v = Number(m[1]) * 60 + Number(m[2]);
  return v >= 0 && v < 24 * 60 ? v : null;
}
/** "17:30" from minutes after midnight (wraps past midnight). */
export function clockLabel(minutes: number): string {
  const v = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(v / 60)).padStart(2, "0")}:${String(v % 60).padStart(2, "0")}`;
}
/** "17:30-19:00". */
export function timeRange(start: string, end: string): string {
  const a = clockMinutes(start), b = clockMinutes(end);
  return a == null ? "" : b == null ? clockLabel(a) : `${clockLabel(a)}-${clockLabel(b)}`;
}
/** A sentence's full stop, unless the text already ends in one ("Linh T."). */
export const stop = (text: string): string => (/[.!?]$/.test(text) ? text : `${text}.`);
/** The first name a class calls a child by: the first word, or the whole name when it is short. */
export function shortName(full: string): string {
  const t = one(full, 60);
  return t.split(" ")[0] || t;
}
/** Short names, told apart where two children share one ("Linh N.", "Linh T."). */
export function shortNames(names: string[]): string[] {
  const first = names.map(shortName);
  return names.map((n, i) => {
    if (first.filter((f) => f.toLowerCase() === first[i].toLowerCase()).length < 2) return first[i];
    const rest = one(n, 60).split(" ").slice(1);
    return rest.length ? `${first[i]} ${rest[rest.length - 1][0].toUpperCase()}.` : first[i];
  });
}

// ---------------------------------------------------------------- a lesson's outline

export interface OutlineStep { t: string; m: number; g: string; w?: string }
export interface DeckOutline {
  id: string;
  curriculum: string;
  level: number;
  unit: number;
  lesson: number;
  title: string;
  unitTitle: string;
  course: string; // "Oxford Discover 3 · Unit 12: Instruments Around the World"
  minutes: number;
  pages: string; // "SB 116-117, WB 105-106"
  objectives: string[];
  focus: string[]; // the words and the grammar point, one line each
  steps: OutlineStep[];
  prepare: string[];
  homework: string[];
}

type Loose = Record<string, unknown>;
const arr = (v: unknown): Loose[] => (Array.isArray(v) ? (v as Loose[]) : []);
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && !!x.trim()) : []);
const KIND_TAG: Record<string, string> = {
  speaking: "Speaking", fluency: "Fluency", writing: "Writing", listening: "Listening", debate: "Debate",
  check: "Checkpoint", exam: "Exam practice", activity: "Activity",
};
const bookWhere = (b: Loose | null | undefined): string => {
  if (!b || typeof b.pages !== "string") return "";
  const acts = strs(b.activities);
  return `${b.book} p. ${b.pages}${acts.length ? ` (${acts.join(", ")})` : ""}${typeof b.track === "string" && b.track ? `, track ${b.track}` : ""}`;
};
const COURSE: Record<string, { name: string; level: string; unit: string }> = {
  "oxford-discover-2e": { name: "Oxford Discover", level: "", unit: "Unit" },
  "reach-higher": { name: "Reach Higher", level: "Level ", unit: "Unit" },
  "hec-ielts-sl": { name: "HEC IELTS Speaking & Listening", level: "Year ", unit: "Term" },
};
/** "Oxford Discover 3 · Unit 12: Instruments Around the World". */
export function courseLabel(u: { curriculum: string; level: number; unit: number; title?: string }): string {
  const c = COURSE[u.curriculum];
  if (!c) return `${u.curriculum} ${u.level} · Unit ${u.unit}${u.title ? `: ${u.title}` : ""}`;
  return `${c.name} ${c.level}${u.level} · ${c.unit} ${u.unit}${u.title ? `: ${u.title}` : ""}`;
}

/** What the run sheet needs of one deck. `deck` and `unit` are the app's Deck and Unit (read loosely: no import). */
export function deckOutline(deck: unknown, unit: unknown): DeckOutline {
  const d = (deck ?? {}) as Loose, u = (unit ?? {}) as Loose;
  const slides = arr(d.slides);
  const steps: OutlineStep[] = [];
  const focus: string[] = [], prepare: string[] = [], homework: string[] = [];
  const seen = new Set<string>();
  const add = (list: string[], line: string, max: number) => {
    const t = one(line, max);
    if (t && !seen.has(t.toLowerCase())) { seen.add(t.toLowerCase()); list.push(t); }
  };
  let objectives: string[] = [];
  for (const s of slides) {
    const kind = String(s.kind ?? "");
    const book = (kind === "book" ? s.ref : s.book) as Loose | undefined;
    if (kind === "objectives") objectives = strs(s.items).slice(0, 5).map((o) => one(o, 160));
    if (typeof s.minutes === "number" && s.minutes > 0) {
      const tag = typeof s.tag === "string" && s.tag ? s.tag : KIND_TAG[kind] ?? "Activity";
      const where = bookWhere(book);
      steps.push({ t: one(s.title ?? tag, 90), m: Math.round(s.minutes), g: tag, ...(where ? { w: where } : {}) });
    }
    if (kind === "vocab") add(focus, `Words: ${arr(s.words).map((w) => String(w.word ?? "")).filter(Boolean).slice(0, 12).join(", ")}`, 220);
    if (kind === "grammar") add(focus, `Grammar: ${String(s.title ?? "")}`, 160);
    if (book && typeof book.track === "string" && book.track) add(prepare, `Class audio, track ${book.track} (${book.book} p. ${book.pages})`, 120);
    for (const m of arr(s.media)) add(prepare, `${m.kind === "video" ? "Video" : "Audio"}: ${String(m.label ?? "")}`, 120);
    if (kind === "check") add(prepare, `Print the checkpoint paper: ${String(s.title ?? "")}`, 140);
    if (kind === "homework") for (const h of arr(s.items).slice(0, 6)) add(homework, `${String(h.label ?? "")}: ${String(h.detail ?? "")}`, 200);
    if (kind === "creative") add(homework, `Creative homework: ${String(((s.base ?? {}) as Loose).title ?? "")}`, 160);
    if (kind === "vlog") add(homework, `Video homework (${String(s.length ?? "")}): ${String(s.title ?? "")}`, 160);
  }
  for (const r of arr(d.resources)) add(prepare, `Optional worksheet (${String(r.source ?? "link")}): ${String(r.title ?? "")}`, 140);
  const meta = { curriculum: String(d.curriculum ?? u.curriculum ?? ""), level: Number(d.level ?? u.level ?? 0), unit: Number(d.unit ?? u.unit ?? 0) };
  return {
    id: String(d.id ?? ""), ...meta, lesson: Number(d.lesson ?? 0),
    title: one(d.title, 140), unitTitle: one(u.title, 120),
    course: courseLabel({ ...meta, title: one(u.title, 120) }),
    minutes: Number(d.minutes ?? 0),
    pages: arr(d.book).map((b) => `${b.book} ${b.pages}`).join(", "),
    objectives, focus, steps, prepare, homework,
  };
}

// ---------------------------------------------------------------- every book's lessons, in order

export interface CatalogDeck { id: string; unit: number; lesson: number; title: string; unitTitle: string }
export interface PackCatalog { v: 1; books: { curriculum: string; level: number; decks: CatalogDeck[] }[] }

/** From the app's units (any order): one list per book, in teaching order. */
export function buildCatalog(units: unknown[]): PackCatalog {
  const books = new Map<string, { curriculum: string; level: number; decks: CatalogDeck[] }>();
  for (const raw of units) {
    const u = (raw ?? {}) as Loose;
    const key = `${u.curriculum}|${u.level}`;
    if (!books.has(key)) books.set(key, { curriculum: String(u.curriculum), level: Number(u.level), decks: [] });
    for (const d of arr(u.decks)) {
      books.get(key)!.decks.push({ id: String(d.id), unit: Number(u.unit), lesson: Number(d.lesson), title: one(d.title, 140), unitTitle: one(u.title, 120) });
    }
  }
  const out = [...books.values()];
  for (const b of out) b.decks.sort((a, c) => a.unit - c.unit || a.lesson - c.lesson);
  out.sort((a, c) => a.curriculum.localeCompare(c.curriculum) || a.level - c.level);
  return { v: 1, books: out };
}

const plainId = (id: string | null | undefined) => String(id ?? "").replace(/-grammar$/, "");
export function findDeck(catalog: PackCatalog | null | undefined, deckId: string | null | undefined): { book: PackCatalog["books"][number]; index: number; deck: CatalogDeck } | null {
  const id = plainId(deckId);
  if (!id || !catalog) return null;
  for (const book of catalog.books ?? []) {
    const index = book.decks.findIndex((d) => d.id === id);
    if (index >= 0) return { book, index, deck: book.decks[index] };
  }
  return null;
}
/** The lesson after this one in its book; null at the end of the book or for a lesson the catalog does not hold. */
export function nextDeck(catalog: PackCatalog | null | undefined, deckId: string | null | undefined): CatalogDeck | null {
  const at = findDeck(catalog, deckId);
  return at ? at.book.decks[at.index + 1] ?? null : null;
}

export type SuggestWhy = "chosen" | "taught" | "prepared" | "after_last" | "book_end" | "none";
export interface Suggestion { deckId: string | null; why: SuggestWhy; after?: { deckId: string; date: string | null } }

/**
 * Which lesson this is. In order: the teacher's own choice; the slides presented in this very lesson; slides the
 * teacher opened since the last lesson ended (getting ready); the lesson after the one taught last time.
 * A lesson the catalog does not hold is never suggested.
 */
export function suggestDeck(facts: PackDeckFacts | null | undefined, catalog: PackCatalog | null | undefined): Suggestion {
  const f = facts ?? {};
  const has = (id: string | null | undefined) => !!findDeck(catalog, id);
  if (f.chosen && has(f.chosen)) return { deckId: plainId(f.chosen), why: "chosen" };
  if (f.this_lesson && has(f.this_lesson)) return { deckId: plainId(f.this_lesson), why: "taught" };
  if (f.opened?.this_lesson && has(f.opened.deck_id)) return { deckId: plainId(f.opened.deck_id), why: "taught" };
  if (f.opened?.preparing && has(f.opened.deck_id)) return { deckId: plainId(f.opened.deck_id), why: "prepared" };
  // What was taught last: the note made during that lesson, or the slides last opened inside a lesson; the later one.
  const noted = f.taught && has(f.taught.deck_id) ? { deckId: plainId(f.taught.deck_id), date: f.taught.date ?? null } : null;
  const opened = f.opened?.in_lesson && !f.opened.this_lesson && has(f.opened.deck_id)
    ? { deckId: plainId(f.opened.deck_id), date: f.opened.lesson_date ?? null } : null;
  const last = noted && opened ? (String(opened.date ?? "") > String(noted.date ?? "") ? opened : noted) : noted ?? opened;
  if (!last) return { deckId: null, why: "none" };
  const next = nextDeck(catalog, last.deckId);
  return next ? { deckId: next.id, why: "after_last", after: last } : { deckId: null, why: "book_end", after: last };
}

/** The reason in a teacher's words. */
export function suggestWords(s: Suggestion): string {
  const day = s.after?.date ? ` on ${dayLabel(s.after.date)}` : "";
  switch (s.why) {
    case "chosen": return "Chosen for this lesson by its teacher.";
    case "taught": return "The slides presented in this lesson.";
    case "prepared": return "The slides opened for this class since its last lesson.";
    case "after_last": return `The lesson after the one taught${day}.`;
    case "book_end": return `The lesson taught${day} was the last one in the book. Choose the lesson.`;
    default: return "The app cannot tell which lesson comes next. Choose the lesson.";
  }
}

// ---------------------------------------------------------------- the run sheet

/**
 * Minutes the children spend on the paper recall check at the start of class: a minute a question, 5 at least, 10 at
 * most. Then the answers are gone over (GO_OVER_MINUTES), so the whole review is 15 minutes at most: the review slot
 * of the weekly schedule (owner's research review, 11 Dec 2026).
 */
export function recallMinutes(questions: number): number {
  return Math.max(5, Math.min(10, Math.round(questions)));
}
/**
 * Going over the answers straight after the quiz, in the same lesson (owner's research review, 11 Dec 2026: a quiz
 * whose answers come a week later, or never, can teach the wrong answer; the teaching is in the answer and why).
 */
export const GO_OVER_MINUTES = 5;
export const GO_OVER_STEP = "Go over every answer together, and say why";
/** What the teacher reads before class about the recall check, in one sentence. */
export function recallWords(r: { questions: number; minutes: number; goOver: number }): string {
  return `Start with the paper recall check: ${r.questions} ${r.questions === 1 ? "question" : "questions"}, about ${r.minutes} minutes. Then go over every answer together, about ${r.goOver} minutes: say the answer and why, and the children correct their own sheet.`;
}
/**
 * Making room for the review (owner's research review, 11 Dec 2026: the talk block, the review and the homework are
 * never the ones dropped when time is short; the book stages give a few minutes each instead).
 *
 * The slides fill the lesson by themselves, so the quiz and going over it need `need` minutes from them. A minute at
 * a time comes off the longest step that may give one (the later one when two are as long), so the cut is spread and
 * no step is gutted: a step gives a third of its time at most and never goes under 3 minutes. Review, the talks and
 * drills (Fluency), grammar, checkpoints and exam practice keep their time. Returns each step's new minutes; what
 * could not be found stays in `left`.
 */
const KEPT_TAGS = new Set(["Review", "Fluency", "Grammar", "Checkpoint", "Exam practice"]);
export function fitSteps(steps: OutlineStep[], need: number): { minutes: number[]; cut: number; left: number } {
  const minutes = steps.map((st) => st.m);
  const floor = steps.map((st) => (KEPT_TAGS.has(st.g) ? st.m : Math.max(3, st.m - Math.floor(st.m / 3))));
  let left = Math.max(0, Math.round(need)), cut = 0;
  while (left > 0) {
    let pick = -1;
    for (let i = 0; i < minutes.length; i++) if (minutes[i] > floor[i] && (pick < 0 || minutes[i] >= minutes[pick])) pick = i;
    if (pick < 0) break;
    minutes[pick]--; cut++; left--;
  }
  return { minutes, cut, left };
}
/** What the sheet says when the book stages were made shorter. */
export function shortenedWords(minutes: number): string {
  return `To make room for the review, the book stages are ${minutes} ${minutes === 1 ? "minute" : "minutes"} shorter in all than on the slides: go by the times here.`;
}
/** Why there is no paper homework, in a teacher's words. */
export function prevWhyWords(why: PrevWhy | string | null | undefined, prevDate?: string | null): string {
  const day = prevDate ? ` (${dayLabel(prevDate)})` : "";
  switch (why) {
    case "no_previous_lesson": return "This class has no lesson before this one.";
    case "report_not_approved": return `The last lesson${day} has no approved lesson report, so there is no review quiz to print.`;
    case "no_quiz": return `The last lesson's report${day} has no review quiz.`;
    default: return "";
  }
}

/** `was`: the minutes on the slides, when the step was made shorter to make room for the review. */
/** Assigned written homeworks for a child that have NOT been submitted on the app yet. */
export function unsubmittedHomeworksForStudent(data: Pick<PackData, "prev">, studentId: string): PackAssignedHomework[] {
  const list = data.prev?.assigned_homeworks ?? [];
  return list.filter((hw) => {
    if (!hw || !hw.id) return false;
    if (Array.isArray(hw.student_ids) && !hw.student_ids.includes(studentId)) return false;
    const done = hw.done ?? [];
    return !done.includes(studentId);
  });
}

function decodeHtmlEntities(s: string): string {
  return s
    .replace(/&nbsp;/gi, " ")
    .replace(/&bull;/gi, "·")
    .replace(/&ndash;/gi, "–")
    .replace(/&mdash;/gi, "—")
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const cp = parseInt(hex, 16);
      return Number.isFinite(cp) && cp > 0 ? String.fromCodePoint(cp) : "";
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const cp = parseInt(dec, 10);
      return Number.isFinite(cp) && cp > 0 ? String.fromCodePoint(cp) : "";
    })
    .replace(/&amp;/gi, "&");
}

/** Pure HTML-to-clean-lines extractor for homework bodies (zero DOM, runs identically in browser and Deno). */
export function htmlToHomeworkParts(html: string | null | undefined): { paragraphs: string[]; bullets: string[] } {
  const raw = String(html ?? "").trim();
  if (!raw) return { paragraphs: [], bullets: [] };
  const stripped = raw
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "");

  const bullets: string[] = [];
  const withoutLis = stripped.replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (_, inner) => {
    const line = one(decodeHtmlEntities(String(inner).replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, " ")), 240);
    if (line && bullets.length < 14) bullets.push(line);
    return "\n";
  });

  const blockBroken = withoutLis
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|h[1-6]|tr|blockquote|section|article|ul|ol|table)>/gi, "\n")
    .replace(/<\/(td|th)>/gi, "  ")
    .replace(/<[^>]+>/g, "");

  const paragraphs: string[] = [];
  for (const rawLine of decodeHtmlEntities(blockBroken).split(/\r?\n/)) {
    const clean = one(rawLine, 320);
    if (clean && paragraphs.length < 12) paragraphs.push(clean);
  }
  return { paragraphs, bullets };
}

export interface RunSheetRow { at: string; m: number; t: string; g: string; w: string; was?: number }
export interface RunSheet {
  className: string;
  day: string;
  time: string;
  teacher: string;
  staff: string[];
  people: { expected: number; names: string[]; fresh: string[]; away: string[] };
  lesson: { deckId: string; title: string; course: string; pages: string; why: string; objectives: string[]; focus: string[] } | null;
  /** No slides for this lesson: what the app says instead. */
  lessonNote: string;
  last: { day: string; title: string; mistakes: { issue: string; fix: string }[]; homework: string; note: string };
  /** minutes: the children writing; goOver: the answers gone over straight after (0 when there is no quiz). */
  recall: { on: boolean; minutes: number; goOver: number; questions: number; why: string };
  /** Optional unsubmitted homework sheets included in the pile (at most 1 per child). */
  homeworkSheets?: number;
  timeline: RunSheetRow[];
  /** Minutes taken off the book stages to make room for the review (0 when none were needed). */
  shortened: number;
  /** Minutes planned beyond the lesson's own length (0 when it fits). */
  over: number;
  prepare: string[];
  homework: string[];
}

export function buildRunSheet(data: PackData, outline: DeckOutline | null, suggestion: Suggestion): RunSheet {
  const s = data.session, prev = data.prev ?? {};
  const names = (data.roster ?? []).map((r) => one(r.name, 60));
  const short = shortNames(names);
  const fresh = (data.roster ?? []).map((r, i) => (r.new ? short[i] : "")).filter(Boolean);
  const quiz = Array.isArray(prev.quiz) ? prev.quiz : [];
  const recallOn = quiz.length > 0;
  const start = clockMinutes(s.start_time) ?? 0, end = clockMinutes(s.end_time);
  const length = end == null ? 0 : (end - start + 1440) % 1440;

  // From last lesson: three mistakes at most, each with what to do about it.
  const mistakes = (prev.gaps ?? []).filter((g) => g && one(g.issue, 10)).slice(0, 3)
    .map((g) => ({ issue: one(g.issue, 180), fix: one(g.suggestion, 200) }));
  let homework = "";
  if (prev.homework && recallOn) {
    const done = new Set(prev.done ?? []);
    const missing = (data.roster ?? []).map((r, i) => (done.has(r.id) ? "" : short[i])).filter(Boolean);
    const n = (data.roster ?? []).length;
    if (n === 0) homework = "";
    else if (missing.length === n) homework = "Review quiz in the app: nobody has done it yet.";
    else if (missing.length === 0) homework = `Review quiz in the app: all ${n} have done it.`;
    else homework = stop(`Review quiz in the app: ${n - missing.length} of ${n} done. Not yet: ${missing.join(", ")}`);
  }
  const assignedList = Array.isArray(prev.assigned_homeworks) ? prev.assigned_homeworks : [];
  let homeworkSheets = 0;
  if (assignedList.length > 0 && (data.roster ?? []).length > 0) {
    const assignedTargets = (data.roster ?? []).filter((r) =>
      assignedList.some((hw) => !Array.isArray(hw.student_ids) || hw.student_ids.includes(r.id))
    );
    const missingHwNames: string[] = [];
    (data.roster ?? []).forEach((r, i) => {
      if (unsubmittedHomeworksForStudent(data, r.id).length > 0) {
        homeworkSheets++;
        missingHwNames.push(short[i]);
      }
    });
    if (assignedTargets.length > 0) {
      const hwLine = missingHwNames.length === 0
        ? `Written homework in the app: all ${assignedTargets.length} submitted.`
        : stop(`Written homework not submitted (printed in pack): ${missingHwNames.join(", ")}`);
      homework = homework ? `${homework} ${hwLine}` : hwLine;
    }
  }

  const timeline: RunSheetRow[] = [];
  let at = start;
  const push = (t: string, m: number, g: string, w: string, was?: number) => { timeline.push({ at: clockLabel(at), m, t, g, w, ...(was != null && was !== m ? { was } : {}) }); at += m; };
  const steps = outline?.steps ?? [];
  let review = 0;
  if (recallOn && (outline || length > 0)) {
    push("Recall check on paper: last lesson's quiz", recallMinutes(quiz.length), "Review", "");
    push(GO_OVER_STEP, GO_OVER_MINUTES, "Review", "Answer key");
    review = recallMinutes(quiz.length) + GO_OVER_MINUTES;
  }
  // The review's minutes come off the book stages, and only the review's: a set of slides longer than the lesson by
  // itself is the teacher's to cut, and the sheet says so below.
  const slides = steps.reduce((n, st) => n + st.m, 0);
  const fit = fitSteps(steps, length > 0 ? Math.min(review, Math.max(0, review + slides - length)) : 0);
  steps.forEach((st, i) => push(st.t, fit.minutes[i], st.g, st.w ?? "", st.m));
  const planned = at - start;

  const nextSaid = one(prev.next_lesson?.en, 300);
  const lessonNote = outline ? "" : [
    suggestion.why === "book_end" || suggestion.why === "none" ? suggestWords(suggestion) : "",
    "The app has no slides chosen for this lesson, so there is no plan to show.",
    nextSaid ? `Said in the last lesson: ${nextSaid}` : "",
  ].filter(Boolean).join(" ");

  return {
    className: one(s.class_name, 60),
    day: dayLabel(s.date),
    time: timeRange(s.start_time, s.end_time),
    teacher: one(s.teacher_name, 60),
    staff: (data.staff ?? []).filter((p) => !p.teacher).map((p) => one(p.name, 60)),
    people: { expected: names.length, names: short, fresh, away: shortNames((data.away ?? []).map((n) => one(n, 60))) },
    lesson: outline ? {
      deckId: outline.id, title: outline.title, course: `${outline.course} · Lesson ${outline.lesson}`, pages: outline.pages,
      why: suggestWords(suggestion), objectives: outline.objectives, focus: outline.focus,
    } : null,
    lessonNote,
    last: {
      day: dayLabel(prev.date), title: one(prev.lesson?.title, 140), mistakes, homework,
      note: prev.why && prev.why !== "no_quiz" ? prevWhyWords(prev.why, prev.date) : "",
    },
    recall: { on: recallOn, minutes: recallOn ? recallMinutes(quiz.length) : 0, goOver: recallOn ? GO_OVER_MINUTES : 0, questions: quiz.length, why: recallOn ? "" : prevWhyWords(prev.why ?? "no_quiz", prev.date) },
    ...(homeworkSheets > 0 ? { homeworkSheets } : {}),
    timeline,
    shortened: fit.cut,
    over: length > 0 && planned > length ? planned - length : 0,
    prepare: outline?.prepare ?? [],
    homework: outline?.homework ?? [],
  };
}

// ---------------------------------------------------------------- the Zalo message

export const ZALO_MAX = 2000;
export interface TextOptions { link: string; printMode: "off" | "ask" | "auto"; printMinutesBefore: number }

/** When the papers come out, in words; "" when printing is switched off. */
export function printPlanWords(rs: RunSheet, o: Pick<TextOptions, "printMode" | "printMinutesBefore">): string {
  if (o.printMode === "off") return "";
  const hw = Number(rs.homeworkSheets ?? 0);
  if (!rs.recall.on && hw <= 0) return `On paper: no quiz sheets. ${rs.recall.why}`.trim();
  const start = clockMinutes(rs.time.split("-")[0]);
  const at = start == null ? "" : ` at ${clockLabel(start - o.printMinutesBefore)}`;
  const hwPart = hw > 0 ? `${hw} unsubmitted homework ${hw === 1 ? "sheet" : "sheets"}` : "";
  const what = rs.recall.on
    ? hwPart
      ? `${rs.people.expected} named quiz sheets, ${hwPart} and the answer key`
      : `${rs.people.expected} named quiz sheets and the answer key`
    : hwPart;
  return o.printMode === "auto"
    ? `On paper: ${what} print${at} on the school laptop.`
    : `On paper: the school laptop asks${at} before it prints ${what}. Press Print there.`;
}

/**
 * The run sheet as one Zalo message. Zalo takes 2000 characters; when a sheet is longer the least needed lines go
 * first (what to do about each mistake, then the end of the plan), and the link always stays.
 */
export function runSheetText(rs: RunSheet, o: TextOptions): string {
  const build = (level: number): string => {
    const L: string[] = [];
    L.push(`HEC run sheet: ${rs.className}, ${rs.day}, ${rs.time}`);
    const who = [`${rs.people.expected} ${rs.people.expected === 1 ? "child" : "children"} expected.`];
    if (rs.people.fresh.length) who.push(stop(`New: ${rs.people.fresh.join(", ")}`));
    if (rs.people.away.length) who.push(stop(`On a break: ${rs.people.away.join(", ")}`));
    L.push(who.join(" "));
    L.push("");
    if (rs.lesson) {
      L.push(`Lesson: ${rs.lesson.title} (${rs.lesson.course})${rs.lesson.pages ? `. ${rs.lesson.pages}` : ""}`);
      L.push(`${rs.lesson.why} Not the right one? Change it on the page.`);
      if (level < 3) for (const f of rs.lesson.focus.slice(0, 2)) L.push(one(f, 160));
    } else L.push(one(rs.lessonNote, 420));
    if (rs.last.day || rs.last.note) {
      L.push("");
      L.push(`From last lesson${rs.last.day ? ` (${rs.last.day})` : ""}:`);
      rs.last.mistakes.forEach((m, i) => L.push(`${i + 1}. ${one(m.issue, level < 2 ? 180 : 110)}${level < 1 && m.fix ? ` Try: ${one(m.fix, 150)}` : ""}`));
      if (rs.last.homework) L.push(rs.last.homework);
      if (rs.last.note) L.push(rs.last.note);
    }
    const paper = printPlanWords(rs, o);
    if (paper) L.push(paper);
    if (rs.timeline.length) {
      L.push("");
      L.push("Plan:");
      const keep = level < 2 ? rs.timeline.length : level < 3 ? 10 : 6;
      for (const r of rs.timeline.slice(0, keep)) L.push(`${r.at} ${one(r.t, level < 2 ? 70 : 48)} (${r.m})`);
      if (rs.timeline.length > keep) L.push(`... and ${rs.timeline.length - keep} more steps on the page.`);
      if (rs.shortened > 0) L.push(`Book stages ${rs.shortened} min shorter than the slides, for the review: go by these times.`);
      if (rs.over > 0) L.push(`This plan is ${rs.over} min longer than the lesson: cut a step.`);
    }
    if (rs.prepare.length && level < 4) L.push("", `Prepare: ${rs.prepare.slice(0, level < 2 ? 6 : 3).map((p) => one(p, 90)).join("; ")}`);
    if (rs.homework.length && level < 4) L.push(`Homework to set: ${rs.homework.slice(0, level < 2 ? 4 : 2).map((h) => one(h, level < 2 ? 120 : 70)).join("; ")}`);
    L.push("", `Run sheet and teacher's copy: ${o.link}`);
    return L.join("\n");
  };
  for (let level = 0; level <= 4; level++) {
    const text = build(level);
    if (text.length <= ZALO_MAX) return text;
  }
  const tail = `\n\nRun sheet and teacher's copy: ${o.link}`;
  return `${build(4).slice(0, ZALO_MAX - tail.length - 1).trimEnd()}…${tail}`.slice(0, ZALO_MAX);
}

/** What was put on paper, as a phrase: "11 named quiz sheets, 1 spare, the answer key and the run sheet". */
export function pileWords(d: PrintDetail | null | undefined): string {
  const parts: string[] = [];
  const sheets = Number(d?.sheets ?? 0), hw = Number(d?.homework_sheets ?? 0), spare = Number(d?.spare ?? 0);
  if (sheets > 0) parts.push(`${sheets} named quiz ${sheets === 1 ? "sheet" : "sheets"}`);
  if (hw > 0) parts.push(`${hw} unsubmitted homework ${hw === 1 ? "sheet" : "sheets"}`);
  if (spare > 0) parts.push(`${spare} spare`);
  if (d?.key) parts.push("the answer key");
  if (d?.run_sheet) parts.push("the run sheet");
  if (parts.length <= 1) return parts[0] ?? "";
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

const MISSED: Record<string, string> = {
  laptop: "the school laptop was not on, or HEC Classroom was not open",
  no_click: "the laptop asked and nobody pressed Print",
  printer: "the printer did not take the pages",
};
/** One line on what happened to a lesson's papers, for the page and for the teacher's Zalo. */
export function printStateWords(state: PrintState | string, d: PrintDetail | null | undefined, prevDate?: string | null): string {
  switch (state) {
    case "printed": return `Printed${d?.printer ? ` on ${one(d.printer, 60)}` : ""}: ${pileWords(d) || "the papers"}.`;
    case "nothing": return `Nothing to print. ${prevWhyWords(d?.why ?? "no_quiz", prevDate)}`.trim();
    case "skipped": return "Skipped: someone at the laptop chose not to print.";
    case "failed": return `Not printed: ${one(d?.error || MISSED.printer, 160)}.`;
    case "missed": return `Not printed: ${MISSED[String(d?.why ?? "laptop")] ?? MISSED.laptop}.`;
    case "claimed": return "The laptop is printing now.";
    default: return "Not printed yet.";
  }
}

/** The note a lesson's teachers get on Zalo once its papers were printed, were not needed, or were missed. */
export function printNoteText(data: PackData, link: string): string {
  const s = data.session;
  const head = `HEC, ${one(s.class_name, 60)} ${timeRange(s.start_time, s.end_time).split("-")[0]}`;
  const line = printStateWords(data.print?.state ?? "none", data.print?.detail, data.prev?.date);
  const missed = data.print?.state === "missed" || data.print?.state === "failed";
  return [
    `${head}: ${line.charAt(0).toLowerCase()}${line.slice(1)}`,
    missed ? `The quiz and the answer key are on the page, to print or to show: ${link}` : `Lesson pack: ${link}`,
  ].join("\n").slice(0, ZALO_MAX);
}

/** The page of one lesson's pack. */
export function packLink(siteBase: string | null | undefined, sessionId: string): string {
  const base = String(siteBase || "https://user.hanoienglish.com").replace(/\/+$/, "");
  return `${base}/lesson-pack/${sessionId}`;
}

/** What the bot answers a teacher who sent their code, or STOP. */
export function staffReplyText(kind: "staff_linked" | "staff_stopped", name?: string | null): string {
  if (kind === "staff_linked") {
    return [
      `Connected${name ? `, ${one(name, 60)}` : ""}. From now on Happy English Club sends you each lesson's run sheet here the evening before, printing notes, confirmation when lesson uploads reach the server, and a link when each lesson report is ready to review.`,
      "Send STOP to turn this off.",
    ].join("\n");
  }
  return "Stopped. Happy English Club will not send teacher lesson updates here any more. Your code on the Lesson packs page connects it again.";
}
