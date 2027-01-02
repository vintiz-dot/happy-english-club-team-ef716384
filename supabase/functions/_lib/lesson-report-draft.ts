/**
 * _lib/lesson-report-draft.ts - what lesson-report-draft asks Claude for, and
 * how the reply is checked before it is saved (docs/LESSON_REPORTS.md, "The
 * draft body").
 *
 * THE MODEL WRITES WORDS; THE RECORDS DECIDE FACTS. Attendance, points, the
 * homework set that day and which photos exist come from the app's records,
 * never from the reply. Anything in the reply that points at a record - a
 * child, a piece of work, a photo - is kept only if it is that record:
 *   - a child part only for a child enrolled in the class on the lesson's date;
 *   - a work id only if it is THAT child's own student_work from the lesson;
 *   - a photo id only if it is one of this lesson's photos;
 *   - a quoted transcript line (gap evidence, a name moment) only if the line
 *     is in the transcript, and it carries the line's own time, not the model's.
 * A name moment is a staff-only suggestion; with no transcript there are none.
 *
 * Imports nothing, so scripts/pgtest/lesson-report-approval.test.mjs runs it
 * in Node.
 */

export const DRAFT_SCHEMA_ID = "hec-lesson-report-draft/1";

/** m = the child the teacher tapped as speaking (lesson monitor lines only); student = verified student speech; unsure = the machine doubted the words. */
export interface TranscriptLine { t: number; text: string; teacher: boolean; student?: boolean; m?: string; unsure?: boolean }
export interface DraftContext {
  enrolled: Set<string>;
  /** student_work id -> the child it belongs to (student_id), lesson window only. */
  workOwner: Map<string, string>;
  /** this lesson's photo ids -> their kind and the staff caption. */
  photos: Map<string, { kind: string; caption: string | null }>;
  attendance: Map<string, string>;
  points: Map<string, number>;
  homework: { homework_id: string; title: string; due_date: string | null }[];
  transcript: TranscriptLine[] | null;
  /** Why there is no transcript, for `sources` (null when there is one). */
  transcriptNote: string | null;
  workCount: number;
  /** The end-of-lesson speaking evidence (speakingEvidence), or null when there is none to grade. */
  speaking?: SpeakingEvidence | null;
  /** How hard the quiz is (quiz-level.ts quizPlan); FALLBACK_PLAN when absent. */
  quizPlan?: QuizPlanLike | null;
  /** The words that have a real photo (picture-words.ts), for the youngest classes' quiz; absent: none is checked. */
  pictureWords?: string[] | null;
}

const MET = ["yes", "partly", "no", "unknown"];
const GAP_KINDS = ["misconception", "gap", "grammar", "vocabulary", "pronunciation"];
const ATTENDANCE = ["Present", "Late", "Absent", "Excused"];
/**
 * Review quiz kinds (docs/LESSON_REPORTS.md, "The review quiz"). choice / gap / order recognise;
 * fix / transform / combine make the child WRITE a whole sentence (marked by the sentence rule in
 * lesson_quiz_mark: contractions and punctuation do not matter); write is a short guided paragraph
 * marked against its checks (length, sentences, must-use words). Owner, 9 Dec 2026: homework must
 * grill grammar and writing, not only recognise words.
 */
const QUIZ_KINDS = ["choice", "gap", "order", "fix", "transform", "combine", "write", "listen", "match", "trace", "copy", "say"];
const SENTENCE_KINDS = ["fix", "transform", "combine"];
/**
 * The kinds for children who cannot read or write yet (quiz-level.ts QuizFloor; owner's research review, 11 Dec
 * 2026): listen (hear a word, choose its picture), match (pictures to words), trace, copy and say. A class on the
 * floor gets only these; a class above it gets none of them.
 */
export const FLOOR_KINDS = ["listen", "match", "trace", "copy", "say"];
/** The two floor kinds a first-sentences class keeps beside the written ladder (quiz-level.ts BRIDGE): harder. */
export const BRIDGE_KINDS = ["listen", "say"];
/** How many questions a quiz may have (the database allows 1 to 15; quiz-level.ts asks for 8 to 12). */
export const QUIZ_MAX = 12;
export const SPEAKING_CRITERIA = ["fluency", "accuracy", "vocabulary", "interaction"];
/** Photos a family may be shown by default: material, not children. The teacher decides. */
const SHARE_BY_DEFAULT = new Set(["screen", "whiteboard", "worksheet", "material"]);

const str = (v: unknown, max = 2000): string => (typeof v === "string" ? v.trim().slice(0, max) : "");
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const enVi = (v: unknown) => { const o = obj(v); return { en: str(o.en, 600), vi: str(o.vi, 600) }; };
const fold = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}']+/gu, " ").replace(/\s+/g, " ").trim();

// ------------------------------------------------------------------ the planned lesson

/** A curriculum_lessons row as the draft function reads it (the fields it uses). */
export interface CurriculumLessonRow {
  curriculum?: unknown; level?: unknown; unit_from?: unknown; unit_to?: unknown; lesson?: unknown; sb_page?: unknown;
  objectives?: unknown; vocabulary?: unknown; words_in_context?: unknown; reading_strategy?: unknown; grammar?: unknown;
  focus?: unknown; big_question?: unknown;
}

const strList = (v: unknown, n: number, max = 200) =>
  arr(v).map((x) => str(x, max)).filter(Boolean).slice(0, n);

/**
 * What the session's plan tells the model: the course book lesson(s) the
 * teacher said this lesson covered, trimmed to short, labelled facts. Rows
 * that are not a curriculum lesson are dropped; an empty plan is null, so the
 * evidence simply has no planned_lessons.
 */
export function plannedLessons(rows: unknown) {
  const out = arr(rows)
    .map((r) => obj(r) as CurriculumLessonRow)
    .filter((r) => str(r.lesson) && Number.isInteger(r.level) && Number.isInteger(r.unit_from))
    .slice(0, 4)
    .map((r) => {
      const from = r.unit_from as number;
      const to = Number.isInteger(r.unit_to) ? (r.unit_to as number) : from;
      const focus = Object.fromEntries(Object.entries(obj(r.focus)).map(([k, v]) => [k, str(v, 240)]).filter(([, v]) => v));
      return {
        book: str(r.curriculum) === "oxford-discover-2e" ? `Oxford Discover (2nd edition) Level ${r.level}`
          // Reach Higher splits a level into two books: Units 1-4 are "A", 5-8 "B".
          : str(r.curriculum) === "reach-higher" ? `Reach Higher ${r.level}${from <= 4 ? "A" : "B"}`
          : `${str(r.curriculum, 60)} Level ${r.level}`,
        unit: to > from ? `Units ${from} and ${to}` : `Unit ${from}`,
        lesson: str(r.lesson, 40),
        student_book_page: Number.isInteger(r.sb_page) ? r.sb_page : null,
        big_question: str(r.big_question, 160) || null,
        objectives: strList(r.objectives, 6, 300),
        vocabulary: strList(r.vocabulary, 20, 60),
        words_in_context: strList(r.words_in_context, 12, 60),
        reading_strategy: str(r.reading_strategy, 120) || null,
        grammar: str(r.grammar, 160) || null,
        focus,
      };
    });
  return out.length ? out : null;
}

// ------------------------------------------------------------------ the JSON schema

const S = { type: "string" };
const object = (props: Record<string, unknown>) => ({
  type: "object", additionalProperties: false, required: Object.keys(props), properties: props,
});
const list = (items: unknown) => ({ type: "array", items });
const pair = object({ en: S, vi: S });
const quote = object({ t: { type: "number" }, quote: S });

export const DRAFT_JSON_SCHEMA = object({
  lesson: object({ title: S, title_vi: S, summary: S, summary_vi: S }),
  objectives: list(object({ text: S, text_vi: S, met: { type: "string", enum: MET }, evidence: S })),
  taught: list(object({ topic: S, detail: S, detail_vi: S })),
  words: list(object({ en: S, vi: S, example: S })),
  structures: list(object({ pattern: S, example: S })),
  activities: list(object({ name: S, description: S, description_vi: S })),
  gaps: list(object({
    issue: S, kind: { type: "string", enum: GAP_KINDS }, who: { type: "string", enum: ["class", "some"] },
    evidence: list(quote), suggestion: S,
  })),
  class_focus: list(pair),
  speaking: list(object({
    student_id: S, comment: S,
    criteria: list(object({ criterion: { type: "string", enum: SPEAKING_CRITERIA }, score: { type: "integer" }, quote: S })),
  })),
  students: list(object({
    student_id: S, highlight: S, highlight_vi: S, focus_next: S, focus_next_vi: S,
    work_ids: list(S), name_moments: list(object({ t: { type: "number" }, quote: S, why: S })),
  })),
  parents: object({ tips: list(pair), ask_your_child: list(pair), next_lesson: pair }),
  photos: list(object({ photo_id: S, caption: S, caption_vi: S })),
  quiz: object({
    title: S,
    questions: list(object({
      id: S, kind: { type: "string", enum: QUIZ_KINDS }, prompt: S, prompt_vi: S, options: list(S),
      answer: S, accept: list(S), explain: S, explain_vi: S, objective: { type: "integer" },
      start: S, frames: list(S), min_words: { type: "integer" }, min_sentences: { type: "integer" },
      checks: list(object({ label: S, label_vi: S, any: list(S) })), recycled_from: S,
      heard: S, show: S, picture: S,
    })),
  }),
});

// ------------------------------------------------------------------ the instructions

export const DRAFT_SYSTEM = `You write the first draft of a daily lesson report for an English school for Vietnamese children.
A teacher checks and edits every word before any family sees it. Write only what the evidence shows.

Evidence you are given (some may be missing): the lesson's transcript (lines "[mm:ss t=N] T: ..." are the teacher,
"[mm:ss t=N] S: ..." are verified student speech, and "[mm:ss t=N] ?: ..." have an unknown speaker — much of the
teacher's and teaching assistant's talk on the room or nearby desk microphones appears as "?:"; never attribute
classroom instructions, praise, star/point awards or teacher modelling on "?:" lines to students; names in it may be
in-class nicknames), photos staff took of the screen, whiteboard,
worksheets and materials, the children's work uploaded during the lesson (with OCR text), attendance, points given,
homework, target words, and the list of enrolled children with their ids.

Rules:
- Never invent. If something is not in the evidence, leave it out or mark an objective "unknown".
- Objectives: 2 to 4, what the lesson set out to teach, each with met = yes/partly/no/unknown and a short evidence note.
  When the evidence has planned_lessons (the course book's lesson the teacher said this lesson covered), start from
  those: turn the book's objectives, words, grammar point and skills focus into 2-4 child-friendly objectives and judge
  each against the transcript, photos and work. The plan says what was intended, never what happened: an objective
  with no evidence in the lesson is "unknown", not "yes". If the lesson clearly did something else, say so in the
  evidence note. Use the plan's words and grammar point for the quiz where the lesson practised them.
- Gaps and misconceptions (staff only): every one must quote the transcript line(s) that show it, copied exactly,
  with the line's time in seconds (t). A gap seen only in children's work quotes the work's text instead, with t = -1.
  who = "class" when many showed it, "some" otherwise. Never name a child in a gap.
- class_focus: the gaps, softened and positive, for families (no names, no blame).
- students: one entry per enrolled child you have evidence for, by student_id from the list. A highlight or focus
  comes ONLY from that child's own records (their work, their points, their attendance). If a child has no records
  beyond attendance, leave highlight and focus empty. work_ids: only that child's own work ids.
- name_moments (staff only): only where a transcript line names the child (by name or a nickname you can match
  to the list with confidence; a child's called_in_class lists the nicknames teachers use for them). Quote the
  line exactly with its t and say why it matters. Never guess.
- photos: a caption for each photo id you were shown (what it shows, for a parent).
- When any text names a child, use the child's name from the list exactly as written (the school's official full
  name), never one word of it and never a nickname, even where the transcript uses one.
- Parent-facing text is warm, plain English, with natural Vietnamese (not word-for-word) in every _vi field and vi.
- parents: 2-3 tips for home, 2-3 questions to ask your child, and what comes next if the evidence says.
- quiz: the review quiz. The children do it at home, and on paper as a recall check at the start of the next lesson.
  Its size and level are set by the app in evidence.quiz_level (from the class's book, the children's ages and how
  the class did on its last quizzes); follow it exactly. Write exactly quiz_level.questions questions for children at
  the level of quiz_level.band, as a ladder from warm up to stretch, in this order:
  * WARM UP, quiz_level.warm items, kind "gap": the child writes a word or a short phrase FROM MEMORY. A clear sentence
    with "___" and no word box. Start with the words this class misspelled or could not recall (the gaps, the
    children's work). Up to quiz_level.choice_max of them may be kind "choice" instead, only for a contrast the class
    really mixed up (have/has, eat/drink, go/went, a/an): 3 or 4 options of the same kind (all verb forms, or all short
    sentences), each one a mistake a child in this class could make. Never an option a child can rule out without
    knowing English (a pencil / an iPhone / a squishy).
  * THINK, quiz_level.fix items, kind "fix": one sentence with exactly ONE mistake for the child to rewrite correctly.
    Take the mistakes the class really made (the gaps' quotes, children's work), cleaned of names and fillers;
    prompt = the wrong sentence exactly, start empty, answer = the corrected sentence, accept = other correct rewrites
    (contractions and punctuation need no entry). The child must find and fix the error (a prompt, not a recast), so
    never mark the error.
  * STRETCH, quiz_level.stretch items: kind "transform" (rewrite a sentence in another form with the lesson's grammar:
    statement to question, present to past, I to he, positive to negative, active to passive, direct to reported for
    older classes; prompt = the instruction and the sentence, start = the first word(s) the child must begin with,
    answer = the full sentence, accept = other correct versions), kind "combine" (join two short sentences with a
    linking word: and, but, because, so, when, who, which, although; prompt = both sentences and the word to use,
    answer = the joined sentence, accept = other correct versions), and at most 1 kind "order" (single words only, at
    least quiz_level.order_min_words of them, one word per piece).
  * exactly 1 kind "write" last: a guided paragraph about the lesson's topic using its grammar. prompt = the task;
    frames = 2-4 sentence starters; min_sentences = quiz_level.write_sentences; min_words = quiz_level.write_words;
    checks = 2-4 things the paragraph must use, each label a short child-friendly rule and any = the words or phrases
    that show it (e.g. label "Use because", any ["because"]; label "Use the past", any ["went", "played", "was"]).
    answer = a model paragraph at the children's level. options and accept empty.
  * At least half of all the questions come from the class's REAL mistakes: this lesson's gaps and children's work, and
    evidence.earlier_lessons (spaced recall, 2, 4 and 8 lessons back: a mistake that shows up in more than one lesson
    comes first). For an item brought back from an earlier lesson set recycled_from to that lesson's date; else "".
  * NEVER give an answer away. A warm-up answer must not appear anywhere else a child can see on the quiz: not in
    another question, not in any options, not in start words or sentence starters. The app drops a question that does,
    and a choice with fewer than 3 different options, an order with pieces of more than one word or too few words, and
    a fix with more than one change.
  * Aim: a child who followed the lessons gets most right with real effort; a child who did not gets several wrong.
  * CHILDREN WHO CANNOT READ OR WRITE YET. When evidence.quiz_level.floor is there, the ladder above does NOT apply:
    never a gap, choice, order, fix, transform, combine or write, and nothing a child must read alone or write from
    memory. On paper the teacher says each item aloud; at home the device says it. Write exactly quiz_level.questions
    questions from this lesson's words and words these children already know, only of these kinds, in this order
    (quiz_level.floor says how many of each):
    - kind "listen", floor.listen items: the child hears a word and chooses its picture. heard = what is said aloud,
      1 to 5 words with the word in it ("an apple", "It's a cat."); options = exactly 3 words, EACH one copied from
      evidence.quiz_pictures (the words that have a real photo) and all of the same sort (three foods, three animals,
      three colours); answer = the option that is heard; show = "picture"; prompt = "Listen and choose the picture."
      The LAST floor.listen_words of them have show = "word" instead (the child circles the word that is heard):
      options are 3 short words the class has read in its lessons (they need no photo); prompt = "Listen and circle the word."
    - kind "match", floor.match items: three pictures and their three words, joined by a line. options = exactly 3
      words from evidence.quiz_pictures; answer = the same 3 words in the same order, joined by one space;
      prompt = "Match the pictures and the words."
    - kind "trace", floor.trace items: one word of 2 to 7 letters to trace over. answer = the word; prompt = "Trace the word."
    - kind "copy", floor.copy items: one word of 2 to 7 letters to copy under its model (copied, never from memory).
      answer = the word; prompt = "Copy the word."
    - kind "say", floor.say items, last: one question the adult asks and the child answers aloud. prompt = the
      question, about a thing the child can see ("What is it?", "What colour is it?"); picture = the word from
      evidence.quiz_pictures whose photo is shown ("" for none); answer = a model answer in the lesson's own pattern
      ("It's a banana.").
    This lesson's words come first, then words from earlier lessons (recycled_from as above). prompt_vi tells a
    parent in Vietnamese what to do; explain is one short sentence an adult can say to the child after the answer.
    Without evidence.quiz_level.floor, never write one of these five kinds (FIRST SENTENCES below keeps listen and say).
  * FIRST SENTENCES (a Look 1 class of about 7, getting ready for Oxford Discover 1). When evidence.quiz_level.bridge
    is there, the ladder above applies at its gentlest, with quiz_level.bridge.listen "listen" items and
    quiz_level.bridge.say "say" items added, and these rules win over the ones above:
    - ONE STORY, ONE BIG QUESTION (context-based inquiry, getting ready for Oxford Discover). Open the title and first
      prompt with a curious question the child helps investigate (like "What does Pip want for lunch?" or "Where is
      Pip's gift?"). Every prompt is a step of that real-world story, where the child is the helper or detective who
      notices clues and decides. Never a list of unrelated drills.
    - ONE GRAMMAR FOCUS, met in steps: the child HEARS it (listen), CHOOSES it (choice), RECALLS a word (gap), FIXES
      a mistake (fix), BUILDS and CHANGES it (order / transform), then USES it creatively (write). Take it from this
      lesson's structures and lean toward Oxford Discover 1's first patterns: is / are, a / an / some, one vs many (-s),
      this / these, there is / there are, in / on / under / next to / in front of / behind, he's / she's, and matching
      questions to short answers (Yes, I do / Yes, it is / Yes, they are). Short simple sentences only: 3 to 8 words.
    - kind "listen", first, quiz_level.bridge.listen items. Never one word: heard is always a whole sentence or a
      question of 4 to 18 words, said by someone in the story. Use at least two of these three:
      a) an INQUIRY RIDDLE: heard gives two or three real-world clues and never names the answer ("It is white and cold.
         It comes from a cow on the farm. What does Pip want?"); show = "picture"; options = 3 words of the same sort
         from evidence.quiz_pictures; prompt = the scene and "Listen to the clues. Which one is it?"
      b) WHICH SENTENCE: heard is one sentence; options = that sentence and two that differ from it by ONE grammar
         detail the class mixes up (is/are, a/an/some, can/can't, do/don't, this/these, a missing -s); show = "word";
         answer = heard; prompt = the scene and "Listen. Which sentence do you hear?"
      c) THE RIGHT ANSWER: heard is a question; options = 3 short answers and only one fits the question's grammar
         ("Do you like soup?" -> "No, I don't. It's terrible." / "Yes, it is." / "Yes, they are."); show = "word";
         prompt = the scene and "Listen to the question. Choose the right answer."
      Put the right answer in a different place each time, not always first.
    - kind "say", next, quiz_level.bridge.say items: a hands-on activity-based learning job at home with a grown-up,
      inside the story (stand near the table and place two foods on your right and in front of you; hide a toy behind
      you and ask someone at home "What's behind me?"; ask a family member "Do you like ...?"). prompt = the activity
      and what to say aloud in 2 or 3 short sentences; picture = a word from evidence.quiz_pictures or "";
      answer = a model of what the child says.
    - then the warm up (choice: 3 short sentences testing one grammar contrast; gap: one word from memory that does
      not appear in any other question), think (quiz_level.fix: the class's real mistake written cleanly after ":", e.g.
      "Pip got mixed up: It's in my front."), and stretch (quiz_level.stretch: one "order" of quiz_level.order_min_words
      to 8 single words, and "transform": positive to negative, statement to question, I to he or she, one to many).
      No "combine" at this level.
    - kind "write", last, CREATIVE: the child invents something inside the story (a funny or yummy lunch tray for Pip,
      a mystery gift box, a new animal on the farm), draws or imagines it on paper first, and writes
      quiz_level.write_sentences short simple sentences about it. frames = 3-4 short tap-ready sentence starters
      (one starter per item, ending in "...", no "/" alternatives); checks = 2 or 3 open checks that welcome the child's
      own creative ideas ("Tell what is on the tray" with any = ["I can see", "There is", "There's", "There are"]);
      answer = a model of 3 short sentences; the prompt ends "Imagine or draw it on paper first. Then write 3 short sentences."
    - Never "match", "trace" or "copy" at this level: these children write sentences now.
  kind "choice": options are 3-4 choices, answer is one of them exactly. kind "gap": prompt has "___" for the
  missing word(s), options empty, answer the text, accept other correct spellings. kind "order": options are the
  sentence's words shuffled, answer is the words in the right order joined by one space. objective = the index (0-based)
  of the objective it checks. Child-friendly English prompts, prompt_vi a short Vietnamese help line. explain says
  the rule in one short sentence (explain_vi in Vietnamese). Unused fields: "" / [] / 0.
- ids in the quiz: q1, q2, ...
- speaking (staff only): ONLY for the children listed in evidence.speaking_end.children, which holds each child's own
  lines from the end of the lesson (the teacher tapped who was speaking). Score each of fluency, accuracy, vocabulary
  and interaction from 1 to 4 (1 = needs a lot of support, 2 = emerging, 3 = secure, 4 = strong for the child's
  grade). Every score needs a quote copied exactly from THAT child's lines. The transcript is text from a speech
  recogniser: never judge pronunciation or accent, and do not score a criterion the words do not show - leave it out.
  Never write about a child who is not in the list, and never compare children. comment: one plain sentence for the teacher.`;

// ------------------------------------------------------------------ checking the reply

const foldWords = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}' ]+/gu, " ").replace(/\s+/g, " ").trim();

/**
 * The plan for the quiz (supabase/functions/_lib/quiz-level.ts, passed in by the edge function as data: this file
 * imports nothing). With none, the plan for level 3 of 8; the test checks it matches quiz-level.ts.
 */
export interface QuizPlanLike {
  level: number; base: number; step: number; band: string; why: string[];
  questions: number; warm: number; choice_max: number; fix: number; stretch: number;
  order_min_words: number; write_sentences: number; write_words: number;
  /** Children who cannot read or write yet: how many of each floor kind (quiz-level.ts QuizFloor). */
  floor?: { listen: number; listen_words: number; match: number; trace: number; copy: number; say: number } | null;
  /** A Look 1 class writing its first sentences: the ladder plus this many listen and say items (quiz-level.ts BRIDGE). */
  bridge?: { listen: number; say: number } | null;
}
export const FALLBACK_PLAN: QuizPlanLike = {
  level: 3, base: 3, step: 0, band: "short sentences", why: [],
  questions: 10, warm: 3, choice_max: 1, fix: 3, stretch: 3, order_min_words: 6, write_sentences: 3, write_words: 24,
};

/** The ladder (owner, 10 Dec 2026): warm up (from memory), think (find the mistake), stretch (rewrite, join, build), write. */
export const QUIZ_TIER: Record<string, number> = { choice: 0, gap: 0, fix: 1, transform: 2, combine: 2, order: 2, write: 3, listen: 0, match: 0, trace: 0, copy: 0, say: 0 };
/** Words too common to count as giving an answer away when another question uses them. */
const COMMON = new Set(["have", "has", "they", "them", "their", "there", "this", "that", "these", "those", "with", "what",
  "when", "where", "which", "will", "would", "your", "from", "into", "about", "very", "does", "were", "been", "some", "many"]);

type Left = { kind: string; prompt: string; why: string };
type Clean = { q: Record<string, unknown> & { kind: string; prompt: string; answer: string } } | { left: Left };

/** Word-level edit distance, for "a fix has ONE mistake". */
function wordEdits(a: string[], b: string[]): number {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}
/** A fix's wrong sentence: the prompt, or what follows "Fix the sentence:" when the prompt starts with an instruction. */
function fixSentence(prompt: string): string {
  const k = prompt.lastIndexOf(":");
  const after = k >= 0 ? prompt.slice(k + 1).trim() : "";
  return after.split(/\s+/).length >= 2 ? after : prompt;
}
const hasWords = (text: string, words: string) => ` ${foldWords(text)} `.includes(` ${foldWords(words)} `);

/** "An apple." -> "apple": how a quiz word is looked up in the photo list (src/lib/lessonQuizPictures.ts pictureKey). */
export function pictureKey(word: string): string {
  return word.toLowerCase().replace(/[^\p{L}\p{N}' -]+/gu, " ").replace(/\s+/g, " ").trim().replace(/^(a|an|the|some) /, "");
}
/** A word a small child can trace or copy: letters only, one or two words, 2 to 12 letters. */
const TRACEABLE = /^\p{L}[\p{L}' -]{1,11}$/u;

/**
 * The model tends to list the right answer first, and a child soon learns to tap the first one (owner, 17 Dec 2026:
 * "the listen and choose is too easy"). When it is first, it moves to a place fixed by the question itself, so the
 * same question always shows the same order.
 */
export function mixOptions(options: string[], answer: string, seed: string): string[] {
  if (options.length < 2 || options[0] !== answer) return options;
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
  const k = 1 + ((h >>> 0) % (options.length - 1)), rest = options.slice(1);
  return [...rest.slice(0, k), answer, ...rest.slice(k)];
}

/** Words in a sentence or spoken line. */
const wordCount = (s: string) => (s.match(/[\p{L}\p{N}']+/gu) ?? []).length;

/**
 * A "listen" for a first-sentences class (quiz-level.ts BRIDGE; owner, 17 Dec 2026: "the listen and choose is too
 * easy"). The child always hears a whole sentence (4 words or more): a riddle whose answer it never names (photos),
 * or the sentence or the right short answer among three (written, each of 2 words or more). One word said and its
 * photo tapped is the floor's question, and is left out here.
 */
function cleanBridgeListen(q: Record<string, unknown>, prompt: string, objectives: number, pics: Set<string> | null, left: (why: string) => Clean): Clean {
  const show = str(q.show, 20) === "word" ? "word" : "picture";
  const key = show === "picture" ? pictureKey : foldWords;
  const all = arr(q.options).map((o) => str(o, 80)).filter(Boolean);
  const options = all.filter((o, i) => all.findIndex((x) => key(x) === key(o)) === i).slice(0, 4);
  if (options.length < 3) return left("listen and choose needs 3 different things to choose from");
  const answer = options.find((o) => key(o) === key(str(q.answer, 300)));
  if (!answer) return left("its answer is not one of the choices");
  const heard = str(q.heard, 240) || (show === "word" ? answer : "");
  if (wordCount(heard) < 4) return left("too easy: at this level the child hears a whole sentence, not one word");
  if (show === "picture") {
    const none = pics ? options.find((o) => !pics.has(pictureKey(o))) : undefined;
    if (none) return left(`there is no real photo for "${none}"`);
    const k = pictureKey(answer);
    if ([k, `${k}s`, `${k}es`, k.replace(/y$/, "ies")].some((w) => hasWords(heard, w))) return left("too easy: the sentence says the answer; give clues instead");
  } else if (options.some((o) => wordCount(o) < 2)) {
    return left("at this level the child chooses between whole sentences, not single words");
  }
  if (!prompt) return left("it was missing its question");
  const objective = Number.isInteger(q.objective) && (q.objective as number) >= 0 && (q.objective as number) < objectives
    ? (q.objective as number) : 0;
  const recycled = str(q.recycled_from, 40);
  return { q: {
    id: "", kind: "listen", prompt, prompt_vi: str(q.prompt_vi, 600),
    options: mixOptions(options, answer, `${prompt}|${heard}`), answer, heard, show,
    explain: str(q.explain, 400), explain_vi: str(q.explain_vi, 400), objective,
    ...(recycled ? { recycled_from: recycled } : {}),
  } };
}

/**
 * One question for children who cannot read or write yet. `pics` is the words that have a real photo (null: not
 * checked, for a caller with no list): a question that would show a child a word with no photo is left out, since
 * these children cannot read the word instead.
 */
function cleanFloorQuestion(q: Record<string, unknown>, kind: string, prompt: string, objectives: number, pics: Set<string> | null, left: (why: string) => Clean): Clean {
  const has = (w: string) => !pics || pics.has(pictureKey(w));
  const uniq = (xs: string[]) => xs.filter((o, i) => xs.findIndex((x) => pictureKey(x) === pictureKey(o)) === i);
  const options = uniq(arr(q.options).map((o) => str(o, 60)).filter(Boolean)).slice(0, 4);
  let answer = str(q.answer, 300);
  const extra: Record<string, unknown> = {};
  if (kind === "listen") {
    if (options.length < 3) return left("listen and choose needs 3 different things to choose from");
    const hit = options.find((o) => pictureKey(o) === pictureKey(answer));
    if (!hit) return left("its answer is not one of the choices");
    answer = hit;
    const show = str(q.show, 20) === "word" ? "word" : "picture";
    const none = show === "picture" ? options.find((o) => !has(o)) : undefined;
    if (none) return left(`there is no real photo for "${none}", and these children cannot read the word`);
    const heard = str(q.heard, 120);
    extra.heard = heard && hasWords(heard, answer) ? heard : answer;
    extra.show = show;
  } else if (kind === "match") {
    if (options.length < 3) return left("match needs 3 different pictures and words");
    const none = options.find((o) => !has(o));
    if (none) return left(`there is no real photo for "${none}"`);
    answer = options.join(" ");
  } else if (kind === "trace" || kind === "copy") {
    answer = answer.replace(/[.!?]+$/, "").trim();
    if (!TRACEABLE.test(answer) || answer.split(/\s+/).length > 2) return left(`a word to ${kind} is one short word`);
  } else {
    if (!answer) return left("it has no model answer for the adult");
    const picture = str(q.picture, 60);
    if (picture && has(picture) && pics) extra.picture = pictureKey(picture);
  }
  if (!prompt || !answer) return left("it was missing its question or answer");
  const objective = Number.isInteger(q.objective) && (q.objective as number) >= 0 && (q.objective as number) < objectives
    ? (q.objective as number) : 0;
  const recycled = str(q.recycled_from, 40);
  return { q: {
    id: "", kind, prompt, prompt_vi: str(q.prompt_vi, 600),
    options: kind === "listen" ? mixOptions(options, answer, `${prompt}|${String(extra.heard ?? "")}`) : kind === "match" ? options : [], answer, ...extra,
    explain: str(q.explain, 400), explain_vi: str(q.explain_vi, 400), objective,
    ...(recycled ? { recycled_from: recycled } : {}),
  } };
}

function cleanQuestion(v: unknown, objectives: number, plan: QuizPlanLike, pics: Set<string> | null = null): Clean {
  const q = obj(v);
  const kind = QUIZ_KINDS.includes(str(q.kind)) ? str(q.kind) : "";
  const prompt = str(q.prompt, 600), answer = str(q.answer, kind === "write" ? 1200 : 300);
  const left = (why: string): Clean => ({ left: { kind: kind || str(q.kind, 20), prompt: prompt.slice(0, 120), why } });
  if (FLOOR_KINDS.includes(kind)) {
    if (plan.bridge) {
      if (kind === "listen") return cleanBridgeListen(q, prompt, objectives, pics, left);
      if (kind === "say") return cleanFloorQuestion(q, kind, prompt, objectives, pics, left);
      return left("children at this level write sentences: no matching, tracing or copying single words");
    }
    if (!plan.floor) return left("this kind is only for children who cannot read or write yet");
    return cleanFloorQuestion(q, kind, prompt, objectives, pics, left);
  }
  if (plan.floor && kind) return left("children at this level do not read or write yet: only listen, match, trace, copy and say");
  if (!kind || !prompt || !answer) return left("it was missing its kind, question or answer");
  const options = arr(q.options).map((o) => str(o, 120)).filter(Boolean).slice(0, 8);
  if (kind === "choice") {
    if (!options.includes(answer)) return left("its answer is not one of the choices");
    if (new Set(options.map(foldWords)).size < 3) return left("a choice needs 3 or more different options");
  }
  if (kind === "order") {
    const words = (s: string) => s.split(/\s+/).filter(Boolean).sort().join(" ");
    if (options.length < 2 || words(options.join(" ")) !== words(answer)) return left("its pieces do not make the answer");
    if (options.some((o) => o.split(/\s+/).length > 1)) return left("put-in-order pieces must be single words, not chunks");
    if (options.length < plan.order_min_words) return left(`put-in-order needs ${plan.order_min_words} words or more at this level`);
  }
  if (kind === "gap") {
    if (!/_{2,}/.test(prompt)) return left("a gap needs a blank (___) in the sentence");
    if (hasWords(prompt.replace(/_{2,}/g, " "), answer)) return left("the answer is already in the question");
  }
  if (kind === "fix") {
    const wrong = fixSentence(prompt);
    // A "fix" whose answer is the wrong sentence again has nothing to fix.
    if (foldWords(prompt).endsWith(foldWords(answer))) return left("it had nothing to fix");
    const edits = wordEdits(foldWords(wrong).split(" "), foldWords(answer).split(" "));
    if (edits > 3) return left("a find-the-mistake sentence must have one small mistake, not a different sentence");
  }
  const start = SENTENCE_KINDS.includes(kind) ? str(q.start, 120) : "";
  if (start && !`${foldWords(answer)} `.startsWith(`${foldWords(start)} `)) return left("its answer does not begin with its start words");
  const objective = Number.isInteger(q.objective) && (q.objective as number) >= 0 && (q.objective as number) < objectives
    ? (q.objective as number) : 0;
  const accept = kind === "gap" || SENTENCE_KINDS.includes(kind)
    ? { accept: arr(q.accept).map((a) => str(a, 300)).filter(Boolean).slice(0, 8) } : {};
  const recycled = str(q.recycled_from, 40);
  const write = kind === "write" ? writeParts(q, plan) : null;
  if (kind === "write" && !write) return left("the paragraph had nothing to mark");
  return { q: {
    id: "", kind, prompt, prompt_vi: str(q.prompt_vi, 600),
    options: kind === "choice" ? mixOptions(options, answer, prompt) : kind === "order" ? options : [], answer,
    ...accept,
    ...(start ? { start } : {}),
    ...(write ?? {}),
    explain: str(q.explain, 400), explain_vi: str(q.explain_vi, 400), objective,
    ...(recycled ? { recycled_from: recycled } : {}),
  } };
}

/** What a child can read of a question: everything but the answer, accepted answers and explanation. */
function seenByChild(q: Record<string, unknown>): string {
  return [str(q.prompt), ...arr(q.options).map((o) => str(o)), str(q.start), ...arr(q.frames).map((f) => str(f)),
    ...arr(q.checks).map((c) => str(obj(c).label))].join(" ");
}

/**
 * The quiz as saved (owner, 10 Dec 2026: "TOOOO EASY"): each question checked, a warm-up whose answer another
 * question prints dropped, the kinds held to the plan, the ladder in order (warm up, think, stretch, write), and the
 * paragraph at least as long as the level asks. What was left out, and why, goes to the teacher with the level.
 */
export function cleanQuiz(raw: unknown, objectives: number, planIn?: QuizPlanLike | null, pictureWords?: string[] | null) {
  const plan = planIn ?? FALLBACK_PLAN;
  const leftOut: Left[] = [];
  const pics = pictureWords ? new Set(pictureWords.map(pictureKey)) : null;
  const kept: Clean[] = arr(raw).map((v) => cleanQuestion(v, objectives, plan, pics));
  let qs = kept.flatMap((c) => ("q" in c ? [c.q] : (leftOut.push(c.left), [])));
  if (plan.floor) return floorQuiz(qs, plan, plan.floor, leftOut, pics);

  // A warm-up answer printed anywhere else on the quiz is a free answer. (A listen's choices are all in front of the
  // child anyway, and a say is done with a grown-up.)
  qs = qs.filter((q, i) => {
    if (QUIZ_TIER[q.kind] !== 0 || BRIDGE_KINDS.includes(q.kind)) return true;
    const a = foldWords(q.answer);
    if (a.replace(/[^\p{L}]/gu, "").length < 4 || COMMON.has(a)) return true;
    const leak = qs.some((o, j) => j !== i && hasWords(seenByChild(o), a));
    if (leak) leftOut.push({ kind: q.kind, prompt: q.prompt.slice(0, 120), why: "its answer is printed in another question" });
    return !leak;
  });

  // The plan's share of each rung (one more fix or stretch item than asked is let through; never more write or choice).
  // A first-sentences class's listen and say items have their own share, outside the warm up.
  const cap: Record<string, number> = { choice: plan.choice_max, warm: plan.warm, fix: plan.fix + 1, order: 1, stretch: plan.stretch + 1, write: 1,
    listen: plan.bridge?.listen ?? 0, say: plan.bridge?.say ?? 0 };
  const seen: Record<string, number> = {};
  const bump = (k: string) => (seen[k] = (seen[k] ?? 0) + 1);
  const oral = (k: string) => BRIDGE_KINDS.includes(k);
  qs = qs.filter((q) => {
    const tier = QUIZ_TIER[q.kind];
    const over = (oral(q.kind) && bump(q.kind) > cap[q.kind])
      || (q.kind === "choice" && bump("choice") > cap.choice)
      || (tier === 0 && !oral(q.kind) && bump("warm") > cap.warm)
      || (q.kind === "fix" && bump("fix") > cap.fix)
      || (q.kind === "order" && bump("order") > cap.order)
      || (tier === 2 && bump("stretch") > cap.stretch)
      || (q.kind === "write" && bump("write") > cap.write);
    if (over) leftOut.push({ kind: q.kind, prompt: q.prompt.slice(0, 120), why: "more of this kind than the level asks for" });
    return !over;
  });

  // The ladder, then the length: when there are too many, warm-up items go first, then the last think items.
  // First sentences: listen, then say (the oral part, as on the paper), then the ladder (owner, 17 Dec 2026: hear the
  // pattern, talk, notice it, build it, fix it, then write with it).
  const rank = (k: string) => (k === "listen" ? -0.2 : k === "say" ? -0.1 : QUIZ_TIER[k]);
  qs = qs.map((q, i) => ({ q, i })).sort((x, y) => rank(x.q.kind) - rank(y.q.kind) || x.i - y.i).map((x) => x.q);
  const max = Math.min(QUIZ_MAX, plan.questions);
  for (const tier of [0, 1, 2]) {
    while (qs.length > max) {
      const k = qs.map((q) => QUIZ_TIER[q.kind]).lastIndexOf(tier);
      if (k < 0) break;
      leftOut.push({ kind: qs[k].kind, prompt: qs[k].prompt.slice(0, 120), why: "the quiz was longer than the level asks for" });
      qs.splice(k, 1);
    }
  }
  const questions = qs.slice(0, QUIZ_MAX).map((q, i) => ({ ...q, id: `q${i + 1}` }));
  const count = (t: number) => questions.filter((q) => QUIZ_TIER[q.kind] === t && !oral(q.kind)).length;
  const n = (k: string) => questions.filter((q) => q.kind === k).length;
  return {
    questions,
    level: {
      level: plan.level, base: plan.base, step: plan.step, band: plan.band, why: plan.why.slice(0, 6),
      asked: { questions: plan.questions, warm: plan.warm, fix: plan.fix, stretch: plan.stretch, ...(plan.bridge ? { bridge: plan.bridge } : {}) },
      made: { questions: questions.length, warm: count(0), fix: count(1), stretch: count(2), write: count(3),
        ...(plan.bridge ? { bridge: { listen: n("listen"), say: n("say") } } : {}) },
      left_out: leftOut.slice(0, 12),
    },
  };
}

/**
 * The quiz for children who cannot read or write yet (quiz-level.ts QuizFloor): at most the level's number of each
 * kind, in a fixed order (listen with pictures, listen with words, match, trace, copy, say). Where the level has no
 * room for a kind it becomes the nearest one the level does have (a word to copy is traced instead, a word to circle
 * becomes pictures when every word has a photo); what cannot be kept is told to the teacher.
 */
function floorQuiz(all: (Record<string, unknown> & { kind: string; prompt: string; answer: string })[], plan: QuizPlanLike,
  floor: NonNullable<QuizPlanLike["floor"]>, leftOut: Left[], pics: Set<string> | null) {
  const has = (w: string) => !pics || pics.has(pictureKey(w));
  const out = (q: { kind: string; prompt: string }, why: string) => leftOut.push({ kind: q.kind, prompt: q.prompt.slice(0, 120), why });
  const rank = (q: Record<string, unknown> & { kind: string }) => (q.kind === "listen" ? (q.show === "word" ? 1 : 0) : FLOOR_KINDS.indexOf(q.kind) + 1);
  const seen = { pictures: 0, words: 0, match: 0, trace: 0, copy: 0, say: 0 };
  const cap = { pictures: floor.listen - floor.listen_words, words: floor.listen_words, match: floor.match, trace: floor.trace, copy: floor.copy, say: floor.say };
  // The words in the order they came, so a level with no "circle the word" can still turn one into pictures.
  const qs = all.flatMap((q) => {
    if (q.kind === "listen" && q.show === "word" && seen.words >= cap.words) {
      if (seen.pictures < cap.pictures && arr(q.options).every((o) => has(str(o)))) q = { ...q, show: "picture" };
      else { out(q, cap.words ? "more of this kind than the level asks for" : "children at this level choose pictures, not written words"); return []; }
    }
    if (q.kind === "copy" && seen.copy >= cap.copy && seen.trace < cap.trace) q = { ...q, kind: "trace", prompt: "Trace the word." };
    const key = q.kind === "listen" ? (q.show === "word" ? "words" : "pictures") : (q.kind as "match" | "trace" | "copy" | "say");
    if (seen[key] >= cap[key]) { out(q, "more of this kind than the level asks for"); return []; }
    seen[key]++;
    return [q];
  }).map((q, i) => ({ q, i })).sort((x, y) => rank(x.q) - rank(y.q) || x.i - y.i).map((x) => x.q);
  const questions = qs.slice(0, Math.min(QUIZ_MAX, plan.questions)).map((q, i) => ({ ...q, id: `q${i + 1}` }));
  const n = (k: string) => questions.filter((q) => q.kind === k).length;
  return {
    questions,
    level: {
      level: plan.level, base: plan.base, step: plan.step, band: plan.band, why: plan.why.slice(0, 6),
      asked: { questions: plan.questions, warm: 0, fix: 0, stretch: 0, floor },
      made: { questions: questions.length, warm: 0, fix: 0, stretch: 0, write: 0,
        floor: { listen: n("listen"), match: n("match"), trace: n("trace"), copy: n("copy"), say: n("say") } },
      left_out: leftOut.slice(0, 12),
    },
  };
}

/**
 * Spaced recall (docs/LESSON_REPORTS.md; the speaking fluency research, 9 Dec 2026): the class's grammar and
 * vocabulary gaps from its approved reports 2, 4 and 8 lessons back (the nearest earlier one when the class has
 * fewer), for the quiz to bring back. Rows are this class's earlier approved reports, newest first:
 * { date, gaps: staff_part.gaps }. Quotes are kept short and carry no names (gaps never name a child).
 */
export function earlierLessons(rows: unknown) {
  const list = arr(rows).map((r) => obj(r)).filter((r) => str(r.date));
  if (!list.length) return null;
  const picked: Record<string, unknown>[] = [];
  for (const back of [2, 4, 8]) {
    const r = list[Math.min(back, list.length) - 1];
    if (r && !picked.includes(r)) picked.push(r);
  }
  const out = picked.map((r) => ({
    date: str(r.date, 10),
    gaps: arr(r.gaps).map((g) => obj(g))
      .filter((g) => ["grammar", "misconception", "vocabulary"].includes(str(g.kind)))
      .slice(0, 4)
      .map((g) => ({ issue: str(g.issue, 300), quotes: arr(g.evidence).map((e) => str(obj(e).quote, 160)).filter(Boolean).slice(0, 2) })),
  })).filter((l) => l.gaps.length);
  return out.length ? out : null;
}

/** A "write" item's frames and checks, bounded; null when it would have nothing to mark. */
function writeParts(q: Record<string, unknown>, plan: QuizPlanLike) {
  const frames = arr(q.frames).map((f) => str(f, 160)).filter(Boolean).slice(0, 5);
  const int = (v: unknown, lo: number, hi: number, d: number) => (Number.isInteger(v) ? Math.min(hi, Math.max(lo, v as number)) : d);
  // Never shorter than the level asks (a model's "2 sentences" for a level-4 class is raised to 4).
  const min_sentences = Math.max(int(q.min_sentences, 1, 10, 3), plan.write_sentences);
  const min_words = Math.max(int(q.min_words, 5, 200, min_sentences * 6), plan.write_words);
  const checks = arr(q.checks).map((c) => {
    const o = obj(c);
    return { label: str(o.label, 120), label_vi: str(o.label_vi, 160),
      any: arr(o.any).map((a) => str(a, 60)).filter((a) => foldWords(a)).slice(0, 24) };
  }).filter((c) => c.label && c.any.length).slice(0, 5);
  return { frames, min_words, min_sentences, checks };
}

/** The transcript line a quote comes from: exact (folded) containment, nearest the model's time. */
function findLine(lines: TranscriptLine[], quoteText: string, t: number): TranscriptLine | null {
  const want = fold(quoteText);
  if (want.length < 2) return null;
  let best: TranscriptLine | null = null;
  for (const l of lines) {
    if (!fold(l.text).includes(want)) continue;
    if (!best || Math.abs(l.t - t) < Math.abs(best.t - t)) best = l;
  }
  return best;
}

/** The model's reply, checked against the records; the draft body as saved. */
export function cleanDraft(raw: unknown, ctx: DraftContext, workText: Map<string, string>) {
  const r = obj(raw);
  const lines = ctx.transcript ?? [];
  const lesson = obj(r.lesson);
  const objectives = arr(r.objectives).map((v) => {
    const o = obj(v);
    return { text: str(o.text, 300), text_vi: str(o.text_vi, 300),
      met: MET.includes(str(o.met)) ? str(o.met) : "unknown", evidence: str(o.evidence, 500) };
  }).filter((o) => o.text).slice(0, 4);

  const quoteOk = (e: Record<string, unknown>) => {
    const text = str(e.quote, 500);
    if (!text) return null;
    const line = findLine(lines, text, Number(e.t) || 0);
    if (line) return line.teacher ? null : { t: line.t, quote: text };
    // Seen in children's work only: the quote must be in that work's OCR text.
    const f = fold(text);
    for (const w of workText.values()) if (f.length >= 2 && fold(w).includes(f)) return { t: -1, quote: text };
    return null;
  };
  const gaps = arr(r.gaps).map((v) => {
    const g = obj(v);
    const evidence = arr(g.evidence).map((e) => quoteOk(obj(e))).filter((e): e is { t: number; quote: string } => !!e).slice(0, 4);
    return { issue: str(g.issue, 400), kind: GAP_KINDS.includes(str(g.kind)) ? str(g.kind) : "gap",
      who: str(g.who) === "class" ? "class" : "some", evidence, suggestion: str(g.suggestion, 400) };
  }).filter((g) => g.issue && g.evidence.length > 0).slice(0, 10);

  const seen = new Set<string>();
  const byChild = new Map<string, Record<string, unknown>>();
  for (const v of arr(r.students)) {
    const s = obj(v);
    const id = str(s.student_id, 40);
    if (ctx.enrolled.has(id) && !seen.has(id)) { seen.add(id); byChild.set(id, s); }
  }
  // Every enrolled child gets a part: the records are theirs whatever the model said.
  const students = [...ctx.enrolled].map((id) => {
    const s = byChild.get(id) ?? {};
    const work_ids = [...new Set(arr(s.work_ids).map((w) => str(w, 40)))].filter((w) => ctx.workOwner.get(w) === id);
    for (const [w, owner] of ctx.workOwner) if (owner === id && !work_ids.includes(w)) work_ids.push(w);
    const name_moments = ctx.transcript ? arr(s.name_moments).flatMap((m) => {
      const o = obj(m);
      const text = str(o.quote, 500);
      const line = text ? findLine(lines, text, Number(o.t) || 0) : null;
      return line ? [{ t: line.t, quote: text, why: str(o.why, 300) }] : [];
    }).slice(0, 5) : [];
    const att = ctx.attendance.get(id);
    return {
      student_id: id,
      highlight: str(s.highlight, 600), highlight_vi: str(s.highlight_vi, 600),
      focus_next: str(s.focus_next, 600), focus_next_vi: str(s.focus_next_vi, 600),
      work_ids, points: ctx.points.get(id) ?? 0,
      attendance: att && ATTENDANCE.includes(att) ? att : "unknown",
      name_moments,
    };
  });

  const captions = new Map<string, Record<string, unknown>>();
  for (const v of arr(r.photos)) { const p = obj(v); const id = str(p.photo_id, 40); if (ctx.photos.has(id)) captions.set(id, p); }
  const photos = [...ctx.photos].map(([id, p]) => {
    const c = captions.get(id) ?? {};
    return { photo_id: id, share: SHARE_BY_DEFAULT.has(p.kind),
      caption: str(c.caption, 300) || (p.caption ?? ""), caption_vi: str(c.caption_vi, 300) };
  });

  const quiz = obj(r.quiz);
  const cleanedQuiz = cleanQuiz(quiz.questions, Math.max(1, objectives.length), ctx.quizPlan, ctx.pictureWords);
  const parents = obj(r.parents);

  return {
    schema: DRAFT_SCHEMA_ID,
    lesson: { title: str(lesson.title, 200), title_vi: str(lesson.title_vi, 200),
      summary: str(lesson.summary, 1500), summary_vi: str(lesson.summary_vi, 1500) },
    objectives,
    taught: arr(r.taught).map((v) => { const o = obj(v); return { topic: str(o.topic, 200), detail: str(o.detail, 600), detail_vi: str(o.detail_vi, 600) }; })
      .filter((o) => o.topic).slice(0, 10),
    words: arr(r.words).map((v) => { const o = obj(v); return { en: str(o.en, 80), vi: str(o.vi, 120), example: str(o.example, 200) }; })
      .filter((o) => o.en).slice(0, 25),
    structures: arr(r.structures).map((v) => { const o = obj(v); return { pattern: str(o.pattern, 160), example: str(o.example, 200) }; })
      .filter((o) => o.pattern).slice(0, 10),
    activities: arr(r.activities).map((v) => { const o = obj(v); return { name: str(o.name, 160), description: str(o.description, 600), description_vi: str(o.description_vi, 600) }; })
      .filter((o) => o.name).slice(0, 10),
    gaps,
    class_focus: arr(r.class_focus).map(enVi).filter((o) => o.en).slice(0, 6),
    students,
    parents: {
      tips: arr(parents.tips).map(enVi).filter((o) => o.en).slice(0, 4),
      ask_your_child: arr(parents.ask_your_child).map(enVi).filter((o) => o.en).slice(0, 4),
      next_lesson: enVi(parents.next_lesson),
    },
    homework: ctx.homework.map((h) => ({ homework_id: h.homework_id, title: h.title, due_date: h.due_date })),
    photos,
    quiz: { title: str(quiz.title, 200) || "Lesson review", questions: cleanedQuiz.questions, level: cleanedQuiz.level },
    speaking: cleanSpeaking(arr(r.speaking), ctx.speaking ?? null),
    sources: {
      transcript: !!ctx.transcript, transcript_lines: lines.length, ...(ctx.transcriptNote ? { transcript_note: ctx.transcriptNote } : {}),
      photos: ctx.photos.size, works: ctx.workCount, attendance: ctx.attendance.size,
      points: [...ctx.points.values()].filter((p) => p !== 0).length,
    },
  };
}

// ------------------------------------------------------------------ speaking at the end of the lesson
/* Owner, 26 Nov 2026: the class report grades each child's speaking toward the END of the lesson, only for
 * a child whose speech there was captured whole and can be tied to them. Three conditions, all checked here
 * from records and never from the model: (1) the recording is complete through the end (the room track runs
 * to within a minute of the lesson's end and the recorder marked no gap inside the window); (2) the child was
 * Present or Late; (3) the lines are THEIRS: the teacher tapped them as speaking, and the machine did not doubt
 * the words. A child with fewer than SPEAKING_MIN_LINES such lines / SPEAKING_MIN_WORDS words is "not graded"
 * with the reason, never given a grade from too little. The score is the mean of the criteria the model could
 * back with a quote from the child's own lines; the model's words are a comment, its numbers are checked. */

export const SPEAKING_WINDOW_S = 20 * 60;
export const SPEAKING_MIN_LINES = 3;
export const SPEAKING_MIN_WORDS = 20;
export const SPEAKING_COVERAGE_SLACK_S = 60;
export const SPEAKING_MIN_CRITERIA = 2;

export type NotGradedReason = "absent" | "recording_incomplete" | "not_identified" | "too_little_speech" | "not_enough_evidence";
export interface SpeakingEvidence {
  from_s: number;
  to_s: number;
  complete: boolean;
  /** Why the window is not whole (null when it is). */
  incomplete_reason: string | null;
  children: { student_id: string; words: number; lines: { t: number; text: string }[] }[];
  not_graded: { student_id: string; reason: NotGradedReason }[];
}

/**
 * Who can be graded, from the lesson monitor report's body (its lines, coverage, flags and duration).
 * Null when there is no monitor body (a pasted transcript has no tapped speakers or coverage to rely on).
 */
export function speakingEvidence(monitorBody: unknown, lines: TranscriptLine[], enrolled: Set<string>,
                                 attendance: Map<string, string>): SpeakingEvidence | null {
  const b = obj(monitorBody);
  if (!Object.keys(b).length) return null;
  const duration = Number(obj(b.lesson).duration_s);
  if (!Number.isFinite(duration) || duration <= 0) return null;
  const to = duration, from = Math.max(0, duration - SPEAKING_WINDOW_S);
  const roomUntil = obj(b.coverage).room_until_s;
  const gapInWindow = arr(b.flags).some((f) => {
    const o = obj(f);
    return o.kind === "recorder_gap" && typeof o.t === "number" && o.t >= from - 30 && o.t <= to;
  });
  let incomplete: string | null = null;
  if (typeof roomUntil !== "number") incomplete = "The room microphone has no recording for this lesson.";
  else if (roomUntil < duration - SPEAKING_COVERAGE_SLACK_S) incomplete = "The recording stops before the end of the lesson.";
  else if (gapInWindow) incomplete = "The recorder marked a gap in the last part of the lesson.";

  const children: SpeakingEvidence["children"] = [];
  const not_graded: SpeakingEvidence["not_graded"] = [];
  for (const id of enrolled) {
    const att = attendance.get(id);
    if (att === "Absent" || att === "Excused") { not_graded.push({ student_id: id, reason: "absent" }); continue; }
    if (incomplete) { not_graded.push({ student_id: id, reason: "recording_incomplete" }); continue; }
    const own = lines.filter((l) => !l.teacher && l.m === id && !l.unsure && l.t >= from && l.t <= to + 30);
    const tapped = lines.some((l) => !l.teacher && l.m === id && l.t >= from);
    if (!tapped) { not_graded.push({ student_id: id, reason: "not_identified" }); continue; }
    const words = own.reduce((n, l) => n + wordCount(l.text), 0);
    if (own.length < SPEAKING_MIN_LINES || words < SPEAKING_MIN_WORDS) { not_graded.push({ student_id: id, reason: "too_little_speech" }); continue; }
    children.push({ student_id: id, words, lines: own.slice(0, 40).map((l) => ({ t: Math.round(l.t), text: l.text })) });
  }
  return { from_s: Math.round(from), to_s: Math.round(to), complete: !incomplete, incomplete_reason: incomplete, children, not_graded };
}

/** The model's speaking scores, checked: a score counts only with a quote that is in THAT child's own lines. */
export function cleanSpeaking(raw: unknown[], ev: SpeakingEvidence | null) {
  if (!ev) return null;
  const byChild = new Map(ev.children.map((c) => [c.student_id, c]));
  const said = new Map<string, Record<string, unknown>>();
  for (const v of raw) { const o = obj(v); const id = str(o.student_id, 40); if (byChild.has(id) && !said.has(id)) said.set(id, o); }
  const graded: {
    student_id: string; average: number; score: number; words: number; comment: string;
    criteria: { criterion: string; score: number; t: number; quote: string }[];
  }[] = [];
  const not_graded = [...ev.not_graded];
  for (const c of ev.children) {
    const o = said.get(c.student_id) ?? {};
    const own: TranscriptLine[] = c.lines.map((l) => ({ t: l.t, text: l.text, teacher: false }));
    const seen = new Set<string>();
    const criteria = arr(o.criteria).flatMap((x) => {
      const k = obj(x);
      const name = str(k.criterion, 20), score = Number(k.score), text = str(k.quote, 400);
      if (!SPEAKING_CRITERIA.includes(name) || seen.has(name) || !Number.isInteger(score) || score < 1 || score > 4) return [];
      const line = text ? findLine(own, text, 0) : null;
      if (!line) return [];
      seen.add(name);
      return [{ criterion: name, score, t: line.t, quote: text }];
    });
    if (criteria.length < SPEAKING_MIN_CRITERIA) { not_graded.push({ student_id: c.student_id, reason: "not_enough_evidence" }); continue; }
    const average = Math.round((criteria.reduce((n, k) => n + k.score, 0) / criteria.length) * 10) / 10;
    graded.push({ student_id: c.student_id, average, score: Math.round((average / 4) * 100), words: c.words,
      comment: str(o.comment, 400), criteria });
  }
  return { from_s: ev.from_s, to_s: ev.to_s, complete: ev.complete, incomplete_reason: ev.incomplete_reason, graded, not_graded };
}

/** "[mm:ss t=N] T: / S: / ?: text" lines for the prompt. */
export function transcriptText(lines: TranscriptLine[]): string {
  const mmss = (s: number) => { const r = Math.max(0, Math.round(s)); return `${Math.floor(r / 60)}:${String(r % 60).padStart(2, "0")}`; };
  return lines.map((l) => `[${mmss(l.t)} t=${Math.round(l.t)}] ${l.teacher ? "T" : l.student ? "S" : "?"}: ${l.text}`).join("\n");
}

/** The most lines of a transcript one draft reads. */
export const TRANSCRIPT_MAX_LINES = 2500;

/** The lines a draft reads, and a sentence when that is not all of them (null otherwise). */
export function cutTranscript(all: TranscriptLine[], max = TRANSCRIPT_MAX_LINES): { lines: TranscriptLine[]; said: string | null } {
  if (all.length <= max) return { lines: all, said: null };
  const n = (x: number) => x.toLocaleString("en-US");
  return {
    lines: all.slice(0, max),
    said: `The transcript is very long: only its first ${n(max)} of ${n(all.length)} lines were read, so what happened after that is not in this draft.`,
  };
}

/** The lesson monitor report's lines, in order. `groups` maps voice group keys (G1...) to teacher answers. */
export function readTranscript(body: unknown, maxLines = TRANSCRIPT_MAX_LINES, groups: Record<string, string> = {}): TranscriptLine[] {
  // A line is the teacher's when the teacher named its voice group as "teacher", the adult-voice veto marked it, or
  // the report says the teacher wore the "teacher" microphone and the line came from it (who:"T" or src:"teacher").
  // A line is verified student speech ("S") only when a child was tapped (`m`) or its voice group was answered as a child/several.
  const micsKnown = obj(obj(body).mics).teacher_worn === true;
  return arr(obj(body).lines).flatMap((x) => {
    const l = obj(x);
    const t = typeof l.t === "number" && Number.isFinite(l.t) ? l.t : null;
    const text = str(l.text, 500);
    const m = str(l.m, 40);
    const g = /^G\d{1,3}$/.test(str(l.g)) ? str(l.g) : "";
    const ans = g ? groups[g] : undefined;
    const teacher = ans === "teacher" || l.adult === true || (micsKnown && (l.who === "T" || str(l.src, 12) === "teacher"));
    const student = !teacher && (Boolean(m) || ans === "child" || ans === "several");
    return t === null || !text ? [] : [{
      t, text, teacher,
      ...(student ? { student: true } : {}),
      ...(m ? { m } : {}),
      ...(l.u === true || l.f === true ? { unsure: true } : {}),
    }];
  }).sort((a, b) => a.t - b.t).slice(0, maxLines);
}

/** Hanoi has no daylight saving: a lesson's local date and time is +07:00. */
export function lessonWindow(date: string, start: string, end: string, afterMinutes = 30) {
  const at = (t: string) => new Date(`${date}T${t.length === 5 ? t + ":00" : t.slice(0, 8)}+07:00`);
  const from = at(start), to = at(end);
  return { from: from.toISOString(), to: new Date(to.getTime() + afterMinutes * 60_000).toISOString() };
}

/* ------------------------------------------------------------------ a transcript the teacher pasted
 * Owner, 25 Nov 2026: a transcript pasted into Record & transcripts feeds the report exactly as the
 * lesson monitor's does: the same TranscriptLine[], the same prompt, the same quote checks. No name
 * rides along: a line is the teacher's ("T") or someone else's. Mirrors parseSpokenTranscript in
 * src/lib/sessionClassReport.ts (the browser's reading of the same text); this file imports nothing. */

const PT_TIME = /^\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d+)?$/;
const PT_CUE = /^(\d{1,2}:)?\d{2}:\d{2}(?:[.,]\d+)?\s*-->\s*(\d{1,2}:)?\d{2}:\d{2}(?:[.,]\d+)?/;
const PT_LABELLED = /^([A-Za-z\u00C0-\u1EF9][^:\n]{0,39}?):\s+(.*)$/;
const ptSeconds = (stamp: string): number | null => {
  const m = /^(?:(\d{1,2}):)?(\d{2}):(\d{2})(?:[.,](\d+))?/.exec(stamp.trim());
  return m ? Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) + (m[4] ? Number(`0.${m[4]}`) : 0) : null;
};
const ptFold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();

/** Is this speaker label the lesson's teacher? "Teacher", or the teacher's own name (full, or two parts of it). */
export function pastedLabelIsTeacher(label: string, teacherNames: string[]): boolean {
  const a = ptFold(label);
  if (!a) return false;
  if (a === "teacher") return true;
  for (const n of teacherNames) {
    const b = ptFold(n);
    if (!b) continue;
    if (a === b) return true;
    const ap = a.split(" "), bp = b.split(" ");
    const shared = ap.filter((p) => bp.includes(p)).length;
    if (shared >= 2 || (ap.length === 1 && shared === 1 && bp.length >= 2)) return true;
  }
  return false;
}

/**
 * The lines of a pasted transcript (WebVTT, SRT, "Name: text" from Meet/Zoom, Otter, or plain text).
 * A line with no clock time gets its position as its time, so order is kept and a quote can still be found.
 * Plain text with no speaker labels is read line by line, every line someone else's.
 */
export function readPastedTranscript(raw: unknown, teacherNames: string[] = [], maxLines = TRANSCRIPT_MAX_LINES): TranscriptLine[] {
  const lines = String(typeof raw === "string" ? raw : "").split(/\r?\n/).map((l) => l.trim());
  const seen = new Map<string, number>();
  for (const line of lines) {
    const l = PT_LABELLED.exec(line);
    if (l && !/^https?$/i.test(l[1]) && !/\d{1,2}:\d{2}/.test(l[1])) seen.set(l[1].trim(), (seen.get(l[1].trim()) ?? 0) + 1);
  }
  const speakers = new Set([...seen].filter(([, n]) => n >= 3).map(([k]) => k));

  type Turn = { speaker: string | null; text: string; t: number | null };
  const turns: Turn[] = [];
  let clock: number | null = null;
  let last: Turn | null = null;
  let labelled = false;
  const start = (speaker: string | null, text: string) => { last = { speaker, text, t: clock }; if (speaker) labelled = true; if (text || speaker) turns.push(last); };
  for (const line of lines) {
    if (!line || line === "WEBVTT" || /^NOTE\b/.test(line) || /^\d+$/.test(line)) continue;
    if (PT_CUE.test(line)) { clock = ptSeconds(line); continue; }
    if (PT_TIME.test(line)) { clock = ptSeconds(line) ?? clock; continue; }
    const v = /^<v\s+([^>]+)>(.*?)(?:<\/v>)?$/.exec(line);
    if (v) { start(v[1].trim(), v[2].trim()); continue; }
    const o = /^([A-Za-z][\w .'-]{0,30}?)\s{2,}(\d{1,2}:\d{2}(?::\d{2})?)$/.exec(line);
    if (o) { clock = ptSeconds(o[2]); labelled = true; last = { speaker: o[1].trim(), text: "", t: clock }; turns.push(last); continue; }
    const l = PT_LABELLED.exec(line);
    if (l && speakers.has(l[1].trim())) { start(l[1].trim(), l[2].trim()); continue; }
    if (last && labelled) { (last as Turn).text = `${(last as Turn).text} ${line}`.trim(); continue; }
    start(null, line); // plain text: one line, one turn
  }
  return turns
    .filter((t) => t.text)
    .slice(0, maxLines)
    .map((t, i) => {
      const teacher = t.speaker ? pastedLabelIsTeacher(t.speaker, teacherNames) : false;
      return { t: t.t ?? i, text: t.text.slice(0, 500), teacher, ...(t.speaker && !teacher ? { student: true } : {}) };
    });
}

export interface PastedRow { id: string; session_id?: string | null; transcript_date?: string | null; status?: string | null; raw_text?: string | null; analysis?: unknown }

/**
 * Which pasted transcript belongs to a lesson: one a person filed under it (stored session_id, or the
 * choice kept in analysis.session_match), else one dated that day when the class had exactly ONE lesson that
 * day and the transcript is not filed anywhere else. The fullest analysed text wins.
 */
export function pickPastedTranscript(rows: PastedRow[], sessionId: string, sessionDate: string, lessonsThatDay: number): PastedRow | null {
  const usable = rows.filter((r) => String(r.raw_text ?? "").trim().length >= 200).filter((r) => {
    const m = obj(obj(r.analysis).session_match);
    const chosen = "session_id" in m ? (typeof m.session_id === "string" ? m.session_id : null) : undefined;
    if (r.session_id) return r.session_id === sessionId;
    if (chosen !== undefined) return chosen === sessionId;
    return lessonsThatDay === 1 && r.transcript_date === sessionDate;
  });
  usable.sort((a, b) => (Number(b.status === "analyzed") - Number(a.status === "analyzed")) || (String(b.raw_text).length - String(a.raw_text).length));
  return usable[0] ?? null;
}

/* ------------------------------------------------------------------ the class recorder started late
 * Owner, 30 Nov 2026 (Mars): the class recorder started 35 minutes into the lesson, and the teacher had
 * recorded the start on a phone, uploaded it under Record & transcripts and filed it under the lesson. The
 * draft reads both: the uploaded part first, then the recorder's. Only when the recorder started at least
 * LATE_START_S after the lesson began, and only a transcript a person FILED under this lesson
 * (pickPastedTranscript with no same-day guess): a phone backup of a lesson the recorder caught whole would
 * only say everything twice. Each part keeps its own clock (seconds from the start of that recording), so the
 * recorder's lines keep the times the speaking grade and the lesson page use. */

export const LATE_START_S = 5 * 60;

/** Seconds after the lesson's scheduled start that the recording's first sample was taken (0 when on time or unknown). */
export function lateStartSeconds(rec: unknown): number {
  const r = obj(rec);
  const started = Date.parse(String(r.started_at ?? "")), sched = Date.parse(String(r.scheduled_start ?? ""));
  if (!Number.isFinite(started) || !Number.isFinite(sched)) return 0;
  const pre = Number(r.pre_start_ms);
  return Math.max(0, Math.round((started - (Number.isFinite(pre) ? pre : 0) - sched) / 1000));
}

/** The uploaded part, then the recorder's lines (in that order: the two clocks overlap). The recorder's lines are kept whole. */
export function joinLateStart(before: TranscriptLine[], recorder: TranscriptLine[], maxLines = 3500): { lines: TranscriptLine[]; before: number } {
  const head = before.slice(0, Math.max(0, maxLines - recorder.length));
  return { lines: [...head, ...recorder], before: head.length };
}

/** The prompt's transcript when the two parts are joined: each part named, with what its clock means. */
export function joinedTranscriptText(lines: TranscriptLine[], before: number, lateBySeconds: number): string {
  const min = Math.round(lateBySeconds / 60);
  return `PART 1 - recorded separately (the teacher's phone) before the class recorder started; times from the start of that recording, which began at about the lesson's start; its end may overlap part 2:\n`
    + `${transcriptText(lines.slice(0, before))}\n\n`
    + `PART 2 - the class recorder, which started about ${min} minute${min === 1 ? "" : "s"} into the lesson; times from the start of the class recorder:\n`
    + transcriptText(lines.slice(before));
}
