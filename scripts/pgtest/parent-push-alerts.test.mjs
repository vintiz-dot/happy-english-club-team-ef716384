// Parent phone alerts: supabase/migrations/20261209230000_parent_push_alerts.sql (owner, 9 Dec 2026, card
// "Free: family page + phone alerts"). Runs on top of 20261209200000_zalo_lesson_reports.sql (the child's secret link).
//
// Holds:
//   - it installs, and a second time; anon reads no table, and calls only the page's three functions by a token;
//   - subscribe: a good token and a push-service endpoint only; a wrong token, a strange host, bad keys refused;
//     the same phone again updates, siblings on one phone are two rows; at most 10 phones per child;
//   - seen: notes the visit, says whether this phone is on; unsubscribe turns it off;
//   - an approval queues one alert per child WITH a phone, none for a child without; a re-approval nothing new;
//     an old lesson nothing; an approval never fails because of the queue;
//   - claim: the child's phones and link token; no phones any more -> failed with why; 48 h -> expired;
//     a stuck 'sending' -> failed;
//   - done: sent with the count; a gone phone deleted; retry with back-off then failed; a phone refused 10 times deleted;
//   - admin: the overview and a child's link, admins only; renewing a link drops its phones.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const MIGS = process.argv.slice(2);
const ZALO = MIGS.find((f) => f.includes("zalo_lesson_reports"));
const MINE_FILE = MIGS.find((f) => f.includes("parent_push_alerts"));
if (!ZALO || !MINE_FILE) { console.log("usage: parent-push-alerts.test.mjs <zalo_lesson_reports.sql> <parent_push_alerts.sql>"); console.log("0 passed, 1 failed"); process.exit(1); }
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
await db.exec(readFileSync(ZALO, "utf8"));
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
const anon = async (s, p) => (await as(null, () => db.query(s, p), "anon")).rows[0];
const svc = async (s, p) => (await as(null, () => db.query(s, p), "service_role")).rows;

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
async function approve(S, kids) {
  await q(`INSERT INTO public.lesson_reports (session_id, class_id, class_part, approved_by)
           VALUES ($1, $2, '{"lesson":{"title":"Animals"}}', $3)
           ON CONFLICT (session_id) DO UPDATE SET approved_at = now()`, [S, CLS, TEACHER]);
  const [{ id: R }] = await q(`SELECT id FROM public.lesson_reports WHERE session_id = $1`, [S]);
  await q(`DELETE FROM public.lesson_report_students WHERE report_id = $1`, [R]);
  for (const k of kids) await q(`INSERT INTO public.lesson_report_students (report_id, student_id, part) VALUES ($1, $2, '{}')`, [R, k]);
  return R;
}
const sends = async () => q(`SELECT s.state, st.full_name n, s.phones, s.last_error FROM public.parent_push_sends s JOIN public.students st ON st.id = s.student_id ORDER BY s.queued_at, st.full_name`);

const P256 = "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4";
const AUTH = "BTBZMqHH6r4Tts7J_aSIgg";
const PHONE1 = "https://fcm.googleapis.com/fcm/send/phone-one";
const PHONE2 = "https://web.push.apple.com/QGuR2x8-phone-two";

// Links: made by the admin, as the Fix it list does.
const tok = async (s) => (await callAs(ADMIN, `SELECT public.parent_link_for_student($1) t`, [s])).t;
const T_AN = await tok(AN), T_BAO = await tok(BAO), T_CHI = await tok(CHI);

console.log("=== who may do what ===");
{
  refused("anon cannot read the key", await tryAs(null, `SELECT * FROM public.parent_push_keys`, [], "anon"), /permission denied/);
  refused("an admin cannot read the key", await tryAs(ADMIN, `SELECT * FROM public.parent_push_keys`), /permission denied/);
  refused("anon cannot read phones", await tryAs(null, `SELECT * FROM public.parent_push_subs`, [], "anon"), /permission denied/);
  refused("an admin cannot read phones either", await tryAs(ADMIN, `SELECT endpoint FROM public.parent_push_subs`), /permission denied/);
  refused("anon cannot claim", await tryAs(null, `SELECT public.parent_push_claim(5)`, [], "anon"), /permission denied/);
  refused("an admin cannot claim (the sender does)", await tryAs(ADMIN, `SELECT public.parent_push_claim(5)`), /permission denied/);
  refused("anon cannot mark done", await tryAs(null, `SELECT public.parent_push_done(gen_random_uuid(), '{}', '{}', '{}')`, [], "anon"), /permission denied/);
  refused("anon cannot turn a token into a child", await tryAs(null, `SELECT public.parent_link_student($1)`, [T_AN], "anon"), /permission denied/);
  refused("a teacher cannot see the overview", await tryAs(TEACHER, `SELECT * FROM public.parent_links_overview()`), /Only an admin/);
  refused("a teacher cannot make a link", await tryAs(TEACHER, `SELECT public.parent_link_for_student($1)`, [AN]), /Only an admin/);
  refused("anon cannot make a link", await tryAs(null, `SELECT public.parent_link_for_student($1)`, [AN], "anon"), /permission denied/);
  ok("links are 32 hex and one per child", [T_AN, T_BAO, T_CHI].every((t) => /^[0-9a-f]{32}$/.test(t)) && new Set([T_AN, T_BAO, T_CHI]).size === 3);
  eq("asking again gives the same link", await tok(AN), T_AN);
}

console.log("=== the page: subscribe, seen, unsubscribe ===");
{
  eq("a wrong token: not ok", (await anon(`SELECT public.parent_link_seen($1) r`, ["0".repeat(32)])).r, { ok: false });
  eq("seen: ok, not on yet", (await anon(`SELECT public.parent_link_seen($1, $2) r`, [T_AN, PHONE1])).r, { ok: true, alerts_on: false });
  ok("the visit is noted", (await q(`SELECT last_seen_at FROM public.report_parent_links WHERE student_id = $1`, [AN]))[0].last_seen_at !== null);
  refused("a wrong token cannot subscribe", await tryAs(null, `SELECT public.parent_push_subscribe($1, $2, $3, $4)`, ["f".repeat(32), PHONE1, P256, AUTH], "anon"), /Link not found/);
  refused("a strange host is refused", await tryAs(null, `SELECT public.parent_push_subscribe($1, $2, $3, $4)`, [T_AN, "https://evil.example/x", P256, AUTH], "anon"), /not one the school sends to/);
  refused("a look-alike host is refused", await tryAs(null, `SELECT public.parent_push_subscribe($1, $2, $3, $4)`, [T_AN, "https://fcm.googleapis.com.evil.example/x", P256, AUTH], "anon"), /not one the school sends to/);
  refused("http is refused", await tryAs(null, `SELECT public.parent_push_subscribe($1, $2, $3, $4)`, [T_AN, "http://fcm.googleapis.com/fcm/send/x", P256, AUTH], "anon"), /not one the school sends to/);
  refused("bad keys are refused", await tryAs(null, `SELECT public.parent_push_subscribe($1, $2, $3, $4)`, [T_AN, PHONE1, "short", AUTH], "anon"), /keys look wrong/);
  eq("subscribe", (await anon(`SELECT public.parent_push_subscribe($1, $2, $3, $4, 'iPhone') r`, [T_AN, PHONE1, P256, AUTH])).r, { ok: true, alerts_on: true });
  eq("seen now says on for this phone", (await anon(`SELECT public.parent_link_seen($1, $2) r`, [T_AN, PHONE1])).r.alerts_on, true);
  eq("...and off for another phone", (await anon(`SELECT public.parent_link_seen($1, $2) r`, [T_AN, PHONE2])).r.alerts_on, false);
  await anon(`SELECT public.parent_push_subscribe($1, $2, $3, $4)`, [T_AN, PHONE1, P256, AUTH]);
  eq("the same phone again is one row", (await q(`SELECT count(*)::int n FROM public.parent_push_subs WHERE student_id = $1`, [AN]))[0].n, 1);
  await anon(`SELECT public.parent_push_subscribe($1, $2, $3, $4)`, [T_BAO, PHONE2, P256, AUTH]);
  await anon(`SELECT public.parent_push_subscribe($1, $2, $3, $4)`, [T_CHI, PHONE2, P256, AUTH]);
  eq("siblings on one phone: a row each", (await q(`SELECT count(*)::int n FROM public.parent_push_subs WHERE endpoint = $1`, [PHONE2]))[0].n, 2);
  for (let i = 0; i < 12; i++) await anon(`SELECT public.parent_push_subscribe($1, $2, $3, $4)`, [T_CHI, `https://fcm.googleapis.com/fcm/send/many-${i}`, P256, AUTH]);
  eq("at most 10 phones per child", (await q(`SELECT count(*)::int n FROM public.parent_push_subs WHERE student_id = $1`, [CHI]))[0].n, 10);
  await q(`DELETE FROM public.parent_push_subs WHERE student_id = $1`, [CHI]);
  eq("unsubscribe", (await anon(`SELECT public.parent_push_unsubscribe($1, $2) r`, [T_BAO, PHONE2])).r, { ok: true, alerts_on: false });
  eq("Bao has no phone now", (await q(`SELECT count(*)::int n FROM public.parent_push_subs WHERE student_id = $1`, [BAO]))[0].n, 0);
}

console.log("=== approvals queue alerts ===");
let R1;
{
  const S = await lesson();
  R1 = await approve(S, [AN, BAO, CHI]);
  eq("only the child with a phone is queued", await sends(), [{ state: "waiting", n: "An Nguyen", phones: null, last_error: null }]);
  await approve(S, [AN, BAO, CHI]);
  eq("a re-approval queues nothing new", (await sends()).length, 1);
  await approve(await lesson("2026-01-05"), [AN]);
  eq("an old lesson queues nothing", (await sends()).length, 1);
}

console.log("=== claim and done ===");
{
  await anon(`SELECT public.parent_push_subscribe($1, $2, $3, $4)`, [T_AN, PHONE2, P256, AUTH]);
  const jobs = (await svc(`SELECT public.parent_push_claim(10) j`))[0].j;
  eq("one job, An's two phones, An's link", [jobs.length, jobs[0].student_name, jobs[0].token, jobs[0].subs.length, jobs[0].class_name, jobs[0].lesson_date],
    [1, "An Nguyen", T_AN, 2, "Jupiter", today]);
  eq("it is now sending", (await sends())[0].state, "sending");
  eq("claiming again gives nothing", (await svc(`SELECT public.parent_push_claim(10) j`))[0].j, []);
  const [s1, s2] = jobs[0].subs.map((s) => s.id);
  await svc(`SELECT public.parent_push_done($1, $2, $3, '{}')`, [jobs[0].id, [s1], [s2]]);
  eq("sent to one phone", (await sends())[0], { state: "sent", n: "An Nguyen", phones: 1, last_error: null });
  eq("the gone phone is deleted, the good one kept", (await q(`SELECT endpoint FROM public.parent_push_subs WHERE student_id = $1`, [AN])).map((r) => r.endpoint), [PHONE1]);
  ok("the good phone is marked ok", (await q(`SELECT last_ok_at FROM public.parent_push_subs WHERE student_id = $1`, [AN]))[0].last_ok_at !== null);
}

console.log("=== retry, failure, housekeeping ===");
{
  const R = await approve(await lesson(), [AN]);
  let j = (await svc(`SELECT public.parent_push_claim(10) j`))[0].j[0];
  await svc(`SELECT public.parent_push_done($1, '{}', '{}', $2, 'busy', true)`, [j.id, [j.subs[0].id]]);
  const row = (await q(`SELECT state, attempts, next_try_at > now() later FROM public.parent_push_sends WHERE id = $1`, [j.id]))[0];
  eq("a passing fault waits to try again later", [row.state, row.attempts, row.later], ["waiting", 1, true]);
  await q(`UPDATE public.parent_push_sends SET attempts = 5, next_try_at = now() WHERE id = $1`, [j.id]);
  j = (await svc(`SELECT public.parent_push_claim(10) j`))[0].j[0];
  await svc(`SELECT public.parent_push_done($1, '{}', '{}', '{}', 'busy', true)`, [j.id]);
  eq("after 5 tries it fails", (await q(`SELECT state FROM public.parent_push_sends WHERE id = $1`, [j.id]))[0].state, "failed");

  await q(`UPDATE public.parent_push_subs SET fails = 9 WHERE student_id = $1`, [AN]);
  const R3 = await approve(await lesson(), [AN]);
  j = (await svc(`SELECT public.parent_push_claim(10) j`))[0].j[0];
  await svc(`SELECT public.parent_push_done($1, '{}', '{}', $2, 'forbidden')`, [j.id, [j.subs[0].id]]);
  eq("refused: failed with why", (await q(`SELECT state, last_error FROM public.parent_push_sends WHERE id = $1`, [j.id]))[0], { state: "failed", last_error: "forbidden" });
  eq("a phone refused 10 times is deleted", (await q(`SELECT count(*)::int n FROM public.parent_push_subs WHERE student_id = $1`, [AN]))[0].n, 0);

  await anon(`SELECT public.parent_push_subscribe($1, $2, $3, $4)`, [T_BAO, PHONE2, P256, AUTH]);
  const S4 = await lesson();
  await approve(S4, [BAO]);
  await anon(`SELECT public.parent_push_unsubscribe($1, $2)`, [T_BAO, PHONE2]);
  eq("no phone any more: nothing to send", (await svc(`SELECT public.parent_push_claim(10) j`))[0].j, []);
  eq("...failed with why", (await sends()).at(-1), { state: "failed", n: "Bao Tran", phones: null, last_error: "No phone has alerts on for this child any more" });

  await anon(`SELECT public.parent_push_subscribe($1, $2, $3, $4)`, [T_BAO, PHONE2, P256, AUTH]);
  await approve(await lesson(), [BAO]);
  await q(`UPDATE public.parent_push_sends SET queued_at = now() - interval '49 hours' WHERE state = 'waiting'`);
  await svc(`SELECT public.parent_push_claim(10)`);
  eq("waiting over 48 h: expired", (await sends()).filter((r) => r.state === "expired").length, 1);

  await approve(await lesson(), [BAO]);
  await svc(`SELECT public.parent_push_claim(10)`);
  await q(`UPDATE public.parent_push_sends SET claimed_at = now() - interval '20 minutes' WHERE state = 'sending'`);
  await svc(`SELECT public.parent_push_claim(10)`);
  eq("stuck sending: failed", (await q(`SELECT count(*)::int n FROM public.parent_push_sends WHERE state = 'sending'`))[0].n, 0);
}

console.log("=== admin ===");
{
  const rows = (await as(ADMIN, () => db.query(`SELECT * FROM public.parent_links_overview()`))).rows;
  eq("every active child, by family", rows.map((r) => [r.full_name, r.family_name, r.class_names, r.token !== null]),
    [["An Nguyen", "Nguyen", "Jupiter", true], ["Bao Tran", "Tran", "Jupiter", true], ["Chi Tran", "Tran", "Jupiter", true]]);
  eq("phones counted, last alert shown", rows.map((r) => [r.full_name, r.phones, r.last_alert_at !== null]),
    [["An Nguyen", 0, true], ["Bao Tran", 1, false], ["Chi Tran", 0, false]]);
  await callAs(ADMIN, `SELECT public.report_parent_link_renew($1)`, [BAO]);
  const t2 = await tok(BAO);
  ok("renew: a new link", t2 !== T_BAO && /^[0-9a-f]{32}$/.test(t2));
  eq("renew: the old link's phones are gone", (await q(`SELECT count(*)::int n FROM public.parent_push_subs WHERE student_id = $1`, [BAO]))[0].n, 0);
  eq("renew: the old link no longer works", (await anon(`SELECT public.parent_link_seen($1) r`, [T_BAO])).r, { ok: false });
}

console.log("=== an approval never fails because of alerts ===");
{
  await anon(`SELECT public.parent_push_subscribe($1, $2, $3, $4)`, [T_AN, PHONE1, P256, AUTH]);
  await q(`ALTER TABLE public.parent_push_sends ADD CONSTRAINT break_it CHECK (attempts < 0) NOT VALID`);
  let err = null;
  try { await approve(await lesson(), [AN]); } catch (e) { err = e.message; }
  ok("the queue failing does not stop the approval", err === null, err ?? "");
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
