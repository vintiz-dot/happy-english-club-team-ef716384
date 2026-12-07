// Learning journey step 1 (20261207090000): a Lark mic seat names a line when exactly one child sits at that mic,
// after the teacher's own answers and taps; a seat saved or undone recounts the lesson; and every verified piece of a
// child's learning comes back as one timeline, scoped to what the caller may see.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const MIGS = process.argv.slice(2);
const find = (s) => MIGS.find((f) => f.includes(s));
const CHAIN = ["20260717090000", "20261111110000", "class_recorder", "lesson_monitor_pilot", "lesson_monitor_cover_earlier",
  "20261124120000_lesson_monitor_voiceprints", "20261205140000_speaking_journey", "20261128090000_lesson_mic_seats",
  "20261207090000_learning_journey"].map(find);
if (CHAIN.some((f) => !f)) { console.log("usage: learning-journey-evidence.test.mjs <its 9 migrations>"); console.log("0 passed, 1 failed"); process.exit(1); }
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


// The evidence tables, as in production (only the columns the function reads).
const EVIDENCE = `
  CREATE TABLE public.video_submissions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), student_id uuid, class_id uuid,
    homework_id uuid, duration_seconds numeric);
  CREATE TABLE public.video_analyses (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), video_submission_id uuid,
    approved_at timestamptz, final_score numeric, final_grade text, final_feedback_parent text, model_notes text);
  CREATE TABLE public.student_work (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), student_id uuid, class_id uuid,
    member_student_ids uuid[], status text, approved_at timestamptz, original_filename text, teacher_notes text, is_teamwork boolean);
  CREATE TABLE public.skill_assessments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), student_id uuid, class_id uuid,
    date date, skill text, score numeric, teacher_comment text);
  CREATE TABLE public.student_vocabulary_entries (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), student_id uuid,
    class_id uuid, word text, created_at timestamptz DEFAULT now());
  CREATE TABLE public.cefr_assessments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), student_id uuid, class_id uuid,
    assessed_at date, level text, source text);
  CREATE TABLE public.student_standardized_tests (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), student_id uuid,
    test_date date, test_name text, cefr_level text, score_label text);
  CREATE TABLE public.exam_reports (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), student_id uuid, class_id uuid,
    exam_date date, created_at timestamptz DEFAULT now(), title text);
  CREATE TABLE public.lesson_reports (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), class_id uuid, session_id uuid,
    approved_at timestamptz, class_part jsonb);
  CREATE TABLE public.lesson_report_students (report_id uuid, student_id uuid);
  CREATE TABLE public.lesson_highlight_cards (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), class_id uuid, session_id uuid,
    student_id uuid, status text, tag text, quote_en text, quote_vi text, tag_word text);
`;

const db = new PGlite();
const q = async (s, p) => (await db.query(s, p)).rows;
const one = async (s, p) => (await q(s, p))[0];
await db.exec(PRELUDE);
for (const f of CHAIN.slice(0, 2)) await db.exec(readFileSync(f, "utf8"));
await db.exec(`GRANT EXECUTE ON FUNCTION public.is_teacher_of_class(uuid, uuid) TO authenticated`);
for (const f of CHAIN.slice(2, 8)) await db.exec(readFileSync(f, "utf8"));
{
  let first = null;
  try { await db.exec(readFileSync(CHAIN[8], "utf8")); } catch (e) { first = e.message; }
  ok("installs before the evidence tables exist (each one is skipped)", first === null, first ?? "");
}
await db.exec(EVIDENCE);
{
  let again = null;
  try { await db.exec(readFileSync(CHAIN[8], "utf8")); } catch (e) { again = e.message; }
  ok("and installs again on top of itself", again === null, again ?? "");
}

const U = (n) => `${String(n).repeat(8)}-0000-4000-8000-000000000000`;
const ADMIN = U(1), VICTOR = U(2), OTHER = U(3), STRANGER = U(4), PARENT = U(5);
await q(`INSERT INTO auth.users (id) SELECT unnest($1::uuid[])`, [[ADMIN, VICTOR, OTHER, STRANGER, PARENT]]);
await q(`INSERT INTO public.user_roles VALUES ($1,'admin'),($2,'teacher'),($3,'teacher'),($4,'teacher'),($5,'family')`,
  [ADMIN, VICTOR, OTHER, STRANGER, PARENT]);
const tVictor = (await one(`INSERT INTO public.teachers (user_id) VALUES ($1) RETURNING id`, [VICTOR])).id;
const tOther = (await one(`INSERT INTO public.teachers (user_id) VALUES ($1) RETURNING id`, [OTHER])).id;
await q(`INSERT INTO public.teachers (user_id) VALUES ($1)`, [STRANGER]);
const VENUS = (await one(`INSERT INTO public.classes (name, default_teacher_id) VALUES ('Venus', $1) RETURNING id`, [tVictor])).id;
const PLUTO = (await one(`INSERT INTO public.classes (name, default_teacher_id) VALUES ('Pluto', $1) RETURNING id`, [tOther])).id;
const kid = async (name, ...classes) => {
  const id = (await one(`INSERT INTO public.students (full_name) VALUES ($1) RETURNING id`, [name])).id;
  for (const c of classes) await q(`INSERT INTO public.enrollments (student_id, class_id) VALUES ($1,$2)`, [id, c]);
  return id;
};
const bee = await kid("Bee", VENUS, PLUTO), max = await kid("Max", VENUS), lin = await kid("Lin", VENUS);
const LESSON = (await one(`INSERT INTO public.sessions (class_id, teacher_id, date, start_time, end_time)
  VALUES ($1,$2, CURRENT_DATE, '16:15','17:45') RETURNING id`, [VENUS, tVictor])).id;
const PLUTO_LESSON = (await one(`INSERT INTO public.sessions (class_id, teacher_id, date, start_time, end_time)
  VALUES ($1,$2, CURRENT_DATE, '18:00','19:30') RETURNING id`, [PLUTO, tOther])).id;
await q(`INSERT INTO public.attendance (session_id, student_id, status) VALUES ($1,$2,'Present'),($1,$3,'Present'),($1,$4,'Present')`,
  [LESSON, bee, max, lin]);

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

// A recording whose lesson window starts now: seat times (the board's `at`) count from here.
await db.exec(`SET session_replication_role = replica`);
const REC = (await one(`INSERT INTO public.class_recordings (class_id, session_id, armed_session_id, session_date,
  scheduled_start, scheduled_end, capture_opens_at, capture_closes_at, status, format, max_duration_ms,
  min_bytes_per_sec, clock_tolerance_ms, late_after_ms, evidence_min_fraction, started_by, delete_after, started_at, pre_start_ms)
  VALUES ($1,$2,$2,CURRENT_DATE, now(), now() + interval '90 min', now() - interval '5 min', now() + interval '100 min',
  'complete', 'opus-webm', 6000000, 100, 5000, 600000, 0.5, $3, now() + interval '30 days', now() - interval '60 s', 5000) RETURNING id`,
  [VENUS, LESSON, VICTOR])).id;
const REPORT = (await one(`INSERT INTO public.lesson_monitor_reports (recording_id, class_id, session_id, session_date,
  teacher_user_id, made_by, job_version, body) VALUES ($1,$2,$3,CURRENT_DATE,$4,$5,'test','{}') RETURNING id`,
  [REC, VENUS, LESSON, VICTOR, ADMIN])).id;
await db.exec(`SET session_replication_role = origin`);

const body = {
  lesson: { duration_s: 5400 },
  mics: { teacher_worn: true },
  lines: [
    { t: 5, e: 8, text: "I have a red bike.", src: "mic1" },
    { t: 10, e: 12, text: "Me too.", src: "mic2" },
    { t: 14, e: 16, text: "Everyone talking at once.", src: "mic1", g: "G5" },
    { t: 18, e: 20, text: "Good, now page ten.", src: "mic1", who: "T" },
    { t: 22, e: 26, text: "Can I go to the board?", src: "mic1", g: "G6" },
    { t: 30, e: 31, text: "Yes.", src: "mic1", m: max },
    { t: 40, e: 42, text: "Nobody sits here.", src: "mic3" },
    { t: 44, e: 47, text: "Room mic only.", src: "room" },
    { t: 50, e: 52, text: "uh", src: "mic1", f: true },
  ],
};
await q(`UPDATE public.lesson_monitor_reports SET body = $2::jsonb WHERE id = $1`, [REPORT, JSON.stringify(body)]);
const groups = JSON.stringify(["G5", "G6"].map((key) => ({ key, seconds: 4, lines: 1, suggested: null, score: null })));
eq("the laptop saves the groups", await rpc(ADMIN, `SELECT public.lesson_monitor_save_voice_groups($1,$2::jsonb)`, [REC, groups]), null);
eq("the teacher answers G5: several voices", await rpc(VICTOR, `SELECT public.lesson_monitor_name_voice_group($1,'G5','several',NULL)`, [REPORT]), null);
eq("and names G6 as Max", await rpc(VICTOR, `SELECT public.lesson_monitor_name_voice_group($1,'G6','child',$2)`, [REPORT, max]), null);

const rowsOf = async () => Object.fromEntries((await q(`SELECT * FROM public.speaking_journey_lessons WHERE report_id = $1`, [REPORT]))
  .map((r) => [r.student_id, r]));
const n = (r) => r ? [Number(r.confirmed_s), Number(r.named_s), Number(r.tapped_s), Number(r.seat_s), r.turns] : null;
let rows = await rowsOf();
eq("before the board is filled: Bee has nothing", n(rows[bee]), [0, 0, 0, 0, 0]);
eq("Max has his named line and his tap", n(rows[max]), [5, 4, 1, 0, 2]);

// The teacher fills the mic board during the lesson: Bee alone at mic 1, Max and Lin sharing mic 2.
for (const [k, mic] of [[bee, 1], [max, 2], [lin, 2]]) {
  eq(`the teacher seats a child at mic ${mic}`,
    await rpc(VICTOR, `INSERT INTO public.lesson_mic_seats (session_id, student_id, mic) VALUES ($1,$2,$3)`, [LESSON, k, mic]), null);
}
rows = await rowsOf();
eq("saving a seat recounts the lesson: Bee gets the mic 1 line, by seat",
  n(rows[bee]), [3, 0, 0, 3, 1]);
eq("Bee's words come from that line", [rows[bee].words, rows[bee].distinct_words], [5, 5]);
eq("not the several-voices group, the teacher's line, a faded line or Max's named and tapped lines (they stay his)",
  n(rows[max]), [5, 4, 1, 0, 2]);
eq("two children on one mic: that mic names nobody", n(rows[lin]), [0, 0, 0, 0, 0]);
eq("coverage counts the children's mic lines, attributed or not",
  [Number(rows[bee].lesson_child_s), Number(rows[bee].lesson_attributed_s)], [14, 8]); // heard on child mics: 3 + 2 + 2 (several) + 4 + 1 + 2 (mic 3); tied to a child: 3 + 4 + 1

// A seat saved after the lesson is that child's seat for the whole lesson.
await db.exec(`SET session_replication_role = replica`);
await q(`INSERT INTO public.lesson_mic_seats (session_id, class_id, student_id, mic, at, set_by)
  VALUES ($1,$2,$3,3, now() + interval '3 hours', $4)`, [LESSON, VENUS, max, VICTOR]);
await db.exec(`SET session_replication_role = origin`);
await q(`SELECT public.speaking_journey__refresh($1)`, [REPORT]);
rows = await rowsOf();
eq("Max, moved to mic 3 after class, has mic 3's line by seat", n(rows[max]), [7, 4, 1, 2, 3]);
eq("and leaves Lin alone at mic 2, so she has its line", n(rows[lin]), [2, 0, 0, 2, 1]);

// Undo: deleting Bee's seat takes her line away again.
await q(`DELETE FROM public.lesson_mic_seats WHERE student_id = $1`, [bee]);
rows = await rowsOf();
eq("undoing a seat recounts the lesson", n(rows[bee]), [0, 0, 0, 0, 0]);

eq("families read seat time through their child's journey", await (async () => {
  await q(`INSERT INTO public.family_students VALUES ($1,$2)`, [PARENT, lin]);
  const r = await rowsAs(PARENT, `SELECT seat_s, confirmed_s FROM public.speaking_journey_for_student($1, CURRENT_DATE - 60, CURRENT_DATE)`, [lin]);
  return r.map((x) => [Number(x.seat_s), Number(x.confirmed_s)]);
})(), [[2, 2]]);
ok("the engine's guess still is not in it", !("likely_s" in (await rowsAs(PARENT,
  `SELECT * FROM public.speaking_journey_for_student($1, CURRENT_DATE - 60, CURRENT_DATE)`, [lin]))[0]));
eq("'since joining' works: a period of years is allowed",
  await rpc(PARENT, `SELECT * FROM public.speaking_journey_for_student($1, CURRENT_DATE - 3000, CURRENT_DATE)`, [lin]), null);
refused("but not an unbounded one",
  await rpc(PARENT, `SELECT * FROM public.speaking_journey_for_student($1, CURRENT_DATE - 5000, CURRENT_DATE)`, [lin]), /at most 4000 days/);

// ---- evidence
const HW_V = (await one(`INSERT INTO public.homeworks (class_id, title, submission_type) VALUES ($1,'My weekend','standard') RETURNING id`, [VENUS])).id;
const HW_P = (await one(`INSERT INTO public.homeworks (class_id, title, submission_type) VALUES ($1,'Pluto poem','video') RETURNING id`, [PLUTO])).id;
const HW_U = (await one(`INSERT INTO public.homeworks (class_id, title) VALUES ($1,'Not graded yet') RETURNING id`, [VENUS])).id;
await q(`INSERT INTO public.homework_submissions (homework_id, student_id, grade, teacher_feedback, graded_at) VALUES
  ($1,$4,'A','Lovely detail.', now()), ($2,$4,'B',NULL, now()), ($3,$4,NULL,NULL,NULL)`, [HW_V, HW_P, HW_U, bee]);
const VS = (await one(`INSERT INTO public.video_submissions (student_id, class_id, homework_id, duration_seconds)
  VALUES ($1,$2,$3,61.4) RETURNING id`, [bee, PLUTO, HW_P])).id;
const VS2 = (await one(`INSERT INTO public.video_submissions (student_id, class_id) VALUES ($1,$2) RETURNING id`, [bee, VENUS])).id;
await q(`INSERT INTO public.video_analyses (video_submission_id, approved_at, final_score, final_grade, final_feedback_parent, model_notes)
  VALUES ($1, now(), 8, 'B+', 'Clear voice.', 'AI SECRET'), ($2, NULL, 3, 'D', 'draft', 'AI DRAFT')`, [VS, VS2]);
await q(`INSERT INTO public.student_work (student_id, class_id, member_student_ids, status, approved_at, original_filename, teacher_notes, is_teamwork) VALUES
  ($1,$3,NULL,'approved',now(),'poster.jpg','Great colours.',false),
  ($2,$3,ARRAY[$1]::uuid[],'approved',now(),'team.jpg','Good teamwork.',true),
  ($1,$3,NULL,'pending',NULL,'draft.jpg',NULL,false)`, [bee, max, VENUS]);
await q(`INSERT INTO public.skill_assessments (student_id, class_id, date, skill, score, teacher_comment) VALUES ($1,$2,CURRENT_DATE,'speaking',7,'More confident.')`, [bee, VENUS]);
await q(`INSERT INTO public.student_vocabulary_entries (student_id, class_id, word) VALUES ($1,$2,'brave'),($1,$2,'curious'),($1,NULL,'zebra'),($1,$3,'planet')`, [bee, VENUS, PLUTO]);
await q(`INSERT INTO public.cefr_assessments (student_id, class_id, assessed_at, level, source) VALUES
  ($1,$2,CURRENT_DATE,'A2','teacher'),($1,$2,CURRENT_DATE,'B1','transcript')`, [bee, VENUS]);
await q(`INSERT INTO public.student_standardized_tests (student_id, test_date, test_name, cefr_level, score_label) VALUES ($1,CURRENT_DATE,'Movers','A1','12 shields')`, [bee]);
await q(`INSERT INTO public.exam_reports (student_id, class_id, exam_date, title) VALUES ($1,$2,CURRENT_DATE,'Term 1 exam'),($1,$2,CURRENT_DATE - 900,'Too old')`, [bee, VENUS]);
const LR = (await one(`INSERT INTO public.lesson_reports (class_id, session_id, approved_at, class_part) VALUES ($1,$2,now(),'{"lesson":{"title":"Animals"}}') RETURNING id`, [VENUS, LESSON])).id;
const LR2 = (await one(`INSERT INTO public.lesson_reports (class_id, session_id, approved_at) VALUES ($1,$2,NULL) RETURNING id`, [PLUTO, PLUTO_LESSON])).id;
await q(`INSERT INTO public.lesson_report_students VALUES ($1,$3),($2,$3)`, [LR, LR2, bee]);
await q(`INSERT INTO public.lesson_highlight_cards (class_id, session_id, student_id, status, tag, quote_en, quote_vi, tag_word) VALUES
  ($1,$2,$3,'approved','Brave answer','I think lions are brave.','Con nghĩ sư tử dũng cảm.','brave'),
  ($1,$2,$3,'draft','Draft','not yet',NULL,NULL)`, [VENUS, LESSON, bee]);

// Evidence is dated by the Hanoi day (as the app's hanoiToday() asks), so the period must end on the Hanoi day too:
// from 17:00 UTC, CURRENT_DATE (UTC) is a day behind and today's items would fall outside it.
const HANOI_TODAY = "(now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date";
const ev = async (uid, who = bee, from = `${HANOI_TODAY} - 60`) => {
  const r = await rowsAs(uid, `SELECT * FROM public.learning_journey_evidence($1, ${from}, ${HANOI_TODAY})`, [who]);
  return r;
};
const kinds = (r) => r.map((x) => `${x.kind}:${x.title}`).sort();
const famView = await ev(PARENT, lin);
eq("a parent sees nothing of a child who is not theirs", (await ev(PARENT, bee)).length, 0);
await q(`INSERT INTO public.family_students VALUES ($1,$2)`, [PARENT, bee]);
const fam = await ev(PARENT);
eq("Bee's parent sees every verified item, from both classes", kinds(fam), [
  "exam:Term 1 exam", "highlight:Brave answer", "homework:My weekend", "homework:Pluto poem", "level:Level A2",
  "report:Animals", "skill:Speaking", "test:Movers", "video:Pluto poem", "words:4 new words", "work:poster.jpg", "work:team.jpg"]);
eq("famView for a child with nothing is empty", famView.length, 0);
const json = JSON.stringify(fam);
ok("never an AI draft or the model's notes", !/AI SECRET|AI DRAFT|draft\\.jpg|not yet|B1|Not graded/.test(json), json.slice(0, 200));
eq("the approved video shows the teacher's final figures", fam.find((x) => x.kind === "video").detail,
  { grade: "B+", score: 8, seconds: 61, feedback: "Clear voice." });
eq("the highlight shows the child's words in both languages", fam.find((x) => x.kind === "highlight").detail,
  { word: "brave", quote: "I think lions are brave.", quote_vi: "Con nghĩ sư tử dũng cảm." });
eq("words come one row a day, alphabetical", fam.find((x) => x.kind === "words").detail,
  { count: 4, words: ["brave", "curious", "planet", "zebra"] });
eq("the old exam shows only with a longer period", kinds(await ev(PARENT, bee, "CURRENT_DATE - 1000")).includes("exam:Too old"), true);

eq("Victor (Venus) sees Venus items and class-less ones, not Pluto's", kinds(await ev(VICTOR)), [
  "exam:Term 1 exam", "highlight:Brave answer", "homework:My weekend", "level:Level A2", "report:Animals", "skill:Speaking",
  "test:Movers", "words:3 new words", "work:poster.jpg", "work:team.jpg"]);
eq("the Pluto teacher sees Pluto's", kinds(await ev(OTHER)), ["homework:Pluto poem", "test:Movers", "video:Pluto poem", "words:2 new words"]);
eq("a teacher of neither class sees nothing", (await ev(STRANGER)).length, 0);
eq("an admin sees it all", (await ev(ADMIN)).length, fam.length);
refused("signed out is refused", await rpc(null, `SELECT * FROM public.learning_journey_evidence($1, CURRENT_DATE - 1, CURRENT_DATE)`, [bee]), /Sign in first|permission denied/);
refused("a backwards period is refused", await rpc(PARENT, `SELECT * FROM public.learning_journey_evidence($1, CURRENT_DATE, CURRENT_DATE - 1)`, [bee]), /at most 4000 days/);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
