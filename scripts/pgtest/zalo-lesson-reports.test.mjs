// Lesson reports to parents by Zalo: supabase/migrations/20261209200000_zalo_lesson_reports.sql (owner, 9 Dec 2026).
//
// Holds:
//   - it installs, and a second time; anon and non-admins read nothing secret and call nothing admin;
//   - numbers: typed any common way, kept as 84xxxxxxxxx; a wrong one refused; admin only;
//   - nothing is queued while the mode is off; in test/live an approval queues one row per child, and a re-approval
//     (the parts deleted and written again) queues nothing new;
//   - claim: live sends to the family's number with the child's link token; no number waits (with why); turned off;
//     test sends ONE per report and to the test number only; 48 h expires; a stuck 'sending' fails;
//   - done: sent / test_sent, retry with back-off then failed after 5, failed with Zalo's words;
//   - the link: the child's name and reports, the class part and THIS child's part only, cleaned; a wrong token
//     gives nothing; photos by link only for the link's child's lessons;
//   - the refresh claim is held by one caller at a time;
//   - an approval never fails because of the queue.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const MIGS = process.argv.slice(2);
const MINE_FILE = MIGS.find((f) => f.includes("zalo_lesson_reports"));
if (!MINE_FILE) { console.log("usage: zalo-lesson-reports.test.mjs <20261209200000_zalo_lesson_reports.sql>"); console.log("0 passed, 1 failed"); process.exit(1); }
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
    is_active boolean NOT NULL DEFAULT true, updated_at timestamptz DEFAULT now());
  CREATE TABLE public.students (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), family_id uuid REFERENCES public.families(id),
    full_name text NOT NULL, is_active boolean NOT NULL DEFAULT true);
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
  GRANT SELECT ON ALL TABLES IN SCHEMA public TO authenticated;
  GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
`;
const ADMIN = "11111111-1111-1111-1111-111111111111";
const TEACHER = "22222222-2222-2222-2222-222222222222";

const db = new PGlite();
await db.exec(PRELUDE);
await db.exec(`INSERT INTO public.user_roles VALUES ('${ADMIN}', 'admin'), ('${TEACHER}', 'teacher')`);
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
const callAs = async (uid, s, p, role) => (await as(uid, () => db.query(s, p), role)).rows[0];
const svc = async (s, p) => (await as(null, () => db.query(s, p), "service_role")).rows;

// A class, two families with three children, a lesson today.
const [{ id: CLS }] = await q(`INSERT INTO public.classes (name) VALUES ('Jupiter') RETURNING id`);
const [{ id: F1 }] = await q(`INSERT INTO public.families (name) VALUES ('Nguyen') RETURNING id`);
const [{ id: F2 }] = await q(`INSERT INTO public.families (name) VALUES ('Tran') RETURNING id`);
const [{ id: AN }] = await q(`INSERT INTO public.students (family_id, full_name) VALUES ($1, 'An Nguyen') RETURNING id`, [F1]);
const [{ id: BAO }] = await q(`INSERT INTO public.students (family_id, full_name) VALUES ($1, 'Bao Tran') RETURNING id`, [F2]);
const [{ id: CHI }] = await q(`INSERT INTO public.students (family_id, full_name) VALUES ($1, 'Chi Tran') RETURNING id`, [F2]);
for (const s of [AN, BAO, CHI]) await q(`INSERT INTO public.enrollments (student_id, class_id, start_date) VALUES ($1, $2, '2026-01-01')`, [s, CLS]);
const today = (await q(`SELECT ((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date)::text d`))[0].d;
async function lesson(date = today) {
  const [{ id: S }] = await q(`INSERT INTO public.sessions (class_id, date) VALUES ($1, $2) RETURNING id`, [CLS, date]);
  return S;
}
// What approve_lesson_report does to the parts: delete them, write them again.
async function approve(S, kids) {
  await q(`INSERT INTO public.lesson_reports (session_id, class_id, class_part, approved_by)
           VALUES ($1, $2, '{"lesson":{"title":"Animals","title_vi":"Động vật"},"gaps":["secret"]}', $3)
           ON CONFLICT (session_id) DO UPDATE SET approved_at = now()`, [S, CLS, TEACHER]);
  const [{ id: R }] = await q(`SELECT id FROM public.lesson_reports WHERE session_id = $1`, [S]);
  await q(`DELETE FROM public.lesson_report_students WHERE report_id = $1`, [R]);
  for (const k of kids) await q(`INSERT INTO public.lesson_report_students (report_id, student_id, part) VALUES ($1, $2, $3)`,
    [R, k, JSON.stringify({ highlight: `well done ${k.slice(0, 4)}`, evidence: "staff only" })]);
  return R;
}
const sends = async () => q(`SELECT s.state, st.full_name n, s.last_error FROM public.zalo_report_sends s JOIN public.students st ON st.id = s.student_id ORDER BY st.full_name`);

console.log("=== who may do what ===");
{
  refused("anon cannot read the connection", await tryAs(null, `SELECT * FROM public.zalo_oa`, [], "anon"), /permission denied/);
  refused("an admin cannot read the secrets either", await tryAs(ADMIN, `SELECT app_secret FROM public.zalo_oa`), /permission denied/);
  refused("a teacher cannot read the status", await tryAs(TEACHER, `SELECT public.zalo_reports_status()`), /Only an admin/);
  refused("a teacher cannot change settings", await tryAs(TEACHER, `SELECT public.zalo_reports_save('123456')`), /Only an admin/);
  refused("a teacher cannot set a number", await tryAs(TEACHER, `SELECT public.zalo_family_set($1, '0912345678')`, [F1]), /Only an admin/);
  refused("anon cannot claim messages", await tryAs(null, `SELECT public.zalo_report_claim(5)`, [], "anon"), /permission denied/);
  refused("an admin cannot claim messages (the sender does)", await tryAs(ADMIN, `SELECT public.zalo_report_claim(5)`), /permission denied/);
  refused("an admin cannot read link tokens", await tryAs(ADMIN, `SELECT token FROM public.report_parent_links`), /permission denied/);
  const s = (await callAs(ADMIN, `SELECT public.zalo_reports_status() s`)).s;
  eq("status: off, not connected, no secret", [s.mode, s.connected, s.has_secret, s.families, s.families_with_number], ["off", false, false, 2, 0]);
}

console.log("=== numbers ===");
{
  eq("typed every common way", (await q(`SELECT public.zalo_phone_normal(x) n FROM unnest(ARRAY['0912 345 678', '+84 912-345-678', '84912345678', '912345678', '12345', '0012345678', NULL]) x`)).map((r) => r.n),
    ["84912345678", "84912345678", "84912345678", "84912345678", null, null, null]);
  refused("a wrong number is refused", await tryAs(ADMIN, `SELECT public.zalo_family_set($1, '12345')`, [F1]), /Vietnamese phone/);
  eq("saved as 84...", (await callAs(ADMIN, `SELECT public.zalo_family_set($1, '0912 345 678') r`, [F1])).r.zalo_phone, "84912345678");
  eq("NULL leaves the number, sets 'off'", (await callAs(ADMIN, `SELECT public.zalo_family_set($1, NULL, true) r`, [F1])).r, { id: F1, zalo_phone: "84912345678", zalo_reports_off: true });
  await callAs(ADMIN, `SELECT public.zalo_family_set($1, NULL, false)`, [F1]);
  eq("status counts it", (await callAs(ADMIN, `SELECT public.zalo_reports_status() s`)).s.families_with_number, 1);
}

console.log("=== off: nothing queued ===");
const S1 = await lesson();
const R1 = await approve(S1, [AN, BAO, CHI]);
eq("an approval while off queues nothing", (await sends()).length, 0);
refused("test mode needs the connection first", await tryAs(ADMIN, `SELECT public.zalo_reports_set_mode('test')`), /Connect the Zalo account/);

console.log("=== connected, test mode ===");
await callAs(ADMIN, `SELECT public.zalo_reports_save('1234567890', 'secret-key-1', '501234', '0988 777 666', NULL)`);
await svc(`UPDATE public.zalo_oa SET refresh_token = 'rt1', access_token = 'at1', access_expires_at = now() + interval '20 hours'`);
{
  const s = (await callAs(ADMIN, `SELECT public.zalo_reports_status() s`)).s;
  eq("status: app, secret (not shown), template, test number", [s.app_id, s.has_secret, s.template_id, s.test_phone, s.connected, "app_secret" in s], ["1234567890", true, "501234", "84988777666", true, false]);
  refused("a bad test number is refused", await tryAs(ADMIN, `SELECT public.zalo_reports_save(NULL, NULL, NULL, '123')`), /test number/);
  eq("test mode on", (await callAs(ADMIN, `SELECT public.zalo_reports_set_mode('test') s`)).s.mode, "test");
}
const S2 = await lesson();
const R2 = await approve(S2, [AN, BAO, CHI]);
eq("an approval queues one row per child", (await sends()).map((r) => [r.n, r.state]), [["An Nguyen", "waiting"], ["Bao Tran", "waiting"], ["Chi Tran", "waiting"]]);
await approve(S2, [AN, BAO, CHI]);
eq("approved again: nothing new", (await sends()).length, 3);
{
  const jobs = (await svc(`SELECT public.zalo_report_claim(10) j`))[0].j;
  eq("test: one message per lesson, to the test number, never a parent's", jobs.map((j) => [j.student_name, j.phone, j.mode]), [["An Nguyen", "84988777666", "test"]]);
  ok("with the child's link token and the lesson's words", /^[0-9a-f]{32}$/.test(jobs[0].token) && jobs[0].class_name === "Jupiter" && jobs[0].lesson_title === "Động vật" && /^\d\d\/\d\d\/\d{4}$/.test(jobs[0].lesson_date), canon(jobs[0]));
  eq("the others are skipped", (await sends()).map((r) => r.state), ["sending", "test_skipped", "test_skipped"]);
  await svc(`SELECT public.zalo_report_done($1, true, 'msg-1', NULL)`, [jobs[0].id]);
  eq("done: test_sent", (await sends())[0].state, "test_sent");
  eq("a second claim finds nothing", (await svc(`SELECT public.zalo_report_claim(10) j`))[0].j, []);
}

console.log("=== live ===");
await callAs(ADMIN, `SELECT public.zalo_reports_set_mode('live')`);
await q(`DELETE FROM public.zalo_report_sends`);
const S3 = await lesson();
const R3 = await approve(S3, [AN, BAO, CHI]);
{
  const jobs = (await svc(`SELECT public.zalo_report_claim(10) j`))[0].j;
  eq("live: An to the family's number; the Tran family has no number yet", jobs.map((j) => [j.student_name, j.phone]), [["An Nguyen", "84912345678"]]);
  const rows = await q(`SELECT st.full_name n, s.state, s.last_error, s.next_try_at > now() later FROM public.zalo_report_sends s JOIN public.students st ON st.id = s.student_id ORDER BY 1`);
  ok("no number: still waiting, says why, tries again later", rows[1].state === "waiting" && /No Zalo number/.test(rows[1].last_error) && rows[1].later, canon(rows[1]));
  await svc(`SELECT public.zalo_report_done($1, true, 'm2', NULL)`, [jobs[0].id]);
  // The admin adds the Tran number and turns Chi's family... both children are one family: turn it off later.
  await callAs(ADMIN, `SELECT public.zalo_family_set($1, '0977000111')`, [F2]);
  await svc(`UPDATE public.zalo_report_sends SET next_try_at = now()`);
  const more = (await svc(`SELECT public.zalo_report_claim(10) j`))[0].j;
  eq("once the number is there, both Tran children go", more.map((j) => [j.student_name, j.phone]).sort(), [["Bao Tran", "84977000111"], ["Chi Tran", "84977000111"]]);
  const bao = more.find((j) => j.student_name === "Bao Tran"), chi = more.find((j) => j.student_name === "Chi Tran");
  ok("each child has their own link", bao.token !== chi.token);
  await svc(`SELECT public.zalo_report_done($1, false, NULL, 'Zalo is busy', true)`, [bao.id]);
  await svc(`SELECT public.zalo_report_done($1, false, NULL, 'This number has no Zalo account', false)`, [chi.id]);
  const after = await sends();
  eq("a passing fault waits again; a refusal fails with why", after.map((r) => [r.n, r.state, r.last_error]),
    [["An Nguyen", "sent", null], ["Bao Tran", "waiting", "Zalo is busy"], ["Chi Tran", "failed", "This number has no Zalo account"]]);
  // five passing faults: failed
  for (let i = 0; i < 5; i++) {
    await svc(`UPDATE public.zalo_report_sends SET next_try_at = now() WHERE state = 'waiting'`);
    const j = (await svc(`SELECT public.zalo_report_claim(10) j`))[0].j;
    for (const x of j) await svc(`SELECT public.zalo_report_done($1, false, NULL, 'busy', true)`, [x.id]);
  }
  eq("after 5 tries it fails", (await sends())[1].state, "failed");
  refused("a teacher cannot send again", await tryAs(TEACHER, `SELECT public.zalo_report_send_again((SELECT id FROM public.zalo_report_sends LIMIT 1))`), /Only an admin/);
  const [{ id: CHI_SEND }] = await q(`SELECT id FROM public.zalo_report_sends WHERE student_id = $1`, [CHI]);
  eq("send again", (await callAs(ADMIN, `SELECT public.zalo_report_send_again($1) r`, [CHI_SEND])).r, { ok: true });
  eq("a sent one is not sent again", (await callAs(ADMIN, `SELECT public.zalo_report_send_again((SELECT id FROM public.zalo_report_sends WHERE student_id = $1)) r`, [AN])).r.ok, false);
  await callAs(ADMIN, `SELECT public.zalo_family_set($1, NULL, true)`, [F2]);
  await svc(`SELECT public.zalo_report_claim(10)`);
  eq("a family that said no: turned_off", (await q(`SELECT state FROM public.zalo_report_sends WHERE id = $1`, [CHI_SEND]))[0].state, "turned_off");
  await callAs(ADMIN, `SELECT public.zalo_family_set($1, NULL, false)`, [F2]);
}

console.log("=== housekeeping ===");
{
  await q(`DELETE FROM public.zalo_report_sends`);
  const S4 = await lesson();
  await approve(S4, [AN, BAO]);
  await svc(`UPDATE public.zalo_report_sends SET queued_at = now() - interval '49 hours' WHERE student_id = $1`, [BAO]);
  const j = (await svc(`SELECT public.zalo_report_claim(10) j`))[0].j;
  eq("waiting over 48 h: expired; the other goes", [j.map((x) => x.student_name), (await sends()).map((r) => r.state)], [["An Nguyen"], ["sending", "expired"]]);
  await svc(`UPDATE public.zalo_report_sends SET claimed_at = now() - interval '20 minutes' WHERE state = 'sending'`);
  await svc(`SELECT public.zalo_report_claim(10)`);
  const [an] = await sends();
  ok("stuck sending for 15+ min: failed, may or may not have arrived", an.state === "failed" && /may or may not/.test(an.last_error), canon(an));
  const old = await lesson("2026-01-05");
  await approve(old, [AN]);
  eq("an old lesson approved again queues nothing", (await q(`SELECT count(*)::int n FROM public.zalo_report_sends s JOIN public.lesson_reports r ON r.id = s.report_id WHERE r.session_id = $1`, [old]))[0].n, 0);
  await callAs(ADMIN, `SELECT public.zalo_reports_set_mode('off')`);
  const S5 = await lesson();
  await approve(S5, [AN]);
  eq("off again: nothing queued", (await q(`SELECT count(*)::int n FROM public.zalo_report_sends s JOIN public.lesson_reports r ON r.id = s.report_id WHERE r.session_id = $1`, [S5]))[0].n, 0);
  eq("claim while off sends nothing", (await svc(`SELECT public.zalo_report_claim(10) j`))[0].j, []);
}

console.log("=== the link ===");
{
  const [{ token }] = await svc(`SELECT public.report_parent_link_token($1) token`, [AN]);
  eq("the same child keeps the same link", (await svc(`SELECT public.report_parent_link_token($1) t`, [AN]))[0].t, token);
  eq("anon reads the child's name", (await callAs(null, `SELECT public.parent_link_child($1) c`, [token], "anon")).c, { name: "An Nguyen" });
  eq("a wrong token: nothing", (await callAs(null, `SELECT public.parent_link_child($1) c`, ["0".repeat(32)], "anon")).c, null);
  const rows = await as(null, () => db.query(`SELECT report_id, class_part, part FROM public.lesson_reports_by_parent_link($1, 20, NULL)`, [token]), "anon");
  ok("anon reads An's reports", rows.rows.length >= 4, String(rows.rows.length));
  const r = rows.rows[0];
  ok("the class part, cleaned (no staff gaps)", r.class_part.lesson?.title === "Animals" && !("gaps" in r.class_part), canon(r.class_part));
  ok("An's own part only, cleaned (no evidence)", r.part?.highlight === `well done ${AN.slice(0, 4)}` && !("evidence" in r.part), canon(r.part));
  refused("a wrong token reads nothing", await tryAs(null, `SELECT * FROM public.lesson_reports_by_parent_link($1)`, ["f".repeat(32)], "anon"), /Link not found/);
  refused("a malformed token reads nothing", await tryAs(null, `SELECT * FROM public.lesson_reports_by_parent_link($1)`, ["x"], "anon"), /Link not found/);
  // photos
  const [{ id: PH }] = await q(`INSERT INTO public.lesson_report_photos (session_id, storage_path) VALUES ($1, 'c/s/a.jpg') RETURNING id`, [S2]);
  await q(`UPDATE public.lesson_reports SET photo_ids = ARRAY[$1::uuid] WHERE session_id = $2`, [PH, S2]);
  eq("a shared photo of An's lesson, by link", (await svc(`SELECT public.lesson_report_file_by_link($1, 'photo', $2) f`, [token, PH]))[0].f, { bucket: "lesson-photos", path: "c/s/a.jpg" });
  const [{ id: OTHER_CLS }] = await q(`INSERT INTO public.classes (name) VALUES ('Mars') RETURNING id`);
  const [{ id: SM }] = await q(`INSERT INTO public.sessions (class_id, date) VALUES ($1, $2) RETURNING id`, [OTHER_CLS, today]);
  await q(`INSERT INTO public.lesson_reports (session_id, class_id, class_part, approved_by) VALUES ($1, $2, '{}', $3)`, [SM, OTHER_CLS, TEACHER]);
  const [{ id: PH2 }] = await q(`INSERT INTO public.lesson_report_photos (session_id, storage_path) VALUES ($1, 'c/m/b.jpg') RETURNING id`, [SM]);
  await q(`UPDATE public.lesson_reports SET photo_ids = ARRAY[$1::uuid] WHERE session_id = $2`, [PH2, SM]);
  eq("another class's photo: nothing", (await svc(`SELECT public.lesson_report_file_by_link($1, 'photo', $2) f`, [token, PH2]))[0].f, null);
  refused("anon cannot ask for files by link directly", await tryAs(null, `SELECT public.lesson_report_file_by_link($1, 'photo', $2)`, [token, PH], "anon"), /permission denied/);
  eq("a renewed link: the old one stops", [(await callAs(ADMIN, `SELECT public.report_parent_link_renew($1) r`, [AN])).r,
    (await callAs(null, `SELECT public.parent_link_child($1) c`, [token], "anon")).c], [true, null]);
}

console.log("=== refresh claim ===");
{
  const a = (await svc(`SELECT public.zalo_claim_refresh() c`))[0].c;
  const b = (await svc(`SELECT public.zalo_claim_refresh() c`))[0].c;
  eq("one caller holds it; the next gets nothing", [a?.refresh_token, b], ["rt1", null]);
  refused("an admin cannot claim it", await tryAs(ADMIN, `SELECT public.zalo_claim_refresh()`), /permission denied/);
  await callAs(ADMIN, `SELECT public.zalo_reports_save('99999999')`);
  const s = (await callAs(ADMIN, `SELECT public.zalo_reports_status() s`)).s;
  eq("another Zalo app: the old tokens go, mode off", [s.connected, s.mode], [false, "off"]);
}

console.log("=== an approval never fails because of Zalo ===");
{
  await svc(`UPDATE public.zalo_oa SET refresh_token = 'rt2', mode = 'live'`);
  await q(`ALTER TABLE public.zalo_report_sends ADD CONSTRAINT break_it CHECK (attempts < 0) NOT VALID`);
  let err = null;
  try { await approve(await lesson(), [AN]); } catch (e) { err = e.message; }
  ok("the queue failing does not stop the approval", err === null, err ?? "");
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
