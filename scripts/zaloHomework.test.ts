// New homework to parents on Zalo by the school's free Zalo Bot (owner, 17 Dec 2026): what the bot says
// (homeworkMessage in supabase/functions/_lib/zalo-bot-text.ts). The database side is
// scripts/pgtest/zalo-homework-notices.test.mjs.
import { describe, expect, test } from "bun:test";
import { homeworkMessage } from "../supabase/functions/_lib/zalo-bot-text.ts";

const LINK = "https://happy-class-mate.pages.dev/student/assignments";
const one = {
  studentName: "Jessica Nguyen",
  items: [{ title: "Workbook p. 12", body: "Do exercises 1 to 3.\nLearn the five animal words.", dueDate: "2026-12-24", className: "SKY 1", kind: "standard" }],
  link: LINK,
};

describe("what a new-homework message says", () => {
  test("one homework: the child, the class, the title, the due date, the instructions and the link once", () => {
    const m = homeworkMessage(one);
    expect(m).toContain("Jessica Nguyen có bài tập về nhà mới (lớp SKY 1).");
    expect(m).toContain("• Workbook p. 12 - hạn nộp 24/12");
    expect(m).toContain("Do exercises 1 to 3. Learn the five animal words.");
    expect(m).toContain(`Xem và nộp bài: ${LINK}`);
    expect(m.split(LINK).length).toBe(2);
    expect(m).toContain("(New homework for Jessica Nguyen, due 24/12. Open the link to see it.)");
  });
  test("several homework for one child go as one message, titles only, the count in both languages", () => {
    const m = homeworkMessage({
      ...one,
      items: [
        one.items[0],
        { title: "Week plan (green)", body: "A long plan ".repeat(40), dueDate: null, className: "SKY 1", kind: "standard" },
      ],
    });
    expect(m).toContain("Jessica Nguyen có 2 bài tập về nhà mới (lớp SKY 1).");
    expect(m).toContain("• Week plan (green)\n");
    expect(m).not.toContain("A long plan");
    expect(m).not.toContain("Do exercises");
    expect(m).toContain("(New homework for Jessica Nguyen: 2 pieces. Open the link to see it.)");
  });
  test("homework from two classes names the class on each line", () => {
    const m = homeworkMessage({
      ...one,
      items: [one.items[0], { title: "Read chapter 2", dueDate: "2026-12-20", className: "MARS 2" }],
    });
    expect(m).toContain("có 2 bài tập về nhà mới.");
    expect(m).toContain("• Workbook p. 12 - lớp SKY 1 - hạn nộp 24/12");
    expect(m).toContain("• Read chapter 2 - lớp MARS 2 - hạn nộp 20/12");
  });
  test("a video homework says so; no due date says none", () => {
    const m = homeworkMessage({ ...one, items: [{ title: "Tell us about your pet", dueDate: null, className: "SKY 1", kind: "video" }] });
    expect(m).toContain("• Tell us about your pet (quay video)");
    expect(m).not.toContain("hạn nộp");
    expect(m).toContain("(New homework for Jessica Nguyen. Open the link to see it.)");
  });
  test("long instructions are cut, more than five homework are counted, the message stays within Zalo's limit", () => {
    const long = homeworkMessage({ ...one, items: [{ ...one.items[0], body: "x".repeat(1000) }] });
    expect(long).toContain("…");
    expect(long.length).toBeLessThanOrEqual(2000);
    const many = homeworkMessage({ ...one, items: Array.from({ length: 8 }, (_, i) => ({ title: `Homework ${i + 1}`, className: "SKY 1" })) });
    expect(many).toContain("• Homework 5");
    expect(many).not.toContain("• Homework 6");
    expect(many).toContain("• và 3 bài khác");
  });
  test("nothing to say: no message; a link that is not https is left out", () => {
    expect(homeworkMessage({ ...one, items: [] })).toBe("");
    expect(homeworkMessage({ ...one, items: [{ title: "   " }] })).toBe("");
    const m = homeworkMessage({ ...one, link: "javascript:alert(1)" });
    expect(m).not.toContain("javascript");
    expect(m).not.toContain("Xem và nộp bài");
  });
  test("a nameless child is 'con'", () => {
    expect(homeworkMessage({ ...one, studentName: "" })).toContain("con có bài tập về nhà mới");
  });
});
