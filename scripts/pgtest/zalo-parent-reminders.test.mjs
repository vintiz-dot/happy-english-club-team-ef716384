// Pre-class homework check, 2-hour Zalo reminders, and custom parent broadcasts migration test.
// Verifies:
//   - migration 20261214020000 applies cleanly
//   - zalo_preclass_settings starts with enabled = false (never sends automatically without owner switch)
//   - preclass_homework_checks lets class teachers & admins write, blocks other-class teachers & students
//   - zalo_preclass_queue_due respects enabled=false for automatic ticks, queues on manual session_id, and deduplicates
//   - zalo_custom_broadcasts is admin-read only
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => {
  console.log(`  ${cond ? "PASS" : "FAIL"}  ${name}${extra ? " :: " + extra : ""}`);
  cond ? pass++ : fail++;
};

const C1 = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const C2 = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
const S1 = "cccccccc-cccc-cccc-cccc-cccccccccccc";
const SESS1 = "eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee";
const CHAT1 = "12121212-1212-1212-1212-121212121212";
const T1 = "11111111-1111-1111-1111-111111111111"; // teaches C1
const T2 = "22222222-2222-2222-2222-222222222222"; // teaches C2 only
const KID = "33333333-3333-3333-3333-333333333333";
const ADMIN = "99999999-9999-9999-9999-999999999999";

const PRELUDE = `
  CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
  CREATE SCHEMA IF NOT EXISTS auth;
  CREATE TYPE public.app_role AS ENUM ('admin','teacher','family','student');
  CREATE TABLE public.classes (id uuid PRIMARY KEY, name text);
  CREATE TABLE public.students (id uuid PRIMARY KEY, full_name text NOT NULL, is_active boolean NOT NULL DEFAULT true);
  CREATE TABLE public.sessions (
    id uuid PRIMARY KEY,
    class_id uuid NOT NULL REFERENCES public.classes(id),
    date date NOT NULL,
    start_time time NOT NULL,
    status text NOT NULL DEFAULT 'Scheduled'
  );
  CREATE TABLE public.enrollments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    class_id uuid NOT NULL REFERENCES public.classes(id),
    student_id uuid NOT NULL REFERENCES public.students(id),
    start_date date NOT NULL DEFAULT current_date - 30,
    end_date date
  );
  CREATE TABLE public.homework_submissions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid NOT NULL REFERENCES public.students(id),
    submitted_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE TABLE public.zalo_bot_chats (
    id uuid PRIMARY KEY,
    bot smallint NOT NULL DEFAULT 1,
    chat_id text NOT NULL,
    blocked_at timestamptz
  );
  CREATE TABLE public.zalo_bot_links (
    chat uuid NOT NULL REFERENCES public.zalo_bot_chats(id),
    student_id uuid NOT NULL REFERENCES public.students(id),
    PRIMARY KEY (chat, student_id)
  );
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $f$
    SELECT NULLIF(current_setting('test.uid', true), '')::uuid
  $f$;
  CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
    RETURNS boolean LANGUAGE sql STABLE AS $f$
      SELECT _user_id IS NOT NULL AND current_setting('test.role', true) = _role::text
    $f$;
  CREATE FUNCTION public.is_teacher_of_class(user_id uuid, class_id uuid)
    RETURNS boolean LANGUAGE sql STABLE AS $f$
      SELECT (user_id = '${T1}'::uuid AND class_id = '${C1}'::uuid)
          OR (user_id = '${T2}'::uuid AND class_id = '${C2}'::uuid)
    $f$;
  GRANT USAGE ON SCHEMA auth, public TO anon, authenticated, service_role;
  GRANT SELECT ON public.sessions, public.classes, public.students TO authenticated;

  INSERT INTO public.classes (id, name) VALUES ('${C1}', 'Venus'), ('${C2}', 'Jupiter');
  INSERT INTO public.students (id, full_name, is_active) VALUES ('${S1}', 'An Nguyen', true);
  INSERT INTO public.sessions (id, class_id, date, start_time, status)
    VALUES ('${SESS1}', '${C1}', (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date, '17:30:00', 'Scheduled');
  INSERT INTO public.enrollments (class_id, student_id) VALUES ('${C1}', '${S1}');
  INSERT INTO public.zalo_bot_chats (id, bot, chat_id) VALUES ('${CHAT1}', 1, 'zalo-chat-1');
  INSERT INTO public.zalo_bot_links (chat, student_id) VALUES ('${CHAT1}', '${S1}');
`;

const db = new PGlite();
await db.exec(PRELUDE);
await db.exec(readFileSync("supabase/migrations/20261214020000_zalo_parent_reminders_and_broadcasts.sql", "utf8"));
ok("migration 20261214020000 applies cleanly", true);

// 1. Default setting is OFF
const defSet = await db.query(`SELECT enabled, hours_before FROM public.zalo_preclass_settings WHERE id = 1`);
ok("zalo_preclass_settings defaults to enabled=false, hours_before=2", defSet.rows[0].enabled === false && defSet.rows[0].hours_before === 2);

// 2. Automatic tick queues 0 rows while disabled
const q0 = await db.query(`SELECT public.zalo_preclass_queue_due(NULL) AS n`);
ok("automatic tick queues 0 rows when disabled", q0.rows[0].n === 0);

// 3. Class teacher T1 can upsert preclass_homework_checks for C1 session
await db.exec(`SET ROLE authenticated; SELECT set_config('test.uid', '${T1}', false), set_config('test.role', 'teacher', false);`);
await db.exec(`
  INSERT INTO public.preclass_homework_checks (session_id, student_id, homework_status, needs_parent_help, parent_help_note)
  VALUES ('${SESS1}', '${S1}', 'not_done', true, 'Review Unit 4 words');
`);
const t1Read = await db.query(`SELECT homework_status, needs_parent_help FROM public.preclass_homework_checks`);
ok("class teacher writes & reads homework check", t1Read.rows.length === 1 && t1Read.rows[0].homework_status === "not_done" && t1Read.rows[0].needs_parent_help === true);

// 4. Other-class teacher T2 sees 0 rows
await db.exec(`SELECT set_config('test.uid', '${T2}', false), set_config('test.role', 'teacher', false);`);
const t2Read = await db.query(`SELECT count(*)::int AS n FROM public.preclass_homework_checks`);
ok("other-class teacher sees ZERO homework checks", t2Read.rows[0].n === 0);

// 5. Student sees 0 rows and cannot toggle preclass settings
await db.exec(`SELECT set_config('test.uid', '${KID}', false), set_config('test.role', 'student', false);`);
const kidRead = await db.query(`SELECT count(*)::int AS n FROM public.preclass_homework_checks`);
ok("student sees ZERO homework checks", kidRead.rows[0].n === 0);
let kidBlocked = false;
try { await db.query(`SELECT public.zalo_preclass_settings_set(true, 2)`); } catch { kidBlocked = true; }
ok("student blocked from changing preclass settings", kidBlocked);

// 6. Manual queue for SESS1 captures homework check & deduplicates on second call
await db.exec(`RESET ROLE;`);
const q1 = await db.query(`SELECT public.zalo_preclass_queue_due('${SESS1}') AS n`);
const q2 = await db.query(`SELECT public.zalo_preclass_queue_due('${SESS1}') AS n`);
const queued = await db.query(`SELECT homework_status, needs_parent_help, parent_help_note FROM public.zalo_preclass_sends WHERE session_id = '${SESS1}'`);
ok("manual session queue inserts 1 row with homework status and deduplicates", q1.rows[0].n === 1 && q2.rows[0].n === 0 && queued.rows[0].homework_status === "not_done" && queued.rows[0].needs_parent_help === true);

// 7. Admin can toggle settings and read filtered broadcast logs
await db.exec(`RESET ROLE;`);
await db.exec(`
  INSERT INTO public.zalo_custom_broadcasts (title, message_text, target_scope, target_family_ids, filter_config, filter_summary, recipient_chats, sent_count, status)
  VALUES ('Tuition', 'Please settle tuition', 'filtered', ARRAY['${S1}'::uuid], '{"tuition_status":"unpaid_any","tuition_month":"2026-12"}'::jsonb, 'All parents · Tuition unpaid or partial (2026-12)', 4, 4, 'sent');
`);
await db.exec(`SET ROLE authenticated; SELECT set_config('test.uid', '${ADMIN}', false), set_config('test.role', 'admin', false);`);
const admSet = await db.query(`SELECT public.zalo_preclass_settings_set(true, 3) AS res`);
ok("admin can update preclass reminder settings", admSet.rows[0].res.enabled === true && admSet.rows[0].res.hours_before === 3);
const admBc = await db.query(`SELECT target_scope, filter_summary, filter_config->>'tuition_status' AS ts FROM public.zalo_custom_broadcasts`);
ok("admin reads filtered broadcast history with filter_config & filter_summary", admBc.rows.length === 1 && admBc.rows[0].target_scope === "filtered" && admBc.rows[0].ts === "unpaid_any");

await db.exec(`SELECT set_config('test.uid', '${KID}', false), set_config('test.role', 'student', false);`);
const kidBc = await db.query(`SELECT count(*)::int AS n FROM public.zalo_custom_broadcasts`);
ok("student sees ZERO custom broadcast rows", kidBc.rows[0].n === 0);

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);
