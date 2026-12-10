// The teacher's word on a review quiz (owner, 10 Dec 2026): supabase/migrations/20261210230000_quiz_level.sql.
//
// Holds:
//   - it installs, and a second time;
//   - the quiz a lesson started with is the class's newest APPROVED report WITH a quiz from an EARLIER lesson
//     (not a draft, not one without a quiz, not the same day, not another class's);
//   - an admin or the class's own teacher may read and set it; another class's teacher, a family and anon may not;
//   - 1 / 0 / -1 are kept, a new word replaces the old, null takes it back, anything else is refused;
//   - a lesson with no earlier quiz says so and cannot be set;
//   - who can read the table (RLS): admin and the class's own teacher only.
// A minimal stand-in for the tables the file reads; made-up ids.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const FILE = process.argv.slice(2).find((f) => f.includes("quiz_level"));
if (!FILE) {
  console.log("usage: quiz-level-feel.test.mjs <20261210230000_quiz_level.sql>");
  console.log("0 passed, 1 failed");
  process.exit(1);
}
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const canon = (v) => JSON.stringify(v, (_, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
const eq = (n, g, w) => { const a = canon(g), b = canon(w); ok(n, a === b, a === b ? "" : `got ${a}, want ${b}`); };
const refused = (n, msg, re) => ok(n, msg !== null && re.test(msg), msg === null ? "it was allowed" : msg);

const db = new PGlite();
await db.exec(`
  CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
  CREATE SCHEMA auth;
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $f$ SELECT NULLIF(current_setting('test.uid', true), '')::uuid $f$;
  GRANT USAGE ON SCHEMA auth TO anon, authenticated;
  GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
  CREATE TYPE public.app_role AS ENUM ('admin','teacher','family','student');
  CREATE TABLE public.user_roles (user_id uuid NOT NULL, role public.app_role NOT NULL, UNIQUE (user_id, role));
  CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
    $f$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $f$;
  GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO anon, authenticated;
  CREATE TABLE public.classes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text, teacher_user uuid);
  CREATE FUNCTION public.is_teacher_of_class(user_id uuid, class_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
    $f$ SELECT EXISTS (SELECT 1 FROM public.classes c WHERE c.id = is_teacher_of_class.class_id AND c.teacher_user = is_teacher_of_class.user_id) $f$;
  GRANT EXECUTE ON FUNCTION public.is_teacher_of_class(uuid, uuid) TO anon, authenticated;
  CREATE TABLE public.sessions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), class_id uuid REFERENCES public.classes(id), date date, start_time time);
  CREATE TABLE public.lesson_reports (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), session_id uuid REFERENCES public.sessions(id),
    class_id uuid REFERENCES public.classes(id), approved_at timestamptz, review_homework_id uuid);
  CREATE TABLE public.lesson_review_quizzes (homework_id uuid PRIMARY KEY, report_id uuid, questions jsonb NOT NULL);
`);
const sql = readFileSync(FILE, "utf8");
await db.exec(sql);
let again = null;
try { await db.exec(sql); } catch (e) { again = e.message; }
ok("installs, and a second time", again === null, again ?? "");

const q = async (s, p) => (await db.query(s, p)).rows;
async function as(uid, fn, role = "authenticated") {
  await db.exec("BEGIN");
  await db.query(`SELECT set_config('test.uid', $1, true)`, [uid ?? ""]);
  if (role) await db.exec(`SET LOCAL ROLE ${role}`);
  try { const out = await fn(); await db.exec("COMMIT"); return out; } catch (e) { await db.exec("ROLLBACK"); throw e; }
}
const tryAs = async (uid, s, p, role) => { try { await as(uid, () => db.query(s, p), role); return null; } catch (e) { return e.message; } };
const callAs = async (uid, s, p, role) => (await as(uid, () => db.query(s, p), role)).rows[0];

const U_ADMIN = "00000000-0000-4000-8000-0000000000a1", U_VIC = "00000000-0000-4000-8000-0000000000b1";
const U_CLAY = "00000000-0000-4000-8000-0000000000b2", U_FAM = "00000000-0000-4000-8000-0000000000c1";
await q(`INSERT INTO public.user_roles VALUES ($1, 'admin'), ($2, 'teacher'), ($3, 'teacher'), ($4, 'family')`, [U_ADMIN, U_VIC, U_CLAY, U_FAM]);
const [{ id: VENUS }] = await q(`INSERT INTO public.classes (name, teacher_user) VALUES ('Venus', $1) RETURNING id`, [U_VIC]);
const [{ id: STARS }] = await q(`INSERT INTO public.classes (name, teacher_user) VALUES ('Stars', $1) RETURNING id`, [U_CLAY]);
const lesson = async (cls, date, time = "17:30") => (await q(`INSERT INTO public.sessions (class_id, date, start_time) VALUES ($1, $2, $3) RETURNING id`, [cls, date, time]))[0].id;
const report = async (sid, cls, { approved = true, quiz = 8 } = {}) => {
  const hw = quiz ? crypto.randomUUID() : null;
  const [{ id }] = await q(`INSERT INTO public.lesson_reports (session_id, class_id, approved_at, review_homework_id) VALUES ($1, $2, $3, $4) RETURNING id`,
    [sid, cls, approved ? new Date().toISOString() : null, hw]);
  if (quiz) await q(`INSERT INTO public.lesson_review_quizzes (homework_id, report_id, questions) VALUES ($1, $2, $3)`,
    [hw, id, JSON.stringify(Array.from({ length: quiz }, (_, k) => ({ id: `q${k + 1}` })))]);
  return id;
};
// Venus: 30 Nov (approved, quiz), 3 Dec (approved, quiz), 7 Dec (approved, quiz), 8 Dec (draft only), 9 Dec (approved, NO quiz),
// 10 Dec (today's lesson, also with its own approved quiz: not the one it started with).
const S30 = await lesson(VENUS, "2026-11-30"), S3 = await lesson(VENUS, "2026-12-03"), S7 = await lesson(VENUS, "2026-12-07");
const S8 = await lesson(VENUS, "2026-12-08"), S9 = await lesson(VENUS, "2026-12-09"), S10 = await lesson(VENUS, "2026-12-10");
await report(S30, VENUS); await report(S3, VENUS, { quiz: 10 });
const R7 = await report(S7, VENUS, { quiz: 8 });
await report(S8, VENUS, { approved: false }); await report(S9, VENUS, { quiz: 0 }); await report(S10, VENUS, { quiz: 9 });
const STARS_TODAY = await lesson(STARS, "2026-12-10");
const STARS_FIRST = await lesson(STARS, "2026-12-01");
await report(STARS_FIRST, STARS, { quiz: 0 });

console.log("=== which quiz a lesson started with ===");
const read = async (uid, sid) => (await callAs(uid, `SELECT public.lesson_quiz_feel($1) j`, [sid])).j;
eq("Venus on 10 Dec started with the 7 Dec quiz (not the 8 Dec draft, not 9 Dec with no quiz, not its own)",
  await read(U_VIC, S10), { report_id: R7, lesson_date: "2026-12-07", questions: 8, feel: null, set_at: null });
eq("a class whose earlier lessons have no quiz: nothing to ask", await read(U_CLAY, STARS_TODAY), { report_id: null });

console.log("=== who may ===");
refused("anon cannot ask", await tryAs(null, `SELECT public.lesson_quiz_feel($1)`, [S10], "anon"), /permission denied/);
refused("a family cannot ask", await tryAs(U_FAM, `SELECT public.lesson_quiz_feel($1)`, [S10]), /Only a teacher of this class or an admin/);
refused("another class's teacher cannot ask", await tryAs(U_CLAY, `SELECT public.lesson_quiz_feel($1)`, [S10]), /Only a teacher of this class or an admin/);
refused("another class's teacher cannot set it", await tryAs(U_CLAY, `SELECT public.lesson_quiz_feel_set($1, 1::smallint)`, [S10]), /Only a teacher of this class or an admin/);
refused("a family cannot set it", await tryAs(U_FAM, `SELECT public.lesson_quiz_feel_set($1, 1::smallint)`, [S10]), /Only a teacher of this class or an admin/);
eq("an admin can ask", (await read(U_ADMIN, S10)).report_id, R7);

console.log("=== the teacher's word ===");
const set = async (uid, sid, v) => (await callAs(uid, `SELECT public.lesson_quiz_feel_set($1, $2::smallint) j`, [sid, v])).j;
eq("the class's teacher says too easy", (await set(U_VIC, S10, 1)).feel, 1);
eq("it is kept against the 7 Dec report, said in the 10 Dec lesson, by the teacher",
  await q(`SELECT report_id, class_id, feel, said_in_session, set_by FROM public.lesson_quiz_feels`), [{ report_id: R7, class_id: VENUS, feel: 1, said_in_session: S10, set_by: U_VIC }]);
eq("an admin changes it to about right: one row, the new word", [(await set(U_ADMIN, S10, 0)).feel, (await q(`SELECT count(*)::int n FROM public.lesson_quiz_feels`))[0].n], [0, 1]);
eq("too hard", (await set(U_VIC, S10, -1)).feel, -1);
refused("anything but -1, 0, 1 is refused", await tryAs(U_VIC, `SELECT public.lesson_quiz_feel_set($1, 2::smallint)`, [S10]), /feel is -1 \(too hard\), 0 \(about right\) or 1 \(too easy\)/);
eq("null takes it back", [(await set(U_VIC, S10, null)).feel, (await q(`SELECT count(*)::int n FROM public.lesson_quiz_feels`))[0].n], [null, 0]);
refused("a lesson with no earlier quiz cannot be set", await tryAs(U_CLAY, `SELECT public.lesson_quiz_feel_set($1, 1::smallint)`, [STARS_TODAY]), /did not start with a quiz from an earlier lesson/);
refused("no such lesson", await tryAs(U_VIC, `SELECT public.lesson_quiz_feel($1)`, ["00000000-0000-4000-8000-00000000dead"]), /No such lesson/);

console.log("=== who can read the table ===");
await set(U_VIC, S10, 1);
const seen = async (uid, role) => (await as(uid, () => db.query(`SELECT report_id FROM public.lesson_quiz_feels`), role)).rows.length;
eq("the class's teacher and an admin see the row; another class's teacher and a family see none",
  [await seen(U_VIC), await seen(U_ADMIN), await seen(U_CLAY), await seen(U_FAM)], [1, 1, 0, 0]);
refused("anon cannot read the table", await tryAs(null, `SELECT * FROM public.lesson_quiz_feels`, [], "anon"), /permission denied/);
refused("nobody signed in writes the table directly", await tryAs(U_VIC, `INSERT INTO public.lesson_quiz_feels (report_id, class_id, feel) VALUES ($1, $2, 1)`, [R7, VENUS]), /permission denied/);
refused("the inner helper is not for signed-in people", await tryAs(U_VIC, `SELECT * FROM public.lesson_quiz_feel__quiz_of($1)`, [S10]), /permission denied/);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
