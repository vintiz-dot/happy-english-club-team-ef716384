import { describe, expect, test } from "bun:test";
import {
  approveBlock, autoDraftEligible, cardChild, classReasonLine, draftErrorText, foldName, orderTiles, pickClass,
  type CardWork,
} from "../src/lib/smartUpload/rules";

const held = [{ id: "mars", name: "Mars" }, { id: "venus", name: "Venus" }, { id: "sun", name: "Sun Class" }];
const lesson = (class_id: string, start: string, end: string, status = "Scheduled") => ({ class_id, start_time: `${start}:00`, end_time: `${end}:00`, status });

describe("pickClass: the class the page starts on", () => {
  test("a lesson link wins, when it is one of the teacher's classes", () => {
    expect(pickClass({ held, linkClassId: "venus", lessons: [lesson("mars", "17:00", "18:30")], now: "17:30" }))
      .toEqual({ classId: "venus", reason: { kind: "link" } });
    // not theirs: ignored, the rest of the rule decides
    expect(pickClass({ held, linkClassId: "pluto", lessons: [lesson("mars", "17:00", "18:30")], now: "17:30" })?.classId).toBe("mars");
  });
  test("the lesson on now", () => {
    expect(pickClass({ held, lessons: [lesson("venus", "15:00", "16:30"), lesson("mars", "17:00", "18:30")], now: "17:45" }))
      .toEqual({ classId: "mars", reason: { kind: "on_now", start: "17:00", end: "18:30" } });
  });
  test("else the last lesson today that has ended, not an upcoming one", () => {
    expect(pickClass({ held, lessons: [lesson("venus", "08:00", "09:30"), lesson("sun", "13:00", "14:30"), lesson("mars", "19:00", "20:30")], now: "16:10" }))
      .toEqual({ classId: "sun", reason: { kind: "earlier_today", start: "13:00" } });
  });
  test("a cancelled lesson and a class the teacher no longer holds never decide", () => {
    expect(pickClass({ held, lessons: [lesson("mars", "17:00", "18:30", "Canceled"), lesson("pluto", "17:00", "18:30")], now: "17:30", lastUsed: "sun" }))
      .toEqual({ classId: "sun", reason: { kind: "last_used" } });
  });
  test("the only class, before the last used", () => {
    expect(pickClass({ held: [held[0]], lessons: [], now: "10:00", lastUsed: "venus" }))
      .toEqual({ classId: "mars", reason: { kind: "only_class" } });
  });
  test("a last-used class the teacher no longer holds is ignored (shared devices)", () => {
    expect(pickClass({ held, lessons: [], now: "10:00", lastUsed: "pluto" })).toBeNull();
    expect(pickClass({ held, lessons: [], now: "10:00", lastUsed: "venus" })?.classId).toBe("venus");
  });
  test("each reason reads as one line", () => {
    expect(classReasonLine({ kind: "on_now", start: "17:00", end: "18:30" }, "Mars")).toBe("Chosen for you: your lesson with Mars is on now (17:00 to 18:30).");
    expect(classReasonLine({ kind: "earlier_today", start: "13:00" }, "Sun Class")).toBe("Chosen for you: your last lesson today was Sun Class at 13:00.");
    expect(classReasonLine({ kind: "link" }, "Mars")).toBeNull();
    expect(classReasonLine(null, "Mars")).toBeNull();
  });
});

describe("orderTiles", () => {
  const kids = [{ id: "c", full_name: "Cam" }, { id: "a", full_name: "An" }, { id: "b", full_name: "Bao" }];
  test("present first, then the rest, each by name", () => {
    expect(orderTiles(kids, ["c"]).map((k) => [k.id, k.present])).toEqual([["c", true], ["a", false], ["b", false]]);
  });
  test("no register taken: everyone by name, nothing dimmed", () => {
    expect(orderTiles(kids, null).map((k) => [k.id, k.present])).toEqual([["a", true], ["b", true], ["c", true]]);
    expect(orderTiles(kids, []).every((k) => k.present)).toBe(true);
  });
});

const kids = [
  { id: "k1", full_name: "Nguyễn Minh Anh" },
  { id: "k2", full_name: "Trần Bảo Ngọc" },
  { id: "k3", full_name: "Lê Đức Huy" },
];
const work = (extra: Partial<CardWork> = {}): CardWork => ({
  id: "w1", status: "needs_review", workflow: "general", storage_path: "students/k1/general/x.jpg", ...extra,
});

describe("cardChild: whose work is it", () => {
  test("a child chosen at upload is the answer: no second question", () => {
    expect(cardChild(work({ student_id: "k1" }), undefined, kids)).toEqual({ kind: "filed", id: "k1", name: "Nguyễn Minh Anh", pageAgrees: false });
  });
  test("the page agreeing is said, not asked", () => {
    expect(cardChild(work({ student_id: "k1", detected_student_name: "Nguyen Minh Anh", match_confidence: 0.9 }), undefined, kids))
      .toMatchObject({ kind: "filed", pageAgrees: true });
  });
  test("the page clearly naming another child must be settled", () => {
    const c = cardChild(work({ student_id: "k1", detected_student_name: "Trần Bảo Ngọc", match_confidence: 1 }), undefined, kids);
    expect(c).toMatchObject({ kind: "conflict", id: "k1", pageName: "Trần Bảo Ngọc", pct: 100, pageChild: { id: "k2" } });
    expect(approveBlock(c, false)).toMatch(/different child/);
    // the teacher's choice on the card settles it
    expect(cardChild(work({ student_id: "k1", detected_student_name: "Trần Bảo Ngọc", match_confidence: 1 }), "k1", kids)).toMatchObject({ kind: "filed", id: "k1" });
  });
  test("a weak reading never contradicts the teacher", () => {
    expect(cardChild(work({ student_id: "k1", detected_student_name: "Lê Đức Huy", match_confidence: 0.4 }), undefined, kids)).toMatchObject({ kind: "filed" });
  });
  test("no child: the page's guess is offered as one tap when it is exactly one child", () => {
    expect(cardChild(work({ detected_student_name: "Le Duc Huy", match_confidence: 0.35 }), undefined, kids))
      .toEqual({ kind: "none", suggestion: { id: "k3", name: "Lê Đức Huy", pct: 35 } });
    expect(cardChild(work({ detected_student_name: "Le Duc Huy", match_confidence: 0.1 }), undefined, kids)).toEqual({ kind: "none", suggestion: null });
    expect(cardChild(work({ detected_student_name: "Somebody Else", match_confidence: 0.9 }), undefined, kids)).toEqual({ kind: "none", suggestion: null });
  });
  test("team work is its own kind", () => {
    expect(cardChild(work({ is_teamwork: true, student_id: "k1" }), undefined, kids)).toEqual({ kind: "team" });
  });
  test("fold strips Vietnamese marks and đ", () => {
    expect(foldName("Lê Đức Huy")).toBe("le duc huy");
  });
});

describe("approveBlock: Approve waits for the note being written", () => {
  const filed = cardChild(work({ student_id: "k1" }), undefined, kids);
  test("free when a child is on it and nothing is being written", () => {
    expect(approveBlock(filed, false)).toBeNull();
  });
  test("the 1 Dec failure: Approve pressed while the draft was being written", () => {
    expect(approveBlock(filed, true)).toMatch(/still writing the note/);
    expect(approveBlock({ kind: "team" }, true)).toMatch(/still writing the note/);
  });
  test("no child, or a team with no child", () => {
    expect(approveBlock(cardChild(work(), undefined, kids), false)).toMatch(/Choose the child first/);
    expect(approveBlock({ kind: "team" }, false, false)).toMatch(/no child on it/);
  });
});

describe("autoDraftEligible", () => {
  const base = work({ student_id: "k1" });
  test("one child's photo with a child and no note yet", () => {
    expect(autoDraftEligible(base, { typed: false, tried: false })).toBe(true);
  });
  test("never twice, never over the teacher's words, never for vocab, teams, links or reviewed work", () => {
    expect(autoDraftEligible(base, { typed: false, tried: true })).toBe(false);
    expect(autoDraftEligible(base, { typed: true, tried: false })).toBe(false);
    expect(autoDraftEligible({ ...base, ai_draft: "x" }, { typed: false, tried: false })).toBe(false);
    expect(autoDraftEligible({ ...base, teacher_notes: "x" }, { typed: false, tried: false })).toBe(false);
    expect(autoDraftEligible({ ...base, workflow: "vocab" }, { typed: false, tried: false })).toBe(false);
    expect(autoDraftEligible({ ...base, workflow: "teamwork", is_teamwork: true }, { typed: false, tried: false })).toBe(false);
    expect(autoDraftEligible({ ...base, storage_path: null }, { typed: false, tried: false })).toBe(false);
    expect(autoDraftEligible({ ...base, status: "approved" }, { typed: false, tried: false })).toBe(false);
    expect(autoDraftEligible({ ...base, student_id: null }, { typed: false, tried: false })).toBe(false);
  });
});

describe("draftErrorText: a plain line, never the bare non-2xx message", () => {
  test("by status", () => {
    expect(draftErrorText(429, null)).toMatch(/many notes/);
    expect(draftErrorText(409, "x")).toMatch(/already been approved or rejected/);
    expect(draftErrorText(500, "OpenAI error (500)")).toBe("The assistant could not draft a note (OpenAI error (500)). Try again, or write it yourself.");
    expect(draftErrorText(null, "")).toBe("The assistant could not draft a note. Try again, or write it yourself.");
  });
});
