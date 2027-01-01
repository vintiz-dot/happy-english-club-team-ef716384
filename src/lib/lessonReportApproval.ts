/**
 * Lesson reports, stage A: reading the AI's draft for the review screen, and
 * turning the teacher's reviewed draft into the arguments of
 * approve_lesson_report (docs/LESSON_REPORTS.md, "What approval stores").
 *
 * WHAT MAY GO WHERE. Families read `class_part` and their own child's `part`
 * (stage B). So both are built by WHITELIST - only the fields the doc names,
 * copied field by field - and never contain gaps, name moments, objective
 * evidence, a child's evidence (what their part was written from) or sources,
 * whatever the draft holds. Those go to `staff_part`.
 * A child's `work_ids` keep only that child's own work; photos only this
 * lesson's, and only those the teacher ticked.
 *
 * Imports nothing: scripts/pgtest/lesson-report-approval.test.mjs runs it.
 *
 * Aurelia C8 (R11 Major 1): sendApproval sends it through the guarded function with the approval time the page read just
 * before, so a page that is out of date cannot replace an approval made meanwhile. C11 (R14-LI-AUTH Minor 1): the guarded
 * function is the only one called, live since 4 Dec 2026 (20261202160000 took approve_lesson_report away from signed-in
 * accounts); there is no fallback to the old function.
 */

export const CLASS_PART_SCHEMA = "hec-lesson-report/1";

export type Met = "yes" | "partly" | "no" | "unknown";
/** The review quiz kinds (20261209160000): fix / transform / combine are whole sentences, write a guided paragraph. */
export type QuizKind = "choice" | "gap" | "order" | "fix" | "transform" | "combine" | "write" | "listen" | "match" | "trace" | "copy" | "say";
export const SENTENCE_KINDS: QuizKind[] = ["fix", "transform", "combine"];
/** For children who cannot read or write yet (20261211220000; supabase/functions/_lib/quiz-level.ts QuizFloor). */
export const FLOOR_KINDS: QuizKind[] = ["listen", "match", "trace", "copy", "say"];
export interface QuizCheck { label: string; label_vi: string; any: string[] }
export interface EnVi { en: string; vi: string }
export interface Quote { t: number; quote: string }
export interface NameMoment { t: number; quote: string; why: string; decision?: "accepted" | "deleted" | null }
export interface DraftObjective { text: string; text_vi: string; met: Met; evidence: string }
export interface DraftGap { issue: string; kind: string; who: string; evidence: Quote[]; suggestion: string }
/** One thing a child's part stands on: a line of the recording (t in seconds), or their work or points (t = -1). Staff only. */
export interface ChildEvidenceUse {
  t: number; quote: string; how: "named" | "tapped" | "mic" | "teacher" | "work" | "points";
  /** What was said just before a quoted line. */
  after?: string;
}
/**
 * What a child's part was written from (supabase/functions/_lib/child-highlights.ts). Staff only: the teacher checks
 * each quote against it, and it never reaches a family (buildApproval copies a child's part field by field).
 */
export interface ChildEvidence {
  level: "rich" | "some" | "thin" | "none" | "absent";
  /** Who wrote the highlight: the AI from the child's lines, the app's fixed rules, the child's records alone, or nobody. */
  by: "model" | "rules" | "tap" | "records" | "none";
  focus_by: "model" | "records" | "";
  used: ChildEvidenceUse[];
  /** Lines heard at the child's mic that were not sure enough to quote. */
  maybe: { t: number; text: string }[];
  /** What the teacher said to or about the child, and the child's work, to remember the lesson by. */
  recall: { t: number; text: string; how: "teacher" | "work" }[];
  /** Why there is little, and what would give more. */
  note: string;
}
export interface DraftStudent {
  student_id: string; highlight: string; highlight_vi: string; focus_next: string; focus_next_vi: string;
  /** Against the child's own past, and two minutes' practice at home (childPart.ts). "" in an older draft. */
  progress: string; progress_vi: string; home: string; home_vi: string;
  /** Staff only: what the staff tapped, what the app wrote without the taps, and what a changed tap needs to know. */
  taps: { chip: string; target: string }[];
  auto: Record<"highlight" | "highlight_vi" | "progress" | "progress_vi" | "focus_next" | "focus_next_vi" | "home" | "home_vi", string> | null;
  tap_context: { attendance: string; last_focus: string; last_focus_vi: string; history: { date: string; taps: { chip: string; target: string }[] }[] } | null;
  work_ids: string[]; points: number; attendance: string; name_moments: NameMoment[];
  /** Absent in a draft built before 11 Dec 2026, and for a child the engine did not reach. */
  evidence?: ChildEvidence;
}
export interface SpeakingGrade {
  student_id: string; average: number; score: number; words: number; comment: string;
  criteria: { criterion: string; score: number; t: number; quote: string }[];
}
export interface DraftSpeaking {
  from_s: number; to_s: number; complete: boolean; incomplete_reason: string | null;
  graded: SpeakingGrade[]; not_graded: { student_id: string; reason: string }[];
}
export interface DraftPhoto { photo_id: string; share: boolean; caption: string; caption_vi: string }
export interface QuizQuestion {
  id: string; kind: QuizKind; prompt: string; prompt_vi: string; options: string[]; answer: string;
  accept?: string[]; explain: string; explain_vi: string; objective: number;
  /** transform: the words the answer starts with. */
  start?: string;
  /** write: sentence starters, the length asked for, and what the paragraph must use. */
  frames?: string[]; min_words?: number; min_sentences?: number; checks?: QuizCheck[];
  /** Spaced recall: the date of the earlier lesson the item comes back from (staff only). */
  recycled_from?: string;
  /** listen: the words said aloud, and whether the choices are photos or written words. */
  heard?: string; show?: "picture" | "word";
  /** say: the word whose photo is shown with the question. */
  picture?: string;
}
/** How hard the drafted quiz is and what the app left out (supabase/functions/_lib/quiz-level.ts, cleanQuiz). Staff only. */
export interface QuizLevel {
  level: number; base: number; step: number; band: string; why: string[];
  made: { questions: number; warm: number; fix: number; stretch: number; write: number;
    /** A quiz for children who cannot read or write yet: how many of each kind it has. */
    floor?: { listen: number; match: number; trace: number; copy: number; say: number };
    /** A first-sentences quiz (Look 1): its listen and say items, beside the ladder's. */
    bridge?: { listen: number; say: number } };
  left_out: { kind: string; prompt: string; why: string }[];
}
export interface Draft {
  schema: string;
  lesson: { title: string; title_vi: string; summary: string; summary_vi: string };
  objectives: DraftObjective[];
  taught: { topic: string; detail: string; detail_vi: string }[];
  words: { en: string; vi: string; example: string }[];
  structures: { pattern: string; example: string }[];
  activities: { name: string; description: string; description_vi: string }[];
  gaps: DraftGap[];
  class_focus: EnVi[];
  students: DraftStudent[];
  /** Staff-only grades of each child's speaking near the end of the lesson; null when there was nothing to grade. */
  speaking: DraftSpeaking | null;
  parents: { tips: EnVi[]; ask_your_child: EnVi[]; next_lesson: EnVi };
  homework: { homework_id: string | null; title: string; due_date: string | null }[];
  photos: DraftPhoto[];
  quiz: { title: string; questions: QuizQuestion[]; level?: QuizLevel };
  sources: Record<string, unknown>;
}

/** The review screen's additions to the draft. */
export interface Review {
  /** student_id -> the teacher's own line for that child. */
  comments: Record<string, string>;
  /** Children left out of the report (e.g. absent); everyone else gets a part. */
  excluded: string[];
  quiz: { include: boolean; due_date: string | null; points: number | null; body: string | null };
}

export interface ApprovalRecords {
  sessionId: string;
  /** Children enrolled in the class on the lesson's date. */
  enrolled: string[];
  /** student_work id -> the child it belongs to. */
  workOwner: Record<string, string>;
  /** This lesson's photo ids. */
  lessonPhotoIds: string[];
  model: string | null;
}

export interface ApprovalArgs {
  p_session: string;
  p_class_part: Record<string, unknown>;
  p_staff_part: Record<string, unknown>;
  p_students: { student_id: string; part: Record<string, unknown> }[];
  p_photo_ids: string[];
  p_quiz: Record<string, unknown> | null;
}

// ------------------------------------------------------------------ reading

const str = (v: unknown): string => (typeof v === "string" ? v : "");
const num = (v: unknown, d = 0): number => (typeof v === "number" && Number.isFinite(v) ? v : d);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const enVi = (v: unknown): EnVi => { const o = obj(v); return { en: str(o.en), vi: str(o.vi) }; };
const MET: Met[] = ["yes", "partly", "no", "unknown"];
const KINDS: QuizKind[] = ["choice", "gap", "order", "fix", "transform", "combine", "write", ...FLOOR_KINDS];

const PART_TEXT = ["highlight", "highlight_vi", "progress", "progress_vi", "focus_next", "focus_next_vi", "home", "home_vi"] as const;
const readTaps = (v: unknown) => arr(v).map((t) => ({ chip: str(obj(t).chip), target: str(obj(t).target) })).filter((t) => t.chip);

/** Whatever is saved in lesson_report_drafts.body, as a complete Draft (missing parts empty). */
export function readDraft(body: unknown): Draft {
  const b = obj(body);
  const lesson = obj(b.lesson);
  const parents = obj(b.parents);
  const quiz = obj(b.quiz);
  return {
    schema: str(b.schema),
    lesson: { title: str(lesson.title), title_vi: str(lesson.title_vi), summary: str(lesson.summary), summary_vi: str(lesson.summary_vi) },
    objectives: arr(b.objectives).map((v) => {
      const o = obj(v);
      return { text: str(o.text), text_vi: str(o.text_vi), met: (MET.includes(o.met as Met) ? o.met : "unknown") as Met, evidence: str(o.evidence) };
    }),
    taught: arr(b.taught).map((v) => { const o = obj(v); return { topic: str(o.topic), detail: str(o.detail), detail_vi: str(o.detail_vi) }; }),
    words: arr(b.words).map((v) => { const o = obj(v); return { en: str(o.en), vi: str(o.vi), example: str(o.example) }; }),
    structures: arr(b.structures).map((v) => { const o = obj(v); return { pattern: str(o.pattern), example: str(o.example) }; }),
    activities: arr(b.activities).map((v) => { const o = obj(v); return { name: str(o.name), description: str(o.description), description_vi: str(o.description_vi) }; }),
    gaps: arr(b.gaps).map((v) => {
      const g = obj(v);
      return { issue: str(g.issue), kind: str(g.kind), who: str(g.who), suggestion: str(g.suggestion),
        evidence: arr(g.evidence).map((e) => ({ t: num(obj(e).t), quote: str(obj(e).quote) })) };
    }),
    class_focus: arr(b.class_focus).map(enVi),
    speaking: readSpeaking(b.speaking),
    students: arr(b.students).map((v) => {
      const s = obj(v);
      return {
        student_id: str(s.student_id), highlight: str(s.highlight), highlight_vi: str(s.highlight_vi),
        focus_next: str(s.focus_next), focus_next_vi: str(s.focus_next_vi),
        progress: str(s.progress), progress_vi: str(s.progress_vi), home: str(s.home), home_vi: str(s.home_vi),
        taps: readTaps(s.taps),
        auto: s.auto && typeof s.auto === "object" ? Object.fromEntries(PART_TEXT.map((k) => [k, str(obj(s.auto)[k])])) as DraftStudent["auto"] : null,
        tap_context: s.tap_context && typeof s.tap_context === "object" ? {
          attendance: str(obj(s.tap_context).attendance), last_focus: str(obj(s.tap_context).last_focus), last_focus_vi: str(obj(s.tap_context).last_focus_vi),
          history: arr(obj(s.tap_context).history).map((h) => ({ date: str(obj(h).date), taps: readTaps(obj(h).taps) })),
        } : null,
        work_ids: arr(s.work_ids).map(str).filter(Boolean), points: num(s.points), attendance: str(s.attendance) || "unknown",
        name_moments: arr(s.name_moments).map((m) => {
          const o = obj(m);
          const d: NameMoment["decision"] = o.decision === "accepted" || o.decision === "deleted" ? o.decision : null;
          return { t: num(o.t), quote: str(o.quote), why: str(o.why), decision: d };
        }),
        ...(readChildEvidence(s.evidence) ? { evidence: readChildEvidence(s.evidence)! } : {}),
      };
    }).filter((s) => s.student_id),
    parents: { tips: arr(parents.tips).map(enVi), ask_your_child: arr(parents.ask_your_child).map(enVi), next_lesson: enVi(parents.next_lesson) },
    homework: arr(b.homework).map((v) => {
      const h = obj(v);
      return { homework_id: str(h.homework_id) || null, title: str(h.title), due_date: str(h.due_date) || null };
    }),
    photos: arr(b.photos).map((v) => {
      const p = obj(v);
      return { photo_id: str(p.photo_id), share: p.share === true, caption: str(p.caption), caption_vi: str(p.caption_vi) };
    }).filter((p) => p.photo_id),
    quiz: {
      title: str(quiz.title) || "Lesson review",
      questions: arr(quiz.questions).map((v, i) => {
        const q = obj(v);
        return {
          id: str(q.id) || `q${i + 1}`, kind: (KINDS.includes(q.kind as QuizKind) ? q.kind : "choice") as QuizKind,
          prompt: str(q.prompt), prompt_vi: str(q.prompt_vi), options: arr(q.options).map(str), answer: str(q.answer),
          ...(Array.isArray(q.accept) ? { accept: arr(q.accept).map(str) } : {}),
          explain: str(q.explain), explain_vi: str(q.explain_vi), objective: num(q.objective),
          ...(str(q.start) ? { start: str(q.start) } : {}),
          ...(q.kind === "write" ? {
            frames: arr(q.frames).map(str), min_words: num(q.min_words), min_sentences: num(q.min_sentences),
            checks: arr(q.checks).map((c) => { const o = obj(c); return { label: str(o.label), label_vi: str(o.label_vi), any: arr(o.any).map(str) }; }),
          } : {}),
          ...(str(q.recycled_from) ? { recycled_from: str(q.recycled_from) } : {}),
          ...(q.kind === "listen" ? { heard: str(q.heard), show: (q.show === "word" ? "word" : "picture") as "picture" | "word" } : {}),
          ...(q.kind === "say" && str(q.picture) ? { picture: str(q.picture) } : {}),
        };
      }),
      ...(readQuizLevel(quiz.level) ? { level: readQuizLevel(quiz.level)! } : {}),
    },
    sources: obj(b.sources),
  };
}

const EVIDENCE_LEVELS: ChildEvidence["level"][] = ["rich", "some", "thin", "none", "absent"];
const EVIDENCE_BY: ChildEvidence["by"][] = ["model", "rules", "tap", "records", "none"];
const EVIDENCE_HOW: ChildEvidenceUse["how"][] = ["named", "tapped", "mic", "teacher", "work", "points"];

function readChildEvidence(v: unknown): ChildEvidence | null {
  const e = obj(v);
  if (!EVIDENCE_BY.includes(e.by as ChildEvidence["by"])) return null;
  return {
    level: (EVIDENCE_LEVELS.includes(e.level as ChildEvidence["level"]) ? e.level : "none") as ChildEvidence["level"],
    by: e.by as ChildEvidence["by"],
    focus_by: e.focus_by === "model" || e.focus_by === "records" ? e.focus_by : "",
    used: arr(e.used).map((x) => {
      const o = obj(x);
      const how = (EVIDENCE_HOW.includes(o.how as ChildEvidenceUse["how"]) ? o.how : "named") as ChildEvidenceUse["how"];
      return { t: num(o.t, -1), quote: str(o.quote), how, ...(str(o.after) ? { after: str(o.after) } : {}) };
    }).filter((x) => x.quote),
    maybe: arr(e.maybe).map((x) => ({ t: num(obj(x).t, -1), text: str(obj(x).text) })).filter((x) => x.text),
    recall: arr(e.recall).map((x) => ({ t: num(obj(x).t, -1), text: str(obj(x).text), how: (obj(x).how === "work" ? "work" : "teacher") as "teacher" | "work" })).filter((x) => x.text),
    note: str(e.note),
  };
}

function readQuizLevel(v: unknown): QuizLevel | null {
  const l = obj(v);
  if (!Number.isFinite(l.level)) return null;
  const m = obj(l.made);
  return {
    level: num(l.level), base: num(l.base), step: num(l.step), band: str(l.band), why: arr(l.why).map(str).filter(Boolean),
    made: { questions: num(m.questions), warm: num(m.warm), fix: num(m.fix), stretch: num(m.stretch), write: num(m.write),
      ...(Object.keys(obj(m.floor)).length ? { floor: { listen: num(obj(m.floor).listen), match: num(obj(m.floor).match),
        trace: num(obj(m.floor).trace), copy: num(obj(m.floor).copy), say: num(obj(m.floor).say) } } : {}),
      ...(Object.keys(obj(m.bridge)).length ? { bridge: { listen: num(obj(m.bridge).listen), say: num(obj(m.bridge).say) } } : {}) },
    left_out: arr(l.left_out).map((x) => { const o = obj(x); return { kind: str(o.kind), prompt: str(o.prompt), why: str(o.why) }; }).filter((x) => x.why),
  };
}

function readSpeaking(v: unknown): DraftSpeaking | null {
  const s = obj(v);
  if (!Object.keys(s).length) return null;
  return {
    from_s: num(s.from_s), to_s: num(s.to_s), complete: s.complete === true, incomplete_reason: str(s.incomplete_reason) || null,
    graded: arr(s.graded).map((x) => {
      const g = obj(x);
      return {
        student_id: str(g.student_id), average: num(g.average), score: num(g.score), words: num(g.words), comment: str(g.comment),
        criteria: arr(g.criteria).map((c) => { const o = obj(c); return { criterion: str(o.criterion), score: num(o.score), t: num(o.t), quote: str(o.quote) }; }),
      };
    }).filter((g) => g.student_id),
    not_graded: arr(s.not_graded).map((x) => ({ student_id: str(obj(x).student_id), reason: str(obj(x).reason) })).filter((g) => g.student_id),
  };
}

// ------------------------------------------------------------------ checking before approval

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).sort().join(" ");

/** Why one question cannot be set as it stands (null: it can). */
export function questionProblem(q: QuizQuestion): string | null {
  if (!q.prompt.trim()) return "has no question";
  const opts = q.options.map((o) => o.trim()).filter(Boolean);
  // A match's answer is its words in order: the app writes it (cleanQuestion), so there is nothing to type.
  if (q.kind === "match") return opts.length < 2 ? "needs at least two words to match" : new Set(opts.map((o) => o.toLowerCase())).size < opts.length ? "has the same word twice" : null;
  if (!q.answer.trim()) return q.kind === "say" ? "has no model answer" : "has no answer";
  if (q.kind === "listen") {
    if (opts.length < 2) return "needs at least two things to choose from";
    if (!opts.includes(q.answer.trim())) return "its answer is not one of the choices";
  }
  if ((q.kind === "trace" || q.kind === "copy") && q.answer.trim().split(/\s+/).length > 2) return `has more than a word to ${q.kind}`;
  if (q.kind === "choice") {
    if (opts.length < 2) return "needs at least two choices";
    if (!opts.includes(q.answer.trim())) return "its answer is not one of the choices";
  }
  if (q.kind === "order") {
    if (opts.length < 2) return "needs at least two pieces";
    if (words(opts.join(" ")) !== words(q.answer)) return "its pieces do not make the answer";
  }
  if (q.kind === "fix" && sentence(q.prompt).endsWith(sentence(q.answer))) return "has the same sentence as its answer: nothing to fix";
  if (q.kind === "transform" && q.start?.trim() && !`${sentence(q.answer)} `.startsWith(`${sentence(q.start)} `)) return "has an answer that does not begin with its start words";
  if (q.kind === "write") {
    if (!(q.min_words && q.min_words > 0)) return "needs a number of words";
    if ((q.checks ?? []).some((c) => !c.label.trim() || !c.any.some((a) => a.trim()))) return "has a check without a label or words to look for";
  }
  return null;
}

/** Roughly the database's sentence rule, for the checks above only (the database marks). */
const sentence = (s: string) => s.toLowerCase().replace(/[\u2019\u2018]/g, "'").replace(/[^\p{L}\p{N}' ]+/gu, " ").replace(/\s+/g, " ").trim();

/** What stops this review from being approved. Empty: it may be approved. */
export function approvalProblems(d: Draft, r: Review): string[] {
  const out: string[] = [];
  const objectives = d.objectives.filter((o) => o.text.trim());
  if (objectives.length < 2 || objectives.length > 4) out.push("Keep 2 to 4 objectives.");
  if (!d.lesson.summary.trim()) out.push("The lesson needs a summary.");
  const pending = d.students.filter((s) => !r.excluded.includes(s.student_id))
    .reduce((n, s) => n + s.name_moments.filter((m) => !m.decision).length, 0);
  if (pending) out.push(`Accept or delete ${pending} name suggestion${pending === 1 ? "" : "s"}.`);
  if (r.quiz.include) {
    if (d.quiz.questions.length < 1 || d.quiz.questions.length > 15) out.push("A review quiz has 1 to 15 questions.");
    d.quiz.questions.forEach((q, i) => { const p = questionProblem(q); if (p) out.push(`Question ${i + 1} ${p}.`); });
  }
  return out;
}

// ------------------------------------------------------------------ the mapping

const pair = (p: EnVi) => ({ en: p.en, vi: p.vi });
const keep = <T>(xs: T[], has: (x: T) => boolean) => xs.filter(has);

function cleanQuestion(q: QuizQuestion, i: number) {
  const kind = q.kind;
  const accepts = kind === "gap" || SENTENCE_KINDS.includes(kind);
  return {
    id: `q${i + 1}`, kind, prompt: q.prompt.trim(), prompt_vi: q.prompt_vi.trim(),
    options: kind === "choice" || kind === "order" || kind === "listen" || kind === "match" ? q.options.map((o) => o.trim()).filter(Boolean) : [],
    // A match is marked as the words in the pictures' order, joined by one space (lesson_quiz_mark).
    answer: kind === "match" ? q.options.map((o) => o.trim()).filter(Boolean).join(" ") : q.answer.trim(),
    ...(kind === "listen" ? { heard: (q.heard ?? "").trim() || q.answer.trim(), show: q.show === "word" ? "word" : "picture" } : {}),
    ...(kind === "say" && q.picture?.trim() ? { picture: q.picture.trim().toLowerCase() } : {}),
    ...(accepts && q.accept?.length ? { accept: q.accept.map((a) => a.trim()).filter(Boolean) } : {}),
    ...(kind === "transform" && q.start?.trim() ? { start: q.start.trim() } : {}),
    ...(kind === "write" ? {
      frames: (q.frames ?? []).map((f) => f.trim()).filter(Boolean),
      min_words: Math.max(1, Math.trunc(q.min_words || 0)), min_sentences: Math.max(1, Math.trunc(q.min_sentences || 1)),
      checks: (q.checks ?? []).map((c) => ({ label: c.label.trim(), label_vi: c.label_vi.trim(), any: c.any.map((a) => a.trim()).filter(Boolean) }))
        .filter((c) => c.label && c.any.length),
    } : {}),
    ...(q.recycled_from ? { recycled_from: q.recycled_from } : {}),
    explain: q.explain.trim(), explain_vi: q.explain_vi.trim(), objective: Math.max(0, Math.trunc(q.objective || 0)),
  };
}

/** The questions as HTML for the assignment's description (never the answers): one paragraph per question, choices on their own lines. */
export function quizBodyText(questions: QuizQuestion[]): string {
  const esc = (t: string) => String(t ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return questions.map((q, i) => {
    const lines = [`<strong>${i + 1}. ${esc(q.prompt)}</strong>${q.prompt_vi ? `<br>${esc(q.prompt_vi)}` : ""}`];
    if (q.kind === "choice" && q.options?.length) q.options.forEach((o, j) => lines.push(`${String.fromCharCode(65 + j)}. ${esc(o)}`));
    if (q.kind === "order" && q.options?.length) lines.push(`Put in order: ${q.options.map(esc).join(" / ")}`);
    if (q.kind === "listen") lines.push(q.show === "word"
      ? (q.options?.some((o) => o.trim().split(/\s+/).length > 1) ? "Listen and choose." : "Listen and choose the word.")
      : "Listen and choose the picture.");
    if (q.kind === "match" && q.options?.length) lines.push(`Words: ${q.options.map(esc).join(" / ")}`);
    if ((q.kind === "trace" || q.kind === "copy") && q.answer) lines.push(esc(q.answer));
    if (q.kind === "say") lines.push("Answer aloud.");
    if (q.kind === "fix") lines.push("Find the mistake and write the sentence again.");
    if (q.kind === "transform" && q.start) lines.push(`Start with: ${esc(q.start)} ...`);
    if (q.kind === "write") {
      if (q.frames?.length) lines.push(`Starters: ${q.frames.map(esc).join(" / ")}`);
      lines.push(`At least ${q.min_sentences || 1} sentences and ${q.min_words || 0} words.`);
      (q.checks ?? []).forEach((c) => lines.push(`- ${esc(c.label)}`));
    }
    return `<p>${lines.join("<br>")}</p>`;
  }).join("");
}

/** approve_lesson_report's arguments, exactly as docs/LESSON_REPORTS.md says. */
export function buildApproval(d: Draft, r: Review, rec: ApprovalRecords): ApprovalArgs {
  const enrolled = new Set(rec.enrolled);
  const lessonPhotos = new Set(rec.lessonPhotoIds);
  const shared = d.photos.filter((p) => p.share && lessonPhotos.has(p.photo_id));

  const p_class_part = {
    schema: CLASS_PART_SCHEMA,
    lesson: { title: d.lesson.title, title_vi: d.lesson.title_vi, summary: d.lesson.summary, summary_vi: d.lesson.summary_vi },
    objectives: keep(d.objectives, (o) => !!o.text.trim()).map((o) => ({ text: o.text, text_vi: o.text_vi, met: o.met })),
    taught: d.taught.map((t) => ({ topic: t.topic, detail: t.detail, detail_vi: t.detail_vi })),
    words: d.words.map((w) => ({ en: w.en, vi: w.vi, example: w.example })),
    structures: d.structures.map((s) => ({ pattern: s.pattern, example: s.example })),
    activities: d.activities.map((a) => ({ name: a.name, description: a.description, description_vi: a.description_vi })),
    class_focus: d.class_focus.map(pair),
    parents: { tips: d.parents.tips.map(pair), ask_your_child: d.parents.ask_your_child.map(pair), next_lesson: pair(d.parents.next_lesson) },
    homework: d.homework.map((h) => ({ homework_id: h.homework_id, title: h.title, due_date: h.due_date })),
    photo_captions: Object.fromEntries(shared.map((p) => [p.photo_id, { caption: p.caption, caption_vi: p.caption_vi }])),
  };

  const included = d.students.filter((s) => enrolled.has(s.student_id) && !r.excluded.includes(s.student_id));
  const leftOut = [...new Set(d.students.filter((s) => enrolled.has(s.student_id) && leftOutOnPurpose(s, r)).map((s) => s.student_id))];
  const p_staff_part = {
    gaps: d.gaps.map((g) => ({ issue: g.issue, kind: g.kind, who: g.who, evidence: g.evidence.map((e) => ({ t: e.t, quote: e.quote })), suggestion: g.suggestion })),
    name_moments_accepted: included.flatMap((s) => s.name_moments.filter((m) => m.decision === "accepted")
      .map((m) => ({ student_id: s.student_id, t: m.t, quote: m.quote }))),
    // Staff only, like gaps: a grade of a child's speech is never in a family's part. Left-out children are left out here too.
    ...(d.speaking ? { speaking_end: {
      from_s: d.speaking.from_s, to_s: d.speaking.to_s, complete: d.speaking.complete, incomplete_reason: d.speaking.incomplete_reason,
      graded: d.speaking.graded.filter((g) => enrolled.has(g.student_id) && !r.excluded.includes(g.student_id)),
      not_graded: d.speaking.not_graded.filter((g) => enrolled.has(g.student_id) && !r.excluded.includes(g.student_id)),
    } } : {}),
    // What each child's part stood on when it was approved (the lines quoted, with their times), for whoever asks later
    // why a report said something. Staff only, like the rest of this part; only when the draft carries it.
    ...(included.some((s) => s.evidence) ? { children_evidence: included.filter((s) => s.evidence).map((s) => ({
      student_id: s.student_id, level: s.evidence!.level, by: s.evidence!.by,
      used: s.evidence!.used.map((u) => ({ t: u.t, quote: u.quote, how: u.how })),
    })) } : {}),
    // Who the teacher left out on purpose, so the server can tell it from a child the register gained since (20270102020000).
    ...(leftOut.length ? { left_out: leftOut } : {}),
    sources: d.sources,
    model: rec.model,
  };

  const seen = new Set<string>();
  const p_students = included.filter((s) => (seen.has(s.student_id) ? false : (seen.add(s.student_id), true))).map((s) => ({
    student_id: s.student_id,
    part: {
      highlight: s.highlight, highlight_vi: s.highlight_vi, focus_next: s.focus_next, focus_next_vi: s.focus_next_vi,
      progress: s.progress ?? "", progress_vi: s.progress_vi ?? "", home: s.home ?? "", home_vi: s.home_vi ?? "",
      attendance: s.attendance, points: s.points,
      work_ids: [...new Set(s.work_ids)].filter((w) => rec.workOwner[w] === s.student_id),
      teacher_comment: (r.comments[s.student_id] ?? "").trim(),
    },
  }));

  const p_quiz = r.quiz.include && d.quiz.questions.length
    ? {
      title: d.quiz.title.trim() || "Lesson review",
      body: r.quiz.body?.trim() ? r.quiz.body : quizBodyText(d.quiz.questions),
      ...(r.quiz.due_date ? { due_date: r.quiz.due_date } : {}),
      ...(r.quiz.points !== null && r.quiz.points !== undefined ? { points: r.quiz.points } : {}),
      questions: d.quiz.questions.map(cleanQuestion),
    }
    : null;

  return { p_session: rec.sessionId, p_class_part, p_staff_part, p_students, p_photo_ids: shared.map((p) => p.photo_id), p_quiz };
}

// ------------------------------------------------------------------ sending it (Aurelia C8, R11 Major 1)

/**
 * The guarded approval (migrations 20261202130000 and 20261202160000, live since 4 Dec 2026): approve_lesson_report's
 * arguments plus `p_expected_approved_at`, the approval time the page read just before (null: it saw none). When the
 * report's approval is no longer that one it writes nothing and refuses with APPROVAL_CHANGED (PT409, an HTTP 409);
 * otherwise it answers the report, its review homework and `approved_at`. It is the only approval a signed-in account can
 * call: 20261202160000 took approve_lesson_report away from them, so the page has no other way to approve.
 */
export const GUARDED_APPROVE_RPC = "approve_lesson_report_if_unchanged";

/**
 * The guard's refusal: the report was approved again since the page read it, and nothing was written. Read from its
 * message, so both of its codes are one refusal: 40001 (20261202130000) and PT409, an HTTP 409 (20261202160000). A real
 * serialization failure (40001 without the words) is not this.
 */
export function isApprovalChanged(e: unknown): boolean {
  if (!e || typeof e !== "object") return false;
  const { code, message } = e as { code?: unknown; message?: unknown };
  const words = String(message ?? "");
  return /^APPROVAL_CHANGED/.test(words) || (code === "40001" && words.includes("APPROVAL_CHANGED"));
}

// ------------------------------------------------------------------ live attendance meaning & sync (20270102020000)

export type CanonicalAttendance = "present" | "late" | "absent" | "excused";
export type RegisterMark = "Present" | "Late" | "Absent" | "Excused";

/** Canonical attendance meaning across draft, p_students, family labels, and public.attendance rows. */
export function canonicalAttendance(raw: unknown, presentFlag?: unknown): CanonicalAttendance | null {
  if (typeof raw === "string") {
    const clean = raw.toLowerCase().replace(/[^a-z]+/g, " ").trim();
    if (clean === "present" || clean === "in class" || clean === "attended" || clean === "here") return "present";
    if (clean === "late" || clean === "tardy" || clean === "came late" || clean === "came a little late") return "late";
    if (clean === "excused" || clean === "absent excused" || clean === "excused absence" || clean === "excused absent") return "excused";
    if (clean === "absent" || clean === "unexcused" || clean === "absent unexcused" || clean === "unexcused absence" || clean === "unexcused absent") return "absent";
    if (clean) return null;
  }
  if (typeof presentFlag === "boolean") return presentFlag ? "present" : "absent";
  return null;
}

export function toRegisterMark(c: CanonicalAttendance): RegisterMark {
  if (c === "present") return "Present";
  if (c === "late") return "Late";
  if (c === "excused") return "Excused";
  return "Absent";
}

/** Whether an error is the server's PT409 ATTENDANCE_CHANGED refusal. */
export function isAttendanceChanged(e: unknown): boolean {
  if (!e || typeof e !== "object") return false;
  const { message } = e as { message?: unknown };
  return /^ATTENDANCE_CHANGED\b/.test(String(message ?? ""));
}

export interface AttendanceDiffItem {
  student_id: string;
  from: string;
  to: string;
}

/**
 * Left out by the teacher's own tick: the child was there, and the teacher gives this family no part. A child left out
 * because the draft says Absent (or has no mark) was not decided by a person, so the register may still bring them back.
 */
export function leftOutOnPurpose(s: Pick<DraftStudent, "student_id" | "attendance">, r: Pick<Review, "excluded">): boolean {
  const mark = canonicalAttendance(s.attendance);
  return r.excluded.includes(s.student_id) && mark !== null && mark !== "absent";
}

const markWord = (raw: unknown) => {
  const c = canonicalAttendance(raw);
  return c ? toRegisterMark(c) : "Not marked";
};

/**
 * What approval would send against the lesson's live register, by meaning: one entry per child who differs. The same
 * rule as approve_lesson_report_if_unchanged. Children not enrolled on the day are skipped (they can have no part).
 */
export function diffDraftAttendance(
  d: Draft,
  r: Review,
  live: { student_id: string; status: string }[],
  enrolled?: string[],
): AttendanceDiffItem[] {
  const out: AttendanceDiffItem[] = [];
  const counts = (id: string) => !enrolled || enrolled.includes(id);
  const byDraft = new Map<string, DraftStudent>();
  for (const s of d.students) if (s.student_id && !byDraft.has(s.student_id)) byDraft.set(s.student_id, s);
  const register = new Map(live.filter((row) => row.student_id).map((row) => [row.student_id, row.status]));

  for (const [id, status] of register) {
    if (!counts(id)) continue;
    const s = byDraft.get(id);
    if (!s) { out.push({ student_id: id, from: "Not in draft", to: markWord(status) }); continue; }
    if (leftOutOnPurpose(s, r)) continue;
    const now = canonicalAttendance(status), then = canonicalAttendance(s.attendance);
    if (now === null || now !== then) out.push({ student_id: id, from: markWord(s.attendance), to: markWord(status) });
    else if (now !== "absent" && r.excluded.includes(id)) out.push({ student_id: id, from: "Left out", to: markWord(status) });
  }
  for (const [id, s] of byDraft) {
    if (register.has(id) || !counts(id) || r.excluded.includes(id)) continue;
    out.push({ student_id: id, from: markWord(s.attendance), to: "Not on the register" });
  }
  return out;
}

/**
 * "Use the register": changes ONLY the marks, and who is left out where the mark's meaning changed (now absent: left out,
 * as when a draft loads; was absent or unmarked, now there: back in). A teacher's own choice to leave a child out, or to
 * give an absent child a part, stays. Nobody's words are removed: a child no longer on the register keeps theirs, left
 * out. Comments, highlights, photos and the quiz are the same character by character.
 *
 * `again` (2 Jan 2027; the page passes tapStudent) gives each child whose mark changed the lines that go with the
 * new mark: now absent, the lines the app or a tap wrote go and what the teacher typed
 * stays; marked present again, they come back. Without it no text changes.
 */
export function applyRegisterToDraft(
  d: Draft,
  r: Review,
  live: { student_id: string; status: string }[],
  enrolled?: string[],
  again: (s: DraftStudent) => DraftStudent = (s) => s,
): { draft: Draft; review: Review } {
  const register = new Map(live.filter((row) => row.student_id).map((row) => [row.student_id, row.status]));
  const excluded = new Set(r.excluded);
  const known = new Set(d.students.map((s) => s.student_id));
  const students = d.students.map((s) => {
    const status = register.get(s.student_id);
    if (status === undefined) { excluded.add(s.student_id); return { ...s, attendance: "unknown" }; }
    const now = canonicalAttendance(status), then = canonicalAttendance(s.attendance);
    if (now === then) return s;
    if (now === "absent") excluded.add(s.student_id);
    else if (!leftOutOnPurpose(s, r)) excluded.delete(s.student_id);
    return again({ ...s, attendance: now ? toRegisterMark(now) : "unknown" });
  });
  for (const [id, status] of register) {
    if (known.has(id) || (enrolled && !enrolled.includes(id))) continue;
    const now = canonicalAttendance(status);
    if (now === "absent") excluded.add(id);
    students.push(again({
      student_id: id, highlight: "", highlight_vi: "", progress: "", progress_vi: "", focus_next: "", focus_next_vi: "", home: "", home_vi: "",
      taps: [], auto: null, tap_context: null, work_ids: [], points: 0,
      attendance: now ? toRegisterMark(now) : "unknown", name_moments: [],
    }));
  }
  return { draft: { ...d, students }, review: { ...r, excluded: [...excluded] } };
}

/** What an approval answers: the report, its review homework, and when it was approved. */
export interface ApprovalSent { report_id: string; homework_id: string | null; approved_at?: string | null }

/** A PostgREST call as the caller (supabase.rpc), as this module needs it. */
export type ApprovalRpc = (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: unknown }>;

/**
 * Send the approval: the guarded function, with the approval time the page just read, exactly as PostgREST gave it. Any
 * error, its refusal included, is thrown as it came and is never retried, and nothing else is called (C11, R14-LI-AUTH
 * Minor 1: the old fallback to approve_lesson_report on PGRST202 is gone with the old function's grant).
 */
export async function sendApproval(rpc: ApprovalRpc, args: ApprovalArgs, expectedApprovedAt: string | null): Promise<ApprovalSent> {
  // The name is written out (not the constant above) so scripts/pgtest/money-write-paths.test.mjs sees the call.
  const guarded = await rpc("approve_lesson_report_if_unchanged", { ...args, p_expected_approved_at: expectedApprovedAt });
  if (guarded.error) throw guarded.error;
  return { ...(guarded.data as ApprovalSent) };
}
