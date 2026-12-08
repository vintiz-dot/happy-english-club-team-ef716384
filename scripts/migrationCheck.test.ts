// Admin > Fix it, the database check: how scripts/vite/migration-check.mjs reads migration files into markers.
// The database side (ops_schema_check) and the end-to-end proof are in scripts/pgtest/ops-schema-check.test.mjs.
import { describe, expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import { join } from "node:path";
// @ts-expect-error plain JS module without types
import { bodyHash, buildManifest, effectsOf, markersOf, normBody, patchedBy, promisesOf, splitSql } from "./vite/migration-check.mjs";

const one = (sql: string) => splitSql(sql)[0];
const fx = (sql: string) => effectsOf(one(sql));

describe("splitSql", () => {
  test("splits on semicolons outside quotes, comments and dollar quotes", () => {
    const parts = splitSql(`
      -- a; comment
      CREATE TABLE a (x text DEFAULT ';');
      /* block ; /* nested ; */ still */ SELECT 1;
      CREATE FUNCTION f() RETURNS int LANGUAGE sql AS $body$ SELECT 1; SELECT 2; $body$;
      DO $$ BEGIN RAISE NOTICE 'x;y'; END $$;
      SELECT "odd;name" FROM t;
    `);
    expect(parts.map((p: { code: string }) => p.code)).toEqual([
      "CREATE TABLE a (x text DEFAULT 'S0')",
      "SELECT 1",
      "CREATE FUNCTION f() RETURNS int LANGUAGE sql AS $Q0$",
      "DO $Q0$",
      'SELECT "odd;name" FROM t',
    ]);
    expect(parts[0].lits).toEqual([";"]);
    expect(parts[2].lits).toEqual([" SELECT 1; SELECT 2; "]);
  });
  test("an inner dollar tag does not end the outer one; $1 is not a quote", () => {
    const [p] = splitSql(`DO $outer$ BEGIN EXECUTE $inner$ SELECT $1; $inner$; END $outer$;`);
    expect(p.lits[0]).toBe(" BEGIN EXECUTE $inner$ SELECT $1; $inner$; END ");
  });
  test("'' and E'\\'' inside strings", () => {
    const [p] = splitSql(`SELECT 'it''s', E'a\\'b;c';`);
    expect(p.lits).toEqual(["it's", "a'b;c"]);
  });
});

describe("effectsOf", () => {
  test("functions: body hash, schema, quoted names, single-quoted and SQL-standard bodies", () => {
    expect(fx(`CREATE OR REPLACE FUNCTION public.f(a int) RETURNS int LANGUAGE sql AS $$ SELECT a $$`)).toEqual([
      { op: "body", key: ["f", "public", "f"], hash: bodyHash(" SELECT a ") },
    ]);
    expect(fx(`create function "Odd Name"() returns int language sql as 'select 1'`)[0]).toEqual({
      op: "body", key: ["f", "public", "Odd Name"], hash: bodyHash("select 1"),
    });
    expect(fx(`CREATE FUNCTION storage.g() RETURNS int LANGUAGE sql BEGIN ATOMIC SELECT 1; END`)[0]).toEqual({
      op: "body", key: ["f", "storage", "g"], hash: null,
    });
  });
  test("tables, not temporary ones; columns from ALTER TABLE, not constraints", () => {
    expect(fx(`CREATE TABLE IF NOT EXISTS public.t (a int)`)).toEqual([{ op: "make", key: ["t", "public", "t"] }]);
    expect(fx(`CREATE TEMP TABLE x (a int)`)).toEqual([]);
    expect(fx(`ALTER TABLE ONLY public.t ADD COLUMN IF NOT EXISTS b int, ADD c text NOT NULL DEFAULT 'x, y', ADD CONSTRAINT k CHECK (b > 0), DROP COLUMN d, DROP CONSTRAINT IF EXISTS z, ADD PRIMARY KEY (a)`)).toEqual([
      { op: "make", key: ["c", "public", "t", "b"] },
      { op: "make", key: ["c", "public", "t", "c"] },
      { op: "drop", key: ["c", "public", "t", "d"] },
    ]);
    expect(fx(`ALTER TABLE t RENAME COLUMN a TO b`)).toEqual([
      { op: "drop", key: ["c", "public", "t", "a"] }, { op: "make", key: ["c", "public", "t", "b"] },
    ]);
    expect(fx(`ALTER TABLE t RENAME TO u`)).toEqual([{ op: "drop", key: ["t", "public", "t"] }, { op: "make", key: ["t", "public", "u"] }]);
  });
  test("views, indexes (in the table's schema), triggers, policies, types, enum values and drops", () => {
    expect(fx(`CREATE OR REPLACE VIEW public.v AS SELECT 1`)).toEqual([{ op: "make", key: ["v", "public", "v"] }]);
    expect(fx(`CREATE UNIQUE INDEX IF NOT EXISTS ix ON storage.objects (a)`)).toEqual([{ op: "make", key: ["i", "storage", "ix"] }]);
    expect(fx(`CREATE INDEX ON t (a)`)).toEqual([]);
    expect(fx(`CREATE TRIGGER tg AFTER INSERT OR UPDATE ON public.t FOR EACH ROW EXECUTE FUNCTION f()`)).toEqual([{ op: "make", key: ["tr", "public", "t", "tg"] }]);
    expect(fx(`CREATE POLICY "Admins read" ON storage.objects FOR SELECT USING (true)`)).toEqual([{ op: "make", key: ["p", "storage", "objects", "Admins read"] }]);
    expect(fx(`DROP POLICY IF EXISTS "Admins read" ON storage.objects`)).toEqual([{ op: "drop", key: ["p", "storage", "objects", "Admins read"] }]);
    expect(fx(`CREATE TYPE public.mood AS ENUM ('a', 'b')`)).toEqual([{ op: "make", key: ["ty", "public", "mood"] }]);
    expect(fx(`ALTER TYPE public.mood ADD VALUE IF NOT EXISTS 'c'`)).toEqual([{ op: "make", key: ["e", "public", "mood", "c"] }]);
    expect(fx(`DROP FUNCTION IF EXISTS public.f(int, text), g()`)).toEqual([{ op: "drop", key: ["f", "public", "f"] }, { op: "drop", key: ["f", "public", "g"] }]);
    expect(fx(`DROP TABLE IF EXISTS a, public.b CASCADE`)).toEqual([{ op: "drop", key: ["t", "public", "a"] }, { op: "drop", key: ["t", "public", "b"] }]);
  });
  test("bodies compare without comments and whitespace", () => {
    expect(normBody(" SELECT 1 -- x\r\n /* y */ + 1 ;")).toBe("SELECT1+1;");
    expect(bodyHash("SELECT 1\n+ 1;")).toBe(bodyHash("  SELECT 1 + 1; -- done"));
  });
});

describe("markersOf: the replay", () => {
  const run = (files: Record<string, string>) =>
    Object.fromEntries(markersOf(Object.entries(files).map(([file, sql]) => ({ file, sql }))).map((m: { file: string; markers: unknown[] }) => [m.file, m.markers]));
  test("a function's body belongs to the last file that writes it", () => {
    const m = run({
      "1_a.sql": `CREATE FUNCTION f() RETURNS int LANGUAGE sql AS $$ SELECT 1 $$; CREATE TABLE t (a int);`,
      "2_b.sql": `CREATE OR REPLACE FUNCTION f() RETURNS int LANGUAGE sql AS $$ SELECT 2 $$;`,
    });
    expect(m["1_a.sql"]).toEqual([["t", "public", "t"]]);
    expect(m["2_b.sql"]).toEqual([["f", "public", "f", bodyHash(" SELECT 2 ").slice(0, 16)]]);
  });
  test("re-making what exists proves nothing; a later drop takes the marker away", () => {
    const m = run({
      "1_a.sql": `CREATE TABLE t (a int); CREATE POLICY p ON t USING (true); CREATE INDEX ix ON t (a);`,
      "2_b.sql": `DROP POLICY IF EXISTS p ON t; CREATE POLICY p ON t USING (false); ALTER TABLE t ADD COLUMN b int;`,
      "3_c.sql": `DROP INDEX ix; ALTER TABLE t DROP COLUMN b;`,
    });
    expect(m["1_a.sql"]).toEqual([["t", "public", "t"]]);
    expect(m["2_b.sql"]).toEqual([]);
    expect(m["3_c.sql"]).toEqual([]);
  });
  test("made again after a drop in an EARLIER file counts for the new file", () => {
    const m = run({
      "1_a.sql": `CREATE TABLE t (a int);`,
      "2_b.sql": `DROP TABLE t;`,
      "3_c.sql": `CREATE TABLE t (b int);`,
    });
    expect(m["1_a.sql"]).toEqual([]);
    expect(m["3_c.sql"]).toEqual([["t", "public", "t"]]);
  });
  test("a DO block that rewrites a function from pg_get_functiondef (or creates one in EXECUTE) leaves it unmarked", () => {
    const m = run({
      "1_a.sql": `CREATE FUNCTION f() RETURNS int LANGUAGE sql AS $$ SELECT 1 $$; CREATE FUNCTION g() RETURNS int LANGUAGE sql AS $$ SELECT 1 $$;`,
      "2_b.sql": `DO $p$ DECLARE d text; BEGIN d := pg_get_functiondef('public.f()'::regprocedure); EXECUTE replace(d, '1', '2'); END $p$;`,
      "3_c.sql": `DO $p$ BEGIN EXECUTE $d$ CREATE OR REPLACE FUNCTION public.g() RETURNS int LANGUAGE sql AS $x$ SELECT 3 $x$ $d$; END $p$;`,
    });
    expect(m["1_a.sql"]).toEqual([]);
    expect(patchedBy(one(`DO $p$ BEGIN IF to_regprocedure('public.f()') IS NULL THEN RAISE EXCEPTION 'no'; END IF; END $p$`))).toEqual([]);
  });
  test("a patch that checks its own work leaves that check as the marker, until a later file replaces the function", () => {
    const patch = `DO $p$ DECLARE d text; BEGIN d := pg_get_functiondef('public.f()'::regprocedure);
      EXECUTE replace(d, 'a', 'lesson_monitor__readable(x)');
      IF pg_get_functiondef('public.f()'::regprocedure) NOT LIKE '%lesson_monitor__readable%' THEN RAISE EXCEPTION 'no'; END IF;
      IF pg_get_functiondef('public.f()'::regprocedure) NOT LIKE '%''import:'' || id%' THEN RAISE EXCEPTION 'no'; END IF; END $p$;`;
    expect(promisesOf(one(patch))).toEqual([["fc", "public", "f", "lesson_monitor__readable"], ["fc", "public", "f", "'import:' || id"]]);
    const m = run({ "1_a.sql": `CREATE FUNCTION f() RETURNS int LANGUAGE sql AS $$ SELECT a $$;`, "2_b.sql": patch });
    expect(m["1_a.sql"]).toEqual([]);
    expect(m["2_b.sql"]).toEqual([["fc", "public", "f", "'import:' || id"], ["fc", "public", "f", "lesson_monitor__readable"]]);
    const m2 = run({ "1_a.sql": `CREATE FUNCTION f() RETURNS int LANGUAGE sql AS $$ SELECT a $$;`, "2_b.sql": patch, "3_c.sql": `CREATE OR REPLACE FUNCTION f() RETURNS int LANGUAGE sql AS $$ SELECT 9 $$;` });
    expect(m2["2_b.sql"]).toEqual([]);
  });
  test("a file whose every change was replaced later is told apart from one with no schema changes", () => {
    const all = markersOf([
      { file: "1_a.sql", sql: `CREATE FUNCTION f() RETURNS int LANGUAGE sql AS $$ SELECT 1 $$;` },
      { file: "2_b.sql", sql: `UPDATE t SET a = 1; GRANT SELECT ON t TO authenticated;` },
      { file: "3_c.sql", sql: `CREATE OR REPLACE FUNCTION f() RETURNS int LANGUAGE sql AS $$ SELECT 2 $$;` },
    ]);
    expect(all.map((x: { markers: unknown[]; changes: number }) => [x.markers.length, x.changes > 0])).toEqual([[0, true], [0, false], [1, true]]);
  });
  test("dropping a table takes its columns, triggers and policies' markers with it", () => {
    const m = run({
      "1_a.sql": `CREATE TABLE t (a int);`,
      "2_b.sql": `ALTER TABLE t ADD COLUMN b int; CREATE TRIGGER tg BEFORE INSERT ON t FOR EACH ROW EXECUTE FUNCTION x(); CREATE POLICY p ON t USING (true);`,
      "3_c.sql": `DROP TABLE t;`,
    });
    expect(m["2_b.sql"]).toEqual([]);
  });
});

describe("the repository's own migrations", () => {
  const dir = join(import.meta.dir, "..", "supabase", "migrations");
  const manifest = buildManifest(dir) as { file: string; version: string; markers: string[][]; makes: string[] }[];
  test("one entry per file, in name order", () => {
    const names = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
    expect(manifest.map((m) => m.file)).toEqual(names);
    expect(manifest.every((m) => /^\d{14}$/.test(m.version))).toBe(true);
  });
  test("every marker is well formed and no existence marker belongs to two files", () => {
    const seen = new Map<string, string>();
    for (const m of manifest) {
      for (const x of m.markers) {
        expect(["f", "fx", "fc", "t", "v", "i", "c", "tr", "p", "ty", "e"]).toContain(x[0]);
        if (x[0] === "f") expect(x[3]).toMatch(/^[0-9a-f]{16}$/);
        const key = JSON.stringify(x[0] === "f" ? x.slice(0, 3) : x);
        if (x[0] === "fc") continue; // several patches may promise the same text
        expect(seen.get(key) ?? m.file).toBe(m.file);
        seen.set(key, m.file);
      }
    }
  });
  test("the Fix it parts are checkable: each has its functions and tables", () => {
    const of = (f: string) => manifest.find((m) => m.file === f)!;
    expect(of("20261208140000_ops_fix_it_lessons.sql").makes).toEqual(["ops_consent_gaps", "ops_retry_refused"]);
    // ops_server_checkin's body was replaced by 20261208210000 (it records the address), so that file carries it now.
    expect(of("20261208160000_ops_server_checkin.sql").markers.map((x) => x.slice(0, 3).join("|"))).toEqual([
      "f|public|ops_lark_hand_to_server", "p|public|ops_server_checkins", "t|public|ops_server_checkins",
    ]);
    expect(of("20261208210000_ops_server_address.sql").markers.map((x) => x.slice(0, 3).join("|"))).toEqual([
      "c|public|ops_server_checkins", "f|public|ops__caller_addr", "f|public|ops_server_checkin",
    ]);
    expect(of("20261208180000_ops_schema_check.sql").markers.map((x) => x.slice(0, 3).join("|"))).toEqual(["f|public|ops_schema_check"]);
  });
  test("functions rewritten later from their stored definition carry no marker (8 Dec 2026, production)", () => {
    const fns = new Set(manifest.flatMap((m) => m.markers.filter((x) => x[0] === "f").map((x) => x[2])));
    for (const patched of ["recorder_confirm_chunk", "lesson_monitor_begin", "lesson_monitor_cover_from", "_merge_student_tables"]) {
      expect(fns.has(patched)).toBe(false);
    }
  });
});
