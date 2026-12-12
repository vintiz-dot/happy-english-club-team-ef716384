// Closing a month is one transaction: supabase/migrations/20261212036000_close_month_in_one_step.sql and the
// REAL supabase/functions/snapshot-monthly-finance/index.ts, run against the real table
// (20260507120000_add_monthly_finance_snapshots.sql). Code review H3, 12 Dec 2026.
//
// What went wrong before: the function marked the old closing copies superseded in one call and inserted the
// new ones in a second call, numbering from the ACTIVE copy only. An insert that failed after the supersede
// left the month with no active copy, every retry numbered its copy 1 again and was refused by
// UNIQUE (student_id, month, version): the month could never be closed again.
//
// Holds:
//   - it installs, and a second time; only the service role may call close_month_snapshots;
//   - the function: 401 without a session, 403 for a teacher; a first close, a close again without a reason
//     (skipped), a re-close with a reason (old copy superseded with when / who / why, new copy version 2);
//   - a save that fails part-way changes NOTHING: the old copy is still the active one, and trying again works;
//   - a month ALREADY left with only superseded copies closes again (version = highest + 1), where the old
//     numbering (1 again) is refused by the table;
//   - a student the calculator failed for is answered under `failed`, the others are saved;
//   - the SQL function alone: a bad month, a student twice, a student who does not exist - refused, nothing written;
//   - the edge function no longer writes monthly_finance_snapshots itself: it calls the one SQL function.
import { PGlite } from "@electric-sql/pglite";
import { build } from "esbuild";
import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "..", "..");
const MIGS = process.argv.slice(2);
const TABLE_FILE = MIGS.find((f) => f.includes("add_monthly_finance_snapshots"));
const MINE_FILE = MIGS.find((f) => f.includes("close_month_in_one_step"));
if (!TABLE_FILE || !MINE_FILE) {
  console.log("usage: close-month-one-step.test.mjs <20260507120000_add_monthly_finance_snapshots.sql> <20261212036000_close_month_in_one_step.sql>");
  console.log("0 passed, 1 failed");
  process.exit(1);
}
const FN_ENTRY = "supabase/functions/snapshot-monthly-finance/index.ts";
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x && !c ? " :: " + (typeof x === "string" ? x : JSON.stringify(x)).slice(0, 900) : ""}`); c ? pass++ : fail++; };
const canon = (v) => JSON.stringify(v, (_, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
const eq = (n, got, want) => ok(n, canon(got) === canon(want), `got ${canon(got)}, want ${canon(want)}`);

const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const ADMIN = U(1), TEACHER = U(2), S1 = U(11), S2 = U(12), S3 = U(13), S4 = U(14), NOBODY = U(99);

const PRELUDE = `
  CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
  CREATE SCHEMA auth;
  CREATE TABLE auth.users (id uuid PRIMARY KEY);
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
    $f$ SELECT NULLIF(current_setting('test.uid', true), '')::uuid $f$;
  GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
  CREATE TYPE public.app_role AS ENUM ('admin','teacher','family','student');
  CREATE TABLE public.user_roles (user_id uuid NOT NULL, role public.app_role NOT NULL, UNIQUE (user_id, role));
  CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
    $f$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $f$;
  CREATE TABLE public.families (id uuid PRIMARY KEY, primary_user_id uuid);
  CREATE TABLE public.students (id uuid PRIMARY KEY, full_name text NOT NULL, linked_user_id uuid, family_id uuid);
  GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
  GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO anon, authenticated, service_role;
  INSERT INTO auth.users VALUES ('${ADMIN}'), ('${TEACHER}');
  INSERT INTO public.user_roles VALUES ('${ADMIN}', 'admin'), ('${TEACHER}', 'teacher');
  INSERT INTO public.students (id, full_name) VALUES ('${S1}', 'Test Child One'), ('${S2}', 'Test Child Two'),
    ('${S3}', 'Test Child Three'), ('${S4}', 'Test Child Four');
`;

const db = new PGlite();
await db.exec(PRELUDE);
await db.exec(readFileSync(TABLE_FILE, "utf8"));
// The table's privileges as 20261116092000 leaves them (20260712023825 took the defaults away).
await db.exec(`GRANT SELECT ON public.monthly_finance_snapshots TO authenticated;
               GRANT ALL ON public.monthly_finance_snapshots TO service_role;
               GRANT SELECT ON public.user_roles, public.students TO service_role;`);
// A switch for "the insert fails" (a timeout, a dropped connection): the suite turns it on for one case.
await db.exec(`
  CREATE FUNCTION public.test_insert_fails() RETURNS trigger LANGUAGE plpgsql AS
    $f$ BEGIN RAISE EXCEPTION 'test: the connection dropped during the insert'; END $f$;
  CREATE TRIGGER test_insert_fails BEFORE INSERT ON public.monthly_finance_snapshots
    FOR EACH ROW EXECUTE FUNCTION public.test_insert_fails();
  ALTER TABLE public.monthly_finance_snapshots DISABLE TRIGGER test_insert_fails;
`);
const MINE = readFileSync(MINE_FILE, "utf8");
{
  let a = null, b = null;
  try { await db.exec(MINE); } catch (e) { a = e.message; }
  try { await db.exec(MINE); } catch (e) { b = e.message; }
  ok("the migration installs", a === null, a ?? "");
  ok("  and a second time", b === null, b ?? "");
}

const q = async (s, p) => (await db.query(s, p)).rows;
/** One statement in its own transaction as a role, the way PostgREST runs each request. */
async function as(role, uid, sql, params) {
  await db.exec("BEGIN");
  try {
    await db.query(`SELECT set_config('test.uid', $1, true)`, [uid ?? ""]);
    await db.exec(`SET LOCAL ROLE ${role}`);
    const out = await db.query(sql, params);
    await db.exec("COMMIT");
    return out;
  } catch (e) { await db.exec("ROLLBACK"); throw e; }
}
const tryAs = async (role, uid, sql, params) => { try { await as(role, uid, sql, params); return null; } catch (e) { return e.message; } };

// ------------------------------------------------- the real edge function, on a small stand-in for PostgREST
const jwts = new Map([["jwt-admin", ADMIN], ["jwt-teacher", TEACHER]]);
const calls = { writes: [], rpcs: [] };
const pgErr = (e) => ({ code: e.code, message: e.message, details: e.detail ?? null });
function fakeClient() {
  const val = (v) => (v !== null && typeof v === "object" ? JSON.stringify(v) : v);
  const from = (table) => {
    const s = { op: "select", cols: "*", values: null, filters: [], ret: false };
    const where = (params) => (s.filters.length === 0 ? "" : " WHERE " + s.filters.map((f) => {
      if (f.op === "is") return `${f.c} IS NULL`;
      params.push(f.v);
      return f.op === "in" ? `${f.c}::text = ANY($${params.length}::text[])` : `${f.c} = $${params.length}`;
    }).join(" AND "));
    const exec = async () => {
      const params = [];
      let sql;
      if (s.op === "select") {
        sql = `SELECT to_jsonb(t) j FROM (SELECT ${s.cols} FROM public.${table}${where(params)}) t`;
      } else if (s.op === "update") {
        const ks = Object.keys(s.values).filter((k) => s.values[k] !== undefined);
        const sets = ks.map((k) => { params.push(val(s.values[k])); return `${k} = $${params.length}`; });
        sql = `UPDATE public.${table} t SET ${sets.join(", ")}${where(params)} RETURNING to_jsonb(t) j`;
      } else {
        const rows = Array.isArray(s.values) ? s.values : [s.values];
        const ks = [...new Set(rows.flatMap((r) => Object.keys(r).filter((k) => r[k] !== undefined)))];
        const tuples = rows.map((r) => `(${ks.map((k) => { params.push(r[k] === undefined ? null : val(r[k])); return `$${params.length}`; }).join(", ")})`);
        sql = `INSERT INTO public.${table} AS t (${ks.join(", ")}) VALUES ${tuples.join(", ")} RETURNING to_jsonb(t) j`;
      }
      if (s.op !== "select") calls.writes.push({ table, op: s.op });
      try {
        const rows = (await as("service_role", null, sql, params)).rows.map((r) => r.j);
        return { data: s.op === "select" || s.ret ? rows : null, error: null };
      } catch (e) { return { data: null, error: pgErr(e) }; }
    };
    const b = {
      select(cols = "*") { if (s.op !== "select") s.ret = true; else s.cols = cols.replace(/\s+/g, " "); return b; },
      update(v) { s.op = "update"; s.values = v; return b; },
      insert(v) { s.op = "insert"; s.values = v; return b; },
      eq(c, v) { s.filters.push({ op: "eq", c, v }); return b; },
      in(c, v) { s.filters.push({ op: "in", c, v }); return b; },
      is(c) { s.filters.push({ op: "is", c }); return b; },
      then(res, rej) { return exec().then(res, rej); },
    };
    return b;
  };
  return {
    from,
    auth: {
      getUser: async (token) => (jwts.has(token)
        ? { data: { user: { id: jwts.get(token) } }, error: null }
        : { data: { user: null }, error: { message: "invalid token" } }),
    },
    rpc: async (name, params = {}) => {
      calls.rpcs.push({ name, params });
      const keys = Object.keys(params).filter((k) => params[k] !== undefined);
      const sql = `SELECT public.${name}(${keys.map((k, i) => `${k} => $${i + 1}`).join(", ")}) r`;
      try { return { data: (await as("service_role", null, sql, keys.map((k) => val(params[k])))).rows[0].r, error: null }; }
      catch (e) { return { data: null, error: pgErr(e) }; }
    },
  };
}
globalThis.__hecCloseMonthClient = () => fakeClient();
let handler = null;
const env = { SUPABASE_URL: "https://example.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "service-role-key" };
globalThis.Deno = { serve: (h) => { handler = h; }, env: { get: (k) => env[k] } };
{
  const out = await build({
    entryPoints: [resolve(repo, FN_ENTRY)],
    bundle: true, format: "esm", platform: "neutral", write: false, logLevel: "silent",
    plugins: [{
      name: "remote-imports",
      setup(b) {
        b.onResolve({ filter: /^https?:\/\// }, (args) => ({ path: args.path, namespace: "remote" }));
        b.onLoad({ filter: /.*/, namespace: "remote" }, (args) => (args.path.includes("zod")
          ? { contents: 'export { z } from "zod";', loader: "js", resolveDir: repo }
          : { contents: "export const createClient = (...args) => globalThis.__hecCloseMonthClient(...args);", loader: "js" }));
      },
    }],
  });
  const p = resolve(tmpdir(), `hec-money-h3-close-month-fn.${process.pid}.mjs`);
  writeFileSync(p, out.outputFiles[0].text);
  await import(pathToFileURL(p).href);
}
const quiet = async (fn) => { const e = console.error; console.error = () => {}; try { return await fn(); } finally { console.error = e; } };
async function close(token, body) {
  const headers = { "content-type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await quiet(() => handler(new Request("http://localhost/fn", { method: "POST", headers, body: JSON.stringify(body) })));
  let json = null;
  try { json = await res.json(); } catch { /* empty */ }
  return { status: res.status, body: json };
}
/** One element of calculate-tuition-bulk's answer. */
const bulk = (studentId, total, paid, more = {}) => ({
  studentId, baseAmount: total + 100_000, totalDiscount: 100_000, totalAmount: total, sessionCount: 8,
  payments: { monthPayments: paid, priorPayments: 0, cumulativePaidAmount: paid },
  carry: { carryInCredit: 0, carryInDebt: 50_000, carryOutCredit: 0, carryOutDebt: total + 50_000 - paid },
  ...more,
});
const copies = (month, student) => q(
  `SELECT version AS v, superseded_at IS NULL AS active, final_payable::int AS payable, total_amount::int AS total,
          recorded_payment::int AS paid, closed_by, close_reason, superseded_by, supersede_reason
     FROM public.monthly_finance_snapshots WHERE month = $1 AND student_id = $2 ORDER BY version`, [month, student]);
const shape = (rows) => rows.map((r) => [r.v, r.active]);

console.log("\n=== who may close a month ===");
{
  eq("no session: 401, nothing written", [(await close(null, { month: "2026-09", results: [bulk(S1, 1_400_000, 0)] })).status,
    (await q(`SELECT count(*)::int n FROM public.monthly_finance_snapshots`))[0].n], [401, 0]);
  eq("a teacher: 403, nothing written", [(await close("jwt-teacher", { month: "2026-09", results: [bulk(S1, 1_400_000, 0)] })).status,
    (await q(`SELECT count(*)::int n FROM public.monthly_finance_snapshots`))[0].n], [403, 0]);
  const args = `'2026-09', '[]'::jsonb, '${ADMIN}'::uuid`;
  ok("a signed-in admin cannot call close_month_snapshots directly", /permission denied/.test(await tryAs("authenticated", ADMIN, `SELECT public.close_month_snapshots(${args})`) ?? ""));
  ok("anon cannot call it", /permission denied/.test(await tryAs("anon", null, `SELECT public.close_month_snapshots(${args})`) ?? ""));
  eq("the service role can (an empty list writes nothing)", (await as("service_role", null, `SELECT public.close_month_snapshots(${args}) r`)).rows[0].r,
    { inserted: 0, skipped: [], superseded: 0 });
}

console.log("\n=== a first close, a close again, a re-close with a reason ===");
{
  const first = await close("jwt-admin", { month: "2026-09", results: [bulk(S1, 1_400_000, 1_450_000), bulk(S2, 1_200_000, 0)], closeReason: "September is done" });
  eq("the first close saves a copy for both children", [first.status, first.body?.insertedCount, first.body?.supersededCount, first.body?.skippedCount, first.body?.failedCount], [200, 2, 0, 0, 0]);
  const c1 = await copies("2026-09", S1);
  eq("  version 1, active, the figures as the calculator sent them (payable = total + debt brought in)",
    c1.map((r) => [r.v, r.active, r.payable, r.total, r.paid, r.closed_by, r.close_reason]), [[1, true, 1_450_000, 1_400_000, 1_450_000, ADMIN, "September is done"]]);
  eq("  the calculator's whole answer is kept with it", (await q(`SELECT source_payload->>'studentId' s, (source_payload->'carry'->>'carryInDebt')::int d
     FROM public.monthly_finance_snapshots WHERE student_id = $1 AND month = '2026-09'`, [S1]))[0], { s: S1, d: 50_000 });

  const again = await close("jwt-admin", { month: "2026-09", results: [bulk(S1, 1_500_000, 1_450_000), bulk(S2, 1_200_000, 0), bulk(S3, 900_000, 0)] });
  eq("closing again without a reason: the two closed children are skipped and named, the new one is saved",
    [again.status, again.body?.insertedCount, again.body?.supersededCount, again.body?.skippedCount, [...(again.body?.skipped ?? [])].sort()], [200, 1, 0, 2, [S1, S2]]);
  eq("  the closed copy is untouched", (await copies("2026-09", S1)).map((r) => [r.v, r.active, r.total]), [[1, true, 1_400_000]]);

  const re = await close("jwt-admin", { month: "2026-09", results: [bulk(S1, 1_500_000, 1_450_000), bulk(S2, 1_200_000, 0)], supersedeReason: "A lesson was cancelled late" });
  eq("closing again WITH a reason replaces both", [re.status, re.body?.insertedCount, re.body?.supersededCount, re.body?.skippedCount], [200, 2, 2, 0]);
  const c2 = await copies("2026-09", S1);
  eq("  the old copy is superseded (by whom, why), the new one is version 2 and the only active one",
    c2.map((r) => [r.v, r.active, r.total, r.superseded_by, r.supersede_reason]),
    [[1, false, 1_400_000, ADMIN, "A lesson was cancelled late"], [2, true, 1_500_000, null, null]]);
  ok("  the superseded copy says when", (await q(`SELECT superseded_at FROM public.monthly_finance_snapshots WHERE student_id = $1 AND month = '2026-09' AND version = 1`, [S1]))[0].superseded_at !== null);
}

console.log("\n=== a save that fails part-way changes nothing (H3) ===");
{
  await db.exec(`ALTER TABLE public.monthly_finance_snapshots ENABLE TRIGGER test_insert_fails`);
  const broken = await close("jwt-admin", { month: "2026-09", results: [bulk(S1, 1_600_000, 1_450_000), bulk(S2, 1_250_000, 0)], supersedeReason: "Closing again" });
  await db.exec(`ALTER TABLE public.monthly_finance_snapshots DISABLE TRIGGER test_insert_fails`);
  eq("the insert fails: the function answers an error", [broken.status, typeof broken.body?.error], [400, "string"]);
  eq("  the copies that were active are STILL active: nothing was superseded",
    [shape(await copies("2026-09", S1)), shape(await copies("2026-09", S2))], [[[1, false], [2, true]], [[1, false], [2, true]]]);
  eq("  every child of the month still has exactly one active copy",
    (await q(`SELECT count(*)::int n FROM public.monthly_finance_snapshots WHERE month = '2026-09' AND superseded_at IS NULL`))[0].n, 3);
  const retry = await close("jwt-admin", { month: "2026-09", results: [bulk(S1, 1_600_000, 1_450_000), bulk(S2, 1_250_000, 0)], supersedeReason: "Closing again" });
  eq("trying again closes the month", [retry.status, retry.body?.insertedCount, retry.body?.supersededCount], [200, 2, 2]);
  eq("  version 3 is the active copy", (await copies("2026-09", S1)).map((r) => [r.v, r.active, r.total]),
    [[1, false, 1_400_000], [2, false, 1_500_000], [3, true, 1_600_000]]);
}

console.log("\n=== a month the old two-step write already left with no active copy closes again ===");
{
  // What the old function left behind when its insert failed after its supersede: version 1, superseded, nothing active.
  await db.exec(`INSERT INTO public.monthly_finance_snapshots (student_id, month, version, final_payable, source_payload, closed_by, superseded_at, superseded_by, supersede_reason)
                 VALUES ('${S4}', '2026-10', 1, 900000, '{}'::jsonb, '${ADMIN}', now(), '${ADMIN}', 'Closing again'),
                        ('${S3}', '2026-10', 1, 800000, '{}'::jsonb, '${ADMIN}', now(), '${ADMIN}', 'Closing again')`);
  const oldNumbering = await tryAs("service_role", null,
    `INSERT INTO public.monthly_finance_snapshots (student_id, month, version, final_payable, source_payload) VALUES ($1, '2026-10', 1, 900000, '{}'::jsonb)`, [S4]);
  ok("the old numbering (active copy's version + 1 = 1 again) is refused by the table: that is why it was stuck",
    /duplicate key|unique/i.test(oldNumbering ?? ""), oldNumbering ?? "it was allowed");
  // The dialog sees no closing copy for the month, so it sends a plain close (no reason).
  const res = await close("jwt-admin", { month: "2026-10", results: [bulk(S4, 950_000, 0), bulk(S3, 800_000, 0)] });
  eq("a plain close saves both children", [res.status, res.body?.insertedCount, res.body?.supersededCount, res.body?.skippedCount, res.body?.error ?? null], [200, 2, 0, 0, null]);
  eq("  the new copy takes the next number and is the active one", (await copies("2026-10", S4)).map((r) => [r.v, r.active, r.total]),
    [[1, false, 0], [2, true, 950_000]]);
  eq("  the month reads as closed again (an active copy exists)",
    (await q(`SELECT count(*)::int n FROM public.monthly_finance_snapshots WHERE month = '2026-10' AND superseded_at IS NULL`))[0].n, 2);
}

console.log("\n=== a child the calculator failed for ===");
{
  const res = await close("jwt-admin", { month: "2026-11", results: [bulk(S1, 1_400_000, 0), { studentId: S2, error: true }] });
  eq("is answered under failed; the other child is saved", [res.status, res.body?.insertedCount, res.body?.failedCount, res.body?.failed?.[0]?.studentId], [200, 1, 1, S2]);
  eq("  no copy for the failed child", [(await copies("2026-11", S1)).length, (await copies("2026-11", S2)).length], [1, 0]);
}

console.log("\n=== the SQL function alone: all or nothing ===");
{
  const row = (s, total = 1_000_000) => ({ student_id: s, final_payable: total, total_amount: total, source_payload: { studentId: s } });
  const callFn = (month, rows, reason = null) => tryAs("service_role", null,
    `SELECT public.close_month_snapshots($1, $2::jsonb, $3, NULL, $4)`, [month, JSON.stringify(rows), ADMIN, reason]);
  const n = async () => (await q(`SELECT count(*)::int n FROM public.monthly_finance_snapshots`))[0].n;
  const before = await n();
  ok("a bad month is refused", /YYYY-MM/.test(await callFn("2026-13x", [row(S1)]) ?? ""));
  ok("the same child twice is refused", /twice/.test(await callFn("2026-12", [row(S1), row(S1)]) ?? ""));
  ok("a copy that names no child is refused", /names no student/.test(await callFn("2026-12", [{ final_payable: 5 }]) ?? ""));
  ok("not a list is refused", /must be a list/.test(await tryAs("service_role", null, `SELECT public.close_month_snapshots('2026-12', '{}'::jsonb, $1)`, [ADMIN]) ?? ""));
  eq("  nothing was written by any of them", await n(), before);
  // A child who does not exist comes last (ids in order), after S1's active copy has been superseded in the same call.
  const e = await callFn("2026-09", [row(S1, 1_700_000), row(NOBODY)], "Closing again");
  ok("a child who does not exist fails the whole call", /foreign key|violates/i.test(e ?? ""), e ?? "it was allowed");
  eq("  the first child's active copy was put back: still version 3, nothing new", (await copies("2026-09", S1)).map((r) => [r.v, r.active]), [[1, false], [2, false], [3, true]]);
  eq("  a blank reason is no reason: the closed child is skipped",
    (await as("service_role", null, `SELECT public.close_month_snapshots('2026-09', $1::jsonb, $2, NULL, '   ') r`, [JSON.stringify([row(S1)]), ADMIN])).rows[0].r,
    { inserted: 0, skipped: [S1], superseded: 0 });
  eq("  one active copy per child and month, always", (await q(`SELECT count(*)::int n FROM (SELECT student_id, month FROM public.monthly_finance_snapshots
     WHERE superseded_at IS NULL GROUP BY 1, 2 HAVING count(*) > 1) d`))[0].n, 0);
}

console.log("\n=== the edge function writes through the one SQL function ===");
{
  const src = readFileSync(resolve(repo, FN_ENTRY), "utf8");
  ok("snapshot-monthly-finance calls close_month_snapshots", /\.rpc\(\s*["']close_month_snapshots["']/.test(src));
  ok("  and has no insert or update of its own on monthly_finance_snapshots",
    !/\.from\(\s*["']monthly_finance_snapshots["']\s*\)\s*\.(insert|update|upsert|delete)\s*\(/.test(src));
  eq("  every write in this run went through it (no direct table write by the function)",
    [calls.writes.length, [...new Set(calls.rpcs.map((c) => c.name))]], [0, ["close_month_snapshots"]]);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
