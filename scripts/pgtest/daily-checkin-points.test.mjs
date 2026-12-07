// The daily check-in's +1 point (KNOWN_ISSUES A45, 7 Dec 2026).
//
// Pastes, in order, 20261023090000 (the type rule and the month's points as production has them),
// 20261130090000 (the check-in trigger that writes type 'engagement') and the fix, 20261207020000.
// First it shows the fault as production had it from 30 Nov: the check-in is refused whole, so no
// reward row, no point. Then the fix: the child's own check-in saves and pays +1, once a day, into the
// month's total; a parent's visit and a child with no class still save the check-in and pay nothing;
// the rule still refuses an unknown type; a child still cannot write a point row itself.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const MIGS = process.argv.slice(2);
const BEFORE = MIGS.slice(0, -1);
const FIX = MIGS[MIGS.length - 1];
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, got === want, got === want ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

if (!FIX || !/daily_checkin_points/.test(FIX) || BEFORE.length < 2) {
  console.log("  FAIL  needs 20261023090000, 20261130090000 and the fix, in that order");
  console.log("\n0 passed, 1 failed");
  process.exit(1);
}

// The tables as production has them where these migrations touch them; the rollup trigger as it stood
// before 20261023090000 (that migration replaces it), as homework-grading.test.mjs sets it up.
const PRELUDE = `
  CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
  CREATE SCHEMA IF NOT EXISTS auth;
  CREATE TABLE auth.users (id uuid PRIMARY KEY);
  CREATE TYPE public.app_role AS ENUM ('admin','teacher','family','student');

  CREATE TABLE public.classes (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL,
    default_teacher_user uuid);
  CREATE TABLE public.students (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name text NOT NULL,
    linked_user_id uuid);
  CREATE TABLE public.enrollments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
    class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
    start_date date NOT NULL,
    end_date date);
  CREATE TABLE public.homeworks (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
    title text NOT NULL,
    due_date date,
    created_at timestamptz NOT NULL DEFAULT now());
  CREATE TABLE public.homework_submissions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    homework_id uuid NOT NULL REFERENCES public.homeworks(id) ON DELETE CASCADE,
    student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
    status text NOT NULL DEFAULT 'submitted',
    grade text, teacher_feedback text, graded_at timestamptz,
    submitted_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now());
  CREATE TABLE public.point_transactions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
    class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
    homework_id uuid REFERENCES public.homeworks(id) ON DELETE CASCADE,
    homework_title text, session_id uuid, notes text,
    points integer NOT NULL, type text NOT NULL,
    date date NOT NULL, month text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(), created_by uuid,
    CONSTRAINT point_transactions_type_check CHECK (type IN
      ('homework','participation','adjustment','correction','reading_theory','vocabulary_quiz')));
  CREATE TABLE public.student_points (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
    class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
    month text NOT NULL,
    homework_points integer NOT NULL DEFAULT 0,
    participation_points integer NOT NULL DEFAULT 0,
    reading_theory_points integer NOT NULL DEFAULT 0,
    vocabulary_quiz_points integer NOT NULL DEFAULT 0,
    total_points integer GENERATED ALWAYS AS
      (homework_points + participation_points + reading_theory_points + vocabulary_quiz_points) STORED,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (student_id, class_id, month));
  CREATE TABLE public.daily_login_rewards (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
    reward_date date NOT NULL,
    xp_awarded integer DEFAULT 1,
    created_at timestamptz DEFAULT now());
  CREATE TABLE public.early_submission_rewards (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
    homework_id uuid NOT NULL REFERENCES public.homeworks(id) ON DELETE CASCADE,
    submission_id uuid,
    points_awarded integer NOT NULL DEFAULT 5,
    point_transaction_id uuid,
    awarded_at timestamptz DEFAULT now(),
    reversed_at timestamptz, reversed_by uuid);

  CREATE FUNCTION public.update_student_points_from_transaction() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
  DECLARE v_month text; v_hw int; v_part int;
  BEGIN
    v_month := to_char(NEW.date, 'YYYY-MM');
    SELECT COALESCE(SUM(CASE WHEN type='homework' THEN points ELSE 0 END),0),
           COALESCE(SUM(CASE WHEN type IN ('participation','adjustment','correction') THEN points ELSE 0 END),0)
      INTO v_hw, v_part
    FROM point_transactions
    WHERE student_id=NEW.student_id AND class_id=NEW.class_id AND to_char(date,'YYYY-MM')=v_month;
    INSERT INTO student_points (student_id, class_id, month, homework_points, participation_points)
    VALUES (NEW.student_id, NEW.class_id, v_month, v_hw, v_part)
    ON CONFLICT (student_id, class_id, month) DO UPDATE
      SET homework_points=v_hw, participation_points=v_part, updated_at=now();
    RETURN NEW;
  END $f$;
  CREATE TRIGGER trigger_update_points_from_transaction
    AFTER INSERT OR UPDATE ON public.point_transactions
    FOR EACH ROW EXECUTE FUNCTION public.update_student_points_from_transaction();

  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
    $f$ SELECT NULLIF(current_setting('test.uid', true), '')::uuid $f$;
  CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
    RETURNS boolean LANGUAGE sql STABLE AS
    $f$ SELECT current_setting('test.role', true) = _role::text $f$;
  CREATE FUNCTION public.is_teacher_of_class(_user_id uuid, _class_id uuid)
    RETURNS boolean LANGUAGE sql STABLE AS
    $f$ SELECT EXISTS (SELECT 1 FROM public.classes c
                       WHERE c.id = _class_id AND c.default_teacher_user = _user_id) $f$;

  -- point_transactions' real policies (20251107052426): staff only. A child's login writes no point row itself.
  ALTER TABLE public.point_transactions ENABLE ROW LEVEL SECURITY;
  CREATE POLICY pt_admin ON public.point_transactions FOR ALL TO authenticated
    USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
  CREATE POLICY pt_teacher ON public.point_transactions FOR ALL TO authenticated
    USING (public.is_teacher_of_class(auth.uid(), class_id))
    WITH CHECK (public.is_teacher_of_class(auth.uid(), class_id));

  GRANT USAGE ON SCHEMA auth TO authenticated;
  GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated;
  GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
  GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
`;

const paste = (files) => files.map((f) => readFileSync(f, "utf8")).join("\n;\n");

const db = new PGlite();
await db.exec(PRELUDE);
await db.exec(paste(BEFORE));

const one = async (q, p) => (await db.query(q, p)).rows[0];
const KID_USER = "aaaaaaaa-0000-4000-8000-000000000001";
const PARENT_USER = "aaaaaaaa-0000-4000-8000-000000000002";
const LONER_USER = "aaaaaaaa-0000-4000-8000-000000000003";
await db.query(`INSERT INTO auth.users (id) VALUES ($1), ($2), ($3)`, [KID_USER, PARENT_USER, LONER_USER]);
const cls = (await one(`INSERT INTO public.classes (name) VALUES ('Sao Hỏa Thử') RETURNING id`)).id;
const kid = (await one(`INSERT INTO public.students (full_name, linked_user_id) VALUES ('Bảo Anh Thử', $1) RETURNING id`, [KID_USER])).id;
const loner = (await one(`INSERT INTO public.students (full_name, linked_user_id) VALUES ('Gia Hân Thử', $1) RETURNING id`, [LONER_USER])).id;
// An old class the child left, and the class the child is in now: the point goes to the current one.
const oldCls = (await one(`INSERT INTO public.classes (name) VALUES ('Lớp cũ') RETURNING id`)).id;
await db.query(`INSERT INTO public.enrollments (student_id, class_id, start_date, end_date) VALUES ($1, $2, '2026-01-05', '2026-06-30')`, [kid, oldCls]);
await db.query(`INSERT INTO public.enrollments (student_id, class_id, start_date) VALUES ($1, $2, '2026-07-01')`, [kid, cls]);

// The browser's insert, as the signed-in person (useLoginChallenge.ts): one reward row, xp_awarded 1.
async function checkIn(userId, studentId, day) {
  await db.exec(`SET test.uid = '${userId}'; SET test.role = 'student'; SET ROLE authenticated`);
  try {
    await db.query(`INSERT INTO public.daily_login_rewards (student_id, reward_date, xp_awarded) VALUES ($1, $2, 1)`, [studentId, day]);
    return null;
  } catch (e) {
    return e.message;
  } finally {
    await db.exec(`RESET ROLE; RESET test.uid; RESET test.role`);
  }
}
const rewards = async (s) => Number((await one(`SELECT count(*) AS n FROM public.daily_login_rewards WHERE student_id = $1`, [s])).n);
const engagement = async (s) => (await db.query(
  `SELECT class_id, points, notes, date::text AS date, month FROM public.point_transactions
    WHERE student_id = $1 AND type = 'engagement' ORDER BY date`, [s])).rows;
const month = async (s, c, m) => await one(
  `SELECT participation_points, total_points FROM public.student_points WHERE student_id = $1 AND class_id = $2 AND month = $3`, [s, c, m]);

// ---------------------------------------------------------------- the fault, as production had it from 30 Nov
console.log("before the fix (20261023090000 + 20261130090000, as on production)");
{
  const err = await checkIn(KID_USER, kid, "2026-12-01");
  ok("the child's check-in is refused", err !== null && /point_transactions_type_check/.test(err), err ?? "no error");
  eq("  and no check-in row is saved", await rewards(kid), 0);
  eq("  and no point row", (await engagement(kid)).length, 0);
}

// ---------------------------------------------------------------- the fix
await db.exec(paste([FIX]));
console.log("after the fix (20261207020000)");
{
  const err = await checkIn(KID_USER, kid, "2026-12-07");
  eq("the child's own check-in is saved", err, null);
  eq("  one check-in row", await rewards(kid), 1);
  const rows = await engagement(kid);
  eq("  one +1 'engagement' row", rows.length, 1);
  eq("  worth 1 point", rows[0]?.points, 1);
  eq("  on the check-in's day", rows[0]?.date, "2026-12-07");
  eq("  in that day's month", rows[0]?.month, "2026-12");
  eq("  named 'Daily check-in'", rows[0]?.notes, "Daily check-in");
  eq("  in the class the child is in now, not the one the child left", rows[0]?.class_id, cls);
  const m = await month(kid, cls, "2026-12");
  eq("  the month's points count it (participation bucket)", m?.participation_points, 1);
  eq("  and the month's total", m?.total_points, 1);
}
{
  // The same day again (a second tab, a retry): the trigger pays once.
  await checkIn(KID_USER, kid, "2026-12-07");
  eq("a second check-in the same day pays nothing more", (await engagement(kid)).length, 1);
  eq("  the month's total stays 1", (await month(kid, cls, "2026-12"))?.total_points, 1);
}
{
  const err = await checkIn(KID_USER, kid, "2026-12-08");
  eq("the next day's check-in is saved", err, null);
  eq("  and pays another point: total 2", (await month(kid, cls, "2026-12"))?.total_points, 2);
}
{
  // A parent's visit on the child's page (owner, 29 Nov 2026: it never counts).
  const err = await checkIn(PARENT_USER, kid, "2026-12-09");
  eq("a parent's visit saves the check-in", err, null);
  eq("  and pays no point", (await engagement(kid)).length, 2);
}
{
  const err = await checkIn(LONER_USER, loner, "2026-12-07");
  eq("a child with no current class: the check-in is saved", err, null);
  eq("  and no point row (nowhere to put it)", (await engagement(loner)).length, 0);
}
{
  // Other points of the month still add up beside it.
  await db.query(`INSERT INTO public.point_transactions (student_id, class_id, points, type, notes, date, month)
                  VALUES ($1, $2, 3, 'participation', 'Speaking', '2026-12-08', '2026-12')`, [kid, cls]);
  await db.query(`INSERT INTO public.point_transactions (student_id, class_id, points, type, notes, date, month)
                  VALUES ($1, $2, 10, 'homework', 'Graded', '2026-12-08', '2026-12')`, [kid, cls]);
  const m = await month(kid, cls, "2026-12");
  eq("the month: 2 check-ins + 3 in class + 10 homework = 15", m?.total_points, 15);
  eq("  participation bucket = 2 + 3", m?.participation_points, 5);
}
{
  // Taking a check-in point back (an admin deleting the row) leaves the month right.
  const row = await one(`SELECT id FROM public.point_transactions WHERE student_id = $1 AND type = 'engagement' AND date = '2026-12-08'`, [kid]);
  await db.query(`DELETE FROM public.point_transactions WHERE id = $1`, [row.id]);
  eq("deleting a check-in point takes it off the month", (await month(kid, cls, "2026-12"))?.total_points, 14);
}

// ---------------------------------------------------------------- what stays refused
{
  let err = null;
  try {
    await db.query(`INSERT INTO public.point_transactions (student_id, class_id, points, type, date, month)
                    VALUES ($1, $2, 1, 'bogus', '2026-12-07', '2026-12')`, [kid, cls]);
  } catch (e) { err = e.message; }
  ok("the rule still refuses a type it does not list", err !== null && /point_transactions_type_check/.test(err), err ?? "no error");
}
{
  await db.exec(`SET test.uid = '${KID_USER}'; SET test.role = 'student'; SET ROLE authenticated`);
  let err = null;
  try {
    await db.query(`INSERT INTO public.point_transactions (student_id, class_id, points, type, notes, date, month)
                    VALUES ($1, $2, 50, 'engagement', 'Daily check-in', '2026-12-10', '2026-12')`, [kid, cls]);
  } catch (e) { err = e.message; }
  await db.exec(`RESET ROLE; RESET test.uid; RESET test.role`);
  ok("a child's login still cannot write an 'engagement' row itself", err !== null && /row-level security/.test(err), err ?? "no error");
}
{
  const r = await one(`SELECT has_function_privilege('authenticated', 'public.recompute_student_points(uuid,uuid,text)', 'EXECUTE') AS a,
                              has_function_privilege('anon', 'public.recompute_student_points(uuid,uuid,text)', 'EXECUTE') AS b,
                              has_function_privilege('service_role', 'public.recompute_student_points(uuid,uuid,text)', 'EXECUTE') AS s`);
  ok("recompute_student_points: no signed-in person may call it, the service role may", r.a === false && r.b === false && r.s === true, JSON.stringify(r));
}

// ---------------------------------------------------------------- pasting again, and the guard
{
  const before = (await month(kid, cls, "2026-12"))?.total_points;
  let err = null;
  try { await db.exec(paste([FIX])); } catch (e) { err = e.message; }
  eq("pasting the fix again is harmless", err, null);
  eq("  the month's total unchanged", (await month(kid, cls, "2026-12"))?.total_points, before);
}
{
  // A row with a type the new rule would not list: the paste refuses, naming it, and changes nothing.
  await db.exec(`ALTER TABLE public.point_transactions DROP CONSTRAINT point_transactions_type_check`);
  await db.query(`INSERT INTO public.point_transactions (student_id, class_id, points, type, date, month)
                  VALUES ($1, $2, 1, 'mystery', '2026-12-07', '2026-12')`, [kid, cls]);
  let err = null;
  try { await db.exec(paste([FIX])); } catch (e) { err = e.message; }
  ok("the paste refuses while a row holds a type it does not list, and names it", err !== null && /Refusing to install/.test(err) && /mystery/.test(err), err ?? "no error");
  const still = await one(`SELECT count(*)::int AS n FROM pg_constraint WHERE conname = 'point_transactions_type_check'`);
  eq("  and installs no rule", still.n, 0);
  await db.query(`DELETE FROM public.point_transactions WHERE type = 'mystery'`);
  err = null;
  try { await db.exec(paste([FIX])); } catch (e) { err = e.message; }
  eq("  once that row is gone, the paste installs", err, null);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
