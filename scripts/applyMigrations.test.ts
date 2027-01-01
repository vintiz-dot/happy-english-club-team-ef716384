// Database updates applied on merge (scripts/ci/apply-migrations.mjs, .github/workflows/deploy.yml; owner, 8 Dec
// 2026: "Apply them on merge"). The rules on their own, the catch-up list in the ledger migration, and the whole
// applier against a real throwaway Postgres when this machine has one (GitHub's ubuntu runners do; skipped otherwise).
import { afterAll, describe, expect, test } from "bun:test";
import { chmodSync, chownSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
// @ts-expect-error plain JS module without types
import { LEDGER_FILE, byHand, ledgerInsert, migrationFiles, ownTransaction, pending, psqlError } from "./ci/apply-migrations.mjs";

const repo = join(import.meta.dir, "..");
const MIGS = join(repo, "supabase", "migrations");
const APPLY = join(repo, "scripts", "ci", "apply-migrations.mjs");

describe("the rules", () => {
  test("a file with its own BEGIN and COMMIT runs as written; any other runs in one transaction", () => {
    expect(ownTransaction("BEGIN;\ncreate table x();\nCOMMIT;\n")).toBe(true);
    expect(ownTransaction("  begin ;\nselect 1;\n  commit;")).toBe(true);
    expect(ownTransaction("create table x();\n")).toBe(false);
    expect(ownTransaction("-- BEGIN; in a comment does not count\nselect 1;")).toBe(false);
    expect(ownTransaction("DO $$ BEGIN PERFORM 1; END $$;")).toBe(false);
  });

  test("\"-- deploy: by hand\" near the top leaves a file for pasting", () => {
    expect(byHand("-- deploy: by hand\nselect 1;")).toBe(true);
    expect(byHand("-- Something\n--   Deploy:  BY HAND, at 9 pm\nselect 1;")).toBe(true);
    expect(byHand(`${"-- x\n".repeat(12)}-- deploy: by hand\n`)).toBe(false);
    expect(byHand("select 1;")).toBe(false);
  });

  test("what is left to apply: not in the record, in name order, by-hand files apart", () => {
    const sql: Record<string, string> = { "b.sql": "select 1;", "c.sql": "-- deploy: by hand\n", "d.sql": "select 2;" };
    expect(pending(["a.sql", "b.sql", "c.sql", "d.sql"], ["a.sql"], (f: string) => sql[f])).toEqual({ apply: ["b.sql", "d.sql"], hand: ["c.sql"] });
  });

  test("the record's INSERT takes only checked values", () => {
    const sha = "a".repeat(64);
    expect(ledgerInsert("20261208210000_x.sql", sha, "deploy", "https://github.com/o/r/actions/runs/12")).toBe(
      `INSERT INTO public.ops_migration_ledger (file, sha256, how, run_url) VALUES ('20261208210000_x.sql', '${sha}', 'deploy', 'https://github.com/o/r/actions/runs/12') ON CONFLICT (file) DO NOTHING`,
    );
    expect(ledgerInsert("20261208210000_x.sql", null, "by hand", "https://evil.example/'x")).toContain("'by hand', NULL)");
    expect(() => ledgerInsert("20261208210000_x'; drop table y;--.sql", sha, "deploy", null)).toThrow();
    expect(() => ledgerInsert("20261208210000_x.sql", "nope", "deploy", null)).toThrow();
    expect(() => ledgerInsert("20261208210000_x.sql", sha, "catch-up", null)).toThrow();
  });

  test("psql's error, without the file path or row values from DETAIL/CONTEXT", () => {
    expect(psqlError('psql:/tmp/x/20261208_a.sql:3: ERROR:  relation "t1" already exists\n')).toBe('ERROR: relation "t1" already exists');
    expect(
      psqlError(
        'psql:/tmp/x/20261208_a.sql:4: ERROR:  duplicate key value violates unique constraint "students_full_name_uq"\nDETAIL:  Key (full_name)=(Made Up Child) already exists.\nCONTEXT:  SQL statement ...\n',
      ),
    ).toBe('ERROR: duplicate key value violates unique constraint "students_full_name_uq"');
    expect(
      psqlError('psql:/tmp/x/20261208_a.sql:5: ERROR:  invalid input syntax for type integer: "Made Up Child"\nLINE 5: SELECT \'Made Up Child\'::int;\n'),
    ).not.toContain("Made Up Child");

    // 1. Multiline unclosed quote cuts at the opening quote and puts "…"
    const multiDq = psqlError('ERROR: 22P02: invalid input syntax for type integer: "Made Up\nChild"\n');
    expect(multiDq).toBe('ERROR: 22P02: invalid input syntax for type integer: "…"');
    expect(multiDq).not.toContain("Made Up");
    expect(multiDq).not.toContain("Child");

    const multiSq = psqlError("ERROR: 22P02: invalid input syntax for type integer: 'Made Up\nChild'\n");
    expect(multiSq).not.toContain("Made Up");
    expect(multiSq).not.toContain("Child");

    // 2. SQLSTATE class P0 (RAISE and ASSERT: P0001..P0004) reports fixed text without custom RAISE/HINT sentence
    expect(
      psqlError(
        "psql:/tmp/x/20261208_a.sql:7: ERROR:  P0001: Student Made Up Child has 3 open invoices\nHINT:  connection of Made Up Child\n",
      ),
    ).toBe("ERROR: P0001: the update stopped itself (RAISE)");
    expect(psqlError("ERROR: P0004: assert failed for Made Up Child\n")).toBe("ERROR: P0004: the update stopped itself (RAISE)");

    // 3. NOTICE / WARNING / HINT containing "connection" or "timeout" before the real error are dropped
    const withNotice = psqlError(
      'psql:/tmp/x/20261208_a.sql:2: NOTICE:  connection of Made Up Child\nWARNING:  timeout of Made Up Child\npsql:/tmp/x/20261208_a.sql:3: ERROR:  42P07: relation "t1" already exists\nHINT:  check Made Up Child\n',
    );
    expect(withNotice).toBe('ERROR: 42P07: relation "t1" already exists');
    expect(withNotice).not.toContain("Made Up Child");

    // 4. psql: error: connection failure still says that the connection failed
    const connErr = psqlError('psql: error: connection to server at "127.0.0.1" failed\n');
    expect(connErr).toBe('psql: error: connection to server at "…" failed');
    expect(connErr).toMatch(/connection to server .* failed/);

    expect(psqlError("")).toBe("psql failed without saying why");
  });
});

describe("the catch-up in the ledger migration", () => {
  const sql = readFileSync(join(MIGS, LEDGER_FILE), "utf8");
  const files = migrationFiles(MIGS);
  const listed = [...sql.matchAll(/'([0-9]{14}_[A-Za-z0-9_.-]+\.sql)'/g)].map((m) => m[1]);

  test("the ledger file is the one the applier starts with, and every name it lists is a file here", () => {
    expect(files).toContain(LEDGER_FILE);
    expect(listed.length).toBeGreaterThan(370);
    for (const f of listed) expect(files).toContain(f);
  });
  test("it never lists itself or a file newer than itself", () => {
    for (const f of listed) expect(f < LEDGER_FILE).toBe(true);
  });
  test("the three merged files that may not be pasted yet are in only if what they make is there", () => {
    for (const f of ["20261208160000_ops_server_checkin.sql", "20261208180000_ops_schema_check.sql", "20261208190000_ops_device_checkin.sql"]) {
      expect(sql).toMatch(new RegExp(`\\('${f.replace(/\./g, "\\.")}', (EXISTS|to_regclass)`));
    }
  });
});

// ---- The whole applier against a real Postgres ------------------------------------------------------------------
function postgresBin(): string | null {
  const r = spawnSync("pg_config", ["--bindir"], { encoding: "utf8" });
  const dirs = [r.status === 0 ? r.stdout.trim() : "", ...(existsSync("/usr/lib/postgresql") ? readdirSync("/usr/lib/postgresql").sort().reverse().map((v) => `/usr/lib/postgresql/${v}/bin`) : [])];
  return dirs.find((d) => d && existsSync(join(d, "initdb")) && existsSync(join(d, "pg_ctl"))) ?? null;
}
const bin = postgresBin();
const root = process.getuid?.() === 0;
const asPg = root ? (spawnSync("id", ["-u", "postgres"], { encoding: "utf8" }).status === 0 ? ["runuser", "-u", "postgres", "--"] : null) : [];
const canRun = !!bin && !!asPg && spawnSync("psql", ["--version"]).status === 0;
if (!canRun) console.log("apply-migrations against Postgres: skipped (no Postgres server binaries or psql here)");

describe.skipIf(!canRun)("apply-migrations.mjs against a real Postgres", () => {
  const dir = mkdtempSync(join(tmpdir(), "hec-apply-migrations-"));
  const data = join(dir, "data"), sock = dir, migs = join(dir, "migrations"), port = String(56000 + Math.floor(Math.random() * 900));
  const as = (cmd: string[]) => spawnSync(asPg![0] ?? cmd[0], asPg!.length ? [...asPg!.slice(1), ...cmd] : cmd.slice(1), { encoding: "utf8" });
  const url = `postgresql://postgres@/postgres?host=${sock}&port=${port}`;
  const sqlAsk = (q: string) => spawnSync("psql", ["-X", "-A", "-t", "-d", url, "-c", q], { encoding: "utf8" }).stdout.trim();
  let started = false;

  const setup = () => {
    spawnSync("mkdir", ["-p", data, migs]);
    if (root) for (const p of [dir, data, migs]) chownSync(p, Number(spawnSync("id", ["-u", "postgres"], { encoding: "utf8" }).stdout), Number(spawnSync("id", ["-g", "postgres"], { encoding: "utf8" }).stdout));
    chmodSync(dir, 0o777);
    expect(as([join(bin!, "initdb"), "-D", data, "-A", "trust", "-U", "postgres"]).status).toBe(0);
    const s = as([join(bin!, "pg_ctl"), "-D", data, "-o", `-p ${port} -k ${sock} -c listen_addresses=''`, "-l", join(dir, "log"), "-w", "start"]);
    expect(s.status).toBe(0);
    started = true;
    const pre = spawnSync("psql", ["-X", "-q", "-v", "ON_ERROR_STOP=1", "-d", url], {
      encoding: "utf8",
      input: `
        CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
        CREATE SCHEMA auth;
        CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $f$ SELECT NULLIF(current_setting('test.uid', true), '')::uuid $f$;
        CREATE TYPE public.app_role AS ENUM ('admin','teacher','family','student');
        CREATE TABLE public.user_roles (user_id uuid NOT NULL, role public.app_role NOT NULL, UNIQUE (user_id, role));
        CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
          SET search_path = public AS $f$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $f$;
        -- As if 20261208180000 had been pasted by hand, and 160000 and 190000 not.
        CREATE FUNCTION public.ops_schema_check(jsonb) RETURNS jsonb LANGUAGE sql AS $f$ SELECT '{}'::jsonb $f$;`,
    });
    expect(pre.status).toBe(0);
    writeFileSync(join(migs, LEDGER_FILE), readFileSync(join(MIGS, LEDGER_FILE)));
    writeFileSync(join(migs, "20251011192324_034eb226-8560-40a6-adee-743bc0ec0f33.sql"), "create table public.must_not_run(id int);\n");
    writeFileSync(join(migs, "20261208160000_ops_server_checkin.sql"), "create table public.server_part(id int);\n");
    writeFileSync(join(migs, "20261208180000_ops_schema_check.sql"), "create table public.must_not_run_either(id int);\n");
    writeFileSync(join(migs, "20261208210000_a_plain.sql"), "create table public.t1(id int);\n");
    writeFileSync(join(migs, "20261208220000_b_own.sql"), "BEGIN;\ncreate table public.t2(id int);\nCOMMIT;\n");
    writeFileSync(join(migs, "20261208230000_c_hand.sql"), "-- deploy: by hand\ncreate table public.t3(id int);\n");
    writeFileSync(join(migs, "20261208240000_d_bad.sql"), "create table public.t4(id int);\ncreate table public.t1(id int);\n");
    writeFileSync(join(migs, "20261208250000_e_after.sql"), "create table public.t5(id int);\n");
  };
  afterAll(() => {
    if (started) as([join(bin!, "pg_ctl"), "-D", data, "-m", "immediate", "stop"]);
    rmSync(dir, { recursive: true, force: true });
  });

  const apply = (args: string[] = [], env: Record<string, string> = {}) => {
    const r = spawnSync("node", [APPLY, ...args], {
      encoding: "utf8",
      env: { ...process.env, SUPABASE_DB_URL: url, HEC_MIGRATIONS_DIR: migs, GITHUB_REPOSITORY: "o/r", GITHUB_RUN_ID: "77", GITHUB_SERVER_URL: "https://github.com", GITHUB_STEP_SUMMARY: "", ...env },
    });
    return { code: r.status, out: r.stdout + r.stderr };
  };
  const tables = () => sqlAsk("select string_agg(table_name, ',' order by table_name) from information_schema.tables where table_schema = 'public'");
  const ledger = () => sqlAsk("select string_agg(file || ':' || how, ',' order by file) from public.ops_migration_ledger where file >= '20261208160000'");

  test("first run: makes the record with the catch-up, applies what is not in it in order, stops at the first failure", () => {
    setup();
    const r = apply();
    expect(r.code).toBe(1);
    // The catch-up kept the old file and the pasted 180000 from running; 160000 was not there, so it ran.
    expect(tables()).toBe("ops_migration_ledger,server_part,t1,t2,user_roles");
    expect(r.out).toContain("::warning title=Database update left for pasting::20261208230000_c_hand.sql");
    expect(r.out).toContain('::error title=Database update failed::20261208240000_d_bad.sql: ERROR: 42P07: relation "t1" already exists. None of it is in (it ran in one transaction), and the file after it was not applied.');
    expect(ledger()).toBe([
      "20261208160000_ops_server_checkin.sql:deploy", "20261208180000_ops_schema_check.sql:catch-up", `${LEDGER_FILE}:deploy`,
      "20261208210000_a_plain.sql:deploy", "20261208220000_b_own.sql:deploy",
    ].join(","));
    expect(sqlAsk("select run_url from public.ops_migration_ledger where file = '20261208210000_a_plain.sql'")).toBe("https://github.com/o/r/actions/runs/77");
    expect(sqlAsk("select count(*) > 370 from public.ops_migration_ledger where how = 'catch-up'")).toBe("t");
  });

  test("fixed on main: the next run applies it and what came after; then nothing is left", () => {
    writeFileSync(join(migs, "20261208240000_d_bad.sql"), "create table public.t4(id int);\n");
    expect(apply().code).toBe(0);
    expect(tables()).toBe("ops_migration_ledger,server_part,t1,t2,t4,t5,user_roles");
    const again = apply();
    expect([again.code, again.out.includes("Every database update on main is in.")]).toEqual([0, true]);
  });

  test("\"already in\": recorded without running; a name that is not a file is refused", () => {
    expect(apply(["--already-in", "20261208230000_c_hand.sql"]).code).toBe(0);
    expect(tables()).not.toContain("t3");
    expect(ledger()).toContain("20261208230000_c_hand.sql:by hand");
    const bad = apply(["--already-in", "../x.sql"]);
    expect([bad.code, bad.out.includes("::error title=Not a database update::")]).toEqual([1, true]);
  });

  test("no key, or a wrong one: nothing runs, and the reason says which key", () => {
    const none = apply([], { SUPABASE_DB_URL: "" });
    expect([none.code, none.out.includes("add the repository secret SUPABASE_DB_URL")]).toEqual([1, true]);
    const wrong = apply([], { SUPABASE_DB_URL: `postgresql://nobody@/postgres?host=${sock}&port=${port}` });
    expect([wrong.code, wrong.out.includes("::error title=Database not reached::")]).toEqual([1, true]);
  });

  test("RAISE EXCEPTION (P0001) and NOTICE with -v VERBOSITY=verbose omit custom RAISE text", () => {
    writeFileSync(
      join(migs, "20261208260000_f_raise.sql"),
      "DO $$ BEGIN RAISE NOTICE 'connection of Made Up Child'; RAISE EXCEPTION 'Student Made Up Child has 3 open invoices'; END $$;\n",
    );
    const r = apply();
    expect(r.code).toBe(1);
    expect(r.out).toContain("ERROR: P0001: the update stopped itself (RAISE)");
    expect(r.out).not.toContain("Made Up");
    expect(r.out).not.toContain("invoices");
  });
});
