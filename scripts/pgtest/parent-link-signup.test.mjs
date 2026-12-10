// Parents sign up from the lesson report link, and the report shows the lesson's class clips:
// supabase/migrations/20261210170000_parent_link_signup.sql (owner, 10 Dec 2026). Runs on top of
// 20261209200000_zalo_lesson_reports.sql (the child's secret link) and 20261209230000_parent_push_alerts.sql.
//
// Holds:
//   - it installs, and a second time; anon and a signed-in family read none of its tables and call none of the
//     service functions (look, note, the PIN's three, a clip's file);
//   - look: a wrong, malformed or inactive child's link is "no_link"; switched off is "off"; a good one names the
//     child, the mode, and whether this browser is known;
//   - note: a browser is noted once and counted each sign-in; in link mode the cap holds (and "allow more" lifts it),
//     a known browser always passes; in PIN mode there is no cap;
//   - the PIN: the first to choose wins; a try is counted before the digits are known; the fifth locks; a right one
//     starts the count again; only an admin resets it, for a child's family account;
//   - parent_link_me: the child's own family only; parent_link_summary: plain counts for the link's child;
//   - admin: the setting, the overview's new columns, links for many children at once; a new link forgets the browsers;
//   - clips: approved, that lesson's, the reader's child enrolled that day, and consent for every child named (or, for
//     a clip naming nobody, every child of the class that day); by sign-in and by link alike; a file's place only for
//     a clip that passes.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const MIGS = process.argv.slice(2);
const ZALO = MIGS.find((f) => f.includes("zalo_lesson_reports"));
const PUSH = MIGS.find((f) => f.includes("parent_push_alerts"));
const MINE_FILE = MIGS.find((f) => f.includes("parent_link_signup"));
if (!ZALO || !PUSH || !MINE_FILE) {
  console.log("usage: parent-link-signup.test.mjs <zalo_lesson_reports.sql> <parent_push_alerts.sql> <parent_link_signup.sql>");
  console.log("0 passed, 1 failed");
  process.exit(1);
}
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
  CREATE TABLE public.families (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, phone text,
    primary_user_id uuid, is_active boolean NOT NULL DEFAULT true, updated_at timestamptz DEFAULT now());
  CREATE TABLE public.students (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), family_id uuid REFERENCES public.families(id),
    full_name text NOT NULL, is_active boolean NOT NULL DEFAULT true, linked_user_id uuid, secondary_user_id uuid,
    reception_video_opt_out boolean NOT NULL DEFAULT false);
  CREATE FUNCTION public.can_view_student(student_id uuid, user_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $f$
    SELECT EXISTS (SELECT 1 FROM public.students s WHERE s.id = student_id AND (s.linked_user_id = user_id
      OR s.secondary_user_id = user_id
      OR EXISTS (SELECT 1 FROM public.families f WHERE f.id = s.family_id AND f.primary_user_id = user_id))) $f$;
  GRANT EXECUTE ON FUNCTION public.can_view_student(uuid, uuid) TO authenticated;
  CREATE TABLE public.classes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL);
  CREATE TABLE public.sessions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), class_id uuid NOT NULL REFERENCES public.classes(id),
    date date NOT NULL, start_time time NOT NULL DEFAULT '17:30');
  CREATE TABLE public.enrollments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), student_id uuid, class_id uuid,
    start_date date NOT NULL, end_date date);
  CREATE TABLE public.lesson_reports (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), session_id uuid NOT NULL UNIQUE REFERENCES public.sessions(id),
    class_id uuid NOT NULL, class_part jsonb NOT NULL, staff_part jsonb NOT NULL DEFAULT '{}', photo_ids uuid[] NOT NULL DEFAULT '{}',
    review_homework_id uuid, approved_by uuid NOT NULL, approved_at timestamptz NOT NULL DEFAULT now());
  CREATE TABLE public.lesson_report_students (report_id uuid NOT NULL REFERENCES public.lesson_reports(id) ON DELETE CASCADE,
    student_id uuid NOT NULL REFERENCES public.students(id), part jsonb NOT NULL, PRIMARY KEY (report_id, student_id));
  CREATE TABLE public.lesson_report_photos (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), session_id uuid NOT NULL, storage_path text NOT NULL);
  CREATE TABLE public.student_work (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), student_id uuid, storage_path text,
    is_teamwork boolean NOT NULL DEFAULT false, member_student_ids uuid[] NOT NULL DEFAULT '{}');
  CREATE FUNCTION public._lesson_report_family_clean(p jsonb) RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
    SELECT CASE WHEN jsonb_typeof(p) = 'object' THEN p - 'gaps' - 'name_moments' - 'name_moments_accepted' - 'sources'
      - 'students' - 'quiz' - 'model' - 'usage' - 'staff_part' - 'evidence' ELSE NULL END $$;
  -- 20261129090000 (class highlights) and 20261117090000 (recording consent), the columns this migration reads
  CREATE TABLE public.class_highlights (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), class_id uuid NOT NULL REFERENCES public.classes(id),
    session_id uuid REFERENCES public.sessions(id), storage_path text NOT NULL, title text, caption_vi text, caption_en text,
    student_ids uuid[] NOT NULL DEFAULT '{}', duration_seconds integer, status text NOT NULL DEFAULT 'pending',
    show_until date, created_at timestamptz NOT NULL DEFAULT now());
  CREATE TABLE public.lesson_monitor_child_consents (student_id uuid PRIMARY KEY REFERENCES public.students(id),
    status text NOT NULL CHECK (status IN ('granted', 'withdrawn')));
  GRANT SELECT ON ALL TABLES IN SCHEMA public TO authenticated;
  GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
`;
const ADMIN = "11111111-1111-1111-1111-111111111111";
const TEACHER = "22222222-2222-2222-2222-222222222222";
const U_NGUYEN = "33333333-3333-3333-3333-333333333333";
const U_TRAN = "44444444-4444-4444-4444-444444444444";
const D1 = "a".repeat(64), D2 = "b".repeat(64), D3 = "c".repeat(64), D4 = "d".repeat(64);
const SALT = "0123456789abcdef0123456789abcdef";
const HASH = "f".repeat(64);

const db = new PGlite();
await db.exec(PRELUDE);
await db.exec(`INSERT INTO public.user_roles VALUES ('${ADMIN}', 'admin'), ('${TEACHER}', 'teacher'), ('${U_NGUYEN}', 'student'), ('${U_TRAN}', 'student')`);
await db.exec(readFileSync(ZALO, "utf8"));
await db.exec(readFileSync(PUSH, "utf8"));
const MINE = readFileSync(MINE_FILE, "utf8");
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
const rowsAs = async (uid, s, p, role) => (await as(uid, () => db.query(s, p), role)).rows;
const callAs = async (uid, s, p, role) => (await rowsAs(uid, s, p, role))[0];
const svc1 = async (s, p) => (await rowsAs(null, s, p, "service_role"))[0];

const today = (await q(`SELECT ((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date)::text d`))[0].d;
const lastYear = (await q(`SELECT ((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - 400)::text d`))[0].d;
const [{ id: CLS }] = await q(`INSERT INTO public.classes (name) VALUES ('Jupiter') RETURNING id`);
const [{ id: CLS2 }] = await q(`INSERT INTO public.classes (name) VALUES ('Mars') RETURNING id`);
const [{ id: F1 }] = await q(`INSERT INTO public.families (name) VALUES ('Nguyen') RETURNING id`);
const [{ id: F2 }] = await q(`INSERT INTO public.families (name, primary_user_id) VALUES ('Tran', $1) RETURNING id`, [U_TRAN]);
const [{ id: AN }] = await q(`INSERT INTO public.students (family_id, full_name, linked_user_id) VALUES ($1, 'An Nguyen', $2) RETURNING id`, [F1, U_NGUYEN]);
const [{ id: BAO }] = await q(`INSERT INTO public.students (family_id, full_name) VALUES ($1, 'Bao Tran') RETURNING id`, [F2]);
const [{ id: CHI }] = await q(`INSERT INTO public.students (family_id, full_name) VALUES ($1, 'Chi Tran') RETURNING id`, [F2]);
const [{ id: DUNG }] = await q(`INSERT INTO public.students (full_name) VALUES ('Dung Le') RETURNING id`);
const [{ id: GONE }] = await q(`INSERT INTO public.students (full_name, is_active) VALUES ('Left Child', false) RETURNING id`);
for (const s of [AN, BAO, CHI]) await q(`INSERT INTO public.enrollments (student_id, class_id, start_date) VALUES ($1, $2, $3)`, [s, CLS, lastYear]);
await q(`INSERT INTO public.enrollments (student_id, class_id, start_date) VALUES ($1, $2, $3)`, [AN, CLS2, lastYear]);
await q(`INSERT INTO public.enrollments (student_id, class_id, start_date) VALUES ($1, $2, $3)`, [DUNG, CLS2, lastYear]);

const tokenOf = async (student) => (await svc1(`SELECT public.report_parent_link_token($1) t`, [student])).t;
const T_AN = await tokenOf(AN), T_BAO = await tokenOf(BAO), T_GONE = await tokenOf(GONE);
const look = async (t, d = D1) => (await svc1(`SELECT public.parent_link_signup_look($1, $2) j`, [t, d])).j;
const note = async (s, d, capped = false) => (await svc1(`SELECT public.parent_link_signup_note($1, $2, 'iPhone (Zalo)', $3) r`, [s, d, capped])).r;

// ---- nobody but the service reads or calls the sign-up's own parts
for (const t of ["parent_signup", "report_link_devices", "parent_signup_pins"]) {
  refused(`anon cannot read ${t}`, await tryAs(null, `SELECT * FROM public.${t}`, [], "anon"), /permission denied/);
  refused(`a signed-in family cannot read ${t}`, await tryAs(U_NGUYEN, `SELECT * FROM public.${t}`, []), /permission denied/);
}
for (const [fn, args] of [
  ["parent_link_signup_look($1, $2)", [T_AN, D1]],
  ["parent_link_signup_note($1, $2)", [AN, D1]],
  ["parent_pin_set($1, $2, $3)", [U_NGUYEN, SALT, HASH]],
  ["parent_pin_try($1)", [U_NGUYEN]],
  ["parent_pin_ok($1)", [U_NGUYEN]],
  ["lesson_report_clip_by_link($1, $2)", [T_AN, AN]],
  ["_lesson_report_clips($1, $2)", [AN, []]],
]) {
  refused(`anon cannot call ${fn.split("(")[0]}`, await tryAs(null, `SELECT public.${fn}`, args, "anon"), /permission denied/);
  refused(`a signed-in family cannot call ${fn.split("(")[0]}`, await tryAs(U_NGUYEN, `SELECT public.${fn}`, args), /permission denied/);
}

// ---- look
eq("look: a wrong link", await look("0".repeat(32)), { ok: false, why: "no_link" });
eq("look: a malformed link", await look("not-a-token"), { ok: false, why: "no_link" });
eq("look: a malformed browser id", await look(T_AN, "xyz"), { ok: false, why: "no_link" });
eq("look: a child who has left", await look(T_GONE), { ok: false, why: "no_link" });
{
  const j = await look(T_AN);
  eq("look: the link's child, in PIN mode by default, this browser not known",
    { ok: j.ok, mode: j.mode, student_id: j.student_id, full_name: j.full_name, family_id: j.family_id, linked_user_id: j.linked_user_id, known: j.known, phones: j.phones, room: j.room },
    { ok: true, mode: "pin", student_id: AN, full_name: "An Nguyen", family_id: F1, linked_user_id: U_NGUYEN, known: false, phones: 0, room: true });
}

// ---- note
ok("note: a first browser is noted", await note(AN, D1) === true);
ok("note: the same browser again is the same row", await note(AN, D1) === true);
eq("note: one row, two sign-ins, the label kept", await q(`SELECT sign_ins, device FROM public.report_link_devices WHERE student_id = $1`, [AN]), [{ sign_ins: 2, device: "iPhone (Zalo)" }]);
ok("look: that browser is known now", (await look(T_AN, D1)).known === true && (await look(T_AN, D2)).known === false);
ok("note: a malformed browser id is refused", await note(AN, "nope") === false);
ok("note: a child with no link is refused", await note(DUNG, D1) === false);
for (const d of [D2, D3, D4, "e".repeat(64), "9".repeat(64)]) await note(AN, d);
eq("note: PIN mode has no cap on browsers", (await q(`SELECT count(*)::int n FROM public.report_link_devices WHERE student_id = $1`, [AN]))[0].n, 6);

// link mode: the cap
refused("only an admin changes the setting", await tryAs(TEACHER, `SELECT public.parent_signup_set('link', 2)`, []), /Only an admin/);
refused("the setting takes off, link or pin", await tryAs(ADMIN, `SELECT public.parent_signup_set('open', NULL)`, []), /off, link or pin/);
refused("between 1 and 20 phones", await tryAs(ADMIN, `SELECT public.parent_signup_set(NULL, 0)`, []), /Between 1 and 20/);
eq("an admin sets link mode with 2 phones", (await callAs(ADMIN, `SELECT public.parent_signup_set('link', 2) j`, [])).j, { mode: "link", max_phones: 2 });
eq("the setting reads back", (await callAs(ADMIN, `SELECT public.parent_signup_status() j`, [])).j, { mode: "link", max_phones: 2 });
refused("a teacher cannot read the setting", await tryAs(TEACHER, `SELECT public.parent_signup_status()`, []), /Only an admin/);
ok("link mode: two browsers fit", await note(BAO, D1, true) === true && await note(BAO, D2, true) === true);
ok("link mode: the third is refused", await note(BAO, D3, true) === false);
ok("link mode: look says there is no room for a new browser", (await look(T_BAO, D3)).room === false && (await look(T_BAO, D1)).room === true);
ok("link mode: a known browser still passes", await note(BAO, D1, true) === true);
refused("only an admin allows more phones", await tryAs(U_TRAN, `SELECT public.parent_link_allow_more($1)`, [BAO]), /Only an admin/);
eq("allow two more", (await callAs(ADMIN, `SELECT public.parent_link_allow_more($1) n`, [BAO])).n, 2);
ok("after that the third fits", await note(BAO, D3, true) === true && (await look(T_BAO, D4)).room === true);
await callAs(ADMIN, `SELECT public.parent_signup_set('off', NULL)`, []);
eq("look: switched off", await look(T_AN), { ok: false, why: "off" });
await callAs(ADMIN, `SELECT public.parent_signup_set('pin', 4)`, []);

// ---- the PIN
const pinTry = async (u) => (await svc1(`SELECT public.parent_pin_try($1) j`, [u])).j;
eq("PIN: none yet", await pinTry(U_NGUYEN), { state: "none" });
ok("PIN: the first to choose wins", (await svc1(`SELECT public.parent_pin_set($1, $2, $3) r`, [U_NGUYEN, SALT, HASH])).r === true);
ok("PIN: a second choice changes nothing", (await svc1(`SELECT public.parent_pin_set($1, $2, $3) r`, [U_NGUYEN, SALT, "e".repeat(64)])).r === false
  && (await q(`SELECT pin_hash FROM public.parent_signup_pins WHERE user_id = $1`, [U_NGUYEN]))[0].pin_hash === HASH);
eq("PIN: a try is counted and hands back what to compare", await pinTry(U_NGUYEN), { state: "try", salt: SALT, pin_hash: HASH, left: 4 });
eq("PIN: the count is on record before the digits are known", (await q(`SELECT fails FROM public.parent_signup_pins WHERE user_id = $1`, [U_NGUYEN]))[0].fails, 1);
await svc1(`SELECT public.parent_pin_ok($1)`, [U_NGUYEN]);
eq("PIN: a right one starts the count again", (await q(`SELECT fails, locked_at FROM public.parent_signup_pins WHERE user_id = $1`, [U_NGUYEN]))[0], { fails: 0, locked_at: null });
{
  const lefts = [];
  for (let i = 0; i < 5; i++) lefts.push((await pinTry(U_NGUYEN)).left);
  eq("PIN: five tries, the tries left counting down", lefts, [4, 3, 2, 1, 0]);
  eq("PIN: the sixth is locked", await pinTry(U_NGUYEN), { state: "locked" });
  ok("PIN: locked is on record", (await q(`SELECT locked_at IS NOT NULL l FROM public.parent_signup_pins WHERE user_id = $1`, [U_NGUYEN]))[0].l === true);
}
refused("PIN: a family cannot reset it", await tryAs(U_NGUYEN, `SELECT public.parent_pin_reset($1)`, [AN]), /Only an admin/);
ok("PIN: an admin resets it by the child", (await callAs(ADMIN, `SELECT public.parent_pin_reset($1) r`, [AN])).r === true);
eq("PIN: none again", await pinTry(U_NGUYEN), { state: "none" });
ok("PIN: nothing to reset for a child with no account", (await callAs(ADMIN, `SELECT public.parent_pin_reset($1) r`, [DUNG])).r === false);
// the family's account by the family's own login (no child linked)
await svc1(`SELECT public.parent_pin_set($1, $2, $3)`, [U_TRAN, SALT, HASH]);
ok("PIN: reset finds the family's own login when the child has none", (await callAs(ADMIN, `SELECT public.parent_pin_reset($1) r`, [BAO])).r === true);

// ---- whose child
eq("parent_link_me: the child's own account", (await callAs(U_NGUYEN, `SELECT public.parent_link_me($1) j`, [T_AN])).j, { student_id: AN, name: "An Nguyen" });
eq("parent_link_me: the family's login", (await callAs(U_TRAN, `SELECT public.parent_link_me($1) j`, [T_BAO])).j, { student_id: BAO, name: "Bao Tran" });
eq("parent_link_me: another family gets nothing", (await callAs(U_TRAN, `SELECT public.parent_link_me($1) j`, [T_AN])).j, null);
eq("parent_link_me: staff get nothing", (await callAs(ADMIN, `SELECT public.parent_link_me($1) j`, [T_AN])).j, null);
refused("parent_link_me: not for anon", await tryAs(null, `SELECT public.parent_link_me($1)`, [T_AN], "anon"), /permission denied/);

// ---- lessons, reports, the summary
async function lesson(cls, date) {
  const [{ id: S }] = await q(`INSERT INTO public.sessions (class_id, date) VALUES ($1, $2) RETURNING id`, [cls, date]);
  const [{ id: R }] = await q(`INSERT INTO public.lesson_reports (session_id, class_id, class_part, approved_by)
    VALUES ($1, $2, '{"lesson":{"title":"Animals"}}', $3) RETURNING id`, [S, cls, TEACHER]);
  return { S, R };
}
const part = (R, s, p) => q(`INSERT INTO public.lesson_report_students (report_id, student_id, part) VALUES ($1, $2, $3)`, [R, s, JSON.stringify(p)]);
const L1 = await lesson(CLS, today);
const L0 = await lesson(CLS, lastYear);
const L2 = await lesson(CLS2, today);
await part(L1.R, AN, { attendance: "Present", points: 7 });
await part(L1.R, BAO, { attendance: "Absent", points: 0 });
await part(L0.R, AN, { attendance: "Late", points: 100 });
await part(L2.R, AN, { attendance: "Late", points: 3 });
await part(L2.R, DUNG, { attendance: "Present", points: "many" });
{
  const j = (await callAs(null, `SELECT public.parent_link_summary($1) j`, [T_AN], "anon")).j;
  eq("summary: the child's name, classes and plain counts (this month's lessons joined and points; all reports)",
    { name: j.name, has_account: j.has_account, signup: j.signup, classes: j.classes, lessons: j.lessons, month_lessons: j.month_lessons, month_points: j.month_points, first_lesson: j.first_lesson },
    { name: "An Nguyen", has_account: true, signup: "pin", classes: ["Jupiter", "Mars"], lessons: 3, month_lessons: 2, month_points: 10, first_lesson: lastYear });
  const b = (await callAs(null, `SELECT public.parent_link_summary($1) j`, [T_BAO], "anon")).j;
  eq("summary: an absence is not a lesson joined; no account yet", { l: b.lessons, m: b.month_lessons, p: b.month_points, a: b.has_account }, { l: 1, m: 0, p: 0, a: false });
  eq("summary: a wrong link is nothing", (await callAs(null, `SELECT public.parent_link_summary($1) j`, ["0".repeat(32)], "anon")).j, null);
}

// ---- admin: the overview and many links at once
refused("the overview is for admins", await tryAs(TEACHER, `SELECT * FROM public.parent_links_overview()`, []), /Only an admin/);
{
  await svc1(`SELECT public.parent_pin_set($1, $2, $3)`, [U_NGUYEN, SALT, HASH]);
  for (let i = 0; i < 5; i++) await pinTry(U_NGUYEN);
  const rows = await rowsAs(ADMIN, `SELECT * FROM public.parent_links_overview()`, []);
  const an = rows.find((r) => r.student_id === AN), bao = rows.find((r) => r.student_id === BAO), dung = rows.find((r) => r.student_id === DUNG);
  ok("overview: active children only", rows.length === 4 && !rows.some((r) => r.student_id === GONE));
  eq("overview: family, classes (by name), account, browsers signed up, the PIN's state",
    { f: an.family_id, fn: an.family_name, c: an.classes.map((c) => c.name), ids: an.classes.map((c) => c.id), names: an.class_names, a: an.has_account, n: an.signed_phones, full: an.link_full, pin: an.pin_set, locked: an.pin_locked, seen: an.last_signup_at !== null },
    { f: F1, fn: "Nguyen", c: ["Jupiter", "Mars"], ids: [CLS, CLS2], names: "Jupiter, Mars", a: true, n: 6, full: false, pin: true, locked: true, seen: true });
  eq("overview: a family login's PIN shows on its children; no account on the child itself", { a: bao.has_account, n: bao.signed_phones, pin: bao.pin_set, locked: bao.pin_locked }, { a: false, n: 3, pin: false, locked: false });
  eq("overview: a child with no family, no link", { f: dung.family_id, t: dung.token, n: dung.signed_phones, c: dung.classes.map((c) => c.name) }, { f: null, t: null, n: 0, c: ["Mars"] });
  await callAs(ADMIN, `SELECT public.parent_signup_set('link', 2)`, []);
  const again = await rowsAs(ADMIN, `SELECT student_id, link_full FROM public.parent_links_overview()`, []);
  ok("overview: in link mode a link at its cap is full", again.find((r) => r.student_id === AN).link_full === true && again.find((r) => r.student_id === BAO).link_full === false);
  await callAs(ADMIN, `SELECT public.parent_signup_set('pin', 4)`, []);
  await callAs(ADMIN, `SELECT public.parent_pin_reset($1)`, [AN]);
}
refused("links for many: admins only", await tryAs(TEACHER, `SELECT * FROM public.parent_links_for_students($1)`, [[AN]]), /Only an admin/);
{
  const rows = await rowsAs(ADMIN, `SELECT * FROM public.parent_links_for_students($1)`, [[AN, CHI, DUNG, GONE]]);
  const by = Object.fromEntries(rows.map((r) => [r.student_id, r.token]));
  ok("links for many: the link each child has, made where missing, none for a child who left",
    rows.length === 3 && by[AN] === T_AN && /^[0-9a-f]{32}$/.test(by[CHI]) && /^[0-9a-f]{32}$/.test(by[DUNG]) && !by[GONE]);
}

// ---- a new link forgets the browsers
{
  await callAs(ADMIN, `SELECT public.parent_link_allow_more($1)`, [BAO]);
  ok("a new link for the child", (await callAs(ADMIN, `SELECT public.report_parent_link_renew($1) r`, [BAO])).r === true);
  const [l] = await q(`SELECT token, extra_phones FROM public.report_parent_links WHERE student_id = $1`, [BAO]);
  ok("the old link stops, the extra room is gone", l.token !== T_BAO && l.extra_phones === 0 && (await look(T_BAO)).why === "no_link");
  eq("its browsers are forgotten", (await q(`SELECT count(*)::int n FROM public.report_link_devices WHERE student_id = $1`, [BAO]))[0].n, 0);
  refused("a teacher cannot renew", await tryAs(TEACHER, `SELECT public.report_parent_link_renew($1)`, [AN]), /Only an admin/);
}

// ---- class clips
const consent = (s, status = "granted") => q(`INSERT INTO public.lesson_monitor_child_consents (student_id, status) VALUES ($1, $2)
  ON CONFLICT (student_id) DO UPDATE SET status = EXCLUDED.status`, [s, status]);
const clip = async (o) => (await q(`INSERT INTO public.class_highlights (class_id, session_id, storage_path, title, caption_en, caption_vi, student_ids, duration_seconds, status, show_until, created_at)
  VALUES ($1, $2, $3, $4, 'A song', 'Bài hát', $5, 47, $6, $7, coalesce($8::timestamptz, now())) RETURNING id`,
  [o.cls ?? CLS, o.session === undefined ? L1.S : o.session, o.path ?? `${CLS}/x.mp4`, o.title ?? "Clip", o.kids ?? [], o.status ?? "approved", o.until ?? null, o.at ?? null]))[0].id;
const clipsOf = async (uid, student, reports = [L1.R, L0.R, L2.R]) =>
  (await rowsAs(uid, `SELECT * FROM public.lesson_report_clips($1, $2)`, [student, reports])).map((r) => r.title).sort();
const clipsByLink = async (token, reports = [L1.R, L0.R, L2.R]) =>
  (await rowsAs(null, `SELECT * FROM public.lesson_report_clips_by_link($1, $2)`, [token, reports], "anon"));

await consent(AN);
const C_AN = await clip({ title: "An sings", kids: [AN], path: `${CLS}/an.mp4` });
const C_BAO = await clip({ title: "Bao reads", kids: [BAO] });
const C_BOTH = await clip({ title: "An and Bao", kids: [AN, BAO] });
const C_ALL = await clip({ title: "Whole class" });
await clip({ title: "Not approved", kids: [AN], status: "pending" });
await clip({ title: "Past its date", kids: [AN], until: lastYear });
await clip({ title: "Same day, no lesson named", kids: [AN], session: null });
await clip({ title: "Another day, no lesson named", kids: [AN], session: null, at: "2020-01-01T03:00:00Z" });
await clip({ title: "Mars clip", kids: [AN], cls: CLS2, session: L2.S });

eq("clips: only those whose named children all have consent (An has, Bao has not)",
  await clipsOf(U_NGUYEN, AN), ["An sings", "Mars clip", "Same day, no lesson named"]);
{
  const rows = await clipsByLink(T_AN, [L1.R]);
  const mine = rows.find((r) => r.title === "An sings");
  eq("clips by link: the same clips, with what the page draws and no file path",
    { titles: rows.map((r) => r.title).sort(), keys: Object.keys(mine).sort(), report: mine.report_id, id: mine.clip_id, s: mine.duration_seconds, mine: mine.mine, en: mine.caption_en, vi: mine.caption_vi },
    { titles: ["An sings", "Same day, no lesson named"], keys: ["caption_en", "caption_vi", "clip_id", "duration_seconds", "mine", "report_id", "title"], report: L1.R, id: C_AN, s: 47, mine: true, en: "A song", vi: "Bài hát" });
}
eq("clips: a classmate's family sees a consented clip of the lesson too, marked not theirs",
  (await rowsAs(U_TRAN, `SELECT title, mine FROM public.lesson_report_clips($1, $2)`, [BAO, [L1.R]])).sort((a, b) => (a.title < b.title ? -1 : 1)),
  [{ title: "An sings", mine: false }, { title: "Same day, no lesson named", mine: false }]);
await consent(BAO);
eq("clips: with Bao's consent, the clips naming Bao appear; the whole-class clip still waits for Chi",
  await clipsOf(U_NGUYEN, AN, [L1.R]), ["An and Bao", "An sings", "Bao reads", "Same day, no lesson named"]);
await consent(CHI);
ok("clips: every child of the class consented, so the clip naming nobody shows", (await clipsOf(U_NGUYEN, AN, [L1.R])).includes("Whole class"));
await consent(CHI, "withdrawn");
ok("clips: a withdrawn consent hides it again", !(await clipsOf(U_NGUYEN, AN, [L1.R])).includes("Whole class"));
await q(`UPDATE public.students SET reception_video_opt_out = true WHERE id = $1`, [BAO]);
eq("clips: a family that said no videos: clips naming their child are hidden from everyone",
  await clipsOf(U_NGUYEN, AN, [L1.R]), ["An sings", "Same day, no lesson named"]);
await q(`UPDATE public.students SET reception_video_opt_out = false WHERE id = $1`, [BAO]);
eq("clips: a child not in that class sees none of its clips", await clipsOf(null, DUNG, [L1.R]).catch(() => "refused"), "refused");
eq("clips by link: a child of another class gets none of this lesson's", (await clipsByLink(await tokenOf(DUNG), [L1.R])).length, 0);
eq("clips: a lesson with no clips has none", await clipsOf(U_NGUYEN, AN, [L0.R]), []);
refused("clips: another family's child is refused", await tryAs(U_TRAN, `SELECT * FROM public.lesson_report_clips($1, $2)`, [AN, [L1.R]]), /Not your child/);
refused("clips: signed-in read is not for anon", await tryAs(null, `SELECT * FROM public.lesson_report_clips($1, $2)`, [AN, [L1.R]], "anon"), /permission denied/);
refused("clips by link: a wrong link", await tryAs(null, `SELECT * FROM public.lesson_report_clips_by_link($1, $2)`, ["0".repeat(32), [L1.R]], "anon"), /Link not found/);
refused("clips: at most 100 reports at a time", await tryAs(null, `SELECT * FROM public.lesson_report_clips_by_link($1, $2)`, [T_AN, Array.from({ length: 101 }, () => L1.R)], "anon"), /Too many/);

// a clip's file
eq("clip file by link: where a clip the family may see is", (await svc1(`SELECT public.lesson_report_clip_by_link($1, $2) j`, [T_AN, C_AN])).j, { bucket: "class-highlights", path: `${CLS}/an.mp4` });
eq("clip file by link: a clip that waits for consent has no place", (await svc1(`SELECT public.lesson_report_clip_by_link($1, $2) j`, [T_AN, C_ALL])).j, null);
eq("clip file by link: a wrong link", (await svc1(`SELECT public.lesson_report_clip_by_link($1, $2) j`, ["0".repeat(32), C_AN])).j, null);
eq("clip file: the child's family", (await callAs(U_NGUYEN, `SELECT public.lesson_report_clip($1, $2) j`, [C_AN, AN])).j, { bucket: "class-highlights", path: `${CLS}/an.mp4` });
eq("clip file: another family asking for that child", (await callAs(U_TRAN, `SELECT public.lesson_report_clip($1, $2) j`, [C_AN, AN])).j, null);
eq("clip file: a classmate's family, for their own child", (await callAs(U_TRAN, `SELECT public.lesson_report_clip($1, $2) j`, [C_BOTH, BAO])).j !== null, true);
refused("clip file: signed-in read is not for anon", await tryAs(null, `SELECT public.lesson_report_clip($1, $2)`, [C_AN, AN], "anon"), /permission denied/);
void C_BAO;

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
