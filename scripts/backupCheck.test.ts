import { describe, expect, test } from "bun:test";
import { backupWords, type BackupRow } from "../src/lib/ops/backupCheck";

const NOW = Date.parse("2026-12-09T02:00:00Z");
const row = (hAgo: number, ok: boolean, extra: Partial<BackupRow> = {}): BackupRow =>
  ({ at: new Date(NOW - hAgo * 3.6e6).toISOString(), ok, bytes: 21_000_000, error: null, runUrl: "https://github.com/x/runs/1", ...extra });

describe("Fix it backup line", () => {
  test("no row yet: says the first copy comes tonight", () => {
    expect(backupWords([], NOW).level).toBe("unknown");
  });
  test("a good copy last night is fine and gives its age and size", () => {
    const w = backupWords([row(6, true)], NOW);
    expect(w.level).toBe("ok");
    expect(w.why).toContain("6 hours ago");
    expect(w.why).toContain("21 MB");
  });
  test("a failed run asks for a look, gives its reason and the last good copy", () => {
    const w = backupWords([row(6, false, { error: "Could not store it in R2" }), row(30, true)], NOW);
    expect(w.level).toBe("act");
    expect(w.why).toContain("Could not store it in R2");
    expect(w.why).toContain("30 hours ago");
  });
  test("a good copy older than 36 hours means a night was missed", () => {
    expect(backupWords([row(40, true)], NOW).level).toBe("act");
  });
});
