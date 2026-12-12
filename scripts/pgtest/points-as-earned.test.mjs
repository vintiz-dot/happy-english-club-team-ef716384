// A child's own reward rows pay only what was earned (security review, 12 Dec 2026; 20261212020000).
//
// Pastes 20261023090000, 20261130090000 and 20261207020000 (the reward triggers as production has them), with
// production's economy_process (20261117140000) and the policies of the three tables as they are live, then shows
// the hole: a child's login writes its own check-in worth 1000 points, a check-in for any day, an early bonus worth
// 1000, and a class-cash deposit of 1 cash that pays 1000000 points (the teacher's card shows "1 cash unit").
// Then the fix: each row is worth what the school decides, whatever the browser sent; staff and the server write as
// before; a deposit gives back only cash the child holds.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const MIGS = process.argv.slice(2);
const BEFORE = MIGS.slice(0, -1);
const FIX = MIGS[MIGS.length - 1];
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want),
  JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

if (!FIX || !/points_only_as_earned/.test(FIX) || BEFORE.length < 3) {
  console.log("  FAIL  needs 20261023090000, 20261130090000, 20261207020000 and the fix, in that order");
  console.log("\n0 passed, 1 failed");
  process.exit(1);
}

const PRELUDE = `
  CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
  CREATE SCHEMA IF NOT EXISTS auth;
  CREATE TABLE auth.users (id uuid PRIMARY KEY);
  CREATE TYPE public.app_role AS ENUM ('admin','teacher','family','student');

  CREATE TABLE public.classes (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL,
    default_teacher_user uuid,
    is_active boolean NOT NULL DEFAULT true,
    economy_mode boolean NOT NULL DEFAULT false,
    points_to_cash_rate integer NOT NULL DEFAULT 50);
  CREATE TABLE public.families (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    primary_user_id uuid);
  CREATE TABLE public.students (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name text NOT NULL,
    linked_user_id uuid,
    family_id uuid REFERENCES public.families(id),
    cash_on_hand integer NOT NULL DEFAULT 0);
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
  -- The two reward tables as production has them (20260108172011, 20260109024445): one check-in a day, one bonus a homework.
  CREATE TABLE public.daily_login_rewards (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
    reward_date date NOT NULL,
    xp_awarded integer DEFAULT 1,
    created_at timestamptz DEFAULT now(),
    UNIQUE (student_id, reward_date));
  CREATE TABLE public.early_submission_rewards (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    homework_id uuid NOT NULL REFERENCES public.homeworks(id) ON DELETE CASCADE,
    student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
    submission_id uuid,
    points_awarded integer NOT NULL DEFAULT 5,
    awarded_at timestamptz DEFAULT now(),
    reversed_at timestamptz, reversed_by uuid,
    point_transaction_id uuid REFERENCES public.point_transactions(id),
    UNIQUE (homework_id, student_id));
  -- Class cash (20260405025134).
  CREATE TYPE public.economy_tx_type AS ENUM ('convert_to_cash', 'spend_cash', 'deposit_cash');
  CREATE TYPE public.economy_tx_status AS ENUM ('pending', 'approved', 'rejected');
  CREATE TABLE public.economy_transactions (
    id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
    class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
    type public.economy_tx_type NOT NULL,
    points_impact integer NOT NULL DEFAULT 0,
    cash_impact integer NOT NULL DEFAULT 0,
    status public.economy_tx_status NOT NULL DEFAULT 'pending',
    processed_by uuid,
    note text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now());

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
  -- The child's login, second login or family's main login (as production's can_view_student, enough for these rows).
  CREATE FUNCTION public.can_view_student(_student_id uuid, _user_id uuid)
    RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
    $f$ SELECT EXISTS (SELECT 1 FROM public.students s
                       WHERE s.id = _student_id
                         AND (s.linked_user_id = _user_id
                              OR s.family_id IN (SELECT f.id FROM public.families f WHERE f.primary_user_id = _user_id))) $f$;
  -- The school's day, pinned by the test.
  CREATE FUNCTION public.hanoi_today() RETURNS date LANGUAGE sql STABLE AS
    $f$ SELECT COALESCE(NULLIF(current_setting('test.today', true), '')::date, (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date) $f$;

  -- point_transactions (20251107052426): staff only. A child's login writes no point row itself.
  ALTER TABLE public.point_transactions ENABLE ROW LEVEL SECURITY;
  CREATE POLICY pt_admin ON public.point_transactions FOR ALL TO authenticated
    USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
  CREATE POLICY pt_teacher ON public.point_transactions FOR ALL TO authenticated
    USING (public.is_teacher_of_class(auth.uid(), class_id))
    WITH CHECK (public.is_teacher_of_class(auth.uid(), class_id));
  ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
  CREATE POLICY s_read ON public.students FOR SELECT TO authenticated USING (true);
  CREATE POLICY s_admin ON public.students FOR ALL TO authenticated
    USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
  ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;
  CREATE POLICY c_read ON public.classes FOR SELECT USING (is_active = true);
  CREATE POLICY c_admin ON public.classes FOR ALL USING (public.has_role(auth.uid(), 'admin'));

  -- The three tables' policies, as live on 12 Dec 2026.
  ALTER TABLE public.daily_login_rewards ENABLE ROW LEVEL SECURITY;
  CREATE POLICY "Admins can manage login rewards" ON public.daily_login_rewards FOR ALL
    USING (public.has_role(auth.uid(), 'admin'));
  CREATE POLICY "Students can insert own login rewards" ON public.daily_login_rewards FOR INSERT
    WITH CHECK (public.can_view_student(student_id, auth.uid()));
  CREATE POLICY "Students can view own login rewards" ON public.daily_login_rewards FOR SELECT
    USING (public.can_view_student(student_id, auth.uid()));
  ALTER TABLE public.early_submission_rewards ENABLE ROW LEVEL SECURITY;
  CREATE POLICY "Students can view their own early submission rewards" ON public.early_submission_rewards FOR SELECT
    USING (student_id IN (SELECT students.id FROM public.students WHERE students.linked_user_id = auth.uid()));
  CREATE POLICY "System can insert early submission rewards" ON public.early_submission_rewards FOR INSERT
    WITH CHECK (student_id IN (SELECT students.id FROM public.students WHERE students.linked_user_id = auth.uid()));
  ALTER TABLE public.economy_transactions ENABLE ROW LEVEL SECURITY;
  CREATE POLICY "Admins manage economy transactions" ON public.economy_transactions FOR ALL TO authenticated
    USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
  CREATE POLICY "Staff update economy transactions" ON public.economy_transactions FOR UPDATE TO authenticated
    USING (public.is_teacher_of_class(auth.uid(), class_id) OR public.has_role(auth.uid(), 'admin'))
    WITH CHECK (public.is_teacher_of_class(auth.uid(), class_id) OR public.has_role(auth.uid(), 'admin'));
  CREATE POLICY "Staff view class economy transactions" ON public.economy_transactions FOR SELECT TO authenticated
    USING (public.is_teacher_of_class(auth.uid(), class_id) OR public.has_role(auth.uid(), 'admin'));
  CREATE POLICY "Students create economy requests" ON public.economy_transactions FOR INSERT TO authenticated
    WITH CHECK ((status = 'pending'::public.economy_tx_status) AND (student_id IN (SELECT s.id FROM public.students s
      WHERE ((s.linked_user_id = auth.uid()) OR (s.family_id IN (SELECT f.id FROM public.families f
        WHERE (f.primary_user_id = auth.uid())))))) AND (class_id IN (SELECT e.class_id FROM public.enrollments e
      WHERE ((e.student_id = economy_transactions.student_id) AND (e.end_date IS NULL)))));
  CREATE POLICY "Students view own economy transactions" ON public.economy_transactions FOR SELECT TO authenticated
    USING (student_id IN (SELECT s.id FROM public.students s WHERE ((s.linked_user_id = auth.uid())
      OR (s.family_id IN (SELECT f.id FROM public.families f WHERE (f.primary_user_id = auth.uid()))))));

  -- economy_process as live (20261117140000).
  CREATE FUNCTION public.economy_process(p_tx uuid, p_status text)
  RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
  DECLARE
    tx record;
    today date := public.hanoi_today();
    month_total bigint;
    new_cash int;
  BEGIN
    IF p_status NOT IN ('approved', 'rejected') THEN
      RAISE EXCEPTION 'Status must be approved or rejected' USING ERRCODE = '22023';
    END IF;
    SELECT * INTO tx FROM public.economy_transactions WHERE id = p_tx FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'No such request' USING ERRCODE = 'P0002';
    END IF;
    IF auth.uid() IS NULL
       OR NOT (public.has_role(auth.uid(), 'admin') OR public.is_teacher_of_class(auth.uid(), tx.class_id)) THEN
      RAISE EXCEPTION 'Not allowed to handle this request' USING ERRCODE = '42501';
    END IF;
    IF tx.status::text <> 'pending' THEN
      RAISE EXCEPTION 'This request was already handled' USING ERRCODE = 'P0001';
    END IF;
    PERFORM pg_advisory_xact_lock(
      hashtextextended(tx.student_id::text || '/' || tx.class_id::text || '/' || to_char(today, 'YYYY-MM'), 0));
    UPDATE public.economy_transactions
       SET status = p_status::public.economy_tx_status, processed_by = auth.uid(), updated_at = now()
     WHERE id = p_tx;
    IF p_status = 'approved' THEN
      IF tx.type::text = 'convert_to_cash' AND tx.points_impact < 0 THEN
        SELECT COALESCE(SUM(sp.total_points), 0) INTO month_total FROM public.student_points sp
         WHERE sp.student_id = tx.student_id AND sp.class_id = tx.class_id AND sp.month = to_char(today, 'YYYY-MM');
        IF month_total + tx.points_impact < 0 THEN
          RAISE EXCEPTION 'Not enough points this month (has %, needs %)', month_total, -tx.points_impact
            USING ERRCODE = 'P0001';
        END IF;
        INSERT INTO public.point_transactions (student_id, class_id, type, points, date, month, notes, created_by)
        VALUES (tx.student_id, tx.class_id, 'adjustment', tx.points_impact, today, to_char(today, 'YYYY-MM'),
                'Class cash: points changed into cash', auth.uid());
      ELSIF tx.type::text = 'deposit_cash' AND tx.points_impact > 0 THEN
        INSERT INTO public.point_transactions (student_id, class_id, type, points, date, month, notes, created_by)
        VALUES (tx.student_id, tx.class_id, 'adjustment', tx.points_impact, today, to_char(today, 'YYYY-MM'),
                'Class cash: cash changed back into points', auth.uid());
      END IF;
      UPDATE public.students
         SET cash_on_hand = GREATEST(0, COALESCE(cash_on_hand, 0) + COALESCE(tx.cash_impact, 0))
       WHERE id = tx.student_id
       RETURNING cash_on_hand INTO new_cash;
    END IF;
    RETURN jsonb_build_object('status', p_status, 'cash_on_hand', new_cash);
  END $f$;

  GRANT USAGE ON SCHEMA auth TO authenticated;
  GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated;
  GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
  GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
`;

const paste = (files) => files.map((f) => readFileSync(f, "utf8")).join("\n;\n");

const db = new PGlite();
await db.exec(PRELUDE);
await db.exec(paste(BEFORE));
await db.exec(`SET test.today = '2026-12-12'`);

const one = async (q, p) => (await db.query(q, p)).rows[0];
const KID_USER = "aaaaaaaa-0000-4000-8000-000000000001";
const PARENT_USER = "aaaaaaaa-0000-4000-8000-000000000002";
const TEACHER_USER = "aaaaaaaa-0000-4000-8000-000000000003";
const ADMIN_USER = "aaaaaaaa-0000-4000-8000-000000000004";
const OTHER_USER = "aaaaaaaa-0000-4000-8000-000000000005";
await db.query(`INSERT INTO auth.users (id) VALUES ($1), ($2), ($3), ($4), ($5)`, [KID_USER, PARENT_USER, TEACHER_USER, ADMIN_USER, OTHER_USER]);
const fam = (await one(`INSERT INTO public.families (primary_user_id) VALUES ($1) RETURNING id`, [PARENT_USER])).id;
const cls = (await one(`INSERT INTO public.classes (name, default_teacher_user, economy_mode) VALUES ('Sao Hỏa Thử', $1, true) RETURNING id`, [TEACHER_USER])).id;
const kid = (await one(`INSERT INTO public.students (full_name, linked_user_id, family_id) VALUES ('Bảo Anh Thử', $1, $2) RETURNING id`, [KID_USER, fam])).id;
const sib = (await one(`INSERT INTO public.students (full_name, family_id) VALUES ('Minh Thử', $1) RETURNING id`, [fam])).id;
const other = (await one(`INSERT INTO public.students (full_name, linked_user_id) VALUES ('Gia Hân Thử', $1) RETURNING id`, [OTHER_USER])).id;
for (const s of [kid, sib, other]) {
  await db.query(`INSERT INTO public.enrollments (student_id, class_id, start_date) VALUES ($1, $2, '2026-09-01')`, [s, cls]);
}

// Runs one statement as a signed-in person (role: student, family, teacher, admin), or as the server (who = null).
async function as(who, role, sql, params = []) {
  if (who) await db.exec(`SET test.uid = '${who}'; SET test.role = '${role}'; SET ROLE authenticated`);
  try {
    return { rows: (await db.query(sql, params)).rows, err: null };
  } catch (e) {
    return { rows: [], err: e.message };
  } finally {
    await db.exec(`RESET ROLE; RESET test.uid; RESET test.role`);
  }
}
const pointsOf = async (s, type, notes) => (await db.query(
  `SELECT points, date::text AS date FROM public.point_transactions WHERE student_id = $1 AND type = $2 AND notes = $3 ORDER BY date, created_at`,
  [s, type, notes])).rows;
const sumPoints = async (s) => Number((await one(`SELECT COALESCE(SUM(points), 0) AS n FROM public.point_transactions WHERE student_id = $1`, [s])).n);
const hw = async (title, due) => (await one(`INSERT INTO public.homeworks (class_id, title, due_date) VALUES ($1, $2, $3) RETURNING id`, [cls, title, due])).id;
const handIn = (h, s, at) => db.query(`INSERT INTO public.homework_submissions (homework_id, student_id, submitted_at) VALUES ($1, $2, $3)`, [h, s, at]);
const cash = async (s) => (await one(`SELECT cash_on_hand FROM public.students WHERE id = $1`, [s])).cash_on_hand;
const approve = (tx) => as(TEACHER_USER, "teacher", `SELECT public.economy_process($1, 'approved') AS r`, [tx]);
const ask = (who, role, s, type, points, cashImpact, extra = "") => as(who, role,
  `INSERT INTO public.economy_transactions (student_id, class_id, type, points_impact, cash_impact, status${extra ? ", processed_by" : ""})
   VALUES ($1, $2, $3, $4, $5, $6${extra ? ", $7" : ""}) RETURNING id, type::text AS type, points_impact, cash_impact, status::text AS status, processed_by`,
  extra ? [s, cls, type, points, cashImpact, extra === "approved" ? "approved" : "pending", ADMIN_USER] : [s, cls, type, points, cashImpact, "pending"]);

// ================================================================ the hole, as production has it
console.log("before the fix (the reward triggers and economy_process as live)");
{
  const r = await as(KID_USER, "student", `INSERT INTO public.daily_login_rewards (student_id, reward_date, xp_awarded) VALUES ($1, '2026-12-10', 1000)`, [kid]);
  eq("a child's login writes its own check-in worth 1000", r.err, null);
  eq("  and is paid 1000 points", (await pointsOf(kid, "engagement", "Daily check-in")).map((p) => p.points), [1000]);
  await as(KID_USER, "student", `INSERT INTO public.daily_login_rewards (student_id, reward_date, xp_awarded) VALUES ($1, '2027-01-01', 1)`, [kid]);
  eq("  and a check-in for a day not yet come is paid too", (await pointsOf(kid, "engagement", "Daily check-in")).map((p) => p.date), ["2026-12-10", "2027-01-01"]);
}
{
  const h = await hw("Unit 3 writing", "2026-12-20");
  await handIn(h, kid, "2026-12-11T03:00:00Z");
  const r = await as(KID_USER, "student", `INSERT INTO public.early_submission_rewards (homework_id, student_id, points_awarded) VALUES ($1, $2, 1000)`, [h, kid]);
  eq("an early bonus the child writes as 1000", r.err, null);
  eq("  is paid 1000 points", (await pointsOf(kid, "early_submission", "Early submission bonus")).map((p) => p.points), [1000]);
}
{
  const r = await ask(KID_USER, "student", kid, "deposit_cash", 1000000, -1);
  eq("a child asks to give back 1 cash for 1000000 points", r.err, null);
  const a = await approve(r.rows[0]?.id);
  eq("  the teacher approves what the card shows (1 cash unit)", a.err, null);
  eq("  and 1000000 points are paid, for cash the child never had", (await pointsOf(kid, "adjustment", "Class cash: cash changed back into points")).map((p) => p.points), [1000000]);
  eq("  the child's cash stays 0 (floored)", await cash(kid), 0);
}

// Start the fix on a clean ledger.
await db.exec(`DELETE FROM public.economy_transactions; DELETE FROM public.early_submission_rewards; DELETE FROM public.daily_login_rewards;
               DELETE FROM public.point_transactions; DELETE FROM public.student_points; DELETE FROM public.homework_submissions;
               DELETE FROM public.homeworks; UPDATE public.students SET cash_on_hand = 0`);

// ================================================================ the fix
{
  let err = null;
  try { await db.exec(paste([FIX])); } catch (e) { err = e.message; }
  eq("the fix installs", err, null);
}
console.log("after the fix (20261212020000)");

// ---------------------------------------------------------------- the daily check-in
{
  const r = await as(KID_USER, "student", `INSERT INTO public.daily_login_rewards (student_id, reward_date, xp_awarded) VALUES ($1, '2026-12-10', 1000)
                                           RETURNING reward_date::text AS d, xp_awarded AS xp`, [kid]);
  eq("the child's check-in is saved", r.err, null);
  eq("  as today's, worth 1, whatever the browser sent", r.rows[0], { d: "2026-12-12", xp: 1 });
  eq("  and pays 1 point, on today", await pointsOf(kid, "engagement", "Daily check-in"), [{ points: 1, date: "2026-12-12" }]);
}
{
  const r = await as(KID_USER, "student", `INSERT INTO public.daily_login_rewards (student_id, reward_date, xp_awarded) VALUES ($1, '2027-01-01', 1)`, [kid]);
  ok("a second check-in today (any date sent) is refused as a repeat", r.err !== null && /unique|duplicate/i.test(r.err), r.err ?? "no error");
  eq("  still one point", (await pointsOf(kid, "engagement", "Daily check-in")).length, 1);
}
{
  await db.exec(`SET test.today = '2026-12-13'`);
  const r = await as(KID_USER, "student", `INSERT INTO public.daily_login_rewards (student_id, reward_date) VALUES ($1, '2026-12-13')`, [kid]);
  eq("the next day's check-in is saved", r.err, null);
  eq("  and pays 1 more", (await pointsOf(kid, "engagement", "Daily check-in")).map((p) => p.points), [1, 1]);
}
{
  const r = await as(PARENT_USER, "family", `INSERT INTO public.daily_login_rewards (student_id, reward_date, xp_awarded) VALUES ($1, '2026-12-01', 50)
                                              RETURNING reward_date::text AS d, xp_awarded AS xp`, [sib]);
  eq("a parent's visit is saved as today's, worth 1", r.rows[0], { d: "2026-12-13", xp: 1 });
  eq("  and pays nothing (only the child's own login earns it)", (await db.query(`SELECT 1 FROM public.point_transactions WHERE student_id = $1`, [sib])).rows.length, 0);
}
{
  const r = await as(OTHER_USER, "student", `INSERT INTO public.daily_login_rewards (student_id, reward_date) VALUES ($1, '2026-12-13')`, [kid]);
  ok("another child's login cannot check in for this child", r.err !== null && /row-level security/.test(r.err), r.err ?? "no error");
}
{
  const r = await as(ADMIN_USER, "admin", `INSERT INTO public.daily_login_rewards (student_id, reward_date, xp_awarded) VALUES ($1, '2026-11-30', 3)
                                             RETURNING reward_date::text AS d, xp_awarded AS xp`, [other]);
  eq("an admin's entry is kept as written", r.rows[0], { d: "2026-11-30", xp: 3 });
  const s = await as(null, null, `INSERT INTO public.daily_login_rewards (student_id, reward_date, xp_awarded) VALUES ($1, '2026-11-29', 2)
                                   RETURNING reward_date::text AS d, xp_awarded AS xp`, [other]);
  eq("the server's own entry is kept as written", s.rows[0], { d: "2026-11-29", xp: 2 });
}

// ---------------------------------------------------------------- the early hand-in bonus
{
  const h = await hw("Unit 4 reading", "2026-12-20");
  await handIn(h, kid, "2026-12-13T02:00:00Z");
  const fake = (await one(`INSERT INTO public.point_transactions (student_id, class_id, points, type, notes, date, month)
                            VALUES ($1, $2, 7, 'participation', 'Speaking', '2026-12-13', '2026-12') RETURNING id`, [kid, cls])).id;
  const r = await as(KID_USER, "student",
    `INSERT INTO public.early_submission_rewards (homework_id, student_id, points_awarded, point_transaction_id, reversed_at, reversed_by)
     VALUES ($1, $2, 1000, $3, now(), $4) RETURNING id`, [h, kid, fake, KID_USER]);
  eq("the child's early bonus is saved", r.err, null);
  const row = await one(`SELECT points_awarded, reversed_at, reversed_by, point_transaction_id FROM public.early_submission_rewards WHERE id = $1`, [r.rows[0]?.id]);
  eq("  worth 5 and not reversed, whatever the browser sent", [row.points_awarded, row.reversed_at, row.reversed_by], [5, null, null]);
  eq("  and pays 5 points", (await pointsOf(kid, "early_submission", "Early submission bonus")).map((p) => p.points), [5]);
  const paid = await one(`SELECT id FROM public.point_transactions WHERE student_id = $1 AND type = 'early_submission'`, [kid]);
  ok("  its points row is the one the trigger wrote, not one the browser named", row.point_transaction_id === paid.id && row.point_transaction_id !== fake);
  const again = await as(KID_USER, "student", `INSERT INTO public.early_submission_rewards (homework_id, student_id) VALUES ($1, $2)`, [h, kid]);
  ok("  a second bonus for the same homework is refused", again.err !== null && /unique|duplicate/i.test(again.err), again.err ?? "no error");
}
{
  const h = await hw("Unit 4 grammar", "2026-12-10");
  await handIn(h, kid, "2026-12-13T02:00:00Z");
  const r = await as(KID_USER, "student", `INSERT INTO public.early_submission_rewards (homework_id, student_id, points_awarded) VALUES ($1, $2, 5)`, [h, kid]);
  eq("a late hand-in's bonus row is saved", r.err, null);
  eq("  and pays nothing (unchanged rule)", (await pointsOf(kid, "early_submission", "Early submission bonus")).length, 1);
}

// ---------------------------------------------------------------- class cash
const monthPoints = async (s) => (await one(`SELECT total_points FROM public.student_points WHERE student_id = $1 AND class_id = $2 AND month = '2026-12'`, [s, cls]))?.total_points;
await db.query(`INSERT INTO public.point_transactions (student_id, class_id, points, type, notes, date, month)
                VALUES ($1, $2, 300, 'homework', 'Graded', '2026-12-13', '2026-12')`, [kid, cls]);
{
  const r = await ask(KID_USER, "student", kid, "convert_to_cash", -1, 3);
  eq("a child asks for 3 cash, claiming it costs 1 point", r.err, null);
  eq("  the request is priced at the class's rate: 3 cash for 150 points", [r.rows[0]?.cash_impact, r.rows[0]?.points_impact], [3, -150]);
  const before = await monthPoints(kid);
  const a = await approve(r.rows[0].id);
  eq("  the teacher approves", a.err, null);
  eq("  150 points come off the month", before - await monthPoints(kid), 150);
  eq("  the child holds 3 cash", await cash(kid), 3);
}
{
  const r = await ask(KID_USER, "student", kid, "deposit_cash", 1000000, -2);
  eq("a child gives back 2 cash, claiming 1000000 points", [r.err, r.rows[0]?.cash_impact, r.rows[0]?.points_impact], [null, -2, 100]);
  const before = await monthPoints(kid);
  const a = await approve(r.rows[0].id);
  eq("  approved: 100 points back, not 1000000", [a.err, await monthPoints(kid) - before], [null, 100]);
  eq("  the child holds 1 cash", await cash(kid), 1);
}
{
  const r = await ask(KID_USER, "student", kid, "deposit_cash", 250, -5);
  eq("a child asks to give back 5 cash while holding 1", r.err, null);
  const before = await monthPoints(kid);
  const a = await approve(r.rows[0].id);
  ok("  the approval is refused: not enough class cash", a.err !== null && /Not enough class cash \(has 1, gives back 5\)/.test(a.err), a.err ?? "no error");
  eq("  no points paid, cash unchanged, the request still waits", [await monthPoints(kid) - before, await cash(kid),
    (await one(`SELECT status::text AS s FROM public.economy_transactions WHERE id = $1`, [r.rows[0].id])).s], [0, 1, "pending"]);
}
{
  const r = await ask(KID_USER, "student", kid, "spend_cash", 0, 5);
  ok("a child cannot write a 'spend' entry", r.err !== null && /Only a teacher records class cash being spent/.test(r.err), r.err ?? "no error");
}
{
  const r = await ask(KID_USER, "student", kid, "convert_to_cash", 0, 2, "approved");
  eq("a child's request sent as already approved by an admin is saved as waiting, handled by nobody",
    [r.err, r.rows[0]?.status, r.rows[0]?.processed_by, r.rows[0]?.points_impact], [null, "pending", null, -100]);
}
{
  const r = await ask(PARENT_USER, "family", kid, "convert_to_cash", -1, 1);
  eq("a family's request is priced the same way", [r.err, r.rows[0]?.cash_impact, r.rows[0]?.points_impact], [null, 1, -50]);
}
{
  await db.query(`UPDATE public.classes SET points_to_cash_rate = 20 WHERE id = $1`, [cls]);
  const r = await ask(KID_USER, "student", kid, "convert_to_cash", -1, 2);
  eq("the class's own rate is used (20 a cash unit)", r.rows[0]?.points_impact, -40);
  const neg = await ask(KID_USER, "student", kid, "convert_to_cash", 0, -2);
  eq("  the sign the browser sent does not matter", [neg.rows[0]?.cash_impact, neg.rows[0]?.points_impact], [2, -40]);
  await db.query(`UPDATE public.classes SET points_to_cash_rate = 0 WHERE id = $1`, [cls]);
  const zero = await ask(KID_USER, "student", kid, "convert_to_cash", 0, 2);
  ok("  a class with no rate takes no request", zero.err !== null && /does not change points into cash/.test(zero.err), zero.err ?? "no error");
  await db.query(`UPDATE public.classes SET points_to_cash_rate = 50, economy_mode = false WHERE id = $1`, [cls]);
  const off = await ask(KID_USER, "student", kid, "convert_to_cash", 0, 2);
  ok("  a class with class cash switched off takes no request", off.err !== null && /does not change points into cash/.test(off.err), off.err ?? "no error");
  await db.query(`UPDATE public.classes SET economy_mode = true WHERE id = $1`, [cls]);
}
{
  const none = await ask(KID_USER, "student", kid, "convert_to_cash", 0, 0);
  ok("a request for 0 cash is refused", none.err !== null && /at least 1/.test(none.err), none.err ?? "no error");
  const huge = await ask(KID_USER, "student", kid, "deposit_cash", 0, -2000000000);
  ok("a request too big to price is refused", huge.err !== null && /at least 1/.test(huge.err), huge.err ?? "no error");
}
{
  const r = await ask(OTHER_USER, "student", kid, "convert_to_cash", -50, 1);
  ok("another child's login cannot ask for this child", r.err !== null && /row-level security/.test(r.err), r.err ?? "no error");
}
{
  const r = await ask(ADMIN_USER, "admin", other, "spend_cash", 0, -2, "approved");
  eq("an admin's spend entry is kept as written", [r.err, r.rows[0]?.type, r.rows[0]?.cash_impact, r.rows[0]?.status], [null, "spend_cash", -2, "approved"]);
}
{
  const r = await ask(TEACHER_USER, "teacher", kid, "spend_cash", 0, -1, "approved");
  ok("a teacher's own insert is left to the table's rules (refused there today, as before)", r.err !== null && /row-level security/.test(r.err), r.err ?? "no error");
}
{
  // Nothing the child or a family can write pays more than the school decides: the whole ledger of this test.
  const total = await sumPoints(kid);
  eq("the child's points: 2 check-ins + 7 + 5 early + 300 - 150 + 100 = 264", total, 264);
}

// ---------------------------------------------------------------- pasting again
{
  let err = null;
  try { await db.exec(paste([FIX])); } catch (e) { err = e.message; }
  eq("pasting the fix again is harmless", err, null);
  const n = await one(`SELECT count(*)::int AS n FROM pg_trigger WHERE tgname IN ('daily_checkin_as_earned', 'early_reward_as_earned', 'economy_request_as_priced')`);
  eq("  one of each trigger", n.n, 3);
  const g = await one(`SELECT has_function_privilege('anon', 'public.economy_process(uuid,text)', 'EXECUTE') AS anon,
                              has_function_privilege('authenticated', 'public.economy_process(uuid,text)', 'EXECUTE') AS auth`);
  eq("  economy_process: signed-in people may call it (it checks the teacher), anonymous may not", [g.anon, g.auth], [false, true]);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
