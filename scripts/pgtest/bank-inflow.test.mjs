// Money in by bank transfer and bills paid short: supabase/migrations/20261208230000_bank_inflow.sql (owner, 8 Dec 2026).
//
// Holds:
//   - it installs, and a second time; anon and non-admins have nothing (no read, no call);
//   - bank_feed_make_key: admin only; the code is shown once and only its SHA-256 is kept; a new code replaces the old;
//   - bank_feed_key is readable by nobody but the service role;
//   - bank_transfers: one row per SePay transaction (the unique key bank-inflow upserts on); admins read, others not;
//   - bank_transfer_recorded: refuses until the payments row with the transfer's id exists (a historical opening
//     balance never counts), then marks it recorded with who paid; a second call says already; family XOR child;
//   - a payment recorded under a transfer's id marks it in the same transaction (bank_transfer__paid, 20261231180000);
//   - bank_transfer_set_aside: not school fees and back; a recorded transfer is never set aside;
//   - bill_gap_answer: admin only; one row per child and month, replaced with the newest amount.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const MIGS = process.argv.slice(2);
const MINE_FILE = MIGS.find((f) => f.includes("bank_inflow"));
if (!MINE_FILE) { console.log("usage: bank-inflow.test.mjs <20261208230000_bank_inflow.sql>"); console.log("0 passed, 1 failed"); process.exit(1); }
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const canon = (v) => JSON.stringify(v, (_, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
const eq = (n, got, want) => ok(n, canon(got) === canon(want), canon(got) === canon(want) ? "" : `got ${canon(got)}, want ${canon(want)}`);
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
  CREATE TYPE public.invoice_status AS ENUM ('issued','partial','paid','credit');
  CREATE TABLE public.payments (id uuid PRIMARY KEY, student_id uuid, family_id uuid, created_by uuid, amount integer, source text NOT NULL DEFAULT 'receipt');
`;
const ADMIN = "11111111-1111-1111-1111-111111111111";
const TEACHER = "22222222-2222-2222-2222-222222222222";
const FAMILY_ID = "55555555-5555-5555-5555-555555555555";
const CHILD = "66666666-6666-6666-6666-666666666666";

const db = new PGlite();
await db.exec(PRELUDE);
await db.exec(`INSERT INTO public.user_roles VALUES ('${ADMIN}', 'admin'), ('${TEACHER}', 'teacher')`);
const MINE = MIGS.map((f) => readFileSync(f, "utf8")).join("\n");
{
  let a = null, b = null;
  try { await db.exec(MINE); } catch (e) { a = e.message; }
  try { await db.exec(MINE); } catch (e) { b = e.message; }
  ok("installs", a === null, a ?? "");
  ok("installs a second time", b === null, b ?? "");
}

const q = async (s, p) => (await db.query(s, p)).rows;
async function as(uid, fn, role = "authenticated") {
  await db.exec("BEGIN");
  await db.query(`SELECT set_config('test.uid', $1, true)`, [uid ?? ""]);
  if (role) await db.exec(`SET LOCAL ROLE ${role}`);
  try { const out = await fn(); await db.exec("COMMIT"); return out; } catch (e) { await db.exec("ROLLBACK"); throw e; }
}
const tryAs = async (uid, s, p, role) => { try { await as(uid, () => db.query(s, p), role); return null; } catch (e) { return e.message; } };
const callAs = async (uid, s, p, role) => (await as(uid, () => db.query(s, p), role)).rows[0];
const rowsAs = async (uid, s, p, role) => (await as(uid, () => db.query(s, p), role)).rows;

console.log("=== the code ===");
{
  refused("a teacher cannot make the code", await tryAs(TEACHER, `SELECT public.bank_feed_make_key()`), /Only an admin/);
  refused("anon cannot call it at all", await tryAs(null, `SELECT public.bank_feed_make_key()`, [], "anon"), /permission denied/);
  const k1 = (await callAs(ADMIN, `SELECT public.bank_feed_make_key() k`)).k;
  ok("the admin gets a code of letters and digits", /^hec[0-9a-f]{64}$/.test(k1), k1);
  const [row] = await q(`SELECT key_hash, made_by FROM public.bank_feed_key`);
  eq("only its SHA-256 is kept, with who made it", [row.key_hash, row.made_by],
    [(await q(`SELECT encode(sha256(convert_to($1, 'UTF8')), 'hex') h`, [k1]))[0].h, ADMIN]);
  refused("an admin cannot read the hash", await tryAs(ADMIN, `SELECT key_hash FROM public.bank_feed_key`), /permission denied/);
  const k2 = (await callAs(ADMIN, `SELECT public.bank_feed_make_key() k`)).k;
  const rows = await q(`SELECT key_hash FROM public.bank_feed_key`);
  ok("a new code replaces the old one (one row, new hash)", rows.length === 1 && k2 !== k1 && rows[0].key_hash !== row.key_hash);
  const s = (await callAs(ADMIN, `SELECT public.bank_feed_status() s`)).s;
  eq("status: connected, nothing yet", [s.connected, s.waiting, s.last_transfer_at], [true, 0, null]);
  refused("a teacher cannot read the status", await tryAs(TEACHER, `SELECT public.bank_feed_status()`), /Only an admin/);
}

console.log("=== transfers ===");
let T;
{
  const ins = `INSERT INTO public.bank_transfers (provider, provider_id, happened_at, amount, content, account_tail)
               VALUES ('sepay', $1, '2026-12-03T03:00:00Z', $2, $3, '6789') ON CONFLICT (provider, provider_id) DO NOTHING RETURNING id`;
  const first = await rowsAs(null, ins, ["9001", 1_800_000, "hoc phi Jessica"], "service_role");
  const again = await rowsAs(null, ins, ["9001", 1_800_000, "hoc phi Jessica"], "service_role");
  eq("SePay sending the same transaction again keeps one row", [first.length, again.length, (await q(`SELECT count(*)::int n FROM public.bank_transfers`))[0].n], [1, 0, 1]);
  T = first[0].id;
  refused("an amount of 0 is refused", await tryAs(null, ins, ["9002", 0, "x"], "service_role"), /check/i);
  refused("more than 4 digits of the account are refused", await tryAs(null,
    `INSERT INTO public.bank_transfers (provider_id, happened_at, amount, account_tail) VALUES ('9003', now(), 5, '123456')`, [], "service_role"), /check/i);
  eq("an admin reads it", (await rowsAs(ADMIN, `SELECT amount::int a, state FROM public.bank_transfers`)).map((r) => [r.a, r.state]), [[1_800_000, "new"]]);
  eq("a teacher reads nothing", (await rowsAs(TEACHER, `SELECT id FROM public.bank_transfers`)).length, 0);
  refused("an admin cannot write it directly", await tryAs(ADMIN, `UPDATE public.bank_transfers SET state = 'recorded'`), /permission denied/);
  eq("status counts it as waiting", (await callAs(ADMIN, `SELECT public.bank_feed_status() s`)).s.waiting, 1);
}

console.log("=== recorded ===");
{
  const rec = (fam, kid, m = "2026-12") => callAs(ADMIN, `SELECT public.bank_transfer_recorded($1, $2, $3, $4) r`, [T, fam, kid, m]);
  refused("family and child both named: refused", await tryAs(ADMIN, `SELECT public.bank_transfer_recorded($1, $2, $3, '2026-12')`, [T, FAMILY_ID, CHILD]), /not both/);
  refused("a bad month: refused", await tryAs(ADMIN, `SELECT public.bank_transfer_recorded($1, $2, NULL, '2026-13')`, [T, FAMILY_ID]), /YYYY-MM/);
  eq("no payment with the transfer's id yet: not recorded", (await rec(FAMILY_ID, null)).r, { ok: false, reason: "no_payment" });
  await q(`INSERT INTO public.payments (id, source) VALUES ($1, 'historical')`, [T]);
  eq("an opening balance with that id does not count", (await rec(FAMILY_ID, null)).r, { ok: false, reason: "no_payment" });
  await q(`UPDATE public.payments SET source = 'receipt' WHERE id = $1`, [T]);
  refused("a teacher cannot mark it", await tryAs(TEACHER, `SELECT public.bank_transfer_recorded($1, $2, NULL, '2026-12')`, [T, FAMILY_ID]), /Only an admin/);
  eq("the payment exists: recorded", (await rec(FAMILY_ID, null)).r, { ok: true });
  const [row] = await q(`SELECT state, paid_family_id, paid_student_id, paid_month, decided_by FROM public.bank_transfers WHERE id = $1`, [T]);
  eq("with who paid, the month and who pressed", row, { state: "recorded", paid_family_id: FAMILY_ID, paid_student_id: null, paid_month: "2026-12", decided_by: ADMIN });
  eq("pressed again: already", (await rec(FAMILY_ID, null)).r, { ok: true, already: true });
  eq("not found", (await callAs(ADMIN, `SELECT public.bank_transfer_recorded(gen_random_uuid(), NULL, $1, '2026-12') r`, [CHILD])).r, { ok: false, reason: "not_found" });
  eq("a recorded transfer is never set aside", (await callAs(ADMIN, `SELECT public.bank_transfer_set_aside($1, true) r`, [T])).r, { ok: false, reason: "recorded" });
}

console.log("=== the payment marks its transfer ===");
{
  const add = async (n) => (await rowsAs(null, `INSERT INTO public.bank_transfers (provider_id, happened_at, amount) VALUES ($1, now(), 5000) RETURNING id`, [n], "service_role"))[0].id;
  const look = async (id) => (await q(`SELECT state, paid_family_id f, paid_student_id s, paid_month m, decided_by d FROM public.bank_transfers WHERE id = $1`, [id]))[0];
  const pay = (id, fam, src = "receipt") => rowsAs(null, `INSERT INTO public.payments (id, student_id, family_id, created_by, amount, source) VALUES ($1, $2, $3, $4, 5000, $5) RETURNING id`, [id, CHILD, fam, ADMIN, src], null);
  const A = await add("9201");
  await pay(A, FAMILY_ID);
  eq("a family's payment: recorded at once, with no second call", await look(A), { state: "recorded", f: FAMILY_ID, s: null, m: null, d: ADMIN });
  eq("the screen's own call still answers", (await callAs(ADMIN, `SELECT public.bank_transfer_recorded($1, $2, NULL, '2026-12') r`, [A, FAMILY_ID])).r, { ok: true, already: true });
  eq("and fills in the month", (await look(A)).m, "2026-12");
  const B = await add("9202");
  await pay(B, null);
  eq("a child with no family", await look(B), { state: "recorded", f: null, s: CHILD, m: null, d: ADMIN });
  const C = await add("9203");
  await pay(C, FAMILY_ID, "historical");
  eq("an opening balance marks nothing", (await look(C)).state, "new");
  const D = await add("9204");
  await db.exec("BEGIN"); await db.query(`INSERT INTO public.payments (id, student_id) VALUES ($1, $2)`, [D, CHILD]); await db.exec("ROLLBACK");
  eq("a payment that is undone leaves the transfer waiting", (await look(D)).state, "new");
}

console.log("=== set aside ===");
{
  const [{ id }] = await rowsAs(null, `INSERT INTO public.bank_transfers (provider_id, happened_at, amount, content) VALUES ('9100', now(), 50000, 'tien dien') RETURNING id`, [], "service_role");
  eq("not school fees", (await callAs(ADMIN, `SELECT public.bank_transfer_set_aside($1, true) r`, [id])).r, { ok: true });
  eq("its state", (await q(`SELECT state FROM public.bank_transfers WHERE id = $1`, [id]))[0].state, "not_tuition");
  eq("and back", (await callAs(ADMIN, `SELECT public.bank_transfer_set_aside($1, false) r`, [id])).r, { ok: true });
  eq("waiting again", (await q(`SELECT state FROM public.bank_transfers WHERE id = $1`, [id]))[0].state, "new");
  refused("a teacher cannot", await tryAs(TEACHER, `SELECT public.bank_transfer_set_aside($1, true)`, [id]), /Only an admin/);
}

console.log("=== bills paid short ===");
{
  eq("they still owe it", (await callAs(ADMIN, `SELECT public.bill_gap_answer($1, '2026-12', 200000) r`, [CHILD])).r, { ok: true });
  await callAs(ADMIN, `SELECT public.bill_gap_answer($1, '2026-12', 150000) r`, [CHILD]);
  eq("one row per child and month, the newest amount", (await rowsAs(ADMIN, `SELECT gap::int g, answer FROM public.bill_gap_answers`)).map((r) => [r.g, r.answer]), [[150000, "still_owes"]]);
  refused("0 is refused", await tryAs(ADMIN, `SELECT public.bill_gap_answer($1, '2026-12', 0)`, [CHILD]), /above 0/);
  refused("a teacher cannot", await tryAs(TEACHER, `SELECT public.bill_gap_answer($1, '2026-12', 5)`, [CHILD]), /Only an admin/);
  eq("a teacher reads none", (await rowsAs(TEACHER, `SELECT * FROM public.bill_gap_answers`)).length, 0);
  refused("anon cannot call it", await tryAs(null, `SELECT public.bill_gap_answer($1, '2026-12', 5)`, [CHILD], "anon"), /permission denied/);
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
