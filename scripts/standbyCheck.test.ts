import { describe, expect, test } from "bun:test";
import { standbyWords, type StandbyRow } from "../src/lib/ops/standbyCheck";

const NOW = Date.parse("2026-12-09T12:00:00Z");
const iso = (sAgo: number) => new Date(NOW - sAgo * 1000).toISOString();
const row = (extra: Partial<StandbyRow> = {}): StandbyRow =>
  ({ state: "live", behindBytes: 0, caughtUpAt: iso(20), copiedAt: iso(3 * 3600), note: null, updatedAt: iso(20), ...extra });

describe("Fix it backup database line", () => {
  test("no row yet: says it starts after the server's next update", () => {
    const w = standbyWords(null, NOW);
    expect(w.level).toBe("unknown");
    expect(w.fix).toContain("Update the server");
  });
  test("up to date: live, in plain words", () => {
    const w = standbyWords(row(), NOW);
    expect(w.level).toBe("ok");
    expect(w.why).toContain("less than a minute ago");
    expect(w.why).toContain("3 hours ago");
    expect(w.why).not.toMatch(/byte|slot|replica/i);
  });
  test("behind by more than two minutes: catching up, nothing to do", () => {
    const w = standbyWords(row({ caughtUpAt: iso(600) }), NOW);
    expect(w.level).toBe("wait");
    expect(w.fix).toBe("Updating, nothing to do.");
  });
  test("a database change: a fresh copy waits for the lesson to end", () => {
    const w = standbyWords(row({ state: "trouble", note: "schema_changed" }), NOW);
    expect(w.level).toBe("wait");
    expect(w.why).toContain("no lesson is recording");
  });
  test("the server stopped reporting: needs a look", () => {
    expect(standbyWords(row({ updatedAt: iso(30 * 60) }), NOW).level).toBe("act");
  });
  test("making a fresh copy", () => {
    expect(standbyWords(row({ state: "copying" }), NOW).title).toContain("fresh copy");
  });
  test("failing for more than half an hour: stuck, needs a look; a short failure is catching up", () => {
    expect(standbyWords(row({ state: "trouble", note: "error", caughtUpAt: iso(3 * 3600) }), NOW).level).toBe("act");
    expect(standbyWords(row({ state: "trouble", note: "error", caughtUpAt: iso(120) }), NOW).level).toBe("wait");
  });
});
