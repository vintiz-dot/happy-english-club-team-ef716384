// Teacher Zalo alerts for lesson uploads arriving on the server & ready lesson reports
// (supabase/migrations/20261214150000_zalo_teacher_upload_report_alerts.sql).
//
// Verifies:
//   - idempotent install (runs twice cleanly);
//   - RLS: anon and families cannot read zalo_teacher_alerts; a teacher reads only their own rows; admins read all;
//   - recording_uploaded trigger fires when class_recordings.status transitions to 'complete' (lesson only);
//   - lark_uploaded coalesces multiple transmitters uploaded within 90 s into ONE waiting alert, ignores BOYA
//     students-mic-* tracks, ignores duplicate class_recording_tracks after lark_raw_uploads, and notifies separately
//     when a late transmitter arrives after an earlier batch was already sent;
//   - report_ready trigger fires on lesson_report_drafts status='ready', skips if already approved, re-fires on a
//     rebuild (new run), and includes unanswered voice question count;
//   - teacher_zalo=false prevents queueing new waiting alerts (marked no_zalo) and expires waiting ones at claim;
//   - claim / done handles ok, retry, gone (blocks chat), and 48 h expiry.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const MIGS = process.argv.slice(2);
const ZALO = MIGS.find((f) => f.includes("zalo_lesson_reports"));
const PUSH = MIGS.find((f) => f.includes("parent_push_alerts"));
const SIGNUP = MIGS.find((f) => f.includes("parent_link_signup"));
const BOT = MIGS.find((f) => f.includes("zalo_bot_reports"));
const PACKS = MIGS.find((f) => f.includes("lesson_packs"));
const MINE_FILE = MIGS.find((f) => f.includes("zalo_teacher_upload_report_alerts"));

if (!ZALO || !PUSH || !SIGNUP || !BOT || !PACKS || !MINE_FILE) {
  console.log("usage: zalo-teacher-alerts.test.mjs <zalo_lesson_reports> <parent_push_alerts> <parent_link_signup> <zalo_bot_reports> <lesson_packs> <zalo_teacher_upload_report_alerts>");
  console.log("0 passed, 1 failed");
  process.exit(1);
}

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const canon = (v) => JSON.stringify(v, (_, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
const eq = (n, got, want) => ok(n, canon(got) === canon(want), canon(got) === canon(want) ? "" : `got ${canon(got)}, want ${canon(want)}`);
const refused = (n, msg, re) => ok(n, msg !== null && re.test(msg), msg === null ? "it was allowed" : msg);

const PRELUDE = `
  CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
  CREATE SCHEMA auth;
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
    $f$ SELECT NULLIF(current_setting('test.uid', true), '')::uuid $f$;
  GRANT USAGE ON SCHEMA auth TO anon, authenticated;
  CREATE TYPE public.app_role AS ENUM ('admin','teacher','family','student');
  CREATE TABLE public.user_roles (user_id uuid NOT NULL, role public.app_role NOT NULL, UNIQUE (user_id, role));
  CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
    $f$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $f$;
  GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
  GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO anon, authenticated;
  CREATE TABLE public.families (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, phone text,
    primary_user_id uuid, is_active boolean NOT NULL DEFAULT true, updated_at timestamptz DEFAULT now());
  CREATE TABLE public.students (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), family_id uuid REFERENCES public.families(id),
    full_name text NOT NULL, is_active boolean NOT NULL DEFAULT true, linked_user_id uuid, secondary_user_id uuid,
    reception_video_opt_out boolean NOT NULL DEFAULT false);
  CREATE FUNCTION public.can_view_student(student_id uuid, user_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $f$ SELECT false $f$;
  GRANT EXECUTE ON FUNCTION public.can_view_student(uuid, uuid) TO authenticated;
  CREATE TABLE public.teachers (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), full_name text NOT NULL, user_id uuid, is_active boolean NOT NULL DEFAULT true);
  CREATE TABLE public.teaching_assistants (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), full_name text NOT NULL, user_id uuid, is_active boolean NOT NULL DEFAULT true);
  CREATE TABLE public.classes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, curriculum text,
    default_teacher_id uuid REFERENCES public.teachers(id));
  CREATE TYPE public.session_status AS ENUM ('Scheduled', 'Held', 'Canceled');
  CREATE TABLE public.sessions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), class_id uuid NOT NULL REFERENCES public.classes(id),
    date date NOT NULL, start_time time NOT NULL DEFAULT '17:30', end_time time NOT NULL DEFAULT '19:00',
    status public.session_status NOT NULL DEFAULT 'Scheduled', teacher_id uuid REFERENCES public.teachers(id));
  CREATE TABLE public.session_participants (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), session_id uuid NOT NULL REFERENCES public.sessions(id),
    participant_type text NOT NULL, teacher_id uuid, teaching_assistant_id uuid REFERENCES public.teaching_assistants(id));
  CREATE TABLE public.class_teaching_assistants (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), class_id uuid NOT NULL REFERENCES public.classes(id),
    teaching_assistant_id uuid NOT NULL REFERENCES public.teaching_assistants(id));
  CREATE TABLE public.enrollments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), student_id uuid, class_id uuid,
    start_date date NOT NULL, end_date date, allowed_days integer[]);
  CREATE FUNCTION public.student_enrolled_on(p_student uuid, p_class uuid, p_date date) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $f$ SELECT true $f$;
  CREATE FUNCTION public.is_teacher_of_class(user_id uuid, class_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $f$
    SELECT EXISTS (SELECT 1 FROM public.classes c JOIN public.teachers t ON t.id = c.default_teacher_id
                    WHERE c.id = $2 AND t.user_id = $1)
        OR EXISTS (SELECT 1 FROM public.class_teaching_assistants ca JOIN public.teaching_assistants a ON a.id = ca.teaching_assistant_id
                    WHERE ca.class_id = $2 AND a.user_id = $1) $f$;
  GRANT EXECUTE ON FUNCTION public.is_teacher_of_class(uuid, uuid) TO authenticated;
  CREATE TABLE public.pause_windows (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), student_id uuid NOT NULL, class_id uuid NOT NULL,
    from_date date NOT NULL, to_date date NOT NULL);
  CREATE TABLE public.homeworks (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), class_id uuid NOT NULL, title text NOT NULL,
    body text, due_date date, submission_type text NOT NULL DEFAULT 'standard');
  CREATE TABLE public.homework_submissions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), homework_id uuid NOT NULL REFERENCES public.homeworks(id),
    student_id uuid NOT NULL, status text NOT NULL DEFAULT 'pending', grade text, submitted_at timestamptz);
  CREATE TABLE public.lesson_report_drafts (
    session_id uuid PRIMARY KEY REFERENCES public.sessions(id) ON DELETE CASCADE,
    class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
    status text NOT NULL DEFAULT 'building' CHECK (status IN ('building', 'ready', 'failed')),
    run integer NOT NULL DEFAULT 1,
    body jsonb
  );
  CREATE TABLE public.lesson_reports (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), session_id uuid NOT NULL UNIQUE REFERENCES public.sessions(id),
    class_id uuid NOT NULL, class_part jsonb NOT NULL DEFAULT '{}', staff_part jsonb NOT NULL DEFAULT '{}', photo_ids uuid[] NOT NULL DEFAULT '{}',
    review_homework_id uuid, approved_by uuid NOT NULL, approved_at timestamptz NOT NULL DEFAULT now());
  CREATE TABLE public.lesson_report_students (report_id uuid NOT NULL REFERENCES public.lesson_reports(id) ON DELETE CASCADE,
    student_id uuid NOT NULL REFERENCES public.students(id), part jsonb NOT NULL, PRIMARY KEY (report_id, student_id));
  CREATE TABLE public.lesson_review_quizzes (homework_id uuid PRIMARY KEY REFERENCES public.homeworks(id),
    report_id uuid NOT NULL UNIQUE REFERENCES public.lesson_reports(id), questions jsonb NOT NULL, points int NOT NULL DEFAULT 10);
  CREATE TABLE public.lesson_report_photos (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), session_id uuid NOT NULL, storage_path text NOT NULL);
  CREATE TABLE public.student_work (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), student_id uuid, storage_path text,
    is_teamwork boolean NOT NULL DEFAULT false, member_student_ids uuid[] NOT NULL DEFAULT '{}');
  CREATE FUNCTION public._lesson_report_family_clean(p jsonb) RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$ SELECT p $$;
  CREATE TABLE public.class_highlights (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), class_id uuid NOT NULL REFERENCES public.classes(id),
    session_id uuid REFERENCES public.sessions(id), storage_path text NOT NULL, title text, caption_vi text, caption_en text,
    student_ids uuid[] NOT NULL DEFAULT '{}', duration_seconds integer, status text NOT NULL DEFAULT 'pending',
    show_until date, created_at timestamptz NOT NULL DEFAULT now());
  CREATE TABLE public.lesson_monitor_child_consents (student_id uuid PRIMARY KEY REFERENCES public.students(id),
    status text NOT NULL CHECK (status IN ('granted', 'withdrawn')));
  CREATE TABLE public.class_deck_state (class_id uuid PRIMARY KEY REFERENCES public.classes(id), deck_id text, slide_index int,
    interests jsonb NOT NULL DEFAULT '{}', updated_at timestamptz NOT NULL DEFAULT now(), updated_by uuid);
  CREATE TABLE public.notifications (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL,
    type text NOT NULL, title text NOT NULL, message text, is_read boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(), metadata jsonb);
  CREATE TABLE public.class_recordings (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    class_id uuid NOT NULL REFERENCES public.classes(id),
    session_id uuid REFERENCES public.sessions(id),
    armed_session_id uuid NOT NULL,
    purpose text NOT NULL DEFAULT 'lesson',
    status text NOT NULL DEFAULT 'uploading',
    started_at timestamptz,
    ended_at timestamptz,
    pre_start_ms bigint NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE TABLE public.class_recording_tracks (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    recording_id uuid NOT NULL REFERENCES public.class_recordings(id) ON DELETE CASCADE,
    track text NOT NULL,
    import_state text,
    source jsonb NOT NULL DEFAULT '{}'::jsonb
  );
  CREATE TABLE public.lark_raw_uploads (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    recording_id uuid NOT NULL REFERENCES public.class_recordings(id) ON DELETE CASCADE,
    transmitter integer NOT NULL,
    uploaded_by uuid NOT NULL,
    duration_ms bigint NOT NULL DEFAULT 3600000,
    source jsonb NOT NULL DEFAULT '{}'::jsonb,
    layout jsonb NOT NULL DEFAULT '{}'::jsonb,
    state text NOT NULL DEFAULT 'uploading',
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    uploaded_at timestamptz
  );
  CREATE TABLE public.lesson_monitor_reports (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    recording_id uuid NOT NULL UNIQUE REFERENCES public.class_recordings(id) ON DELETE CASCADE
  );
  CREATE TABLE public.lesson_monitor_voice_groups (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    report_id uuid NOT NULL REFERENCES public.lesson_monitor_reports(id) ON DELETE CASCADE,
    answer text
  );
  GRANT SELECT ON ALL TABLES IN SCHEMA public TO authenticated;
  GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
`;

const ADMIN = "11111111-1111-1111-1111-111111111111";
const U_VIC = "22222222-2222-2222-2222-222222222222";
const U_TA = "44444444-4444-4444-4444-444444444444";
const U_OTHER = "33333333-3333-3333-3333-333333333333";
const U_FAMILY = "55555555-5555-5555-5555-555555555555";

const db = new PGlite();
await db.exec(PRELUDE);
await db.exec(`INSERT INTO public.user_roles VALUES ('${ADMIN}', 'admin'), ('${U_VIC}', 'teacher'), ('${U_TA}', 'teacher'), ('${U_OTHER}', 'teacher'), ('${U_FAMILY}', 'student')`);
for (const f of [ZALO, PUSH, SIGNUP, BOT, PACKS]) await db.exec(readFileSync(f, "utf8"));

const MINE = readFileSync(MINE_FILE, "utf8");
{
  let a = null, b = null;
  try { await db.exec(MINE); } catch (e) { a = e.message; }
  try { await db.exec(MINE); } catch (e) { b = e.message; }
  ok("installs cleanly", a === null, a ?? "");
  ok("installs cleanly a second time", b === null, b ?? "");
}

const q = async (s, p) => (await db.query(s, p)).rows;
const one = async (s, p) => (await q(s, p))[0];
async function as(uid, fn, role = "authenticated") {
  await db.exec("BEGIN");
  await db.query(`SELECT set_config('test.uid', $1, true)`, [uid ?? ""]);
  if (role) await db.exec(`SET LOCAL ROLE ${role}`);
  try { const out = await fn(); await db.exec("COMMIT"); return out; } catch (e) { await db.exec("ROLLBACK"); throw e; }
}
const tryAs = async (uid, s, p, role) => { try { await as(uid, () => db.query(s, p), role); return null; } catch (e) { return e.message; } };
const rowsAs = async (uid, s, p, role) => (await as(uid, () => db.query(s, p), role)).rows;
const svc1 = async (s, p) => (await rowsAs(null, s, p, "service_role"))[0];

const today = (await one(`SELECT (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date::text d`)).d;
const oldDate = (await one(`SELECT ((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - 20)::text d`)).d;

const [{ id: T_VIC }] = await q(`INSERT INTO public.teachers (full_name, user_id) VALUES ('Victor', $1) RETURNING id`, [U_VIC]);
const [{ id: A_TA }] = await q(`INSERT INTO public.teaching_assistants (full_name, user_id) VALUES ('Thu', $1) RETURNING id`, [U_TA]);
const [{ id: VENUS }] = await q(`INSERT INTO public.classes (name, default_teacher_id) VALUES ('Venus', $1) RETURNING id`, [T_VIC]);
await q(`INSERT INTO public.class_teaching_assistants (class_id, teaching_assistant_id) VALUES ($1, $2)`, [VENUS, A_TA]);

const [{ id: S_TODAY }] = await q(`INSERT INTO public.sessions (class_id, date, start_time, end_time) VALUES ($1, $2, '17:30', '19:00') RETURNING id`, [VENUS, today]);
const [{ id: S_OLD }] = await q(`INSERT INTO public.sessions (class_id, date, start_time, end_time) VALUES ($1, $2, '17:30', '19:00') RETURNING id`, [VENUS, oldDate]);

// Connect bot 1 and link Victor's Zalo (leave TA unlinked)
await q(`UPDATE public.zalo_bots SET token = '1234567890:token', secret = 'secret-0123456789', display_name = 'Bot HEC', connected_at = now() WHERE id = 1`);
const card = (await rowsAs(U_VIC, `SELECT public.lesson_pack_zalo_card() j`))[0].j;
await svc1(`SELECT public.lesson_pack_zalo_message(1::smallint, 'chat-vic', 'Victor Zalo', $1) j`, [card.code]);

console.log("\n1. classroom recording upload trigger");
const [{ id: REC1 }] = await q(
  `INSERT INTO public.class_recordings (class_id, session_id, armed_session_id, status, started_at, ended_at)
   VALUES ($1, $2, $2, 'uploading', now() - interval '85 minutes', now()) RETURNING id`,
  [VENUS, S_TODAY],
);
await q(`UPDATE public.class_recordings SET status = 'complete' WHERE id = $1`, [REC1]);
{
  const rows = await q(`SELECT user_id, kind, state, (detail ->> 'minutes')::int AS mins FROM public.zalo_teacher_alerts WHERE session_id = $1 ORDER BY user_id`, [S_TODAY]);
  eq("queues waiting for linked teacher and no_zalo for unlinked TA", rows.map((r) => [r.user_id, r.kind, r.state]), [
    [U_VIC, "recording_uploaded", "waiting"],
    [U_TA, "recording_uploaded", "no_zalo"],
  ]);
  ok("records lesson duration in minutes", rows[0].mins >= 84 && rows[0].mins <= 86, String(rows[0].mins));
  // Make due now and claim
  await q(`UPDATE public.zalo_teacher_alerts SET next_try_at = now() - interval '1 second' WHERE session_id = $1 AND kind = 'recording_uploaded'`, [S_TODAY]);
  const jobs = (await svc1(`SELECT public.zalo_teacher_alerts_claim(10) j`)).j;
  eq("claims 1 recording_uploaded job for Victor", jobs.map((j) => [j.kind, j.chat_id, j.class_name, j.recording_complete]), [
    ["recording_uploaded", "chat-vic", "Venus", true],
  ]);
  await svc1(`SELECT public.zalo_teacher_alerts_done($1, 'ok', NULL)`, [jobs[0].id]);
  eq("marks recording_uploaded as sent", (await one(`SELECT state FROM public.zalo_teacher_alerts WHERE id = $1`, [jobs[0].id])).state, "sent");
}

console.log("\n2. Lark mic uploads coalesce, ignore students-mic, and never double-alert");
{
  // BOYA automatic students' mic should NOT create a lark_uploaded alert
  await q(
    `INSERT INTO public.lark_raw_uploads (recording_id, transmitter, uploaded_by, source, state)
     VALUES ($1, 4, $2, '{"files":[{"name":"students-mic-20261214.wav"}]}'::jsonb, 'uploaded')`,
    [REC1, U_VIC],
  );
  eq("students-mic-* does not trigger lark_uploaded alert", (await q(`SELECT 1 FROM public.zalo_teacher_alerts WHERE kind = 'lark_uploaded'`)).length, 0);

  // Plug in real transmitters 1, 2, 3 in quick succession -> should coalesce into ONE waiting alert!
  for (const tx of [1, 2, 3]) {
    await q(
      `INSERT INTO public.lark_raw_uploads (recording_id, transmitter, uploaded_by, source, state)
       VALUES ($1, $2, $3, $4::jsonb, 'uploading')`,
      [REC1, tx, U_VIC, JSON.stringify({ files: [{ name: `REC_00${tx}.wav` }] })],
    );
    await q(`UPDATE public.lark_raw_uploads SET state = 'uploaded', uploaded_at = now() WHERE recording_id = $1 AND transmitter = $2`, [REC1, tx]);
  }
  const vicLark = await q(`SELECT id, state, detail -> 'mics' AS mics FROM public.zalo_teacher_alerts WHERE user_id = $1 AND kind = 'lark_uploaded'`, [U_VIC]);
  eq("transmitters 1, 2, 3 coalesce into ONE waiting alert", vicLark.length, 1);
  eq("coalesced alert lists all three mics sorted", vicLark[0].mics, ["1", "2", "3"]);

  // Claim and send batch 1
  await q(`UPDATE public.zalo_teacher_alerts SET next_try_at = now() - interval '1 second' WHERE id = $1`, [vicLark[0].id]);
  const jobs1 = (await svc1(`SELECT public.zalo_teacher_alerts_claim(10) j`)).j;
  eq("claim returns all_mics and has_students_mic accurately", [jobs1[0].kind, jobs1[0].all_mics, jobs1[0].has_students_mic, jobs1[0].detail.mics], [
    "lark_uploaded", ["1", "2", "3"], true, ["1", "2", "3"],
  ]);
  await svc1(`SELECT public.zalo_teacher_alerts_done($1, 'ok', NULL)`, [jobs1[0].id]);

  // When the Oracle VM later converts raw uploads 1, 2, 3 into class_recording_tracks -> NO duplicate alert!
  for (const tx of [1, 2, 3]) {
    await q(
      `INSERT INTO public.class_recording_tracks (recording_id, track, import_state, source)
       VALUES ($1, $2, 'complete', $3::jsonb)`,
      [REC1, `mic${tx}`, JSON.stringify({ files: [{ name: `REC_00${tx}.wav` }] })],
    );
  }
  eq("VM completing FLAC tracks after raw upload creates zero duplicate alerts", (await q(`SELECT 1 FROM public.zalo_teacher_alerts WHERE user_id = $1 AND kind = 'lark_uploaded'`, [U_VIC])).length, 1);

  // Later, teacher uploads a missed transmitter 5 -> triggers ONE new alert!
  await q(
    `INSERT INTO public.lark_raw_uploads (recording_id, transmitter, uploaded_by, source, state)
     VALUES ($1, 5, $2, '{"files":[{"name":"REC_005.wav"}]}'::jsonb, 'uploaded')`,
    [REC1, U_VIC],
  );
  const vicLark2 = await q(`SELECT id, state, detail -> 'mics' AS mics FROM public.zalo_teacher_alerts WHERE user_id = $1 AND kind = 'lark_uploaded' ORDER BY created_at`, [U_VIC]);
  eq("late transmitter 5 queues a second alert", vicLark2.length, 2);
  eq("second alert names just transmitter 5 while all_mics holds 1,2,3,5", vicLark2[1].mics, ["5"]);
  await q(`UPDATE public.zalo_teacher_alerts SET next_try_at = now() - interval '1 second' WHERE id = $1`, [vicLark2[1].id]);
  const jobs2 = (await svc1(`SELECT public.zalo_teacher_alerts_claim(10) j`)).j;
  eq("second claim carries full server mic list [1,2,3,5]", jobs2[0].all_mics, ["1", "2", "3", "5"]);
  await svc1(`SELECT public.zalo_teacher_alerts_done($1, 'ok', NULL)`, [jobs2[0].id]);
}

console.log("\n3. lesson report ready trigger (with voice questions + rebuild + approved skip)");
{
  const [{ id: MR1 }] = await q(`INSERT INTO public.lesson_monitor_reports (recording_id) VALUES ($1) RETURNING id`, [REC1]);
  await q(`INSERT INTO public.lesson_monitor_voice_groups (report_id, answer) VALUES ($1, NULL), ($1, NULL), ($1, 'named')`, [MR1]);

  // Building does NOT alert
  await q(`INSERT INTO public.lesson_report_drafts (session_id, class_id, status, run, body) VALUES ($1, $2, 'building', 1, '{}'::jsonb)`, [S_TODAY, VENUS]);
  eq("draft in 'building' state queues nothing", (await q(`SELECT 1 FROM public.zalo_teacher_alerts WHERE kind = 'report_ready'`)).length, 0);

  // Transition to ready alerts with title and unanswered voice question count
  await q(`UPDATE public.lesson_report_drafts SET status = 'ready', body = '{"lesson":{"title":"Animal Homes"}}'::jsonb WHERE session_id = $1`, [S_TODAY]);
  const repJobs = (await svc1(`SELECT public.zalo_teacher_alerts_claim(10) j`)).j;
  eq("report_ready claimed with title and 2 unanswered voice questions", [repJobs.length, repJobs[0].kind, repJobs[0].detail.lesson_title, repJobs[0].detail.rebuild, repJobs[0].voice_questions], [
    1, "report_ready", "Animal Homes", false, 2,
  ]);
  await svc1(`SELECT public.zalo_teacher_alerts_done($1, 'ok', NULL)`, [repJobs[0].id]);

  // Rebuild (run=2) while still unapproved sends an updated notice
  await q(`UPDATE public.lesson_report_drafts SET status = 'ready', run = 2 WHERE session_id = $1`, [S_TODAY]);
  const repJobs2 = (await svc1(`SELECT public.zalo_teacher_alerts_claim(10) j`)).j;
  eq("rebuild (run 2) queues an updated report_ready alert", [repJobs2.length, repJobs2[0].detail.rebuild], [1, true]);
  await svc1(`SELECT public.zalo_teacher_alerts_done($1, 'ok', NULL)`, [repJobs2[0].id]);

  // Once approved, further draft changes do NOT notify
  await q(`INSERT INTO public.lesson_reports (session_id, class_id, approved_by) VALUES ($1, $2, $3)`, [S_TODAY, VENUS, U_VIC]);
  await q(`UPDATE public.lesson_report_drafts SET status = 'ready', run = 3 WHERE session_id = $1`, [S_TODAY]);
  eq("approved report suppresses new report_ready alerts", (await svc1(`SELECT public.zalo_teacher_alerts_claim(10) j`)).j.length, 0);

  // Old lesson (>7 days ago) does NOT notify
  await q(`INSERT INTO public.lesson_report_drafts (session_id, class_id, status, run, body) VALUES ($1, $2, 'ready', 1, '{"lesson":{"title":"Old"}}'::jsonb)`, [S_OLD, VENUS]);
  eq("lesson older than 7 days queues nothing", (await q(`SELECT 1 FROM public.zalo_teacher_alerts WHERE session_id = $1`, [S_OLD])).length, 0);
}

console.log("\n4. RLS, teacher_zalo toggle, retry and gone");
{
  refused("anon cannot read zalo_teacher_alerts", await tryAs(null, `SELECT * FROM public.zalo_teacher_alerts`, [], "anon"), /permission denied/);
  eq("a family reads zero rows", (await rowsAs(U_FAMILY, `SELECT * FROM public.zalo_teacher_alerts`)).length, 0);
  eq("another teacher reads zero rows", (await rowsAs(U_OTHER, `SELECT * FROM public.zalo_teacher_alerts`)).length, 0);
  ok("Victor reads his own alert rows", (await rowsAs(U_VIC, `SELECT * FROM public.zalo_teacher_alerts`)).length >= 3);
  ok("admin reads all rows including TA no_zalo rows", (await rowsAs(ADMIN, `SELECT * FROM public.zalo_teacher_alerts`)).length > (await rowsAs(U_VIC, `SELECT * FROM public.zalo_teacher_alerts`)).length);
  refused("authenticated cannot call zalo_teacher_alerts_claim", await tryAs(U_VIC, `SELECT public.zalo_teacher_alerts_claim(5)`), /permission denied/);
  refused("authenticated cannot call zalo_teacher_alerts_done", await tryAs(U_VIC, `SELECT public.zalo_teacher_alerts_done(gen_random_uuid(), 'ok', NULL)`), /permission denied/);

  // teacher_zalo=false suppresses new waiting alerts
  const [{ id: S_OFF }] = await q(`INSERT INTO public.sessions (class_id, date, start_time, end_time) VALUES ($1, $2, '19:30', '21:00') RETURNING id`, [VENUS, today]);
  await q(`UPDATE public.lesson_pack_settings SET teacher_zalo = false WHERE id = 1`);
  await q(`INSERT INTO public.lesson_report_drafts (session_id, class_id, status, run) VALUES ($1, $2, 'ready', 1)`, [S_OFF, VENUS]);
  eq("with teacher_zalo=false, alerts stay no_zalo", (await q(`SELECT DISTINCT state FROM public.zalo_teacher_alerts WHERE session_id = $1`, [S_OFF])).map((r) => r.state), ["no_zalo"]);
  await q(`UPDATE public.lesson_pack_settings SET teacher_zalo = true WHERE id = 1`);

  // Retry and gone handling
  const [{ id: S_RETRY }] = await q(`INSERT INTO public.sessions (class_id, date, start_time, end_time) VALUES ($1, $2, '20:00', '21:30') RETURNING id`, [VENUS, today]);
  await q(`INSERT INTO public.lesson_report_drafts (session_id, class_id, status, run) VALUES ($1, $2, 'ready', 1)`, [S_RETRY, VENUS]);
  const rj = (await svc1(`SELECT public.zalo_teacher_alerts_claim(10) j`)).j;
  await svc1(`SELECT public.zalo_teacher_alerts_done($1, 'retry', 'Network hiccup')`, [rj[0].id]);
  const afterRetry = await one(`SELECT state, tries, next_try_at > now() AS later, last_error FROM public.zalo_teacher_alerts WHERE id = $1`, [rj[0].id]);
  eq("retry returns row to waiting with backoff", afterRetry, { state: "waiting", tries: 1, later: true, last_error: "Network hiccup" });
  await q(`UPDATE public.zalo_teacher_alerts SET next_try_at = now() - interval '1 second' WHERE id = $1`, [rj[0].id]);
  const rj2 = (await svc1(`SELECT public.zalo_teacher_alerts_claim(10) j`)).j;
  await svc1(`SELECT public.zalo_teacher_alerts_done($1, 'gone', 'Teacher blocked bot')`, [rj2[0].id]);
  eq("gone marks alert failed and blocks chat", [
    (await one(`SELECT state FROM public.zalo_teacher_alerts WHERE id = $1`, [rj2[0].id])).state,
    (await one(`SELECT blocked_at IS NOT NULL AS b FROM public.zalo_bot_chats WHERE chat_id = 'chat-vic'`)).b,
  ], ["failed", true]);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
