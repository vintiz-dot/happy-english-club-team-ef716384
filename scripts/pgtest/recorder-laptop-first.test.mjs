// The recorder records on the laptop first and sends late what the server missed:
// supabase/migrations/20261209000000_recorder_laptop_first.sql (owner, 8 Dec 2026, Jupiter).
//
// Runs the REAL migrations in an in-process Postgres. What it holds: the lesson's own teacher sends
// audio recorded while the server did not answer, under the laptop's id, after the lesson; the same
// checks as recording in the app (may record, switch, consent, cancelled, the lesson's recording time,
// 7 days); the row is stopped and marked imported, so never evidence; the recorder's normal chunk,
// confirm and complete path takes it unchanged; a row the teacher armed earlier with that id is taken
// up; nobody else's row is; the install is idempotent and the trigger patch is checked.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

const MIGS = process.argv.slice(2);
const find = (s) => MIGS.find((f) => f.includes(s));
const CHAIN = ["20260717090000", "20261111110000", "class_recorder", "lesson_monitor_pilot", "lesson_monitor_cover_earlier",
  "20261124120000_lesson_monitor_voiceprints", "recorder_delete_after_transcribed", "recorder_byte_floor_16khz",
  "recorder_import_recording", "recorder_laptop_first"].map(find);
if (CHAIN.some((f) => !f)) {
  console.log("usage: recorder-laptop-first.test.mjs <its 10 migrations>");
  console.log("0 passed, 1 failed");
  process.exit(1);
}
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want),
  JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
const refused = (n, msg, re) => ok(n, msg !== null && re.test(msg), msg === null ? "it was allowed" : msg);

const PRELUDE = `
  CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
  CREATE SCHEMA auth; CREATE TABLE auth.users (id uuid PRIMARY KEY);
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
    $f$ SELECT NULLIF(current_setting('test.uid', true), '')::uuid $f$;
  CREATE TYPE public.app_role AS ENUM ('admin','teacher','family','student');
  CREATE TYPE public.session_status AS ENUM ('Scheduled','Held','Canceled');
  CREATE TABLE public.user_roles (user_id uuid NOT NULL, role public.app_role NOT NULL, UNIQUE (user_id, role));
  CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
    $f$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $f$;
  CREATE TABLE public.teachers (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, is_active boolean NOT NULL DEFAULT true);
  CREATE TABLE public.teaching_assistants (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, is_active boolean DEFAULT true);
  CREATE TABLE public.classes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text,
    default_teacher_id uuid, schedule_template jsonb);
  CREATE TABLE public.sessions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE, teacher_id uuid,
    date date NOT NULL, start_time time NOT NULL, end_time time NOT NULL,
    status public.session_status NOT NULL DEFAULT 'Scheduled');
  CREATE TABLE public.homeworks (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), class_id uuid,
    title text, body text, due_date date, created_by uuid, created_at timestamptz DEFAULT now(),
    submission_type text NOT NULL DEFAULT 'standard', video_max_seconds int,
    CONSTRAINT homeworks_submission_type_check CHECK (submission_type IN ('standard','video')));
  CREATE TABLE public.homework_submissions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    homework_id uuid NOT NULL REFERENCES public.homeworks(id) ON DELETE CASCADE, student_id uuid NOT NULL,
    submission_text text, grade text, teacher_feedback text, status text DEFAULT 'submitted',
    submitted_at timestamptz DEFAULT now(), graded_at timestamptz, UNIQUE (homework_id, student_id));
  CREATE TABLE public.session_participants (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id uuid NOT NULL REFERENCES public.sessions(id) ON DELETE CASCADE,
    participant_type text NOT NULL DEFAULT 'teaching_assistant',
    teaching_assistant_id uuid REFERENCES public.teaching_assistants(id) ON DELETE CASCADE,
    teacher_id uuid, created_by uuid, UNIQUE (session_id, teaching_assistant_id));
  CREATE TABLE public.students (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), full_name text NOT NULL, avatar_url text);
  CREATE TABLE public.enrollments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid NOT NULL REFERENCES public.students(id), class_id uuid NOT NULL REFERENCES public.classes(id),
    start_date date NOT NULL DEFAULT '2026-01-01', end_date date);
  CREATE TABLE public.attendance (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id uuid NOT NULL REFERENCES public.sessions(id) ON DELETE CASCADE,
    student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
    status text NOT NULL CHECK (status IN ('Present','Absent','Excused','Late')), UNIQUE (session_id, student_id));
  CREATE TABLE public.family_students (user_id uuid, student_id uuid);
  CREATE FUNCTION public.can_view_student(p_student uuid, p_user uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
    $f$ SELECT public.has_role(p_user, 'admin') OR EXISTS (SELECT 1 FROM public.family_students f
         WHERE f.user_id = p_user AND f.student_id = p_student) $f$;
  CREATE TABLE public.point_awards (student_id uuid, homework_id uuid, points int, note text);
  CREATE FUNCTION public.award_homework_points(p_student uuid, p_homework uuid, p_points integer, p_note text)
    RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS
    $f$ DELETE FROM public.point_awards WHERE student_id = p_student AND homework_id = p_homework;
        INSERT INTO public.point_awards VALUES (p_student, p_homework, p_points, p_note) $f$;
  CREATE SCHEMA storage;
  CREATE TABLE storage.buckets (id text PRIMARY KEY, name text, public boolean,
    file_size_limit bigint, allowed_mime_types text[]);
  CREATE TABLE storage.objects (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    bucket_id text, name text, owner uuid, metadata jsonb);
  ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
  CREATE FUNCTION storage.foldername(n text) RETURNS text[] LANGUAGE sql AS
    $f$ SELECT (string_to_array(n,'/'))[1:array_length(string_to_array(n,'/'),1)-1] $f$;
  GRANT USAGE ON SCHEMA storage TO anon, authenticated, service_role;
  GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
  GRANT SELECT, INSERT, UPDATE, DELETE ON storage.objects TO anon, authenticated, service_role;
  CREATE TABLE public.class_transcripts (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), raw_text text,
    source_format text, CONSTRAINT class_transcripts_source_format_check CHECK (source_format IN ('vtt','srt','txt','paste')));
  GRANT SELECT ON public.teachers, public.teaching_assistants, public.classes, public.sessions,
    public.homeworks, public.homework_submissions, public.session_participants, public.students,
    public.enrollments, public.attendance TO authenticated;
`;

async function build(upTo) {
  const d = new PGlite();
  await d.exec(PRELUDE);
  for (const f of CHAIN.slice(0, 2)) await d.exec(readFileSync(f, "utf8"));
  await d.exec(`GRANT EXECUTE ON FUNCTION public.is_teacher_of_class(uuid, uuid) TO authenticated`);
  for (const f of CHAIN.slice(2, upTo)) await d.exec(readFileSync(f, "utf8"));
  return d;
}
const MINE = readFileSync(CHAIN[9], "utf8");
const db = await build(9);
const q = async (s, p) => (await db.query(s, p)).rows;
const one = async (s, p) => (await q(s, p))[0];

console.log("=== install ===");
await db.exec(MINE);
{
  let again = null;
  try { await db.exec(MINE); } catch (e) { again = e.message; }
  ok("applies, and applies a second time", again === null, again ?? "");
  eq("the update trigger carries the take-up once after two installs", (await one(
    `SELECT (length(d) - length(replace(d, 'NEW.imported_at IS NOT NULL', ''))) / length('NEW.imported_at IS NOT NULL') AS n
       FROM (SELECT pg_get_functiondef('public.recorder__recording_before_update()'::regprocedure) d) x`)).n, 1);
  eq("closed to anon, open to signed-in people", await one(
    `SELECT has_function_privilege('anon', p.oid, 'EXECUTE') AS anon, has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth
       FROM pg_proc p WHERE proname = 'recorder_late_begin'`), { anon: false, auth: true });
}

// ---------------------------------------------------------------- people, class, consent
const U = (n) => `${String(n).repeat(8)}-0000-4000-8000-000000000000`;
const ADMIN = U(1), VICTOR = U(2);
await q(`INSERT INTO auth.users (id) SELECT unnest($1::uuid[])`, [[ADMIN, VICTOR]]);
await q(`INSERT INTO public.user_roles VALUES ($1,'admin'),($2,'teacher')`, [ADMIN, VICTOR]);
const tVictor = (await one(`INSERT INTO public.teachers (user_id) VALUES ($1) RETURNING id`, [VICTOR])).id;
const MARS = (await one(`INSERT INTO public.classes (name, default_teacher_id) VALUES ('Mars', $1) RETURNING id`, [tVictor])).id;
const kids = [];
for (const n of ["A", "B"]) {
  const s = (await one(`INSERT INTO public.students (full_name) VALUES ($1) RETURNING id`, [n])).id;
  await q(`INSERT INTO public.enrollments (student_id, class_id, start_date) VALUES ($1, $2, '2026-01-01')`, [s, MARS]);
  kids.push(s);
}
async function as(uid, fn, role = "authenticated") {
  await db.exec("BEGIN");
  await db.query(`SELECT set_config('test.uid', $1, true)`, [uid ?? ""]);
  await db.exec(`SET LOCAL ROLE ${role}`);
  try { const out = await fn(); await db.exec("COMMIT"); return out; }
  catch (e) { await db.exec("ROLLBACK"); throw e; }
}
const tryAs = async (uid, fn, role) => { try { await as(uid, fn, role); return null; } catch (e) { return e.message; } };
const callAs = async (uid, s, p) => (await as(uid, () => db.query(s, p))).rows[0];
for (const s of kids) await as(ADMIN, () => db.query(`SELECT public.recorder_record_child_consent($1, 'granted', 'ZALO')`, [s]));
await as(ADMIN, () => db.query(`SELECT public.recorder_set_class_recording($1, true, 'v1-2026-11', 'ZALO')`, [MARS]));

const lesson = async (daysAgo, status = "Held", start = "19:30", end = "21:00") => (await one(
  `INSERT INTO public.sessions (class_id, teacher_id, date, start_time, end_time, status)
   VALUES ($1, $2, (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - $3::int, $4, $5, $6) RETURNING id`,
  [MARS, tVictor, daysAgo, start, end, status])).id;
const at = async (sid, hhmm) => (await one(
  `SELECT ((s.date + $2::time) AT TIME ZONE 'Asia/Ho_Chi_Minh') AS t FROM public.sessions s WHERE s.id = $1`, [sid, hhmm])).t;
const OTHER = U(3);
await q(`INSERT INTO auth.users (id) VALUES ($1)`, [OTHER]);
await q(`INSERT INTO public.user_roles VALUES ($1,'teacher')`, [OTHER]);
await q(`INSERT INTO public.teachers (user_id) VALUES ($1)`, [OTHER]);
const LATE = `SELECT public.recorder_late_begin($1, $2, 'flac', 30000, $3, $4, $5::jsonb, NULL, '{"install_id":"laptop"}'::jsonb) AS r`;
const TRACKS = JSON.stringify([{ track: "teacher", device_label: "BOYALINK", device_hash: "a", sample_rate: 16000 },
  { track: "room", device_label: "Anker PowerConf S500", device_hash: "b", sample_rate: 16000 }]);
const newId = async () => (await one(`SELECT gen_random_uuid() AS id`)).id;

console.log("=== who may send late, and what ===");
const S = await lesson(1);
const t0 = await at(S, "19:25");
const DUR = 95 * 60000;
const RID = await newId();
refused("a teacher of another class cannot", await tryAs(OTHER, () => db.query(LATE, [RID, S, t0, DUR, TRACKS])), /Only a teacher of this class/);
refused("the service role cannot", await tryAs(null, () => db.query(LATE, [RID, S, t0, DUR, TRACKS]), "service_role"), /Sign in first|permission denied/);
refused("audio from outside the lesson's recording time is refused",
  await tryAs(VICTOR, async () => db.query(LATE, [RID, S, await at(S, "15:00"), DUR, TRACKS])), /not from the lesson's recording time/);
refused("audio that ends in the future is refused",
  await tryAs(VICTOR, () => db.query(LATE, [RID, S, new Date(Date.now() - 60000), 3600000, TRACKS])), /cannot end in the future/);
{
  const c = await lesson(2, "Canceled");
  refused("a cancelled lesson is refused", await tryAs(VICTOR, async () => db.query(LATE, [RID, c, await at(c, "19:25"), DUR, TRACKS])), /cancelled/);
  const o = await lesson(9);
  refused("a lesson more than 7 days old is for an admin's import", await tryAs(VICTOR, async () => db.query(LATE, [RID, o, await at(o, "19:25"), DUR, TRACKS])), /more than 7 days/);
}

console.log("=== sent late ===");
const r = (await callAs(VICTOR, LATE, [RID, S, t0, DUR, TRACKS])).r;
eq("it begins under the laptop's id", [r.recording_id, r.resumed], [RID, false]);
eq("stopped, the teacher's, marked as sent late, with the audio's own times", await one(
  `SELECT status, started_by, imported_at IS NOT NULL AS imported, started_at = $2::timestamptz AS s_ok,
          ended_at = $2::timestamptz + interval '95 minutes' AS e_ok, pre_start_ms, chunk_ms, format
     FROM public.class_recordings WHERE id = $1`, [RID, t0]),
  { status: "uploading", started_by: VICTOR, imported: true, s_ok: true, e_ok: true, pre_start_ms: 0, chunk_ms: 30000, format: "flac" });
eq("both tracks described", (await q(`SELECT track, sample_rate, codec FROM public.class_recording_tracks WHERE recording_id = $1 ORDER BY track`, [RID])),
  [{ track: "room", sample_rate: 16000, codec: "flac" }, { track: "teacher", sample_rate: 16000, codec: "flac" }]);
{ const a = (await callAs(VICTOR, LATE, [RID, S, t0, DUR, TRACKS])).r; eq("sending again resumes it", [a.recording_id, a.resumed], [RID, true]); }
eq("the flag is cleared after the write", (await one(`SELECT COALESCE(current_setting('recorder.server_write', true), '') AS f`)).f, "");

console.log("=== the recorder's normal upload and finish take it ===");
const audio = (t, i) => Buffer.from(`fLaC ${t} ${i} `.repeat(6000));
const sha = (b) => createHash("sha256").update(b).digest("hex");
for (const t of ["teacher", "room"]) {
  for (let i = 0; i < 2; i++) {
    const a = audio(t, i);
    const reg = (await callAs(VICTOR, `SELECT public.recorder_register_chunk($1, $2, $3, $4, $5, $6, $7) AS r`, [RID, t, i, a.length, sha(a), i * 30000, (i + 1) * 30000])).r;
    await as(VICTOR, () => db.query(`INSERT INTO storage.objects (bucket_id, name, owner, metadata) VALUES ('class-recorder-audio', $1, $2, jsonb_build_object('size', $3::text))`, [reg.storage_path, VICTOR, a.length]));
    eq(`${t} ${i}: confirmed`, (await callAs(VICTOR, `SELECT public.recorder_confirm_chunk($1, $2) AS r`, [reg.chunk_id, sha(a)])).r, true);
  }
  await as(VICTOR, () => db.query(`UPDATE public.class_recording_tracks SET chunk_count = 2, total_bytes = 1, total_ms = 60000 WHERE recording_id = $1 AND track = $2`, [RID, t]));
}
const MAN = `${MARS}/${RID}/manifest.json`;
await as(VICTOR, () => db.query(`INSERT INTO storage.objects (bucket_id, name, owner, metadata) VALUES ('class-recorder-audio', $1, $2, '{"size":"100"}')`, [MAN, VICTOR]));
eq("it completes through the normal trigger", await tryAs(VICTOR, () => db.query(
  `UPDATE public.class_recordings SET status = 'complete', manifest_path = $2, manifest_sha256 = $3 WHERE id = $1`, [RID, MAN, "a".repeat(64)])), null);
eq("complete", (await one(`SELECT status FROM public.class_recordings WHERE id = $1`, [RID])).status, "complete");
eq("never evidence that the lesson ran", (await one(`SELECT recording_ran_evidence FROM public.recorder_session_evidence WHERE recording_id = $1`, [RID])).recording_ran_evidence, false);

console.log("=== an armed row of the teacher's is taken up; nobody else's ===");
// A lesson running now, kept inside today's Hanoi date: near midnight a plain now-30..now+30 window wraps (end before
// start), which no real lesson does, and arming refuses it (main went red at 23:57 Hanoi, 8 Dec 2026).
const T = (await one(`INSERT INTO public.sessions (class_id, teacher_id, date, start_time, end_time, status)
  SELECT $1, $2, h::date,
         greatest(h - interval '30 minutes', h::date::timestamp)::time,
         least(h + interval '30 minutes', h::date + time '23:59:59.999999')::time, 'Scheduled'
    FROM (SELECT now() AT TIME ZONE 'Asia/Ho_Chi_Minh' AS h) n RETURNING id`, [MARS, tVictor])).id;
const AID = await newId();
await as(VICTOR, () => db.query(`INSERT INTO public.class_recordings (id, session_id, format, chunk_ms, class_id) VALUES ($1, $2, 'flac', 30000, $3)`, [AID, T, MARS]));
eq("the teacher armed it with the laptop's id", (await one(`SELECT status FROM public.class_recordings WHERE id = $1`, [AID])).status, "armed");
// The audio starts 20 minutes ago, or at the lesson's start when that is later (just after midnight), and ends before now.
const tStart = (await one(`SELECT (date + start_time) AT TIME ZONE 'Asia/Ho_Chi_Minh' AS t FROM public.sessions WHERE id = $1`, [T])).t;
const ta = new Date(Math.max(Date.now() - 20 * 60000, new Date(tStart).getTime()));
const tms = Math.max(1000, Math.min(10 * 60000, Date.now() - ta.getTime() - 1000));
refused("another teacher cannot take it up", await tryAs(OTHER, () => db.query(LATE, [AID, T, ta, tms, TRACKS])), /Only a teacher of this class|Not your recording/);
{ const a = (await callAs(VICTOR, LATE, [AID, T, ta, tms, TRACKS])).r; eq("its teacher can", [a.recording_id, a.resumed], [AID, false]); }
eq("now stopped and sent late", await one(`SELECT status, imported_at IS NOT NULL AS imported, pre_start_ms FROM public.class_recordings WHERE id = $1`, [AID]),
  { status: "uploading", imported: true, pre_start_ms: 0 });
refused("a flag for an armed row without the take-up still changes nothing",
  await tryAs(VICTOR, async () => {
    const X = await newId();
    await db.query(`INSERT INTO public.class_recordings (id, session_id, format, chunk_ms, class_id) VALUES ($1, $2, 'flac', 30000, $3)`, [X, T, MARS]);
    await db.query(`SELECT set_config('recorder.server_write', 'import:' || $1, true)`, [X]);
    return db.query(`UPDATE public.class_recordings SET scheduled_start = scheduled_start - interval '1 hour' WHERE id = $1`, [X]);
  }), /cannot be changed/);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
