// Lesson reports (20261121130000): the shared contract the three stages build on.
// Stage A (the AI draft), stage B (what families read) and stage C (the review
// quiz) each add their own section below, marked with their letter.
//
// Drives the lesson monitor pilot's migrations (which the transcript comes from)
// and then the lesson reports migration, in an in-process Postgres.
//
// The assertions that matter most here:
//   - photos, drafts and reports are staff-only (admin, a teacher of the class,
//     a TA on that lesson); a parent, a child or another teacher sees nothing;
//   - a TA may add photos but not build a draft or approve;
//   - approval is the one writer, takes only children enrolled on the lesson's
//     date and photos of that lesson, and creates the review homework once.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const MIGS = process.argv.slice(2);
const find = (s) => MIGS.find((f) => f.includes(s));
const PIPE_MIG = find("20260717090000"), TA_MIG = find("20261111110000"), REC_MIG = find("class_recorder");
const LM_MIG = find("lesson_monitor_pilot"), COVER_MIG = find("lesson_monitor_cover_earlier");
const LR_MIG = find("20261121130000_lesson_reports");
const GUARD_MIG = find("lesson_report_approval_guard"); // 20261202130000: section G, applied last
const CLOSE_MIG = find("lesson_report_approval_closes_the_old_door"); // 20261202160000: section G2, after G
const GW_MIG = find("review_quiz_grammar_writing"); // 20261209160000: section H, after G2
const PRE_MIG = find("review_quiz_pre_readers"); // 20261211220000: section I, after H
const MARS_MIG = find("mars_first_sentences_bridge"); // 20261217020000: section J, after I
const EXTRA = MIGS.filter((f) => /2026112113\d{4}_lesson_report/.test(f) && f !== LR_MIG).sort(); // stage migrations after the contract
if (!PIPE_MIG || !TA_MIG || !REC_MIG || !LM_MIG || !COVER_MIG || !LR_MIG) {
  console.log("usage: lesson-reports.test.mjs <the lesson monitor's 5 migrations> <20261121130000_lesson_reports.sql> [stage migrations]");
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
  CREATE TABLE public.students (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), full_name text NOT NULL);
  CREATE TABLE public.enrollments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid NOT NULL REFERENCES public.students(id), class_id uuid NOT NULL REFERENCES public.classes(id),
    start_date date NOT NULL DEFAULT '2026-01-01', end_date date);
  CREATE TABLE public.attendance (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id uuid NOT NULL REFERENCES public.sessions(id) ON DELETE CASCADE,
    student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
    status text NOT NULL CHECK (status IN ('Present','Absent','Excused','Late')), UNIQUE (session_id, student_id));
  -- family links: a parent sees the children in family_students (stand-in for production's can_view_student).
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
for (const f of [PIPE_MIG, TA_MIG]) await db.exec(readFileSync(f, "utf8"));
await db.exec(`GRANT EXECUTE ON FUNCTION public.is_teacher_of_class(uuid, uuid) TO authenticated`);
for (const f of [REC_MIG, LM_MIG, COVER_MIG, LR_MIG, ...EXTRA]) await db.exec(readFileSync(f, "utf8"));
ok("applies on top of the lesson monitor pilot", true);
{
  let again = null;
  try { for (const f of [LR_MIG, ...EXTRA]) await db.exec(readFileSync(f, "utf8")); } catch (e) { again = e.message; }
  ok("and applies a second time unchanged", again === null, again ?? "");
}
{
  const bare = new PGlite();
  await bare.exec(PRELUDE);
  let msg = null;
  try { await bare.exec(readFileSync(LR_MIG, "utf8")); } catch (e) { msg = e.message; }
  refused("refuses to install without the lesson monitor pilot", msg, /Refusing to install/);
}

// ---------------------------------------------------------------- people and a lesson
const U = (n) => `${String(n).repeat(8)}-0000-4000-8000-000000000000`;
const ADMIN = U(1), VICTOR = U(2), OTHER = U(3), TAU = U(4), PARENT = U(5), STUDENT = U(6), PARENT2 = U(7);
await q(`INSERT INTO auth.users (id) SELECT unnest($1::uuid[])`, [[ADMIN, VICTOR, OTHER, TAU, PARENT, STUDENT, PARENT2]]);
await q(`INSERT INTO public.user_roles VALUES ($1,'admin'),($2,'teacher'),($3,'teacher'),($4,'teacher'),($5,'family'),($6,'student'),($7,'family')`,
  [ADMIN, VICTOR, OTHER, TAU, PARENT, STUDENT, PARENT2]);
const tVictor = (await one(`INSERT INTO public.teachers (user_id) VALUES ($1) RETURNING id`, [VICTOR])).id;
const tOther = (await one(`INSERT INTO public.teachers (user_id) VALUES ($1) RETURNING id`, [OTHER])).id;
const ta = (await one(`INSERT INTO public.teaching_assistants (user_id) VALUES ($1) RETURNING id`, [TAU])).id;
const VENUS = (await one(`INSERT INTO public.classes (name, default_teacher_id) VALUES ('Venus', $1) RETURNING id`, [tVictor])).id;
const PLUTO = (await one(`INSERT INTO public.classes (name, default_teacher_id) VALUES ('Pluto', $1) RETURNING id`, [tOther])).id;
const kid = async (name, cls, start = "2026-01-01", end = null) => {
  const id = (await one(`INSERT INTO public.students (full_name) VALUES ($1) RETURNING id`, [name])).id;
  await q(`INSERT INTO public.enrollments (student_id, class_id, start_date, end_date) VALUES ($1,$2,$3,$4)`, [id, cls, start, end]);
  return id;
};
const k1 = await kid("Child One", VENUS), k2 = await kid("Child Two", VENUS), k3 = await kid("Child Three", PLUTO);
const kLeft = await kid("Child Left", VENUS, "2026-01-01", "2026-01-02");
await q(`INSERT INTO public.family_students VALUES ($1,$2),($3,$4)`, [PARENT, k1, PARENT2, k2]);
const LESSON = (await one(`INSERT INTO public.sessions (class_id, teacher_id, date, start_time, end_time)
  VALUES ($1,$2, CURRENT_DATE, '17:30','19:00') RETURNING id`, [VENUS, tVictor])).id;
const PLUTO_LESSON = (await one(`INSERT INTO public.sessions (class_id, teacher_id, date, start_time, end_time)
  VALUES ($1,$2, CURRENT_DATE, '17:30','19:00') RETURNING id`, [PLUTO, tOther])).id;
await q(`INSERT INTO public.session_participants (session_id, teaching_assistant_id) VALUES ($1,$2)`, [LESSON, ta]);

async function as(uid, fn, role = "authenticated") {
  await db.exec("BEGIN");
  await db.query(`SELECT set_config('test.uid', $1, true)`, [uid ?? ""]);
  await db.exec(`SET LOCAL ROLE ${role}`);
  try { const out = await fn(); await db.exec("COMMIT"); return out; }
  catch (e) { await db.exec("ROLLBACK"); throw e; }
}
const tryAs = async (uid, fn, role) => { try { await as(uid, fn, role); return null; } catch (e) { return e.message; } };
const rowsAs = async (uid, s, p, role) => (await as(uid, () => db.query(s, p), role)).rows;

// ---------------------------------------------------------------- contract: photos
const path = (cls, s, f) => `${cls}/${s}/${f}`;
const addPhoto = (uid, s, cls, f, kind = "whiteboard") => tryAs(uid, () => db.query(
  `INSERT INTO public.lesson_report_photos (session_id, class_id, storage_path, kind) VALUES ($1,$2,$3,$4)`, [s, cls, path(cls, s, f), kind]));
eq("the TA on the lesson adds a whiteboard photo", await addPhoto(TAU, LESSON, VENUS, "a.jpg"), null);
eq("the class's teacher adds a worksheet photo", await addPhoto(VICTOR, LESSON, VENUS, "b.jpg", "worksheet"), null);
refused("another teacher cannot add one", await addPhoto(OTHER, LESSON, VENUS, "c.jpg"), /row-level security/);
refused("a parent cannot add one", await addPhoto(PARENT, LESSON, VENUS, "d.jpg"), /row-level security/);
refused("a path outside {class}/{lesson}/ is refused", await tryAs(VICTOR, () => db.query(
  `INSERT INTO public.lesson_report_photos (session_id, class_id, storage_path) VALUES ($1,$2,$3)`,
  [LESSON, VENUS, `${PLUTO}/${LESSON}/e.jpg`])), /lesson_report_photos_path/);
eq("the uploader is the caller, whatever was sent",
  (await one(`SELECT uploaded_by FROM public.lesson_report_photos WHERE storage_path = $1`, [path(VENUS, LESSON, "a.jpg")])).uploaded_by, TAU);
eq("a parent reads no photo row", (await rowsAs(PARENT, `SELECT id FROM public.lesson_report_photos`)).length, 0);
eq("another teacher reads no photo row", (await rowsAs(OTHER, `SELECT id FROM public.lesson_report_photos`)).length, 0);
const objIns = (uid, name) => tryAs(uid, () => db.query(`INSERT INTO storage.objects (bucket_id, name) VALUES ('lesson-photos', $1)`, [name]));
eq("the TA uploads the file to the lesson's folder", await objIns(TAU, path(VENUS, LESSON, "a.jpg")), null);
refused("a parent cannot upload to it", await objIns(PARENT, path(VENUS, LESSON, "p.jpg")), /row-level security/);
refused("a teacher cannot upload into another class's lesson", await objIns(OTHER, path(VENUS, LESSON, "o.jpg")), /row-level security/);
eq("a parent cannot read the file through Storage",
  (await rowsAs(PARENT, `SELECT name FROM storage.objects WHERE bucket_id = 'lesson-photos'`)).length, 0);

// ---------------------------------------------------------------- contract: drafts
refused("a TA cannot build a draft (it reads the transcript)",
  await tryAs(TAU, () => db.query(`SELECT public.lesson_report_claim($1)`, [LESSON])), /Only a teacher of this class or an admin/);
const run1 = (await rowsAs(VICTOR, `SELECT public.lesson_report_claim($1) r`, [LESSON]))[0].r;
eq("the teacher starts run 1", run1, 1);
refused("a second start while it builds is refused",
  await tryAs(VICTOR, () => db.query(`SELECT public.lesson_report_claim($1)`, [LESSON])), /already being built/);
eq("the run saves its draft", (await rowsAs(VICTOR, `SELECT public.lesson_report_finish($1, 1, '{"summary":"x"}'::jsonb, 'claude-opus-5-5') r`, [LESSON]))[0].r, true);
eq("a stale run cannot overwrite it", (await rowsAs(VICTOR, `SELECT public.lesson_report_finish($1, 1, '{"summary":"y"}'::jsonb) r`, [LESSON]))[0].r, false);
eq("the TA reads the draft", (await rowsAs(TAU, `SELECT status FROM public.lesson_report_drafts`)).map((r) => r.status), ["ready"]);
eq("a parent reads no draft", (await rowsAs(PARENT, `SELECT 1 FROM public.lesson_report_drafts`)).length, 0);
eq("no write grant on drafts", (await one(`SELECT has_table_privilege('authenticated','public.lesson_report_drafts','INSERT') p`)).p, false);

// ---------------------------------------------------------------- contract: approval
const photoA = (await one(`SELECT id FROM public.lesson_report_photos WHERE storage_path = $1`, [path(VENUS, LESSON, "a.jpg")])).id;
const QUIZ = { title: "Review: animals", questions: [{ id: "q1", kind: "choice", prompt: "A cat is...", options: ["an animal", "a fruit"], answer: "an animal" }] };
const approve = (uid, students, photos = [photoA], quiz = QUIZ, s = LESSON) => tryAs(uid, () => db.query(
  `SELECT public.approve_lesson_report($1, '{"summary":"We learned animals"}'::jsonb, '{"gaps":["plural -s"]}'::jsonb, $2::jsonb, $3::uuid[], $4::jsonb)`,
  [s, JSON.stringify(students), photos, quiz && JSON.stringify(quiz)]));
const parts = [{ student_id: k1, part: { highlight: "One" } }, { student_id: k2, part: { highlight: "Two" } }];
refused("a TA cannot approve", await approve(TAU, parts), /Only a teacher of this class or an admin/);
refused("a child of another class is refused", await approve(VICTOR, [...parts, { student_id: k3, part: {} }]), /not in this class/);
refused("a child who left before the lesson is refused", await approve(VICTOR, [{ student_id: kLeft, part: {} }]), /not in this class/);
const plutoPhoto = (await one(`INSERT INTO public.lesson_report_photos (session_id, class_id, storage_path, uploaded_by)
  VALUES ($1,$2,$3,$4) RETURNING id`, [PLUTO_LESSON, PLUTO, path(PLUTO, PLUTO_LESSON, "z.jpg"), OTHER])).id;
refused("another lesson's photo is refused", await approve(VICTOR, parts, [plutoPhoto]), /not this lesson's/);
eq("the teacher approves", await approve(VICTOR, parts), null);
const rep = await one(`SELECT id, review_homework_id FROM public.lesson_reports WHERE session_id = $1`, [LESSON]);
const hw = await one(`SELECT submission_type, class_id, title FROM public.homeworks WHERE id = $1`, [rep.review_homework_id]);
eq("...which sets the review quiz as the class's homework", hw, { submission_type: "quiz", class_id: VENUS, title: "Review: animals" });
eq("...with each child's part", (await q(`SELECT count(*)::int n FROM public.lesson_report_students WHERE report_id = $1`, [rep.id]))[0].n, 2);
eq("re-approving keeps the one homework", (await approve(VICTOR, parts.slice(0, 1))) === null &&
  (await one(`SELECT review_homework_id h FROM public.lesson_reports WHERE id = $1`, [rep.id])).h === rep.review_homework_id, true);
eq("...and replaces the children's parts", (await one(`SELECT count(*)::int n FROM public.lesson_report_students WHERE report_id = $1`, [rep.id])).n, 1);
eq("a parent reads no report table directly", (await rowsAs(PARENT, `SELECT 1 FROM public.lesson_reports UNION ALL SELECT 1 FROM public.lesson_report_students UNION ALL SELECT 1 FROM public.lesson_review_quizzes`)).length, 0);
refused("a claim after approval needs redo", await tryAs(VICTOR, () => db.query(`SELECT public.lesson_report_claim($1)`, [LESSON])), /already approved/);
eq("anon cannot call approval", (await one(`SELECT has_function_privilege('anon','public.approve_lesson_report(uuid, jsonb, jsonb, jsonb, uuid[], jsonb)','EXECUTE') p`)).p, false);

// ---------------------------------------------------------------- stage A (draft builder) adds cases here
{
  // What the review screen sends (src/lib/lessonReportApproval.ts), through the real approval.
  const { transform } = await import("esbuild");
  const { mkdtempSync, writeFileSync } = await import("node:fs");
  const { join, resolve, dirname } = await import("node:path");
  const { tmpdir } = await import("node:os");
  const { fileURLToPath, pathToFileURL } = await import("node:url");
  const src = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "src", "lib", "lessonReportApproval.ts"), "utf8");
  const tmp = join(mkdtempSync(join(tmpdir(), "lr-a-")), "approval.mjs");
  writeFileSync(tmp, (await transform(src, { loader: "ts", format: "esm" })).code);
  const A = await import(pathToFileURL(tmp).href);

  refused("a TA cannot save a draft", await tryAs(TAU, () => db.query(
    `SELECT public.lesson_report_finish($1, 1, '{"x":1}'::jsonb)`, [LESSON])), /Only a teacher of this class or an admin/);

  // A lesson of its own (yesterday's), so the contract's LESSON stays as the later stages expect it.
  const L2 = (await one(`INSERT INTO public.sessions (class_id, teacher_id, date, start_time, end_time)
    VALUES ($1,$2, CURRENT_DATE - 1, '17:30','19:00') RETURNING id`, [VENUS, tVictor])).id;
  const photo2 = (await one(`INSERT INTO public.lesson_report_photos (session_id, class_id, storage_path, uploaded_by)
    VALUES ($1,$2,$3,$4) RETURNING id`, [L2, VENUS, path(VENUS, L2, "w.jpg"), VICTOR])).id;
  const draft = A.readDraft({
    lesson: { title: "Animals", title_vi: "", summary: "We learned animals.", summary_vi: "" },
    objectives: [{ text: "Name animals", text_vi: "", met: "yes", evidence: "STAFF-EVIDENCE" }, { text: "Plurals", text_vi: "", met: "partly", evidence: "" }],
    gaps: [{ issue: "STAFF-GAP", kind: "grammar", who: "some", evidence: [{ t: 61, quote: "two cat" }], suggestion: "" }],
    students: [
      { student_id: k1, highlight: "Named five animals", work_ids: ["not-theirs"], points: 3, attendance: "Present",
        name_moments: [{ t: 90, quote: "STAFF-MOMENT", why: "", decision: "accepted" }] },
      { student_id: k2, highlight: "", work_ids: [], points: 0, attendance: "Present", name_moments: [] },
    ],
    photos: [{ photo_id: photo2, share: true, caption: "The board", caption_vi: "" }],
    quiz: { title: "Review", questions: [{ id: "q1", kind: "gap", prompt: "Two ___ are sleeping", options: [], answer: "cats", accept: ["Cats"] }] },
    sources: { transcript: true, transcript_lines: 2 },
  });
  const args = A.buildApproval(draft, { comments: { [k1]: "Well done" }, excluded: [], quiz: { include: true, due_date: null, points: 10, body: null } },
    { sessionId: L2, enrolled: [k1, k2], workOwner: {}, lessonPhotoIds: [photo2], model: "test" });
  eq("the screen's mapping is accepted by approve_lesson_report", await tryAs(VICTOR, () => db.query(
    `SELECT public.approve_lesson_report($1, $2::jsonb, $3::jsonb, $4::jsonb, $5::uuid[], $6::jsonb)`,
    [args.p_session, JSON.stringify(args.p_class_part), JSON.stringify(args.p_staff_part), JSON.stringify(args.p_students), args.p_photo_ids, JSON.stringify(args.p_quiz)])), null);
  const stored = await one(`SELECT r.class_part::text cp, r.staff_part::text sp,
      (SELECT string_agg(part::text, '|') FROM public.lesson_report_students WHERE report_id = r.id) parts
    FROM public.lesson_reports r WHERE r.session_id = $1`, [L2]);
  ok("what families read holds no gap, name moment, evidence or source",
    !/STAFF-|"gaps"|"name_moments|"evidence"|"sources"/.test(stored.cp + stored.parts), stored.cp + stored.parts);
  ok("...and staff_part keeps them", /STAFF-GAP/.test(stored.sp) && /STAFF-MOMENT/.test(stored.sp));
  ok("a work id that is not the child's is not stored", !/not-theirs/.test(stored.parts));
  // The screen's Rebuild on an approved lesson sends redo; the claim refuses without it.
  refused("rebuilding an approved lesson without redo is refused",
    await tryAs(ADMIN, () => db.query(`SELECT public.lesson_report_claim($1)`, [L2])), /already approved/);
  eq("an admin may rebuild it with redo", (await rowsAs(ADMIN, `SELECT public.lesson_report_claim($1, true) r`, [L2]))[0].r, 1);
  eq("...and save that run", (await rowsAs(ADMIN, `SELECT public.lesson_report_finish($1, 1, '{"schema":"hec-lesson-report-draft/1"}'::jsonb) r`, [L2]))[0].r, true);
}

// ---------------------------------------------------------------- stage B (families) adds cases here
// 20261121131000_lesson_report_family: get_lesson_reports_for_student and lesson_report_file.
// Its own lesson (in March), so the other stages' state does not matter.
{
  const B_MIG = EXTRA.find((f) => f.includes("lesson_report_family"));
  ok("stage B: the family migration is loaded", !!B_MIG, "pass 20261121131000_lesson_report_family.sql to the suite");
  // production's student_work, the columns the file function reads
  await db.exec(`CREATE TABLE IF NOT EXISTS public.student_work (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid, class_id uuid, is_teamwork boolean NOT NULL DEFAULT false,
    member_student_ids uuid[] NOT NULL DEFAULT '{}', storage_path text, status text NOT NULL DEFAULT 'approved')`);
  const PARENT3 = U(8), PARENT4 = U(9);
  await q(`INSERT INTO auth.users (id) VALUES ($1),($2)`, [PARENT3, PARENT4]);
  await q(`INSERT INTO public.user_roles VALUES ($1,'family'),($2,'family')`, [PARENT3, PARENT4]);
  const kLate = await kid("Child Late", VENUS, "2026-04-01");
  const kNoPart = await kid("Child Quiet", VENUS);
  // STUDENT is k1's own login (the stand-in can_view_student reads family_students for both)
  await q(`INSERT INTO public.family_students VALUES ($1,$2),($3,$4),($5,$6)`, [STUDENT, k1, PARENT3, kLate, PARENT4, k3]);
  const B_LESSON = (await one(`INSERT INTO public.sessions (class_id, teacher_id, date, start_time, end_time)
    VALUES ($1,$2,'2026-03-10','17:30','19:00') RETURNING id`, [VENUS, tVictor])).id;
  const bPhoto = async (f) => (await one(`INSERT INTO public.lesson_report_photos (session_id, class_id, storage_path, uploaded_by)
    VALUES ($1,$2,$3,$4) RETURNING id`, [B_LESSON, VENUS, path(VENUS, B_LESSON, f), VICTOR])).id;
  const shared = await bPhoto("board.jpg"), unshared = await bPhoto("faces.jpg");
  const work = async (owner, p, team = []) => (await one(`INSERT INTO public.student_work (student_id, class_id, is_teamwork, member_student_ids, storage_path)
    VALUES ($1,$2,$3,$4,$5) RETURNING id`, [owner, VENUS, team.length > 0, team, p])).id;
  const w1 = await work(k1, "k1/poster.jpg"), w2 = await work(k2, "k2/poster.jpg");
  const wTeam = await work(k2, "team/poster.jpg", [k1, k2]), wUnlisted = await work(k1, "k1/other.jpg");
  const classPart = {
    schema: "hec-lesson-report/1",
    lesson: { title: "Animals", title_vi: "Động vật", summary: "We learned animals", summary_vi: "Chúng con học về động vật" },
    objectives: [{ text: "Name 5 animals", text_vi: "Gọi tên 5 con vật", met: "yes", evidence: "STAFF-EVIDENCE" }],
    words: [{ en: "cat", vi: "con mèo" }],
    photo_captions: { [shared]: { caption: "Our board", caption_vi: "Bảng của lớp" }, [unshared]: { caption: "SECRET-CAPTION" } },
    gaps: [{ issue: "STAFF-GAP" }], // a writer slipping a staff key in: the family function drops it
  };
  const bParts = [
    { student_id: k1, part: { highlight: "One B", attendance: "Present", points: 3, work_ids: [w1, wTeam, w2], name_moments: [{ quote: "STAFF-MOMENT" }] } },
    { student_id: k2, part: { highlight: "Two B", work_ids: [w2] } },
  ];
  eq("stage B: the teacher approves the March lesson", await tryAs(VICTOR, () => db.query(
    `SELECT public.approve_lesson_report($1, $2::jsonb, '{"gaps":["STAFF-ONLY plural -s"]}'::jsonb, $3::jsonb, $4::uuid[], $5::jsonb)`,
    [B_LESSON, JSON.stringify(classPart), JSON.stringify(bParts), [shared], JSON.stringify(QUIZ)])), null);

  const reportsAs = async (uid, student, limit = 20, before = null) =>
    rowsAs(uid, `SELECT * FROM public.get_lesson_reports_for_student($1, $2, $3::date)`, [student, limit, before]);
  const bRow = (rows) => rows.find((r) => r.session_id === B_LESSON);
  const r1 = bRow(await reportsAs(PARENT, k1));
  ok("a parent reads their child's March report", !!r1);
  eq("...with their own child's part", r1?.part?.highlight, "One B");
  eq("...and the class part", r1?.class_part?.lesson?.title, "Animals");
  const text = JSON.stringify(r1 ?? {});
  ok("...never the staff part", !text.includes("STAFF-ONLY") && !("staff_part" in (r1 ?? {})));
  ok("...never another child's part", !text.includes("Two B"));
  ok("...never a staff key slipped into the class part", !text.includes("STAFF-GAP") && !("gaps" in (r1?.class_part ?? {})));
  ok("...objectives keep met, lose evidence", r1?.class_part?.objectives?.[0]?.met === "yes" && !text.includes("STAFF-EVIDENCE"));
  ok("...nor name moments in the child's part", !text.includes("STAFF-MOMENT"));
  eq("...only the shared photo, with its approved caption", r1?.photos, [{ id: shared, caption: "Our board", caption_vi: "Bảng của lớp" }]);
  ok("...and the review homework", !!r1?.review_homework_id);
  eq("the other child's parent gets their own child's part", bRow(await reportsAs(PARENT2, k2))?.part?.highlight, "Two B");
  eq("the child's own login reads it", bRow(await reportsAs(STUDENT, k1))?.part?.highlight, "One B");
  const quiet = bRow(await reportsAs(ADMIN, kNoPart));
  ok("a child in the class without a part gets the class part and no part", quiet?.class_part?.lesson?.title === "Animals" && quiet?.part === null);
  refused("a parent cannot read another family's child",
    await tryAs(PARENT2, () => db.query(`SELECT * FROM public.get_lesson_reports_for_student($1)`, [k1])), /Not your child/);
  refused("nor can a signed-out caller",
    await tryAs(null, () => db.query(`SELECT * FROM public.get_lesson_reports_for_student($1)`, [k1])), /Not your child/);
  eq("a child who joined after the lesson sees nothing of it", bRow(await reportsAs(PARENT3, kLate)), undefined);
  eq("a child of another class sees nothing", (await reportsAs(PARENT4, k3)).length, 0);
  eq("newest first, and p_before pages back",
    [(await reportsAs(PARENT, k1, 1))[0]?.session_id === LESSON, (await reportsAs(PARENT, k1, 5, "2026-11-01")).map((r) => r.session_id)],
    [true, [B_LESSON]]);
  eq("anon cannot call the family functions",
    (await one(`SELECT has_function_privilege('anon','public.get_lesson_reports_for_student(uuid, integer, date)','EXECUTE')
              OR has_function_privilege('anon','public.lesson_report_file(text, uuid, uuid)','EXECUTE') p`)).p, false);

  const fileAs = async (uid, kind, id, student) =>
    (await rowsAs(uid, `SELECT public.lesson_report_file($1, $2, $3) f`, [kind, id, student]))[0].f;
  eq("the shared photo comes to the parent", await fileAs(PARENT, "photo", shared, k1),
    { path: path(VENUS, B_LESSON, "board.jpg"), bucket: "lesson-photos" });
  eq("an unshared photo does not", await fileAs(PARENT, "photo", unshared, k1), null);
  eq("another class's photo does not", await fileAs(PARENT, "photo", plutoPhoto, k1), null);
  eq("a stranger naming a child they cannot view gets nothing", await fileAs(PARENT2, "photo", shared, k1), null);
  eq("a child who joined later gets nothing", await fileAs(PARENT3, "photo", shared, kLate), null);
  eq("the lesson's teacher fetches an unshared photo", (await fileAs(VICTOR, "photo", unshared, null))?.path, path(VENUS, B_LESSON, "faces.jpg"));
  eq("another teacher does not", await fileAs(OTHER, "photo", unshared, null), null);
  eq("the child's own work listed in their part comes", await fileAs(PARENT, "work", w1, k1), { path: "k1/poster.jpg", bucket: "student-work" });
  eq("teamwork the child is a member of comes", (await fileAs(PARENT, "work", wTeam, k1))?.path, "team/poster.jpg");
  eq("another child's work does not, even listed in this child's part", await fileAs(PARENT, "work", w2, k1), null);
  eq("the child's own work not listed in the report does not", await fileAs(PARENT, "work", wUnlisted, k1), null);
  eq("a parent cannot fetch another child's work by naming that child", await fileAs(PARENT, "work", w2, k2), null);
  eq("an unknown kind gives nothing", await fileAs(PARENT, "other", w1, k1), null);
}

// ---------------------------------------------------------------- stage C (review quiz)
{
  const LESSON2 = (await one(`INSERT INTO public.sessions (class_id, teacher_id, date, start_time, end_time)
    VALUES ($1,$2, CURRENT_DATE - 1, '17:30','19:00') RETURNING id`, [VENUS, tVictor])).id;
  const QZ = { title: "Review: food", points: 8, questions: [
    { id: "q1", kind: "choice", prompt: "An apple is...", prompt_vi: "Quả táo là...", options: ["a fruit", "a shoe"], answer: "a fruit", explain: "Apples are fruit.", explain_vi: "Táo là trái cây." },
    { id: "q2", kind: "gap", prompt: "I ___ rice.", answer: "like", accept: ["love", "eat"], explain: "like + noun" },
    { id: "q3", kind: "order", prompt: "Make a sentence", options: ["I", "like", "milk."], answer: "I like milk.", explain: "Subject, verb, object." },
    { id: "q4", kind: "gap", prompt: "Two ___", answer: "cats" }] };
  const ap = await tryAs(VICTOR, () => db.query(
    `SELECT public.approve_lesson_report($1, '{"summary":"food"}'::jsonb, '{}'::jsonb, '[]'::jsonb, '{}'::uuid[], $2::jsonb)`, [LESSON2, JSON.stringify(QZ)]));
  eq("a lesson with a richer quiz is approved", ap, null);
  const HW = (await one(`SELECT review_homework_id h FROM public.lesson_reports WHERE session_id = $1`, [LESSON2])).h;
  await q(`INSERT INTO public.family_students VALUES ($1,$2)`, [STUDENT, k1]);
  const getQ = (uid, kidId, hwId = HW) => as(uid, async () => (await db.query(`SELECT public.get_lesson_review_quiz($1,$2) r`, [hwId, kidId])).rows[0].r);
  const submit = (uid, kidId, ans, hwId = HW) => as(uid, async () => (await db.query(`SELECT public.submit_lesson_review($1,$2,$3::jsonb) r`, [hwId, kidId, JSON.stringify(ans)])).rows[0].r);
  const award = (kidId) => q(`SELECT points FROM public.point_awards WHERE homework_id = $1 AND student_id = $2`, [HW, kidId]);

  // before submitting: no answers anywhere in what a child receives
  const before = await getQ(PARENT, k1);
  eq("the child gets 4 questions and no submission yet", [before.questions.length, before.submission], [4, null]);
  const text = JSON.stringify(before);
  ok("no answer, accepted spelling or explanation reaches the child before submitting",
    !/"answer"|"accept"|"explain/.test(text) && !text.includes("Apples are fruit") && !text.includes("Subject, verb") && !text.includes("love"), text.slice(0, 160));
  const order = before.questions[2].options;
  ok("an order question's pieces come back shuffled, not solved",
    order.join(" ") !== "I like milk." && [...order].sort().join() === ["I", "like", "milk."].sort().join(), order.join("|"));
  eq("the child's own login reads it too", (await getQ(STUDENT, k1)).questions.length, 4);

  // who is refused
  const rpc = (name, uid, kidId, extra = "") => tryAs(uid, () => db.query(`SELECT public.${name}($1,$2${extra})`, [HW, kidId]));
  refused("a parent of another child is refused", await rpc("get_lesson_review_quiz", PARENT2, k1), /not your child/);
  refused("...and cannot submit for the child", await rpc("submit_lesson_review", PARENT2, k1, ",'{}'::jsonb"), /not your child/);
  refused("a stranger (any signed-in account) is refused", await rpc("get_lesson_review_quiz", OTHER, k1), /not your child/);
  refused("a signed-out caller is refused", await rpc("get_lesson_review_quiz", null, k1), /Sign in/);
  await q(`INSERT INTO public.family_students VALUES ($1,$2)`, [PARENT, k3]);
  refused("a parent's own child who is not in the class is refused", await rpc("get_lesson_review_quiz", PARENT, k3), /not in the class/);
  eq("anon cannot call it", (await one(`SELECT has_function_privilege('anon','public.submit_lesson_review(uuid, uuid, jsonb)','EXECUTE') p`)).p, false);
  eq("the answers table stays closed to a child", (await rowsAs(PARENT, `SELECT 1 FROM public.lesson_review_quizzes`)).length, 0);
  const plain = (await one(`INSERT INTO public.homeworks (class_id, title) VALUES ($1,'Plain') RETURNING id`, [VENUS])).id;
  eq("an ordinary homework is not a quiz (null)", await getQ(PARENT, k1, plain), null);

  // marking
  const r1 = await submit(PARENT, k1, { q1: "  A FRUIT. ", q2: "LOVE", q3: ["I", "like", "milk."], q4: "cat" });
  eq("marks: trim/case/trailing dot, an accepted spelling, the right order; one wrong", [r1.score, r1.total], [3, 4]);
  eq("per-question flags", r1.results.map((x) => x.correct), [true, true, true, false]);
  eq("the result shows the answer and the explanation", [r1.results[3].answer, r1.results[0].explain_vi], ["cats", "Táo là trái cây."]);
  eq("points are proportional (8 x 3/4)", r1.points_awarded, 6);
  eq("the homework is graded 3/4 with no teacher text",
    await one(`SELECT grade, status, teacher_feedback FROM public.homework_submissions WHERE homework_id = $1 AND student_id = $2`, [HW, k1]),
    { grade: "3/4", status: "graded", teacher_feedback: null });
  eq("one point award of 6", await award(k1), [{ points: 6 }]);
  const after = await getQ(PARENT, k1);
  eq("afterwards the child sees the result with explanations", [after.submission.score, after.submission.results[0].explain], [3, "Apples are fruit."]);

  const rw = await submit(PARENT2, k2, { q1: "a shoe", q3: ["milk.", "like", "I"] });
  eq("a wrong choice, a wrong order and blanks all mark wrong", rw.results.map((x) => x.correct), [false, false, false, false]);
  eq("a zero score awards nothing", (await award(k2)).length, 0);

  // retakes
  const r2 = await submit(PARENT, k1, { q1: "a fruit", q2: "like", q3: ["I", "like", "milk."], q4: "cats" });
  eq("a better retake counts: 4/4 and 8 points", [r2.score, r2.points_awarded, r2.improved, r2.attempts], [4, 8, true, 2]);
  eq("the award was replaced, not paid twice", await award(k1), [{ points: 8 }]);
  const r3 = await submit(PARENT, k1, { q1: "a shoe" });
  eq("a worse retake keeps the best score and points", [r3.best_score, r3.points_awarded, r3.improved, r3.attempts], [4, 8, false, 3]);
  eq("...and the submission still reads 4/4 with one award",
    [(await one(`SELECT grade FROM public.homework_submissions WHERE homework_id = $1 AND student_id = $2`, [HW, k1])).grade, (await award(k1)).length], ["4/4", 1]);
  await q(`UPDATE public.homeworks SET due_date = CURRENT_DATE - 1 WHERE id = $1`, [HW]);
  refused("after the due date a retake is refused", await rpc("submit_lesson_review", PARENT2, k2, `,'{"q1":"a fruit"}'::jsonb`), /closed/);
}

// ---------------------------------------------------------------- G: the approval guard (20261202130000, R11-LI-AUTH Major 1)
// A page that read the report's approval when it opened must not overwrite a newer approval made since. The new
// approve_lesson_report_if_unchanged takes the approval time the page saw (NULL = none) and refuses, writing nothing,
// when the report holds another. approve_lesson_report itself is unchanged.
// Aurelia C10 (R13-LI-AUTH Minor 1): a missing guard migration is a FAILURE, not a silent skip. Sections G and G2 hold the
// one database check that stops a page approving over an approval it did not read; a renamed file turned their checks
// into nothing. run.mjs passes both files (its "lesson reports" entry).
ok("G/G2: the approval guard's two migrations are given (20261202130000 lesson_report_approval_guard, 20261202160000 lesson_report_approval_closes_the_old_door)",
  !!GUARD_MIG && !!CLOSE_MIG,
  GUARD_MIG && CLOSE_MIG ? "" : `not among the arguments: ${[GUARD_MIG ? null : "lesson_report_approval_guard", CLOSE_MIG ? null : "lesson_report_approval_closes_the_old_door"].filter(Boolean).join(", ")}`);
if (GUARD_MIG) {
  await db.exec(readFileSync(GUARD_MIG, "utf8"));
  await db.exec(readFileSync(GUARD_MIG, "utf8")); // idempotent
  const heldAt = async (s) => (await one(`SELECT approved_at::text a FROM public.lesson_reports WHERE session_id = $1`, [s]))?.a ?? null;
  const guarded = (uid, expected, s = LESSON, students = parts) => as(uid, () => db.query(
    `SELECT public.approve_lesson_report_if_unchanged($1, '{"summary":"Guarded"}'::jsonb, '{}'::jsonb, $2::jsonb, $3::uuid[], NULL, $4::timestamptz) r`,
    [s, JSON.stringify(students), [], expected]));
  const guardedErr = async (...args) => { try { await guarded(...args); return null; } catch (e) { return e.message; } };

  const seen = await heldAt(LESSON);
  ok("G: the lesson is approved before the guard runs", seen !== null, String(seen));
  const r1 = (await guarded(VICTOR, seen)).rows[0].r;
  ok("G: approving with the approval the page saw works, and answers the new approved_at",
    typeof r1.approved_at === "string" && r1.report_id !== undefined, JSON.stringify(r1));
  const after1 = await heldAt(LESSON);
  ok("G: ...which is newer than the one the page saw", new Date(after1) >= new Date(seen), `${seen} -> ${after1}`);
  eq("G: ...and the report holds the guarded draft", (await one(`SELECT class_part->>'summary' s FROM public.lesson_reports WHERE session_id = $1`, [LESSON])).s, "Guarded");

  // A page still holding the OLD approval time (someone approved since): refused, nothing written.
  await q(`UPDATE public.lesson_reports SET class_part = '{"summary":"Newer, approved elsewhere"}'::jsonb, approved_at = approved_at + interval '1 minute' WHERE session_id = $1`, [LESSON]);
  const newer = await heldAt(LESSON);
  refused("G: a page holding an older approval is refused", await guardedErr(VICTOR, after1), /APPROVAL_CHANGED: this report was approved at/);
  eq("G: ...and the newer approval stands, untouched",
    [await heldAt(LESSON), (await one(`SELECT class_part->>'summary' s FROM public.lesson_reports WHERE session_id = $1`, [LESSON])).s],
    [newer, "Newer, approved elsewhere"]);
  refused("G: a page that saw no approval is refused once one exists", await guardedErr(VICTOR, null), /APPROVAL_CHANGED/);
  refused("G: a TA is refused before anything is read", await guardedErr(TAU, newer), /Only a teacher of this class or an admin/);
  refused("G: another class's teacher is refused", await guardedErr(OTHER, newer), /Only a teacher of this class or an admin/);
  eq("G: the admin with the current approval may approve", (await guarded(ADMIN, newer)).rows.length, 1);

  // A lesson with no report yet: NULL is what the page saw, and the first guarded approval works; a second page
  // that also saw none is then refused.
  if ((await heldAt(PLUTO_LESSON)) === null) {
    const first = (await guarded(OTHER, null, PLUTO_LESSON, [])).rows[0].r;
    ok("G: the first approval of a lesson works when the page saw none", typeof first.approved_at === "string", JSON.stringify(first));
    refused("G: a second page that also saw none is refused", await guardedErr(OTHER, null, PLUTO_LESSON, []), /APPROVAL_CHANGED/);
  }

  eq("G: anon cannot call the guarded approval", (await one(`SELECT has_function_privilege('anon','public.approve_lesson_report_if_unchanged(uuid, jsonb, jsonb, jsonb, uuid[], jsonb, timestamptz)','EXECUTE') p`)).p, false);
  eq("G: a signed-in caller can (the function checks the role itself)", (await one(`SELECT has_function_privilege('authenticated','public.approve_lesson_report_if_unchanged(uuid, jsonb, jsonb, jsonb, uuid[], jsonb, timestamptz)','EXECUTE') p`)).p, true);
  eq("G: approve_lesson_report keeps its one signature (no overload)", (await one(`SELECT count(*)::int n FROM pg_proc WHERE proname = 'approve_lesson_report'`)).n, 1);
  eq("G: the old call still works", await approve(VICTOR, parts), null);
}

// ---------------------------------------------------------------- G2: a conflict answers 409, the old door closed (20261202160000)
if (GUARD_MIG && CLOSE_MIG) {
  await db.exec(readFileSync(CLOSE_MIG, "utf8"));
  await db.exec(readFileSync(CLOSE_MIG, "utf8")); // idempotent
  const heldAt = async (s) => (await one(`SELECT approved_at::text a FROM public.lesson_reports WHERE session_id = $1`, [s]))?.a ?? null;
  const codeOf = async (fn) => { try { await fn(); return null; } catch (e) { return { code: e.code, message: e.message }; } };
  const guardedCall = (uid, expected) => as(uid, () => db.query(
    `SELECT public.approve_lesson_report_if_unchanged($1, '{"summary":"G2"}'::jsonb, '{}'::jsonb, $2::jsonb, $3::uuid[], NULL, $4::timestamptz) r`,
    [LESSON, JSON.stringify(parts), [], expected]));
  const now = await heldAt(LESSON);
  const stale = await codeOf(() => guardedCall(VICTOR, "2000-01-01T00:00:00Z"));
  eq("G2: a stale approval is refused with PT409 (PostgREST answers 409, not 500)", stale && stale.code, "PT409");
  ok("G2: ...still named APPROVAL_CHANGED (the page reads the message)", !!stale && /^APPROVAL_CHANGED/.test(stale.message), stale && stale.message);
  eq("G2: ...and wrote nothing", await heldAt(LESSON), now);
  ok("G2: the guarded approval still works with the current time", (await guardedCall(VICTOR, now)).rows.length === 1);
  refused("G2: the old unguarded approval is closed to a signed-in teacher", await approve(VICTOR, parts), /permission denied/);
  eq("G2: authenticated has no EXECUTE on approve_lesson_report", (await one(`SELECT has_function_privilege('authenticated','public.approve_lesson_report(uuid, jsonb, jsonb, jsonb, uuid[], jsonb)','EXECUTE') p`)).p, false);
  eq("G2: service_role keeps it", (await one(`SELECT has_function_privilege('service_role','public.approve_lesson_report(uuid, jsonb, jsonb, jsonb, uuid[], jsonb)','EXECUTE') p`)).p, true);
  eq("G2: authenticated keeps the guarded one", (await one(`SELECT has_function_privilege('authenticated','public.approve_lesson_report_if_unchanged(uuid, jsonb, jsonb, jsonb, uuid[], jsonb, timestamptz)','EXECUTE') p`)).p, true);
  refused("G2: a TA is still refused by the guarded one", await tryAs(TAU, () => guardedCall(TAU, now)), /Only a teacher of this class or an admin/);
}

// ---------------------------------------------------------------- H: quizzes that grill grammar and writing (20261209160000)
// Owner, 9 Dec 2026: "the questions should grill grammar and writing". New kinds fix / transform / combine (a whole
// sentence, marked by the sentence rule) and write (a guided paragraph marked against its checks).
ok("H: the grammar and writing migration is among the arguments", !!GW_MIG, GW_MIG ? "" : "review_quiz_grammar_writing missing");
if (GW_MIG) {
  await db.exec(readFileSync(GW_MIG, "utf8"));
  await db.exec(readFileSync(GW_MIG, "utf8")); // idempotent
  const norm = async (t) => (await one(`SELECT public.lesson_quiz_norm_sentence($1) n`, [t])).n;
  eq("H: the sentence rule folds case, punctuation, curly apostrophes and contractions",
    await Promise.all(["I really LIKE it!", "She doesn\u2019t like cats.", "I'm happy, and it's sunny.", "They won't go; we can't.", "Tom's bag"].map(norm)),
    ["i really like it", "she does not like cats", "i am happy and it is sunny", "they will not go we can not", "toms bag"]);
  eq("H: ...so a contraction and its long form are the same answer", await norm("He isn't here"), await norm("He is not here."));

  const QS = [
    { id: "q1", kind: "fix", prompt: "I very like it.", answer: "I really like it.", accept: ["I like it very much."], explain: "very + adjective; really + verb" },
    { id: "q2", kind: "transform", prompt: "Make it a question: She plays football.", start: "Does", answer: "Does she play football?" },
    { id: "q3", kind: "combine", prompt: "Join with because: I stayed home. It was raining.", answer: "I stayed home because it was raining." },
    { id: "q4", kind: "write", prompt: "Write about your weekend.", frames: ["Last weekend I ...", "I felt ... because ..."], min_words: 15, min_sentences: 3,
      checks: [{ label: "Use because", label_vi: "Dùng because", any: ["because"] }, { label: "Use the past", label_vi: "Dùng thì quá khứ", any: ["went", "played", "was", "were", "visited"] }],
      answer: "Last weekend I went to the park. I played football with my dad. I felt happy because we won." },
    { id: "q5", kind: "gap", prompt: "Two ___", answer: "cats", accept: ["dogs"] },
  ];
  const mark = async (ans) => (await one(`SELECT public.lesson_quiz_mark($1::jsonb, $2::jsonb) r`, [JSON.stringify(QS), JSON.stringify(ans)])).r;
  const good = await mark({ q1: "i like it very much", q2: "Does she play football", q3: "I stayed home, because it was raining!",
    q4: "Last weekend I visited my grandma. We cooked noodles together. I was tired but happy because she told funny stories.", q5: "Dogs" });
  eq("H: a corrected sentence, an accepted rewrite, punctuation-free answers and a full paragraph all mark right",
    good.map((r) => r.correct), [true, true, true, true, true]);
  eq("H: the paragraph's result names every check as passed, with its counts",
    [good[3].checks.map((c) => c.ok), good[3].words >= 15, good[3].sentences], [[true, true], true, 3]);
  const bad = await mark({ q1: "I very like it.", q2: "She plays football?", q3: "I stayed home. It was raining.",
    q4: "I like my weekend. It is fun and I play games all day long with my friends.", q5: "cat" });
  eq("H: copying the mistake, a wrong form, not joining, and a paragraph that misses a check all mark wrong",
    bad.map((r) => r.correct), [false, false, false, false, false]);
  eq("H: ...and the paragraph says which checks it missed", bad[3].checks.map((c) => [c.label, c.ok]), [["Use because", false], ["Use the past", false]]);
  const short = await mark({ q4: "I went out because it was sunny." });
  eq("H: a paragraph with the right words but too short is wrong", [short[3].correct, short[3].sentences, short[3].min_sentences], [false, 1, 3]);
  eq("H: a blank is wrong for every kind", (await mark({})).map((r) => r.correct), [false, false, false, false, false]);
  eq("H: the old kinds mark exactly as before (gap keeps the plain rule)", (await mark({ q5: "  CATS. " }))[4].correct, true);

  const pub = (await one(`SELECT public.lesson_quiz_public($1::jsonb) r`, [JSON.stringify(QS)])).r;
  const pubText = JSON.stringify(pub);
  ok("H: the child sees no answer, accepted rewrite, explanation or the words a check looks for",
    !/"answer"|"accept"|"explain|"any"/.test(pubText) && !pubText.includes("really like") && !pubText.includes("visited"), pubText.slice(0, 200));
  eq("H: ...but does see the start words, starters, length and the checks' labels",
    [pub[1].start, pub[3].frames.length, pub[3].min_words, pub[3].min_sentences, pub[3].checks.map((c) => c.label), pub[0].options],
    ["Does", 2, 15, 3, ["Use because", "Use the past"], null]);
  eq("H: the marking helpers stay closed to signed-in callers",
    (await one(`SELECT has_function_privilege('authenticated','public.lesson_quiz_norm_sentence(text)','EXECUTE') a,
                       has_function_privilege('authenticated','public.lesson_quiz_mark(jsonb, jsonb)','EXECUTE') b`)),
    { a: false, b: false });

  // The whole path: a child submits a writing quiz through the real functions and is graded by the database.
  const LESSON3 = (await one(`INSERT INTO public.sessions (class_id, teacher_id, date, start_time, end_time)
    VALUES ($1,$2, CURRENT_DATE, '17:30','19:00') RETURNING id`, [VENUS, tVictor])).id;
  const REP3 = (await one(`INSERT INTO public.lesson_reports (session_id, class_id, class_part, staff_part, approved_by) VALUES ($1,$2,'{}','{}',$3) RETURNING id`, [LESSON3, VENUS, VICTOR])).id;
  const HW3 = (await one(`INSERT INTO public.homeworks (class_id, title, due_date, submission_type) VALUES ($1,'Review: weekend', CURRENT_DATE + 7, 'quiz') RETURNING id`, [VENUS])).id;
  await q(`INSERT INTO public.lesson_review_quizzes (homework_id, report_id, questions, points) VALUES ($1,$2,$3::jsonb,10)`, [HW3, REP3, JSON.stringify(QS)]);
  const got = await as(PARENT, async () => (await db.query(`SELECT public.get_lesson_review_quiz($1,$2) r`, [HW3, k1])).rows[0].r);
  eq("H: the child's quiz has the five questions and the paragraph's starters", [got.questions.length, got.questions[3].frames[0]], [5, "Last weekend I ..."]);
  const res = await as(PARENT, async () => (await db.query(`SELECT public.submit_lesson_review($1,$2,$3::jsonb) r`, [HW3, k1, JSON.stringify(
    { q1: "I really like it", q2: "Does she play football?", q3: "I stayed home because it was raining.", q4: "I went to the zoo.", q5: "cats" })])).rows[0].r);
  eq("H: graded 4/5 with points to match; the short paragraph is the one wrong", [res.score, res.total, res.points_awarded, res.results[3].correct], [4, 5, 8, false]);
}

// ---------------------------------------------------------------- I: the quiz for children who cannot read yet (20261211220000)
// Owner's research review, 11 Dec 2026: quiz levels 0 and 1 listen, point, match and trace; nothing is written from
// memory. New kinds listen / match / trace / copy / say.
ok("I: the pre-readers migration is among the arguments", !!PRE_MIG, PRE_MIG ? "" : "review_quiz_pre_readers missing");
if (PRE_MIG && GW_MIG) {
  // What the seven older kinds do before it, to prove they are untouched after.
  const OLD = [
    { id: "q1", kind: "choice", prompt: "I ___ a pen.", options: ["have", "has", "having"], answer: "have" },
    { id: "q2", kind: "gap", prompt: "Two ___", answer: "cats", accept: ["dogs"] },
    { id: "q3", kind: "order", prompt: "Order.", options: ["is", "This", "cat", "a"], answer: "This is a cat" },
    { id: "q4", kind: "fix", prompt: "He go home.", answer: "He goes home." },
    { id: "q5", kind: "write", prompt: "Write.", frames: ["I ..."], min_words: 3, min_sentences: 1, checks: [{ label: "Use and", any: ["and"] }], answer: "I run and jump." },
  ];
  const OLD_ANS = { q1: "have", q2: "Dogs", q3: ["This", "is", "a", "cat"], q4: "he goes home", q5: "I sing and dance." };
  const before = [(await one(`SELECT public.lesson_quiz_mark($1::jsonb, $2::jsonb) r`, [JSON.stringify(OLD), JSON.stringify(OLD_ANS)])).r,
    (await one(`SELECT public.lesson_quiz_public($1::jsonb) r`, [JSON.stringify(OLD)])).r];
  await db.exec(readFileSync(PRE_MIG, "utf8"));
  await db.exec(readFileSync(PRE_MIG, "utf8")); // idempotent
  const after = [(await one(`SELECT public.lesson_quiz_mark($1::jsonb, $2::jsonb) r`, [JSON.stringify(OLD), JSON.stringify(OLD_ANS)])).r,
    (await one(`SELECT public.lesson_quiz_public($1::jsonb) r`, [JSON.stringify(OLD)])).r];
  eq("I: the seven older kinds mark and show exactly as before", after, before);
  eq("I: ...and all five were right", after[0].map((r) => r.correct), [true, true, true, true, true]);

  const YOUNG = [
    { id: "q1", kind: "listen", prompt: "Listen and choose the picture.", heard: "It's a cat.", show: "picture", options: ["dog", "cat", "bird"], answer: "cat", explain: "A cat says meow." },
    { id: "q2", kind: "listen", prompt: "Listen and circle the word.", heard: "", show: "word", options: ["hat", "mat", "cat"], answer: "mat" },
    { id: "q3", kind: "match", prompt: "Match the pictures and the words.", options: ["apple", "banana", "egg"], answer: "apple banana egg" },
    { id: "q4", kind: "trace", prompt: "Trace the word.", answer: "cat" },
    { id: "q5", kind: "copy", prompt: "Copy the word.", answer: "dog" },
    { id: "q6", kind: "say", prompt: "What is it?", picture: "banana", answer: "It's a banana.", explain: "We say: It's a banana." },
  ];
  const markY = async (ans) => (await one(`SELECT public.lesson_quiz_mark($1::jsonb, $2::jsonb) r`, [JSON.stringify(YOUNG), JSON.stringify(ans)])).r;
  eq("I: the right picture, the right word, the right pairs, a traced word, a copied word and a said answer all count",
    (await markY({ q1: "cat", q2: "mat", q3: ["apple", "banana", "egg"], q4: "traced", q5: " Dog ", q6: "said" })).map((r) => r.correct), [true, true, true, true, true, true]);
  eq("I: the wrong picture, the wrong word, pairs crossed and a miscopied word are wrong; tracing and saying count once done",
    (await markY({ q1: "dog", q2: "cat", q3: ["banana", "apple", "egg"], q4: "x", q5: "dag", q6: "ok" })).map((r) => r.correct), [false, false, false, true, false, true]);
  eq("I: nothing done is wrong for every kind", (await markY({})).map((r) => r.correct), [false, false, false, false, false, false]);
  eq("I: a blank traced or said answer is not done", (await markY({ q4: "  ", q6: "" })).slice(3).map((r) => r.correct), [false, false, false]);
  const res = await markY({ q6: "said" });
  eq("I: the adult sees the model answer and what to say after", [res[5].answer, res[5].explain], ["It's a banana.", "We say: It's a banana."]);

  const pubY = (await one(`SELECT public.lesson_quiz_public($1::jsonb) r`, [JSON.stringify(YOUNG)])).r;
  ok("I: the child's side holds no answer or explanation field", !/"answer"|"explain/.test(JSON.stringify(pubY)));
  eq("I: listen shows what to say aloud, how to show the choices, and the choices", [pubY[0].heard, pubY[0].show, pubY[0].options, pubY[1].heard, pubY[1].show],
    ["It's a cat.", "picture", ["dog", "cat", "bird"], "mat", "word"]);
  eq("I: a match gives the pictures in order and the same words shuffled, never already matched",
    [pubY[2].pictures, [...pubY[2].options].sort(), pubY[2].options.join(" ") !== "apple banana egg"], [["apple", "banana", "egg"], ["apple", "banana", "egg"], true]);
  eq("I: trace and copy show their word; say shows its picture and no choices", [pubY[3].word, pubY[4].word, pubY[5].picture, pubY[5].options, pubY[3].options], ["cat", "dog", "banana", null, null]);
  eq("I: the marking helpers stay closed to signed-in callers",
    (await one(`SELECT has_function_privilege('authenticated','public.lesson_quiz_mark(jsonb, jsonb)','EXECUTE') a,
                       has_function_privilege('authenticated','public.lesson_quiz_public(jsonb)','EXECUTE') b`)), { a: false, b: false });
}

// ---------------------------------------------------------------- J: Mars first-sentences bridge migration (20261217020000)
ok("J: the Mars first-sentences bridge migration is among the arguments", !!MARS_MIG, MARS_MIG ? "" : "mars_first_sentences_bridge missing");
if (MARS_MIG && PRE_MIG && GW_MIG) {
  await db.exec(readFileSync(MARS_MIG, "utf8")); // safe when those production rows are absent

  const HW_MARS = "ea1049c6-acaf-4cc6-823f-3bed568068cf";
  const SES_14 = (await one(`INSERT INTO public.sessions (class_id, teacher_id, date, start_time, end_time) VALUES ($1,$2, CURRENT_DATE - 2, '19:30','21:00') RETURNING id`, [VENUS, tVictor])).id;
  const REP_14 = (await one(`INSERT INTO public.lesson_reports (session_id, class_id, class_part, staff_part, approved_by) VALUES ($1,$2,'{}','{}',$3) RETURNING id`, [SES_14, VENUS, VICTOR])).id;
  await q(`INSERT INTO public.homeworks (id, class_id, title, body, due_date, submission_type) VALUES ($1,$2,'old','old', CURRENT_DATE + 7, 'quiz')`, [HW_MARS, VENUS]);
  await q(`INSERT INTO public.lesson_review_quizzes (homework_id, report_id, questions, points) VALUES ($1,$2,'[{"id":"q1"}]'::jsonb, 10)`, [HW_MARS, REP_14]);
  await q(`UPDATE public.lesson_reports SET review_homework_id = $1 WHERE id = $2`, [HW_MARS, REP_14]);

  const SES_16 = "d705b185-3fd6-44ad-8335-4ba6a5381b19";
  await q(`INSERT INTO public.sessions (id, class_id, teacher_id, date, start_time, end_time) VALUES ($1,$2,$3, CURRENT_DATE, '19:30','21:00')`, [SES_16, VENUS, tVictor]);
  await q(`INSERT INTO public.lesson_report_drafts (session_id, class_id, status, body) VALUES ($1,$2,'ready','{"quiz":{"title":"old","level":{"made":{"floor":{"listen":4}}}}}'::jsonb)`, [SES_16, VENUS]);

  await db.exec(readFileSync(MARS_MIG, "utf8"));
  await db.exec(readFileSync(MARS_MIG, "utf8")); // idempotent

  const hw = await one(`SELECT title, body FROM public.homeworks WHERE id = $1`, [HW_MARS]);
  const draft = await one(`SELECT body->'quiz' AS quiz FROM public.lesson_report_drafts WHERE session_id = $1`, [SES_16]);
  ok("J: the 14 Dec homework carries the inquiry title and never leaks the riddle audio or answers",
    hw.title === "Unit 10 Inquiry: Pip's First School Lunch" && !hw.body.includes("comes from a cow") && !hw.body.includes("In my front"));
  eq("J: the pending 16 Dec draft moves off the floor onto the 10-question bridge",
    [draft.quiz.questions.length, draft.quiz.level.made.bridge.listen, draft.quiz.level.made.bridge.say, draft.quiz.level.made.floor ?? null],
    [10, 3, 1, null]);

  const got = await as(PARENT, async () => (await db.query(`SELECT public.get_lesson_review_quiz($1,$2) r`, [HW_MARS, k1])).rows[0].r);
  eq("J: the child receives all 10 bridge questions with no answer, accept, explain or check words",
    [got.questions.length, got.questions.map((x) => x.kind), /"answer"|"accept"|"explain|"any"/.test(JSON.stringify(got.questions))],
    [10, ["listen", "listen", "listen", "say", "choice", "gap", "fix", "order", "transform", "write"], false]);
  ok("J: q8 order pieces come back shuffled", got.questions[7].options.join(" ") !== "I can see some rice on the tray.");

  const res = await as(PARENT, async () => (await db.query(`SELECT public.submit_lesson_review($1,$2,$3::jsonb) r`, [HW_MARS, k1, JSON.stringify({
    q1: "milk", q2: "May I have a bowl of rice, please?", q3: "No, I don't. It's terrible.", q4: "done",
    q5: "There are two bananas on the tray.", q6: "SLICE", q7: "It is in front of me",
    q8: ["I", "can", "see", "some", "rice", "on", "the", "tray."], q9: "I do not like lemons",
    q10: "On my tray, I can see rice and an egg. The milk is next to the egg. I like milk because it is great!"
  })])).rows[0].r);
  eq("J: all 10 bridge answers (including contractions and creative 3-sentence writing) mark right",
    [res.score, res.total, res.points_awarded, res.results.every((r) => r.correct)], [10, 10, 10, true]);

  const dPub = (await one(`SELECT public.lesson_quiz_public($1::jsonb) r`, [JSON.stringify(draft.quiz.questions)])).r;
  const dMark = (await one(`SELECT public.lesson_quiz_mark($1::jsonb, $2::jsonb) r`, [JSON.stringify(draft.quiz.questions), JSON.stringify({
    q1: "tiger", q2: "It is an orange egg!", q3: "Yes, it is.", q4: "done",
    q5: "It is a purple cat.", q6: "behind", q7: "It is an apple",
    q8: ["The", "teacher", "is", "in", "front", "of", "me."], q9: "They are two cars!",
    q10: "It is big and blue. It's a robot. The box is under my bed!"
  })])).r;
  eq("J: the 16 Dec draft quiz hides answers/checks and marks all 10 right",
    [dPub.length, /"answer"|"accept"|"explain|"any"/.test(JSON.stringify(dPub)), dMark.every((r) => r.correct)], [10, false, true]);
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
