// Verifies lesson_report_claim allows >6 builds in a Hanoi day (up to 15) and refuses the 16th.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const [BASE, MINE] = process.argv.slice(2);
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
await db.exec(readFileSync(BASE, "utf8"));
await db.exec(readFileSync(MINE, "utf8"));

const ADMIN = "11111111-1111-1111-1111-111111111111";
await db.query(`INSERT INTO public.user_roles VALUES ($1, 'admin')`, [ADMIN]);
const cls = (await db.query(`INSERT INTO public.classes (name) VALUES ('Venus') RETURNING id`)).rows[0].id;
const ses = (await db.query(`INSERT INTO public.sessions (class_id, date) VALUES ($1, current_date) RETURNING id`, [cls])).rows[0].id;

async function claim() {
  await db.exec("BEGIN");
  await db.query(`SELECT set_config('test.uid', $1, true)`, [ADMIN]);
  await db.exec("SET LOCAL ROLE authenticated");
  try {
    const r = (await db.query(`SELECT public.lesson_report_claim($1, false) run`, [ses])).rows[0].run;
    await db.exec("COMMIT");
    return r;
  } catch (e) {
    await db.exec("ROLLBACK");
    throw e;
  }
}

let lastRun = 0;
for (let i = 1; i <= 15; i++) {
  lastRun = await claim();
  await db.query(`UPDATE public.lesson_report_drafts SET status = 'ready', finished_at = now() WHERE session_id = $1`, [ses]);
}
ok("allows up to 15 builds in a single Hanoi day (past the old 6-build cap)", lastRun === 15, String(lastRun));

let err16 = null;
try { await claim(); } catch (e) { err16 = e.message; }
ok("refuses the 16th build in the same Hanoi day", /15 times today/.test(err16 ?? ""), err16 ?? "allowed");

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
