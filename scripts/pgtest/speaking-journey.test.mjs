// Speaking journey (20261205140000): each child's spoken contribution per lesson, kept past the report window,
// counted only from what a PERSON tied to the child (a named voice group, a "Who's speaking" tap). The voice
// engine's guess is kept apart and never reaches a family. Built on the lesson monitor + voiceprints chain.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const MIGS = process.argv.slice(2);
const find = (s) => MIGS.find((f) => f.includes(s));
const CHAIN = ["20260717090000", "20261111110000", "class_recorder", "lesson_monitor_pilot", "lesson_monitor_cover_earlier",
  "20261124120000_lesson_monitor_voiceprints", "20261205140000_speaking_journey"].map(find);
if (CHAIN.some((f) => !f)) { console.log("usage: speaking-journey.test.mjs <its 7 migrations>"); console.log("0 passed, 1 failed"); process.exit(1); }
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

const db = new PGlite();
const q = async (s, p) => (await db.query(s, p)).rows;
const one = async (s, p) => (await q(s, p))[0];
await db.exec(PRELUDE);
for (const f of CHAIN.slice(0, 2)) await db.exec(readFileSync(f, "utf8"));
await db.exec(`GRANT EXECUTE ON FUNCTION public.is_teacher_of_class(uuid, uuid) TO authenticated`);
for (const f of CHAIN.slice(2)) await db.exec(readFileSync(f, "utf8"));
ok("applies on top of the lesson monitor pilot", true);
{
  let again = null;
  try { await db.exec(readFileSync(CHAIN[6], "utf8")); } catch (e) { again = e.message; }
  ok("and applies a second time", again === null, again ?? "");
}

const U = (n) => `${String(n).repeat(8)}-0000-4000-8000-000000000000`;
const ADMIN = U(1), VICTOR = U(2), OTHER = U(3), PARENT = U(5);
await q(`INSERT INTO auth.users (id) SELECT unnest($1::uuid[])`, [[ADMIN, VICTOR, OTHER, PARENT]]);
await q(`INSERT INTO public.user_roles VALUES ($1,'admin'),($2,'teacher'),($3,'teacher'),($4,'family')`, [ADMIN, VICTOR, OTHER, PARENT]);
const tVictor = (await one(`INSERT INTO public.teachers (user_id) VALUES ($1) RETURNING id`, [VICTOR])).id;
const tOther = (await one(`INSERT INTO public.teachers (user_id) VALUES ($1) RETURNING id`, [OTHER])).id;
const VENUS = (await one(`INSERT INTO public.classes (name, default_teacher_id) VALUES ('Venus', $1) RETURNING id`, [tVictor])).id;
const PLUTO = (await one(`INSERT INTO public.classes (name, default_teacher_id) VALUES ('Pluto', $1) RETURNING id`, [tOther])).id;
const kid = async (name, cls, start = "2026-01-01", end = null) => {
  const id = (await one(`INSERT INTO public.students (full_name) VALUES ($1) RETURNING id`, [name])).id;
  await q(`INSERT INTO public.enrollments (student_id, class_id, start_date, end_date) VALUES ($1,$2,$3,$4)`, [id, cls, start, end]);
  return id;
};
const bee = await kid("Bee", VENUS), max = await kid("Max", VENUS), noVp = await kid("No Voiceprint", VENUS);
const pluto = await kid("Pluto Kid", PLUTO);
const LESSON = (await one(`INSERT INTO public.sessions (class_id, teacher_id, date, start_time, end_time)
  VALUES ($1,$2, CURRENT_DATE, '16:15','17:45') RETURNING id`, [VENUS, tVictor])).id;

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
const OLDLESSON = (await one(`INSERT INTO public.sessions (class_id, teacher_id, date, start_time, end_time)
  VALUES ($1,$2, CURRENT_DATE - 45, '16:15','17:45') RETURNING id`, [VENUS, tVictor])).id;
await q(`INSERT INTO public.attendance (session_id, student_id, status) VALUES ($1,$2,'Present'),($1,$3,'Late'),($1,$4,'Absent')`,
  [LESSON, bee, noVp, max]);
for (const k of [bee, max, noVp]) await rpc(ADMIN, `SELECT public.lesson_monitor_record_voiceprint_consent($1,'granted','form')`, [k]);

// ---- reports set up directly (the pilot's own tests cover saving one); the body is written with triggers ON
const recording = async (session, date) => {
  await db.exec(`SET session_replication_role = replica`);
  const rec = (await one(`INSERT INTO public.class_recordings (class_id, session_id, armed_session_id, session_date,
    scheduled_start, scheduled_end, capture_opens_at, capture_closes_at, status, format, max_duration_ms,
    min_bytes_per_sec, clock_tolerance_ms, late_after_ms, evidence_min_fraction, started_by, delete_after, started_at, pre_start_ms)
    VALUES ($1,$2,$2,$3, now(), now() + interval '90 min', now() - interval '5 min', now() + interval '100 min',
    'complete', 'opus-webm', 6000000, 100, 5000, 600000, 0.5, $4, now() + interval '30 days', now() - interval '60 s', 5000) RETURNING id`,
    [VENUS, session, date, VICTOR])).id;
  const rep = (await one(`INSERT INTO public.lesson_monitor_reports (recording_id, class_id, session_id, session_date,
    teacher_user_id, made_by, job_version, body) VALUES ($1,$2,$3,$4,$5,$6,'test','{}') RETURNING id`,
    [rec, VENUS, session, date, VICTOR, ADMIN])).id;
  await db.exec(`SET session_replication_role = origin`);
  return { rec, rep };
};
const today = (await one(`SELECT CURRENT_DATE::text AS d`)).d;
const { rec: REC, rep: REPORT } = await recording(LESSON, today);

const body = {
  schema: "hec-lesson-monitor/1",
  lesson: { duration_s: 5400 },
  mics: { teacher_worn: true, speaking: { children_s: { [max]: 12.5, [bee]: 3, "not-an-id": 9 } } },
  voice: { groups: [{ key: "G9", enrol: true, seconds: 7 }] },
  lines: [
    { t: 0, e: 5, text: "Good morning class, open your books.", who: "T" },
    { t: 6, e: 9, text: "I like football because it is fun.", g: "G1" },
    { t: 10, e: 12, text: "What is your favourite sport?", g: "G1" },
    { t: 13, e: 16, text: "My favourite sport is swimming.", g: "G2", m: max },
    { t: 17, e: 19, text: "Con không biết.", g: "G2", m: max },
    { t: 20, e: 22, text: "uh", g: "G3", f: true },
    { t: 23, e: 30, text: "The quick brown fox jumps.", g: "G9" },
    { t: 31, e: 33, text: "Yes I can.", g: "G4" },
    { t: 34, e: 36, text: "I can swim.", g: "G1", m: max },
    { t: 40, e: 44, text: "Nobody knows who said this.", g: "G2" },
    { t: 50, e: 51, text: "Stale tap.", m: "99999999-0000-4000-8000-000000000000" },
  ],
};
await q(`UPDATE public.lesson_monitor_reports SET body = $2::jsonb WHERE id = $1`, [REPORT, JSON.stringify(body)]);
const groups = JSON.stringify(["G1", "G2", "G3", "G4", "G9"].map((key) => ({ key, seconds: 5, lines: 2, suggested: null, score: null })));
eq("the laptop saves the report's groups", await rpc(ADMIN, `SELECT public.lesson_monitor_save_voice_groups($1,$2::jsonb)`, [REC, groups]), null);

const rowsOf = async (rep = REPORT) => Object.fromEntries((await q(`SELECT * FROM public.speaking_journey_lessons WHERE report_id = $1`, [rep]))
  .map((r) => [r.student_id, r]));
let rows = await rowsOf();
eq("before any answer, the taps count: Max has every line he was tapped on",
  [Number(rows[max].confirmed_s), Number(rows[max].tapped_s), rows[max].turns], [7, 7, 3]);
ok("a child present but not yet tied to a line has a row of zeros (observed, not silent)",
  rows[bee] && Number(rows[bee].confirmed_s) === 0 && rows[bee].attended === true);
ok("so does a child marked Late", rows[noVp]?.attended === true);
ok("an absent child with a tap still counts the tap, and is marked not attended", rows[max].attended === false);
ok("a stale tap names nobody", Object.keys(rows).length === 3);

eq("the teacher names G1 as Bee", await rpc(VICTOR, `SELECT public.lesson_monitor_name_voice_group($1,'G1','child',$2)`, [REPORT, bee]), null);
eq("and G4 as the teacher", await rpc(VICTOR, `SELECT public.lesson_monitor_name_voice_group($1,'G4','teacher',NULL)`, [REPORT]), null);
rows = await rowsOf();
const b = rows[bee], m = rows[max];
eq("Bee: the named group's lines, the teacher's answer winning over a tap",
  [Number(b.confirmed_s), Number(b.named_s), Number(b.tapped_s), b.turns, b.questions, Number(b.longest_turn_s)], [7, 7, 0, 3, 1, 3]);
eq("Bee's words and different words", [b.words, b.distinct_words], [15, 13]);
eq("Max keeps his two tapped lines, one of them in Vietnamese",
  [Number(m.confirmed_s), Number(m.tapped_s), m.turns, m.other_lang_turns, m.words], [5, 5, 2, 1, 8]);
eq("the engine's guess is kept apart (staff only) and never added", [Number(m.likely_s), Number(b.likely_s)], [12.5, 3]);
eq("coverage: the children's lines (not the teacher's, not a faded line, not a voice card), and the part tied to a child",
  [Number(b.lesson_child_s), Number(b.lesson_attributed_s), b.lesson_groups, b.lesson_groups_answered], [17, 12, 4, 2]); // the stale tap is a child speaking, tied to nobody
eq("every row carries the same lesson totals", [Number(m.lesson_child_s), Number(rows[noVp].lesson_attributed_s)], [17, 12]);

// ---- who reads
eq("the class's teacher reads the table", (await rowsAs(VICTOR, `SELECT student_id FROM public.speaking_journey_lessons`)).length, 3);
eq("another teacher reads nothing", (await rowsAs(OTHER, `SELECT student_id FROM public.speaking_journey_lessons`)).length, 0);
eq("a parent reads nothing from the table", (await rowsAs(PARENT, `SELECT student_id FROM public.speaking_journey_lessons`)).length, 0);
await q(`INSERT INTO public.family_students VALUES ($1,$2)`, [PARENT, bee]);
const fam = await rowsAs(PARENT, `SELECT * FROM public.speaking_journey_for_student($1, CURRENT_DATE - 60, CURRENT_DATE)`, [bee]);
eq("Bee's parent reads Bee's journey", fam.map((r) => Number(r.confirmed_s)), [7]);
ok("without the engine's guess", !("likely_s" in fam[0]));
eq("and not Max's", (await rowsAs(PARENT, `SELECT * FROM public.speaking_journey_for_student($1, CURRENT_DATE - 60, CURRENT_DATE)`, [max])).length, 0);
eq("the teacher reads a child of their class through it too",
  (await rowsAs(VICTOR, `SELECT * FROM public.speaking_journey_for_student($1, CURRENT_DATE - 60, CURRENT_DATE)`, [max])).length, 1);
eq("another teacher does not", (await rowsAs(OTHER, `SELECT * FROM public.speaking_journey_for_student($1, CURRENT_DATE - 60, CURRENT_DATE)`, [max])).length, 0);
refused("a period over 400 days is refused",
  await rpc(PARENT, `SELECT * FROM public.speaking_journey_for_student($1, CURRENT_DATE - 500, CURRENT_DATE)`, [bee]), /at most 400 days/);
refused("nobody writes the table", await rpc(VICTOR, `DELETE FROM public.speaking_journey_lessons`), /permission denied/);
refused("a teacher cannot rebuild", await rpc(VICTOR, `SELECT public.speaking_journey_rebuild()`), /Admins only/);
eq("an admin rebuilds every report still there", (await rowsAs(ADMIN, `SELECT public.speaking_journey_rebuild() AS n`))[0].n, 3);

// ---- an expired report leaves its numbers; a report deleted in its window takes them
const { rep: OLD } = await recording(OLDLESSON, (await one(`SELECT (CURRENT_DATE - 45)::text AS d`)).d);
await q(`UPDATE public.lesson_monitor_reports SET body = $2::jsonb WHERE id = $1`,
  [OLD, JSON.stringify({ lines: [{ t: 1, e: 4, text: "Hello teacher.", m: bee }] })]);
eq("an older lesson is counted too", Object.keys(await rowsOf(OLD)), [bee]);
await q(`SELECT public.lesson_monitor__purge_expired()`);
eq("the report expires...", (await q(`SELECT count(*)::int AS n FROM public.lesson_monitor_reports WHERE id = $1`, [OLD]))[0].n, 0);
eq("...and its numbers stay: that is the two-month view", Number((await rowsOf(OLD))[bee].confirmed_s), 3);
eq("the teacher's Delete now inside the window", await rpc(VICTOR, `SELECT public.lesson_monitor_delete_report($1)`, [REPORT]), null);
eq("takes that lesson's numbers with it", Object.keys(await rowsOf()).length, 0);

// ---- consent and delete everything
await q(`INSERT INTO public.speaking_journey_lessons (report_id, student_id, class_id, session_date) VALUES (gen_random_uuid(), $1, $2, CURRENT_DATE)`, [max, VENUS]);
eq("a child's monitor consent withdrawn",
  await rpc(ADMIN, `SELECT public.lesson_monitor_record_child_consent($1,'withdrawn','phoned')`, [bee]), null);
eq("removes every number about that child", (await q(`SELECT count(*)::int AS n FROM public.speaking_journey_lessons WHERE student_id = $1`, [bee]))[0].n, 0);
eq("and no other child's", (await q(`SELECT count(*)::int AS n FROM public.speaking_journey_lessons WHERE student_id = $1`, [max]))[0].n, 1);
eq("delete everything runs", await rpc(ADMIN, `SELECT public.lesson_monitor_delete_everything('DELETE ALL PILOT DATA', false)`), null);
eq("and empties the journey", (await q(`SELECT count(*)::int AS n FROM public.speaking_journey_lessons`))[0].n, 0);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
