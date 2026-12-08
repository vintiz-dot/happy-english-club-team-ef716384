// Admin > Fix it, the classroom laptop part: supabase/migrations/20261208190000_ops_device_checkin.sql.
//
// Holds:
//   - it installs, and a second time; anon has nothing (no table read, no call);
//   - ops_device_checkin: a teacher or an admin checks a laptop in; a family or student account, or nobody, cannot;
//     one row per laptop, replaced each time (version, account, last seen), its first check-in kept;
//   - bad input is refused: a missing or odd laptop id, a version that is not a short version number, a detail that
//     is not a small object;
//   - at most 20 laptops; one not seen for 90 days is forgotten, which makes room;
//   - admins read every row; teachers read none (not even their own laptop's).
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const MIGS = process.argv.slice(2);
const MINE_FILE = MIGS.find((f) => f.includes("ops_device_checkin"));
if (!MINE_FILE) { console.log("usage: ops-device-checkin.test.mjs <20261208190000_ops_device_checkin.sql>"); console.log("0 passed, 1 failed"); process.exit(1); }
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
  GRANT USAGE ON SCHEMA public TO anon, authenticated;
  GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO anon, authenticated;
`;
const ADMIN = "11111111-1111-1111-1111-111111111111";
const TEACHER = "22222222-2222-2222-2222-222222222222";
const TEACHER2 = "33333333-3333-3333-3333-333333333333";
const FAMILY = "44444444-4444-4444-4444-444444444444";
const STUDENT = "55555555-5555-5555-5555-555555555555";
const LAPTOP = "0f8e2c1a-5b7d-4e3f-9a6c-1d2e3f4a5b6c";

const db = new PGlite();
await db.exec(PRELUDE);
await db.exec(`INSERT INTO public.user_roles VALUES ('${ADMIN}','admin'),('${TEACHER}','teacher'),('${TEACHER2}','teacher'),('${FAMILY}','family'),('${STUDENT}','student')`);
const MINE = readFileSync(MINE_FILE, "utf8");

console.log("=== install ===");
{
  let first = null, again = null;
  try { await db.exec(MINE); } catch (e) { first = e.message; }
  try { await db.exec(MINE); } catch (e) { again = e.message; }
  ok("installs", first === null, first ?? "");
  ok("and a second time", again === null, again ?? "");
}
const q = async (s, p) => (await db.query(s, p)).rows;
async function as(uid, fn, role = "authenticated") {
  await db.exec("BEGIN");
  await db.query(`SELECT set_config('test.uid', $1, true)`, [uid ?? ""]);
  if (role) await db.exec(`SET LOCAL ROLE ${role}`);
  try { const out = await fn(); await db.exec("COMMIT"); return out; } catch (e) { await db.exec("ROLLBACK"); throw e; }
}
const tryAs = async (uid, s, p, role) => { try { await as(uid, () => db.query(s, p), role); return null; } catch (e) { return e.message; } };
const rowsAs = async (uid, s, p, role) => (await as(uid, () => db.query(s, p), role)).rows;
const checkin = (uid, device, version, detail = {}, role) =>
  tryAs(uid, `SELECT public.ops_device_checkin($1, $2, $3::jsonb)`, [device, version, JSON.stringify(detail)], role);

console.log("=== who may check in ===");
refused("anon cannot call it", await checkin(null, LAPTOP, "1.0.30", {}, "anon"), /permission denied/);
refused("anon cannot read the table", await tryAs(null, `SELECT * FROM public.ops_device_checkins`, [], "anon"), /permission denied/);
refused("signed out (no account) is refused", await checkin(null, LAPTOP, "1.0.30"), /Only a teacher or an admin/);
refused("a family account is refused", await checkin(FAMILY, LAPTOP, "1.0.30"), /Only a teacher or an admin/);
refused("a student account is refused", await checkin(STUDENT, LAPTOP, "1.0.30"), /Only a teacher or an admin/);
eq("nothing was written", (await q(`SELECT count(*)::int n FROM public.ops_device_checkins`))[0].n, 0);

console.log("=== one row per laptop, replaced ===");
eq("a teacher checks the laptop in", await checkin(TEACHER, LAPTOP, "1.0.28", { rclone: false }), null);
const first = (await q(`SELECT * FROM public.ops_device_checkins`))[0];
eq("the row: app, version, account, detail", [first.app, first.version, first.user_id, first.detail], ["classroom", "1.0.28", TEACHER, { rclone: false }]);
await db.exec(`UPDATE public.ops_device_checkins SET first_seen = now() - interval '3 days', last_seen = now() - interval '2 hours'`);
eq("the app updated itself; an admin signs in on it", await checkin(ADMIN, LAPTOP, "1.0.30", { rclone: true }), null);
const after = await q(`SELECT version, user_id, detail, first_seen < now() - interval '2 days' AS kept_first, last_seen > now() - interval '1 minute' AS fresh FROM public.ops_device_checkins`);
eq("still one row, replaced, first check-in kept", after, [{ version: "1.0.30", user_id: ADMIN, detail: { rclone: true }, kept_first: true, fresh: true }]);
eq("a version can be unknown (null)", await checkin(TEACHER, LAPTOP, null), null);
eq("and the detail can be left out", await tryAs(TEACHER, `SELECT public.ops_device_checkin($1, $2)`, [LAPTOP, "1.0.31"]), null);
eq("which keeps it empty", (await q(`SELECT version, detail FROM public.ops_device_checkins`))[0], { version: "1.0.31", detail: {} });

console.log("=== bad input ===");
refused("no laptop id", await checkin(TEACHER, null, "1.0.30"), /Name the laptop/);
refused("a laptop id too short", await checkin(TEACHER, "abc", "1.0.30"), /Name the laptop/);
refused("a laptop id with odd characters", await checkin(TEACHER, "laptop'; DROP TABLE x; --", "1.0.30"), /Name the laptop/);
refused("a version that is not a version number", await checkin(TEACHER, LAPTOP, "1.0.30 <script>"), /short version number/);
refused("a version too long", await checkin(TEACHER, LAPTOP, "1".repeat(41)), /short version number/);
refused("a detail that is a list", await checkin(TEACHER, LAPTOP, "1.0.30", [1, 2]), /small object/);
refused("a detail too big", await checkin(TEACHER, LAPTOP, "1.0.30", { x: "y".repeat(2000) }), /small object/);
refused("nobody writes the table directly", await tryAs(ADMIN, `INSERT INTO public.ops_device_checkins (device, app, user_id) VALUES ('abcdefgh-1', 'classroom', $1)`, [ADMIN]), /permission denied/);
refused("or changes it", await tryAs(ADMIN, `UPDATE public.ops_device_checkins SET version = '9.9.9'`, []), /permission denied/);

console.log("=== at most 20 laptops; 90 days forgets ===");
for (let i = 1; i < 20; i++) {
  const m = await checkin(TEACHER2, `laptop-${String(i).padStart(4, "0")}`, "1.0.30");
  if (m) { ok(`laptop ${i} checks in`, false, m); break; }
}
eq("20 laptops checked in", (await q(`SELECT count(*)::int n FROM public.ops_device_checkins`))[0].n, 20);
refused("a 21st is refused", await checkin(TEACHER2, "laptop-9999", "1.0.30"), /Twenty laptops/);
eq("one already known still checks in", await checkin(TEACHER2, "laptop-0005", "1.0.31"), null);
await db.exec(`UPDATE public.ops_device_checkins SET last_seen = now() - interval '91 days' WHERE device = 'laptop-0001'`);
eq("once one is 90 days old, a new one fits", await checkin(TEACHER2, "laptop-9999", "1.0.30"), null);
eq("and the old one is gone", (await q(`SELECT count(*)::int n FROM public.ops_device_checkins WHERE device = 'laptop-0001'`))[0].n, 0);

console.log("=== who reads ===");
eq("an admin reads every laptop", (await rowsAs(ADMIN, `SELECT count(*)::int n FROM public.ops_device_checkins`))[0].n, 20);
eq("a teacher reads none, not even their own", (await rowsAs(TEACHER2, `SELECT count(*)::int n FROM public.ops_device_checkins`))[0].n, 0);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
