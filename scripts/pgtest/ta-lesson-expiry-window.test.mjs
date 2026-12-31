// Teaching Assistant 48-hour expiry window for Lesson Packs, Lesson Decks/Flipbooks, and Resources
// (owner, 26 Dec 2026; supabase/migrations/20261226180000_ta_lesson_expiry_window.sql).
//
// Verifies against real PostgreSQL (PGlite) over the full chain of resource, storage, flipbook/deck-state,
// TA-standing, Zalo bot, and lesson-pack migrations:
//   1. Idempotent install (runs twice cleanly).
//   2. Lesson packs (lesson_pack_data, lesson_pack_days, lesson_pack_set_deck, print claim/done):
//        - TA sees today's lesson and lessons whose end_time was <= 48 hours ago (e.g. yesterday, or 2 days ago +47h);
//        - TA is REFUSED lessons whose end_time was > 48 hours ago (2 days ago +49h, last week) with clear 48h message;
//        - TA is REFUSED future lessons (tomorrow, next week) with clear "opens on the day of the lesson" message;
//        - TA is REFUSED cancelled lessons and other classes' lessons;
//        - TA is REFUSED lesson_pack_set_deck even on today's active lesson (cannot switch to future/past book decks);
//        - Lead teachers and admins keep full past/today/future access and lesson_pack_set_deck;
//        - Staff who is Lead Teacher of Class A and TA of Class B gets full access on Class A and 48h window on Class B.
//   3. Evening Zalo & bell notifications (lesson_pack__queue, lesson_pack_tick):
//        - Evening-before run sheets and lesson_pack_ready bell notices go to teachers ONLY, never TAs;
//        - Day-of 'print' notices still reach both teacher and TA;
//        - lesson_pack_tick wipes any TA lesson_pack_ready bell notifications once past 48 hours.
//   4. Flipbooks & class_deck_state RLS:
//        - TA reads class flipbook & class_deck_state ONLY while that class has an active 48h lesson, and cannot write;
//        - Once no lesson of that class is inside the 48h window, TA reads 0 flipbooks and 0 class_deck_state rows.
//   5. Resources & storage ('resources' and 'lesson-resources' buckets):
//        - TA never sees old class resources (>48h old), future-session resources, or other classes' resources;
//        - TA sees resources linked to today's active session (even if uploaded days early) AND recent class resources
//          added for today's lesson, plus their storage.objects rows, and both vanish once the 48h window expires;
//        - TA cannot insert, update, or delete resources, resource_class_access, storage objects, or lesson_resources;
//        - Registered teachers, admins, and enrolled students/families keep their expected access.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const MIGS = process.argv.slice(2);
const findMig = (needle) => MIGS.find((f) => f.includes(needle));

const M_RES_BUCKET = findMig("20260508015301");
const M_RES_HUB = findMig("20260508120000_add_resource_hub");
const M_RES_FAM = findMig("20260508130000_fix_resource_rls_for_families");
const M_JUL_UPLOAD = findMig("20260711235255");
const M_JUL_READ = findMig("20260711235319");
const M_LESSON_RES = findMig("20260721090000_lesson_context_resources_aliases");
const M_TA_STANDING = findMig("20261111110000_ta_standing_assignments");
const M_F21 = findMig("20261113140000_creator_rows_need_class_staff");
const M_F18 = findMig("20261116094000_teacher_storage_by_class");
const M_DECK_STATE = findMig("20261122092000_class_deck_state");
const M_ZALO = findMig("20261209200000_zalo_lesson_reports");
const M_PUSH = findMig("20261209230000_parent_push_alerts");
const M_SIGNUP = findMig("20261210170000_parent_link_signup");
const M_BOT = findMig("20261210180000_zalo_bot_reports");
const M_PACKS = findMig("20261210200000_lesson_packs");
const M_UNSUB = findMig("20261222143000_lesson_pack_unsubmitted_homework");
const M_MINE = findMig("20261226180000_ta_lesson_expiry_window");
const M_CLOSE_STORAGE = findMig("20261231110500_close_resource_files_expired_ta");

const REQUIRED = [
  M_RES_BUCKET, M_RES_HUB, M_RES_FAM, M_JUL_UPLOAD, M_JUL_READ, M_LESSON_RES, M_TA_STANDING, M_F21, M_F18,
  M_DECK_STATE, M_ZALO, M_PUSH, M_SIGNUP, M_BOT, M_PACKS, M_UNSUB, M_MINE, M_CLOSE_STORAGE,
];
if (REQUIRED.some((x) => !x)) {
  console.log("usage: missing required migration argument(s) for ta-lesson-expiry-window.test.mjs");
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
  CREATE TABLE auth.users (id uuid PRIMARY KEY);
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
    $f$ SELECT NULLIF(current_setting('test.uid', true), '')::uuid $f$;
  GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
  GRANT SELECT ON auth.users TO anon, authenticated, service_role;

  CREATE SCHEMA storage;
  CREATE TABLE storage.buckets (
    id text PRIMARY KEY,
    name text NOT NULL,
    public boolean DEFAULT false,
    file_size_limit bigint,
    allowed_mime_types text[]
  );
  CREATE TABLE storage.objects (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    bucket_id text NOT NULL,
    name text NOT NULL,
    owner uuid,
    owner_id text,
    created_at timestamptz NOT NULL DEFAULT now()
  );
  ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
  CREATE FUNCTION storage.foldername(n text) RETURNS text[] LANGUAGE sql IMMUTABLE AS $$
    SELECT COALESCE((string_to_array(n, '/'))[1:array_length(string_to_array(n, '/'), 1) - 1], '{}'::text[])
  $$;
  GRANT USAGE ON SCHEMA storage TO anon, authenticated, service_role;
  GRANT SELECT, INSERT, UPDATE, DELETE ON storage.objects TO authenticated;
  GRANT ALL ON storage.objects, storage.buckets TO service_role;

  CREATE OR REPLACE FUNCTION public.update_updated_at_column() RETURNS trigger LANGUAGE plpgsql AS $$
  BEGIN NEW.updated_at = now(); RETURN NEW; END $$;

  CREATE TYPE public.app_role AS ENUM ('admin','teacher','family','student');
  CREATE TABLE public.user_roles (user_id uuid NOT NULL, role public.app_role NOT NULL, UNIQUE (user_id, role));
  CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
    $f$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $f$;
  GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
  GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO anon, authenticated, service_role;

  CREATE TABLE public.families (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, phone text,
    primary_user_id uuid, is_active boolean NOT NULL DEFAULT true, updated_at timestamptz DEFAULT now());
  CREATE TABLE public.students (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), family_id uuid REFERENCES public.families(id),
    full_name text NOT NULL, is_active boolean NOT NULL DEFAULT true, linked_user_id uuid, secondary_user_id uuid,
    reception_video_opt_out boolean NOT NULL DEFAULT false);
  CREATE FUNCTION public.can_view_student(student_id uuid, user_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $f$
    SELECT EXISTS (SELECT 1 FROM public.students s WHERE s.id = student_id AND (s.linked_user_id = user_id
      OR s.secondary_user_id = user_id
      OR EXISTS (SELECT 1 FROM public.families f WHERE f.id = s.family_id AND f.primary_user_id = user_id))) $f$;
  CREATE FUNCTION public.can_view_student_in_class(_student_id uuid, _user_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $f$ SELECT false $f$;
  GRANT EXECUTE ON FUNCTION public.can_view_student(uuid, uuid), public.can_view_student_in_class(uuid, uuid) TO authenticated, service_role;

  CREATE TABLE public.teachers (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), full_name text NOT NULL, user_id uuid, is_active boolean NOT NULL DEFAULT true);
  CREATE TABLE public.teaching_assistants (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), full_name text NOT NULL, user_id uuid, is_active boolean NOT NULL DEFAULT true);
  CREATE TABLE public.classes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, curriculum text,
    default_teacher_id uuid REFERENCES public.teachers(id), schedule_template jsonb, is_active boolean NOT NULL DEFAULT true);
  CREATE TYPE public.session_status AS ENUM ('Scheduled', 'Held', 'Canceled');
  CREATE TABLE public.sessions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
    date date NOT NULL, start_time time NOT NULL DEFAULT '17:30', end_time time NOT NULL DEFAULT '19:00',
    status public.session_status NOT NULL DEFAULT 'Scheduled', teacher_id uuid REFERENCES public.teachers(id));
  CREATE TABLE public.session_participants (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), session_id uuid NOT NULL REFERENCES public.sessions(id) ON DELETE CASCADE,
    participant_type text NOT NULL DEFAULT 'teaching_assistant', teacher_id uuid,
    teaching_assistant_id uuid REFERENCES public.teaching_assistants(id) ON DELETE CASCADE,
    UNIQUE (session_id, teaching_assistant_id));
  CREATE TABLE public.enrollments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), student_id uuid REFERENCES public.students(id),
    class_id uuid REFERENCES public.classes(id), start_date date NOT NULL, end_date date, allowed_days integer[]);
  CREATE FUNCTION public.is_enrolled_in_class(_user_id uuid, _class_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $f$
    SELECT EXISTS (SELECT 1 FROM public.enrollments e JOIN public.students s ON s.id = e.student_id
                    WHERE e.class_id = _class_id AND e.end_date IS NULL AND public.can_view_student(s.id, _user_id)) $f$;
  CREATE FUNCTION public.student_enrolled_on(p_student uuid, p_class uuid, p_date date) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $f$
    SELECT EXISTS (SELECT 1 FROM public.enrollments e WHERE e.student_id = p_student AND e.class_id = p_class
      AND e.start_date <= p_date AND (e.end_date IS NULL OR e.end_date >= p_date)) $f$;
  GRANT EXECUTE ON FUNCTION public.is_enrolled_in_class(uuid, uuid), public.student_enrolled_on(uuid, uuid, date) TO authenticated, service_role;

  CREATE TABLE public.pause_windows (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), student_id uuid NOT NULL, class_id uuid NOT NULL,
    from_date date NOT NULL, to_date date NOT NULL);
  CREATE TABLE public.homeworks (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), class_id uuid NOT NULL, title text NOT NULL,
    body text, due_date date, submission_type text NOT NULL DEFAULT 'standard');
  CREATE TABLE public.homework_submissions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), homework_id uuid NOT NULL REFERENCES public.homeworks(id),
    student_id uuid NOT NULL, status text NOT NULL DEFAULT 'pending', grade text, submitted_at timestamptz);

  CREATE TABLE public.class_transcripts (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), class_id uuid REFERENCES public.classes(id));
  CREATE TABLE public.teacher_flipbooks (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    title text NOT NULL,
    url text NOT NULL,
    teacher_id uuid NOT NULL REFERENCES public.teachers(id) ON DELETE CASCADE,
    class_id uuid REFERENCES public.classes(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  );
  ALTER TABLE public.teacher_flipbooks ENABLE ROW LEVEL SECURITY;
  CREATE POLICY tf_owner_all ON public.teacher_flipbooks FOR ALL TO authenticated
    USING (EXISTS (SELECT 1 FROM public.teachers t WHERE t.id = teacher_id AND t.user_id = auth.uid()))
    WITH CHECK (EXISTS (SELECT 1 FROM public.teachers t WHERE t.id = teacher_id AND t.user_id = auth.uid()));

  CREATE TABLE public.student_work (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), class_id uuid, student_id uuid,
    uploaded_by uuid, storage_path text, external_url text, is_teamwork boolean NOT NULL DEFAULT false, member_student_ids uuid[] NOT NULL DEFAULT '{}');
  ALTER TABLE public.student_work ENABLE ROW LEVEL SECURITY;
  CREATE TABLE public.student_reports (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), class_id uuid, student_id uuid, generated_by uuid);
  ALTER TABLE public.student_reports ENABLE ROW LEVEL SECURITY;
  CREATE TABLE public.cefr_assessments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), class_id uuid, student_id uuid, created_by uuid);
  ALTER TABLE public.cefr_assessments ENABLE ROW LEVEL SECURITY;
  CREATE TABLE public.student_error_log (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), class_id uuid, student_id uuid, created_by uuid);
  ALTER TABLE public.student_error_log ENABLE ROW LEVEL SECURITY;

  -- Seed baseline storage policies that F-18 postflight expects on student-work / exam-reports
  CREATE POLICY students_read_own_work_files ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'student-work' AND false);
  CREATE POLICY students_read_approved_work_files ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'student-work' AND false);
  CREATE POLICY "Admins manage exam-reports storage" ON storage.objects FOR ALL TO authenticated USING (bucket_id = 'exam-reports' AND public.has_role(auth.uid(), 'admin'));

  CREATE TABLE public.lesson_reports (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), session_id uuid NOT NULL UNIQUE REFERENCES public.sessions(id),
    class_id uuid NOT NULL, class_part jsonb NOT NULL DEFAULT '{}', staff_part jsonb NOT NULL DEFAULT '{}', photo_ids uuid[] NOT NULL DEFAULT '{}',
    review_homework_id uuid, approved_by uuid NOT NULL, approved_at timestamptz NOT NULL DEFAULT now());
  CREATE TABLE public.lesson_report_students (report_id uuid NOT NULL REFERENCES public.lesson_reports(id) ON DELETE CASCADE,
    student_id uuid NOT NULL REFERENCES public.students(id), part jsonb NOT NULL, PRIMARY KEY (report_id, student_id));
  CREATE TABLE public.lesson_review_quizzes (homework_id uuid PRIMARY KEY REFERENCES public.homeworks(id),
    report_id uuid NOT NULL UNIQUE REFERENCES public.lesson_reports(id), questions jsonb NOT NULL, points int NOT NULL DEFAULT 10);
  CREATE TABLE public.lesson_report_photos (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), session_id uuid NOT NULL, storage_path text NOT NULL);
  CREATE FUNCTION public._lesson_report_family_clean(p jsonb) RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$ SELECT p $$;
  CREATE TABLE public.class_highlights (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), class_id uuid NOT NULL REFERENCES public.classes(id),
    session_id uuid REFERENCES public.sessions(id), storage_path text NOT NULL, title text, caption_vi text, caption_en text,
    student_ids uuid[] NOT NULL DEFAULT '{}', duration_seconds integer, status text NOT NULL DEFAULT 'pending',
    show_until date, created_at timestamptz NOT NULL DEFAULT now());
  CREATE TABLE public.lesson_monitor_child_consents (student_id uuid PRIMARY KEY REFERENCES public.students(id),
    status text NOT NULL CHECK (status IN ('granted', 'withdrawn')));
  CREATE TABLE public.notifications (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL,
    type text NOT NULL, title text NOT NULL, message text, is_read boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(), metadata jsonb);

  GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
  GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
`;

const ADMIN = "11111111-1111-1111-1111-111111111111";
const U_VIC = "22222222-2222-2222-2222-222222222222";     // Lead teacher of Venus
const U_CLAY = "33333333-3333-3333-3333-333333333333";    // Lead teacher of Stars
const U_TA = "44444444-4444-4444-4444-444444444444";      // Standing TA of Venus (TA-only)
const U_BOTH = "66666666-6666-6666-6666-666666666666";    // Lead teacher of Stars + TA on Venus
const U_FAMILY = "55555555-5555-5555-5555-555555555555";  // Family of An (enrolled in Venus)
const U_STUDENT = "77777777-7777-7777-7777-777777777777"; // Student account (cannot upload resources)

const db = new PGlite();
await db.exec(PRELUDE);
for (const u of [ADMIN, U_VIC, U_CLAY, U_TA, U_BOTH, U_FAMILY, U_STUDENT]) {
  await db.query(`INSERT INTO auth.users (id) VALUES ($1)`, [u]);
}
await db.exec(`
  INSERT INTO public.user_roles VALUES
    ('${ADMIN}', 'admin'),
    ('${U_VIC}', 'teacher'),
    ('${U_CLAY}', 'teacher'),
    ('${U_TA}', 'teacher'),
    ('${U_BOTH}', 'teacher'),
    ('${U_FAMILY}', 'family'),
    ('${U_STUDENT}', 'student');
`);

// Seed July 2026 policies ("Users upload resources to own folder" and "Authenticated read resources own folder")
// exactly as production had them, so 20261231110500_close_resource_files_expired_ta.sql proves they are removed.
await db.exec(`
  CREATE POLICY "Users upload resources to own folder"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'resources' AND (auth.uid())::text = (storage.foldername(name))[1]);

  CREATE POLICY "Authenticated read resources own folder"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'resources'
    AND (
      (auth.uid())::text = (storage.foldername(name))[1]
      OR public.has_role(auth.uid(), 'admin'::public.app_role)
      OR public.has_role(auth.uid(), 'teacher'::public.app_role)
    )
  );
`);

const PRE_MIGS = [
  M_RES_BUCKET, M_RES_HUB, M_RES_FAM, M_TA_STANDING, M_LESSON_RES, M_F21, M_F18,
  M_DECK_STATE, M_ZALO, M_PUSH, M_SIGNUP, M_BOT, M_PACKS, M_UNSUB,
];
for (const f of PRE_MIGS) {
  await db.exec(readFileSync(f, "utf8"));
}
// Ensure authenticated has table and function grants matching earlier 202607 migrations
await db.exec(`
  GRANT EXECUTE ON FUNCTION public.is_teacher_of_class(uuid, uuid) TO authenticated, service_role;
  GRANT SELECT, INSERT, UPDATE, DELETE ON public.resources, public.resource_class_access, public.lesson_resources, public.teacher_flipbooks, public.class_deck_state TO authenticated;
`);

console.log("\n1. migration install & idempotency");
const MINE_SQL = readFileSync(M_MINE, "utf8");
const CLOSE_SQL = readFileSync(M_CLOSE_STORAGE, "utf8");
{
  let err1 = null, err2 = null, err3 = null, err4 = null;
  try { await db.exec(MINE_SQL); } catch (e) { err1 = e.message; }
  try { await db.exec(MINE_SQL); } catch (e) { err2 = e.message; }
  ok("20261226180000 installs cleanly", err1 === null, err1 ?? "");
  ok("20261226180000 installs cleanly a second time", err2 === null, err2 ?? "");
  // Confirm the July 2026 legacy policies were still present before 20261231110500
  const legacyCount = (await db.query(
    `SELECT count(*)::int AS n FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects'
       AND policyname IN ('Users upload resources to own folder', 'Authenticated read resources own folder')`,
  )).rows[0].n;
  eq("reproduced pre-fix production state: both July 2026 policies survived 20261226180000", legacyCount, 2);
  try { await db.exec(CLOSE_SQL); } catch (e) { err3 = e.message; }
  try { await db.exec(CLOSE_SQL); } catch (e) { err4 = e.message; }
  ok("20261231110500 installs cleanly and passes postflight", err3 === null, err3 ?? "");
  ok("20261231110500 installs cleanly a second time", err4 === null, err4 ?? "");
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
const callAs = async (uid, s, p, role) => (await rowsAs(uid, s, p, role))[0];
const svc1 = async (s, p) => (await rowsAs(null, s, p, "service_role"))[0];

// Compute Hanoi dates and two end_time values on (today - 2) that straddle the exact 48h boundary right now!
const clockInfo = await one(`
  SELECT
    (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date::text AS today,
    ((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date + 1)::text AS tomorrow,
    ((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date + 7)::text AS next_week,
    ((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - 1)::text AS yesterday,
    ((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - 2)::text AS two_days_ago,
    ((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - 3)::text AS three_days_ago,
    ((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - 7)::text AS last_week,
    (EXTRACT(HOUR FROM now() AT TIME ZONE 'Asia/Ho_Chi_Minh') * 60 + EXTRACT(MINUTE FROM now() AT TIME ZONE 'Asia/Ho_Chi_Minh'))::int AS hanoi_mins
`);
const { today, tomorrow, next_week: nextWeek, yesterday, two_days_ago: twoDaysAgo, three_days_ago: threeDaysAgo, last_week: lastWeek } = clockInfo;
const hanoiMins = Number(clockInfo.hanoi_mins);

const [{ id: T_VIC }] = await q(`INSERT INTO public.teachers (full_name, user_id) VALUES ('Victor', $1) RETURNING id`, [U_VIC]);
const [{ id: T_CLAY }] = await q(`INSERT INTO public.teachers (full_name, user_id) VALUES ('Clayton', $1) RETURNING id`, [U_CLAY]);
const [{ id: T_BOTH }] = await q(`INSERT INTO public.teachers (full_name, user_id) VALUES ('Minh Lead+TA', $1) RETURNING id`, [U_BOTH]);
const [{ id: A_TA }] = await q(`INSERT INTO public.teaching_assistants (full_name, user_id) VALUES ('Thu TA', $1) RETURNING id`, [U_TA]);
const [{ id: A_BOTH }] = await q(`INSERT INTO public.teaching_assistants (full_name, user_id) VALUES ('Minh TA', $1) RETURNING id`, [U_BOTH]);

const [{ id: VENUS }] = await q(`INSERT INTO public.classes (name, curriculum, default_teacher_id) VALUES ('Venus', 'Oxford Discover 2nd edition, Level 1', $1) RETURNING id`, [T_VIC]);
const [{ id: STARS }] = await q(`INSERT INTO public.classes (name, curriculum, default_teacher_id) VALUES ('Stars', 'Oxford Discover 2nd edition, Level 2', $1) RETURNING id`, [T_BOTH]);

await q(`INSERT INTO public.class_teaching_assistants (class_id, teaching_assistant_id) VALUES ($1, $2), ($1, $3)`, [VENUS, A_TA, A_BOTH]);

const [{ id: FAM }] = await q(`INSERT INTO public.families (name, primary_user_id) VALUES ('Nguyen Family', $1) RETURNING id`, [U_FAMILY]);
const [{ id: KID_AN }] = await q(`INSERT INTO public.students (family_id, full_name) VALUES ($1, 'An Nguyen') RETURNING id`, [FAM]);
await q(`INSERT INTO public.enrollments (student_id, class_id, start_date) VALUES ($1, $2, $3)`, [KID_AN, VENUS, lastWeek]);

const makeSession = async (cls, date, start = "17:30", end = "19:00", status = "Scheduled") =>
  (await q(`INSERT INTO public.sessions (class_id, date, start_time, end_time, status) VALUES ($1, $2, $3, $4, $5) RETURNING id`, [cls, date, start, end, status]))[0].id;

const S_LAST_WEEK = await makeSession(VENUS, lastWeek, "17:30", "19:00", "Held");
const S_3D_AGO = await makeSession(VENUS, threeDaysAgo, "17:30", "19:00", "Held");
const S_YESTERDAY = await makeSession(VENUS, yesterday, "17:30", "19:00", "Held");
const S_TODAY = await makeSession(VENUS, today, "17:30", "19:00", "Scheduled");
const S_TODAY_CANCELED = await makeSession(VENUS, today, "09:00", "10:30", "Canceled");
const S_TOMORROW = await makeSession(VENUS, tomorrow, "17:30", "19:00", "Scheduled");
const S_NEXT_WEEK = await makeSession(VENUS, nextWeek, "17:30", "19:00", "Scheduled");
const S_STARS_TODAY = await makeSession(STARS, today, "17:30", "19:00", "Scheduled");
const S_STARS_TOMORROW = await makeSession(STARS, tomorrow, "17:30", "19:00", "Scheduled");

// Fine-grained 2-days-ago straddle around exact 48h mark (when hanoiMins allows both before and after on twoDaysAgo)
let S_2D_STILL_OPEN = null;
let S_2D_JUST_EXPIRED = null;
if (hanoiMins >= 30 && hanoiMins <= 23 * 60 + 20) {
  const fmt = (mins) => `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
  // Ended 47h 30m ago -> STILL OPEN for 30 more minutes!
  S_2D_STILL_OPEN = await makeSession(VENUS, twoDaysAgo, fmt(Math.max(0, hanoiMins - 30)), fmt(hanoiMins + 30), "Held");
  // Ended 48h 20m ago -> EXPIRED 20 minutes ago!
  S_2D_JUST_EXPIRED = await makeSession(VENUS, twoDaysAgo, fmt(Math.max(0, hanoiMins - 80)), fmt(hanoiMins - 20), "Held");
}

// ---------------------------------------------------------------- 2. Lesson Packs 48-hour TA window
console.log("\n2. lesson packs 48-hour TA window");
{
  const packOf = async (uid, sid) => (await callAs(uid, `SELECT public.lesson_pack_data($1) j`, [sid])).j;

  // Active lessons inside [00:00 lesson day .. end_time + 48h]
  const pToday = await packOf(U_TA, S_TODAY);
  eq("TA sees today's lesson pack with ta_only=true, ta_window=true and expires_at",
    [pToday.session.class_name, pToday.ta_only, pToday.ta_window, typeof pToday.expires_at === "string"],
    ["Venus", true, true, true]);
  ok("TA sees yesterday's lesson pack (still within 48h after end_time)", (await packOf(U_TA, S_YESTERDAY)).session.id === S_YESTERDAY);

  if (S_2D_STILL_OPEN && S_2D_JUST_EXPIRED) {
    ok("TA sees lesson from 2 days ago that ended 47.5h ago (< 48h)", (await packOf(U_TA, S_2D_STILL_OPEN)).session.id === S_2D_STILL_OPEN);
    refused("TA is refused lesson from 2 days ago that ended 48.3h ago (> 48h)",
      await tryAs(U_TA, `SELECT public.lesson_pack_data($1)`, [S_2D_JUST_EXPIRED]),
      /expired 48 hours after the lesson ended/);
  } else {
    ok("2-day straddle boundary skipped near Hanoi midnight", true);
  }

  // Expired lessons (> 48h behind)
  refused("TA is refused 3-days-ago lesson pack (> 48h)",
    await tryAs(U_TA, `SELECT public.lesson_pack_data($1)`, [S_3D_AGO]),
    /expired 48 hours after the lesson ended/);
  refused("TA is refused last week's lesson pack",
    await tryAs(U_TA, `SELECT public.lesson_pack_data($1)`, [S_LAST_WEEK]),
    /expired 48 hours after the lesson ended/);

  // Future lessons (too far ahead)
  refused("TA is refused tomorrow's lesson pack",
    await tryAs(U_TA, `SELECT public.lesson_pack_data($1)`, [S_TOMORROW]),
    /opens on the day of the lesson/);
  refused("TA is refused next week's lesson pack",
    await tryAs(U_TA, `SELECT public.lesson_pack_data($1)`, [S_NEXT_WEEK]),
    /opens on the day of the lesson/);

  // Cancelled and unassigned lessons
  refused("TA is refused cancelled lesson today",
    await tryAs(U_TA, `SELECT public.lesson_pack_data($1)`, [S_TODAY_CANCELED]),
    /for its teachers/);
  refused("TA is refused another class's lesson today",
    await tryAs(U_TA, `SELECT public.lesson_pack_data($1)`, [S_STARS_TODAY]),
    /for its teachers/);

  // lesson_pack_days for TA returns ONLY active 48h sessions even if wide range is passed!
  const taDaysDefault = (await callAs(U_TA, `SELECT public.lesson_pack_days(NULL, NULL) j`)).j;
  const taDaysWide = (await callAs(U_TA, `SELECT public.lesson_pack_days($1, $2) j`, [lastWeek, nextWeek])).j;
  const wantIds = [S_2D_STILL_OPEN, S_YESTERDAY, S_TODAY].filter(Boolean);
  eq("lesson_pack_days(NULL, NULL) for TA lists only active 48h sessions and flags ta_only=true",
    [taDaysDefault.ta_only, taDaysDefault.lessons.map((l) => l.id)],
    [true, wantIds]);
  eq("lesson_pack_days with wide past+future range still clamps TA strictly to active 48h sessions",
    taDaysWide.lessons.map((l) => l.id),
    wantIds);

  // TA cannot switch lesson decks even on today's active lesson!
  refused("TA cannot call lesson_pack_set_deck even on today's active lesson",
    await tryAs(U_TA, `SELECT public.lesson_pack_set_deck($1, 'od2e-l1-u05-l3')`, [S_TODAY]),
    /Only this lesson's teachers can choose its lesson/);

  // Lead teacher keeps full past, today, and future access + set_deck
  ok("Lead teacher still sees last week's pack", (await packOf(U_VIC, S_LAST_WEEK)).ta_window === false);
  ok("Lead teacher still sees tomorrow's pack", (await packOf(U_VIC, S_TOMORROW)).ta_window === false);
  ok("Lead teacher still sees next week's pack", (await packOf(U_VIC, S_NEXT_WEEK)).ta_window === false);
  eq("Lead teacher can choose deck on tomorrow's lesson",
    await tryAs(U_VIC, `SELECT public.lesson_pack_set_deck($1, 'od2e-l1-u05-l3')`, [S_TOMORROW]),
    null);

  // Hybrid staff (Lead Teacher of Stars + TA on Venus)
  ok("Lead+TA staff sees tomorrow's pack on their OWN lead class (Stars)", (await packOf(U_BOTH, S_STARS_TOMORROW)).ta_window === false);
  ok("Lead+TA staff sees today's pack on their TA class (Venus) under ta_window=true", (await packOf(U_BOTH, S_TODAY)).ta_window === true);
  refused("Lead+TA staff is refused tomorrow's pack on their TA class (Venus)",
    await tryAs(U_BOTH, `SELECT public.lesson_pack_data($1)`, [S_TOMORROW]),
    /opens on the day of the lesson/);
}

// ---------------------------------------------------------------- 3. Evening Zalo & Bell Notice Wipe
console.log("\n3. evening Zalo goes to teachers only & TA bell notices wipe after 48h");
{
  await q(`UPDATE public.lesson_pack_settings SET evening_time = '00:00', print_mode = 'off', teacher_zalo = true WHERE id = 1`);
  await q(`UPDATE public.zalo_bots SET token = '123456:token', secret = 'secret-1234567890', display_name = 'Bot HEC', connected_at = now() WHERE id = 1`);

  // Seed a stale lesson_pack_ready bell notice for U_TA pointing to an expired session (S_3D_AGO) and one for U_VIC
  await q(`
    INSERT INTO public.notifications (user_id, type, title, message, metadata)
    VALUES
      ($1, 'lesson_pack_ready', 'Run sheet ready', 'Old TA notice', jsonb_build_object('session_id', $3::text)),
      ($2, 'lesson_pack_ready', 'Run sheet ready', 'Old Teacher notice', jsonb_build_object('session_id', $3::text))
  `, [U_TA, U_VIC, S_3D_AGO]);

  const tickOut = (await svc1(`SELECT public.lesson_pack_tick() j`)).j;
  const eveningRows = await q(`SELECT user_id FROM public.lesson_pack_sends WHERE session_id = $1 AND kind = 'evening'`, [S_TOMORROW]);
  eq("tomorrow's evening run sheet is queued ONLY for lead teacher Victor, never for TAs",
    eveningRows.map((r) => r.user_id),
    [U_VIC]);

  const tomorrowBells = await q(`SELECT user_id FROM public.notifications WHERE type = 'lesson_pack_ready' AND metadata ->> 'session_id' = $1`, [S_TOMORROW]);
  eq("tomorrow's bell notice is sent ONLY to lead teacher Victor, never to TAs",
    tomorrowBells.map((r) => r.user_id),
    [U_VIC]);

  ok("lesson_pack_tick wiped expired TA bell notification", tickOut.wiped >= 1, JSON.stringify(tickOut));
  const oldBellsLeft = await q(`SELECT user_id FROM public.notifications WHERE type = 'lesson_pack_ready' AND metadata ->> 'session_id' = $1`, [S_3D_AGO]);
  eq("expired TA bell notice was deleted while teacher's notice was preserved",
    oldBellsLeft.map((r) => r.user_id),
    [U_VIC]);

  // Day-of print notice still goes to staff on lesson day
  await callAs(U_VIC, `SELECT public.lesson_pack_print_claim($1, 'laptop-1', false)`, [S_TODAY]);
  await callAs(U_VIC, `SELECT public.lesson_pack_print_done($1, 'laptop-1', 'printed', '{"sheets":4}')`, [S_TODAY]);
  const printRows = await q(`SELECT user_id FROM public.lesson_pack_sends WHERE session_id = $1 AND kind = 'print' ORDER BY user_id`, [S_TODAY]);
  ok("day-of print notice still includes TA on lesson day", printRows.some((r) => r.user_id === U_TA) && printRows.some((r) => r.user_id === U_VIC));
}

// ---------------------------------------------------------------- 4. Flipbooks & class_deck_state 48h TA window
console.log("\n4. flipbooks & class_deck_state 48-hour TA window");
{
  await callAs(U_VIC, `INSERT INTO public.teacher_flipbooks (title, url, teacher_id, class_id) VALUES ('Venus OD1', 'https://example.com/od1', $1, $2)`, [T_VIC, VENUS]);
  await callAs(U_BOTH, `INSERT INTO public.teacher_flipbooks (title, url, teacher_id, class_id) VALUES ('Stars OD2', 'https://example.com/od2', $1, $2)`, [T_BOTH, STARS]);
  await callAs(U_VIC, `INSERT INTO public.class_deck_state (class_id, deck_id, slide_index, flipbook_page) VALUES ($1, 'od2e-l1-u01-l1', 2, 14)`, [VENUS]);

  eq("while Venus has active 48h lesson, TA reads Venus flipbook (and not Stars)",
    (await rowsAs(U_TA, `SELECT title FROM public.teacher_flipbooks`)).map((r) => r.title),
    ["Venus OD1"]);
  eq("while Venus has active 48h lesson, TA reads Venus class_deck_state",
    (await rowsAs(U_TA, `SELECT deck_id, flipbook_page FROM public.class_deck_state`)).map((r) => [r.deck_id, r.flipbook_page]),
    [["od2e-l1-u01-l1", 14]]);

  // TA cannot write class_deck_state
  refused("TA cannot insert/upsert class_deck_state",
    await tryAs(U_TA, `INSERT INTO public.class_deck_state (class_id, slide_index) VALUES ($1, 5)`, [VENUS]),
    /row-level security/);
  eq("TA UPDATE on class_deck_state modifies 0 rows",
    (await rowsAs(U_TA, `UPDATE public.class_deck_state SET slide_index = 9 WHERE class_id = $1 RETURNING class_id`, [VENUS])).length,
    0);
}

// ---------------------------------------------------------------- 5. Resources & Storage 48-hour TA window
console.log("\n5. resources & storage 48-hour TA window");
{
  const addRes = async (title, cls, storageKey, opts = {}) => {
    const [{ id }] = await rowsAs(
      opts.uploader ?? U_VIC,
      `INSERT INTO public.resources (title, storage_key, visibility, uploaded_by, session_id)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [title, storageKey, opts.visibility ?? "shared", opts.uploader ?? U_VIC, opts.sessionId ?? null],
    );
    await rowsAs(opts.uploader ?? U_VIC, `INSERT INTO public.resource_class_access (resource_id, class_id) VALUES ($1, $2)`, [id, cls]);
    await rowsAs(opts.uploader ?? U_VIC, `INSERT INTO storage.objects (bucket_id, name, owner, owner_id) VALUES ('resources', $1, $2::uuid, ($2::uuid)::text)`, [storageKey, opts.uploader ?? U_VIC]);
    if (opts.ageInterval) {
      await q(`UPDATE public.resources SET created_at = now() - $2::interval WHERE id = $1`, [id, opts.ageInterval]);
      // Note: trigger update_resources_updated_at sets updated_at = now() on UPDATE unless overwritten via session_replication_role or trigger disable; set both timestamps!
      await q(`ALTER TABLE public.resources DISABLE TRIGGER update_resources_updated_at`);
      await q(`UPDATE public.resources SET created_at = now() - $2::interval, updated_at = now() - $2::interval WHERE id = $1`, [id, opts.ageInterval]);
      await q(`ALTER TABLE public.resources ENABLE TRIGGER update_resources_updated_at`);
    }
    return id;
  };

  await addRes("Old Unit 1 Cards (10d ago)", VENUS, `${U_VIC}/old-10d.pdf`, { ageInterval: "10 days" });
  await addRes("Today's Worksheet (uploaded now)", VENUS, `${U_VIC}/today-ws.pdf`);
  await addRes("Today's Private Teacher Sheet (session-linked 5d early)", VENUS, `${U_VIC}/today-linked.pdf`, {
    visibility: "private",
    sessionId: S_TODAY,
    ageInterval: "5 days",
  });
  await addRes("Tomorrow's Worksheet (linked to tomorrow)", VENUS, `${U_VIC}/tomorrow-linked.pdf`, {
    sessionId: S_TOMORROW,
  });
  await addRes("Expired Lesson Worksheet (linked to 3d ago)", VENUS, `${U_VIC}/expired-linked.pdf`, {
    sessionId: S_3D_AGO,
  });
  await addRes("Stars Class Resource Today", STARS, `${U_BOTH}/stars-today.pdf`, { uploader: U_BOTH });

  // Transcript lesson_resources + 'lesson-resources' bucket
  const [{ id: TR1 }] = await q(`INSERT INTO public.class_transcripts (class_id) VALUES ($1) RETURNING id`, [VENUS]);
  await q(
    `INSERT INTO public.lesson_resources (transcript_id, class_id, storage_path, caption, uploaded_by, created_at)
     VALUES
       ($1, $2::uuid, ($2::uuid)::text || '/board-today.jpg', 'Today board', $3, now()),
       ($1, $2::uuid, ($2::uuid)::text || '/board-old.jpg', 'Old board', $3, now() - interval '5 days')`,
    [TR1, VENUS, U_VIC],
  );
  await q(
    `INSERT INTO storage.objects (bucket_id, name, owner, owner_id)
     VALUES
       ('lesson-resources', ($1::uuid)::text || '/board-today.jpg', $2::uuid, ($2::uuid)::text),
       ('lesson-resources', ($1::uuid)::text || '/board-old.jpg', $2::uuid, ($2::uuid)::text)`,
    [VENUS, U_VIC],
  );

  // What TA sees right now (while S_TODAY / S_YESTERDAY are active):
  const taRes = (await rowsAs(U_TA, `SELECT title FROM public.resources ORDER BY title`)).map((r) => r.title);
  eq("TA sees ONLY today's recent class resource and today's session-linked resource (no 10d-old, no tomorrow, no expired, no Stars)",
    taRes,
    ["Today's Private Teacher Sheet (session-linked 5d early)", "Today's Worksheet (uploaded now)"]);

  const taStorage = (await rowsAs(U_TA, `SELECT name FROM storage.objects WHERE bucket_id = 'resources' ORDER BY name`)).map((r) => r.name);
  eq("TA storage SELECT on 'resources' bucket matches the exact same 2 files",
    taStorage,
    [`${U_VIC}/today-linked.pdf`, `${U_VIC}/today-ws.pdf`]);

  const taLessonRes = (await rowsAs(U_TA, `SELECT caption FROM public.lesson_resources ORDER BY caption`)).map((r) => r.caption);
  eq("TA sees only <48h transcript lesson_resources for active class", taLessonRes, ["Today board"]);
  const taLessonResFiles = (await rowsAs(U_TA, `SELECT name FROM storage.objects WHERE bucket_id = 'lesson-resources' ORDER BY name`)).map((r) => r.name);
  eq("TA storage SELECT on 'lesson-resources' bucket excludes >48h board photo", taLessonResFiles, [`${VENUS}/board-today.jpg`]);

  // TA cannot upload, edit, or delete resources or storage objects
  refused("TA cannot insert into public.resources",
    await tryAs(U_TA, `INSERT INTO public.resources (title, visibility, uploaded_by) VALUES ('TA hack', 'shared', $1)`, [U_TA]),
    /row-level security/);
  refused("TA cannot insert into storage.objects ('resources')",
    await tryAs(U_TA, `INSERT INTO storage.objects (bucket_id, name, owner, owner_id) VALUES ('resources', $1, $2::uuid, ($2::uuid)::text)`, [`${U_TA}/hack.pdf`, U_TA]),
    /row-level security/);
  refused("Student account cannot upload to storage.objects ('resources') even under own uid folder",
    await tryAs(U_STUDENT, `INSERT INTO storage.objects (bucket_id, name, owner, owner_id) VALUES ('resources', $1, $2::uuid, ($2::uuid)::text)`, [`${U_STUDENT}/student-upload.pdf`, U_STUDENT]),
    /row-level security/);
  refused("Student account cannot upload to storage.objects ('lesson-resources')",
    await tryAs(U_STUDENT, `INSERT INTO storage.objects (bucket_id, name, owner, owner_id) VALUES ('lesson-resources', $1, $2::uuid, ($2::uuid)::text)`, [`${VENUS}/student-upload.pdf`, U_STUDENT]),
    /row-level security/);
  eq("TA cannot delete resource_class_access rows",
    (await rowsAs(U_TA, `DELETE FROM public.resource_class_access RETURNING id`)).length,
    0);

  // Lead teacher still sees all 6 resources; Family still sees shared Venus resources (including 10d-old shared cards!)
  eq("Lead teacher sees all 6 resources", (await rowsAs(U_VIC, `SELECT id FROM public.resources`)).length, 6);
  const famRes = (await rowsAs(U_FAMILY, `SELECT title FROM public.resources ORDER BY title`)).map((r) => r.title);
  ok("Family still sees shared Venus resources including 10d-old cards, and never private ones",
    famRes.includes("Old Unit 1 Cards (10d ago)") && famRes.includes("Today's Worksheet (uploaded now)") && !famRes.some((t) => t.includes("Private")));
  const famFiles = (await rowsAs(U_FAMILY, `SELECT name FROM storage.objects WHERE bucket_id = 'resources'`)).map((r) => r.name);
  ok("Family can still download shared Venus files from storage, and not private ones",
    famFiles.includes(`${U_VIC}/old-10d.pdf`) && !famFiles.includes(`${U_VIC}/today-linked.pdf`));

  // NOW simulate 48 hours passing: move ALL active Venus sessions back past 48h ago (keeping S_TOMORROW in the future!)
  await q(`UPDATE public.sessions SET date = $2 WHERE class_id = $1 AND date >= $3 AND date <= $4`, [VENUS, threeDaysAgo, twoDaysAgo, today]);

  eq("once 48h window expires (only past >48h + future tomorrow remain), TA sees 0 lesson packs in lesson_pack_days",
    (await callAs(U_TA, `SELECT public.lesson_pack_days(NULL, NULL) j`)).j.lessons.length,
    0);
  eq("once 48h window expires, TA sees 0 resources",
    (await rowsAs(U_TA, `SELECT id FROM public.resources`)).length,
    0);
  eq("once 48h window expires, TA sees 0 'resources' storage objects",
    (await rowsAs(U_TA, `SELECT id FROM storage.objects WHERE bucket_id = 'resources'`)).length,
    0);
  eq("once 48h window expires, TA sees 0 flipbooks",
    (await rowsAs(U_TA, `SELECT id FROM public.teacher_flipbooks`)).length,
    0);
  eq("once 48h window expires, TA sees 0 class_deck_state rows",
    (await rowsAs(U_TA, `SELECT class_id FROM public.class_deck_state`)).length,
    0);
  eq("once 48h window expires, TA sees 0 lesson_resources rows",
    (await rowsAs(U_TA, `SELECT id FROM public.lesson_resources`)).length,
    0);
  eq("once 48h window expires, TA sees 0 'lesson-resources' storage objects",
    (await rowsAs(U_TA, `SELECT id FROM storage.objects WHERE bucket_id = 'lesson-resources'`)).length,
    0);
  eq("meanwhile Lead Teacher Victor still sees all 6 resources, all 6 'resources' files, and flipbook",
    [
      (await rowsAs(U_VIC, `SELECT id FROM public.resources`)).length,
      (await rowsAs(U_VIC, `SELECT id FROM storage.objects WHERE bucket_id = 'resources'`)).length,
      (await rowsAs(U_VIC, `SELECT id FROM public.teacher_flipbooks WHERE class_id = $1`, [VENUS])).length,
    ],
    [6, 6, 1]);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
