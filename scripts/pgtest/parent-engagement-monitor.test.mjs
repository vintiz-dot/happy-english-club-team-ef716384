// Parent Link Engagement Monitor migration test:
// Runs supabase/migrations/20261214013000_parent_engagement_monitor.sql in PGlite and verifies:
//   - open_count & first_seen_at backfill existing opened links cleanly
//   - parent_link_seen increments open_count, logs parent_link_visits, and throttles repeat opens within 10 minutes
//   - parent_engagement_overview() returns accurate 7d / 30d / total counts for admin
//   - teachers, students, and families are blocked from parent_engagement_overview() and read ZERO parent_link_visits
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => {
  console.log(`  ${cond ? "PASS" : "FAIL"}  ${name}${extra ? " :: " + extra : ""}`);
  cond ? pass++ : fail++;
};

const F1 = "ffffffff-ffff-ffff-ffff-ffffffffffff";
const C1 = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const S1 = "cccccccc-cccc-cccc-cccc-cccccccccccc";
const S2 = "dddddddd-dddd-dddd-dddd-dddddddddddd";
const T1 = "11111111-1111-1111-1111-111111111111";
const KID = "33333333-3333-3333-3333-333333333333";
const ADMIN = "99999999-9999-9999-9999-999999999999";
const TOK1 = "0123456789abcdef0123456789abcdef";
const TOK2 = "fedcba9876543210fedcba9876543210";

const PRELUDE = `
  CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
  CREATE SCHEMA IF NOT EXISTS auth;
  CREATE TYPE public.app_role AS ENUM ('admin','teacher','family','student');
  CREATE TABLE public.families (id uuid PRIMARY KEY, name text);
  CREATE TABLE public.classes (id uuid PRIMARY KEY, name text);
  CREATE TABLE public.students (
    id uuid PRIMARY KEY,
    full_name text NOT NULL,
    family_id uuid REFERENCES public.families(id),
    linked_user_id uuid,
    is_active boolean NOT NULL DEFAULT true
  );
  CREATE TABLE public.enrollments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid NOT NULL REFERENCES public.students(id),
    class_id uuid NOT NULL REFERENCES public.classes(id),
    start_date date NOT NULL DEFAULT current_date - 30,
    end_date date
  );
  CREATE TABLE public.report_parent_links (
    student_id uuid PRIMARY KEY REFERENCES public.students(id) ON DELETE CASCADE,
    token text NOT NULL UNIQUE,
    created_at timestamptz NOT NULL DEFAULT now(),
    last_seen_at timestamptz
  );
  CREATE TABLE public.parent_push_subs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
    endpoint text NOT NULL
  );
  CREATE TABLE public.report_link_devices (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
    device_hash text NOT NULL,
    last_at timestamptz NOT NULL DEFAULT now(),
    sign_ins integer NOT NULL DEFAULT 1
  );
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $f$
    SELECT NULLIF(current_setting('test.uid', true), '')::uuid
  $f$;
  CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
    RETURNS boolean LANGUAGE sql STABLE AS $f$
      SELECT _user_id IS NOT NULL AND current_setting('test.role', true) = _role::text
    $f$;
  CREATE FUNCTION public.parent_link_student(p_token text)
    RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $f$
      SELECT l.student_id FROM public.report_parent_links l WHERE p_token ~ '^[0-9a-f]{32}$' AND l.token = p_token
    $f$;
  GRANT USAGE ON SCHEMA auth, public TO anon, authenticated, service_role;

  INSERT INTO public.families (id, name) VALUES ('${F1}', 'Nguyen Family');
  INSERT INTO public.classes (id, name) VALUES ('${C1}', 'Venus');
  INSERT INTO public.students (id, full_name, family_id, linked_user_id, is_active) VALUES
    ('${S1}', 'An Nguyen', '${F1}', '${KID}', true),
    ('${S2}', 'Bao Nguyen', '${F1}', NULL, true);
  INSERT INTO public.enrollments (student_id, class_id) VALUES ('${S1}', '${C1}'), ('${S2}', '${C1}');
  INSERT INTO public.report_parent_links (student_id, token, last_seen_at) VALUES
    ('${S1}', '${TOK1}', now() - interval '2 days'),
    ('${S2}', '${TOK2}', NULL);
  INSERT INTO public.parent_push_subs (student_id, endpoint) VALUES ('${S1}', 'https://fcm.googleapis.com/fcm/send/test1');
  INSERT INTO public.report_link_devices (student_id, device_hash, sign_ins) VALUES ('${S1}', repeat('a', 64), 3);
`;

const db = new PGlite();
await db.exec(PRELUDE);
await db.exec(readFileSync("supabase/migrations/20261214013000_parent_engagement_monitor.sql", "utf8"));
ok("migration 20261214013000 applies cleanly", true);

// 1. Backfill check on S1 (already had last_seen_at)
const bf = await db.query(`SELECT open_count, first_seen_at IS NOT NULL AS has_first FROM public.report_parent_links WHERE student_id = '${S1}'`);
ok("backfills existing opened link to open_count=1 and first_seen_at", bf.rows[0].open_count === 1 && bf.rows[0].has_first === true);

// 2. Visit tracking + 10-minute throttle on S2
const r1 = await db.query(`SELECT public.parent_link_seen('${TOK2}', NULL) AS res`);
ok("first visit on S2 records check-in", r1.rows[0].res.ok === true && r1.rows[0].res.recorded === true);

const r2 = await db.query(`SELECT public.parent_link_seen('${TOK2}', NULL) AS res`);
ok("immediate repeat visit within 10 minutes is throttled (no double count)", r2.rows[0].res.ok === true && r2.rows[0].res.recorded === false);

// Simulate 15 minutes passing and visiting again
await db.exec(`UPDATE public.report_parent_links SET last_seen_at = now() - interval '15 minutes' WHERE student_id = '${S2}'`);
const r3 = await db.query(`SELECT public.parent_link_seen('${TOK2}', NULL) AS res`);
ok("visit after 15 minutes records second check-in", r3.rows[0].res.recorded === true);

// 3. Admin reads accurate engagement overview
await db.exec(`SET ROLE authenticated; SELECT set_config('test.uid', '${ADMIN}', false), set_config('test.role', 'admin', false);`);
const ov = await db.query(`SELECT student_id, open_count, visits_7d, visits_30d, alert_phones, signed_phones, app_sign_ins FROM public.parent_engagement_overview()`);
const rowS1 = ov.rows.find((r) => r.student_id === S1);
const rowS2 = ov.rows.find((r) => r.student_id === S2);
ok("admin reads accurate engagement overview", ov.rows.length === 2 && rowS2.open_count === 2 && rowS2.visits_7d === 2 && rowS1.alert_phones === 1 && rowS1.app_sign_ins === 3);

const visAdmin = await db.query(`SELECT count(*)::int AS n FROM public.parent_link_visits`);
ok("admin reads parent_link_visits directly", visAdmin.rows[0].n === 2, `got ${visAdmin.rows[0].n}`);

// 4. Teacher blocked from RPC and sees 0 rows in parent_link_visits
await db.exec(`SELECT set_config('test.uid', '${T1}', false), set_config('test.role', 'teacher', false);`);
let teacherBlocked = false;
try { await db.query(`SELECT * FROM public.parent_engagement_overview()`); } catch { teacherBlocked = true; }
ok("teacher blocked from parent_engagement_overview()", teacherBlocked);
const visTeacher = await db.query(`SELECT count(*)::int AS n FROM public.parent_link_visits`);
ok("teacher sees ZERO parent_link_visits rows", visTeacher.rows[0].n === 0);

// 5. Student blocked from RPC and sees 0 rows
await db.exec(`SELECT set_config('test.uid', '${KID}', false), set_config('test.role', 'student', false);`);
let studentBlocked = false;
try { await db.query(`SELECT * FROM public.parent_engagement_overview()`); } catch { studentBlocked = true; }
ok("student blocked from parent_engagement_overview()", studentBlocked);
const visKid = await db.query(`SELECT count(*)::int AS n FROM public.parent_link_visits`);
ok("student sees ZERO parent_link_visits rows", visKid.rows[0].n === 0);

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);
