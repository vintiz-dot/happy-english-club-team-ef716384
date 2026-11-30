// Voice roll call (20261130210000, docs/VOICE_ROLL_CALL.md): the screen's marks, the published figures, the roster
// and the class's print status. Held here: a roll-call mark names ONE child with voiceprint consent and only 'read' /
// 'talk'; ordinary marks are unchanged; the snapshot may carry lessons / newest / roll_call_s and nothing else new;
// the roster is for the lesson's staff; the status is for the class's teachers and admins, never a parent or another
// teacher, and copies codes and numbers out of the report, never a transcript line. Everything below is made up.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const MIGS = process.argv.slice(2);
const find = (s) => MIGS.find((f) => f.includes(s));
const CHAIN = ["20260717090000", "20261111110000", "class_recorder", "lesson_monitor_pilot", "lesson_monitor_cover_earlier",
  "20261121130000_lesson_reports", "20261121140000_lesson_speaker_marks", "20261124120000_lesson_monitor_voiceprints",
  "20261126090000_voice_admin_overview", "20261128090000_lesson_mic_seats", "20261128190000_voice_stats_health",
  "20261130210000_voice_roll_call"].map(find);
if (CHAIN.some((f) => !f)) { console.log("usage: voice-roll-call.test.mjs <its 12 migrations>"); console.log("0 passed, 1 failed"); process.exit(1); }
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
  CREATE TABLE public.students (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), full_name text NOT NULL, avatar_url text,
    date_of_birth date);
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

const db = new PGlite();
const q = async (s, p) => (await db.query(s, p)).rows;
const one = async (s, p) => (await q(s, p))[0];
await db.exec(PRELUDE);
for (const f of CHAIN.slice(0, 2)) await db.exec(readFileSync(f, "utf8"));
await db.exec(`GRANT EXECUTE ON FUNCTION public.is_teacher_of_class(uuid, uuid) TO authenticated`);
for (const f of CHAIN.slice(2)) {
  try { await db.exec(readFileSync(f, "utf8")); } catch (e) { ok(`applies ${f.split(/[\\/]/).pop()}`, false, e.message); }
}
ok("applies on top of the voice step, the mic board and Admin > Voices", true);
{
  let again = null;
  try { await db.exec(readFileSync(CHAIN[11], "utf8")); } catch (e) { again = e.message; }
  ok("and applies a second time", again === null, again ?? "");
}

const U = (n) => `${String(n).repeat(8)}-0000-4000-8000-000000000000`;
const ADMIN = U(1), VICTOR = U(2), OTHER = U(3), TAU = U(4), PARENT = U(5);
await q(`INSERT INTO auth.users (id) SELECT unnest($1::uuid[])`, [[ADMIN, VICTOR, OTHER, TAU, PARENT]]);
await q(`INSERT INTO public.user_roles VALUES ($1,'admin'),($2,'teacher'),($3,'teacher'),($4,'teacher'),($5,'family')`, [ADMIN, VICTOR, OTHER, TAU, PARENT]);
const tVictor = (await one(`INSERT INTO public.teachers (user_id) VALUES ($1) RETURNING id`, [VICTOR])).id;
const tOther = (await one(`INSERT INTO public.teachers (user_id) VALUES ($1) RETURNING id`, [OTHER])).id;
const ta = (await one(`INSERT INTO public.teaching_assistants (user_id) VALUES ($1) RETURNING id`, [TAU])).id;
const VENUS = (await one(`INSERT INTO public.classes (name, default_teacher_id) VALUES ('Venus', $1) RETURNING id`, [tVictor])).id;
const PLUTO = (await one(`INSERT INTO public.classes (name, default_teacher_id) VALUES ('Pluto', $1) RETURNING id`, [tOther])).id;
const kid = async (name, cls, dob = null) => {
  const id = (await one(`INSERT INTO public.students (full_name, date_of_birth) VALUES ($1, $2) RETURNING id`, [name, dob])).id;
  await q(`INSERT INTO public.enrollments (student_id, class_id) VALUES ($1,$2)`, [id, cls]);
  return id;
};
const ANNA = await kid("Anna", VENUS, "2018-06-01"), BINH = await kid("Binh", VENUS, "2014-01-15"), CHI = await kid("Chi", VENUS);
await q(`INSERT INTO public.family_students VALUES ($1,$2)`, [PARENT, ANNA]);
// voiceprint consent: Anna and Binh granted, Chi none
await q(`INSERT INTO public.lesson_monitor_voiceprint_consents (student_id, status, note, recorded_by) VALUES
  ($1,'granted','form',$3),($2,'granted','form',$3)`, [ANNA, BINH, ADMIN]);
const LESSON = (await one(`INSERT INTO public.sessions (class_id, teacher_id, date, start_time, end_time)
  VALUES ($1,$2, CURRENT_DATE, '16:15','17:45') RETURNING id`, [VENUS, tVictor])).id;
await q(`INSERT INTO public.session_participants (session_id, teaching_assistant_id) VALUES ($1,$2)`, [LESSON, ta]);
await q(`INSERT INTO public.attendance (session_id, student_id, status) VALUES ($1,$2,'Present'),($1,$3,'Absent')`, [LESSON, ANNA, CHI]);

async function as(uid, fn) {
  await db.exec("BEGIN");
  await db.query(`SELECT set_config('test.uid', $1, true)`, [uid ?? ""]);
  await db.exec(`SET LOCAL ROLE authenticated`);
  try { const out = await fn(); await db.exec("COMMIT"); return out; }
  catch (e) { await db.exec("ROLLBACK"); throw e; }
}
const tryAs = async (uid, fn) => { try { await as(uid, fn); return null; } catch (e) { return e.message; } };
const rowsAs = async (uid, s, p) => (await as(uid, () => db.query(s, p))).rows;
const mark = (uid, kind, ids = [], part = null) => tryAs(uid, () => db.query(
  `INSERT INTO public.lesson_speaker_marks (session_id, class_id, kind, student_ids, made_by, roll_call_part)
   VALUES ($1, $2, $3, $4::uuid[], $5, $6)`, [LESSON, VENUS, kind, ids, uid, part]));

// ---------------------------------------------------------------- 1. the marks
eq("the teacher starts Anna's reading", await mark(VICTOR, "student", [ANNA], "read"), null);
eq("then her talking", await mark(VICTOR, "student", [ANNA], "talk"), null);
eq("then stop (an ordinary mark)", await mark(VICTOR, "stop"), null);
eq("the TA runs Binh's", await mark(TAU, "student", [BINH], "read"), null);
eq("an ordinary tap is unchanged", await mark(TAU, "student", [CHI]), null);
refused("a child without voiceprint consent cannot do the roll call", await mark(VICTOR, "student", [CHI], "read"), /voiceprint consent/);
refused("one child at a time", await mark(VICTOR, "student", [ANNA, BINH], "read"), /lesson_speaker_marks_roll_call/);
refused("only read or talk", await mark(VICTOR, "student", [ANNA], "sing"), /lesson_speaker_marks_roll_call/);
refused("a teacher mark is never a roll-call part", await mark(VICTOR, "teacher", [], "read"), /lesson_speaker_marks_roll_call/);
refused("a parent cannot mark", await mark(PARENT, "student", [ANNA], "read"), /row-level security|voiceprint/);
refused("another teacher cannot mark", await mark(OTHER, "student", [ANNA], "read"), /row-level security/);
eq("the staff read the roll call's marks",
  (await rowsAs(TAU, `SELECT roll_call_part FROM public.lesson_speaker_marks WHERE roll_call_part IS NOT NULL ORDER BY at, created_at`)).map((r) => r.roll_call_part),
  ["read", "talk", "read"]);
await q(`UPDATE public.lesson_monitor_voiceprint_consents SET status = 'withdrawn' WHERE student_id = $1`, [BINH]);
refused("a withdrawn consent stops the next roll call", await mark(VICTOR, "student", [BINH], "talk"), /voiceprint consent/);
await q(`UPDATE public.lesson_monitor_voiceprint_consents SET status = 'granted' WHERE student_id = $1`, [BINH]);

// ---------------------------------------------------------------- 2. the published figures
const publish = (uid, stats) => tryAs(uid, () => db.query(`SELECT public.lesson_monitor_publish_voice_stats($1::jsonb)`, [JSON.stringify(stats)]));
const SNAP = {
  accuracy: {}, settings: { enrol_min_s: 20 },
  enrolment: [{ student_id: ANNA, seconds: 52.4, samples: 4, lessons: 2, newest: "2026-11-30", roll_call_s: 40.1 },
    { student_id: BINH, seconds: 8, samples: 1, lessons: 1, newest: null, roll_call_s: 0 }],
};
eq("the admin publishes lessons, newest and roll-call seconds", await publish(ADMIN, SNAP), null);
refused("a voiceprint cannot ride along", await publish(ADMIN, { enrolment: [{ student_id: ANNA, seconds: 1, samples: 1, e: [0.1, 0.2] }] }), /Enrolment is a list/);
refused("newest is a date", await publish(ADMIN, { enrolment: [{ student_id: ANNA, seconds: 1, samples: 1, newest: "soon" }] }), /newest a date/);
refused("a teacher cannot publish", await publish(VICTOR, SNAP), /Admins only/);
eq("the older three-key rows are still accepted", await publish(ADMIN, { enrolment: [{ student_id: ANNA, seconds: 1, samples: 1 }] }), null);
eq("and the newest snapshot again", await publish(ADMIN, SNAP), null);

// ---------------------------------------------------------------- 3. the roster
const roster = await rowsAs(TAU, `SELECT * FROM public.lesson_voice_roll_call_roster($1)`, [LESSON]);
eq("the lesson's staff read the roster by name", roster.map((r) => r.full_name), ["Anna", "Binh", "Chi"]);
const anna = roster.find((r) => r.full_name === "Anna"), chi = roster.find((r) => r.full_name === "Chi");
eq("with consent, today's mark and the figures", [anna.consent, anna.attendance, Number(anna.seconds), anna.lessons, String(anna.newest).slice(0, 10) !== "null", Number(anna.min_s)],
  ["granted", "Present", 52.4, 2, true, 20]);
ok("and an age for the card", typeof anna.age_years === "number" && anna.age_years >= 7 && anna.age_years <= 9, String(anna.age_years));
eq("a child without consent or a birthday", [chi.consent, chi.attendance, chi.age_years, chi.seconds], [null, "Absent", null, null]);
await q(`INSERT INTO public.lesson_mic_seats (session_id, class_id, student_id, mic, set_by) VALUES ($1,$2,$3,2,$4)`, [LESSON, VENUS, ANNA, VICTOR]);
eq("the mic board's seat", (await rowsAs(VICTOR, `SELECT mic FROM public.lesson_voice_roll_call_roster($1) WHERE full_name = 'Anna'`, [LESSON]))[0].mic, 2);
refused("a parent cannot read it", await tryAs(PARENT, () => db.query(`SELECT * FROM public.lesson_voice_roll_call_roster($1)`, [LESSON])), /Only the staff/);
refused("nor another teacher", await tryAs(OTHER, () => db.query(`SELECT * FROM public.lesson_voice_roll_call_roster($1)`, [LESSON])), /Only the staff/);

// ---------------------------------------------------------------- 4. the class's print status
await db.exec(`SET session_replication_role = replica`);
const REC = (await one(`INSERT INTO public.class_recordings (class_id, session_id, armed_session_id, session_date,
  scheduled_start, scheduled_end, capture_opens_at, capture_closes_at, status, format, max_duration_ms,
  min_bytes_per_sec, clock_tolerance_ms, late_after_ms, evidence_min_fraction, started_by, delete_after, started_at, pre_start_ms)
  VALUES ($1,$2,$2,CURRENT_DATE, now(), now() + interval '90 min', now() - interval '5 min', now() + interval '100 min',
  'complete', 'opus-webm', 6000000, 100, 5000, 600000, 0.5, $3, now() + interval '30 days', now() - interval '60 s', 0) RETURNING id`,
  [VENUS, LESSON, VICTOR])).id;
const BODY = {
  schema: "hec-lesson-monitor/1",
  lines: [{ t: 1, e: 3, text: "SECRET LINE about the family", g: "G1" }],
  mics: { teacher_worn: true, enrol: { turns: 0, groups: ["G1"], refused: [], roll_call: [
    { child: ANNA, part: "read", outcome: "group", seconds: 34.2, clean_s: 22.1, heard_s: 30.0, teacher_s: 0, share: 0.91, lead_db: 9.5, mic: "mic2", group: "G1" },
    { child: ANNA, part: "talk", outcome: "group", seconds: 47.0, clean_s: 30.0, heard_s: 40.0, teacher_s: 2.1, share: 0.88, lead_db: 8.0, mic: "mic2", group: "G1", sounds_like: BINH },
    { child: BINH, part: "read", outcome: "refused", reason: "no_mic_heard", seconds: 61.0, heard_s: 1.2, teacher_s: 48.3, share: 0, lead_db: 0 },
    { child: BINH, part: "talk", outcome: "refused", reason: "DROP TABLE x", seconds: 5 },
  ] } },
};
const REP = (await one(`INSERT INTO public.lesson_monitor_reports (recording_id, class_id, session_id, session_date, teacher_user_id, made_by, job_version, body)
  VALUES ($1,$2,$3,CURRENT_DATE,$4,$5,'test',$6::jsonb) RETURNING id`, [REC, VENUS, LESSON, VICTOR, ADMIN, JSON.stringify(BODY)])).id;
await q(`INSERT INTO public.lesson_monitor_voice_groups (report_id, group_key, recording_id, class_id, session_date, seconds, line_count,
  suggested_student, answer, student_id, answered_by, answered_at) VALUES ($1,'G1',$2,$3,CURRENT_DATE,52,0,$4,'child',$4,$5,now())`,
  [REP, REC, VENUS, ANNA, VICTOR]);
await db.exec(`SET session_replication_role = origin`);

const status = async (uid, cls = VENUS) => (await rowsAs(uid, `SELECT public.lesson_monitor_voice_print_status($1) AS v`, [cls]))[0].v;
const st = await status(VICTOR);
eq("the class's teacher sees every child by name", st.children.map((c) => c.name), ["Anna", "Binh", "Chi"]);
const sa = st.children.find((c) => c.name === "Anna"), sb = st.children.find((c) => c.name === "Binh");
eq("Anna: her figures", [sa.consent, sa.seconds, sa.lessons, sa.newest, sa.roll_call_s], ["granted", 52.4, 2, "2026-11-30", 40.1]);
eq("Anna's roll call: both parts, confirmed by the teacher's answer",
  sa.roll_calls.map((r) => [r.part, r.outcome, r.mic, r.group, r.confirmed]), [["read", "group", "mic2", "G1", true], ["talk", "group", "mic2", "G1", true]]);
eq("with the warning's child as an id", sa.roll_calls.find((r) => r.part === "talk").sounds_like, BINH);
eq("Binh's refusal: the code and the numbers", sb.roll_calls.map((r) => [r.part, r.reason, r.heard_s, r.teacher_s]),
  [["read", "no_mic_heard", 1.2, 48.3], ["talk", null, null, null]]);
ok("no transcript line leaves the report", !JSON.stringify(st).includes("SECRET LINE"));
eq("the snapshot's minimum comes along", st.min_s, 20);
ok("an admin sees it too", (await status(ADMIN)).children.length === 3);
refused("a parent cannot", await tryAs(PARENT, () => db.query(`SELECT public.lesson_monitor_voice_print_status($1)`, [VENUS])), /teachers and admins/);
refused("nor another class's teacher", await tryAs(OTHER, () => db.query(`SELECT public.lesson_monitor_voice_print_status($1)`, [VENUS])), /teachers and admins/);
refused("the internal readers are not callable", await tryAs(VICTOR, () => db.query(`SELECT * FROM public.lesson_monitor__voice_figures()`)), /permission denied/);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
