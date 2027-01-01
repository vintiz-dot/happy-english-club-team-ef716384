// Task 3: Approval with today's register (20270102020000_approval_live_attendance.sql).
//
// Verifies against the real lesson_reports + quiz + Zalo/push send trigger chain:
//   1. Nothing changed: approved as today (lesson_reports, lesson_report_students, quiz, and family alerts written;
//      omitted absent child gets no part and no queued alert).
//   2. Present changed to Absent after the draft: refused (PT409 ATTENDANCE_CHANGED, count without child names),
//      nothing written to lesson_reports, no quiz set, no message queued.
//   3. "Use the register" (applyRegisterToDraft + buildApproval), then approve: goes through, and the teacher's
//      comments, highlights, shared photos and quiz are the same character by character.
//   4. A child added to the register later (or removed from the register / extra or duplicate in p_students): refused.
//   5. A second approval of a report that is already approved follows the same rule.
//   6. Every pair of spellings that mean the same: not refused.
//   7. A teacher of another class (and TA / parent / anon): still 42501.
// Made-up names only (Ruby, Leo, Bobby, Daisy).

import { PGlite } from "@electric-sql/pglite";
import { transform } from "esbuild";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "..", "..");

const MIGS = process.argv.slice(2);
const find = (s) => MIGS.find((f) => f.includes(s));

const PIPE_MIG = find("20260717090000_audio_transcript_pipeline");
const TA_MIG = find("20261111110000_ta_standing_assignments_and_homework_upload");
const REC_MIG = find("20261112100000_class_recorder");
const LM_MIG = find("20261117090000_lesson_monitor_pilot");
const COVER_MIG = find("20261120090000_lesson_monitor_cover_earlier");
const LR_MIG = find("20261121130000_lesson_reports");
const FAM_MIG = find("20261121131000_lesson_report_family");
const QUIZ_MIG = find("20261121132000_lesson_report_quiz");
const QUIZ_TXT_MIG = find("20261125110000_approve_report_refreshes_quiz_text");
const GUARD_MIG = find("20261202130000_lesson_report_approval_guard");
const CLOSE_MIG = find("20261202160000_lesson_report_approval_closes_the_old_door");
const ZALO_MIG = find("20261209200000_zalo_lesson_reports");
const PUSH_MIG = find("20261209230000_parent_push_alerts");
const SIGNUP_MIG = find("20261210170000_parent_link_signup");
const ZALOBOT_MIG = find("20261210180000_zalo_bot_reports");
const STEP10_MIG = find("20261231112000_fix_register_points_and_approval");
const LIVE_ATT_MIG = find("20270102020000_approval_live_attendance");

const REQUIRED_BASE = [
  PIPE_MIG, TA_MIG, REC_MIG, LM_MIG, COVER_MIG,
  LR_MIG, FAM_MIG, QUIZ_MIG, QUIZ_TXT_MIG, GUARD_MIG, CLOSE_MIG,
  ZALO_MIG, PUSH_MIG, SIGNUP_MIG, ZALOBOT_MIG, STEP10_MIG,
];
if (REQUIRED_BASE.some((x) => !x) || !LIVE_ATT_MIG) {
  console.log("usage: approval-live-attendance.test.mjs <base migrations...> <20270102020000_approval_live_attendance.sql>");
  console.log("0 passed, 1 failed");
  process.exit(1);
}

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const canon = (v) => JSON.stringify(v, (_, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
const eq = (n, got, want) => ok(n, canon(got) === canon(want), canon(got) === canon(want) ? "" : `got ${canon(got)}, want ${canon(want)}`);

// Load src/lib/lessonReportApproval.ts directly (must remain zero-import)
const tmp = mkdtempSync(join(tmpdir(), "approval-live-att-"));
const libSrc = readFileSync(resolve(repo, "src/lib/lessonReportApproval.ts"), "utf8");
ok("src/lib/lessonReportApproval.ts imports nothing", !/^\s*import\s/m.test(libSrc));
const libOut = join(tmp, "lessonReportApproval.mjs");
writeFileSync(libOut, (await transform(libSrc, { loader: "ts", format: "esm" })).code);
const A = await import(pathToFileURL(libOut).href);

const PRELUDE = `
  CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
  CREATE SCHEMA auth;
  CREATE TABLE auth.users (id uuid PRIMARY KEY);
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
    $f$ SELECT NULLIF(current_setting('test.uid', true), '')::uuid $f$;
  GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;

  CREATE TYPE public.app_role AS ENUM ('admin', 'teacher', 'family', 'student');
  CREATE TYPE public.session_status AS ENUM ('Scheduled', 'Held', 'Canceled');
  CREATE TABLE public.user_roles (user_id uuid NOT NULL, role public.app_role NOT NULL, UNIQUE (user_id, role));
  CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
    $f$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $f$;
  GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
  GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO anon, authenticated, service_role;

  CREATE TABLE public.teachers (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name text NOT NULL DEFAULT 'Teacher',
    user_id uuid,
    is_active boolean NOT NULL DEFAULT true
  );
  CREATE TABLE public.teaching_assistants (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name text NOT NULL DEFAULT 'Assistant',
    user_id uuid,
    is_active boolean NOT NULL DEFAULT true
  );
  CREATE TABLE public.classes (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL,
    default_teacher_id uuid REFERENCES public.teachers(id),
    schedule_template jsonb
  );
  CREATE TABLE public.sessions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
    teacher_id uuid REFERENCES public.teachers(id),
    date date NOT NULL,
    start_time time NOT NULL DEFAULT '17:30',
    end_time time NOT NULL DEFAULT '19:00',
    status public.session_status NOT NULL DEFAULT 'Scheduled',
    updated_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE TABLE public.session_participants (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id uuid NOT NULL REFERENCES public.sessions(id) ON DELETE CASCADE,
    participant_type text NOT NULL DEFAULT 'teaching_assistant',
    teaching_assistant_id uuid REFERENCES public.teaching_assistants(id) ON DELETE CASCADE,
    teacher_id uuid,
    created_by uuid,
    UNIQUE (session_id, teaching_assistant_id)
  );
  CREATE TABLE public.families (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL,
    phone text,
    primary_user_id uuid,
    is_active boolean NOT NULL DEFAULT true,
    updated_at timestamptz DEFAULT now()
  );
  CREATE TABLE public.students (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    family_id uuid REFERENCES public.families(id),
    full_name text NOT NULL,
    is_active boolean NOT NULL DEFAULT true,
    linked_user_id uuid,
    secondary_user_id uuid,
    reception_video_opt_out boolean NOT NULL DEFAULT false
  );
  CREATE TABLE public.enrollments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid NOT NULL REFERENCES public.students(id),
    class_id uuid NOT NULL REFERENCES public.classes(id),
    start_date date NOT NULL DEFAULT '2026-01-01',
    end_date date
  );
  CREATE TABLE public.attendance (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id uuid NOT NULL REFERENCES public.sessions(id) ON DELETE CASCADE,
    student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
    status text NOT NULL DEFAULT 'Present'
      CONSTRAINT attendance_status_check CHECK (status IN ('Present', 'Absent', 'Excused', 'Late')),
    UNIQUE (session_id, student_id)
  );
  CREATE TABLE public.family_students (user_id uuid, student_id uuid);
  CREATE FUNCTION public.can_view_student(p_student uuid, p_user uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
    $f$ SELECT public.has_role(p_user, 'admin')
      OR EXISTS (SELECT 1 FROM public.family_students f WHERE f.user_id = p_user AND f.student_id = p_student)
      OR EXISTS (SELECT 1 FROM public.students s WHERE s.id = p_student AND (s.linked_user_id = p_user OR s.secondary_user_id = p_user
        OR EXISTS (SELECT 1 FROM public.families fam WHERE fam.id = s.family_id AND fam.primary_user_id = p_user))) $f$;
  GRANT EXECUTE ON FUNCTION public.can_view_student(uuid, uuid) TO authenticated, service_role;

  CREATE TABLE public.homeworks (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    class_id uuid REFERENCES public.classes(id),
    title text,
    body text,
    due_date date,
    created_by uuid,
    created_at timestamptz DEFAULT now(),
    submission_type text NOT NULL DEFAULT 'standard',
    video_max_seconds int,
    CONSTRAINT homeworks_submission_type_check CHECK (submission_type IN ('standard', 'video'))
  );
  CREATE TABLE public.homework_submissions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    homework_id uuid NOT NULL REFERENCES public.homeworks(id) ON DELETE CASCADE,
    student_id uuid NOT NULL REFERENCES public.students(id),
    submission_text text,
    grade text,
    teacher_feedback text,
    status text DEFAULT 'submitted',
    submitted_at timestamptz DEFAULT now(),
    graded_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (homework_id, student_id)
  );
  CREATE TABLE public.student_work (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid REFERENCES public.students(id),
    storage_path text,
    is_teamwork boolean NOT NULL DEFAULT false,
    member_student_ids uuid[] NOT NULL DEFAULT '{}'
  );
  CREATE TABLE public.class_highlights (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    class_id uuid NOT NULL REFERENCES public.classes(id),
    session_id uuid REFERENCES public.sessions(id),
    storage_path text NOT NULL,
    title text,
    caption_vi text,
    caption_en text,
    student_ids uuid[] NOT NULL DEFAULT '{}',
    duration_seconds integer,
    status text NOT NULL DEFAULT 'pending',
    show_until date,
    created_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE TABLE public.point_awards (student_id uuid, homework_id uuid, points int, note text);
  CREATE FUNCTION public.award_homework_points(p_student uuid, p_homework uuid, p_points integer, p_note text)
    RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS
    $f$ DELETE FROM public.point_awards WHERE student_id = p_student AND homework_id = p_homework;
        INSERT INTO public.point_awards VALUES (p_student, p_homework, p_points, p_note) $f$;

  CREATE TABLE public.point_transactions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid NOT NULL,
    class_id uuid REFERENCES public.classes(id),
    session_id uuid REFERENCES public.sessions(id),
    homework_id uuid,
    type text NOT NULL,
    points integer NOT NULL,
    date date NOT NULL,
    month text,
    notes text,
    created_by uuid,
    created_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE TABLE public.skill_assessments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid NOT NULL,
    class_id uuid REFERENCES public.classes(id),
    session_id uuid REFERENCES public.sessions(id),
    skill text NOT NULL,
    score integer NOT NULL,
    date date NOT NULL,
    created_by uuid,
    teacher_comment text,
    created_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE TABLE public.notifications (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL,
    type text NOT NULL,
    title text NOT NULL,
    message text,
    is_read boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(),
    metadata jsonb
  );
  CREATE TABLE public.class_transcripts (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    raw_text text,
    source_format text,
    CONSTRAINT class_transcripts_source_format_check CHECK (source_format IN ('vtt', 'srt', 'txt', 'paste'))
  );

  CREATE SCHEMA storage;
  CREATE TABLE storage.buckets (id text PRIMARY KEY, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  CREATE TABLE storage.objects (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bucket_id text, name text, owner uuid, metadata jsonb);
  ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
  CREATE FUNCTION storage.foldername(n text) RETURNS text[] LANGUAGE sql AS
    $f$ SELECT (string_to_array(n, '/'))[1:array_length(string_to_array(n, '/'), 1) - 1] $f$;
  GRANT USAGE ON SCHEMA storage TO anon, authenticated, service_role;
  GRANT SELECT, INSERT, UPDATE, DELETE ON storage.objects TO anon, authenticated, service_role;
  GRANT SELECT ON ALL TABLES IN SCHEMA public TO authenticated;
  GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
`;

const db = new PGlite();
await db.exec("SET TIME ZONE 'UTC';");
await db.exec(PRELUDE);
await db.exec(readFileSync(PIPE_MIG, "utf8"));
await db.exec(readFileSync(TA_MIG, "utf8"));
await db.exec(`GRANT EXECUTE ON FUNCTION public.is_teacher_of_class(uuid, uuid) TO authenticated`);
for (const f of [
  REC_MIG, LM_MIG, COVER_MIG,
  LR_MIG, FAM_MIG, QUIZ_MIG, QUIZ_TXT_MIG, GUARD_MIG, CLOSE_MIG,
  ZALO_MIG, PUSH_MIG, SIGNUP_MIG, ZALOBOT_MIG, STEP10_MIG,
]) {
  await db.exec(readFileSync(f, "utf8"));
}

const hasLiveAttMig = existsSync(LIVE_ATT_MIG);
ok("migration 20270102020000_approval_live_attendance.sql exists", hasLiveAttMig, hasLiveAttMig ? "" : "missing migration file");
if (hasLiveAttMig) {
  await db.exec(readFileSync(LIVE_ATT_MIG, "utf8"));
  await db.exec(readFileSync(LIVE_ATT_MIG, "utf8"));
  ok("20270102020000_approval_live_attendance.sql installs idempotently twice", true);

  const bare = new PGlite();
  await bare.exec(PRELUDE);
  let bareErr = null;
  try { await bare.exec(readFileSync(LIVE_ATT_MIG, "utf8")); } catch (e) { bareErr = e; }
  ok("preflight refuses to install without approve_lesson_report_if_unchanged", !!bareErr && /Refusing to install/i.test(String(bareErr.message)));
}

const q = async (sql, params = []) => (await db.query(sql, params)).rows;
const one = async (sql, params = []) => (await q(sql, params))[0] ?? null;

async function asRole(role, uid, fn) {
  await db.exec(`SET ROLE ${role}; SELECT set_config('test.uid', '${uid ?? ""}', false);`);
  try {
    return await fn();
  } finally {
    await db.exec(`RESET ROLE; SELECT set_config('test.uid', '', false);`);
  }
}

async function callApprove(uid, session, classPart, staffPart, students, photoIds = [], quiz = null, expectedApprovedAt = null, role = "authenticated") {
  return asRole(role, uid, async () => {
    const res = await db.query(
      `SELECT public.approve_lesson_report_if_unchanged($1, $2::jsonb, $3::jsonb, $4::jsonb, $5::uuid[], $6::jsonb, $7::timestamptz) AS r`,
      [
        session,
        JSON.stringify(classPart),
        JSON.stringify(staffPart),
        students === null ? null : JSON.stringify(students),
        photoIds,
        quiz === null ? null : JSON.stringify(quiz),
        expectedApprovedAt,
      ],
    );
    return res.rows[0].r;
  });
}

async function callApproveErr(...args) {
  try {
    await callApprove(...args);
    return null;
  } catch (e) {
    return { code: e.code ?? null, message: String(e.message ?? e) };
  }
}

// ------------------------------------------------------------------ Seed made-up staff, classes, children, and message channels
const U_TEACHER = "11111111-1111-4111-8111-111111111111";
const U_OTHER_TEACHER = "22222222-2222-4222-8222-222222222222";
const U_TA = "33333333-3333-4333-8333-333333333333";
const U_ADMIN = "44444444-4444-4444-8444-444444444444";
const U_FAM_RUBY = "55555555-5555-4555-8555-555555555555";
const U_FAM_LEO = "66666666-6666-4666-8666-666666666666";

for (const u of [U_TEACHER, U_OTHER_TEACHER, U_TA, U_ADMIN, U_FAM_RUBY, U_FAM_LEO]) {
  await q(`INSERT INTO auth.users (id) VALUES ($1)`, [u]);
}
await q(`INSERT INTO public.user_roles (user_id, role) VALUES
  ($1, 'teacher'), ($2, 'teacher'), ($3, 'teacher'), ($4, 'admin'), ($5, 'family'), ($6, 'family')`,
  [U_TEACHER, U_OTHER_TEACHER, U_TA, U_ADMIN, U_FAM_RUBY, U_FAM_LEO]);

const teacherId = (await one(`INSERT INTO public.teachers (full_name, user_id) VALUES ('Teacher Robin', $1) RETURNING id`, [U_TEACHER])).id;
const otherTeacherId = (await one(`INSERT INTO public.teachers (full_name, user_id) VALUES ('Teacher Casey', $1) RETURNING id`, [U_OTHER_TEACHER])).id;
const taId = (await one(`INSERT INTO public.teaching_assistants (full_name, user_id) VALUES ('Assistant Sky', $1) RETURNING id`, [U_TA])).id;
// Make U_TA have no teacher row so U_TA is strictly an assistant on classId
await q(`DELETE FROM public.user_roles WHERE user_id = $1`, [U_TA]);

const classId = (await one(`INSERT INTO public.classes (name, default_teacher_id) VALUES ('Jupiter', $1) RETURNING id`, [teacherId])).id;
await one(`INSERT INTO public.classes (name, default_teacher_id) VALUES ('Saturn', $1) RETURNING id`, [otherTeacherId]);

const famRuby = (await one(`INSERT INTO public.families (name, primary_user_id) VALUES ('Ruby Family', $1) RETURNING id`, [U_FAM_RUBY])).id;
const famLeo = (await one(`INSERT INTO public.families (name, primary_user_id) VALUES ('Leo Family', $1) RETURNING id`, [U_FAM_LEO])).id;

const RUBY = (await one(`INSERT INTO public.students (full_name, family_id) VALUES ('Ruby', $1) RETURNING id`, [famRuby])).id;
const LEO = (await one(`INSERT INTO public.students (full_name, family_id) VALUES ('Leo', $1) RETURNING id`, [famLeo])).id;
const BOBBY = (await one(`INSERT INTO public.students (full_name) VALUES ('Bobby') RETURNING id`)).id;
const DAISY = (await one(`INSERT INTO public.students (full_name) VALUES ('Daisy') RETURNING id`)).id;

for (const sid of [RUBY, LEO, BOBBY, DAISY]) {
  await q(`INSERT INTO public.enrollments (student_id, class_id, start_date) VALUES ($1, $2, '2026-01-01')`, [sid, classId]);
}
await q(`INSERT INTO public.family_students (user_id, student_id) VALUES ($1, $2), ($3, $4)`, [U_FAM_RUBY, RUBY, U_FAM_LEO, LEO]);

// Turn on Zalo OA, Web Push, and Zalo Bot channels for Ruby and Leo so any inserted lesson_report_students row queues messages
await q(`UPDATE public.families SET zalo_phone = '84912345671' WHERE id = $1`, [famRuby]);
await q(`UPDATE public.families SET zalo_phone = '84912345672' WHERE id = $1`, [famLeo]);
await q(`UPDATE public.zalo_oa SET mode = 'live' WHERE id = 1`);
await q(`INSERT INTO public.parent_push_subs (student_id, endpoint, p256dh, auth) VALUES
  ($1, 'https://fcm.googleapis.com/fcm/send/ruby', $3, $4),
  ($2, 'https://fcm.googleapis.com/fcm/send/leo', $3, $4)`,
  [RUBY, LEO, "A".repeat(87), "B".repeat(22)]);
await q(`UPDATE public.zalo_bot_settings SET mode = 'on' WHERE id = 1`);
const chatRuby = (await one(`INSERT INTO public.zalo_bot_chats (bot, chat_id) VALUES (1, 'chat-ruby') RETURNING id`)).id;
const chatLeo = (await one(`INSERT INTO public.zalo_bot_chats (bot, chat_id) VALUES (1, 'chat-leo') RETURNING id`)).id;
await q(`INSERT INTO public.zalo_bot_links (chat, student_id) VALUES ($1, $2), ($3, $4)`,
  [chatRuby, RUBY, chatLeo, LEO]);

async function makeHeldSession(daysAgo = 1) {
  const s = (await one(
    `INSERT INTO public.sessions (class_id, teacher_id, date, start_time, end_time, status)
     VALUES (
       $1,
       $2,
       ((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - ($3::int)),
       '08:00',
       '09:30',
       'Scheduled'
     ) RETURNING id`,
    [classId, teacherId, daysAgo],
  )).id;
  await q(`INSERT INTO public.session_participants (session_id, teaching_assistant_id) VALUES ($1, $2)`, [s, taId]);
  await q(`UPDATE public.sessions SET status = 'Held' WHERE id = $1`, [s]);
  return s;
}

const SAMPLE_CLASS_PART = {
  schema: "hec-lesson-report/1",
  lesson: { title: "Ocean habitats", title_vi: "Môi trường biển", summary: "We practised ocean words.", summary_vi: "Cả lớp luyện từ vựng biển." },
  objectives: [
    { text: "Name six sea creatures", text_vi: "Kể tên 6 sinh vật biển", met: "yes" },
    { text: "Use can and cannot", text_vi: "Dùng can và cannot", met: "partly" },
  ],
};
const SAMPLE_QUIZ = {
  title: "Ocean review",
  body: "<p><strong>1. A dolphin can ___</strong><br>A. swim<br>B. fly</p>",
  due_date: "2027-01-10",
  points: 10,
  questions: [
    { id: "q1", kind: "choice", prompt: "A dolphin can ___", prompt_vi: "", options: ["swim", "fly"], answer: "swim", explain: "", explain_vi: "", objective: 0 },
  ],
};
const partOf = (attendance, highlight, comment = "") => ({
  highlight,
  highlight_vi: `${highlight} (VI)`,
  focus_next: "Keep practising full sentences.",
  focus_next_vi: "Tiếp tục nói cả câu.",
  attendance,
  points: 4,
  work_ids: [],
  teacher_comment: comment,
});

// ================================================================== 1. Nothing changed: approved as today
console.log("=== 1. Nothing changed: approved as today ===");
{
  const s1 = await makeHeldSession(1);
  await q(`INSERT INTO public.attendance (session_id, student_id, status) VALUES
    ($1, $2, 'Present'), ($1, $3, 'Absent'), ($1, $4, 'Late'), ($1, $5, 'Excused')`,
    [s1, RUBY, LEO, BOBBY, DAISY]);

  // Exactly how buildApproval sends it today: Absent Leo is omitted from p_students; Ruby (Present), Bobby (Late), Daisy (Excused) included
  const students1 = [
    { student_id: RUBY, part: partOf("Present", "Ruby answered clearly.", "Great job, Ruby!") },
    { student_id: BOBBY, part: partOf("Late", "Bobby joined warmly.", "Glad you made it.") },
    { student_id: DAISY, part: partOf("Excused", "Excused today.", "See you Thursday.") },
  ];
  const res1 = await callApprove(U_TEACHER, s1, SAMPLE_CLASS_PART, { model: "test" }, students1, [], SAMPLE_QUIZ, null);
  ok("1a: nothing changed (absent child omitted as page does today) -> approved", Boolean(res1?.report_id && res1?.approved_at));
  eq("1b: lesson_report_students written for Present, Late, Excused (absent Leo omitted)",
    (await q(`SELECT student_id FROM public.lesson_report_students WHERE report_id = $1 ORDER BY student_id`, [res1.report_id])).map((r) => r.student_id),
    [RUBY, BOBBY, DAISY].sort());
  eq("1c: quiz homework created once", (await one(`SELECT count(*)::int AS n FROM public.lesson_review_quizzes WHERE report_id = $1`, [res1.report_id])).n, 1);
  eq("1d: Zalo/push messages queued only for included children, never for omitted absent Leo",
    [
      (await q(`SELECT student_id FROM public.zalo_bot_sends WHERE report_id = $1`, [res1.report_id])).map((r) => r.student_id),
      (await q(`SELECT student_id FROM public.zalo_report_sends WHERE report_id = $1 ORDER BY student_id`, [res1.report_id])).map((r) => r.student_id),
      (await q(`SELECT student_id FROM public.parent_push_sends WHERE report_id = $1`, [res1.report_id])).map((r) => r.student_id),
    ],
    [[RUBY], [RUBY, BOBBY, DAISY].sort(), [RUBY]]);

  // Also check when teacher explicitly ticks Include on an Absent child (part.attendance = 'Absent'): matches live 'Absent'
  const s1b = await makeHeldSession(1);
  await q(`INSERT INTO public.attendance (session_id, student_id, status) VALUES ($1, $2, 'Present'), ($1, $3, 'Absent')`, [s1b, RUBY, LEO]);
  const res1b = await callApprove(U_TEACHER, s1b, SAMPLE_CLASS_PART, {}, [
    { student_id: RUBY, part: partOf("Present", "Ruby spoke well.") },
    { student_id: LEO, part: partOf("Absent", "Missed you today.") },
  ], [], null, null);
  ok("1e: nothing changed (absent child explicitly included as Absent) -> approved", Boolean(res1b?.report_id));
}

// ================================================================== 2. Present changed to Absent after draft: refused, zero side effects
console.log("=== 2. Present changed to Absent after the draft: refused, nothing written ===");
const s2 = await makeHeldSession(1);
const photoS2 = (await one(
  `INSERT INTO public.lesson_report_photos (session_id, class_id, storage_path, kind, caption, uploaded_by)
   VALUES ($1, $2, $3, 'whiteboard', 'Board notes', $4) RETURNING id`,
  [s2, classId, `${classId}/${s2}/77777777-7777-4777-8777-777777777777.jpg`, U_TEACHER],
)).id;
// When draft was built, Ruby and Leo were both Present, Bobby Late
await q(`INSERT INTO public.attendance (session_id, student_id, status) VALUES
  ($1, $2, 'Present'), ($1, $3, 'Present'), ($1, $4, 'Late')`,
  [s2, RUBY, LEO, BOBBY]);

const draftS2 = A.readDraft({
  schema: "hec-lesson-report/1",
  lesson: {
    title: " Coral & Reefs ",
    title_vi: " San hô & Rạn đá ",
    summary: "Every child practised 'There are many colourful fish!' — line 1\nline 2.",
    summary_vi: "Cả lớp luyện câu 'Có nhiều cá đầy màu sắc!' — dòng 1\ndòng 2.",
  },
  objectives: [
    { text: "Describe a coral reef", text_vi: "Mô tả rạn san hô", met: "yes", evidence: "t=40" },
    { text: "Use there is / there are", text_vi: "Dùng there is / there are", met: "partly", evidence: "t=85" },
  ],
  students: [
    {
      student_id: RUBY,
      highlight: "Ruby said “There are three seahorses near the coral!” with clear stress.",
      highlight_vi: "Ruby nói “There are three seahorses near the coral!” rất rõ ràng.",
      focus_next: "Practise plural endings (-s / -es).",
      focus_next_vi: "Luyện âm cuối số nhiều (-s / -es).",
      work_ids: [],
      points: 6,
      attendance: "Present",
      name_moments: [],
    },
    {
      student_id: LEO,
      highlight: "Leo participated in the warm-up.",
      highlight_vi: "Leo tham gia phần khởi động.",
      focus_next: "Review reef words.",
      focus_next_vi: "Ôn từ vựng rạn san hô.",
      work_ids: [],
      points: 2,
      attendance: "Present",
      name_moments: [],
    },
    {
      student_id: BOBBY,
      highlight: "Bobby built two reef sentences: 'A crab hides under a rock.'",
      highlight_vi: "Bobby đặt hai câu: 'A crab hides under a rock.'",
      focus_next: "Arrive on time for the phonics warm-up.",
      focus_next_vi: "Đến đúng giờ cho phần ngữ âm đầu giờ.",
      work_ids: [],
      points: 4,
      attendance: "Late",
      name_moments: [],
    },
  ],
  photos: [
    { photo_id: photoS2, share: true, caption: "Board diagram — 'There is / There are' (100% kept!)", caption_vi: "Sơ đồ bảng — 'There is / There are'" },
  ],
  quiz: {
    title: "Coral reef check — Unit 4!",
    questions: [
      {
        id: "q1",
        kind: "choice",
        prompt: "There ___ three seahorses near the reef.",
        prompt_vi: "Có ba chú cá ngựa gần rạn san hô.",
        options: ["are", "is", "am"],
        answer: "are",
        explain: "Use 'are' with plural nouns.",
        explain_vi: "Dùng 'are' với danh từ số nhiều.",
        objective: 1,
      },
    ],
  },
});

const exactRubyComment = "Ruby's storytelling shone today — keep reading 'Ocean Tales' pp. 12–14! 🌟";
const exactBobbyComment = "Bobby jumped straight in; let's practise 'seahorse' /s/ vs /ʃ/ at home.";
const reviewS2 = {
  comments: {
    [RUBY]: exactRubyComment,
    [LEO]: "Draft note for Leo before register changed.",
    [BOBBY]: exactBobbyComment,
  },
  excluded: [],
  quiz: { include: true, due_date: "2027-01-12", points: 15, body: null },
};
const recS2 = { sessionId: s2, enrolled: [RUBY, LEO, BOBBY], workOwner: {}, lessonPhotoIds: [photoS2], model: "test-model" };

// Now the register changes AFTER the draft was generated: Leo's Present -> Absent!
await q(`UPDATE public.attendance SET status = 'Absent' WHERE session_id = $1 AND student_id = $2`, [s2, LEO]);

const hwBeforeS2 = (await one(`SELECT count(*)::int AS n FROM public.homeworks WHERE class_id = $1`, [classId])).n;
const quizBeforeS2 = (await one(`SELECT count(*)::int AS n FROM public.lesson_review_quizzes`)).n;
const botBeforeS2 = (await one(`SELECT count(*)::int AS n FROM public.zalo_bot_sends`)).n;
const oaBeforeS2 = (await one(`SELECT count(*)::int AS n FROM public.zalo_report_sends`)).n;
const pushBeforeS2 = (await one(`SELECT count(*)::int AS n FROM public.parent_push_sends`)).n;

const staleArgsS2 = A.buildApproval(draftS2, reviewS2, recS2);
const err2 = await callApproveErr(
  U_TEACHER, s2,
  staleArgsS2.p_class_part, staleArgsS2.p_staff_part, staleArgsS2.p_students,
  staleArgsS2.p_photo_ids, staleArgsS2.p_quiz, null,
);
eq("2a: Present -> Absent after draft is refused with PT409", err2?.code, "PT409");
ok("2b: refusal starts with ATTENDANCE_CHANGED and says 1 child differs",
  !!err2 && /^ATTENDANCE_CHANGED:/.test(err2.message) && /\b1 child differs\b/i.test(err2.message),
  err2 ? err2.message : "unexpectedly succeeded");
ok("2c: refusal message contains NO child names and NO student UUIDs",
  !!err2 && !/Ruby|Leo|Bobby|Daisy/i.test(err2.message) && !/[0-9a-f]{8}-[0-9a-f]{4}/i.test(err2.message),
  err2 ? err2.message : "unexpectedly succeeded");
eq("2d: nothing written to lesson_reports or lesson_report_students",
  [
    (await one(`SELECT count(*)::int AS n FROM public.lesson_reports WHERE session_id = $1`, [s2])).n,
    (await one(`SELECT count(*)::int AS n FROM public.lesson_report_students s JOIN public.lesson_reports r ON r.id = s.report_id WHERE r.session_id = $1`, [s2])).n,
  ],
  [0, 0]);
eq("2e: no quiz homework or lesson_review_quizzes row created",
  [
    (await one(`SELECT count(*)::int AS n FROM public.homeworks WHERE class_id = $1`, [classId])).n - hwBeforeS2,
    (await one(`SELECT count(*)::int AS n FROM public.lesson_review_quizzes`)).n - quizBeforeS2,
  ],
  [0, 0]);
eq("2f: no Zalo Bot, Zalo OA, or push message queued",
  [
    (await one(`SELECT count(*)::int AS n FROM public.zalo_bot_sends`)).n - botBeforeS2,
    (await one(`SELECT count(*)::int AS n FROM public.zalo_report_sends`)).n - oaBeforeS2,
    (await one(`SELECT count(*)::int AS n FROM public.parent_push_sends`)).n - pushBeforeS2,
  ],
  [0, 0, 0]);

// ================================================================== 3. "Use the register", then approve: character-for-character preservation
console.log("=== 3. 'Use the register', then approve: comments, highlights, photos & quiz unchanged ===");
{
  const hasApply = typeof A.applyRegisterToDraft === "function";
  ok("3a: applyRegisterToDraft helper is exported by src/lib/lessonReportApproval.ts", hasApply, hasApply ? "" : "applyRegisterToDraft is missing");
  if (hasApply) {
    const liveRowsS2 = await q(`SELECT student_id, status FROM public.attendance WHERE session_id = $1 ORDER BY student_id`, [s2]);
    const synced = A.applyRegisterToDraft(draftS2, reviewS2, liveRowsS2);
    eq("3b: 'Use the register' marks Leo Absent and puts Leo in review.excluded (as page handles an absent child today)",
      [synced.draft.students.find((s) => s.student_id === LEO)?.attendance, synced.review.excluded],
      ["Absent", [LEO]]);
    eq("3c: teacher comments stay character-by-character identical",
      [synced.review.comments[RUBY], synced.review.comments[BOBBY], synced.review.comments[LEO]],
      [exactRubyComment, exactBobbyComment, "Draft note for Leo before register changed."]);
    eq("3d: every highlight, focus, photo caption, and quiz question stays character-by-character identical",
      [
        synced.draft.students.find((s) => s.student_id === RUBY)?.highlight,
        synced.draft.students.find((s) => s.student_id === BOBBY)?.highlight,
        synced.draft.photos,
        synced.draft.quiz,
      ],
      [
        draftS2.students.find((s) => s.student_id === RUBY)?.highlight,
        draftS2.students.find((s) => s.student_id === BOBBY)?.highlight,
        draftS2.photos,
        draftS2.quiz,
      ]);

    const freshArgsS2 = A.buildApproval(synced.draft, synced.review, recS2);
    const res3 = await callApprove(
      U_TEACHER, s2,
      freshArgsS2.p_class_part, freshArgsS2.p_staff_part, freshArgsS2.p_students,
      freshArgsS2.p_photo_ids, freshArgsS2.p_quiz, null,
    );
    ok("3e: approval succeeds after 'Use the register'", Boolean(res3?.report_id && res3?.homework_id && res3?.approved_at));

    const savedParts = await q(`SELECT student_id, part FROM public.lesson_report_students WHERE report_id = $1 ORDER BY student_id`, [res3.report_id]);
    const byKid = Object.fromEntries(savedParts.map((r) => [r.student_id, r.part]));
    eq("3f: now-absent Leo gets no lesson_report_students row and no message queued",
      [
        LEO in byKid,
        (await q(`SELECT student_id FROM public.zalo_bot_sends WHERE report_id = $1`, [res3.report_id])).map((r) => r.student_id),
      ],
      [false, [RUBY]]);
    eq("3g: saved Ruby and Bobby teacher_comment and highlight match character by character",
      [byKid[RUBY]?.teacher_comment, byKid[RUBY]?.highlight, byKid[BOBBY]?.teacher_comment, byKid[BOBBY]?.highlight],
      [exactRubyComment, draftS2.students[0].highlight, exactBobbyComment, draftS2.students[2].highlight]);
    const savedReport = await one(`SELECT class_part, photo_ids FROM public.lesson_reports WHERE id = $1`, [res3.report_id]);
    const savedQuiz = await one(`SELECT questions FROM public.lesson_review_quizzes WHERE report_id = $1`, [res3.report_id]);
    eq("3h: saved photo_ids, photo_captions, and quiz questions match character by character",
      [savedReport.photo_ids, savedReport.class_part.photo_captions[photoS2].caption, savedQuiz.questions[0].prompt],
      [[photoS2], "Board diagram — 'There is / There are' (100% kept!)", "There ___ three seahorses near the reef."]);
  }
}

// ================================================================== 4. Child added to register later (and child removed / extra / duplicate)
console.log("=== 4. Child added to register later (and child removed / extra / duplicate) ===");
{
  const s4 = await makeHeldSession(1);
  // Draft had only Ruby (Present) and Bobby (Late); later Daisy was added to the register as Present!
  await q(`INSERT INTO public.attendance (session_id, student_id, status) VALUES
    ($1, $2, 'Present'), ($1, $3, 'Late'), ($1, $4, 'Present')`,
    [s4, RUBY, BOBBY, DAISY]);

  const errAdded = await callApproveErr(U_TEACHER, s4, SAMPLE_CLASS_PART, {}, [
    { student_id: RUBY, part: partOf("Present", "Ruby spoke well.") },
    { student_id: BOBBY, part: partOf("Late", "Bobby joined.") },
  ], [], null, null);
  eq("4a: child added to register later (missing from p_students) is refused with PT409", errAdded?.code, "PT409");
  ok("4b: message starts with ATTENDANCE_CHANGED, says 1 child differs, without Daisy's name",
    !!errAdded && /^ATTENDANCE_CHANGED:/.test(errAdded.message) && /\b1 child differs\b/i.test(errAdded.message) && !/Daisy|Ruby|Bobby|Leo/i.test(errAdded.message),
    errAdded ? errAdded.message : "unexpectedly succeeded");

  // Two children differ at once (Daisy missing + Bobby mark Late vs Present): plural count '2 children differ', no names
  const errTwo = await callApproveErr(U_TEACHER, s4, SAMPLE_CLASS_PART, {}, [
    { student_id: RUBY, part: partOf("Present", "Ruby spoke well.") },
    { student_id: BOBBY, part: partOf("Present", "Bobby stale mark.") },
  ], [], null, null);
  ok("4c: 2 differing children reports '2 children differ' without names",
    !!errTwo && errTwo.code === "PT409" && /^ATTENDANCE_CHANGED:/.test(errTwo.message) && /\b2 children differ\b/i.test(errTwo.message) && !/Daisy|Ruby|Bobby|Leo/i.test(errTwo.message),
    errTwo ? errTwo.message : "unexpectedly succeeded");

  // A child removed from the register (extra in p_students: Leo is not in public.attendance for s4)
  const errExtra = await callApproveErr(U_TEACHER, s4, SAMPLE_CLASS_PART, {}, [
    { student_id: RUBY, part: partOf("Present", "Ruby") },
    { student_id: BOBBY, part: partOf("Late", "Bobby") },
    { student_id: DAISY, part: partOf("Present", "Daisy") },
    { student_id: LEO, part: partOf("Present", "Leo is not on s4 register") },
  ], [], null, null);
  ok("4d: extra child in p_students (not on register) is refused with PT409 ATTENDANCE_CHANGED",
    !!errExtra && errExtra.code === "PT409" && /^ATTENDANCE_CHANGED:/.test(errExtra.message) && !/Leo/i.test(errExtra.message),
    errExtra ? errExtra.message : "unexpectedly succeeded");

  // Duplicate student_id in p_students
  const errDup = await callApproveErr(U_TEACHER, s4, SAMPLE_CLASS_PART, {}, [
    { student_id: RUBY, part: partOf("Present", "Ruby 1") },
    { student_id: RUBY, part: partOf("Present", "Ruby 2") },
    { student_id: BOBBY, part: partOf("Late", "Bobby") },
    { student_id: DAISY, part: partOf("Present", "Daisy") },
  ], [], null, null);
  ok("4e: duplicate student_id in p_students is refused with PT409 ATTENDANCE_CHANGED",
    !!errDup && errDup.code === "PT409" && /^ATTENDANCE_CHANGED:/.test(errDup.message),
    errDup ? errDup.message : "unexpectedly succeeded");

  // Unmarked / 'unknown' attendance in p_students
  const errUnknown = await callApproveErr(U_TEACHER, s4, SAMPLE_CLASS_PART, {}, [
    { student_id: RUBY, part: partOf("unknown", "Ruby unknown") },
    { student_id: BOBBY, part: partOf("Late", "Bobby") },
    { student_id: DAISY, part: partOf("Present", "Daisy") },
  ], [], null, null);
  ok("4f: 'unknown' attendance in p_students is refused with PT409 ATTENDANCE_CHANGED",
    !!errUnknown && errUnknown.code === "PT409" && /^ATTENDANCE_CHANGED:/.test(errUnknown.message),
    errUnknown ? errUnknown.message : "unexpectedly succeeded");
}

// ================================================================== 5. Second approval of an already-approved report follows the same rule
console.log("=== 5. Second approval of an already-approved report follows the same rule ===");
{
  const s5 = await makeHeldSession(1);
  await q(`INSERT INTO public.attendance (session_id, student_id, status) VALUES
    ($1, $2, 'Present'), ($1, $3, 'Present')`,
    [s5, RUBY, LEO]);

  const first = await callApprove(U_TEACHER, s5, { ...SAMPLE_CLASS_PART, version: 1 }, {}, [
    { student_id: RUBY, part: partOf("Present", "First Ruby") },
    { student_id: LEO, part: partOf("Present", "First Leo") },
  ], [], null, null);
  ok("5a: first approval succeeds", Boolean(first?.approved_at));

  // Register changes after first approval: Leo becomes Excused
  await q(`UPDATE public.attendance SET status = 'Excused' WHERE session_id = $1 AND student_id = $2`, [s5, LEO]);

  // Second approval with valid p_expected_approved_at but stale p_students (Leo still Present): MUST be refused!
  const errSecond = await callApproveErr(U_TEACHER, s5, { ...SAMPLE_CLASS_PART, version: 2 }, {}, [
    { student_id: RUBY, part: partOf("Present", "Second Ruby") },
    { student_id: LEO, part: partOf("Present", "Second Leo with stale Present") },
  ], [], null, first.approved_at);
  eq("5b: second approval with stale attendance is refused with PT409", errSecond?.code, "PT409");
  ok("5c: second approval refusal is ATTENDANCE_CHANGED without names",
    !!errSecond && /^ATTENDANCE_CHANGED:/.test(errSecond.message) && !/Leo|Ruby/i.test(errSecond.message),
    errSecond ? errSecond.message : "unexpectedly succeeded");
  eq("5d: first approved report stands untouched after refused second approval",
    (await one(`SELECT (class_part->>'version')::int AS v, approved_at::text AS a FROM public.lesson_reports WHERE session_id = $1`, [s5])).v,
    1);

  // Once updated to match register (Leo Excused), second approval with p_expected_approved_at = first.approved_at succeeds!
  let secondOk = null;
  let secondOkErr = null;
  try {
    secondOk = await callApprove(U_TEACHER, s5, { ...SAMPLE_CLASS_PART, version: 2 }, {}, [
      { student_id: RUBY, part: partOf("Present", "Second Ruby") },
      { student_id: LEO, part: partOf("Excused", "Second Leo Excused") },
    ], [], null, first.approved_at);
  } catch (e) {
    secondOkErr = e;
  }
  eq("5e: second approval succeeds once attendance matches live register",
    [secondOkErr === null && Boolean(secondOk?.approved_at), (await one(`SELECT (class_part->>'version')::int AS v FROM public.lesson_reports WHERE session_id = $1`, [s5])).v],
    [true, 2]);
}

// ================================================================== 6. Every pair of spellings that mean the same: not refused
console.log("=== 6. Every pair of spellings that mean the same: not refused ===");
{
  const s6 = await makeHeldSession(1);
  await q(`INSERT INTO public.attendance (session_id, student_id, status) VALUES
    ($1, $2, 'Present'), ($1, $3, 'Late'), ($1, $4, 'Excused'), ($1, $5, 'Absent')`,
    [s6, RUBY, BOBBY, DAISY, LEO]);

  const spellingSets = [
    [
      { student_id: RUBY, part: { ...partOf("present", "lowercase present") } },
      { student_id: BOBBY, part: { ...partOf("late", "lowercase late") } },
      { student_id: DAISY, part: { ...partOf("excused", "lowercase excused") } },
      { student_id: LEO, part: { ...partOf("absent", "lowercase absent") } },
    ],
    [
      { student_id: RUBY, part: { ...partOf("PRESENT", "upper") } },
      { student_id: BOBBY, part: { ...partOf("LATE", "upper") } },
      { student_id: DAISY, part: { ...partOf("EXCUSED", "upper") } },
      { student_id: LEO, part: { ...partOf("ABSENT", "upper") } },
    ],
    [
      { student_id: RUBY, part: { ...partOf("In class", "family view label") } },
      { student_id: BOBBY, part: { ...partOf("Came a little late", "family view label") } },
      { student_id: DAISY, part: { ...partOf("Absent (excused)", "family view label") } },
      { student_id: LEO, part: { ...partOf("unexcused", "unexcused synonym") } },
    ],
    [
      { student_id: RUBY, part: { highlight: "boolean present true", present: true } },
      { student_id: BOBBY, part: { ...partOf("tardy", "tardy synonym") } },
      { student_id: DAISY, part: { ...partOf("absent_excused", "snake_case excused") } },
      { student_id: LEO, part: { highlight: "boolean present false", present: false } },
    ],
  ];

  let expectedAt = null;
  for (let i = 0; i < spellingSets.length; i++) {
    const r = await callApprove(U_TEACHER, s6, { ...SAMPLE_CLASS_PART, round: i + 1 }, {}, spellingSets[i], [], null, expectedAt);
    ok(`6.${i + 1}: equivalent spelling round ${i + 1} is accepted without refusal`, Boolean(r?.approved_at));
    expectedAt = r.approved_at;
  }
}

// ================================================================== 7. Access & existing guards + row locking
console.log("=== 7. Teacher of another class still 42501; existing guards & row locks intact ===");
{
  const s7 = await makeHeldSession(1);
  await q(`INSERT INTO public.attendance (session_id, student_id, status) VALUES ($1, $2, 'Present')`, [s7, RUBY]);
  const validStudents = [{ student_id: RUBY, part: partOf("Present", "Ruby") }];

  const otherErr = await callApproveErr(U_OTHER_TEACHER, s7, SAMPLE_CLASS_PART, {}, validStudents, [], null, null);
  eq("7a: teacher of another class is refused with 42501", otherErr?.code, "42501");

  const taErr = await callApproveErr(U_TA, s7, SAMPLE_CLASS_PART, {}, validStudents, [], null, null);
  eq("7b: teaching assistant on the lesson is refused with 42501", taErr?.code, "42501");

  const famErr = await callApproveErr(U_FAM_RUBY, s7, SAMPLE_CLASS_PART, {}, validStudents, [], null, null);
  eq("7c: parent account is refused with 42501", famErr?.code, "42501");

  const anonErr = await callApproveErr(null, s7, SAMPLE_CLASS_PART, {}, validStudents, [], null, null, "anon");
  eq("7d: anon cannot execute approve_lesson_report_if_unchanged (42501)", anonErr?.code, "42501");

  // Scheduled lesson still returns PT409 REGISTER_NOT_SAVED
  const sSched = (await one(
    `INSERT INTO public.sessions (class_id, teacher_id, date, start_time, end_time, status)
     VALUES ($1, $2, '2026-12-28'::date, '17:30', '19:00', 'Scheduled') RETURNING id`,
    [classId, teacherId],
  )).id;
  const schedErr = await callApproveErr(U_TEACHER, sSched, SAMPLE_CLASS_PART, {}, [], [], null, null);
  ok("7e: Scheduled lesson still refuses with PT409 REGISTER_NOT_SAVED",
    schedErr?.code === "PT409" && /^REGISTER_NOT_SAVED:/.test(schedErr.message),
    schedErr ? `${schedErr.code}: ${schedErr.message}` : "unexpectedly succeeded");

  // Stale expected_approved_at still returns PT409 APPROVAL_CHANGED
  const staleApprovalErr = await callApproveErr(U_TEACHER, s7, SAMPLE_CLASS_PART, {}, validStudents, [], null, "2026-01-01T00:00:00Z");
  ok("7f: stale p_expected_approved_at still refuses with PT409 APPROVAL_CHANGED",
    staleApprovalErr?.code === "PT409" && /^APPROVAL_CHANGED:/.test(staleApprovalErr.message),
    staleApprovalErr ? `${staleApprovalErr.code}: ${staleApprovalErr.message}` : "unexpectedly succeeded");

  // Function definition locks sessions and live attendance rows under the advisory lock
  const fnDef = (await one(
    `SELECT pg_get_functiondef('public.approve_lesson_report_if_unchanged(uuid, jsonb, jsonb, jsonb, uuid[], jsonb, timestamptz)'::regprocedure) AS def`,
  ))?.def ?? "";
  ok("7g: approve_lesson_report_if_unchanged locks live public.attendance rows FOR UPDATE under pg_advisory_xact_lock",
    /pg_advisory_xact_lock/.test(fnDef) && /FROM\s+public\.attendance\b[\s\S]*?\bFOR\s+UPDATE\b/i.test(fnDef),
    "attendance FOR UPDATE lock missing from function definition");
}

// ================================================================== 8. The teacher's own choices, and a visitor
console.log("=== 8. A child left out on purpose, and a visitor on the register, never block an approval ===");
{
  const s8 = await makeHeldSession(1);
  const VISITOR = (await one(`INSERT INTO public.students (full_name) VALUES ('Vera Visitor') RETURNING id`)).id;
  await q(`INSERT INTO public.attendance (session_id, student_id, status) VALUES
    ($1, $2, 'Present'), ($1, $3, 'Present'), ($1, $4, 'Absent'), ($1, $5, 'Present')`, [s8, RUBY, BOBBY, LEO, VISITOR]);
  const child = (student_id, attendance, highlight) => ({ student_id, attendance, highlight, highlight_vi: "", focus_next: "", focus_next_vi: "", work_ids: [], points: 1, name_moments: [] });
  const draft = A.readDraft({ lesson: { title: "Reef" }, students: [child(RUBY, "Present", "Ruby's words."), child(BOBBY, "Present", "Bobby's words."), child(LEO, "Absent", "")] });
  const review = { comments: {}, excluded: [BOBBY, LEO], quiz: { include: false, due_date: null, points: 10, body: null } };
  const rec = { sessionId: s8, enrolled: [RUBY, BOBBY, LEO, DAISY], lessonPhotoIds: [], workOwner: {}, model: "test" };
  const live = () => q(`SELECT student_id, status FROM public.attendance WHERE session_id = $1`, [s8]);
  const send = (d, r, at = null) => { const a = A.buildApproval(d, r, rec); return [U_TEACHER, s8, a.p_class_part, a.p_staff_part, a.p_students, a.p_photo_ids, a.p_quiz, at]; };
  eq("8a: the page sees no difference", A.diffDraftAttendance(draft, review, await live(), rec.enrolled), []);
  eq("8b: only the child the teacher decided to leave out is named, not the absent one", A.buildApproval(draft, review, rec).p_staff_part.left_out, [BOBBY]);
  const r8 = await callApprove(...send(draft, review));
  ok("8c: approved", Boolean(r8?.report_id));
  eq("8d: the child left out has no part", (await q(`SELECT student_id FROM public.lesson_report_students WHERE report_id = $1`, [r8.report_id])).map((x) => x.student_id), [RUBY]);

  // The absent child turns out to have been there, and a mark changes for the child left out on purpose
  await q(`UPDATE public.attendance SET status = 'Present' WHERE session_id = $1 AND student_id = $2`, [s8, LEO]);
  await q(`UPDATE public.attendance SET status = 'Late' WHERE session_id = $1 AND student_id = $2`, [s8, BOBBY]);
  const err = await callApproveErr(...send(draft, review, r8.approved_at));
  ok("8e: absent by the draft is not a choice: refused, one child", err?.code === "PT409" && /\b1 child differs\b/.test(err.message), err?.message);
  const next = A.applyRegisterToDraft(draft, review, await live(), rec.enrolled);
  eq("8f: Use the register brings that child back, keeps the teacher's choice, adds no visitor",
    [next.review.excluded, next.draft.students.map((x) => [x.student_id, x.attendance])], [[BOBBY], [[RUBY, "Present"], [BOBBY, "Late"], [LEO, "Present"]]]);
  eq("8g: and nothing differs any more", A.diffDraftAttendance(next.draft, next.review, await live(), rec.enrolled), []);

  // A child taken off the register keeps the words typed for them
  await q(`DELETE FROM public.attendance WHERE session_id = $1 AND student_id = $2`, [s8, RUBY]);
  // 2 Jan 2027: the page also gives a child whose mark changed the lines that go with the new mark (tapStudent).
  {
    const told = [];
    const same = A.applyRegisterToDraft(next.draft, next.review, [{ student_id: RUBY, status: "Absent" }, { student_id: BOBBY, status: "Late" }, { student_id: LEO, status: "Present" }], rec.enrolled,
      (c) => { told.push([c.student_id, c.attendance]); return { ...c, highlight: "" }; });
    eq("8g2: only the child whose mark changed is told anew, with the new mark", [told, same.draft.students.map((c) => c.highlight === "")], [[[RUBY, "Absent"]], next.draft.students.map((c, i) => i === 0 || c.highlight === "")]);
  }
  const off = A.applyRegisterToDraft(next.draft, next.review, await live(), rec.enrolled);
  eq("8h: a child off the register is left out with their words kept",
    [off.draft.students[0].highlight, off.review.excluded.includes(RUBY), A.diffDraftAttendance(off.draft, off.review, await live(), rec.enrolled)], ["Ruby's words.", true, []]);
  ok("8i: approved again", Boolean((await callApprove(...send(off.draft, off.review, r8.approved_at)))?.report_id));
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
