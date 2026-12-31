// Admin > Fix it, the database check's words and states: src/lib/ops/dbCheck.ts. The markers themselves are tested in
// scripts/migrationCheck.test.ts, the database's answers in scripts/pgtest/ops-schema-check.test.mjs.
import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import {
  assessDb, dbCheckWords, fileDay, makesWords, markersToAsk, markerWords, partlyWords, recentUnchecked, type ManifestFile,
} from "../src/lib/ops/dbCheck";
// @ts-expect-error plain JS module without types
import { buildManifest } from "./vite/migration-check.mjs";

const F = (file: string, markers: string[][], makes: string[] = []): ManifestFile => ({ file, version: file.slice(0, 14), markers, makes });
const files = [
  F("20261101000000_old.sql", [["t", "public", "old"]], ["old"]),
  F("20261205000000_data_only.sql", []),
  F("20261206000000_in.sql", [["f", "public", "a", "0123456789abcdef"], ["t", "public", "x"]], ["a", "x"]),
  F("20261207000000_partly.sql", [["f", "public", "b", "0123456789abcdef"], ["c", "public", "x", "y"], ["p", "storage", "objects", "Admins read"]], ["b"]),
  F("20261208000000_missing.sql", [["f", "public", "c", "0123456789abcdef"], ["t", "public", "z"]], ["c", "z"]),
  F("20261208010000_changed.sql", [["f", "public", "d", "0123456789abcdef"], ["t", "public", "w"]], ["d", "w"]),
];
const recorded = new Set(["20261101000000"]);

describe("markersToAsk / assessDb", () => {
  test("asks only about files Supabase's own list does not have", () => {
    const { ask, owner } = markersToAsk(files, recorded);
    expect(ask.length).toBe(9);
    expect(owner).toEqual([2, 2, 3, 3, 3, 4, 4, 5, 5]);
  });
  test("states: recorded, unchecked, in, partly, missing, and a changed function", () => {
    const c = assessDb(files, recorded, [1, 1, 2, 1, 0, 2, 0, 2, 1]);
    expect(c.files.map((f) => f.state)).toEqual(["recorded", "unchecked", "in", "partly", "missing", "partly"]);
    expect(c.missing.map((f) => f.file)).toEqual(["20261208000000_missing.sql"]);
    expect(c.partly[0].differs).toEqual(["function b"]);
    expect(c.partly[0].absent).toEqual(['access rule "Admins read" on storage.objects']);
    expect(c.found).toBe(1);
    expect(c.recorded).toBe(1);
  });
  test("a file whose every change later files replaced is not listed as unchecked", () => {
    const c = assessDb([{ ...F("20261208000000_old_fn.sql", []), changes: 2 }, F("20261208010000_data.sql", [])], new Set(), []);
    expect(c.files.map((f) => f.state)).toEqual(["replaced", "unchecked"]);
    expect(c.replaced).toBe(1);
    expect(dbCheckWords(c)).toEqual({ level: "ok", title: "Database: up to date", why: "Every change is in." });
  });
  test("an answer the database does not know (null) is left out", () => {
    const c = assessDb([F("20261208000000_x.sql", [["zz", "public", "q"]])], new Set(), [null]);
    expect(c.files[0].state).toBe("unchecked");
  });
});

describe("words", () => {
  test("markers", () => {
    expect(markerWords(["c", "public", "lessons", "mic"])).toBe("column lessons.mic");
    expect(markerWords(["tr", "public", "t", "zz"])).toBe("trigger zz on t");
    expect(markerWords(["e", "public", "mood", "ok"])).toBe("value 'ok' of mood");
  });
  test("headline: missing first, then partly, else up to date", () => {
    const c = assessDb(files, recorded, [1, 1, 2, 1, 0, 2, 0, 2, 1]);
    const w = dbCheckWords(c);
    expect(w.level).toBe("act");
    expect(w.title).toBe("Database: 1 change needs pasting");
    const none = assessDb(files.slice(0, 3), recorded, [1, 1]);
    expect(dbCheckWords(none)).toEqual({ level: "ok", title: "Database: up to date", why: "Every change is in." });
    // Partly in: changed by hand later; up to date for the owner, the details are for a developer.
    const partly = dbCheckWords(assessDb([files[3]], new Set(), [1, 1, 0]));
    expect([partly.level, partly.title]).toEqual(["ok", "Database: up to date"]);
    expect(partly.why).toContain("for a developer");
  });
  test("once updates are applied automatically, a missing one is on its way, or red when updates are held back", () => {
    const c = assessDb([F("20261208000000_missing.sql", [["t", "public", "z"]], ["z"])], new Set(), [0]);
    const w = dbCheckWords(c, true);
    expect([w.level, w.title]).toEqual(["wait", "Database: a new change is going in by itself"]);
    expect(w.why).toContain("go in automatically about 10 minutes after they are made");
    expect(w.why).toContain("Please don't paste anything by hand.");
    expect(w.fix).toBeUndefined();
    const held = dbCheckWords(c, true, true);
    expect([held.level, held.title]).toEqual(["act", "Database: 1 new change is held back"]);
    expect(held.why).toContain("held back");
    expect(held.why).toContain("Please still don't paste anything by hand.");
    expect(held.fix).toContain("Automatic updates");
    expect(dbCheckWords(c, false).title).toBe("Database: 1 change needs pasting");
  });
  test("partly: something absent says pasting re-runs the file; only a changed body says nothing needs doing", () => {
    const c = assessDb(files, recorded, [1, 1, 2, 1, 0, 2, 0, 2, 1]);
    expect(partlyWords(c.partly[0])).toBe("Most of it is in, but not there: access rule \"Admins read\" on storage.objects; another version in the database: function b. Pasting it again runs the whole file again.");
    expect(partlyWords(c.partly[1])).toMatch(/^It is in, but another version in the database: function d\. It was probably changed by hand/);
  });
  test("makes, days, recent unchecked", () => {
    expect(makesWords(["a"])).toBe("a");
    expect(makesWords(["a", "b"])).toBe("a and b");
    expect(makesWords(["a", "b", "c", "d", "e"])).toBe("a, b, c and 2 more");
    expect(fileDay("20261208180000")).toBe("8 Dec");
    const c = assessDb(files, recorded, [1, 1, 2, 1, 0, 2, 0, 2, 1]);
    expect(recentUnchecked(c, Date.parse("2026-12-08T02:00:00Z")).map((f) => f.file)).toEqual(["20261205000000_data_only.sql"]);
    expect(recentUnchecked(c, Date.parse("2027-01-08T02:00:00Z"))).toEqual([]);
  });
});

describe("production, 8 Dec 2026 02:00 UTC", () => {
  // Read-only on the live database: every marker of every file not in Supabase's own list answered "there", except
  // the four of 20261208160000_ops_server_checkin.sql (merged, not pasted yet). The page must then name that file only.
  test("names exactly the one file not pasted", () => {
    const manifest = (buildManifest(join(import.meta.dir, "..", "supabase", "migrations")) as ManifestFile[])
      .filter((f) => f.file < "20261208170000");
    const recordedNow = new Set(manifest.filter((f) => f.version <= "20261125164245" && !f.file.match(/^2026111[1-9]|^2026112[0-5]/)).map((f) => f.version));
    const { ask, owner } = markersToAsk(manifest, recordedNow);
    const answers = ask.map((_, j) => (manifest[owner[j]].file.startsWith("20261208160000") ? 0 : 1));
    const c = assessDb(manifest, recordedNow, answers);
    expect(c.missing.map((f) => f.file)).toEqual(["20261208160000_ops_server_checkin.sql"]);
    expect(c.missing[0].makes).toEqual(["ops_lark_hand_to_server", "ops_server_checkin", "ops_server_checkins"]);
    expect(c.partly).toEqual([]);
  });
});
