// Closing a month again: replace_finance_snapshots (supabase/migrations/20261231180000_payments_in_one_step.sql).
// Holds: a first close saves version 1; a second without a reason skips; with a reason the old figures are superseded
// and version 2 saved; when one child's row fails, NO child is left without active figures (it was two separate
// writes); service_role only, for an admin; the edge function writes only through it.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const MIGS = process.argv.slice(2);
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${!c && x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want), `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const ADMIN = U(1), TEACHER = U(2), A = U(11), B = U(12), GHOST = U(99);
const db = new PGlite();
await db.exec(`
  CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
  CREATE SCHEMA auth; CREATE TABLE auth.users (id uuid PRIMARY KEY);
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $f$ SELECT NULLIF(current_setting('test.uid', true), '')::uuid $f$;
  GRANT USAGE ON SCHEMA auth, public TO anon, authenticated, service_role;
  CREATE TYPE public.app_role AS ENUM ('admin','teacher');
  CREATE TYPE public.invoice_status AS ENUM ('issued','partial','paid','credit');
  CREATE TABLE public.user_roles (user_id uuid, role public.app_role);
  CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS
    $f$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $f$;
  CREATE TABLE public.students (id uuid PRIMARY KEY, linked_user_id uuid, family_id uuid);
  CREATE TABLE public.families (id uuid PRIMARY KEY, primary_user_id uuid);
  CREATE TABLE public.payments (id uuid PRIMARY KEY, student_id uuid, family_id uuid, created_by uuid, source text);
  INSERT INTO auth.users VALUES ('${ADMIN}'), ('${TEACHER}');
  INSERT INTO public.user_roles VALUES ('${ADMIN}', 'admin'), ('${TEACHER}', 'teacher');
  INSERT INTO public.students VALUES ('${A}'), ('${B}');
`);
for (const f of MIGS) await db.exec(readFileSync(f, "utf8"));
await db.exec(`GRANT ALL ON public.monthly_finance_snapshots TO service_role; GRANT SELECT ON public.user_roles TO service_role;`);

const row = (s, n) => ({ student_id: s, final_payable: n, total_amount: n, session_count: 8, source_payload: { n }, close_reason: null });
async function close(rows, reason = null, actor = ADMIN, role = "service_role") {
  await db.exec(`SET ROLE ${role}`);
  try { return (await db.query(`SELECT public.replace_finance_snapshots('2026-12', $1::jsonb, $2, $3) r`, [JSON.stringify(rows), actor, reason])).rows[0].r; }
  catch (e) { return `${e.code} ${e.message}`; } finally { await db.exec("RESET ROLE"); }
}
const active = async () => (await db.query(`SELECT student_id s, version v, final_payable::int p FROM public.monthly_finance_snapshots WHERE superseded_at IS NULL ORDER BY 1`)).rows.map((r) => [r.s, r.v, r.p]);

eq("a first close", await close([row(A, 100), row(B, 200)]), { skipped: [], inserted: 2, superseded: 0 });
eq("again with no reason: every child skipped", await close([row(A, 1), row(B, 1)]), { skipped: [A, B], inserted: 0, superseded: 0 });
eq("the figures are as they were", await active(), [[A, 1, 100], [B, 1, 200]]);
eq("again with a reason", await close([row(A, 110)], "late mark"), { skipped: [], inserted: 1, superseded: 1 });
eq("version 2 is active", await active(), [[A, 2, 110], [B, 1, 200]]);
const old = (await db.query(`SELECT superseded_by b, supersede_reason r FROM public.monthly_finance_snapshots WHERE superseded_at IS NOT NULL`)).rows;
eq("the old one is kept, with who and why", old, [{ b: ADMIN, r: "late mark" }]);
const broken = await close([row(A, 120), row(GHOST, 5)], "second try");
ok("one row that cannot be saved refuses the whole close", /^23503/.test(String(broken)), String(broken));
eq("and every child keeps their active figures", await active(), [[A, 2, 110], [B, 1, 200]]);
ok("a teacher is refused", /Only an admin/.test(String(await close([row(A, 1)], "x", TEACHER))));
ok("a signed-in browser cannot call it", /^42501/.test(String(await close([row(A, 1)], "x", ADMIN, "authenticated"))));
const src = readFileSync(new URL("../../supabase/functions/snapshot-monthly-finance/index.ts", import.meta.url), "utf8");
ok("the edge function saves through it and writes the table nowhere else", /\.rpc\("replace_finance_snapshots"/.test(src) && !/from\("monthly_finance_snapshots"\)/.test(src));
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
