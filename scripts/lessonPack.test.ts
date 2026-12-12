// Lesson packs (owner, 10 Dec 2026): the run sheet's fixed rules (src/lib/lessonPack/runSheet.ts, the same file the
// 20:00 Zalo message runs as supabase/functions/_lib/lesson-pack-run-sheet.ts), the pile of paper
// (src/lib/lessonPack/paper.ts) and the outlines the build writes into the site
// (scripts/vite/lesson-pack-outlines.mjs). The database side is scripts/pgtest/lesson-packs.test.mjs.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  ZALO_MAX, buildCatalog, buildRunSheet, clockLabel, clockMinutes, courseLabel, dayLabel, deckOutline, nextDeck, packLink,
  pileWords, prevWhyWords, printNoteText, printPlanWords, printStateWords, recallMinutes, recallWords, runSheetText, shortenedWords, shortNames, fitSteps, GO_OVER_MINUTES, GO_OVER_STEP,
  staffReplyText, suggestDeck, suggestWords, timeRange, type DeckOutline, type PackCatalog, type PackData,
} from "../src/lib/lessonPack/runSheet.ts";
import { answerKey, buildPile, homeworkSheet, paperOptions, quizBlocks, quizSheet, runSheetDoc, studentQuestion } from "../src/lib/lessonPack/paper.ts";
import { htmlToHomeworkParts, unsubmittedHomeworksForStudent } from "../src/lib/lessonPack/runSheet.ts";
import { duePrints, hanoiMs, hanoiMsFromUtc, lessonStartMs, type DayLesson, type PackDays } from "../src/lib/lessonPack/autopilot.ts";
// @ts-expect-error a plain .mjs build helper
import { lessonPackFiles } from "./vite/lesson-pack-outlines.mjs";

const repo = join(import.meta.dir, "..");

const DECK = {
  id: "od2e-l3-u12-l1", curriculum: "oxford-discover-2e", level: 3, unit: 12, lesson: 1, title: "Get Ready: Instruments of the world", minutes: 90,
  book: [{ book: "SB", pages: "116-117" }, { book: "WB", pages: "105-106" }],
  resources: [{ title: "Instrument cards", url: "https://example.org/x", source: "Twinkl", use: "sorting" }],
  slides: [
    { kind: "title", title: "Unit 12" },
    { kind: "objectives", items: ["I can say 10 instrument words.", "I can compare two instruments."] },
    { kind: "activity", title: "Picture recall", tag: "Review", mode: "whole", minutes: 3, steps: ["Say it"], teacherNote: "SECRET NOTE" },
    { kind: "vocab", words: [{ word: "flute", meaning: "m", example: "e" }, { word: "tuba", meaning: "m", example: "e" }], book: { book: "SB", pages: "116", track: "2.23" } },
    { kind: "activity", title: "Listen, point, say", tag: "Vocabulary", mode: "whole", minutes: 10, steps: [], book: { book: "SB", pages: "116", activities: ["A"], track: "2.23" } },
    { kind: "grammar", title: "as ... as", form: [], explanation: [], examples: [] },
    { kind: "speaking", title: "Which two sound the same?", mode: "pairs", minutes: 10, frames: [], prompts: [] },
    { kind: "writing", title: "Fix it", routine: "fix it", mode: "solo", minutes: 9, steps: [], checklist: [], items: [{ q: "He go.", answer: "SECRET ANSWER" }] },
    { kind: "check", title: "Unit 12 check", assessment: "a1", mode: "solo", minutes: 8, steps: [] },
    { kind: "homework", items: [{ label: "Workbook", detail: "Finish Unit 12 Get Ready." }] },
    { kind: "creative", thinking: "Create", uses: { words: [], grammar: [] }, base: { title: "Our school band", task: "", steps: [], frames: [], success: [], challenge: "" } },
  ],
};
const UNIT = { curriculum: "oxford-discover-2e", level: 3, unit: 12, title: "Instruments Around the World", decks: [DECK, { ...DECK, id: "od2e-l3-u12-l2", lesson: 2, title: "Read" }] };
const UNIT13 = { curriculum: "oxford-discover-2e", level: 3, unit: 13, title: "Thirteen", decks: [{ ...DECK, id: "od2e-l3-u13-l1", unit: 13, lesson: 1, title: "Thirteen one" }] };
const OTHER = { curriculum: "reach-higher", level: 3, unit: 1, title: "Happy to Help", decks: [{ ...DECK, id: "rh-l3-u1-l1", curriculum: "reach-higher", unit: 1, title: "Unit Launch" }] };
const CATALOG: PackCatalog = buildCatalog([UNIT13, OTHER, UNIT]);
const OUTLINE: DeckOutline = deckOutline(DECK, UNIT);

const QUIZ = [
  { id: "q1", kind: "choice", prompt: "Last weekend I ___ to the park.", options: ["went", "go", "goes"], answer: "went", explain: "Past." },
  { id: "q2", kind: "gap", prompt: "First I knock, ___ I offer help.", answer: "then", accept: ["Then", "next"] },
  { id: "q3", kind: "order", prompt: "Put the words in order.", options: ["mine?", "house", "Which", "is"], answer: "Which house is mine?" },
  { id: "q4", kind: "fix", prompt: "Last weekend, I play football.", answer: "Last weekend, I played football." },
  { id: "q5", kind: "transform", prompt: "Make it a question: The violin is sweet.", start: "Is", answer: "Is the violin sweet?" },
  { id: "q6", kind: "choice", prompt: "A person near your house is your ___.", options: ["neighbour", "teacher", "volunteer"], answer: "neighbour" },
  { id: "q7", kind: "write", prompt: "Write about your weekend.", frames: ["Last weekend I ..."], min_words: 30, min_sentences: 4, checks: [{ label: "Uses the past", label_vi: "x" }], answer: "A model.", explain: "Past forms." },
];
const DATA: PackData = {
  session: { id: "11111111-1111-4111-8111-111111111111", class_id: "c", date: "2026-12-11", start_time: "17:30:00", end_time: "19:00:00", status: "Scheduled", class_name: "Venus", curriculum: "Oxford Discover 2nd edition, Level 3", teacher_name: "Victor" },
  staff: [{ name: "Victor", teacher: true }, { name: "Phuong An", teacher: false }],
  roster: [{ id: "s1", name: "Linh Nguyen", new: false }, { id: "s2", name: "Linh Tran", new: true }, { id: "s3", name: "Bao Chau", new: false }],
  away: ["Minh Anh"],
  prev: {
    session_id: "p", date: "2026-12-08", report_id: "r", why: null, lesson: { title: "Instruments and past tense" },
    gaps: [{ issue: "Using the present after 'last weekend'.", suggestion: "Quick drill: go, went." }, { issue: "Leaving out 'more'.", suggestion: "" }],
    homework: { id: "h", title: "Review quiz" }, quiz: QUIZ, done: ["s1"],
    next_lesson: { en: "Next time we read about a concert." },
  },
  deck: { chosen: null, this_lesson: null, taught: { deck_id: "od2e-l3-u12-l1", date: "2026-12-08" }, opened: null },
  print: { state: "none", detail: {} },
  settings: { print_mode: "ask", print_minutes_before: 30, spare_copies: 1, two_sided: true, run_sheet_on_paper: true, site_base: "https://user.hanoienglish.com" },
};
const LINK = packLink(DATA.settings.site_base, DATA.session.id);

describe("the same file on both sides", () => {
  test("the page's rules and the server's rules are one file", () => {
    expect(readFileSync(join(repo, "supabase/functions/_lib/lesson-pack-run-sheet.ts"), "utf8")).toBe(readFileSync(join(repo, "src/lib/lessonPack/runSheet.ts"), "utf8"));
  });
  test("it imports nothing", () => {
    expect(readFileSync(join(repo, "src/lib/lessonPack/runSheet.ts"), "utf8")).not.toMatch(/^\s*import\s/m);
  });
});

describe("days and clocks", () => {
  test("a lesson's day is named without reading a clock", () => {
    expect(dayLabel("2026-12-11")).toBe("Fri 11 Dec");
    expect(dayLabel("")).toBe("");
    expect(dayLabel(null)).toBe("");
  });
  test("times", () => {
    expect(clockMinutes("17:30:00")).toBe(1050);
    expect(clockMinutes("x")).toBeNull();
    expect(clockLabel(1050 - 30)).toBe("17:00");
    expect(clockLabel(-10)).toBe("23:50");
    expect(timeRange("17:30:00", "19:00:00")).toBe("17:30-19:00");
  });
  test("two children with one first name are told apart", () => {
    expect(shortNames(["Linh Nguyen", "Linh Tran", "Bao Chau"])).toEqual(["Linh N.", "Linh T.", "Bao"]);
  });
});

describe("a lesson's outline", () => {
  test("the timed steps in order, with pages and audio", () => {
    expect(OUTLINE.steps.map((s) => [s.t, s.m, s.g])).toEqual([
      ["Picture recall", 3, "Review"], ["Listen, point, say", 10, "Vocabulary"], ["Which two sound the same?", 10, "Speaking"], ["Fix it", 9, "Writing"], ["Unit 12 check", 8, "Checkpoint"],
    ]);
    expect(OUTLINE.steps[1].w).toBe("SB p. 116 (A), track 2.23");
    expect(OUTLINE.pages).toBe("SB 116-117, WB 105-106");
    expect(OUTLINE.course).toBe("Oxford Discover 3 · Unit 12: Instruments Around the World");
  });
  test("the words and the grammar point, what to prepare, the homework", () => {
    expect(OUTLINE.focus).toEqual(["Words: flute, tuba", "Grammar: as ... as"]);
    expect(OUTLINE.prepare).toEqual(["Class audio, track 2.23 (SB p. 116)", "Print the checkpoint paper: Unit 12 check", "Optional worksheet (Twinkl): Instrument cards"]);
    expect(OUTLINE.homework).toEqual(["Workbook: Finish Unit 12 Get Ready.", "Creative homework: Our school band"]);
  });
  test("no answer and no teacher note is in an outline", () => {
    const text = JSON.stringify(OUTLINE);
    expect(text).not.toContain("SECRET");
    expect(text).not.toContain("example.org");
  });
  test("course names", () => {
    expect(courseLabel({ curriculum: "reach-higher", level: 3, unit: 1, title: "Happy to Help" })).toBe("Reach Higher Level 3 · Unit 1: Happy to Help");
    expect(courseLabel({ curriculum: "hec-ielts-sl", level: 1, unit: 2 })).toBe("HEC IELTS Speaking & Listening Year 1 · Term 2");
  });
});

describe("which lesson comes next", () => {
  test("the books are in teaching order whatever order the units come in", () => {
    const od = CATALOG.books.find((b) => b.curriculum === "oxford-discover-2e")!;
    expect(od.decks.map((d) => d.id)).toEqual(["od2e-l3-u12-l1", "od2e-l3-u12-l2", "od2e-l3-u13-l1"]);
    expect(nextDeck(CATALOG, "od2e-l3-u12-l2")?.id).toBe("od2e-l3-u13-l1");
    expect(nextDeck(CATALOG, "od2e-l3-u12-l1-grammar")?.id).toBe("od2e-l3-u12-l2");
    expect(nextDeck(CATALOG, "od2e-l3-u13-l1")).toBeNull();
    expect(nextDeck(CATALOG, "rh-l3-u1-l1")).toBeNull(); // never crosses into another book
    expect(nextDeck(CATALOG, "nothing")).toBeNull();
  });
  test("the teacher's choice wins", () => {
    expect(suggestDeck({ chosen: "od2e-l3-u13-l1", taught: { deck_id: "od2e-l3-u12-l1", date: "2026-12-08" } }, CATALOG)).toEqual({ deckId: "od2e-l3-u13-l1", why: "chosen" });
  });
  test("slides presented in this lesson are this lesson", () => {
    expect(suggestDeck({ this_lesson: "od2e-l3-u12-l2" }, CATALOG).why).toBe("taught");
    expect(suggestDeck({ opened: { deck_id: "od2e-l3-u12-l2", in_lesson: true, this_lesson: true } }, CATALOG)).toEqual({ deckId: "od2e-l3-u12-l2", why: "taught" });
  });
  test("slides opened since the last lesson are the teacher getting ready", () => {
    expect(suggestDeck({ taught: { deck_id: "od2e-l3-u12-l1", date: "2026-12-08" }, opened: { deck_id: "od2e-l3-u13-l1", preparing: true } }, CATALOG)).toEqual({ deckId: "od2e-l3-u13-l1", why: "prepared" });
  });
  test("otherwise the lesson after the one taught last", () => {
    const s = suggestDeck(DATA.deck, CATALOG);
    expect(s).toEqual({ deckId: "od2e-l3-u12-l2", why: "after_last", after: { deckId: "od2e-l3-u12-l1", date: "2026-12-08" } });
    expect(suggestWords(s)).toBe("The lesson after the one taught on Tue 8 Dec.");
  });
  test("slides opened inside an earlier lesson count as taught there; the later record wins", () => {
    expect(suggestDeck({ opened: { deck_id: "od2e-l3-u12-l1", in_lesson: true, lesson_date: "2026-12-08" } }, CATALOG).deckId).toBe("od2e-l3-u12-l2");
    expect(suggestDeck({ taught: { deck_id: "od2e-l3-u12-l1", date: "2026-12-01" }, opened: { deck_id: "od2e-l3-u12-l2", in_lesson: true, lesson_date: "2026-12-08" } }, CATALOG).deckId).toBe("od2e-l3-u13-l1");
  });
  test("the end of the book, a preview at home, and nothing known all say so instead of guessing", () => {
    expect(suggestDeck({ taught: { deck_id: "od2e-l3-u13-l1", date: "2026-12-08" } }, CATALOG).why).toBe("book_end");
    expect(suggestDeck({ opened: { deck_id: "od2e-l3-u12-l1", in_lesson: false, preparing: false } }, CATALOG)).toEqual({ deckId: null, why: "none" });
    expect(suggestDeck(null, CATALOG)).toEqual({ deckId: null, why: "none" });
    expect(suggestDeck({ chosen: "gone-deck" }, CATALOG)).toEqual({ deckId: null, why: "none" });
    expect(suggestDeck({ chosen: "od2e-l3-u12-l1" }, null)).toEqual({ deckId: null, why: "none" });
  });
});

describe("the run sheet", () => {
  const rs = buildRunSheet(DATA, OUTLINE, suggestDeck(DATA.deck, CATALOG));
  test("who is coming", () => {
    expect([rs.className, rs.day, rs.time, rs.teacher]).toEqual(["Venus", "Fri 11 Dec", "17:30-19:00", "Victor"]);
    expect(rs.people).toEqual({ expected: 3, names: ["Linh N.", "Linh T.", "Bao"], fresh: ["Linh T."], away: ["Minh"] });
    expect(rs.staff).toEqual(["Phuong An"]);
  });
  test("from last lesson: the mistakes and who has not done the quiz", () => {
    expect(rs.last.day).toBe("Tue 8 Dec");
    expect(rs.last.mistakes).toEqual([{ issue: "Using the present after 'last weekend'.", fix: "Quick drill: go, went." }, { issue: "Leaving out 'more'.", fix: "" }]);
    expect(rs.last.homework).toBe("Review quiz in the app: 1 of 3 done. Not yet: Linh T., Bao.");
    expect(buildRunSheet({ ...DATA, prev: { ...DATA.prev, done: ["s1", "s3"] } }, OUTLINE, { deckId: null, why: "none" }).last.homework).toBe("Review quiz in the app: 2 of 3 done. Not yet: Linh T.");
  });
  test("nobody and everybody are said in words, not as a list of every child", () => {
    expect(buildRunSheet({ ...DATA, prev: { ...DATA.prev, done: [] } }, OUTLINE, { deckId: null, why: "none" }).last.homework).toBe("Review quiz in the app: nobody has done it yet.");
    expect(buildRunSheet({ ...DATA, prev: { ...DATA.prev, done: ["s1", "s2", "s3"] } }, OUTLINE, { deckId: null, why: "none" }).last.homework).toBe("Review quiz in the app: all 3 have done it.");
  });
  test("the plan starts with the paper recall check and runs by the clock", () => {
    expect(rs.recall).toEqual({ on: true, minutes: 7, goOver: 5, questions: 7, why: "" });
    expect(rs.timeline.map((r) => `${r.at} ${r.m}`)).toEqual(["17:30 7", "17:37 5", "17:42 3", "17:45 10", "17:55 10", "18:05 9", "18:14 8"]);
    expect(rs.timeline[0].t).toBe("Recall check on paper: last lesson's quiz");
    expect(rs.over).toBe(0);
    expect(rs.shortened).toBe(0);
    expect(rs.timeline.some((r) => r.was != null)).toBe(false);
  });
  test("the answers are gone over straight after the quiz, with the answer key, in the same lesson", () => {
    expect(rs.timeline[1]).toEqual({ at: "17:37", m: GO_OVER_MINUTES, t: GO_OVER_STEP, g: "Review", w: "Answer key" });
    expect(GO_OVER_STEP).toBe("Go over every answer together, and say why");
    expect(recallWords(rs.recall)).toBe("Start with the paper recall check: 7 questions, about 7 minutes. Then go over every answer together, about 5 minutes: say the answer and why, and the children correct their own sheet.");
  });
  test("slides that fill the lesson give the review its minutes: a little off each book stage, never the talk, the grammar or a check", () => {
    const full = { ...OUTLINE, steps: [
      { t: "Warm-up", m: 3, g: "Warm-up" }, { t: "Listen", m: 12, g: "Listening" }, { t: "Words", m: 10, g: "Vocabulary" },
      { t: "Rule", m: 9, g: "Grammar" }, { t: "Talk 4-3-2", m: 12, g: "Fluency" }, { t: "Read", m: 15, g: "Reading" },
      { t: "Write", m: 12, g: "Writing" }, { t: "Game", m: 9, g: "Game" }, { t: "Check", m: 8, g: "Checkpoint" },
    ] };
    const sheet = buildRunSheet(DATA, full, { deckId: null, why: "none" });
    expect(sheet.shortened).toBe(12); // the quiz (7) and going over it (5)
    expect(sheet.over).toBe(0);
    const by = Object.fromEntries(sheet.timeline.map((r) => [r.t, r]));
    for (const kept of ["Warm-up", "Rule", "Talk 4-3-2", "Check"]) { expect(by[kept].was).toBeUndefined(); expect(by[kept].m).toBe(full.steps.find((x) => x.t === kept)!.m); }
    expect(sheet.timeline.filter((r) => r.was != null).map((r) => `${r.t} ${r.was}>${r.m}`)).toEqual(["Listen 12>9", "Words 10>9", "Read 15>10", "Write 12>9"]);
    expect(sheet.timeline.reduce((n, r) => n + r.m, 0)).toBe(90);
    expect(shortenedWords(sheet.shortened)).toBe("To make room for the review, the book stages are 12 minutes shorter in all than on the slides: go by the times here.");
    expect(runSheetText(sheet, { link: LINK, printMode: "off", printMinutesBefore: 30 })).toContain("Book stages 12 min shorter than the slides, for the review: go by these times.");
    expect(runSheetDoc(sheet).material.blocks[1].paragraphs).toEqual([shortenedWords(12)]);
  });
  test("a step gives a third of its time at most and never goes under 3 minutes; what cannot be found is said", () => {
    expect(fitSteps([{ t: "a", m: 9, g: "Reading" }, { t: "b", m: 4, g: "Game" }, { t: "c", m: 3, g: "Game" }], 15)).toEqual({ minutes: [6, 3, 3], cut: 4, left: 11 });
    expect(fitSteps([{ t: "a", m: 9, g: "Reading" }, { t: "b", m: 9, g: "Speaking" }], 1).minutes).toEqual([9, 8]); // the later one first
    expect(fitSteps([{ t: "a", m: 30, g: "Checkpoint" }], 10)).toEqual({ minutes: [30], cut: 0, left: 10 });
    expect(fitSteps([{ t: "a", m: 9, g: "Reading" }], 0)).toEqual({ minutes: [9], cut: 0, left: 0 });
    const exam = { ...OUTLINE, steps: [{ t: "Unit test", m: 88, g: "Checkpoint" }] };
    const sheet = buildRunSheet(DATA, exam, { deckId: null, why: "none" });
    expect([sheet.shortened, sheet.over]).toEqual([0, 10]);
  });
  test("only the review's minutes come off the slides: slides longer than the lesson by themselves are the teacher's to cut", () => {
    const long = { ...OUTLINE, steps: [{ t: "Long", m: 60, g: "Activity" }, { t: "Longer", m: 40, g: "Activity" }] };
    const sheet = buildRunSheet(DATA, long, { deckId: null, why: "none" });
    expect([sheet.shortened, sheet.over]).toEqual([12, 10]);
    const noQuiz = buildRunSheet({ ...DATA, prev: { session_id: "p", date: "2026-12-08", why: "report_not_approved" } }, long, { deckId: null, why: "none" });
    expect([noQuiz.shortened, noQuiz.over]).toEqual([0, 10]);
  });
  test("recall minutes: one a question, 5 to 10, so the quiz and going over it are 15 minutes at most", () => {
    expect([recallMinutes(2), recallMinutes(8), recallMinutes(20)]).toEqual([5, 8, 10]);
    expect(recallMinutes(20) + GO_OVER_MINUTES).toBe(15);
  });
  test("no approved report: no recall check, and the sheet says why", () => {
    const none = buildRunSheet({ ...DATA, prev: { session_id: "p", date: "2026-12-08", why: "report_not_approved" } }, OUTLINE, { deckId: null, why: "none" });
    expect(none.recall.on).toBe(false);
    expect(none.recall.why).toBe("The last lesson (Tue 8 Dec) has no approved lesson report, so there is no review quiz to print.");
    expect(none.timeline[0].t).toBe("Picture recall");
    expect(none.last.mistakes).toEqual([]);
  });
  test("a class with no slides gets its children and what the last report said, and nothing invented", () => {
    const bare = buildRunSheet(DATA, null, { deckId: null, why: "none" });
    expect(bare.lesson).toBeNull();
    expect(bare.lessonNote).toContain("cannot tell which lesson comes next");
    expect(bare.lessonNote).toContain("Said in the last lesson: Next time we read about a concert.");
    expect(bare.prepare).toEqual([]);
    expect(bare.homework).toEqual([]);
    expect(bare.timeline.map((r) => r.t)).toEqual(["Recall check on paper: last lesson's quiz", GO_OVER_STEP]);
  });
});

describe("the Zalo message", () => {
  const rs = buildRunSheet(DATA, OUTLINE, suggestDeck(DATA.deck, CATALOG));
  const opts = { link: LINK, printMode: "ask" as const, printMinutesBefore: 30 };
  test("says the class, the children, the lesson, last lesson's mistakes, the plan and the link", () => {
    const m = runSheetText(rs, opts);
    expect(m.startsWith("HEC run sheet: Venus, Fri 11 Dec, 17:30-19:00")).toBe(true);
    expect(m).toContain("3 children expected. New: Linh T. On a break: Minh.");
    expect(m).toContain("Lesson: Get Ready: Instruments of the world (Oxford Discover 3 · Unit 12: Instruments Around the World · Lesson 1). SB 116-117, WB 105-106");
    expect(m).toContain("1. Using the present after 'last weekend'. Try: Quick drill: go, went.");
    expect(m).toContain("17:37 Go over every answer together, and say why (5)");
    expect(m).toContain("17:42 Picture recall (3)");
    expect(m).toContain("Prepare: Class audio, track 2.23 (SB p. 116)");
    expect(m).toContain("Homework to set: Workbook: Finish Unit 12 Get Ready.");
    expect(m.endsWith(`Run sheet and teacher's copy: ${LINK}`)).toBe(true);
    expect(m.split(LINK).length).toBe(2);
  });
  test("when the papers print, by the mode", () => {
    expect(printPlanWords(rs, opts)).toBe("On paper: the school laptop asks at 17:00 before it prints 3 named quiz sheets and the answer key. Press Print there.");
    expect(printPlanWords(rs, { printMode: "auto", printMinutesBefore: 45 })).toBe("On paper: 3 named quiz sheets and the answer key print at 16:45 on the school laptop.");
    expect(printPlanWords(rs, { printMode: "off", printMinutesBefore: 30 })).toBe("");
    const none = buildRunSheet({ ...DATA, prev: { why: "no_previous_lesson" } }, OUTLINE, { deckId: null, why: "none" });
    expect(printPlanWords(none, opts)).toBe("On paper: no quiz sheets. This class has no lesson before this one.");
  });
  test("never over Zalo's 2000 characters, and the link always stays", () => {
    const long = (n: number) => "word ".repeat(n).trim();
    const fat: DeckOutline = {
      ...OUTLINE, title: long(30), objectives: [long(40)], focus: [long(50), long(50)],
      steps: Array.from({ length: 24 }, (_, i) => ({ t: `${i} ${long(20)}`, m: 5, g: "Activity", w: long(10) })),
      prepare: Array.from({ length: 12 }, () => long(25)), homework: Array.from({ length: 8 }, () => long(40)),
    };
    const big = { ...DATA, roster: Array.from({ length: 13 }, (_, i) => ({ id: `s${i}`, name: `Child${i} Family${i}`, new: i < 4 })), prev: { ...DATA.prev, gaps: [1, 2, 3].map(() => ({ issue: long(40), suggestion: long(40) })) } };
    const m = runSheetText(buildRunSheet(big, fat, { deckId: null, why: "none" }), opts);
    expect(m.length).toBeLessThanOrEqual(ZALO_MAX);
    expect(m.endsWith(`Run sheet and teacher's copy: ${LINK}`)).toBe(true);
    expect(m).toContain("more steps on the page");
    const huge = runSheetText({ ...buildRunSheet(big, fat, { deckId: null, why: "none" }), lessonNote: long(900), lesson: null, last: { day: "Tue 8 Dec", title: "", mistakes: [], homework: long(300), note: long(300) } }, opts);
    expect(huge.length).toBeLessThanOrEqual(ZALO_MAX);
    expect(huge.endsWith(LINK)).toBe(true);
  });
  test("the printed / not printed note", () => {
    const printed = { ...DATA, print: { state: "printed" as const, detail: { printer: "Canon LBP251 (Copy 1)", sheets: 3, spare: 1, key: true, run_sheet: true } } };
    expect(printNoteText(printed, LINK)).toBe(`HEC, Venus 17:30: printed on Canon LBP251 (Copy 1): 3 named quiz sheets, 1 spare, the answer key and the run sheet.\nLesson pack: ${LINK}`);
    const missed = { ...DATA, print: { state: "missed" as const, detail: { why: "no_click" } } };
    expect(printNoteText(missed, LINK)).toBe(`HEC, Venus 17:30: not printed: the laptop asked and nobody pressed Print.\nThe quiz and the answer key are on the page, to print or to show: ${LINK}`);
    const nothing = { ...DATA, prev: { date: "2026-12-08", why: "report_not_approved" as const }, print: { state: "nothing" as const, detail: { why: "report_not_approved" } } };
    expect(printNoteText(nothing, LINK)).toContain("nothing to print. The last lesson (Tue 8 Dec) has no approved lesson report");
  });
  test("print states in words", () => {
    expect(printStateWords("missed", { why: "laptop" })).toBe("Not printed: the school laptop was not on, or HEC Classroom was not open.");
    expect(printStateWords("failed", { error: "The printer is offline" })).toBe("Not printed: The printer is offline.");
    expect(printStateWords("skipped", {})).toContain("chose not to print");
    expect(printStateWords("none", {})).toBe("Not printed yet.");
    expect(pileWords({ sheets: 1 })).toBe("1 named quiz sheet");
    expect(pileWords({})).toBe("");
    expect(prevWhyWords("no_quiz", "2026-12-08")).toBe("The last lesson's report (Tue 8 Dec) has no review quiz.");
  });
  test("the link and the bot's answers to a teacher", () => {
    expect(packLink(null, "abc")).toBe("https://user.hanoienglish.com/lesson-pack/abc");
    expect(packLink("https://x.example/", "abc")).toBe("https://x.example/lesson-pack/abc");
    expect(staffReplyText("staff_linked", "VICTOR")).toContain("Connected, VICTOR.");
    expect(staffReplyText("staff_stopped")).toContain("Stopped.");
  });
});

describe("the pile of paper", () => {
  const rs = buildRunSheet(DATA, OUTLINE, suggestDeck(DATA.deck, CATALOG));
  test("a child's question carries no answer, accepted answer or explanation", () => {
    for (const q of QUIZ) {
      const s = studentQuestion(q) as Record<string, unknown>;
      expect(s.answer).toBeUndefined();
      expect(s.accept).toBeUndefined();
      expect(s.explain).toBeUndefined();
    }
    const sheet = JSON.stringify(quizSheet(DATA, "Linh Nguyen"));
    for (const secret of ["Past.", "Last weekend, I played football.", "Is the violin sweet?", "A model.", "Also right", "Which house is mine?"]) expect(sheet).not.toContain(secret);
  });
  test("a named sheet, a spare with a name line, and the key with every answer", () => {
    const named = quizSheet(DATA, "Linh Nguyen"), spare = quizSheet(DATA, null), key = answerKey(DATA);
    expect([named.variant, named.role, named.material.studentName, named.material.nameLine]).toEqual(["student", "sheet", "Linh Nguyen", undefined]);
    expect([spare.role, spare.material.studentName, spare.material.nameLine]).toEqual(["spare", undefined, true]);
    expect(named.material.scoreOutOf).toBe(7);
    // A short title; the lesson it comes from is in the small line under it.
    expect(named.material.title).toBe("Recall check");
    expect(named.material.subtitle).toBe("Instruments and past tense · for Fri 11 Dec, at the start of class");
    expect(quizSheet({ ...DATA, prev: { ...DATA.prev, lesson: null } }, null).material.subtitle).toBe("For Fri 11 Dec, at the start of class");
    expect(key.variant).toBe("teacher");
    const text = JSON.stringify(key);
    expect(text).toContain("then  ·  Also right: next");
    expect(text).toContain("went  ·  Why: Past.");
    expect(text).toContain("A good answer");
  });
  test("three parts, so a quiz fits one sheet; each question says what to do; order pieces and start words are there", () => {
    const blocks = quizBlocks(QUIZ.map(studentQuestion), false);
    expect(blocks.map((b) => b.heading)).toEqual(["Remember and write", "Write the sentence", "Write"]);
    // The ladder (10 Dec 2026): each part says which rung it is.
    expect(blocks.map((b) => b.chips)).toEqual([["Warm up"], ["Think", "Stretch"], ["Stretch", "4 sentences or more, 30 words or more"]]);
    expect(blocks[0].questions!.items.map((i) => i.q)).toEqual(["Last weekend I ___ to the park.", "First I knock, ___ I offer help.", "A person near your house is your ___."]);
    expect(blocks[0].questions!.space).toBe("none");
    expect(blocks[1].questions!.space).toBe("line");
    expect(blocks[1].questions!.items.map((i) => i.q)).toEqual([
      // The stored words do not say what to do with this one, so the paper does. Find the mistake comes first (think),
      // then the stretch items in their own order, whatever order the quiz was stored in.
      "Find the mistake and write it correctly: Last weekend, I play football.",
      "Put the words in order. mine?  /  house  /  Which  /  is",
      'Make it a question: The violin is sweet. Start: "Is ..."',
    ]);
    // A warm-up part with no choice asks for the word from memory.
    const gapsOnly = quizBlocks([{ id: "g", kind: "gap", prompt: "We buy and sell at the ___." } as never], false)[0];
    expect([gapsOnly.chips, gapsOnly.questions!.instructions.startsWith("Write the missing word from memory. Spell it carefully.")]).toEqual([["Warm up"], true]);
    // The answer key is in the same order as the children's sheets.
    const keyBlocks = quizBlocks(QUIZ, true);
    expect(keyBlocks[1].questions!.items.map((i) => i.q)).toEqual(blocks[1].questions!.items.map((i) => i.q));
    // A question that already says it is not told twice; one that does not is.
    const one = (q: Record<string, unknown>) => quizBlocks([q as never], false)[0].questions!.items[0].q;
    expect(one({ id: "a", kind: "fix", prompt: "Find the mistake: He go home." })).toBe("Find the mistake: He go home.");
    expect(one({ id: "b", kind: "combine", prompt: "I was tired. I went to bed." })).toBe("Join into one sentence: I was tired. I went to bed.");
    expect(one({ id: "c", kind: "combine", prompt: "Join with 'because': I was tired. I went to bed." })).toBe("Join with 'because': I was tired. I went to bed.");
    expect(one({ id: "d", kind: "transform", prompt: "The violin is sweet.", start: "Is" })).toBe('Rewrite: The violin is sweet. Start: "Is ..."');
    expect(one({ id: "e", kind: "order", prompt: "Make a sentence.", options: ["a", "b"] })).toBe("Put the words in order: Make a sentence. a  /  b");
    // Lines to write on follow the words asked for (about nine to a line), between five and nine.
    expect(blocks[2].writingLines).toBe(5);
    const lines = (w: number | null) => quizBlocks([{ id: "w", kind: "write", prompt: "Write.", min_words: w } as never], false)[0].writingLines;
    expect([lines(45), lines(60), lines(200), lines(null)]).toEqual([6, 8, 9, 6]);
    expect(blocks[2].chips).toEqual(["Stretch", "4 sentences or more, 30 words or more"]);
    expect(blocks[2].paragraphs).toEqual(["Write about your weekend.", "Before you finish, check: uses the past."]);
  });
  test("the choices are shuffled the same way every time, and all of them are there", () => {
    const a = paperOptions(QUIZ[0]), b = paperOptions(QUIZ[0]);
    expect(a).toEqual(b);
    expect([...a].sort()).toEqual(["go", "goes", "went"]);
    // Over many questions the stored first option (often the answer) does not stay first.
    const first = Array.from({ length: 40 }, (_, i) => paperOptions({ id: `q${i}`, options: ["right", "wrong one", "wrong two"] })[0]);
    expect(first.filter((x) => x === "right").length).toBeLessThan(30);
    expect(first.filter((x) => x === "right").length).toBeGreaterThan(3);
  });
  test("the pile: cover, run sheet, key, one sheet a child, the spares", () => {
    const pile = buildPile(DATA, rs, { spare: 1, runSheetOnPaper: true })!;
    expect(pile.docs.map((d) => d.role)).toEqual(["cover", "run-sheet", "key", "sheet", "sheet", "sheet", "spare"]);
    expect(pile.detail).toEqual({ sheets: 3, spare: 1, key: true, run_sheet: true });
    expect(pile.docs.filter((d) => d.role === "sheet").map((d) => d.material.studentName)).toEqual(["Linh Nguyen", "Linh Tran", "Bao Chau"]);
    expect(JSON.stringify(pile.docs[0].material)).toContain("3 named quiz sheets, 1 spare, the answer key and the run sheet.");
    expect(buildPile(DATA, rs, { spare: 0, runSheetOnPaper: false })!.docs.map((d) => d.role)).toEqual(["cover", "key", "sheet", "sheet", "sheet"]);
  });
  test("no quiz or no child: no pile at all", () => {
    expect(buildPile({ ...DATA, prev: { why: "no_quiz" } }, rs, { spare: 1, runSheetOnPaper: true })).toBeNull();
    expect(buildPile({ ...DATA, roster: [] }, rs, { spare: 1, runSheetOnPaper: true })).toBeNull();
  });
  test("unsubmitted written homework adds an optional 2nd sheet only for children who did not submit on the app (max 2 papers/student)", () => {
    const withHw: PackData = {
      ...DATA,
      prev: {
        ...DATA.prev,
        assigned_homeworks: [
          {
            id: "hw-1",
            title: "Workbook Unit 12: Instruments",
            body: "<p>Write 4 comparisons with <strong>as ... as</strong>.</p><ul><li>Check spelling</li><li>Use full stops</li></ul>",
            due_date: "2026-12-11",
            // Targeted to s1 and s2 only (s3 was absent when set); s1 already submitted on the app, s2 did not.
            student_ids: ["s1", "s2"],
            done: ["s1"],
          },
        ],
      },
    };
    expect(unsubmittedHomeworksForStudent(withHw, "s1")).toEqual([]);
    expect(unsubmittedHomeworksForStudent(withHw, "s2").map((h) => h.id)).toEqual(["hw-1"]);
    expect(unsubmittedHomeworksForStudent(withHw, "s3")).toEqual([]);
    expect(htmlToHomeworkParts(withHw.prev.assigned_homeworks![0].body)).toEqual({
      paragraphs: ["Write 4 comparisons with as ... as."],
      bullets: ["Check spelling", "Use full stops"],
    });

    const hwRs = buildRunSheet(withHw, OUTLINE, suggestDeck(withHw.deck, CATALOG));
    expect(hwRs.homeworkSheets).toBe(1);
    expect(hwRs.last.homework).toContain("Written homework not submitted (printed in pack): Linh T.");
    const pile = buildPile(withHw, hwRs, { spare: 0, runSheetOnPaper: false })!;
    expect(pile.detail).toEqual({ sheets: 3, homework_sheets: 1, spare: 0, key: true, run_sheet: false });
    expect(pileWords(pile.detail)).toBe("3 named quiz sheets, 1 unsubmitted homework sheet and the answer key");
    // Exact order: cover, key, s1 quiz (1 sheet), s2 quiz + s2 homework (2 sheets), s3 quiz (1 sheet).
    expect(pile.docs.map((d) => `${d.role}:${d.material.studentName ?? ""}`)).toEqual([
      "cover:",
      "key:",
      "sheet:Linh Nguyen",
      "sheet:Linh Tran",
      "homework:Linh Tran",
      "sheet:Bao Chau",
    ]);
    const hwDoc = homeworkSheet(withHw, "Linh Tran", unsubmittedHomeworksForStudent(withHw, "s2"));
    expect([hwDoc.role, hwDoc.variant, hwDoc.material.kind, hwDoc.material.studentName]).toEqual([
      "homework", "student", "homework", "Linh Tran",
    ]);
  });
  test("the run sheet page fits the document's own limits", () => {
    const doc = runSheetDoc(rs);
    // Three parts only: it must fit one sheet of paper.
    expect(doc.material.blocks.map((b) => b.heading)).toEqual(["Before you start", "Plan", "Prepare, and homework to set"]);
    expect(doc.material.blocks[0].eyebrow).toBe("Last lesson Tue 8 Dec: Instruments and past tense");
    expect(doc.material.blocks[0].paragraphs![0]).toContain("3 children expected: ");
    expect(doc.material.blocks[0].paragraphs!.join(" ")).toContain("Start with the paper recall check: 7 questions");
    expect(doc.material.blocks[1].table!.rows[1]).toEqual(["17:37", "5", `Review: ${GO_OVER_STEP}`, "Answer key"]);
    expect(doc.material.blocks[1].table!.rows[2]).toEqual(["17:42", "3", "Review: Picture recall", ""]);
    expect(doc.material.objectives).toBeUndefined();
    for (const l of doc.material.blocks[2].lists!) for (const i of l.items) expect(i.length).toBeLessThanOrEqual(121);
    expect((doc.material.subtitle ?? "").length).toBeLessThanOrEqual(300);
    expect((doc.material.objectives ?? []).length).toBeLessThanOrEqual(12);
  });
});

describe("when the laptop prints", () => {
  const lesson = (over: Partial<DayLesson> = {}): DayLesson => ({
    id: "L1", class_id: "c", class_name: "Venus", date: "2026-12-11", start_time: "17:30:00", end_time: "19:00:00", status: "Scheduled",
    teacher_name: "Victor", mine: true, print_state: "none", print_at: null, print_claimed_at: null, print_claimed_by: null, print_detail: {}, ...over,
  });
  const days = (lessons: DayLesson[], mode: "off" | "ask" | "auto" = "ask", before = 30): PackDays => ({
    today: "2026-12-11", now: "2026-12-11T17:00:00", lessons, admin: false, prints_for_all: true,
    settings: { print_mode: mode, print_minutes_before: before, spare_copies: 1, two_sided: true, run_sheet_on_paper: true, evening_time: "20:00", teacher_zalo: true },
  });
  const at = (clock: string) => hanoiMs(`2026-12-11T${clock}:00`)!;
  const ids = (d: PackDays, clock: string, tries = {}) => duePrints(d, at(clock), "dev-1", tries).map((x) => x.lesson.id);

  test("a print that failed from the button waits five minutes by the same clock as the look", () => {
    const d = days([{ ...lesson(), print_state: "failed" }] as DayLesson[]);
    expect(ids(d, "17:04", { [lesson().id]: { n: 1, at: at("17:00") } })).toEqual([]);
    expect(ids(d, "17:05", { [lesson().id]: { n: 1, at: at("17:00") } })).toEqual([lesson().id]);
    const src = readFileSync("src/components/desktop/DesktopPrintAutopilot.tsx", "utf8");
    expect(src).toContain("printOne(a.pack, dev, Date.now() + a.aheadMs)");
    expect(src).not.toContain("printOne(a.pack, dev, Date.now())");
  });
  test("the clock", () => {
    expect(lessonStartMs(lesson())! - at("17:00")).toBe(30 * 60_000);
    expect(hanoiMs("nonsense")).toBeNull();
    // 10:00 UTC is 17:00 in Hanoi.
    expect(hanoiMsFromUtc("2026-12-11T10:00:00+00:00")).toBe(at("17:00"));
  });
  test("from 30 minutes before the lesson until it starts, and not a minute outside", () => {
    const d = days([lesson()]);
    expect(ids(d, "16:59")).toEqual([]);
    expect(ids(d, "17:00")).toEqual(["L1"]);
    expect(ids(d, "17:29")).toEqual(["L1"]); // a laptop that woke up late still prints
    expect(ids(d, "17:30")).toEqual([]); // the lesson has started: nothing prints by itself
    expect(duePrints(d, at("17:10"), "dev-1")[0].startsInMin).toBe(20);
  });
  test("the owner's minutes are used", () => {
    expect(ids(days([lesson()], "auto", 45), "16:45")).toEqual(["L1"]);
    expect(ids(days([lesson()], "auto", 45), "16:44")).toEqual([]);
  });
  test("switched off: nothing", () => {
    expect(ids(days([lesson()], "off"), "17:10")).toEqual([]);
    expect(duePrints(null, at("17:10"), "dev-1")).toEqual([]);
  });
  test("a cancelled lesson, and one already dealt with, are left alone", () => {
    for (const print_state of ["printed", "nothing", "skipped", "missed"] as const) expect(ids(days([lesson({ print_state })]), "17:10")).toEqual([]);
    expect(ids(days([lesson({ status: "Canceled" })]), "17:10")).toEqual([]);
  });
  test("a lesson this laptop claimed is still its own; another laptop's fresh claim is not", () => {
    const mine = lesson({ print_state: "claimed", print_claimed_by: "dev-1", print_claimed_at: "2026-12-11T10:05:00+00:00" });
    const theirs = lesson({ print_state: "claimed", print_claimed_by: "dev-2", print_claimed_at: "2026-12-11T10:05:00+00:00" });
    expect(ids(days([mine]), "17:10")).toEqual(["L1"]);
    expect(ids(days([theirs]), "17:10")).toEqual([]);
    expect(ids(days([theirs]), "17:16")).toEqual(["L1"]); // their claim is over 10 minutes old
  });
  test("a failed lesson is tried once more after five minutes, then left for a person", () => {
    const failed = days([lesson({ print_state: "failed", print_detail: { error: "offline" } })]);
    expect(duePrints(failed, at("17:10"), "dev-1")[0].again).toBe(true);
    expect(ids(failed, "17:10", { L1: { n: 1, at: at("17:08") } })).toEqual([]);
    expect(ids(failed, "17:14", { L1: { n: 1, at: at("17:08") } })).toEqual(["L1"]);
    expect(ids(failed, "17:25", { L1: { n: 2, at: at("17:14") } })).toEqual([]);
  });
  test("two rooms at once: the sooner lesson first, then by class name", () => {
    const d = days([lesson({ id: "S", class_name: "Stars" }), lesson({ id: "V", class_name: "Venus" }), lesson({ id: "E", class_name: "Early", start_time: "17:15:00" })]);
    expect(ids(d, "17:05")).toEqual(["E", "S", "V"]);
  });
});

describe("what the build writes into the site", () => {
  test("a catalog and one outline per lesson, for every lesson the app lists", async () => {
    const files = (await lessonPackFiles(repo)) as Record<string, string>;
    const catalog = JSON.parse(files["lesson-pack/catalog.json"]) as PackCatalog;
    const ids = catalog.books.flatMap((b) => b.decks.map((d) => d.id));
    expect(ids.length).toBeGreaterThan(300);
    expect(new Set(ids).size).toBe(ids.length);
    const listed = [...readFileSync(join(repo, "src/lib/lessonDecks/catalog.generated.ts"), "utf8").matchAll(/"deckIds":\[([^\]]*)\]/g)]
      .flatMap((m) => m[1].split(",").map((s) => s.replace(/"/g, "")));
    expect([...ids].sort()).toEqual([...listed].sort());
    for (const id of ids) {
      const o = JSON.parse(files[`lesson-pack/decks/${id}.json`]) as DeckOutline;
      expect(o.id).toBe(id);
      expect(o.steps.reduce((n, s) => n + s.m, 0)).toBeLessThanOrEqual(o.minutes);
      expect(o.title.length).toBeGreaterThan(0);
    }
    // Within a book, units and lessons only go up.
    for (const b of catalog.books) for (let i = 1; i < b.decks.length; i++) {
      const a = b.decks[i - 1], c = b.decks[i];
      expect(a.unit < c.unit || (a.unit === c.unit && a.lesson < c.lesson)).toBe(true);
    }
    // A real lesson's whole run sheet still fits Zalo.
    const real = JSON.parse(files["lesson-pack/decks/od2e-l3-u12-l1.json"]) as DeckOutline;
    const text = runSheetText(buildRunSheet(DATA, real, { deckId: real.id, why: "after_last", after: { deckId: "x", date: "2026-12-08" } }), { link: LINK, printMode: "ask", printMinutesBefore: 30 });
    expect(text.length).toBeLessThanOrEqual(ZALO_MAX);
    expect(text).toContain("Listen, point, say (SB 116 A)");
  }, 60_000);
});

// Owner, 10 Dec 2026, minutes before a lesson: "the printing dialogue should never block the screen". The first
// version asked in a box over the whole page and pulled the window to the front, and its buttons were dead for the
// minutes a print run takes. These hold the notice to a small corner card for good.
describe("the laptop's Print notice never blocks the screen", () => {
  const src = readFileSync(new URL("../src/components/desktop/DesktopPrintAutopilot.tsx", import.meta.url), "utf8");
  const code = src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  test("it is not a dialog of any kind", () => {
    expect(code).not.toMatch(/components\/ui\/(alert-dialog|dialog|sheet|drawer|popover)|AlertDialog|<Dialog|<Sheet|<Drawer|createPortal/);
    expect(code).not.toMatch(/role="(alert)?dialog"|aria-modal/);
    expect(code).not.toMatch(/inset-0|inset-x-0|inset-y-0|h-screen|w-screen|backdrop/);
  });
  test("it never brings the window to the front or takes the keyboard", () => {
    expect(code).not.toMatch(/\.show\(/);
    expect(code).not.toMatch(/autoFocus|\.focus\(/);
    expect(code).not.toMatch(/window\.(alert|confirm|prompt)\(/);
  });
  test("it is a small card in a corner that says what it is, folds, and can be folded while it prints", () => {
    expect(code).toMatch(/role="status"/);
    expect(code).toMatch(/fixed bottom-20 left-4/);
    expect(code).toMatch(/w-\[min\(20rem,calc\(100vw-2rem\)\)\]/);
    expect(code).toMatch(/aria-expanded=\{!folded\}/);
    // The fold button is never disabled, so a long print run cannot hold the screen.
    const fold = code.slice(code.indexOf("aria-expanded={!folded}") - 200, code.indexOf("aria-expanded={!folded}") + 120);
    expect(fold).not.toMatch(/disabled/);
    expect(code).toMatch(/FOLD_MS/);
  });
});
