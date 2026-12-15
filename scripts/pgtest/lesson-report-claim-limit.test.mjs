// Verifies lesson_report_claim caps automatic server builds (p_auto=true) at 2 per Hanoi day,
// while allowing teachers up to 8 total builds per lesson per Hanoi day (refusing the 9th).
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const MIGS = process.argv.slice(2);
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };

const db = new PGlite();
await db.exec(`
  CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
  CREATE SCHEMA auth;
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $f$ SELECT NULLIF(current_setting('test.uid', true), '')::uuid $f$;
  GRANT USAGE ON SCHEMA auth, public TO anon, authenticated, service_role;
  CREATE TYPE public.app_role AS ENUM ('admin','teacher','family','student');
  CREATE TABLE public.user_roles (user_id uuid NOT NULL, role public.app_role NOT NULL);
  CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
    $f$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $f$;
  CREATE FUNCTION public.is_teacher_of_class(uuid, uuid) RETURNS boolean LANGUAGE sql STABLE AS $f$ SELECT true $f$;
  CREATE FUNCTION public.can_view_student(uuid, uuid) RETURNS boolean LANGUAGE sql STABLE AS $f$ SELECT false $f$;
  CREATE FUNCTION public.award_homework_points(uuid, uuid, integer, text) RETURNS void LANGUAGE sql AS $f$ SELECT NULL $f$;
  CREATE SCHEMA storage;
  CREATE TABLE storage.buckets (id text PRIMARY KEY, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  CREATE TABLE storage.objects (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bucket_id text, name text);
  CREATE TABLE public.teachers (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, full_name text);
  CREATE TABLE public.teaching_assistants (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, full_name text);
  CREATE TABLE public.classes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text, default_teacher_id uuid REFERENCES public.teachers(id));
  CREATE TABLE public.sessions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), class_id uuid REFERENCES public.classes(id), date date, teacher_id uuid REFERENCES public.teachers(id));
  CREATE TABLE public.session_participants (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), session_id uuid, participant_type text, teaching_assistant_id uuid);
  CREATE TABLE public.class_teaching_assistants (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), class_id uuid, teaching_assistant_id uuid);
  CREATE TABLE public.students (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), full_name text);
  CREATE TABLE public.enrollments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), student_id uuid, class_id uuid, start_date date, end_date date);
  CREATE TABLE public.homeworks (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), class_id uuid, title text, body text, due_date date, submission_type text, created_by uuid);
  CREATE TABLE public.homework_submissions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), homework_id uuid, student_id uuid, status text, grade text, submitted_at timestamptz);
  CREATE TABLE public.student_work (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), student_id uuid, storage_path text, is_teamwork boolean DEFAULT false, member_student_ids uuid[] DEFAULT '{}');
  CREATE TABLE public.lesson_monitor_reports (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), recording_id uuid);
  GRANT SELECT ON ALL TABLES IN SCHEMA public TO authenticated;
  GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
`);
for (const m of MIGS) await db.exec(readFileSync(m, "utf8"));

const ADMIN = "11111111-1111-1111-1111-111111111111";
await db.query(`INSERT INTO public.user_roles VALUES ($1, 'admin')`, [ADMIN]);
const cls = (await db.query(`INSERT INTO public.classes (name) VALUES ('Venus') RETURNING id`)).rows[0].id;
const ses = (await db.query(`INSERT INTO public.sessions (class_id, date) VALUES ($1, current_date) RETURNING id`, [cls])).rows[0].id;

async function claim(auto = false, twoArg = false) {
  await db.exec("BEGIN");
  await db.query(`SELECT set_config('test.uid', $1, true)`, [ADMIN]);
  await db.exec("SET LOCAL ROLE authenticated");
  try {
    const sql = twoArg
      ? `SELECT public.lesson_report_claim($1, false) run`
      : `SELECT public.lesson_report_claim($1, false, $2) run`;
    const params = twoArg ? [ses] : [ses, auto];
    const r = (await db.query(sql, params)).rows[0].run;
    await db.exec("COMMIT");
    return r;
  } catch (e) {
    await db.exec("ROLLBACK");
    throw e;
  }
}

// 2 automatic overnight builds allowed
const r1 = await claim(true);
await db.query(`UPDATE public.lesson_report_drafts SET status = 'ready', finished_at = now() WHERE session_id = $1`, [ses]);
const r2 = await claim(true);
await db.query(`UPDATE public.lesson_report_drafts SET status = 'ready', finished_at = now() WHERE session_id = $1`, [ses]);
ok("allows up to 2 automatic builds in a Hanoi day", r1 === 1 && r2 === 2, `${r1}, ${r2}`);

// 3rd automatic build is refused!
let errAuto3 = null;
try { await claim(true); } catch (e) { errAuto3 = e.message; }
ok("refuses 3rd automatic build on the same Hanoi day", /limit \(2\)/.test(errAuto3 ?? ""), errAuto3 ?? "allowed");

// Teacher manual builds (including legacy 2-arg call) still work up to total 8
let lastRun = 2;
for (let i = 3; i <= 8; i++) {
  lastRun = await claim(false, i === 3);
  await db.query(`UPDATE public.lesson_report_drafts SET status = 'ready', finished_at = now() WHERE session_id = $1`, [ses]);
}
ok("teacher manual builds still work after auto cap, up to 8 total/day", lastRun === 8, String(lastRun));

let err9 = null;
try { await claim(false); } catch (e) { err9 = e.message; }
ok("refuses the 9th total build in the same Hanoi day", /8 times today/.test(err9 ?? ""), err9 ?? "allowed");

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
