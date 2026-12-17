// Prevent teacher & TA speech from ever being attributed to a child or counted as confirmed speech
// (20261217033000_prevent_teacher_speech_student_attribution.sql).
// All names, ids and classroom sentences below are synthetic.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const MIGS = process.argv.slice(2);
const find = (s) => MIGS.find((f) => f.includes(s));
const CHAIN = [
  "20260717090000", "20261111110000", "class_recorder", "lesson_monitor_pilot", "lesson_monitor_cover_earlier",
  "20261121130000_lesson_reports", "20261121140000_lesson_speaker_marks", "20261129090000_class_highlights",
  "20261130140000_transcribe_stopped_late_recordings", "20261201180000_lesson_highlights",
  "20261124120000_lesson_monitor_voiceprints", "20261205140000_speaking_journey", "20261128090000_lesson_mic_seats",
  "20261207090000_learning_journey", "20261207120000_learning_journey", "20261207150000_learning_journey_sentences",
  "20261217033000_prevent_teacher_speech_student_attribution",
].map(find);
if (CHAIN.some((f) => !f)) {
  console.log("usage: prevent-teacher-attribution.test.mjs <its 17 migrations>");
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
  CREATE TABLE public.notifications (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL,
    journal_id uuid, type text NOT NULL, title text NOT NULL, message text, is_read boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(), metadata jsonb);
  ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
  CREATE POLICY own ON public.notifications FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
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
  GRANT SELECT, UPDATE ON public.notifications TO authenticated;
`;

const readableOnly = (sql) => {
  const from = sql.indexOf("CREATE OR REPLACE FUNCTION public.lesson_monitor__readable");
  const to = sql.indexOf("GRANT EXECUTE ON FUNCTION public.lesson_monitor__readable(uuid)");
  if (from < 0 || to < 0) throw new Error("lesson_monitor__readable not found in 20261130140000");
  return sql.slice(from, sql.indexOf(";", to) + 1);
};

const db = new PGlite();
const q = async (s, p) => (await db.query(s, p)).rows;
const one = async (s, p) => (await q(s, p))[0];
await db.exec(PRELUDE);
for (const f of CHAIN.slice(0, 2)) await db.exec(readFileSync(f, "utf8"));
await db.exec(`GRANT EXECUTE ON FUNCTION public.is_teacher_of_class(uuid, uuid) TO authenticated`);
for (const f of CHAIN.slice(2, 8)) await db.exec(readFileSync(f, "utf8"));
await db.exec(readableOnly(readFileSync(CHAIN[8], "utf8")));
for (const f of CHAIN.slice(9, 16)) await db.exec(readFileSync(f, "utf8"));

for (const round of ["applies cleanly on top of the voice & journey chain", "and applies idempotently a second time"]) {
  let err = null;
  try { await db.exec(readFileSync(CHAIN[16], "utf8")); } catch (e) { err = e.message; }
  ok(round, err === null, err ?? "");
}

const U = (n) => `${String(n).padStart(8, "0")}-0000-4000-8000-${String(n).padStart(12, "0")}`;
const ADMIN = U(1), TEACHER = U(2), PARENT = U(5);
await q(`INSERT INTO auth.users (id) SELECT unnest($1::uuid[])`, [[ADMIN, TEACHER, PARENT]]);
await q(`INSERT INTO public.user_roles VALUES ($1,'admin'),($2,'teacher'),($3,'family')`, [ADMIN, TEACHER, PARENT]);
const tId = (await one(`INSERT INTO public.teachers (user_id) VALUES ($1) RETURNING id`, [TEACHER])).id;
const COMET = (await one(`INSERT INTO public.classes (name, default_teacher_id) VALUES ('Comet', $1) RETURNING id`, [tId])).id;

const kid = async (name) => {
  const id = (await one(`INSERT INTO public.students (full_name) VALUES ($1) RETURNING id`, [name])).id;
  await q(`INSERT INTO public.enrollments (student_id, class_id) VALUES ($1,$2)`, [id, COMET]);
  return id;
};
const hoa = await kid("Hoa Bui"), nam = await kid("Nam Cao"), thu = await kid("Thu Dang");
await q(`INSERT INTO public.family_students VALUES ($1,$2)`, [PARENT, nam]);

const LESSON = (await one(`INSERT INTO public.sessions (class_id, teacher_id, date, start_time, end_time)
  VALUES ($1,$2, CURRENT_DATE, '19:30','21:00') RETURNING id`, [COMET, tId])).id;
await q(`INSERT INTO public.attendance (session_id, student_id, status) VALUES ($1,$2,'Present'),($1,$3,'Present'),($1,$4,'Present')`,
  [LESSON, hoa, nam, thu]);

async function as(uid, fn) {
  await db.exec("BEGIN");
  await db.query(`SELECT set_config('test.uid', $1, true)`, [uid ?? ""]);
  await db.exec(`SET LOCAL ROLE authenticated`);
  try { const out = await fn(); await db.exec("COMMIT"); return out; }
  catch (e) { await db.exec("ROLLBACK"); throw e; }
}
const tryAs = async (uid, fn) => { try { await as(uid, fn); return null; } catch (e) { return e.message; } };
const rowsAs = async (uid, s, p) => (await as(uid, () => db.query(s, p))).rows;
const rpc = (uid, s, p) => tryAs(uid, () => db.query(s, p));

for (const k of [hoa, nam, thu]) {
  await rpc(ADMIN, `SELECT public.lesson_monitor_record_voiceprint_consent($1,'granted','form')`, [k]);
}

// Recording starts 600 s BEFORE scheduled_start (v_w0 = 600 s).
await db.exec(`SET session_replication_role = replica`);
const REC = (await one(`INSERT INTO public.class_recordings (class_id, session_id, armed_session_id, session_date,
  scheduled_start, scheduled_end, capture_opens_at, capture_closes_at, status, format, max_duration_ms,
  min_bytes_per_sec, clock_tolerance_ms, late_after_ms, evidence_min_fraction, started_by, delete_after, started_at, pre_start_ms)
  VALUES ($1,$2,$2,CURRENT_DATE,
  '2026-12-16T12:30:00Z'::timestamptz, '2026-12-16T14:00:00Z'::timestamptz,
  '2026-12-16T12:15:00Z'::timestamptz, '2026-12-16T14:15:00Z'::timestamptz,
  'complete', 'opus-webm', 6000000, 100, 5000, 600000, 0.5, $3, now() + interval '30 days',
  '2026-12-16T12:20:00Z'::timestamptz, 0) RETURNING id`,
  [COMET, LESSON, TEACHER])).id;

// Insert a roll-call reading mark at lesson second 100..150 (offset_ms = (600 + 100)*1000 = 700000, stop at 750000).
await db.exec(`ALTER TABLE public.lesson_speaker_marks ADD COLUMN IF NOT EXISTS roll_call_part text`);
await q(`INSERT INTO public.lesson_speaker_marks (session_id, class_id, recording_id, kind, student_ids, roll_call_part, offset_ms, at, made_by)
  VALUES ($1,$2,$3,'student',ARRAY[$4::uuid],'read',700000,'2026-12-16T12:31:40Z',$5),
         ($1,$2,$3,'stop','{}',NULL,750000,'2026-12-16T12:32:30Z',$5)`,
  [LESSON, COMET, REC, nam, TEACHER]);

const REPORT = (await one(`INSERT INTO public.lesson_monitor_reports (recording_id, class_id, session_id, session_date,
  teacher_user_id, made_by, job_version, body) VALUES ($1,$2,$3,CURRENT_DATE,$4,$5,'test','{}') RETURNING id`,
  [REC, COMET, LESSON, TEACHER, ADMIN])).id;
await db.exec(`SET session_replication_role = origin`);

// Seat one child alone at each mic (mic3 -> Hoa, mic4 -> Nam, mic2 -> Thu).
for (const [k, mic] of [[hoa, 3], [nam, 4], [thu, 2]]) {
  await q(`INSERT INTO public.lesson_mic_seats (session_id, class_id, student_id, mic, at, set_by) VALUES ($1,$2,$3,$4,'2026-12-16T15:00:00Z',$5)`,
    [LESSON, COMET, k, mic, TEACHER]);
}

// Synthetic report reproducing every failure mode:
//  - t=20: src='teacher' without who='T' and with stray g='G1' (named as Hoa!) -> must NEVER be attributed to Hoa
//  - t=120..135: inside roll-call read window [100, 150], g=null -> must be excluded from lines & journey
//  - t=160..164: marked enrol=true on mic4 -> must be excluded
//  - t=200..205: marked adult=true on mic4 -> must NEVER get seat attribution
//  - t=220..226: unverified seat line on mic4 ("Teacher will sing first, do not sing.") -> seat_s only, 0 confirmed_s / 0 sentences
//  - t=300..304: verified named line on mic3 ("It is a big zebra!", g='G1' -> Hoa) -> counted in confirmed_s & sentences
//  - t=320..323: verified tapped line on mic5 ("Can I have the blue crayon?", m=Thu) -> counted in confirmed_s, questions & sentences
await q(`UPDATE public.lesson_monitor_reports SET body = $2::jsonb WHERE id = $1`, [REPORT, JSON.stringify({
  lesson: { duration_s: 5400 },
  mics: { teacher_worn: true },
  lines: [
    { t: 20, e: 25, src: "teacher", text: "Only the winning team will get a prize today.", g: "G1" },
    { t: 120, e: 135, src: "mic4", text: "My dad can sing a song and the cat has a long tail." },
    { t: 160, e: 164, src: "mic4", text: "The red fox jumps over the log.", enrol: true },
    { t: 200, e: 205, src: "mic4", text: "Put the sticker inside your bag right now.", adult: true },
    { t: 220, e: 226, src: "mic4", text: "Teacher will sing first so wait for your turn." },
    { t: 300, e: 304, src: "mic3", text: "It is a big zebra!", g: "G1" },
    { t: 320, e: 323, src: "mic2", text: "Can I have the blue crayon?", m: thu },
  ],
})]);
eq("voice group G1 saved", await rpc(ADMIN, `SELECT public.lesson_monitor_save_voice_groups($1,$2::jsonb)`,
  [REC, JSON.stringify([{ key: "G1", seconds: 4, lines: 1, suggested: null, score: null }])]), null);
eq("teacher names G1 as Hoa", await rpc(TEACHER, `SELECT public.lesson_monitor_name_voice_group($1,'G1','child',$2)`, [REPORT, hoa]), null);

const lines = await rowsAs(TEACHER, `SELECT student_id, t_start_ms::int AS t, text, how FROM public.lesson_highlights_child_lines($1)`, [LESSON]);
eq("lapel src='teacher' line, roll-call window line (g=null), enrol=true line and adult=true line are all excluded from child attribution",
  lines.map((l) => [l.student_id === hoa ? "hoa" : l.student_id === nam ? "nam" : l.student_id === thu ? "thu" : "?", l.t, l.how]),
  [["nam", 220000, "seat"], ["hoa", 300000, "named"], ["thu", 320000, "tapped"]]);

// Speaking journey counts: Nam has 6 s of unverified seat_s, but 0 confirmed_s, 0 turns, 0 words, 0 sentences.
const journey = Object.fromEntries((await q(`SELECT * FROM public.speaking_journey_lessons WHERE report_id = $1`, [REPORT])).map((r) => [r.student_id, r]));
const metric = (r) => [Number(r.confirmed_s), Number(r.named_s), Number(r.tapped_s), Number(r.seat_s), r.turns, r.words, r.questions, r.sentences];
eq("Hoa: only her verified named line counts (not the stray src='teacher' line on G1)", metric(journey[hoa]), [4, 4, 0, 0, 1, 5, 0, 1]);
eq("Nam: unverified seat line stays in seat_s only and contributes 0 confirmed_s, 0 words and 0 sentences", metric(journey[nam]), [0, 0, 0, 6, 0, 0, 0, 0]);
eq("Thu: tapped line on mic2 counts in confirmed_s, questions and sentences", metric(journey[thu]), [3, 0, 3, 0, 1, 6, 1, 1]);

// Family vs staff reader on speaking_journey_for_student:
const asParent = await rowsAs(PARENT, `SELECT confirmed_s::float AS c, seat_s::float AS s, sentences FROM public.speaking_journey_for_student($1, CURRENT_DATE - 7, CURRENT_DATE)`, [nam]);
const asStaff = await rowsAs(TEACHER, `SELECT confirmed_s::float AS c, seat_s::float AS s, sentences FROM public.speaking_journey_for_student($1, CURRENT_DATE - 7, CURRENT_DATE)`, [nam]);
eq("a parent reading speaking_journey_for_student sees 0 seat_s and 0 sentences for unverified mic speech", asParent, [{ c: 0, s: 0, sentences: 0 }]);
eq("the class's teacher still sees seat_s for diagnostics", asStaff, [{ c: 0, s: 6, sentences: 0 }]);

// Reception TV line draft guard:
refused("lesson_highlights_add_line_draft refuses an unverified seat line",
  await rpc(TEACHER, `SELECT public.lesson_highlights_add_line_draft($1,$2,220000,'Teacher will sing first','Giáo viên hát trước.','full_sentence',NULL,'{}'::jsonb)`, [LESSON, nam]),
  /verified line/);
eq("lesson_highlights_add_line_draft accepts Hoa's verified named line",
  await rpc(TEACHER, `SELECT public.lesson_highlights_add_line_draft($1,$2,300000,'It is a big zebra','Đó là một con ngựa vằn lớn.','full_sentence',NULL,'{}'::jsonb)`, [LESSON, hoa]),
  null);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
