// Server-side mirror of src/lib/lessonPack/paper.ts for building a lesson's printable pile in Deno edge functions
// (zalo-bot sends the ready-to-print duplex PDF directly to the teacher on Zalo).
//
// Every student sheet is built from studentQuestion(), so no answer, accepted answer, explanation or spoken target ever
// reaches a child's sheet.
import {
  dayLabel, htmlToHomeworkParts, pileWords, recallWords, shortenedWords, stop, unsubmittedHomeworksForStudent,
  type PackAssignedHomework, type PackData, type PackQuizQuestion, type RunSheet,
} from "./lesson-pack-run-sheet.ts";
import { PICTURE_WORDS } from "./picture-words.ts";

export interface PdfDocItem {
  q: string;
  options?: string[];
  answer?: string;
  layout?: "circle" | "match" | "trace" | "copy" | "say";
  pictures?: { src: string; label?: string }[];
  words?: string[];
  model?: string;
  key?: string;
}

export interface PdfDocBlock {
  heading: string;
  eyebrow?: string;
  chips?: string[];
  paragraphs?: string[];
  lists?: { title?: string; style: "steps" | "bullets" | "frames" | "checks"; items: string[] }[];
  questions?: { title?: string; instructions?: string; space: "line" | "box" | "none"; items: PdfDocItem[] };
  table?: { head: string[]; rows: string[][] };
  teacher?: { title: string; lines: string[] }[];
  writingLines?: number;
  breakBefore?: boolean;
}

export interface PdfLessonMaterial {
  kind: "lesson" | "worksheet" | "assessment" | "homework";
  title: string;
  course: string;
  subtitle?: string;
  className?: string;
  nameLine?: boolean;
  studentName?: string;
  scoreOutOf?: number;
  blocks: PdfDocBlock[];
}

export interface PaperDoc {
  title: string;
  role: "cover" | "run-sheet" | "key" | "sheet" | "homework" | "spare";
  variant: "teacher" | "student";
  material: PdfLessonMaterial;
}

const PICTURE_SET = new Set(PICTURE_WORDS);
function pictureKey(word: string | null | undefined): string {
  return String(word ?? "").toLowerCase().replace(/[^\p{L}\p{N}' -]+/gu, " ").replace(/\s+/g, " ").trim()
    .replace(/^(a|an|the|some) /, "");
}
function photo(word: string): { src: string; label: string } | null {
  const key = pictureKey(word);
  if (!key || key.includes("/") || !PICTURE_SET.has(key)) return null;
  return { src: `/deck-photos/${key.replace(/\s+/g, "-")}.jpg`, label: word };
}

type Family = { kinds: string[]; heading: string; instructions: string; space: "line" | "box" | "none" };
const FAMILIES: Family[] = [
  { kinds: ["choice", "gap"], heading: "Remember and write", instructions: "Write the missing word from memory, or tick one. / Tự nhớ và viết từ còn thiếu, hoặc chọn một đáp án.", space: "none" },
  { kinds: ["fix", "transform", "combine", "order"], heading: "Write the sentence", instructions: "Write the whole sentence on the line. / Viết cả câu vào dòng kẻ.", space: "line" },
];
const TIER: Record<string, number> = { choice: 0, gap: 0, fix: 1, transform: 2, combine: 2, order: 2, write: 3, listen: 0, match: 0, trace: 0, copy: 0, say: 0 };
const FLOOR = ["listen", "match", "trace", "copy", "say"];
const RUNG = ["Warm up", "Think", "Stretch", "Stretch"];

export function ladder<T extends { kind: string }>(questions: T[]): T[] {
  return questions.map((q, i) => ({ q, i })).sort((a, b) => (TIER[a.q.kind] ?? 1) - (TIER[b.q.kind] ?? 1) || a.i - b.i).map((x) => x.q);
}

const TASKS: Record<string, { label: string; said: RegExp }> = {
  fix: { label: "Find the mistake and write it correctly", said: /mistake|correct|wrong|fix/i },
  transform: { label: "Rewrite", said: /^(make|rewrite|change|write|turn|start|use|say|give|answer|ask|put)\b/i },
  combine: { label: "Join into one sentence", said: /^(join|combine|make one|link)\b/i },
  order: { label: "Put the words in order", said: /order|unscramble|arrange/i },
};

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export function paperOptions(q: Pick<PackQuizQuestion, "id" | "options">): string[] {
  return [...(q.options ?? [])].map((o, i) => ({ o, k: hash(`${q.id}|${o}|${i}`) })).sort((a, b) => a.k - b.k || a.o.localeCompare(b.o)).map((x) => x.o);
}

export function studentQuestion(q: PackQuizQuestion): PackQuizQuestion {
  return {
    id: q.id, kind: q.kind, prompt: q.prompt, options: q.options ?? null, start: q.start ?? null,
    frames: q.frames ?? null, min_words: q.min_words ?? null, min_sentences: q.min_sentences ?? null,
    checks: (q.checks ?? []).map((c) => ({ label: c.label })),
    ...(q.kind === "listen" ? { show: q.show === "word" ? "word" : "picture" } : {}),
    ...(q.kind === "say" && q.picture ? { picture: q.picture } : {}),
    ...(q.kind === "trace" || q.kind === "copy" ? { word: q.word ?? q.answer ?? null } : {}),
  };
}

function mixed(q: Pick<PackQuizQuestion, "id" | "options">): string[] {
  const stored = q.options ?? [], out = paperOptions(q);
  return out.length > 1 && out.every((o, i) => o === stored[i]) ? [...out.slice(1), out[0]] : out;
}

function floorItem(q: PackQuizQuestion, teacher: boolean, hasWritten: boolean): PdfDocItem {
  const options = (q.options ?? []).filter(Boolean);
  const said = (t: string) => `Say: "${t.trim()}"`;
  const why = q.explain ? `  ·  ${q.explain}` : "";
  if (q.kind === "listen") {
    const photos = q.show === "word" ? [] : options.map(photo);
    const pictures = photos.length && photos.every(Boolean) ? paperOptions(q).map((o) => photo(o)!) : null;
    const sentences = !pictures && options.some((o) => o.trim().split(/\s+/).length > 1);
    const story = hasWritten && !/^listen\b/i.test(q.prompt.trim());
    if (sentences) {
      return {
        q: story ? q.prompt.trim() : "Listen. Tick the right one.",
        options: paperOptions(q),
        ...(teacher && q.answer ? { answer: `${said(q.heard || q.answer)}  ·  ${q.answer}${why}` } : {}),
      };
    }
    return {
      q: pictures ? (story ? q.prompt.trim() : "Listen. Circle the picture.") : "Listen. Circle the word.", layout: "circle",
      ...(pictures ? { pictures } : { words: paperOptions(q) }),
      ...(teacher && q.answer ? { key: q.answer, answer: `${said(q.heard || q.answer)}  ·  ${q.answer}${why}` } : {}),
    };
  }
  if (q.kind === "match") {
    const pairs = options.map((o) => ({ o, p: photo(o) })).filter((x) => x.p);
    const words = pairs.length ? pairs.map((x) => x.o) : options;
    return {
      q: pairs.length ? "Draw a line from each picture to its word." : "Draw a line to match each word.", layout: "match",
      ...(pairs.length ? { pictures: pairs.map((x) => x.p!) } : {}),
      words: mixed({ id: q.id, options: words }),
      ...(teacher ? { answer: `Read each word aloud. Top to bottom: ${words.join(", ")}${why}` } : {}),
    };
  }
  if (q.kind === "trace" || q.kind === "copy") {
    const word = (q.word ?? q.answer ?? "").trim().slice(0, 24);
    return {
      q: q.kind === "trace" ? "Trace the word." : "Copy the word.", layout: q.kind,
      ...(word ? { model: word } : {}),
      ...(teacher && word ? { answer: `${said(word)}${why}` } : {}),
    };
  }
  const shown = q.picture ? photo(q.picture) : null;
  return {
    q: teacher ? `Ask: "${q.prompt.trim()}"` : "Answer your teacher.", layout: "say",
    ...(shown ? { pictures: [shown] } : {}),
    ...(teacher ? (q.answer ? { answer: `${q.answer}${why}` } : {}) : { options: ["Said it"] }),
  };
}

function questionText(q: PackQuizQuestion): string {
  const task = TASKS[q.kind];
  const lead = task && !task.said.test(q.prompt) ? `${task.label}: ` : "";
  if (q.kind === "order") return `${lead}${q.prompt} ${(q.options ?? []).join("  /  ")}`.trim();
  if (q.kind === "transform" && q.start) return `${lead}${q.prompt} Start: "${q.start.trim()} ..."`;
  return `${lead}${q.prompt}`;
}

function answerText(q: PackQuizQuestion): string | undefined {
  if (!q.answer) return undefined;
  const also = (q.accept ?? []).filter((a) => a && a.trim().toLowerCase() !== q.answer!.trim().toLowerCase());
  return [q.answer, also.length ? `Also right: ${also.join(" | ")}` : "", q.explain ? `Why: ${q.explain}` : ""].filter(Boolean).join("  ·  ");
}

export function quizBlocks(all: PackQuizQuestion[], teacher: boolean): PdfDocBlock[] {
  const questions = ladder(all);
  const blocks: PdfDocBlock[] = [];
  const young = questions.filter((q) => FLOOR.includes(q.kind));
  const hasWritten = questions.some((q) => !FLOOR.includes(q.kind));
  if (young.length) {
    blocks.push({
      heading: "Listen and do", chips: [hasWritten ? "Listen and speak" : "No writing from memory"],
      questions: {
        instructions: teacher
          ? "Say each one aloud, twice, and give the children time. Tick \"Said it\" on the child's sheet yourself."
          : "Your teacher says each one. / Cô giáo đọc từng câu.",
        space: "none", items: young.map((q) => floorItem(q, teacher, hasWritten)),
      },
    });
  }
  const order: Family[] = [];
  for (const q of questions) {
    const f = FAMILIES.find((x) => x.kinds.includes(q.kind));
    if (f && !order.includes(f)) order.push(f);
  }
  for (const f of order) {
    const mine = questions.filter((q) => f.kinds.includes(q.kind));
    const rungs = [...new Set(mine.map((q) => RUNG[TIER[q.kind] ?? 1]))];
    const instructions = f.kinds.includes("gap") && !mine.some((q) => q.kind === "choice")
      ? "Write the missing word from memory. Spell it carefully. / Tự nhớ và viết từ còn thiếu, chú ý chính tả."
      : f.instructions;
    const items = mine.map((q) => {
      const a = teacher ? answerText(q) : undefined;
      return {
        q: questionText(q),
        ...(q.kind === "choice" && (q.options ?? []).length ? { options: paperOptions(q) } : {}),
        ...(a ? { answer: a } : {}),
      };
    });
    blocks.push({ heading: f.heading, chips: rungs, questions: { instructions, space: f.space, items } });
  }
  for (const q of questions.filter((x) => x.kind === "write")) {
    const length = [q.min_sentences ? `${q.min_sentences} sentences or more` : "", q.min_words ? `${q.min_words} words or more` : ""].filter(Boolean).join(", ");
    const lists: NonNullable<PdfDocBlock["lists"]> = [];
    if ((q.frames ?? []).length) lists.push({ title: "Sentence starters", style: "frames", items: q.frames! });
    const checks = (q.checks ?? []).map((c) => c.label.trim().replace(/[.]+$/, "")).filter(Boolean);
    const paragraphs = [q.prompt];
    if (checks.length) paragraphs.push(`Before you finish, check: ${checks.map((c) => c.charAt(0).toLowerCase() + c.slice(1)).join(" · ")}.`);
    blocks.push({
      heading: "Write", chips: ["Stretch", ...(length ? [length] : [])],
      paragraphs,
      ...(lists.length ? { lists } : {}),
      writingLines: Math.min(9, Math.max(5, Math.ceil((q.min_words ?? 40) / 9) + 1)),
      ...(teacher && (q.answer || q.explain) ? { teacher: [{ title: "A good answer", lines: [q.answer ?? "", q.explain ?? ""].filter(Boolean) }] } : {}),
    });
  }
  return blocks;
}

const quizCourse = (data: PackData) => `${data.session.class_name} · from the lesson on ${dayLabel(data.prev.date) || "last time"}`;
const quizSub = (data: PackData, rest: string) =>
  (data.prev.lesson?.title ? `${data.prev.lesson.title.slice(0, 160)} · ${rest}` : rest.charAt(0).toUpperCase() + rest.slice(1));

export function quizSheet(data: PackData, studentName: string | null): PaperDoc {
  const questions = (data.prev.quiz ?? []).map(studentQuestion);
  return {
    title: `${data.session.class_name} quiz · ${studentName ?? "spare"}`,
    role: studentName ? "sheet" : "spare",
    variant: "student",
    material: {
      kind: "worksheet", title: "Recall check", course: quizCourse(data),
      subtitle: quizSub(data, `for ${dayLabel(data.session.date)}, at the start of class`),
      ...(studentName ? { studentName } : { nameLine: true }),
      scoreOutOf: questions.length,
      blocks: quizBlocks(questions, false),
    },
  };
}

export function homeworkSheet(data: PackData, studentName: string, homeworks: PackAssignedHomework[]): PaperDoc {
  const cut = (t: string, n: number) => (t.length > n ? `${t.slice(0, n).replace(/\s+\S*$/, "").replace(/[\s,;:.]+$/, "")}…` : t);
  const items = homeworks.slice(0, 3);
  const single = items.length === 1;
  const blocks: PdfDocBlock[] = items.map((hw, idx) => {
    const parsed = htmlToHomeworkParts(hw.body);
    const paragraphs = parsed.paragraphs.slice(0, single ? 10 : 4);
    const bullets = parsed.bullets.slice(0, single ? 10 : 4);
    if ((hw.files ?? []).length) {
      paragraphs.push(`Attached in app: ${hw.files!.map((f) => f.file_name).join(", ").slice(0, 220)}.`);
    }
    if (!paragraphs.length && !bullets.length) {
      paragraphs.push("Complete this homework neatly on the lines below.");
    }
    const textWeight = paragraphs.length + bullets.length;
    const linesBudget = single
      ? Math.max(5, Math.min(12, 16 - Math.ceil(textWeight * 0.7)))
      : Math.max(3, Math.min(5, 7 - Math.ceil(textWeight * 0.5)));
    const dueChip = hw.due_date ? `Due ${dayLabel(hw.due_date) || hw.due_date}` : "";
    return {
      heading: single ? "Homework instructions" : cut(`${idx + 1}. ${hw.title}`, 140),
      ...(dueChip ? { chips: [dueChip] } : {}),
      ...(paragraphs.length ? { paragraphs } : {}),
      ...(bullets.length ? { lists: [{ style: "bullets" as const, items: bullets }] } : {}),
      writingLines: linesBudget,
    };
  });
  return {
    title: `${data.session.class_name} homework · ${studentName}`,
    role: "homework",
    variant: "student",
    material: {
      kind: "homework",
      title: single ? cut(items[0].title || "Homework", 140) : "Homework to complete",
      course: `${data.session.class_name} · for ${dayLabel(data.session.date) || "class"}`,
      subtitle: "Not submitted in the app — complete on this sheet",
      studentName,
      blocks,
    },
  };
}

export function answerKey(data: PackData): PaperDoc {
  const questions = data.prev.quiz ?? [];
  return {
    title: `${data.session.class_name} quiz · answer key`,
    role: "key",
    variant: "teacher",
    material: {
      kind: "worksheet", title: "Recall check · answer key", course: quizCourse(data),
      subtitle: quizSub(data, "for the teacher: go over every answer with the class straight after the quiz"),
      scoreOutOf: questions.length,
      blocks: quizBlocks(questions, true),
    },
  };
}

export function runSheetDoc(rs: RunSheet): PaperDoc {
  const blocks: PdfDocBlock[] = [];
  const cut = (t: string, n: number) => (t.length > n ? `${t.slice(0, n).replace(/\s+\S*$/, "").replace(/[\s,;:.]+$/, "")}…` : t);
  const who = [stop(`${rs.people.expected} ${rs.people.expected === 1 ? "child" : "children"} expected: ${rs.people.names.join(", ") || "nobody on the list"}`)];
  if (rs.people.fresh.length) who.push(stop(`New in the last two weeks: ${rs.people.fresh.join(", ")}`));
  if (rs.people.away.length) who.push(stop(`On a break: ${rs.people.away.join(", ")}`));
  if (rs.staff.length) who.push(stop(`With you: ${rs.staff.join(", ")}`));
  const first: string[] = [who.join(" ")];
  if (rs.lesson?.focus.length) first.push(stop(`Today: ${rs.lesson.focus.slice(0, 2).join("; ")}`));
  const last: string[] = [];
  if (rs.last.note) last.push(rs.last.note);
  if (rs.last.homework) last.push(rs.last.homework);
  if (rs.recall.on) last.push(recallWords(rs.recall));
  if (last.length) first.push(last.join(" "));
  blocks.push({
    heading: "Before you start",
    ...(rs.last.day ? { eyebrow: cut(`Last lesson ${rs.last.day}${rs.last.title ? `: ${rs.last.title}` : ""}`, 80) } : {}),
    paragraphs: first,
    ...(rs.last.mistakes.length ? { lists: [{ title: "Mistakes from last lesson to work on", style: "steps" as const, items: rs.last.mistakes.map((m) => cut(m.issue, 140)) }] } : {}),
  });
  if (rs.timeline.length) {
    blocks.push({
      heading: "Plan",
      ...(rs.over > 0 || rs.shortened > 0 ? { paragraphs: [
        ...(rs.shortened > 0 ? [shortenedWords(rs.shortened)] : []),
        ...(rs.over > 0 ? [`This plan is ${rs.over} minutes longer than the lesson: cut a step.`] : []),
      ] } : {}),
      table: { head: ["Time", "Min", "What", "Book and audio"], rows: rs.timeline.map((r) => [r.at, String(r.m), r.g && r.g !== "Activity" ? `${r.g}: ${r.t}` : r.t, r.w]) },
    });
  } else if (rs.lessonNote) blocks.push({ heading: "Plan", paragraphs: [rs.lessonNote] });
  if (rs.prepare.length || rs.homework.length) {
    blocks.push({
      heading: rs.prepare.length && rs.homework.length ? "Prepare, and homework to set" : rs.prepare.length ? "Prepare" : "Homework to set today",
      lists: [
        ...(rs.prepare.length ? [{ style: "checks" as const, items: rs.prepare.map((t) => cut(t, 110)) }] : []),
        ...(rs.homework.length ? [{ ...(rs.prepare.length ? { title: "Homework to set today" } : {}), style: "bullets" as const, items: rs.homework.map((t) => cut(t, 120)) }] : []),
      ],
    });
  }
  return {
    title: `${rs.className} run sheet`,
    role: "run-sheet",
    variant: "teacher",
    material: {
      kind: "lesson",
      title: rs.lesson ? rs.lesson.title : `${rs.className}: run sheet`,
      course: `${rs.className} · ${rs.day} · ${rs.time}${rs.teacher ? ` · ${rs.teacher}` : ""}`,
      ...(rs.lesson ? { subtitle: [rs.lesson.course, rs.lesson.pages].filter(Boolean).join(" · ").slice(0, 300) } : {}),
      blocks,
    },
  };
}

export function coverDoc(data: PackData, rs: RunSheet, pile: { sheets: number; homework_sheets?: number; spare: number; key: boolean; run_sheet: boolean }): PaperDoc {
  const hasHw = Number(pile.homework_sheets ?? 0) > 0;
  const names = data.roster.map((r) => (hasHw && unsubmittedHomeworksForStudent(data, r.id).length > 0 ? `${r.name} (+HW)` : r.name));
  const rows: string[][] = [];
  const half = Math.ceil(names.length / 2);
  for (let i = 0; i < half; i++) rows.push([names[i] ?? "", "", names[i + half] ?? "", ""]);
  return {
    title: `${rs.className} cover`,
    role: "cover",
    variant: "teacher",
    material: {
      kind: "lesson",
      title: `${rs.className} · ${rs.time.split("-")[0]}`,
      course: `${rs.day} · ${rs.time}${rs.teacher ? ` · ${rs.teacher}` : ""}`,
      subtitle: "Papers for this lesson. Please leave the pile for its teacher.",
      blocks: [
        { heading: "In this pile", paragraphs: [`${pileWords(pile) || "Nothing"}.`.replace(/^./, (c) => c.toUpperCase())] },
        ...(names.length ? [{ heading: "Children", table: { head: ["Name", "Here", "Name", "Here"], rows } }] : []),
      ],
    },
  };
}

export interface PileOptions { spare: number; runSheetOnPaper: boolean }
export interface Pile { docs: PaperDoc[]; detail: { sheets: number; homework_sheets?: number; spare: number; key: boolean; run_sheet: boolean } }

export function buildPile(data: PackData, rs: RunSheet, o: PileOptions): Pile | null {
  const quiz = data.prev.quiz ?? [];
  if (!data.roster.length) return null;
  const perStudent = data.roster.map((r) => ({ student: r, homeworks: unsubmittedHomeworksForStudent(data, r.id) }));
  const homeworkCount = perStudent.filter((x) => x.homeworks.length > 0).length;
  if (!quiz.length && homeworkCount === 0) return null;
  const spare = quiz.length ? Math.max(0, Math.min(5, Math.round(o.spare))) : 0;
  const detail = {
    sheets: quiz.length ? data.roster.length : 0,
    ...(homeworkCount > 0 ? { homework_sheets: homeworkCount } : {}),
    spare,
    key: quiz.length > 0,
    run_sheet: o.runSheetOnPaper,
  };
  const docs: PaperDoc[] = [coverDoc(data, rs, detail)];
  if (o.runSheetOnPaper) docs.push(runSheetDoc(rs));
  if (quiz.length) docs.push(answerKey(data));
  for (const { student, homeworks } of perStudent) {
    if (quiz.length) docs.push(quizSheet(data, student.name));
    if (homeworks.length) docs.push(homeworkSheet(data, student.name, homeworks));
  }
  for (let i = 0; i < spare; i++) docs.push(quizSheet(data, null));
  return { docs, detail };
}
