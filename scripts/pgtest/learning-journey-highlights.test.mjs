// Learning journey step 2 (20261207120000), and step 4 (20261207150000, English sentences, at the end): who said each line is decided in one place (speaking_journey__lines),
// the journey's counts read it unchanged, and a present child with no highlight gets a draft from a line the teacher
// tied to them, only in their own words, only through the lesson's staff, never for a family that said no.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const MIGS = process.argv.slice(2);
const find = (s) => MIGS.find((f) => f.includes(s));
const CHAIN = ["20260717090000", "20261111110000", "class_recorder", "lesson_monitor_pilot", "lesson_monitor_cover_earlier",
  "20261121130000_lesson_reports", "20261129090000_class_highlights", "20261130140000_transcribe_stopped_late_recordings",
  "20261201180000_lesson_highlights", "20261124120000_lesson_monitor_voiceprints", "20261205140000_speaking_journey",
  "20261128090000_lesson_mic_seats", "20261207090000_learning_journey", "20261207120000_learning_journey",
  "20261207150000_learning_journey_sentences"].map(find);
if (CHAIN.some((f) => !f)) { console.log("usage: learning-journey-highlights.test.mjs <its 15 migrations>"); console.log("0 passed, 1 failed"); process.exit(1); }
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

// 20261130140000 patches functions earlier migrations installed; only its lesson_monitor__readable is needed here.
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
for (const f of CHAIN.slice(2, 7)) await db.exec(readFileSync(f, "utf8"));
await db.exec(readableOnly(readFileSync(CHAIN[7], "utf8")));
for (const f of CHAIN.slice(8, 13)) await db.exec(readFileSync(f, "utf8"));
for (const round of ["applies on top of step 1 and the lesson highlights", "and applies a second time"]) {
  let err = null;
  try { await db.exec(readFileSync(CHAIN[13], "utf8")); } catch (e) { err = e.message; }
  ok(round, err === null, err ?? "");
}

const U = (n) => `${String(n).repeat(8)}-0000-4000-8000-000000000000`;
const ADMIN = U(1), VICTOR = U(2), OTHER = U(3), PARENT = U(5);
await q(`INSERT INTO auth.users (id) SELECT unnest($1::uuid[])`, [[ADMIN, VICTOR, OTHER, PARENT]]);
await q(`INSERT INTO public.user_roles VALUES ($1,'admin'),($2,'teacher'),($3,'teacher'),($4,'family')`, [ADMIN, VICTOR, OTHER, PARENT]);
const tVictor = (await one(`INSERT INTO public.teachers (user_id) VALUES ($1) RETURNING id`, [VICTOR])).id;
const tOther = (await one(`INSERT INTO public.teachers (user_id) VALUES ($1) RETURNING id`, [OTHER])).id;
const VENUS = (await one(`INSERT INTO public.classes (name, default_teacher_id) VALUES ('Venus', $1) RETURNING id`, [tVictor])).id;
await q(`INSERT INTO public.classes (name, default_teacher_id) VALUES ('Pluto', $1)`, [tOther]);
const kid = async (name) => {
  const id = (await one(`INSERT INTO public.students (full_name) VALUES ($1) RETURNING id`, [name])).id;
  await q(`INSERT INTO public.enrollments (student_id, class_id) VALUES ($1,$2)`, [id, VENUS]);
  return id;
};
const bee = await kid("Bee"), max = await kid("Max"), lin = await kid("Lin");
const LESSON = (await one(`INSERT INTO public.sessions (class_id, teacher_id, date, start_time, end_time)
  VALUES ($1,$2, CURRENT_DATE, '16:15','17:45') RETURNING id`, [VENUS, tVictor])).id;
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
await q(`UPDATE public.lesson_monitor_reports SET body = $2::jsonb WHERE id = $1`, [REPORT, JSON.stringify({
  lesson: { duration_s: 5400 },
  mics: { teacher_worn: true },
  lines: [
    { t: 5, e: 8, text: "Um, I have a red bike at home.", src: "mic1" },
    { t: 10, e: 12, text: "Me too.", src: "mic2" },
    { t: 18, e: 20, text: "Good, now page ten.", src: "mic1", who: "T" },
    { t: 22, e: 26, text: "Can I go to the board please?", src: "mic1", g: "G6" },
    { t: 30, e: 31, text: "Yes.", src: "mic1", m: max },
  ],
})]);
eq("the laptop saves the groups", await rpc(ADMIN, `SELECT public.lesson_monitor_save_voice_groups($1,$2::jsonb)`,
  [REC, JSON.stringify([{ key: "G6", seconds: 4, lines: 1, suggested: null, score: null }])]), null);
eq("the teacher names G6 as Max", await rpc(VICTOR, `SELECT public.lesson_monitor_name_voice_group($1,'G6','child',$2)`, [REPORT, max]), null);
for (const [k, mic] of [[bee, 1], [max, 2], [lin, 2]]) {
  eq(`a seat at mic ${mic}`, await rpc(VICTOR, `INSERT INTO public.lesson_mic_seats (session_id, student_id, mic) VALUES ($1,$2,$3)`, [LESSON, k, mic]), null);
}

// ---- one place decides, and the counts are unchanged
const rows = Object.fromEntries((await q(`SELECT * FROM public.speaking_journey_lessons WHERE report_id = $1`, [REPORT])).map((r) => [r.student_id, r]));
const n = (r) => [Number(r.confirmed_s), Number(r.named_s), Number(r.tapped_s), Number(r.seat_s), r.turns, r.words];
eq("Bee: her line by seat, as step 1 counted it", n(rows[bee]), [3, 0, 0, 3, 1, 8]);
eq("Max: his named line and his tap", n(rows[max]), [5, 4, 1, 0, 2, 8]);
eq("Lin shares a mic: nothing", n(rows[lin]), [0, 0, 0, 0, 0, 0]);
eq("coverage the same as before", [Number(rows[bee].lesson_child_s), Number(rows[bee].lesson_attributed_s)], [10, 8]);
const sums = await q(`SELECT who::text AS who, sum(dur)::float AS s FROM public.speaking_journey__lines($1) WHERE who IS NOT NULL GROUP BY who`, [REPORT]);
ok("the lines add up to each child's counted time", sums.every((x) => Math.abs(x.s - Number(rows[x.who].confirmed_s)) < 0.05) && sums.length === 2,
  JSON.stringify(sums));
refused("nobody signed in calls the lines function directly", await rpc(VICTOR, `SELECT * FROM public.speaking_journey__lines($1)`, [REPORT]), /permission denied/);

// ---- the lesson's attributed lines
const lines = await rowsAs(VICTOR, `SELECT student_id, t_start_ms::int AS t, text, how FROM public.lesson_highlights_child_lines($1)`, [LESSON]);
eq("the teacher reads each child's attributed lines", lines.map((l) => [l.student_id === bee ? "bee" : l.student_id === max ? "max" : "?", l.t, l.how]),
  [["bee", 5000, "seat"], ["max", 22000, "named"], ["max", 30000, "tapped"]]);
refused("another class's teacher cannot", await rpc(OTHER, `SELECT * FROM public.lesson_highlights_child_lines($1)`, [LESSON]), /lesson's staff/);
refused("nor can a parent", await rpc(PARENT, `SELECT * FROM public.lesson_highlights_child_lines($1)`, [LESSON]), /lesson's staff/);

// ---- a draft from a line
const add = (uid, student, t, quote, tag = "full_sentence") => rpc(uid,
  `SELECT public.lesson_highlights_add_line_draft($1,$2,$3,$4,'Con có một chiếc xe đạp đỏ.',$5,NULL,'{"score":30}'::jsonb)`,
  [LESSON, student, t, quote, tag]);
refused("a quote that is not in the line is refused", await add(VICTOR, bee, 5000, "I have a blue bike"), /own words/);
refused("a quote from another child's line is refused", await add(VICTOR, max, 5000, "I have a red bike"), /own words/);
refused("the teacher-star tag is only for stars", await add(VICTOR, bee, 5000, "I have a red bike", "teacher_star"), /measured tags/);
refused("another class's teacher cannot add one", await add(OTHER, bee, 5000, "I have a red bike"), /lesson's staff/);
eq("the teacher's judge adds Bee's draft from her seat line (the filler taken out)", await add(VICTOR, bee, 5000, "I have a red bike at home"), null);
const card = await one(`SELECT * FROM public.lesson_highlight_cards WHERE student_id = $1`, [bee]);
eq("a draft, from a line, with where the line came from", [card.status, card.source, card.quote_en, Number(card.t_start_ms), card.why],
  ["draft", "line", "I have a red bike at home", 5000, { score: 30, attributed: "seat" }]);
refused("one card per child", await add(VICTOR, bee, 5000, "I have a red bike"), /already has a card/);
const run = await one(`SELECT status FROM public.lesson_highlight_runs WHERE session_id = $1`, [LESSON]);
eq("a lesson with no stars gets its run, ready", run?.status, "ready");
ok("and the teacher's bell rings", (await q(`SELECT count(*)::int AS n FROM public.notifications WHERE user_id = $1 AND type = 'lesson_highlights_ready'`, [VICTOR]))[0].n >= 1);
await q(`UPDATE public.students SET reception_video_opt_out = true WHERE id = $1`, [max]);
refused("a child whose family said no gets no draft", await add(VICTOR, max, 22000, "Can I go to the board"), /said no/);

// ---- approved, it reaches the family's journey
eq("the teacher approves it", await rpc(VICTOR, `SELECT public.lesson_highlights_decide($1, ARRAY[$2]::uuid[], '{}')`, [LESSON, card.id]), null);
await q(`INSERT INTO public.family_students VALUES ($1,$2)`, [PARENT, bee]);
const ev = await rowsAs(PARENT, `SELECT kind, detail FROM public.learning_journey_evidence($1, (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - 7, (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date)`, [bee]);
eq("Bee's parent sees the approved highlight in her journey", ev.filter((x) => x.kind === "highlight").map((x) => x.detail.quote), ["I have a red bike at home"]);

// ---- step 4: English sentences (20261207150000)
const before4 = await q(`SELECT student_id, confirmed_s, words FROM public.speaking_journey_lessons WHERE report_id = $1 ORDER BY student_id`, [REPORT]);
for (const round of ["step 4 applies on top of step 2", "and a second time"]) {
  let err = null;
  try { await db.exec(readFileSync(CHAIN[14], "utf8")); } catch (e) { err = e.message; }
  ok(round, err === null, err ?? "");
}
const isS = async (t) => (await one(`SELECT public.speaking_journey__is_sentence($1) AS s`, [t])).s;
eq("full sentences: 4 words and a verb", [await isS("I have a red bike."), await isS("Can I go to the board please?"),
  await isS("She doesn't like it"), await isS("It's my turn now"), await isS("We visited the zoo")], [true, true, true, true, true]);
eq("not sentences: short, no verb, Vietnamese, an -ed adjective", [await isS("Yes."), await isS("Me too."), await isS("The big red bus"),
  await isS("Con có một chiếc xe đạp"), await isS("so very very tired"), await isS(null)], [false, false, false, false, false, false]);
const after4 = Object.fromEntries((await q(`SELECT * FROM public.speaking_journey_lessons WHERE report_id = $1`, [REPORT])).map((r) => [r.student_id, r]));
eq("each child's sentences: Bee 1 (her seat line), Max 1 (named; his tapped 'Yes.' is not one), Lin 0",
  [after4[bee].sentences, after4[max].sentences, after4[lin].sentences], [1, 1, 0]);
eq("the other counts are unchanged by step 4", (await q(`SELECT student_id, confirmed_s, words FROM public.speaking_journey_lessons WHERE report_id = $1 ORDER BY student_id`, [REPORT])), before4);
const mine = await rowsAs(PARENT, `SELECT sentences FROM public.speaking_journey_for_student($1, CURRENT_DATE - 7, CURRENT_DATE)`, [bee]);
eq("the family's read carries the sentences", mine.map((r) => r.sentences), [1]);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
