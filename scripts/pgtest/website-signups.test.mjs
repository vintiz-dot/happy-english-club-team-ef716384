// Website sign-ups (hanoienglish.com's camp and enquiry forms): anyone may add
// a new row and nothing else; only admins read, follow up and delete; the
// public form is rate-limited overall and per phone number.
//
// Drives supabase/migrations/20261207180000_website_signups.sql against an
// in-process Postgres.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const MIGS = process.argv.slice(2);
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want),
  JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

const PRELUDE = `
  CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
  CREATE SCHEMA IF NOT EXISTS auth;
  CREATE TYPE public.app_role AS ENUM ('admin','teacher','family','student');
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $f$ SELECT NULLIF(current_setting('test.uid', true), '')::uuid $f$;
  CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
    RETURNS boolean LANGUAGE sql STABLE AS $f$ SELECT _user_id IS NOT NULL AND current_setting('test.role', true) = _role::text $f$;
  GRANT USAGE ON SCHEMA auth, public TO anon, authenticated, service_role;
`;
const sql = () => MIGS.map((f) => readFileSync(f, "utf8")).join("\n;\n");
const db = new PGlite();
await db.exec(PRELUDE);
await db.exec(sql());
ok("applies", true);
{
  let again = null;
  try { await db.exec(sql()); } catch (e) { again = e.message; }
  ok("and applies a second time unchanged", again === null, again ?? "");
}

const ADMIN = "99999999-9999-9999-9999-999999999999";
const PARENT = "33333333-3333-3333-3333-333333333333";

async function as(uid, role, dbRole, fn) {
  await db.exec("BEGIN");
  await db.query(`SELECT set_config('test.uid', $1, true), set_config('test.role', $2, true)`, [uid ?? "", role ?? ""]);
  await db.exec(`SET LOCAL ROLE ${dbRole}`);
  try { const out = await fn(); await db.exec("COMMIT"); return out; }
  catch (e) { await db.exec("ROLLBACK"); throw e; }
}
const tryAs = async (...a) => { try { await as(...a); return null; } catch (e) { return e.message; } };
const rows = async (uid, role, dbRole, q, p) => as(uid, role, dbRole, async () => (await db.query(q, p)).rows);
const one = async (q, p) => (await db.query(q, p)).rows[0];
const anonInsert = (cols, vals) => tryAs(null, null, "anon", () => db.query(`INSERT INTO public.website_signups (${cols}) VALUES (${vals})`));

console.log("=== the website sends a camp pre-registration ===");
ok("anon sends one", (await anonInsert(
  `kind, camp_year, parent_name, phone, email, contact_by, children, returning_family, message, lang, page`,
  `'camp', 2027, '  Lan  ', ' 0975 679 889 ', ' Lan@Example.com ', 'zalo',
   '[{"name":"Minh","grade":"3","english":"some"},{"name":"An","grade":"1"}]', true, '  peanut allergy ', 'vi', '/summer-camp.html'`)) === null);
eq("stored trimmed, new, with no staff fields", await one(
  `SELECT parent_name, phone, email, message, status, admin_note, handled_by FROM public.website_signups`),
  { parent_name: "Lan", phone: "0975 679 889", email: "lan@example.com", message: "peanut allergy", status: "new", admin_note: null, handled_by: null });

console.log("=== the homepage enquiry form ===");
ok("anon sends an enquiry with a programme and no camp year", (await anonInsert(
  `kind, phone, program, children`, `'enquiry', '+84 912 345 678', 'IELTS – Sun Class', '[{"name":"Hoa","grade":"9"}]'`)) === null);

console.log("=== what the public cannot do ===");
ok("anon cannot read anything back", (await tryAs(null, null, "anon", () => db.query(`SELECT * FROM public.website_signups`))) !== null);
ok("anon cannot send a row already marked enrolled", (await anonInsert(`kind, camp_year, phone, status`, `'camp', 2027, '0900000001', 'enrolled'`)) !== null);
ok("anon cannot send a staff note", (await anonInsert(`kind, camp_year, phone, admin_note`, `'camp', 2027, '0900000002', 'vip'`)) !== null);
ok("anon cannot update", (await tryAs(null, null, "anon", () => db.query(`UPDATE public.website_signups SET status = 'closed'`))) !== null);
ok("a camp sign-up needs its year", (await anonInsert(`kind, phone`, `'camp', '0900000003'`)) !== null);
ok("a phone with letters is refused", (await anonInsert(`kind, camp_year, phone`, `'camp', 2027, 'call me'`)) !== null);
ok("a bad email is refused", (await anonInsert(`kind, camp_year, phone, email`, `'camp', 2027, '0900000004', 'not-an-email'`)) !== null);
ok("five children is refused", (await anonInsert(`kind, camp_year, phone, children`,
  `'camp', 2027, '0900000005', '[{},{},{},{},{}]'`)) !== null);
ok("children must be a list", (await anonInsert(`kind, camp_year, phone, children`, `'camp', 2027, '0900000006', '{"name":"x"}'`)) !== null);
ok("an unknown way to be contacted is refused", (await anonInsert(`kind, camp_year, phone, contact_by`, `'camp', 2027, '0900000007', 'fax'`)) !== null);

console.log("=== a signed-in parent is no admin ===");
eq("a parent reads nothing", (await rows(PARENT, "family", "authenticated", `SELECT id FROM public.website_signups`)).length, 0);
await as(PARENT, "family", "authenticated", () => db.query(`UPDATE public.website_signups SET status = 'closed'`));
eq("and changes nothing", (await one(`SELECT count(*)::int AS n FROM public.website_signups WHERE status = 'closed'`)).n, 0);

console.log("=== the admin follows up ===");
eq("an admin reads both", (await rows(ADMIN, "admin", "authenticated", `SELECT kind FROM public.website_signups ORDER BY kind`)).map((r) => r.kind), ["camp", "enquiry"]);
ok("an admin marks one contacted with a note", (await tryAs(ADMIN, "admin", "authenticated", () => db.query(
  `UPDATE public.website_signups SET status = 'contacted', admin_note = 'Zalo sent', handled_by = $1, handled_at = now() WHERE kind = 'camp'`, [ADMIN]))) === null);
eq("saved", await one(`SELECT status, admin_note FROM public.website_signups WHERE kind = 'camp'`), { status: "contacted", admin_note: "Zalo sent" });
ok("an unknown status is refused", (await tryAs(ADMIN, "admin", "authenticated", () => db.query(`UPDATE public.website_signups SET status = 'maybe'`))) !== null);
ok("an admin deletes one", (await tryAs(ADMIN, "admin", "authenticated", () => db.query(`DELETE FROM public.website_signups WHERE kind = 'enquiry'`))) === null);

console.log("=== the brakes ===");
for (let i = 0; i < 5; i++) await anonInsert(`kind, camp_year, phone`, `'camp', 2027, '0911-222-333'`);
const sixth = await anonInsert(`kind, camp_year, phone`, `'camp', 2027, '0911 222 333'`);
ok("a sixth sign-up from one number in an hour is refused, however it is spaced", /this number/.test(sixth ?? ""), sixth ?? "");
let refused = null;
for (let i = 0; i < 45 && !refused; i++) refused = await anonInsert(`kind, camp_year, phone`, `'camp', 2027, '09' || lpad('${i}', 8, '0')`);
ok("more than 40 in ten minutes is refused", /Too many sign-ups at once/.test(refused ?? ""), refused ?? "none refused");
const n = (await one(`SELECT count(*)::int AS n FROM public.website_signups WHERE created_at > now() - interval '10 minutes'`)).n;
ok("and no more than 40 were kept", n <= 40, String(n));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
