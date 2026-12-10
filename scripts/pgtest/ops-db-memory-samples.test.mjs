// The database server's memory, kept every half hour: supabase/migrations/20261210140000_ops_db_memory_samples.sql
// (owner, 10 Dec 2026: the Fix it line showed a reading from before a restart, and Supabase's own charts keep one day).
//
// Holds:
//   - it installs, and a second time, and without pg_cron / pg_net / the runner table it only says so;
//   - only the service role adds a reading (the edge function ops-db-memory); an admin, a teacher and anon cannot;
//   - a reading that is not one is refused (nothing, a negative figure, more free than there is);
//   - a reading keeps the figures and when the database last started; the promised figures may be missing;
//   - admins read the readings, teachers and anon read none, nobody writes the table from the app;
//   - readings older than 30 days go when a new one arrives.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const MINE_FILE = process.argv.slice(2).find((f) => f.includes("ops_db_memory_samples"));
if (!MINE_FILE) { console.log("usage: ops-db-memory-samples.test.mjs <ops_db_memory_samples.sql>"); console.log("0 passed, 1 failed"); process.exit(1); }
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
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
  GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
  GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO anon, authenticated;
`;
const ADMIN = "11111111-1111-1111-1111-111111111111";
const TEACHER = "22222222-2222-2222-2222-222222222222";
const MB = 1048576;

const db = new PGlite();
await db.exec(PRELUDE);
await db.exec(`INSERT INTO public.user_roles VALUES ('${ADMIN}', 'admin'), ('${TEACHER}', 'teacher')`);
const MINE = readFileSync(MINE_FILE, "utf8");

console.log("=== install ===");
{
  let a = null, b = null;
  try { await db.exec(MINE); } catch (e) { a = e.message; }
  try { await db.exec(MINE); } catch (e) { b = e.message; }
  ok("installs without pg_cron / pg_net / the runner table, and a second time", a === null && b === null, a ?? b ?? "");
}

// Runs one statement as a role (and a signed-in user); gives the rows, or the refusal's words.
async function as(role, uid, sql) {
  await db.exec(`RESET ROLE; SELECT set_config('test.uid', '${uid ?? ""}', false); SET ROLE ${role};`);
  try { const r = await db.query(sql); return { rows: r.rows, msg: null }; }
  catch (e) { return { rows: [], msg: e.message }; }
  finally { await db.exec("RESET ROLE"); }
}
const NOTE = (a, b, c, d, e = "NULL", f = "NULL") => `SELECT public.ops_db_memory_note(${a}, ${b}, ${c}, ${d}, ${e}, ${f})`;
const GOOD = NOTE(406 * MB, 110 * MB, 1024 * MB, 571 * MB, 1242 * MB, 1227 * MB);

console.log("=== who adds a reading ===");
refused("an admin's session cannot add one", (await as("authenticated", ADMIN, GOOD)).msg, /permission denied/);
refused("a teacher's session cannot add one", (await as("authenticated", TEACHER, GOOD)).msg, /permission denied/);
refused("anon cannot add one", (await as("anon", null, GOOD)).msg, /permission denied/);
ok("the service role (the edge function) adds one", (await as("service_role", null, GOOD)).msg === null);

console.log("=== what a reading is ===");
refused("nothing is refused", (await as("service_role", null, NOTE("NULL", "NULL", "NULL", "NULL"))).msg, /Not a memory reading/);
refused("a negative figure is refused", (await as("service_role", null, NOTE(406 * MB, -1, 1024 * MB, 500 * MB))).msg, /Not a memory reading/);
refused("more free borrowed disk than there is, is refused", (await as("service_role", null, NOTE(406 * MB, 100 * MB, 1024 * MB, 2048 * MB))).msg, /Not a memory reading/);
ok("the promised figures may be missing", (await as("service_role", null, NOTE(406 * MB, 120 * MB, 1024 * MB, 700 * MB))).msg === null);
{
  const r = await db.query(`SELECT mem_total, mem_available, swap_total, swap_free, committed, commit_limit,
      db_started_at IS NOT NULL AND db_started_at <= now() AS started, at <= now() AS at_ok
    FROM public.ops_db_memory_samples ORDER BY at`);
  ok("two readings are kept", r.rows.length === 2, `${r.rows.length} rows`);
  const a = r.rows[0], b = r.rows[1];
  ok("the first keeps every figure and when the database started",
    Number(a.mem_total) === 406 * MB && Number(a.mem_available) === 110 * MB && Number(a.swap_total) === 1024 * MB &&
    Number(a.swap_free) === 571 * MB && Number(a.committed) === 1242 * MB && Number(a.commit_limit) === 1227 * MB && a.started && a.at_ok,
    JSON.stringify(a));
  ok("the second has no promised figures", b.committed === null && b.commit_limit === null && Number(b.swap_free) === 700 * MB, JSON.stringify(b));
}

console.log("=== who reads ===");
ok("an admin reads the readings", (await as("authenticated", ADMIN, "SELECT at FROM public.ops_db_memory_samples")).rows.length === 2);
ok("a teacher reads none", (await as("authenticated", TEACHER, "SELECT at FROM public.ops_db_memory_samples")).rows.length === 0);
refused("anon cannot read the table", (await as("anon", null, "SELECT at FROM public.ops_db_memory_samples")).msg, /permission denied/);
refused("an admin cannot write the table directly",
  (await as("authenticated", ADMIN, `INSERT INTO public.ops_db_memory_samples (mem_total, mem_available, swap_total, swap_free) VALUES (1, 1, 1, 1)`)).msg, /permission denied/);
refused("an admin cannot delete readings",
  (await as("authenticated", ADMIN, "DELETE FROM public.ops_db_memory_samples")).msg, /permission denied/);

console.log("=== 30 days ===");
await db.exec(`INSERT INTO public.ops_db_memory_samples (at, mem_total, mem_available, swap_total, swap_free)
  VALUES (now() - interval '31 days', 1, 1, 1, 1), (now() - interval '29 days', 2, 2, 2, 2)`);
await as("service_role", null, GOOD);
{
  const r = await db.query("SELECT count(*)::int AS n, count(*) FILTER (WHERE at < now() - interval '30 days')::int AS old FROM public.ops_db_memory_samples");
  ok("a new reading drops those older than 30 days and keeps the rest", r.rows[0].n === 4 && r.rows[0].old === 0, JSON.stringify(r.rows[0]));
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
