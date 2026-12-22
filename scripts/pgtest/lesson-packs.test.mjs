// Lesson packs (owner, 10 Dec 2026): supabase/migrations/20261210200000_lesson_packs.sql, on top of the Zalo Bot
// (20261210180000) and what it needs.
//
// Holds:
//   - it installs, and a second time; anon and a family read none of its tables and call none of its functions;
//   - who may see a lesson's pack: an admin, the class's own teacher and assistant; another class's teacher never;
//     an account an admin lets print for every class, on the lesson's own day only, and it cannot choose the lesson;
//   - the facts: the children enrolled ON THE DAY and not on a break, "new" within 14 days, the ones on a break;
//     the lesson before this one: none / report not approved / no quiz / the quiz with its answers, who did it in the
//     app, at most three things to go back to;
//   - which lesson comes next: a deck opened INSIDE a lesson's time is noted as taught there, one opened at home is
//     not (it is "preparing" for the next lesson); the teacher's own choice is kept and can be cleared;
//   - printing: one laptop takes a lesson, another is refused for 10 minutes; printed tells the teachers once;
//     skipped tells nobody; failed can be taken again; a printed lesson is taken again only with Print now (force);
//   - the timer: tomorrow's lessons from the evening hour, today's when still an hour away, each teacher once, with a
//     bell notice; a started lesson with nothing printed is "missed" and its teachers are told, never while printing
//     is off; a waiting message for a finished lesson is dropped;
//   - a teacher's Zalo: no card without a bot; an 8-digit code that is not a child's; sending it connects the chat
//     and wakes the messages that waited; a child's code and chatter are left to the parents' function; stop
//     disconnects; the queue hands the edge function the chat and the lesson's facts; sent, retry, failed, gone;
//   - admin: the settings' guards and the accounts that print for every class.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const MIGS = process.argv.slice(2);
const ZALO = MIGS.find((f) => f.includes("zalo_lesson_reports"));
const PUSH = MIGS.find((f) => f.includes("parent_push_alerts"));
const SIGNUP = MIGS.find((f) => f.includes("parent_link_signup"));
const BOT = MIGS.find((f) => f.includes("zalo_bot_reports"));
const MINE_FILE = MIGS.find((f) => f.endsWith("20261210200000_lesson_packs.sql") || (f.includes("lesson_packs") && !f.includes("unsubmitted")));
const UNSUB_HW_FILE = MIGS.find((f) => f.includes("lesson_pack_unsubmitted_homework"));
if (!ZALO || !PUSH || !SIGNUP || !BOT || !MINE_FILE) {
  console.log("usage: lesson-packs.test.mjs <zalo_lesson_reports.sql> <parent_push_alerts.sql> <parent_link_signup.sql> <zalo_bot_reports.sql> <lesson_packs.sql>");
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
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $f$
    SELECT EXISTS (SELECT 1 FROM public.students s WHERE s.id = student_id AND (s.linked_user_id = user_id
      OR s.secondary_user_id = user_id
      OR EXISTS (SELECT 1 FROM public.families f WHERE f.id = s.family_id AND f.primary_user_id = user_id))) $f$;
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
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $f$
    SELECT EXISTS (SELECT 1 FROM public.enrollments e WHERE e.student_id = p_student AND e.class_id = p_class
      AND e.start_date <= p_date AND (e.end_date IS NULL OR e.end_date >= p_date)
      AND (e.allowed_days IS NULL OR cardinality(e.allowed_days) = 0 OR EXTRACT(DOW FROM p_date)::int = ANY (e.allowed_days))) $f$;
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
  CREATE TABLE public.lesson_reports (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), session_id uuid NOT NULL UNIQUE REFERENCES public.sessions(id),
    class_id uuid NOT NULL, class_part jsonb NOT NULL, staff_part jsonb NOT NULL DEFAULT '{}', photo_ids uuid[] NOT NULL DEFAULT '{}',
    review_homework_id uuid, approved_by uuid NOT NULL, approved_at timestamptz NOT NULL DEFAULT now());
  CREATE TABLE public.lesson_report_students (report_id uuid NOT NULL REFERENCES public.lesson_reports(id) ON DELETE CASCADE,
    student_id uuid NOT NULL REFERENCES public.students(id), part jsonb NOT NULL, PRIMARY KEY (report_id, student_id));
  CREATE TABLE public.lesson_review_quizzes (homework_id uuid PRIMARY KEY REFERENCES public.homeworks(id),
    report_id uuid NOT NULL UNIQUE REFERENCES public.lesson_reports(id), questions jsonb NOT NULL, points int NOT NULL DEFAULT 10);
  CREATE TABLE public.lesson_report_photos (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), session_id uuid NOT NULL, storage_path text NOT NULL);
  CREATE TABLE public.student_work (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), student_id uuid, storage_path text,
    is_teamwork boolean NOT NULL DEFAULT false, member_student_ids uuid[] NOT NULL DEFAULT '{}');
  CREATE FUNCTION public._lesson_report_family_clean(p jsonb) RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
    SELECT CASE WHEN jsonb_typeof(p) = 'object' THEN p - 'gaps' - 'name_moments' - 'name_moments_accepted' - 'sources'
      - 'students' - 'quiz' - 'model' - 'usage' - 'staff_part' - 'evidence' ELSE NULL END $$;
  CREATE TABLE public.class_highlights (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), class_id uuid NOT NULL REFERENCES public.classes(id),
    session_id uuid REFERENCES public.sessions(id), storage_path text NOT NULL, title text, caption_vi text, caption_en text,
    student_ids uuid[] NOT NULL DEFAULT '{}', duration_seconds integer, status text NOT NULL DEFAULT 'pending',
    show_until date, created_at timestamptz NOT NULL DEFAULT now());
  CREATE TABLE public.lesson_monitor_child_consents (student_id uuid PRIMARY KEY REFERENCES public.students(id),
    status text NOT NULL CHECK (status IN ('granted', 'withdrawn')));
  CREATE TABLE public.class_deck_state (class_id uuid PRIMARY KEY REFERENCES public.classes(id), deck_id text, slide_index int,
    interests jsonb NOT NULL DEFAULT '{}', updated_at timestamptz NOT NULL DEFAULT now(), updated_by uuid);
  CREATE TABLE public.notifications (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, journal_id uuid,
    type text NOT NULL, title text NOT NULL, message text, is_read boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(), metadata jsonb);
  GRANT SELECT ON ALL TABLES IN SCHEMA public TO authenticated;
  GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
`;
const ADMIN = "11111111-1111-1111-1111-111111111111";
const U_VIC = "22222222-2222-2222-2222-222222222222";   // teaches Venus
const U_CLAY = "33333333-3333-3333-3333-333333333333";  // teaches Stars
const U_TA = "44444444-4444-4444-4444-444444444444";    // Venus's assistant
const U_FAMILY = "55555555-5555-5555-5555-555555555555";

const db = new PGlite();
await db.exec(PRELUDE);
await db.exec(`INSERT INTO public.user_roles VALUES ('${ADMIN}', 'admin'), ('${U_VIC}', 'teacher'), ('${U_CLAY}', 'teacher'), ('${U_TA}', 'teacher'), ('${U_FAMILY}', 'student')`);
for (const f of [ZALO, PUSH, SIGNUP, BOT]) await db.exec(readFileSync(f, "utf8"));
const MINE = readFileSync(MINE_FILE, "utf8");
{
  let a = null, b = null;
  try { await db.exec(MINE); } catch (e) { a = e.message; }
  try { await db.exec(MINE); } catch (e) { b = e.message; }
  ok("installs", a === null, a ?? "");
  ok("installs a second time", b === null, b ?? "");
}

const q = async (s, p) => (await db.query(s, p)).rows;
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

const one = async (s) => (await q(s))[0];
const D = async (n) => (await one(`SELECT ((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date + (${n}))::text d`)).d;
const today = await D(0), tomorrow = await D(1), yesterday = await D(-1), lastWeek = await D(-7), twoWeeks = await D(-13), longAgo = await D(-200);
const hanoiMinutes = Number((await one(`SELECT (EXTRACT(HOUR FROM now() AT TIME ZONE 'Asia/Ho_Chi_Minh') * 60 + EXTRACT(MINUTE FROM now() AT TIME ZONE 'Asia/Ho_Chi_Minh'))::int m`)).m);

const [{ id: T_VIC }] = await q(`INSERT INTO public.teachers (full_name, user_id) VALUES (' VICTOR ', $1) RETURNING id`, [U_VIC]);
const [{ id: T_CLAY }] = await q(`INSERT INTO public.teachers (full_name, user_id) VALUES ('Clayton', $1) RETURNING id`, [U_CLAY]);
const [{ id: A_TA }] = await q(`INSERT INTO public.teaching_assistants (full_name, user_id) VALUES ('Thu', $1) RETURNING id`, [U_TA]);
const [{ id: VENUS }] = await q(`INSERT INTO public.classes (name, curriculum, default_teacher_id) VALUES ('Venus', 'Oxford Discover 2nd edition, Level 1', $1) RETURNING id`, [T_VIC]);
const [{ id: STARS }] = await q(`INSERT INTO public.classes (name, curriculum, default_teacher_id) VALUES ('Stars', 'Oxford phonics', $1) RETURNING id`, [T_CLAY]);
await q(`INSERT INTO public.class_teaching_assistants (class_id, teaching_assistant_id) VALUES ($1, $2)`, [VENUS, A_TA]);

const kid = async (name, cls, start, extra = {}) => {
  const [{ id }] = await q(`INSERT INTO public.students (full_name, is_active) VALUES ($1, $2) RETURNING id`, [name, extra.active ?? true]);
  await q(`INSERT INTO public.enrollments (student_id, class_id, start_date, end_date, allowed_days) VALUES ($1, $2, $3, $4, $5)`,
    [id, cls, start, extra.end ?? null, extra.days ?? null]);
  return id;
};
const AN = await kid("An Nguyen", VENUS, longAgo);
const BAO = await kid("Bao Tran", VENUS, longAgo);
const CHI = await kid("Chi Le", VENUS, twoWeeks);                    // joined 13 days ago: new
const DUNG = await kid("Dung Pham", VENUS, longAgo);                 // on a break today
await kid("Left Vo", VENUS, longAgo, { end: lastWeek });             // left last week
await kid("Gone Ha", VENUS, longAgo, { active: false });             // not active
const dowTomorrow = Number((await one(`SELECT EXTRACT(DOW FROM '${tomorrow}'::date)::int d`)).d);
await kid("Other Day", VENUS, longAgo, { days: [dowTomorrow] });     // comes on tomorrow's weekday only
await q(`INSERT INTO public.pause_windows (student_id, class_id, from_date, to_date) VALUES ($1, $2, $3, $4)`, [DUNG, VENUS, yesterday, tomorrow]);
await kid("Star One", STARS, longAgo);

const lesson = async (cls, date, start = "17:30", end = "19:00", status = "Scheduled") =>
  (await q(`INSERT INTO public.sessions (class_id, date, start_time, end_time, status, teacher_id) VALUES ($1, $2, $3, $4, $5, NULL) RETURNING id`, [cls, date, start, end, status]))[0].id;
const data = async (uid, s) => (await callAs(uid, `SELECT public.lesson_pack_data($1) j`, [s])).j;

// ---------------------------------------------------------------- nobody else
console.log("\n1. who may see a pack");
const S_OLD = await lesson(VENUS, lastWeek, "17:30", "19:00", "Held");
const S_TODAY = await lesson(VENUS, today, "00:00", "23:59:59");      // "started and not over" whenever the suite runs
const S_TOMORROW = await lesson(VENUS, tomorrow);
const S_STARS = await lesson(STARS, today, "00:00", "23:59:59");
const S_STARS_TOMORROW = await lesson(STARS, tomorrow);
{
  for (const t of ["lesson_packs", "lesson_pack_settings", "lesson_pack_printers", "lesson_pack_zalo"]) {
    refused(`a family cannot read ${t}`, await tryAs(U_FAMILY, `SELECT * FROM public.${t}`), /permission denied/);
    refused(`anon cannot read ${t}`, await tryAs(null, `SELECT * FROM public.${t}`, [], "anon"), /permission denied/);
  }
  eq("a teacher reads no rows of the messages queue", (await rowsAs(U_VIC, `SELECT * FROM public.lesson_pack_sends`)).length, 0);
  refused("anon cannot ask for a pack", await tryAs(null, `SELECT public.lesson_pack_data($1)`, [S_TODAY], "anon"), /permission denied/);
  refused("a family is refused a pack", await tryAs(U_FAMILY, `SELECT public.lesson_pack_data($1)`, [S_TODAY]), /for its teachers/);
  refused("another class's teacher is refused", await tryAs(U_CLAY, `SELECT public.lesson_pack_data($1)`, [S_TODAY]), /for its teachers/);
  for (const f of ["lesson_pack__data($1)", "lesson_pack__queue($1, 'evening')"]) {
    refused(`a teacher cannot call ${f.split("(")[0]}`, await tryAs(U_VIC, `SELECT public.${f}`, [S_TODAY]), /permission denied/);
  }
  refused("a teacher cannot run the timer", await tryAs(U_VIC, `SELECT public.lesson_pack_tick()`), /permission denied/);
  refused("a teacher cannot take the queue", await tryAs(U_VIC, `SELECT public.lesson_pack_claim_sends(5)`), /permission denied/);
  refused("a teacher cannot read the admin view", await tryAs(U_VIC, `SELECT public.lesson_pack_admin()`), /Admins only/);
  ok("the class's teacher sees it", (await data(U_VIC, S_TODAY)).session.class_name === "Venus");
  ok("the class's assistant sees it", (await data(U_TA, S_TODAY)).session.class_name === "Venus");
  ok("an admin sees it", (await data(ADMIN, S_STARS)).session.class_name === "Stars");

  refused("a teacher cannot let an account print for all", await tryAs(U_VIC, `SELECT public.lesson_pack_set_printer($1, true)`, [U_VIC]), /Admins only/);
  refused("a family's account can never print for all", await tryAs(ADMIN, `SELECT public.lesson_pack_set_printer($1, true)`, [U_FAMILY]), /teacher/);
  await callAs(ADMIN, `SELECT public.lesson_pack_set_printer($1, true)`, [U_VIC]);
  ok("the printing account sees another class's lesson today", (await data(U_VIC, S_STARS)).session.class_name === "Stars");
  refused("but not tomorrow's", await tryAs(U_VIC, `SELECT public.lesson_pack_data($1)`, [S_STARS_TOMORROW]), /for its teachers/);
  refused("and it cannot choose that class's lesson", await tryAs(U_VIC, `SELECT public.lesson_pack_set_deck($1, 'od2e-l1-u01-l1')`, [S_STARS]), /Only this lesson/);
  const days = (await callAs(U_VIC, `SELECT public.lesson_pack_days($1, $2) j`, [today, tomorrow])).j;
  eq("its list: both classes today, its own tomorrow", days.lessons.map((l) => `${l.class_name} ${l.date === today ? "today" : "tomorrow"}`).sort(), ["Stars today", "Venus today", "Venus tomorrow"]);
  ok("the list says it prints for all", days.prints_for_all === true && days.admin === false);
  await callAs(ADMIN, `SELECT public.lesson_pack_set_printer($1, false)`, [U_VIC]);
  refused("taken back: refused again", await tryAs(U_VIC, `SELECT public.lesson_pack_data($1)`, [S_STARS]), /for its teachers/);
  const clay = (await callAs(U_CLAY, `SELECT public.lesson_pack_days($1, $2) j`, [today, tomorrow])).j;
  eq("another teacher's list holds only their class", [...new Set(clay.lessons.map((l) => l.class_name))], ["Stars"]);
  eq("a cancelled lesson is not listed", (await (async () => {
    const c = await lesson(STARS, tomorrow, "10:00", "11:00", "Canceled");
    const j = (await callAs(U_CLAY, `SELECT public.lesson_pack_days($1, $2) j`, [tomorrow, tomorrow])).j;
    return j.lessons.some((l) => l.id === c);
  })()), false);
}

// ---------------------------------------------------------------- the facts
console.log("\n2. a lesson's facts");
{
  const d = await data(U_VIC, S_TODAY);
  eq("the children expected today", d.roster.map((k) => k.name), ["An Nguyen", "Bao Tran", "Chi Le"]);
  eq("new within 14 days", d.roster.filter((k) => k.new).map((k) => k.name), ["Chi Le"]);
  eq("on a break", d.away, ["Dung Pham"]);
  eq("the teacher's name is trimmed", d.session.teacher_name, "VICTOR");
  eq("its staff", d.staff, [{ name: "VICTOR", teacher: true }, { name: "Thu", teacher: false }]);
  const t = await data(U_VIC, S_TOMORROW);
  ok("tomorrow's weekday child is expected tomorrow", t.roster.some((k) => k.name === "Other Day") && !d.roster.some((k) => k.name === "Other Day"));

  eq("the lesson before has no approved report", [d.prev.why, d.prev.date], ["report_not_approved", lastWeek]);
  const first = await data(U_VIC, S_OLD);
  eq("the first lesson has none before it", first.prev, { why: "no_previous_lesson" });

  const gaps = [1, 2, 3, 4].map((n) => ({ issue: `Mistake ${n}`, kind: "grammar", who: "An", suggestion: `Fix ${n}`, evidence: [{ t: 1, quote: "x" }] }));
  const [{ id: R }] = await q(`INSERT INTO public.lesson_reports (session_id, class_id, class_part, staff_part, approved_by) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
    [S_OLD, VENUS, JSON.stringify({ lesson: { title: "Animal homes", summary: "We read about nests." }, taught: [{ topic: "nest" }], parents: { next_lesson: { en: "Dens", vi: "Hang" } } }), JSON.stringify({ gaps }), U_VIC]);
  let p = (await data(U_VIC, S_TODAY)).prev;
  eq("an approved report without a quiz", [p.why, p.quiz, p.lesson.title, p.next_lesson.en], ["no_quiz", null, "Animal homes", "Dens"]);
  eq("at most three things to go back to, no evidence", p.gaps, [1, 2, 3].map((n) => ({ issue: `Mistake ${n}`, kind: "grammar", suggestion: `Fix ${n}` })));

  const [{ id: HW }] = await q(`INSERT INTO public.homeworks (class_id, title, due_date, submission_type) VALUES ($1, 'Lesson review', $2, 'quiz') RETURNING id`, [VENUS, tomorrow]);
  const questions = [{ id: "q1", kind: "choice", prompt: "A bird lives in a ...", options: ["nest", "den"], answer: "nest", explain: "Birds build nests." }];
  await q(`INSERT INTO public.lesson_review_quizzes (homework_id, report_id, questions) VALUES ($1, $2, $3)`, [HW, R, JSON.stringify(questions)]);
  await q(`UPDATE public.lesson_reports SET review_homework_id = $1 WHERE id = $2`, [HW, R]);
  await q(`INSERT INTO public.homework_submissions (homework_id, student_id, status, grade, submitted_at) VALUES ($1, $2, 'graded', '1/1', now())`, [HW, AN]);
  await q(`INSERT INTO public.homework_submissions (homework_id, student_id, status) VALUES ($1, $2, 'pending')`, [HW, BAO]);
  p = (await data(U_VIC, S_TODAY)).prev;
  eq("the quiz with its answers", [p.why, p.quiz[0].answer, p.homework.title, p.homework.due_date], [null, "nest", "Lesson review", tomorrow]);
  eq("who has done it in the app", p.done, [AN]);
  ok("the other class's teacher still cannot read it", (await tryAs(U_CLAY, `SELECT public.lesson_pack_data($1)`, [S_TODAY])) !== null);
}

// ---------------------------------------------------------------- which lesson comes next
console.log("\n3. which lesson comes next");
{
  refused("a made-up lesson id is refused", await tryAs(U_VIC, `SELECT public.lesson_pack_set_deck($1, 'Not A Deck!')`, [S_TOMORROW]), /not a lesson/);
  await callAs(U_VIC, `SELECT public.lesson_pack_set_deck($1, 'od2e-l1-u05-l3')`, [S_TOMORROW]);
  eq("the teacher's choice is kept", (await data(U_VIC, S_TOMORROW)).deck.chosen, "od2e-l1-u05-l3");
  await callAs(U_TA, `SELECT public.lesson_pack_set_deck($1, NULL)`, [S_TOMORROW]);
  eq("and can be cleared (by the assistant)", (await data(U_VIC, S_TOMORROW)).deck.chosen, null);

  // Opened inside today's lesson (S_TODAY runs all day): taught there.
  await q(`INSERT INTO public.class_deck_state (class_id, deck_id, slide_index) VALUES ($1, 'od2e-l1-u05-l2-grammar', 0)`, [VENUS]);
  eq("a deck on screen during the lesson is noted (grammar view = its deck)", (await one(`SELECT taught_deck_id FROM public.lesson_packs WHERE session_id = '${S_TODAY}'`)).taught_deck_id, "od2e-l1-u05-l2");
  const t = (await data(U_VIC, S_TOMORROW)).deck;
  eq("tomorrow counts on from it", [t.taught, t.opened.in_lesson, t.opened.preparing], [{ deck_id: "od2e-l1-u05-l2", date: today }, true, false]);
  eq("today's own pack says what is on screen", (await data(U_VIC, S_TODAY)).deck.this_lesson, "od2e-l1-u05-l2");

  // Stars: opened yesterday evening, no lesson then: nothing taught, the teacher was getting ready.
  await q(`INSERT INTO public.class_deck_state (class_id, deck_id, slide_index) VALUES ($1, 'rh-l3-u2-l1', 0)`, [STARS]);
  await q(`DELETE FROM public.lesson_packs WHERE session_id = $1`, [S_STARS]);
  await q(`UPDATE public.class_deck_state SET updated_at = (('${yesterday}'::date + time '23:50') AT TIME ZONE 'Asia/Ho_Chi_Minh') WHERE class_id = $1`, [STARS]);
  await q(`UPDATE public.sessions SET start_time = '23:58', end_time = '23:59' WHERE id = $1`, [S_STARS]);
  const s = (await data(ADMIN, S_STARS)).deck;
  eq("a deck opened at home is not 'taught'", [s.taught, s.opened.deck_id, s.opened.in_lesson], [null, "rh-l3-u2-l1", false]);
  ok("it counts as getting ready for the next lesson", s.opened.preparing === true || hanoiMinutes >= 23 * 60 + 58, JSON.stringify(s.opened));
  await q(`UPDATE public.sessions SET start_time = '00:00', end_time = '23:59:59' WHERE id = $1`, [S_STARS]);

  // A save that fails inside the trigger never fails the teacher's save.
  await q(`UPDATE public.class_deck_state SET slide_index = 3 WHERE class_id = $1`, [VENUS]);
  ok("a slide change does not rewrite the note", (await one(`SELECT taught_deck_id FROM public.lesson_packs WHERE session_id = '${S_TODAY}'`)).taught_deck_id === "od2e-l1-u05-l2");
}

// ---------------------------------------------------------------- printing
console.log("\n4. printing");
const sends = (s, kind) => q(`SELECT user_id, state FROM public.lesson_pack_sends WHERE session_id = $1 AND kind = $2 ORDER BY user_id`, [s, kind]);
{
  const claim = async (uid, s, dev, force = false) => (await callAs(uid, `SELECT public.lesson_pack_print_claim($1, $2, $3) j`, [s, dev, force])).j;
  refused("another class's teacher cannot take the printing", await tryAs(U_CLAY, `SELECT public.lesson_pack_print_claim($1, 'laptop-x', false)`, [S_TODAY]), /for its teachers/);
  refused("a laptop must say which it is", await tryAs(U_VIC, `SELECT public.lesson_pack_print_claim($1, ' ', false)`, [S_TODAY]), /Which laptop/);
  eq("the laptop takes it", await claim(U_VIC, S_TODAY, "laptop-a"), { ok: true, state: "claimed" });
  eq("the same laptop may take it again", (await claim(U_VIC, S_TODAY, "laptop-a")).ok, true);
  eq("another laptop is refused", await claim(U_TA, S_TODAY, "laptop-b"), { ok: false, state: "claimed", why: "another_laptop" });
  await q(`UPDATE public.lesson_packs SET print_claimed_at = now() - interval '11 minutes' WHERE session_id = $1`, [S_TODAY]);
  eq("after 10 minutes it may", (await claim(U_TA, S_TODAY, "laptop-b")).ok, true);

  refused("a made-up result is refused", await tryAs(U_VIC, `SELECT public.lesson_pack_print_done($1, 'laptop-a', 'claimed', '{}')`, [S_TODAY]), /Not a printing result/);
  await callAs(U_VIC, `SELECT public.lesson_pack_print_done($1, 'laptop-a', 'failed', $2)`, [S_TODAY, JSON.stringify({ why: "printer", error: "The printer did not answer" })]);
  eq("a failed print tells nobody yet", await sends(S_TODAY, "print"), []);
  eq("and may be taken again", (await claim(U_VIC, S_TODAY, "laptop-a")).ok, true);
  await callAs(U_VIC, `SELECT public.lesson_pack_print_done($1, 'laptop-a', 'printed', $2)`, [S_TODAY, JSON.stringify({ sheets: 6, children: 3, spare: 1, printer: "Canon LBP251 (Copy 1)", homework: true })]);
  const d = await data(U_VIC, S_TODAY);
  eq("what the printer did is kept", [d.print.state, d.print.detail.sheets, d.print.detail.printer, d.print.detail.device], ["printed", 6, "Canon LBP251 (Copy 1)", "laptop-a"]);
  eq("printed: the teacher and the assistant get one message each", await sends(S_TODAY, "print"), [{ user_id: U_VIC, state: "no_zalo" }, { user_id: U_TA, state: "no_zalo" }]);
  eq("a printed lesson is not taken again by itself", await claim(U_VIC, S_TODAY, "laptop-a"), { ok: false, state: "printed", why: "done" });
  eq("Print now takes it", (await claim(U_VIC, S_TODAY, "laptop-a", true)).ok, true);
  await callAs(U_VIC, `SELECT public.lesson_pack_print_done($1, 'laptop-a', 'printed', '{"sheets":6}')`, [S_TODAY]);
  eq("printing twice does not tell them twice", (await sends(S_TODAY, "print")).length, 2);

  await claim(ADMIN, S_STARS, "laptop-a");
  await callAs(ADMIN, `SELECT public.lesson_pack_print_done($1, 'laptop-a', 'skipped', '{}')`, [S_STARS]);
  eq("skipped tells nobody", await sends(S_STARS, "print"), []);
  eq("and is not offered again", (await claim(ADMIN, S_STARS, "laptop-a")).why, "done");
  await callAs(ADMIN, `SELECT public.lesson_pack_print_done($1, 'x', 'failed', $2)`, [S_STARS, JSON.stringify({ junk: "y".repeat(5000) })]);
  eq("an oversized detail is dropped, not kept", Object.keys((await one(`SELECT print_detail d FROM public.lesson_packs WHERE session_id = '${S_STARS}'`)).d), ["device"]);
  const cancelled = await lesson(VENUS, today, "08:00", "09:00", "Canceled");
  eq("a cancelled lesson is never printed", (await claim(U_VIC, cancelled, "laptop-a")).why, "canceled");
}

// ---------------------------------------------------------------- the timer
console.log("\n5. the timer");
const tick = async () => (await svc1(`SELECT public.lesson_pack_tick() j`)).j;
const save = (patch) => tryAs(ADMIN, `SELECT public.lesson_pack_save_settings($1)`, [JSON.stringify(patch)]);
{
  refused("a teacher cannot change the settings", await tryAs(U_VIC, `SELECT public.lesson_pack_save_settings('{"print_mode":"auto"}')`), /Admins only/);
  refused("a made-up mode is refused", await save({ print_mode: "always" }), /check|violates/i);
  refused("printing a day early is refused", await save({ print_minutes_before: 1440 }), /check|violates/i);

  // Before the evening hour nothing of tomorrow goes (skipped in the last minutes of the Hanoi day).
  if (hanoiMinutes < 23 * 60 + 50) {
    const later = `${String(Math.floor((hanoiMinutes + 5) / 60)).padStart(2, "0")}:${String((hanoiMinutes + 5) % 60).padStart(2, "0")}`;
    eq("the evening hour is saved", await save({ evening_time: later, print_mode: "off" }), null);
    await tick();
    eq("before the evening hour: nothing of tomorrow", await sends(S_TOMORROW, "evening"), []);
  } else ok("before the evening hour: nothing of tomorrow (not run this close to midnight)", true);
  eq("printing off, evening hour passed", await save({ evening_time: "00:00", print_mode: "off" }), null);
  const t1 = await tick();
  eq("tomorrow's Venus lesson: teacher and assistant, once", await sends(S_TOMORROW, "evening"), [{ user_id: U_VIC, state: "no_zalo" }, { user_id: U_TA, state: "no_zalo" }]);
  eq("tomorrow's Stars lesson: its teacher", await sends(S_STARS_TOMORROW, "evening"), [{ user_id: U_CLAY, state: "no_zalo" }]);
  ok("the timer says how many", t1.evening >= 3, JSON.stringify(t1));
  eq("a second run adds nothing", (await tick()).evening, 0);
  const bell = await q(`SELECT user_id, title, message, metadata ->> 'session_id' s FROM public.notifications WHERE type = 'lesson_pack_ready' AND metadata ->> 'session_id' = $1 ORDER BY user_id`, [S_TOMORROW]);
  eq("the bell tells each of them once", bell.map((b) => [b.user_id, b.title]), [[U_VIC, "Run sheet ready"], [U_TA, "Run sheet ready"]]);
  ok("the notice names the class and the time, no child", /^Venus, .* 17:30: the run sheet/.test(bell[0].message), bell[0].message);
  eq("a teacher reads their own notice only", (await rowsAs(U_CLAY, `SELECT 1 FROM public.notifications WHERE type = 'lesson_pack_ready' AND user_id = auth.uid()`)).length, 1);
  eq("a started lesson gets no evening message", await sends(S_STARS, "evening"), []);
  if (hanoiMinutes < 21 * 60) {
    const h = Math.floor((hanoiMinutes + 120) / 60), m = (hanoiMinutes + 120) % 60;
    const late = await lesson(STARS, today, `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`, "23:59");
    await tick();
    eq("a lesson added today, two hours away, gets it now", (await sends(late, "evening")).map((r) => r.user_id), [U_CLAY]);
    await q(`DELETE FROM public.lesson_pack_sends WHERE session_id = $1`, [late]);
    await q(`DELETE FROM public.sessions WHERE id = $1`, [late]);
  } else ok("a lesson added today gets it now (not run this late in the Hanoi day)", true);

  // Nothing printed when the lesson has started.
  const S_UNPRINTED = await lesson(STARS, today, "00:00", "23:59:59");
  eq("while printing is off nothing is 'missed'", [(await tick()).missed, (await q(`SELECT 1 FROM public.lesson_packs WHERE session_id = $1`, [S_UNPRINTED])).length], [0, 0]);
  await save({ print_mode: "ask" });
  const S_ASKED = await lesson(VENUS, today, "00:00", "23:59:59");
  await callAs(U_VIC, `SELECT public.lesson_pack_print_claim($1, 'laptop-a', false)`, [S_ASKED]);
  const t2 = await tick();
  const why = async (s) => (await one(`SELECT print_state s, print_detail ->> 'why' w FROM public.lesson_packs WHERE session_id = '${s}'`));
  eq("the laptop never came: missed", await why(S_UNPRINTED), { s: "missed", w: "laptop" });
  eq("asked and nobody pressed Print: missed", await why(S_ASKED), { s: "missed", w: "no_click" });
  eq("the failed one keeps its own reason", await why(S_STARS), { s: "missed", w: "printer" });
  ok("three lessons missed", t2.missed === 3, JSON.stringify(t2));
  eq("their teachers are told", [(await sends(S_UNPRINTED, "print")).length, (await sends(S_ASKED, "print")).length], [1, 2]);
  eq("a printed lesson stays printed", (await why(S_TODAY)).s, "printed");
  eq("a missed lesson is not offered to the laptop by itself", (await callAs(U_VIC, `SELECT public.lesson_pack_print_claim($1, 'laptop-a', false) j`, [S_ASKED])).j.why, "done");
  eq("a second run misses nothing more", (await tick()).missed, 0);
}

// ---------------------------------------------------------------- a teacher's Zalo
console.log("\n6. a teacher's Zalo");
{
  const card = async (uid) => (await callAs(uid, `SELECT public.lesson_pack_zalo_card() j`)).j;
  const say = async (chat, text, bot = 1) => (await svc1(`SELECT public.lesson_pack_zalo_message($1::smallint, $2, 'Teacher phone', $3) j`, [bot, chat, text])).j;
  const parents = async (chat, text) => (await svc1(`SELECT public.zalo_bot_message(1::smallint, $1, 'x', $2) j`, [chat, text])).j;
  refused("a family has no card", await tryAs(U_FAMILY, `SELECT public.lesson_pack_zalo_card()`), /For teachers/);
  eq("no bot yet: the card says so and makes no code", [await card(U_VIC), (await q(`SELECT 1 FROM public.lesson_pack_zalo`)).length], [{ bot: false }, 0]);
  await q(`UPDATE public.zalo_bots SET token = '1234567890:token', secret = 'secret-0123456789', display_name = 'Bot HEC', share_link = 'https://zalo.me/bothec', connected_at = now() WHERE id = 1`);
  const c = await card(U_VIC);
  ok("a bot: an 8-digit code, the bot's name and link, not connected", /^[1-9][0-9]{7}$/.test(c.code) && c.bot_name === "Bot HEC" && c.bot_link === "https://zalo.me/bothec" && c.linked === false, JSON.stringify(c));
  eq("the same code each time", (await card(U_VIC)).code, c.code);
  ok("another teacher gets another code", (await card(U_CLAY)).code !== c.code);

  eq("chatter is not ours", await say("chat-vic", "hello"), { handled: false });
  eq("a code nobody has is not ours", await say("chat-vic", "99999999"), { handled: false });
  eq("so the parents' function counts it as wrong", (await parents("chat-vic", "99999999")).reply, "wrong");
  eq("the teacher's code connects the chat", await say("chat-vic", `ma ${c.code.slice(0, 4)} ${c.code.slice(4)}`), { handled: true, reply: "staff_linked", name: "VICTOR" });
  const linked = await card(U_VIC);
  eq("the card says connected, to whom", [linked.linked, linked.linked_name], [true, "Teacher phone"]);
  eq("the wrong tries are forgiven", (await one(`SELECT wrong_tries w FROM public.zalo_bot_chats WHERE chat_id = 'chat-vic'`)).w, 0);
  eq("what waited for want of a Zalo may go now (lessons to come only)",
    [(await sends(S_TOMORROW, "evening")).find((r) => r.user_id === U_VIC).state, (await sends(S_TODAY, "print")).find((r) => r.user_id === U_VIC).state], ["waiting", "no_zalo"]);

  // a child's code still goes to the parents' function
  const [{ id: KID }] = await q(`SELECT id FROM public.students WHERE full_name = 'An Nguyen'`);
  const token = (await svc1(`SELECT public.report_parent_link_token($1) t`, [KID])).t;
  await q(`UPDATE public.zalo_bot_settings SET mode = 'on' WHERE id = 1`);
  const childCode = (await callAs(null, `SELECT public.parent_link_zalo($1) j`, [token], "anon")).j.code;
  eq("a child's code is not ours", await say("chat-parent", childCode), { handled: false });
  eq("and connects a parent as before", (await parents("chat-parent", childCode)).reply, "linked");

  // a locked chat is never matched
  await q(`UPDATE public.zalo_bot_chats SET locked_until = now() + interval '1 hour' WHERE chat_id = 'chat-parent'`);
  eq("a locked chat cannot use a teacher's code", await say("chat-parent", (await card(U_CLAY)).code), { handled: false });

  // the queue
  const jobs = (await svc1(`SELECT public.lesson_pack_claim_sends(10) j`)).j;
  eq("the queue hands over the teacher's message with the chat", jobs.map((j) => [j.kind, j.session_id, j.chat_id, j.bot]), [["evening", S_TOMORROW, "chat-vic", 1]]);
  ok("and the lesson's facts", jobs[0].data.session.class_name === "Venus" && Array.isArray(jobs[0].data.roster));
  eq("it is not handed out twice", (await svc1(`SELECT public.lesson_pack_claim_sends(10) j`)).j, []);
  await svc1(`SELECT public.lesson_pack_send_done($1, 'retry', 'Zalo could not be reached')`, [jobs[0].id]);
  let row = await one(`SELECT state, tries, next_try_at > now() later, last_error e FROM public.lesson_pack_sends WHERE id = '${jobs[0].id}'`);
  eq("retry: waits and keeps the reason", row, { state: "waiting", tries: 1, later: true, e: "Zalo could not be reached" });
  await q(`UPDATE public.lesson_pack_sends SET next_try_at = now() WHERE id = $1`, [jobs[0].id]);
  const again = (await svc1(`SELECT public.lesson_pack_claim_sends(10) j`)).j;
  await svc1(`SELECT public.lesson_pack_send_done($1, 'ok', NULL)`, [again[0].id]);
  row = await one(`SELECT state, sent_at IS NOT NULL sent FROM public.lesson_pack_sends WHERE id = '${jobs[0].id}'`);
  eq("sent", row, { state: "sent", sent: true });

  // a message left "sending" is taken again after 5 minutes; a lesson that is over is dropped
  await q(`UPDATE public.lesson_pack_sends SET state = 'sending', claimed_at = now() - interval '6 minutes' WHERE id = $1`, [jobs[0].id]);
  eq("a message left half-sent is taken again", (await svc1(`SELECT public.lesson_pack_claim_sends(10) j`)).j.length, 1);
  await svc1(`SELECT public.lesson_pack_send_done($1, 'gone', 'Zalo will not deliver')`, [jobs[0].id]);
  eq("gone: failed, and the chat is marked", [(await one(`SELECT state s FROM public.lesson_pack_sends WHERE id = '${jobs[0].id}'`)).s, (await one(`SELECT blocked_at IS NOT NULL b FROM public.zalo_bot_chats WHERE chat_id = 'chat-vic'`)).b], ["failed", true]);
  eq("the card then says not connected", (await card(U_VIC)).linked, false);
  await say("chat-vic", c.code);
  eq("writing the code again connects it again", (await card(U_VIC)).linked, true);

  const [{ id: OVER }] = await q(`INSERT INTO public.lesson_pack_sends (session_id, user_id, kind) VALUES ($1, $2, 'evening') RETURNING id`, [S_OLD, U_VIC]);
  const t = await tick();
  eq("a message for a lesson that is over is dropped", [(await one(`SELECT state s FROM public.lesson_pack_sends WHERE id = '${OVER}'`)).s, t.expired >= 1], ["expired", true]);

  // a new lesson now queues as waiting for the connected teacher, no_zalo for the assistant
  const S_NEW = await lesson(VENUS, tomorrow, "19:30", "21:00");
  await tick();
  eq("a connected teacher's message waits; the assistant has no Zalo", await sends(S_NEW, "evening"), [{ user_id: U_VIC, state: "waiting" }, { user_id: U_TA, state: "no_zalo" }]);
  await save({ teacher_zalo: false });
  const S_NEW2 = await lesson(VENUS, tomorrow, "21:00", "22:00");
  await tick();
  eq("Zalo to teachers switched off: nothing waits (the bell still tells)", (await sends(S_NEW2, "evening")).map((r) => r.state), ["no_zalo", "no_zalo"]);
  await save({ teacher_zalo: true });

  eq("stop from a stranger is not ours", await say("chat-nobody", "STOP"), { handled: false });
  eq("stop from the teacher's chat disconnects", await say("chat-vic", "Dừng"), { handled: true, reply: "staff_stopped" });
  eq("the card says not connected", (await card(U_VIC)).linked, false);
  eq("a waiting message then finds no chat", [(await svc1(`SELECT public.lesson_pack_claim_sends(10) j`)).j, (await sends(S_NEW, "evening"))[0].state], [[], "no_zalo"]);
  await say("chat-vic", c.code);
  await callAs(U_VIC, `SELECT public.lesson_pack_zalo_unlink()`);
  eq("the teacher can disconnect from the page too", (await card(U_VIC)).linked, false);
}

// ---------------------------------------------------------------- admin
console.log("\n7. admin");
{
  const a = (await callAs(ADMIN, `SELECT public.lesson_pack_admin() j`)).j;
  eq("the settings as saved", [a.settings.print_mode, a.settings.evening_time, a.settings.teacher_zalo, a.settings.print_minutes_before, a.bot], ["ask", "00:00", true, 30, true]);
  eq("the people who teach", a.staff.map((s) => [s.name, s.assistant, s.prints_for_all]), [["Clayton", false, false], ["VICTOR", false, false], ["Thu", true, false]]);
  ok("the timer's last run is kept", a.settings.last_tick_at !== null);
  ok("the messages are counted", a.sends.failed_7d >= 1 && typeof a.sends.last_error === "string", JSON.stringify(a.sends));
  await callAs(ADMIN, `SELECT public.lesson_pack_set_printer($1, true)`, [U_VIC]);
  eq("the account that prints for all is shown", (await callAs(ADMIN, `SELECT public.lesson_pack_admin() j`)).j.staff.find((s) => s.name === "VICTOR").prints_for_all, true);
  refused("nothing to save is refused", await tryAs(ADMIN, `SELECT public.lesson_pack_save_settings(NULL)`), /Nothing to save/);
  eq("the other settings", await save({ print_mode: "auto", print_minutes_before: 45, spare_copies: 0, two_sided: false, run_sheet_on_paper: false }), null);
  const d = (await callAs(U_VIC, `SELECT public.lesson_pack_days(NULL, NULL) j`)).j;
  eq("the laptop's list carries them", d.settings, { print_mode: "auto", print_minutes_before: 45, spare_copies: 0, two_sided: false, run_sheet_on_paper: false, evening_time: "00:00", teacher_zalo: true });
  ok("the list's own day is today, with the Hanoi clock", d.today === today && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d$/.test(d.now));
}

// ---------------------------------------------------------------- unsubmitted written homework in the pack
if (UNSUB_HW_FILE) {
  console.log("\n8. unsubmitted written homework");
  const UNSUB_SQL = readFileSync(UNSUB_HW_FILE, "utf8");
  let a = null, b = null;
  try { await db.exec(UNSUB_SQL); } catch (e) { a = e.message; }
  try { await db.exec(UNSUB_SQL); } catch (e) { b = e.message; }
  ok("unsubmitted-homework migration installs", a === null, a ?? "");
  ok("unsubmitted-homework migration installs a second time", b === null, b ?? "");

  // Before any written homework is set, assigned_homeworks is omitted (backwards-compatible).
  eq("no written homework yet: assigned_homeworks omitted", (await data(U_VIC, S_TODAY)).prev.assigned_homeworks, undefined);

  // Video homework is excluded (cannot be completed on paper).
  await q(
    `INSERT INTO public.homeworks (class_id, title, body, due_date, submission_type) VALUES ($1, 'Recorded talk', '<p>Record 1 min</p>', $2, 'video')`,
    [VENUS, today],
  );
  eq("video homework is excluded from paper pack", (await data(U_VIC, S_TODAY)).prev.assigned_homeworks, undefined);

  // Standard written homework targeted to AN and BAO (CHI was absent when set).
  const [{ id: HW_WRITTEN }] = await q(
    `INSERT INTO public.homeworks (class_id, title, body, due_date, submission_type, student_ids)
     VALUES ($1, 'Workbook Unit 5', '<p>Write 5 sentences about animal homes.</p>', $2, 'standard', $3)
     RETURNING id`,
    [VENUS, today, [AN, BAO]],
  );
  // AN submitted on the app; BAO only has a pending row.
  await q(
    `INSERT INTO public.homework_submissions (homework_id, student_id, status, submitted_at) VALUES ($1, $2, 'submitted', now())`,
    [HW_WRITTEN, AN],
  );
  await q(
    `INSERT INTO public.homework_submissions (homework_id, student_id, status) VALUES ($1, $2, 'pending')`,
    [HW_WRITTEN, BAO],
  );

  const pAfter = (await data(U_VIC, S_TODAY)).prev;
  eq("written homework is included with title, body, targets and done list",
    pAfter.assigned_homeworks.map((h) => [h.id, h.title, h.body, h.due_date, h.student_ids, h.done]),
    [[HW_WRITTEN, "Workbook Unit 5", "<p>Write 5 sentences about animal homes.</p>", today, [AN, BAO], [AN]]]);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
