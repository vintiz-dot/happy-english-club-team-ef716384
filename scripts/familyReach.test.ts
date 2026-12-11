import { describe, expect, test } from "bun:test";
import { classReach, reachWords, type ReachRow } from "../src/lib/familyReach";

// src/lib/familyReach.ts: how many of a class's families can read a lesson report in the app (UX audit, Dec 2026).

const SKY = { id: "c-sky", name: "SKY 1" };
const VENUS = { id: "c-venus", name: "Venus" };
const row = (over: Partial<ReachRow> & { student_id: string }): ReachRow => ({
  family_id: null, family_name: null, classes: [SKY], last_seen_at: null, phones: 0, ...over,
});

describe("classReach: the class's families, by family", () => {
  test("no class, no rows, or no child of the class: nothing to say", () => {
    expect(classReach([row({ student_id: "a" })], null)).toBeNull();
    expect(classReach(null, SKY.id)).toBeNull();
    expect(classReach([row({ student_id: "a", classes: [VENUS] })], SKY.id)).toBeNull();
  });

  test("the older answer, without the class list, matches nothing", () => {
    expect(classReach([row({ student_id: "a", classes: null }), row({ student_id: "b", classes: undefined })], SKY.id)).toBeNull();
  });

  test("one child a family; opened and alerts counted", () => {
    const r = classReach([
      row({ student_id: "a", family_id: "f1", last_seen_at: "2026-12-01T10:00:00Z", phones: 1 }),
      row({ student_id: "b", family_id: "f2", last_seen_at: "2026-12-02T10:00:00Z" }),
      row({ student_id: "c", family_id: "f3" }),
      row({ student_id: "d", family_id: "f4", classes: [VENUS], last_seen_at: "2026-12-02T10:00:00Z" }),
    ], SKY.id);
    expect(r).toEqual({ families: 3, opened: 2, alerted: 1 });
  });

  test("brothers in one class are one family; opened only when both pages were", () => {
    const half = classReach([
      row({ student_id: "w", family_id: "f1", last_seen_at: "2026-12-01T10:00:00Z", phones: 2 }),
      row({ student_id: "d", family_id: "f1" }),
    ], SKY.id);
    expect(half).toEqual({ families: 1, opened: 0, alerted: 0 });
    const both = classReach([
      row({ student_id: "w", family_id: "f1", last_seen_at: "2026-12-01T10:00:00Z", phones: 1 }),
      row({ student_id: "d", family_id: "f1", last_seen_at: "2026-12-03T10:00:00Z", phones: 1 }),
    ], SKY.id);
    expect(both).toEqual({ families: 1, opened: 1, alerted: 1 });
  });

  test("a brother in another class does not change this class's count", () => {
    const r = classReach([
      row({ student_id: "w", family_id: "f1", last_seen_at: "2026-12-01T10:00:00Z" }),
      row({ student_id: "d", family_id: "f1", classes: [VENUS] }),
    ], SKY.id);
    expect(r).toEqual({ families: 1, opened: 1, alerted: 0 });
  });

  test("no family id: the family's name, else the child alone", () => {
    const r = classReach([
      row({ student_id: "a", family_name: " Nguyễn family " }),
      row({ student_id: "b", family_name: "nguyễn family" }),
      row({ student_id: "c" }),
      row({ student_id: "d" }),
    ], SKY.id);
    expect(r?.families).toBe(3);
  });

  test("the same child read twice counts once", () => {
    expect(classReach([row({ student_id: "a", family_id: "f1" }), row({ student_id: "a", family_id: "f1" })], SKY.id)?.families).toBe(1);
  });
});

describe("reachWords: one line, and the way to send the pages while a family has not opened theirs", () => {
  test("nobody has opened theirs", () => {
    expect(reachWords({ families: 9, opened: 0, alerted: 0 })).toEqual({
      line: "Families read reports on their child's report page. No family in this class has opened theirs yet.",
      send: "Send families their page",
    });
  });

  test("some have", () => {
    expect(reachWords({ families: 9, opened: 2, alerted: 0 })).toEqual({
      line: "Families read reports on their child's report page. 2 of 9 families in this class have opened theirs.",
      send: "Send the others their page",
    });
    expect(reachWords({ families: 9, opened: 1, alerted: 1 }).line)
      .toBe("Families read reports on their child's report page. 1 of 9 families in this class has opened theirs, and 1 gets a phone alert.");
  });

  test("every family has: no way to send is offered", () => {
    expect(reachWords({ families: 5, opened: 5, alerted: 2 })).toEqual({
      line: "Families read reports on their child's report page. All 5 families in this class have opened theirs, and 2 get a phone alert.",
      send: null,
    });
  });

  test("a class of one family reads as one", () => {
    expect(reachWords({ families: 1, opened: 0, alerted: 0 })).toEqual({
      line: "Families read reports on their child's report page. The family in this class has not opened theirs yet.",
      send: "Send the family their page",
    });
    expect(reachWords({ families: 1, opened: 1, alerted: 1 }).line)
      .toBe("Families read reports on their child's report page. The family in this class has opened theirs, and gets a phone alert.");
  });
});
