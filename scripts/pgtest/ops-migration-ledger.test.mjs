// Database updates applied on merge: supabase/migrations/20261208200000_ops_migration_ledger.sql, the record of which
// migration files are in (scripts/ci/apply-migrations.mjs writes it; the whole applier is tested against a real
// Postgres in scripts/applyMigrations.test.ts).
//
// Holds:
//   - it installs, and a second time without doubling anything;
//   - the catch-up: every file it lists is recorded "catch-up"; of the three merged files that may not be pasted yet,
//     each is recorded only when what it makes is there;
//   - admins read the record; teachers, families and anon read nothing; nobody but the owner (the deploy) writes;
//   - the columns refuse an odd file name, hash, kind or link.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const MIGS = process.argv.slice(2);
const MINE_FILE = MIGS.find((f) => f.includes("ops_migration_ledger"));
if (!MINE_FILE) { console.log("usage: ops-migration-ledger.test.mjs <20261208200000_ops_migration_ledger.sql>"); console.log("0 passed, 1 failed"); process.exit(1); }
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want), JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
const refused = (n, msg, re) => ok(n, msg !== null && re.test(msg), msg === null ? "it was allowed" : msg);

const PRELUDE = `
  CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
  CREATE SCHEMA auth;
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
    $f$ SELECT NULLIF(current_setting('test.uid', true), '')::uuid $f$;
  GRANT USAGE ON SCHEMA auth TO anon, authenticated;
  CREATE TYPE public.app_role AS ENUM ('admin','teacher','family','student');
  CREATE TABLE public.user_roles (user_id uuid NOT NULL, role public.app_role NOT NULL, UNIQUE (user_id, role));
  CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
    $f$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $f$;
  GRANT USAGE ON SCHEMA public TO anon, authenticated;
  GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO anon, authenticated;
`;
const ADMIN = "11111111-1111-1111-1111-111111111111";
const TEACHER = "22222222-2222-2222-2222-222222222222";
const FAMILY = "44444444-4444-4444-4444-444444444444";

const MINE = readFileSync(MINE_FILE, "utf8");
const LISTED = [...MINE.matchAll(/'([0-9]{14}_[A-Za-z0-9_.-]+\.sql)'/g)].map((m) => m[1]);
const COND = ["20261208160000_ops_server_checkin.sql", "20261208180000_ops_schema_check.sql", "20261208190000_ops_device_checkin.sql"];
const SEED = LISTED.filter((f) => !COND.includes(f));

async function fresh(extra = "") {
  const db = new PGlite();
  await db.exec(PRELUDE);
  await db.exec(`INSERT INTO public.user_roles VALUES ('${ADMIN}','admin'),('${TEACHER}','teacher'),('${FAMILY}','family')`);
  if (extra) await db.exec(extra);
  return db;
}
const rows = async (db, s, p) => (await db.query(s, p)).rows;

console.log("=== install, and the catch-up when none of the three is pasted ===");
const db = await fresh();
{
  let first = null, again = null;
  try { await db.exec(MINE); } catch (e) { first = e.message; }
  try { await db.exec(MINE); } catch (e) { again = e.message; }
  ok("installs", first === null, first ?? "");
  ok("and a second time", again === null, again ?? "");
}
const all = await rows(db, `SELECT file, how, sha256, run_url FROM public.ops_migration_ledger ORDER BY file`);
eq("every listed file is recorded once, as catch-up, and nothing else", [all.length, all.every((r) => r.how === "catch-up" && r.sha256 === null && r.run_url === null)], [SEED.length, true]);
ok("more than 370 files in the catch-up", SEED.length > 370, String(SEED.length));
eq("none of the three merged-but-maybe-not-pasted files is recorded", all.filter((r) => COND.includes(r.file)).length, 0);

console.log("=== the three, each in only when what it makes is there ===");
{
  const pasted = await fresh(`
    CREATE FUNCTION public.ops_server_checkin() RETURNS void LANGUAGE sql AS 'SELECT 1';
    CREATE FUNCTION public.ops_lark_hand_to_server() RETURNS void LANGUAGE sql AS 'SELECT 1';
    CREATE FUNCTION public.ops_schema_check() RETURNS void LANGUAGE sql AS 'SELECT 1';
    CREATE TABLE public.ops_device_checkins (device text);`);
  await pasted.exec(MINE);
  const got = (await rows(pasted, `SELECT file FROM public.ops_migration_ledger WHERE file = ANY($1) ORDER BY file`, [COND])).map((r) => r.file);
  eq("160000 and 180000 in; 190000 not (its function is missing)", got, [COND[0], COND[1]]);
  const half = await fresh(`CREATE FUNCTION public.ops_server_checkin() RETURNS void LANGUAGE sql AS 'SELECT 1';`);
  await half.exec(MINE);
  eq("160000 half there (one of its two functions) is not in", (await rows(half, `SELECT count(*)::int n FROM public.ops_migration_ledger WHERE file = $1`, [COND[0]]))[0].n, 0);
}

console.log("=== who reads and writes ===");
async function as(uid, fn, role = "authenticated") {
  await db.exec("BEGIN");
  await db.query(`SELECT set_config('test.uid', $1, true)`, [uid ?? ""]);
  if (role) await db.exec(`SET LOCAL ROLE ${role}`);
  try { const out = await fn(); await db.exec("COMMIT"); return out; } catch (e) { await db.exec("ROLLBACK"); throw e; }
}
const tryAs = async (uid, s, p, role) => { try { await as(uid, () => db.query(s, p), role); return null; } catch (e) { return e.message; } };
const countAs = async (uid, role) => (await as(uid, () => db.query(`SELECT count(*)::int n FROM public.ops_migration_ledger`), role)).rows[0].n;
eq("an admin reads every row", await countAs(ADMIN), SEED.length);
eq("a teacher reads none", await countAs(TEACHER), 0);
eq("a family account reads none", await countAs(FAMILY), 0);
refused("anon cannot read it", await tryAs(null, `SELECT * FROM public.ops_migration_ledger`, [], "anon"), /permission denied/);
refused("an admin cannot write it", await tryAs(ADMIN, `INSERT INTO public.ops_migration_ledger (file, how) VALUES ('20991231000000_x.sql', 'deploy')`, []), /permission denied/);
refused("or remove a row", await tryAs(ADMIN, `DELETE FROM public.ops_migration_ledger`, []), /permission denied/);

console.log("=== the columns ===");
const bad = async (cols, vals) => { try { await db.query(`INSERT INTO public.ops_migration_ledger (${cols}) VALUES (${vals})`); return null; } catch (e) { return e.message; } };
refused("an odd file name", await bad("file, how", `'x''; drop table y;--.sql', 'deploy'`), /check constraint/);
refused("a hash that is not one", await bad("file, how, sha256", `'20991231000000_x.sql', 'deploy', 'abc'`), /check constraint/);
refused("an unknown kind", await bad("file, how", `'20991231000000_x.sql', 'pasted'`), /check constraint/);
refused("a link that is not a GitHub run", await bad("file, how, run_url", `'20991231000000_x.sql', 'deploy', 'https://evil.example/x'`), /check constraint/);
eq("the deploy's own row is taken", await bad("file, how, sha256, run_url", `'20991231000000_x.sql', 'deploy', '${"a".repeat(64)}', 'https://github.com/o/r/actions/runs/5'`), null);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
