// Class highlight backups (10 Dec 2026): the columns the lesson monitor server fills, the bucket taking the still
// and the sound, and class_highlight_backup_may_transcribe, which asks the lesson monitor's own rule (class on,
// every child with consent) before a clip's sound may go to the transcription engine. The two lesson monitor
// helpers are stood in for by a table here; their real rule is tested in lesson-monitor.test.mjs.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const MIGS = ["supabase/migrations/20261129090000_class_highlights.sql", "supabase/migrations/20261210050000_class_highlight_backup.sql"];
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };

const db = new PGlite();
await db.exec(`
  CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
  CREATE SCHEMA IF NOT EXISTS auth; CREATE SCHEMA IF NOT EXISTS storage;
  CREATE TABLE storage.buckets (id text PRIMARY KEY, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  CREATE TABLE storage.objects (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bucket_id text, name text);
  ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
  CREATE TYPE public.app_role AS ENUM ('admin','teacher','family','student');
  CREATE TABLE public.students (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), full_name text NOT NULL);
  CREATE TABLE public.classes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text);
  CREATE TABLE public.sessions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), class_id uuid, date date);
  CREATE TABLE public.enrollments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), student_id uuid, class_id uuid,
    start_date date NOT NULL DEFAULT CURRENT_DATE, end_date date);
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $f$ SELECT NULLIF(current_setting('test.uid', true), '')::uuid $f$;
  CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
    RETURNS boolean LANGUAGE sql STABLE AS $f$ SELECT _user_id IS NOT NULL AND current_setting('test.role', true) = _role::text $f$;
  CREATE FUNCTION public.is_teacher_of_class(user_id uuid, class_id uuid) RETURNS boolean LANGUAGE sql STABLE AS $f$ SELECT false $f$;
  CREATE TABLE public.test_monitor (class_id uuid PRIMARY KEY, class_on boolean, missing integer, asked_day date);
  CREATE FUNCTION public.lesson_monitor__class_on(p_class uuid, p_on date) RETURNS boolean LANGUAGE sql AS $f$
    UPDATE public.test_monitor SET asked_day = p_on WHERE class_id = p_class RETURNING class_on $f$;
  CREATE FUNCTION public.lesson_monitor__children_without_consent(p_class uuid, p_on date) RETURNS integer LANGUAGE sql STABLE AS $f$
    SELECT missing FROM public.test_monitor WHERE class_id = p_class $f$;
  GRANT USAGE ON SCHEMA auth, storage, public TO anon, authenticated, service_role;
  INSERT INTO storage.buckets VALUES ('class-highlights','class-highlights',false,41943040,ARRAY['video/mp4']);
`);
const sql = MIGS.map((f) => readFileSync(f, "utf8")).join("\n;\n");
await db.exec(sql);
ok("applies", true);
{ let again = null; try { await db.exec(sql); } catch (e) { again = e.message; } ok("and applies a second time unchanged", again === null, again ?? ""); }

const ADMIN = "99999999-9999-9999-9999-999999999999", TEACHER = "11111111-1111-1111-1111-111111111111";
const CA = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", CB = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb", CC = "cccccccc-cccc-cccc-cccc-cccccccccccc";
const SES = "eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee";
await db.exec(`
  INSERT INTO public.classes VALUES ('${CA}','A'), ('${CB}','B'), ('${CC}','C');
  INSERT INTO public.sessions VALUES ('${SES}','${CA}','2026-12-09');
  INSERT INTO public.test_monitor VALUES ('${CA}', true, 0, NULL), ('${CB}', true, 2, NULL), ('${CC}', false, 0, NULL);
  INSERT INTO public.class_highlights (id, class_id, session_id, storage_path, uploaded_by, status) VALUES
    ('a0000000-0000-0000-0000-000000000001','${CA}','${SES}','${CA}/a.mp4','${TEACHER}','approved'),
    ('a0000000-0000-0000-0000-000000000002','${CB}',NULL,'${CB}/b.mp4','${TEACHER}','approved'),
    ('a0000000-0000-0000-0000-000000000003','${CC}',NULL,'${CC}/c.mp4','${TEACHER}','approved'),
    ('a0000000-0000-0000-0000-000000000004','${CA}',NULL,'${CA}/d.mp4','${TEACHER}','pending');
`);
async function as(uid, role, fn) {
  await db.exec("BEGIN");
  await db.query(`SELECT set_config('test.uid', $1, true), set_config('test.role', $2, true)`, [uid ?? "", role ?? ""]);
  await db.exec("SET LOCAL ROLE authenticated");
  try { const out = await fn(); await db.exec("COMMIT"); return out; } catch (e) { await db.exec("ROLLBACK"); throw e; }
}
const may = async (uid, role, id) => {
  try { return await as(uid, role, async () => (await db.query("SELECT public.class_highlight_backup_may_transcribe($1) AS r", [id])).rows[0].r); }
  catch (e) { return "ERR " + e.message; }
};
ok("admin, class on, every child with consent: ok", (await may(ADMIN, "admin", "a0000000-0000-0000-0000-000000000001")) === "ok");
ok("... asked for the lesson's own day", (await db.query(`SELECT asked_day::text d FROM public.test_monitor WHERE class_id='${CA}'`)).rows[0].d === "2026-12-09");
ok("a child without consent: no subtitles", (await may(ADMIN, "admin", "a0000000-0000-0000-0000-000000000002")) === "consent_missing");
ok("class switched off: no subtitles", (await may(ADMIN, "admin", "a0000000-0000-0000-0000-000000000003")) === "class_off");
ok("a clip not approved: gone", (await may(ADMIN, "admin", "a0000000-0000-0000-0000-000000000004")) === "gone");
ok("a teacher may not ask", (await may(TEACHER, "teacher", "a0000000-0000-0000-0000-000000000001")).startsWith("ERR"));
ok("nobody signed in may not ask", (await may(null, null, "a0000000-0000-0000-0000-000000000001")).startsWith("ERR"));
const mimes = (await db.query("SELECT allowed_mime_types m FROM storage.buckets WHERE id='class-highlights'")).rows[0].m;
ok("the bucket takes clips, the still and the sound", ["video/mp4", "video/quicktime", "video/webm", "image/jpeg", "audio/mp4"].every((m) => mimes.includes(m)));
let bad = null;
try { await db.exec(`UPDATE public.class_highlights SET backup_state='done' WHERE id='a0000000-0000-0000-0000-000000000001'`); } catch (e) { bad = e.message; }
ok("backup_state takes only working / ready / failed", !!bad);
await db.exec(`UPDATE public.class_highlights SET backup_state='ready', backup='{"v":1}' WHERE id='a0000000-0000-0000-0000-000000000001'`);
ok("a ready backup is stored", (await db.query(`SELECT backup->>'v' v FROM public.class_highlights WHERE id='a0000000-0000-0000-0000-000000000001'`)).rows[0].v === "1");

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
