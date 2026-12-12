import { describe, expect, test } from "bun:test";
import { backupWords, gdriveWords, type BackupRow } from "../src/lib/ops/backupCheck";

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
  test("a good copy older than 26 hours means last night was missed", () => {
    expect(backupWords([row(40, true)], NOW).level).toBe("act");
  });
});

describe("Fix it backup line, a missed night (9 Dec 2026)", () => {
  test("last good copy 30 hours old: last night's run never came", () => {
    expect(backupWords([row(30, true)], NOW).level).toBe("act");
  });
  test("last good copy 20 hours old is still fine", () => {
    expect(backupWords([row(20, true)], NOW).level).toBe("ok");
  });
});

describe("Fix it backup line, made on the lesson server (10 Dec 2026)", () => {
  test("a missed night points at the lesson server, not GitHub", () => {
    const w = backupWords([row(30, true, { runUrl: null, madeBy: "server" })], NOW);
    expect(w.level).toBe("act");
    expect(w.fix).toContain("lesson server");
    expect(w.fix).not.toContain("GitHub");
  });
  test("a failed night on the server gives its reason and no run link", () => {
    const w = backupWords([row(5, false, { runUrl: null, madeBy: "server", error: "Could not read the data: timeout (tried 3 times)" }), row(29, true)], NOW);
    expect(w.level).toBe("act");
    expect(w.why).toContain("tried 3 times");
    expect(w.runUrl).toBeNull();
  });
});

describe("Fix it Google Drive secondary backup line (12 Dec 2026)", () => {
  test("returns null before any row carries gdrive", () => {
    expect(gdriveWords([row(6, true)], NOW)).toBeNull();
  });
  test("says not set up when configured is false", () => {
    const w = gdriveWords([row(6, true, { gdrive: { ok: false, configured: false } })], NOW);
    expect(w?.level).toBe("unknown");
  });
  test("reports encrypted upload and restore verification details when ok", () => {
    const w = gdriveWords([row(4, true, {
      gdrive: {
        ok: true, configured: true, encrypted: true, cipher_bytes: 18_000_000,
        decrypt_ok: true, restore_ok: true, restore_tables: 80, restore_rows: 4500,
        uploaded_at: new Date(NOW - 3 * 3.6e6).toISOString(),
        verified_at: new Date(NOW - 3 * 3.6e6).toISOString(),
      },
    })], NOW);
    expect(w?.level).toBe("ok");
    expect(w?.title).toBe("Encrypted copy in Google Drive");
    expect(w?.why).toContain("restore-checked (80 tables, 4,500 rows)");
  });
  test("reassures R2 still holds copy when Google Drive failed", () => {
    const w = gdriveWords([row(4, true, {
      gdrive: { ok: false, configured: true, error: "token expired", verified_at: new Date(NOW - 2 * 3.6e6).toISOString() },
    })], NOW);
    expect(w?.level).toBe("act");
    expect(w?.fix).toContain("Cloudflare R2 still holds the primary copy");
  });
});
