// Read-only report flow state (onboarding progress + homework status & last graded score):
// supabase/migrations/20261221050000_parent_report_flow_state.sql (owner, 21 Dec 2026).
// Runs on top of zalo_lesson_reports, parent_push_alerts, parent_link_signup, and zalo_bot_reports.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const MIGS = process.argv.slice(2);
const ZALO = MIGS.find((f) => f.includes("zalo_lesson_reports"));
const PUSH = MIGS.find((f) => f.includes("parent_push_alerts"));
const SIGNUP = MIGS.find((f) => f.includes("parent_link_signup"));
const ZALOBOT = MIGS.find((f) => f.includes("zalo_bot_reports"));
const MINE_FILE = MIGS.find((f) => f.includes("parent_report_flow_state"));
if (!ZALO || !PUSH || !SIGNUP || !ZALOBOT || !MINE_FILE) {
  console.log("usage: parent-report-flow-state.test.mjs <zalo_lesson_reports> <parent_push_alerts> <parent_link_signup> <zalo_bot_reports> <parent_report_flow_state>");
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
  CREATE TABLE public.class_highlights (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), class_id uuid NOT NULL REFERENCES public.classes(id),
    session_id uuid REFERENCES public.sessions(id), storage_path text NOT NULL, title text, caption_vi text, caption_en text,
    student_ids uuid[] NOT NULL DEFAULT '{}', duration_seconds integer, status text NOT NULL DEFAULT 'pending',
    show_until date, created_at timestamptz NOT NULL DEFAULT now());
  CREATE TABLE public.lesson_monitor_child_consents (student_id uuid PRIMARY KEY REFERENCES public.students(id),
    status text NOT NULL CHECK (status IN ('granted', 'withdrawn')));
  CREATE TABLE public.homeworks (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), class_id uuid NOT NULL REFERENCES public.classes(id),
    title text NOT NULL, due_date date, body text, created_at timestamptz NOT NULL DEFAULT now());
  CREATE TABLE public.homework_submissions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), homework_id uuid NOT NULL REFERENCES public.homeworks(id),
    student_id uuid NOT NULL REFERENCES public.students(id), status text NOT NULL DEFAULT 'pending', grade text,
    submission_text text, teacher_feedback text, submitted_at timestamptz, graded_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
  GRANT SELECT ON ALL TABLES IN SCHEMA public TO authenticated;
  GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
`;

const U_FAM1 = "33333333-3333-3333-3333-333333333333";
const U_FAM2 = "44444444-4444-4444-4444-444444444444";
const DEV_KNOWN = "a".repeat(64);
const DEV_OTHER = "b".repeat(64);

const db = new PGlite();
await db.exec(PRELUDE);
await db.exec(`INSERT INTO public.user_roles VALUES ('${U_FAM1}', 'family'), ('${U_FAM2}', 'family')`);
for (const file of [ZALO, PUSH, SIGNUP, ZALOBOT]) await db.exec(readFileSync(file, "utf8"));

const MINE = readFileSync(MINE_FILE, "utf8");
{
  let a = null, b = null;
  try { await db.exec(MINE); } catch (e) { a = e.message; }
  try { await db.exec(MINE); } catch (e) { b = e.message; }
  ok("installs cleanly", a === null, a ?? "");
  ok("installs idempotently a second time", b === null, b ?? "");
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
const svc1 = async (s, p) => (await as(null, () => db.query(s, p), "service_role")).rows[0];

const [{ id: CLS }] = await q(`INSERT INTO public.classes (name) VALUES ('Movers') RETURNING id`);
const [{ id: F1 }] = await q(`INSERT INTO public.families (name, primary_user_id) VALUES ('Le', $1) RETURNING id`, [U_FAM1]);
const [{ id: F2 }] = await q(`INSERT INTO public.families (name, primary_user_id) VALUES ('Tran', $1) RETURNING id`, [U_FAM2]);
const [{ id: KHOI }] = await q(`INSERT INTO public.students (family_id, full_name) VALUES ($1, 'Le Minh Khoi') RETURNING id`, [F1]);
const [{ id: BAO }] = await q(`INSERT INTO public.students (family_id, full_name) VALUES ($1, 'Tran Gia Bao') RETURNING id`, [F2]);
await q(`INSERT INTO public.enrollments (student_id, class_id, start_date) VALUES ($1, $2, '2026-01-01')`, [KHOI, CLS]);

const [{ id: HW1 }] = await q(`INSERT INTO public.homeworks (class_id, title, due_date) VALUES ($1, 'Unit 8 Workbook', '2026-12-25') RETURNING id`, [CLS]);
const [{ id: HW2 }] = await q(`INSERT INTO public.homeworks (class_id, title, due_date) VALUES ($1, 'Unit 7 Clock Quiz', '2026-12-18') RETURNING id`, [CLS]);
await q(
  `INSERT INTO public.homework_submissions (homework_id, student_id, status, grade, submission_text, teacher_feedback, submitted_at, graded_at)
   VALUES ($1, $2, 'graded', '9.5/10', 'PRIVATE_SUBMISSION_SECRET', 'PRIVATE_FEEDBACK_SECRET', '2026-12-17T10:00:00Z', '2026-12-18T11:00:00Z')`,
  [HW2, KHOI],
);

const T_KHOI = (await svc1(`SELECT public.report_parent_link_token($1) t`, [KHOI])).t;

// Security: internal helper locked to service_role; signed-in helper blocked for anon and other families
refused("anon cannot call _student_report_homework_state", await tryAs(null, `SELECT public._student_report_homework_state($1)`, [KHOI], "anon"), /permission denied/);
refused("authenticated cannot call _student_report_homework_state", await tryAs(U_FAM1, `SELECT public._student_report_homework_state($1)`, [KHOI]), /permission denied/);
refused("anon cannot call get_student_report_homework_state", await tryAs(null, `SELECT public.get_student_report_homework_state($1)`, [KHOI], "anon"), /permission denied/);
refused("other family cannot read Khoi's homework state", await tryAs(U_FAM2, `SELECT public.get_student_report_homework_state($1)`, [KHOI]), /Not your child/);

// Invalid / malformed tokens return null
eq("bad token returns null", (await callAs(null, `SELECT public.parent_link_report_state('not-valid', NULL) j`, [], "anon")).j, null);
eq("unknown token returns null", (await callAs(null, `SELECT public.parent_link_report_state($1, NULL) j`, ["0".repeat(32)], "anon")).j, null);

// Brand-new parent: has_app_login=false, push_phones=0, zalo_connected=0, homework statuses + last score present, NO secrets leaked
{
  const j = (await callAs(null, `SELECT public.parent_link_report_state($1, $2) j`, [T_KHOI, DEV_KNOWN], "anon")).j;
  const serialized = JSON.stringify(j);
  ok("never leaks submission_text or teacher_feedback", !serialized.includes("PRIVATE_SUBMISSION_SECRET") && !serialized.includes("PRIVATE_FEEDBACK_SECRET"));
  eq("initial onboarding flags are false/0",
    { login: j.has_app_login, known: j.this_device_known, push: j.push_phones, zalo: j.zalo_connected },
    { login: false, known: false, push: 0, zalo: 0 });
  eq("last_homework_score picks latest graded homework",
    { id: j.last_homework_score.homework_id, title: j.last_homework_score.title, grade: j.last_homework_score.grade },
    { id: HW2, title: "Unit 7 Clock Quiz", grade: "9.5/10" });
  eq("homework_statuses contains both pending and graded homeworks",
    { hw1: j.homework_statuses[HW1].status, hw2: j.homework_statuses[HW2].status, hw2Grade: j.homework_statuses[HW2].grade },
    { hw1: "pending", hw2: "graded", hw2Grade: "9.5/10" });
}

// After app sign-in + push alert + Zalo bot connection
await svc1(`SELECT public.parent_link_signup_note($1, $2, 'iPhone', false)`, [KHOI, DEV_KNOWN]);
await q(`INSERT INTO public.parent_push_subs (student_id, endpoint, p256dh, auth, device) VALUES ($1, 'https://fcm.googleapis.com/fcm/send/abc', $2, $3, 'Android')`,
  [KHOI, "A".repeat(87), "B".repeat(22)]);
const [{ id: CHAT }] = await q(`INSERT INTO public.zalo_bot_chats (bot, chat_id) VALUES (1, 'zalo-chat-1') RETURNING id`);
await q(`INSERT INTO public.zalo_bot_links (chat, student_id) VALUES ($1, $2)`, [CHAT, KHOI]);

{
  const jKnown = (await callAs(null, `SELECT public.parent_link_report_state($1, $2) j`, [T_KHOI, DEV_KNOWN], "anon")).j;
  eq("reflects known device, push count, and zalo count",
    { login: jKnown.has_app_login, known: jKnown.this_device_known, push: jKnown.push_phones, zalo: jKnown.zalo_connected },
    { login: true, known: true, push: 1, zalo: 1 });
  const jOther = (await callAs(null, `SELECT public.parent_link_report_state($1, $2) j`, [T_KHOI, DEV_OTHER], "anon")).j;
  eq("other browser sees has_app_login=true, this_device_known=false",
    { login: jOther.has_app_login, known: jOther.this_device_known },
    { login: true, known: false });
}

// Signed-in family reader works for own child
{
  const j = (await callAs(U_FAM1, `SELECT public.get_student_report_homework_state($1) j`, [KHOI])).j;
  eq("signed-in family reads own child's last score and statuses",
    { grade: j.last_homework_score.grade, hw1: j.homework_statuses[HW1].status },
    { grade: "9.5/10", hw1: "pending" });
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
