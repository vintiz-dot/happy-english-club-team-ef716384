// Public parent report link leaderboards: supabase/migrations/20261221043000_parent_link_leaderboard.sql
// (owner, 21 Dec 2026). Holds:
//   - installs cleanly, and a second time;
//   - anon can read active enrolled classes and their leaderboards ONLY via a valid 32-hex report_parent_links token;
//   - ended classes are excluded from parent_link_classes and refused by parent_link_leaderboard;
//   - classes the child is not enrolled in are refused (42501);
//   - periods before the child joined the class raise before_joined (P0003);
//   - classmates are trimmed to name, avatar and points (p_full = false: no classmate lessons/attended/streak_now).
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const MIGS = process.argv.slice(2);
if (MIGS.length < 4) {
  console.log("usage: parent-link-leaderboard.test.mjs <leaderboard_engine> <review_fixes> <recheck_fixes> <parent_link_leaderboard>");
  console.log("0 passed, 1 failed");
  process.exit(1);
}

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want), JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

const PRELUDE = `
  CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
  CREATE SCHEMA IF NOT EXISTS auth;
  CREATE TABLE auth.users (id uuid PRIMARY KEY);
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
    $f$ SELECT NULLIF(current_setting('test.uid', true), '')::uuid $f$;
  GRANT USAGE ON SCHEMA auth TO anon, authenticated;
  CREATE TYPE public.app_role AS ENUM ('admin','teacher','family','student');
  CREATE TYPE public.session_status AS ENUM ('Scheduled','Held','Canceled');
  CREATE TABLE public.user_roles (user_id uuid, role public.app_role);
  CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
    RETURNS boolean LANGUAGE sql STABLE AS
    $f$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $f$;
  GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

  CREATE TABLE public.families (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), primary_user_id uuid);
  CREATE TABLE public.classes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL,
    teacher_user uuid, is_active boolean NOT NULL DEFAULT true, leaderboard_style text NOT NULL DEFAULT 'podium');
  CREATE TABLE public.teachers (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, full_name text);
  CREATE TABLE public.profiles (id uuid PRIMARY KEY, display_name text);
  CREATE TABLE public.students (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), full_name text NOT NULL,
    avatar_url text, family_id uuid REFERENCES public.families(id), linked_user_id uuid, secondary_user_id uuid,
    is_active boolean NOT NULL DEFAULT true, cash_on_hand integer DEFAULT 0);
  CREATE TYPE public.economy_tx_type AS ENUM ('convert_to_cash','spend_cash','deposit_cash');
  CREATE TYPE public.economy_tx_status AS ENUM ('pending','approved','rejected');
  CREATE TABLE public.economy_transactions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid NOT NULL, class_id uuid NOT NULL, type public.economy_tx_type NOT NULL,
    points_impact integer NOT NULL DEFAULT 0, cash_impact integer NOT NULL DEFAULT 0,
    status public.economy_tx_status NOT NULL DEFAULT 'pending', processed_by uuid, note text,
    created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now());
  CREATE TABLE public.enrollments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid NOT NULL REFERENCES public.students(id), class_id uuid NOT NULL REFERENCES public.classes(id),
    start_date date NOT NULL, end_date date);
  CREATE TABLE public.sessions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    class_id uuid NOT NULL REFERENCES public.classes(id), date date NOT NULL,
    status public.session_status NOT NULL DEFAULT 'Scheduled');
  CREATE TABLE public.attendance (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id uuid NOT NULL REFERENCES public.sessions(id), student_id uuid NOT NULL REFERENCES public.students(id),
    status text NOT NULL);
  CREATE TABLE public.homeworks (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    class_id uuid NOT NULL REFERENCES public.classes(id), title text NOT NULL, due_date date,
    submission_type text NOT NULL DEFAULT 'standard');
  CREATE TABLE public.homework_submissions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    homework_id uuid NOT NULL REFERENCES public.homeworks(id), student_id uuid NOT NULL REFERENCES public.students(id),
    status text, grade text, graded_at timestamptz);
  CREATE TABLE public.point_transactions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid NOT NULL REFERENCES public.students(id), class_id uuid NOT NULL REFERENCES public.classes(id),
    homework_id uuid REFERENCES public.homeworks(id), homework_title text, session_id uuid, notes text,
    points integer NOT NULL, type text NOT NULL, date date NOT NULL, month text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(), created_by uuid);
  CREATE TABLE public.student_points (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid NOT NULL, class_id uuid NOT NULL, month text NOT NULL,
    homework_points integer NOT NULL DEFAULT 0, participation_points integer NOT NULL DEFAULT 0,
    reading_theory_points integer NOT NULL DEFAULT 0, vocabulary_quiz_points integer NOT NULL DEFAULT 0,
    total_points integer GENERATED ALWAYS AS
      (homework_points + participation_points + reading_theory_points + vocabulary_quiz_points) STORED,
    updated_at timestamptz DEFAULT now(),
    UNIQUE (student_id, class_id, month));
  CREATE FUNCTION public.recompute_student_points(p_student uuid, p_class uuid, p_month text)
  RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
  DECLARE v_h int; v_p int; v_r int; v_v int;
  BEGIN
    SELECT COALESCE(SUM(CASE WHEN type='homework' THEN points ELSE 0 END),0),
           COALESCE(SUM(CASE WHEN type IN ('participation','adjustment','correction','early_submission') THEN points ELSE 0 END),0),
           COALESCE(SUM(CASE WHEN type='reading_theory' THEN points ELSE 0 END),0),
           COALESCE(SUM(CASE WHEN type='vocabulary_quiz' THEN points ELSE 0 END),0)
      INTO v_h, v_p, v_r, v_v FROM point_transactions
     WHERE student_id=p_student AND class_id=p_class AND to_char(date,'YYYY-MM')=p_month;
    INSERT INTO student_points (student_id,class_id,month,homework_points,participation_points,reading_theory_points,vocabulary_quiz_points)
    VALUES (p_student,p_class,p_month,v_h,v_p,v_r,v_v)
    ON CONFLICT (student_id,class_id,month) DO UPDATE SET homework_points=EXCLUDED.homework_points,
      participation_points=EXCLUDED.participation_points, reading_theory_points=EXCLUDED.reading_theory_points,
      vocabulary_quiz_points=EXCLUDED.vocabulary_quiz_points;
  END $f$;
  CREATE FUNCTION public.update_student_points_from_transaction() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
  BEGIN
    IF TG_OP IN ('UPDATE','DELETE') THEN PERFORM recompute_student_points(OLD.student_id, OLD.class_id, to_char(OLD.date,'YYYY-MM')); END IF;
    IF TG_OP IN ('INSERT','UPDATE') THEN PERFORM recompute_student_points(NEW.student_id, NEW.class_id, to_char(NEW.date,'YYYY-MM')); END IF;
    RETURN NULL;
  END $f$;
  CREATE TRIGGER trigger_update_points_from_transaction AFTER INSERT OR DELETE OR UPDATE ON public.point_transactions
    FOR EACH ROW EXECUTE FUNCTION public.update_student_points_from_transaction();
  CREATE TABLE public.student_attendance_streaks (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid NOT NULL, class_id uuid NOT NULL, consecutive_days int NOT NULL DEFAULT 0,
    bonuses_awarded int NOT NULL DEFAULT 0);
  CREATE TABLE public.audit_log (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), actor_user_id uuid,
    entity text, operation text, diff jsonb, occurred_at timestamptz NOT NULL DEFAULT now());
  CREATE TABLE public.archived_leaderboards (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid, class_id uuid, month text, homework_points int, participation_points int,
    total_points int, rank int, archived_at timestamptz DEFAULT now(), archived_by uuid);
  CREATE TABLE public.monthly_leaders (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    class_id uuid, month text, student_id uuid, total_points int, UNIQUE (class_id, month));
  CREATE TABLE public.class_monitors (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    class_id uuid NOT NULL, student_id uuid NOT NULL);
  CREATE TABLE public.report_parent_links (student_id uuid PRIMARY KEY REFERENCES public.students(id),
    token text NOT NULL UNIQUE);

  CREATE FUNCTION public.is_teacher_of_class(_user_id uuid, _class_id uuid)
    RETURNS boolean LANGUAGE sql STABLE AS
    $f$ SELECT EXISTS (SELECT 1 FROM public.classes c WHERE c.id = _class_id AND c.teacher_user = _user_id) $f$;
  CREATE FUNCTION public.can_view_student(student_id uuid, user_id uuid)
    RETURNS boolean LANGUAGE sql STABLE AS $f$
    SELECT EXISTS (SELECT 1 FROM public.students s WHERE s.id = student_id AND (s.linked_user_id = user_id
      OR EXISTS (SELECT 1 FROM public.families f WHERE f.id = s.family_id AND f.primary_user_id = user_id))) $f$;
  CREATE FUNCTION public.is_family_student(_student_id uuid, _user_id uuid)
    RETURNS boolean LANGUAGE sql STABLE AS $f$ SELECT public.can_view_student(_student_id, _user_id) $f$;
`;

const db = new PGlite();
await db.exec(PRELUDE);
for (const file of MIGS.slice(0, -1)) {
  await db.exec(readFileSync(file, "utf8"));
}
const MINE = readFileSync(MIGS[MIGS.length - 1], "utf8");
{
  let a = null, b = null;
  try { await db.exec(MINE); } catch (e) { a = e.message; }
  try { await db.exec(MINE); } catch (e) { b = e.message; }
  ok("installs", a === null, a ?? "");
  ok("installs a second time", b === null, b ?? "");
}

const q = async (s, p) => (await db.query(s, p)).rows;
async function asAnon(s, p) {
  await db.exec("BEGIN");
  await db.exec("SET LOCAL ROLE anon");
  try {
    const res = await db.query(s, p);
    await db.exec("COMMIT");
    return { rows: res.rows, error: null };
  } catch (e) {
    await db.exec("ROLLBACK");
    return { rows: null, error: e };
  }
}

const today = (await q(`SELECT ((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date)::text AS d`))[0].d;
const month = today.slice(0, 7);
const [{ id: CLS_ACTIVE }] = await q(`INSERT INTO public.classes (name, leaderboard_style) VALUES ('Jupiter', 'arcade') RETURNING id`);
const [{ id: CLS_ENDED }] = await q(`INSERT INTO public.classes (name, leaderboard_style) VALUES ('Mars Old', 'star') RETURNING id`);
const [{ id: CLS_OTHER }] = await q(`INSERT INTO public.classes (name, leaderboard_style) VALUES ('Saturn', 'night') RETURNING id`);

const [{ id: AN }] = await q(`INSERT INTO public.students (full_name) VALUES ('An Nguyen') RETURNING id`);
const [{ id: BAO }] = await q(`INSERT INTO public.students (full_name) VALUES ('Bao Tran') RETURNING id`);

// An joined Jupiter on the 1st of this month, left Mars Old last year; Bao is An's classmate in Jupiter.
await q(`INSERT INTO public.enrollments (student_id, class_id, start_date) VALUES ($1, $2, $3)`, [AN, CLS_ACTIVE, `${month}-01`]);
await q(`INSERT INTO public.enrollments (student_id, class_id, start_date, end_date) VALUES ($1, $2, '2025-01-01', '2025-06-30')`, [AN, CLS_ENDED]);
await q(`INSERT INTO public.enrollments (student_id, class_id, start_date) VALUES ($1, $2, $3)`, [BAO, CLS_ACTIVE, `${month}-01`]);
await q(`INSERT INTO public.class_monitors (class_id, student_id) VALUES ($1, $2)`, [CLS_ACTIVE, BAO]);

const TOKEN = "0123456789abcdef0123456789abcdef";
await q(`INSERT INTO public.report_parent_links (student_id, token) VALUES ($1, $2)`, [AN, TOKEN]);

await q(`INSERT INTO public.sessions (class_id, date, status) VALUES ($1, $2, 'Held')`, [CLS_ACTIVE, today]);
const [{ id: SESS }] = await q(`SELECT id FROM public.sessions WHERE class_id = $1 LIMIT 1`, [CLS_ACTIVE]);
await q(`INSERT INTO public.attendance (session_id, student_id, status) VALUES ($1, $2, 'Present'), ($1, $3, 'Present')`, [SESS, AN, BAO]);
await q(
  `INSERT INTO public.point_transactions (student_id, class_id, points, type, date, month) VALUES
   ($1, $3, 40, 'participation', $4, $5),
   ($2, $3, 60, 'homework', $4, $5)`,
  [AN, BAO, CLS_ACTIVE, today, month],
);

console.log("=== parent_link_classes ===");
{
  const bad = await asAnon(`SELECT public.parent_link_classes($1) AS c`, ["not-a-token"]);
  eq("malformed token returns []", bad.rows?.[0]?.c, []);
  const unknown = await asAnon(`SELECT public.parent_link_classes($1) AS c`, ["ffffffffffffffffffffffffffffffff"]);
  eq("unknown token returns []", unknown.rows?.[0]?.c, []);
  const good = await asAnon(`SELECT public.parent_link_classes($1) AS c`, [TOKEN]);
  const list = good.rows?.[0]?.c ?? [];
  eq("valid token returns active class only (excludes ended Mars Old)", list.map((x) => x.name), ["Jupiter"]);
  eq("includes leaderboard_style and monitor_student_id", [list[0]?.leaderboard_style, list[0]?.monitor_student_id], ["arcade", BAO]);
}

console.log("=== parent_link_leaderboard ===");
{
  const badTok = await asAnon(`SELECT public.parent_link_leaderboard($1, $2)`, ["bad", CLS_ACTIVE]);
  ok("malformed token refused (42501)", badTok.error?.code === "42501", badTok.error?.message ?? "allowed");

  const otherCls = await asAnon(`SELECT public.parent_link_leaderboard($1, $2)`, [TOKEN, CLS_OTHER]);
  ok("unenrolled class refused (42501)", otherCls.error?.code === "42501", otherCls.error?.message ?? "allowed");

  const endedCls = await asAnon(`SELECT public.parent_link_leaderboard($1, $2)`, [TOKEN, CLS_ENDED]);
  ok("ended class refused (42501)", endedCls.error?.code === "42501", endedCls.error?.message ?? "allowed");

  const before = await asAnon(`SELECT public.parent_link_leaderboard($1, $2, 'month', '2025-01-01'::date)`, [TOKEN, CLS_ACTIVE]);
  ok("period before child joined raises P0003 (before_joined)", before.error?.code === "P0003", before.error?.message ?? "allowed");

  const okRes = await asAnon(`SELECT public.parent_link_leaderboard($1, $2, 'month', NULL, NULL) AS res`, [TOKEN, CLS_ACTIVE]);
  ok("valid token + active class succeeds", okRes.error === null, okRes.error?.message ?? "");
  const payload = okRes.rows?.[0]?.res;
  eq("currentStudentId is the link's child", payload?.currentStudentId, AN);
  const rows = payload?.board?.rows ?? [];
  eq("ranks classmates accurately (Bao 60 #1, An 40 #2)", rows.map((r) => [r.name, r.rank, r.points]), [["Bao Tran", 1, 60], ["An Nguyen", 2, 40]]);
  const anRow = rows.find((r) => r.student_id === AN);
  const baoRow = rows.find((r) => r.student_id === BAO);
  ok("only the link's child is marked is_self", anRow?.is_self === true && !baoRow?.is_self);
  ok("classmate row is trimmed (p_full = false: no lessons/attended/streak_now/level)",
    baoRow && baoRow.lessons === undefined && baoRow.attended === undefined && baoRow.streak_now === undefined && baoRow.level === undefined,
    JSON.stringify(baoRow));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
