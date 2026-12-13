import { describe, expect, test } from "bun:test";
import {
  buildMisconceptionSummary,
  buildQuizSpacedRetention,
  classifyQuizError,
  type QuizMetaRecord,
  type QuizSubmissionRecord,
} from "../src/lib/quizAnalytics";
import { arcadeRetentionReport, quietChildrenTurnsReport } from "../src/lib/arcade/phase4Report";
import type { PlayRecord } from "../src/lib/arcade/record";

describe("Phase 3 & 4 Analytics (items 3.2, 3.5, 4.3)", () => {
  test("3.2 classifies quiz wrong answers by misconception error type and aggregates A-Z per child", () => {
    expect(classifyQuizError({ kind: "gap", prompt: "He ___ home." }, { correct: true, your_answer: "went", answer: "went" })).toBeNull();
    expect(classifyQuizError({ kind: "gap", prompt: "He ___ home." }, { correct: false, your_answer: "", answer: "went" })).toBe("blank");
    expect(classifyQuizError({ kind: "gap", prompt: "He ___ home." }, { correct: false, your_answer: "go", answer: "went" })).toBe("grammar_form");
    expect(classifyQuizError({ kind: "gap", prompt: "A glowing ___" }, { correct: false, your_answer: "lantrn", answer: "lantern" })).toBe("spelling");
    expect(classifyQuizError({ kind: "order", prompt: "Put in order" }, { correct: false, your_answer: "cat the ran", answer: "the cat ran" })).toBe("word_order");
    expect(classifyQuizError({ kind: "choice", prompt: "Pick the animal" }, { correct: false, your_answer: "table", answer: "tiger" })).toBe("vocabulary_meaning");
    expect(classifyQuizError({ kind: "write", prompt: "Write 4 sentences" }, { correct: false, your_answer: "I like dog.", answer: "" })).toBe("writing_criteria");

    const quizzes: QuizMetaRecord[] = [
      {
        homeworkId: "hw1",
        lessonDate: "2026-11-20",
        questions: [
          { id: "q1", kind: "gap", prompt: "He ___ to school.", answer: "went" },
          { id: "q2", kind: "order", prompt: "Order it", answer: "the dog ran" },
          { id: "q3", kind: "choice", prompt: "Which is a bird?", answer: "eagle" },
        ],
      },
    ];
    const submissions: QuizSubmissionRecord[] = [
      {
        homeworkId: "hw1",
        studentId: "s2",
        submittedAt: "2026-11-21T10:00:00Z",
        results: [
          { id: "q1", correct: false, your_answer: "go", answer: "went" },
          { id: "q2", correct: false, your_answer: "dog the ran", answer: "the dog ran" },
          { id: "q3", correct: true, your_answer: "eagle", answer: "eagle" },
        ],
      },
      {
        homeworkId: "hw1",
        studentId: "s1",
        submittedAt: "2026-11-21T11:00:00Z",
        results: [
          { id: "q1", correct: false, your_answer: "go", answer: "went" },
          { id: "q2", correct: true, your_answer: "the dog ran", answer: "the dog ran" },
          { id: "q3", correct: true, your_answer: "eagle", answer: "eagle" },
        ],
      },
    ];

    const summary = buildMisconceptionSummary(
      [
        { id: "s2", name: "Minh" },
        { id: "s1", name: "An" },
      ],
      quizzes,
      submissions,
    );
    expect(summary.totalWrong).toBe(3);
    expect(summary.byType[0].type).toBe("grammar_form");
    expect(summary.byType[0].count).toBe(2);
    // Strict A-to-Z order (never ranked!)
    expect(summary.students.map((s) => s.name)).toEqual(["An", "Minh"]);
    expect(summary.students[0].topType).toBe("grammar_form");
  });

  test("3.5 compares first-time quiz items against items repeated 2–4 weeks later", () => {
    const quizzes: QuizMetaRecord[] = [
      {
        homeworkId: "hw-w1",
        lessonDate: "2026-11-01",
        questions: [
          { id: "q1", kind: "gap", prompt: "She ___ yesterday.", answer: "walked" },
          { id: "q2", kind: "gap", prompt: "They ___ happy.", answer: "were" },
          { id: "q3", kind: "gap", prompt: "He ___ an apple.", answer: "ate" },
        ],
      },
      {
        homeworkId: "hw-w4",
        lessonDate: "2026-11-22",
        questions: [
          { id: "r1", kind: "gap", prompt: "She ___ yesterday.", answer: "walked" },
          { id: "r2", kind: "gap", prompt: "They ___ happy.", answer: "were" },
          { id: "r3", kind: "gap", prompt: "He ___ an apple.", answer: "ate" },
        ],
      },
    ];
    const subs: QuizSubmissionRecord[] = [
      {
        homeworkId: "hw-w1",
        studentId: "s1",
        submittedAt: "2026-11-02T10:00:00Z",
        results: [
          { id: "q1", correct: true, your_answer: "walked", answer: "walked" },
          { id: "q2", correct: true, your_answer: "were", answer: "were" },
          { id: "q3", correct: true, your_answer: "ate", answer: "ate" },
        ],
      },
      {
        homeworkId: "hw-w4",
        studentId: "s1",
        submittedAt: "2026-11-23T10:00:00Z",
        results: [
          { id: "r1", correct: true, your_answer: "walked", answer: "walked" },
          { id: "r2", correct: false, your_answer: "was", answer: "were" },
          { id: "r3", correct: true, your_answer: "ate", answer: "ate" },
        ],
      },
    ];

    const rep = buildQuizSpacedRetention(quizzes, subs);
    expect(rep.ready).toBe(true);
    expect(rep.initialCount).toBe(3);
    expect(rep.initialRate).toBe(1);
    expect(rep.delayedCount).toBe(3);
    expect(rep.delayedRate).toBeCloseTo(2 / 3, 2);
    expect(rep.summaryLine).toContain("100%");
    expect(rep.summaryLine).toContain("67%");
  });

  test("4.3 measures week-later game retention and flags quiet children getting fewer turns", () => {
    const history: PlayRecord[] = [
      {
        playedAt: "2026-12-01T10:00:00Z",
        setId: "set1",
        items: [
          { s: "set1", q: "q1", ok: true, t: 1, k: "k1" },
          { s: "set1", q: "q2", ok: true, t: 1, k: "k1" },
          { s: "set1", q: "q3", ok: false, t: 2, k: "k2" },
          { s: "set1", q: "q4", ok: true, t: 1, k: "k2" },
          { s: "set1", q: "q5", ok: true, t: 1, k: "k1" },
        ],
      },
      {
        playedAt: "2026-12-09T10:00:00Z",
        setId: "set2",
        items: [
          { s: "set1", q: "q1", ok: true, t: 1, k: "k2" },
          { s: "set1", q: "q2", ok: true, t: 1, k: "k1" },
          { s: "set1", q: "q3", ok: false, t: 2, k: "k2" },
          { s: "set2", q: "q9", ok: true, t: 1, k: "k3" },
        ],
      },
    ];

    const retention = arcadeRetentionReport(history);
    expect(retention.ready).toBe(true);
    expect(retention.firstTimeTotal).toBe(6);
    expect(retention.weekLaterTotal).toBe(3);
    expect(retention.weekLaterRate).toBeCloseTo(2 / 3, 2);

    const quiet = quietChildrenTurnsReport(
      [
        { id: "k3", name: "Chi" },
        { id: "k1", name: "An" },
        { id: "k2", name: "Binh" },
      ],
      history,
    );
    // Strict A-to-Z order
    expect(quiet.children.map((c) => c.name)).toEqual(["An", "Binh", "Chi"]);
    expect(quiet.medianTurns).toBe(4);
    expect(quiet.quietChildren.map((c) => c.name)).toEqual(["Chi"]);
    expect(quiet.summaryLine).toContain("Chi (1)");
  });
});
