// Closed days: what the card may cancel, the words, and where the rules of the calendars stand.
import { describe, expect, test } from "bun:test";
import { closedName, closedReason, closedRuns, draftProblem, splitForClosing } from "../src/lib/closedDayRules";
import { checkReason, type BulkPreview } from "../src/lib/sessionGuard";

const day = (date: string, en = "Lunar New Year", vi = "Tết") => ({ date, name_en: en, name_vi: vi });
const row = (id: string, over = {}) => ({ id, date: "2027-02-06", status: "Scheduled", token: `t-${id}`, ...over });

describe("runs", () => {
  test("days that follow each other under one name are one line, across a month", () => {
    expect(closedRuns([day("2027-02-01"), day("2027-01-31"), day("2027-01-30")])).toEqual([
      { from: "2027-01-30", to: "2027-02-01", name_vi: "Tết", name_en: "Lunar New Year", days: 3 }]);
  });
  test("a gap or another name starts a new line", () => {
    expect(closedRuns([day("2027-02-01"), day("2027-02-03"), day("2027-02-04", "Teachers' day")]).map((r) => r.days)).toEqual([1, 1, 1]);
  });
});

describe("what closing a day may cancel", () => {
  const p = {
    batch_id: "b", plain: [row("a"), row("held", { status: "Held" })], needs_ack: [row("marked"), row("billed", { settled_any: true })],
    refused: [row("no", { refuse_code: "x" })], preview_failed: [{ id: "f", code: "y" }],
  } as unknown as BulkPreview;
  test("only a lesson to come with nothing recorded on it", () => {
    expect(splitForClosing(p).cancel.map((r) => r.id)).toEqual(["a"]);
  });
  test("held, marked, billed and refused lessons are listed and left alone", () => {
    expect(splitForClosing(p).leave.map((l) => [l.row.id, l.why ?? l.code])).toEqual([
      ["held", "already held"], ["marked", "something is recorded on it"], ["billed", "already billed or paid"], ["no", "x"]]);
  });
  test("nothing checked, nothing to cancel", () => expect(splitForClosing(null)).toEqual({ cancel: [], leave: [] }));
});

describe("words", () => {
  test("the reason is long enough for the checked cancel, even for the shortest name", () => {
    expect(checkReason(closedReason({ from: "2027-02-06", to: "2027-02-06", name_en: "Te" })).ok).toBe(true);
  });
  test("a family reads the Vietnamese name first, staff the English", () => {
    expect([closedName(day(""), true), closedName(day(""), false)]).toEqual(["Tết (Lunar New Year)", "Lunar New Year"]);
  });
  test("what is missing is said", () => {
    const d = { from: "2027-02-06", to: "2027-02-08", name_vi: "Tết", name_en: "Lunar New Year" };
    const at = (over: object) => draftProblem({ ...d, ...over }, "2027-02-06");
    expect(at({})).toBe("");
    expect(at({ from: "2027-02-05" })).toMatch(/over/);
    expect(at({ to: "2027-02-05" })).toMatch(/before the first/);
    expect(at({ to: "2027-03-08" })).toBe("");
    expect(at({ to: "2027-03-09" })).toMatch(/31 days/);
    expect(at({ name_vi: " " })).toMatch(/Vietnamese/);
  });
});
