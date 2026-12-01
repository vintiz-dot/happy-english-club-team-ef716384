// Lesson highlights, the database contract (20261201180000, docs/LESSON_HIGHLIGHTS_BUILD.md WP0).
// Held here: the lesson's staff add and undo their own stars, the server stamps who / when / the recording / the
// offset, another class's teacher and families read and write nothing; runs are admin-written and class-level only;
// a card starts as a draft, keeps its words, is decided only through lesson_highlights_decide (staff of the lesson),
// never for a child whose family said no or who has left the class, one per child; the bell is written once per
// teacher; the live queue and may-continue are admin-only and may-continue opens no lesson monitor run.
// Everything below is made up.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const MIGS = process.argv.slice(2);
const find = (s) => MIGS.find((f) => f.includes(s));
const CHAIN = ["20260717090000", "20261111110000", "class_recorder", "lesson_monitor_pilot", "lesson_monitor_cover_earlier",
  "20261121130000_lesson_reports", "20261129090000_class_highlights", "20261130140000_transcribe_stopped_late_recordings",
  "20261201180000_lesson_highlights"].map(find);
if (CHAIN.some((f) => !f)) { console.log("usage: lesson-highlights-db.test.mjs <its 9 migrations>"); console.log("0 passed, 1 failed"); process.exit(1); }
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
for (const f of CHAIN.slice(2, 7)) {
  try { await db.exec(readFileSync(f, "utf8")); } catch (e) { ok(`applies ${f.split(/[\\/]/).pop()}`, false, e.message); }
}
await db.exec(readableOnly(readFileSync(CHAIN[7], "utf8")));
{
  let err = null;
  try { await db.exec(readFileSync(CHAIN[8], "utf8")); } catch (e) { err = e.message; }
  ok("applies on top of the lesson reports, the recorder and class highlights", err === null, err ?? "");
  let again = null;
  try { await db.exec(readFileSync(CHAIN[8], "utf8")); } catch (e) { again = e.message; }
  ok("and applies a second time", again === null, again ?? "");
}

const U = (n) => `${String(n).repeat(8)}-0000-4000-8000-000000000000`;
const ADMIN = U(1), VICTOR = U(2), OTHER = U(3), TAU = U(4), PARENT = U(5), KID = U(6);
await q(`INSERT INTO auth.users (id) SELECT unnest($1::uuid[])`, [[ADMIN, VICTOR, OTHER, TAU, PARENT, KID]]);
await q(`INSERT INTO public.user_roles VALUES ($1,'admin'),($2,'teacher'),($3,'teacher'),($4,'teacher'),($5,'family'),($6,'student')`,
  [ADMIN, VICTOR, OTHER, TAU, PARENT, KID]);
const tVictor = (await one(`INSERT INTO public.teachers (user_id) VALUES ($1) RETURNING id`, [VICTOR])).id;
const tOther = (await one(`INSERT INTO public.teachers (user_id) VALUES ($1) RETURNING id`, [OTHER])).id;
const ta = (await one(`INSERT INTO public.teaching_assistants (user_id) VALUES ($1) RETURNING id`, [TAU])).id;
const VENUS = (await one(`INSERT INTO public.classes (name, default_teacher_id) VALUES ('Venus', $1) RETURNING id`, [tVictor])).id;
const PLUTO = (await one(`INSERT INTO public.classes (name, default_teacher_id) VALUES ('Pluto', $1) RETURNING id`, [tOther])).id;
const kid = async (name, cls) => {
  const id = (await one(`INSERT INTO public.students (full_name) VALUES ($1) RETURNING id`, [name])).id;
  await q(`INSERT INTO public.enrollments (student_id, class_id) VALUES ($1,$2)`, [id, cls]);
  return id;
};
const ANNA = await kid("Anna", VENUS), BINH = await kid("Binh", VENUS), CHI = await kid("Chi", VENUS);
const DUNG = await kid("Dung", VENUS), PHU = await kid("Phu", PLUTO);
// Ella left Venus yesterday; she was there three days ago.
const ELLA = (await one(`INSERT INTO public.students (full_name) VALUES ('Ella') RETURNING id`)).id;
const TODAY = (await one(`SELECT (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date::text AS d`)).d;
await q(`INSERT INTO public.enrollments (student_id, class_id, end_date) VALUES ($1,$2, $3::date - 1)`, [ELLA, VENUS, TODAY]);
await q(`INSERT INTO public.family_students VALUES ($1,$2)`, [PARENT, ANNA]);

const lesson = async (cls, teacher, offsetDays = 0, status = "Scheduled") => (await one(
  `INSERT INTO public.sessions (class_id, teacher_id, date, start_time, end_time, status)
   VALUES ($1,$2, $3::date + $4::int, '16:15','17:45', $5) RETURNING id`, [cls, teacher, TODAY, offsetDays, status])).id;
const LESSON = await lesson(VENUS, tVictor);
const EARLIER = await lesson(VENUS, tVictor, -3);
const PLUTO_LESSON = await lesson(PLUTO, tOther);
await q(`INSERT INTO public.session_participants (session_id, teaching_assistant_id) VALUES ($1,$2)`, [LESSON, ta]);

// A recording under way: started 60 s ago with 1.5 s of audio before the start.
await db.exec(`SET session_replication_role = replica`);
const recording = async (sess, cls, status, dateExpr = "$4::date") => (await one(`INSERT INTO public.class_recordings (class_id,
  session_id, armed_session_id, session_date, scheduled_start, scheduled_end, capture_opens_at, capture_closes_at, status,
  format, max_duration_ms, min_bytes_per_sec, clock_tolerance_ms, late_after_ms, evidence_min_fraction, started_by,
  delete_after, started_at, pre_start_ms)
  VALUES ($1,$2,$2,${dateExpr}, now(), now() + interval '90 min', now() - interval '5 min', now() + interval '100 min',
  $3, 'opus-webm', 6000000, 100, 5000, 600000, 0.5, $5, now() + interval '30 days', now() - interval '60 s', 1500) RETURNING id`,
  [cls, sess, status, TODAY, VICTOR])).id;
const REC = await recording(LESSON, VENUS, "recording");
const OLD_REC = await recording(EARLIER, VENUS, "complete", "$4::date - 3");
await db.exec(`SET session_replication_role = origin`);

async function as(uid, fn) {
  await db.exec("BEGIN");
  await db.query(`SELECT set_config('test.uid', $1, true)`, [uid ?? ""]);
  await db.exec(`SET LOCAL ROLE authenticated`);
  try { const out = await fn(); await db.exec("COMMIT"); return out; }
  catch (e) { await db.exec("ROLLBACK"); throw e; }
}
const tryAs = async (uid, fn) => { try { await as(uid, fn); return null; } catch (e) { return e.message; } };
const rowsAs = async (uid, s, p) => (await as(uid, () => db.query(s, p))).rows;
const star = (uid, sess, ids = [], extra = {}) => tryAs(uid, () => db.query(
  `INSERT INTO public.lesson_highlight_marks (session_id, student_ids, client_at, made_by, at, offset_ms)
   VALUES ($1, $2::uuid[], $3, $4, $5, $6)`,
  [sess, ids, extra.client_at ?? null, extra.made_by ?? null, extra.at ?? null, extra.offset_ms ?? null]));

// ---------------------------------------------------------------- 1. the stars
eq("the teacher stars a moment (only the lesson is sent)", await star(VICTOR, LESSON), null);
const s1 = await one(`SELECT * FROM public.lesson_highlight_marks ORDER BY created_at LIMIT 1`);
eq("the server stamps who, the class and the recording", [s1.made_by, s1.class_id, s1.recording_id], [VICTOR, VENUS, REC]);
ok("and the offset into the audio (60 s + 1.5 s before the start)", Number(s1.offset_ms) >= 61000 && Number(s1.offset_ms) <= 66000, String(s1.offset_ms));
eq("the TA stars a moment naming Anna, claiming another time, author and offset",
  await star(TAU, LESSON, [ANNA], { client_at: "2026-01-01T00:00:00Z", made_by: VICTOR, at: "2020-01-01T00:00:00Z", offset_ms: 5 }), null);
const s2 = await one(`SELECT * FROM public.lesson_highlight_marks WHERE made_by = $1`, [TAU]);
ok("the claim is kept as client_at only: at, made_by and offset_ms are the server's",
  s2 && new Date(s2.at).getFullYear() >= 2026 && Number(s2.offset_ms) > 60000 && new Date(s2.client_at).getUTCFullYear() === 2026,
  JSON.stringify(s2 && { at: s2.at, offset_ms: s2.offset_ms }));
refused("a child of another class cannot be starred", await star(VICTOR, LESSON, [PHU]), /enrolled/);
refused("another class's teacher cannot star", await star(OTHER, LESSON), /row-level security/);
refused("a parent cannot star", await star(PARENT, LESSON), /row-level security/);
eq("another class's teacher reads no star", (await rowsAs(OTHER, `SELECT id FROM public.lesson_highlight_marks`)).length, 0);
eq("a parent reads no star", (await rowsAs(PARENT, `SELECT id FROM public.lesson_highlight_marks`)).length, 0);
eq("a student reads no star", (await rowsAs(KID, `SELECT id FROM public.lesson_highlight_marks`)).length, 0);
eq("the lesson's staff read both", (await rowsAs(TAU, `SELECT id FROM public.lesson_highlight_marks`)).length, 2);
await as(VICTOR, () => db.query(`UPDATE public.lesson_highlight_marks SET student_ids = ARRAY[$1::uuid] WHERE made_by = $2`, [BINH, VICTOR]));
eq("staff cannot rewrite a star (no UPDATE policy)",
  (await one(`SELECT student_ids FROM public.lesson_highlight_marks WHERE made_by = $1`, [VICTOR])).student_ids, []);
let rewrite = null;
try { await q(`UPDATE public.lesson_highlight_marks SET student_ids = ARRAY[$1::uuid] WHERE made_by = $2`, [BINH, VICTOR]); }
catch (e) { rewrite = e.message; }
refused("nor can the service role", rewrite, /cannot be changed/);
await as(TAU, () => db.query(`DELETE FROM public.lesson_highlight_marks WHERE made_by = $1`, [VICTOR]));
eq("the TA cannot undo the teacher's star", (await q(`SELECT count(*)::int AS n FROM public.lesson_highlight_marks`))[0].n, 2);
await as(VICTOR, () => db.query(`DELETE FROM public.lesson_highlight_marks WHERE made_by = $1`, [VICTOR]));
eq("the teacher undoes their own", (await q(`SELECT made_by FROM public.lesson_highlight_marks`)).map((r) => r.made_by), [TAU]);

// ---------------------------------------------------------------- 2. the run
const runSet = (uid, sql, p) => tryAs(uid, () => db.query(sql, p));
refused("a teacher cannot start a run", await runSet(VICTOR,
  `INSERT INTO public.lesson_highlight_runs (session_id, recording_id) VALUES ($1,$2)`, [LESSON, REC]), /row-level security/);
eq("the admin (the lesson monitor's login) starts it live", await runSet(ADMIN,
  `INSERT INTO public.lesson_highlight_runs (session_id, recording_id, moments, class_id) VALUES ($1,$2,4,$3)`, [LESSON, REC, PLUTO]), null);
const run0 = await one(`SELECT * FROM public.lesson_highlight_runs WHERE session_id = $1`, [LESSON]);
eq("live, its class taken from the lesson", [run0.status, run0.class_id, run0.moments], ["live", VENUS, 4]);
refused("one run per lesson", await runSet(ADMIN,
  `INSERT INTO public.lesson_highlight_runs (session_id) VALUES ($1)`, [LESSON]), /lesson_highlight_runs_one_per_lesson/);
refused("stats cannot carry a child", await runSet(ADMIN,
  `UPDATE public.lesson_highlight_runs SET stats = $2::jsonb WHERE session_id = $1`,
  [LESSON, JSON.stringify({ children_spoke: 3, by_child: { [ANNA]: 12 } })]), /class_level_stats/);
refused("stats keep their shapes", await runSet(ADMIN,
  `UPDATE public.lesson_highlight_runs SET stats = $2::jsonb WHERE session_id = $1`,
  [LESSON, JSON.stringify({ children_spoke: "three" })]), /class_level_stats/);
eq("class-level stats are accepted", await runSet(ADMIN,
  `UPDATE public.lesson_highlight_runs SET status = 'judging', stats = $2::jsonb WHERE session_id = $1`,
  [LESSON, JSON.stringify({ children_spoke: 3, english_lines: 9, target_words_used: ["enormous", "giraffe"] })]), null);
eq("the lesson's staff read the run", (await rowsAs(TAU, `SELECT status FROM public.lesson_highlight_runs`)).map((r) => r.status), ["judging"]);
eq("another class's teacher reads no run", (await rowsAs(OTHER, `SELECT id FROM public.lesson_highlight_runs`)).length, 0);
eq("a parent reads no run", (await rowsAs(PARENT, `SELECT id FROM public.lesson_highlight_runs`)).length, 0);

// ---------------------------------------------------------------- 3. the cards
const card = (uid, sess, student, extra = {}) => tryAs(uid, () => db.query(
  `INSERT INTO public.lesson_highlight_cards (session_id, student_id, quote_en, quote_vi, tag, tag_word, source,
     t_start_ms, t_end_ms, why, status, decided_by, show_until)
   VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11,$12,$13)`,
  [sess, student, extra.quote ?? "The giraffe is enormous.", "Con hươu cao cổ rất to.", extra.tag ?? "target_word",
   extra.tag === "question" ? null : "enormous", extra.source ?? "star", 61000, 64000, JSON.stringify({ words: 4 }),
   extra.status ?? "draft", extra.decided_by ?? null, extra.show_until ?? null]));
refused("a teacher cannot write a card", await card(VICTOR, LESSON, ANNA), /row-level security/);
refused("a card cannot start approved", await card(ADMIN, LESSON, ANNA, { status: "approved", decided_by: ADMIN }), /starts as a draft/);
eq("the judge drafts Anna's card", await card(ADMIN, LESSON, ANNA, { show_until: "2030-01-01" }), null);
eq("and Binh's", await card(ADMIN, LESSON, BINH, { tag: "question", quote: "Why is the sky blue?" }), null);
refused("one card per child per lesson", await card(ADMIN, LESSON, ANNA, { quote: "I like it." }), /lesson_highlight_cards_one_per_child/);
refused("a child of another class gets no card", await card(ADMIN, LESSON, PHU), /not enrolled/);
await q(`UPDATE public.students SET reception_video_opt_out = true WHERE id = $1`, [CHI]);
refused("a child whose family said no gets no draft", await card(ADMIN, LESSON, CHI), /said no/);
refused("a quote under 3 characters is refused", await card(ADMIN, LESSON, DUNG, { quote: "ok" }), /quote_en/);
const cA = await one(`SELECT * FROM public.lesson_highlight_cards WHERE student_id = $1`, [ANNA]);
const cB = await one(`SELECT * FROM public.lesson_highlight_cards WHERE student_id = $1`, [BINH]);
eq("the server sets the class, the show-until date (lesson + 7) and no decision",
  [cA.class_id, String(cA.show_until).slice(0, 10) !== "2030-01-01", cA.decided_by, cA.status], [VENUS, true, null, "draft"]);
eq("show_until is the lesson's date + 7",
  (await one(`SELECT (show_until = $2::date + 7) AS ok FROM public.lesson_highlight_cards WHERE id = $1`, [cA.id, TODAY])).ok, true);
eq("the lesson's staff read the cards", (await rowsAs(TAU, `SELECT id FROM public.lesson_highlight_cards`)).length, 2);
eq("another class's teacher reads none", (await rowsAs(OTHER, `SELECT id FROM public.lesson_highlight_cards`)).length, 0);
eq("a parent reads none, not even their child's", (await rowsAs(PARENT, `SELECT id FROM public.lesson_highlight_cards`)).length, 0);
eq("a student reads none", (await rowsAs(KID, `SELECT id FROM public.lesson_highlight_cards`)).length, 0);
await as(VICTOR, () => db.query(`UPDATE public.lesson_highlight_cards SET status = 'approved' WHERE id = $1`, [cA.id]));
await as(ADMIN, () => db.query(`UPDATE public.lesson_highlight_cards SET status = 'approved' WHERE id = $1`, [cA.id]));
eq("nobody signed in approves by writing the row (no UPDATE policy)",
  (await one(`SELECT status FROM public.lesson_highlight_cards WHERE id = $1`, [cA.id])).status, "draft");
let words = null;
try { await q(`UPDATE public.lesson_highlight_cards SET quote_en = 'The giraffe is very enormous.' WHERE id = $1`, [cA.id]); }
catch (e) { words = e.message; }
refused("even the service role cannot change a card's words", words, /cannot be changed/);

// ---------------------------------------------------------------- 4. the bell
const bell = async (uid) => (await q(`SELECT * FROM public.notifications WHERE user_id = $1 AND type = 'lesson_highlights_ready'`, [uid]));
await as(ADMIN, () => db.query(`UPDATE public.lesson_highlight_runs SET status = 'ready' WHERE session_id = $1`, [LESSON]));
let n = await bell(VICTOR);
eq("the run turning ready rings the teacher's bell once", n.length, 1);
eq("with the review page, the class and no child's name",
  [n[0]?.metadata?.link, n[0]?.metadata?.session_id, /Venus/.test(n[0]?.message ?? ""), /Anna|Binh/.test(JSON.stringify(n[0] ?? {}))],
  [`/teacher/lesson-highlights/${LESSON}`, LESSON, true, false]);
ok("the judged time is stamped", !!(await one(`SELECT judged_at FROM public.lesson_highlight_runs WHERE session_id = $1`, [LESSON])).judged_at);
await as(ADMIN, () => db.query(`UPDATE public.lesson_highlight_runs SET stats = '{"children_spoke": 2}' WHERE session_id = $1`, [LESSON]));
eq("a later edit of a ready run does not ring again", (await bell(VICTOR)).length, 1);
eq("a draft added while ready does not add a second notice", await card(ADMIN, LESSON, DUNG, { quote: "My dog is big and brown." }), null);
eq("still one", (await bell(VICTOR)).length, 1);
await as(ADMIN, () => db.query(`UPDATE public.lesson_highlight_runs SET status = 'judging' WHERE session_id = $1`, [LESSON]));
await as(ADMIN, () => db.query(`UPDATE public.lesson_highlight_runs SET status = 'ready' WHERE session_id = $1`, [LESSON]));
n = await bell(VICTOR);
eq("a rerun that turns ready again replaces the unread notice", n.length, 1);
ok("and counts the drafts", /3 highlights are ready/.test(n[0]?.message ?? ""), n[0]?.message);
eq("the TA and another teacher get none", [(await bell(TAU)).length, (await bell(OTHER)).length], [0, 0]);
eq("the teacher reads it in the bell (own rows)", (await rowsAs(VICTOR, `SELECT type FROM public.notifications`)).map((r) => r.type), ["lesson_highlights_ready"]);
// A run ready with no draft rings nobody.
eq("a run with no card", await runSet(ADMIN, `INSERT INTO public.lesson_highlight_runs (session_id, status) VALUES ($1,'ready')`, [EARLIER]), null);
eq("rings nobody", (await q(`SELECT count(*)::int AS n FROM public.notifications WHERE metadata->>'session_id' = $1`, [EARLIER]))[0].n, 0);
const cD = await one(`SELECT * FROM public.lesson_highlight_cards WHERE student_id = $1`, [DUNG]);

// ---------------------------------------------------------------- 5. the decision
const decide = (uid, sess, approve, remove = []) => as(uid, () => db.query(
  `SELECT public.lesson_highlights_decide($1, $2::uuid[], $3::uuid[]) AS v`, [sess, approve, remove])).then((r) => r.rows[0].v);
const tryDecide = (uid, sess, approve, remove = []) => tryAs(uid, () => db.query(
  `SELECT public.lesson_highlights_decide($1, $2::uuid[], $3::uuid[])`, [sess, approve, remove]));
refused("another class's teacher cannot decide", await tryDecide(OTHER, LESSON, [cA.id]), /Only the staff/);
refused("nor a parent", await tryDecide(PARENT, LESSON, [cA.id]), /Only the staff/);
const status = async (id) => (await one(`SELECT status, decided_by, decided_at FROM public.lesson_highlight_cards WHERE id = $1`, [id]));
let d = await decide(VICTOR, LESSON, [cA.id, cB.id, cD.id], [cD.id]);
eq("'Show all on TV' approves; a card also in the remove list is removed", [d.approved, d.removed, d.refused], [2, 1, 0]);
let sa = await status(cA.id);
ok("decided_by and decided_at are the server's", sa.status === "approved" && sa.decided_by === VICTOR && !!sa.decided_at, JSON.stringify(sa));
d = await decide(TAU, LESSON, [], [cB.id]);
eq("the TA drops Binh's card (x)", [d.removed, (await status(cB.id)).status, (await status(cB.id)).decided_by], [1, "removed", TAU]);
d = await decide(TAU, LESSON, [cB.id]);
eq("and undoes it", [d.approved, (await status(cB.id)).status], [1, "approved"]);
d = await decide(ADMIN, PLUTO_LESSON, [cA.id], [cB.id]);
eq("ids of another lesson are not touched", [d.approved, d.removed, (await status(cA.id)).status, (await status(cB.id)).status],
  [0, 0, "approved", "approved"]);
d = await decide(VICTOR, LESSON, [cA.id]);
eq("approving an approved card again changes nothing", [d.approved, d.removed, d.refused], [0, 0, 0]);
// Dung's family says no after the draft: the card is never approved.
await q(`UPDATE public.students SET reception_video_opt_out = true WHERE id = $1`, [DUNG]);
d = await decide(VICTOR, LESSON, [cD.id]);
eq("an opted-out child is never approved: removed and reported", [d.approved, d.refused, d.refused_cards?.[0]?.reason, (await status(cD.id)).status],
  [0, 1, "opted_out", "removed"]);
let direct = null;
try { await q(`UPDATE public.lesson_highlight_cards SET status = 'approved' WHERE id = $1`, [cD.id]); } catch (e) { direct = e.message; }
refused("not even the service role approves an opted-out child", direct, /said no/);
let back = null;
try { await q(`UPDATE public.lesson_highlight_cards SET status = 'draft' WHERE id = $1`, [cA.id]); } catch (e) { back = e.message; }
refused("a decided card does not go back to draft", back, /back to draft/);
// Ella was in the class three days ago and has left since.
eq("Ella's card from three days ago is drafted (she was enrolled then)", await card(ADMIN, EARLIER, ELLA), null);
const cE = await one(`SELECT id FROM public.lesson_highlight_cards WHERE student_id = $1`, [ELLA]);
d = await decide(VICTOR, EARLIER, [cE.id]);
eq("a child no longer enrolled is never approved", [d.approved, d.refused_cards?.[0]?.reason, (await status(cE.id)).status],
  [0, "not_enrolled", "removed"]);
eq("the admin drops undecided drafts only", await tryAs(ADMIN, () => db.query(`DELETE FROM public.lesson_highlight_cards WHERE session_id = $1`, [LESSON])), null);
eq("decided cards stay", (await q(`SELECT count(*)::int AS n FROM public.lesson_highlight_cards WHERE session_id = $1`, [LESSON]))[0].n, 3);

// ---------------------------------------------------------------- 6. the live queue
const queue = async () => (await rowsAs(ADMIN, `SELECT * FROM public.lesson_highlights_live_queue()`));
refused("a teacher cannot read the live queue", await tryAs(VICTOR, () => db.query(`SELECT * FROM public.lesson_highlights_live_queue()`)), /Admins only/);
eq("a ready run leaves the queue", (await queue()).map((r) => r.recording_id), []);
await q(`DELETE FROM public.lesson_highlight_runs WHERE session_id = $1`, [LESSON]);
let lq = await queue();
eq("today's recording is in it (yesterday's is not)", lq.map((r) => [r.recording_id, r.session_id, r.class_id, r.status, r.run_status]),
  [[REC, LESSON, VENUS, "recording", null]]);
ok("with the lesson's end in Hanoi time", lq[0] && new Date(lq[0].lesson_ends_at) - new Date(lq[0].lesson_starts_at) === 90 * 60000,
  JSON.stringify(lq[0] && [lq[0].lesson_starts_at, lq[0].lesson_ends_at]));
eq("a live run keeps it there", await runSet(ADMIN, `INSERT INTO public.lesson_highlight_runs (session_id, recording_id) VALUES ($1,$2)`, [LESSON, REC]), null);
eq("with the run's state", (await queue()).map((r) => r.run_status), ["live"]);
const raw = async (sql, p) => { await db.exec(`SET session_replication_role = replica`); await q(sql, p); await db.exec(`SET session_replication_role = origin`); };
await raw(`UPDATE public.class_recordings SET status = 'complete', ended_at = now() WHERE id = $1`, [REC]);
eq("a just finished recording stays", (await queue()).map((r) => r.status), ["complete"]);
await raw(`UPDATE public.sessions SET status = 'Canceled' WHERE id = $1`, [LESSON]);
eq("a cancelled lesson leaves it", (await queue()).length, 0);
await raw(`UPDATE public.sessions SET status = 'Scheduled' WHERE id = $1`, [LESSON]);

// ---------------------------------------------------------------- 7. may the server go on?
const may = async (rec) => (await rowsAs(ADMIN, `SELECT public.lesson_highlights_may_continue($1) AS v`, [rec]))[0].v;
const runsBefore = (await one(`SELECT count(*)::int AS n FROM public.lesson_monitor_runs`)).n;
const auditBefore = (await one(`SELECT count(*)::int AS n FROM public.lesson_monitor_audit`)).n;
refused("a teacher cannot ask", await tryAs(VICTOR, () => db.query(`SELECT public.lesson_highlights_may_continue($1)`, [REC])), /Admins only/);
eq("the class is not switched on", await may(REC), "class_off");
await q(`INSERT INTO public.lesson_monitor_classes (class_id, enabled, teacher_id, consent_wording_version, consent_note,
  enabled_by, enabled_at, starts_on, ends_on) VALUES ($1, true, $2, 'monitor-v1-2026-11', 'form', $3, now(), $4::date - 1, $4::date + 20)`,
  [VENUS, tVictor, ADMIN, TODAY]);
eq("switched on, but a child has no consent", await may(REC), "consent_missing");
for (const s of [ANNA, BINH, CHI, DUNG]) {
  await q(`INSERT INTO public.lesson_monitor_child_consents (student_id, status, wording_version, note, recorded_by)
    VALUES ($1,'granted','monitor-v1-2026-11','form',$2)`, [s, ADMIN]);
}
eq("every child's consent: ok", await may(REC), "ok");
await q(`UPDATE public.lesson_monitor_child_consents SET status = 'withdrawn' WHERE student_id = $1`, [BINH]);
eq("a withdrawn consent stops the next upload", await may(REC), "consent_missing");
await q(`UPDATE public.lesson_monitor_child_consents SET status = 'granted' WHERE student_id = $1`, [BINH]);
await raw(`UPDATE public.class_recordings SET deletion_requested_at = now() WHERE id = $1`, [REC]);
eq("a deletion request: gone", await may(REC), "gone");
eq("and the recording leaves the queue", (await queue()).length, 0);
eq("may-continue opened no lesson monitor run and wrote no audit",
  [(await one(`SELECT count(*)::int AS n FROM public.lesson_monitor_runs`)).n, (await one(`SELECT count(*)::int AS n FROM public.lesson_monitor_audit`)).n],
  [runsBefore, auditBefore]);
ok("old recording untouched", (await one(`SELECT status FROM public.class_recordings WHERE id = $1`, [OLD_REC])).status === "complete");

// ---------------------------------------------------------------- 8. a cover lesson rings both teachers
const COVER = await lesson(VENUS, tOther, 1);
await as(ADMIN, () => db.query(`INSERT INTO public.lesson_highlight_runs (session_id) VALUES ($1)`, [COVER]));
eq("a cover lesson's draft", await card(ADMIN, COVER, ANNA, { quote: "I can see a rainbow." }), null);
await as(ADMIN, () => db.query(`UPDATE public.lesson_highlight_runs SET status = 'ready' WHERE session_id = $1`, [COVER]));
const coverBell = await q(`SELECT user_id FROM public.notifications WHERE metadata->>'session_id' = $1 ORDER BY user_id`, [COVER]);
eq("rings the cover teacher and the class's own teacher, once each", coverBell.map((r) => r.user_id).sort(), [VICTOR, OTHER].sort());

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
