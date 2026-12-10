import { describe, expect, test } from "bun:test";
import { clockWords, readWords } from "../src/lib/ops/dbMemoryCheck";
import { historyWords, type MemorySample } from "../src/lib/ops/dbMemoryHistory";

const MB = 1048576;
// 10 Dec 2026, 8:15 AM in Hanoi.
const NOW = Date.parse("2026-12-10T01:15:00Z");
const sample = (hoursAgo: number, usedMb: number): MemorySample => ({
  at: new Date(NOW - hoursAgo * 3.6e6).toISOString(), swapTotal: 1024 * MB, swapFree: (1024 - usedMb) * MB,
});

describe("Fix it memory line: when it was read", () => {
  test("the clock is the school's (Hanoi)", () => {
    expect(clockWords("2026-12-10T01:03:06Z")).toBe("8:03 AM");
    expect(clockWords("2026-12-10T12:20:00Z")).toBe("7:20 PM");
    expect(clockWords("nonsense")).toBe("");
  });
  test("a fresh reading says when, and that it reads again", () => {
    expect(readWords("2026-12-10T01:14:40Z", NOW, false)).toBe("Read at 8:14 AM. The page reads it again every minute.");
  });
  test("10 Dec 2026: a reading from before the restart says how old it is", () => {
    // Read 8:03:06, the restart ran 8:03:37 to 8:07, the owner looked at 8:15: the page must not pass it off as now.
    const w = readWords("2026-12-10T01:03:06Z", NOW, true);
    expect(w).toContain("Read at 8:03 AM, 12 minutes ago");
    expect(w).toContain("has not given newer figures");
  });
  test("an old reading is called old even before a try has failed", () => {
    expect(readWords("2026-12-10T01:05:00Z", NOW, false)).toContain("10 minutes ago");
  });
  test("no reading time, no sentence", () => {
    expect(readWords(null, NOW, false)).toBe("");
  });
});

describe("Fix it memory line: the last days", () => {
  test("too few readings say nothing", () => {
    expect(historyWords([], NOW)).toBeNull();
    expect(historyWords([sample(2, 300), sample(1, 310)], NOW)).toBeNull();
  });
  test("a few hours after the table arrives", () => {
    const rows = [5, 4, 3, 2, 1, 0.5].map((h, i) => sample(h, 290 + i * 5));
    expect(historyWords(rows, NOW)).toBe("Last 5 hours: between 290 and 315 MB borrowed; the most was on Thu 10 Dec at 7:45 AM.");
  });
  test("days of readings give the band and when the most was", () => {
    const rows: MemorySample[] = [];
    for (let h = 72; h >= 0; h -= 0.5) rows.push(sample(h, h === 24.5 ? 505 : 300 + Math.round((72 - h) * 1.2)));
    expect(historyWords(rows, NOW)).toBe("Last 3 days: between 300 and 505 MB borrowed; the most was on Wed 9 Dec at 7:45 AM.");
  });
  test("readings older than 7 days are left out", () => {
    const rows = [200, 190, 180, 170, 169, 168.5].map((h) => sample(h, 900));
    expect(historyWords(rows, NOW)).toBeNull();
  });
});
