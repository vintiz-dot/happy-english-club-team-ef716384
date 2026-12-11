// Grammar Coach: the database side, supabase/migrations/20261211120000_speak_grammar_coach.sql (owner, 11 Dec 2026).
//
// The Coach is a fourth speaking game and its tasks are ordinary spoken tasks, so the only thing the database
// learns is the game's name. Holds:
//   - before the migration 'grammar' is refused as an unknown game (so the page's save fails loudly, not quietly);
//   - it installs, and a second time;
//   - speak__apply is the first migration's function word for word, with 'grammar' added to its one list;
//   - a Coach game is saved at home like any other: the play row, 5 class points per task said right, the box of
//     each task (a "choose it" task has its own id), a best score of its own;
//   - an unknown game is still refused, by the function and by the table; Team Showdown is still not a home game;
//   - a teacher of the class may save a Coach game run in class; another class's teacher may not.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const FIRST_FILE = process.argv.slice(2).find((f) => f.includes("speak_games"));
const MINE_FILE = process.argv.slice(2).find((f) => f.includes("speak_grammar_coach"));
if (!FIRST_FILE || !MINE_FILE) { console.log("usage: speak-coach-db.test.mjs <speak_games.sql> <speak_grammar_coach.sql>"); console.log("0 passed, 1 failed"); process.exit(1); }
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want),
  JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
const refused = (n, r, like) => ok(n, r.err !== null && (!like || like.test(r.err)), r.err === null ? "it was allowed" : r.err);

// the same stand-in for production's tables and rules as speak-games-db.test.mjs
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
  CREATE TABLE public.families (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), primary_user_id uuid);
  CREATE TABLE public.students (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), full_name text NOT NULL,
    linked_user_id uuid, secondary_user_id uuid, family_id uuid);
  CREATE TABLE public.classes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, teacher_user uuid);
  CREATE TABLE public.enrollments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), student_id uuid, class_id uuid,
    start_date date NOT NULL DEFAULT '2026-01-01', end_date date);
  CREATE FUNCTION public.is_teacher_of_class(user_id uuid, class_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
    $f$ SELECT EXISTS (SELECT 1 FROM public.classes c WHERE c.id = is_teacher_of_class.class_id AND c.teacher_user = is_teacher_of_class.user_id) $f$;
  -- production's rule, word for word
  CREATE FUNCTION public.can_view_student(student_id uuid, user_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
    $f$ SELECT EXISTS (SELECT 1 FROM public.students s WHERE s.id = student_id AND (s.linked_user_id = user_id OR s.secondary_user_id = user_id
          OR EXISTS (SELECT 1 FROM public.families f WHERE f.id = s.family_id AND f.primary_user_id = user_id))) $f$;
  GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role), public.is_teacher_of_class(uuid, uuid), public.can_view_student(uuid, uuid) TO authenticated;
  CREATE TABLE public.point_transactions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), student_id uuid NOT NULL, class_id uuid NOT NULL,
    points integer NOT NULL, type text NOT NULL, date date NOT NULL, month text, created_by uuid, notes text, created_at timestamptz DEFAULT now(),
    CONSTRAINT point_transactions_type_check CHECK (type IN ('homework', 'participation', 'adjustment', 'correction',
                  'reading_theory', 'vocabulary_quiz', 'early_submission', 'engagement')));
`;
const T1 = "22222222-2222-2222-2222-222222222222";
const T2 = "33333333-3333-3333-3333-333333333333";
const KID_USER = "44444444-4444-4444-4444-444444444444";
const MUM = "55555555-5555-5555-5555-555555555555";

const db = new PGlite();
await db.exec(PRELUDE);
await db.exec(`INSERT INTO public.user_roles VALUES ('${T1}','teacher'), ('${T2}','teacher'), ('${KID_USER}','student'), ('${MUM}','student')`);
const FIRST = readFileSync(FIRST_FILE, "utf8"), MINE = readFileSync(MINE_FILE, "utf8");
await db.exec(FIRST);

const q = async (s, p) => (await db.query(s, p)).rows;
async function as(uid, fn, role = "authenticated") {
  await db.exec("BEGIN");
  await db.query(`SELECT set_config('test.uid', $1, true)`, [uid ?? ""]);
  await db.exec(`SET LOCAL ROLE ${role}`);
  try { const r = await fn(); await db.exec("COMMIT"); return r; } catch (e) { await db.exec("ROLLBACK"); throw e; }
}
const run = async (uid, s, p, role) => { try { return { rows: (await as(uid, () => db.query(s, p), role)).rows, err: null }; } catch (e) { return { rows: null, err: e.message }; } };

const [{ id: VENUS }] = await q(`INSERT INTO public.classes (name, teacher_user) VALUES ('Venus', $1) RETURNING id`, [T1]);
const [{ id: FAM }] = await q(`INSERT INTO public.families (primary_user_id) VALUES ($1) RETURNING id`, [MUM]);
const [{ id: KID }] = await q(`INSERT INTO public.students (full_name, linked_user_id, family_id) VALUES ('Linh', $1, $2) RETURNING id`, [KID_USER, FAM]);
const [{ id: SIB }] = await q(`INSERT INTO public.students (full_name, family_id) VALUES ('Minh', $1) RETURNING id`, [FAM]);
await q(`INSERT INTO public.enrollments (student_id, class_id) VALUES ($1, $2), ($3, $2)`, [KID, VENUS, SIB]);

const finish = (uid, student, cls, game, answers, o = {}) =>
  run(uid, `SELECT public.speak_finish($1, $2, $3, $4, $5, $6, $7::jsonb) AS r`, [student, cls, game, o.seconds ?? 240, o.score ?? 900, o.coins ?? 0, JSON.stringify(answers)]);
const A = (id, level, okk, stars = 2) => ({ id, level, ok: okk, stars });
// one play of a rule: two said back, three chosen (one missed), two fixed
const lesson = [A("d1:echo:aa", 30, true, 3), A("d1:echo:ab", 33, true, 2), A("d1:gap:g1", 46, true, 2), A("d1:gap:g2", 46, false), A("d1:gap:g3", 56, true, 2), A("d1:fix:f1", 60, true, 3), A("d1:fix:f2", 62, true, 1)];

console.log("before the migration");
refused("'grammar' is an unknown game", await finish(KID_USER, KID, VENUS, "grammar", lesson), /Unknown game/);
eq("and nothing was saved", (await q(`SELECT count(*)::int AS n FROM public.speak_plays`))[0].n, 0);

console.log("the migration");
{
  let a = null, b = null;
  try { await db.exec(MINE); } catch (e) { a = e.message; }
  try { await db.exec(MINE); } catch (e) { b = e.message; }
  ok("installs", a === null, a ?? "");
  ok("installs a second time", b === null, b ?? "");
  const body = (sql) => { const i = sql.indexOf("CREATE OR REPLACE FUNCTION public.speak__apply("); return i < 0 ? null : sql.slice(i, sql.indexOf("$$;", i) + 3); };
  const first = body(FIRST), mine = body(MINE);
  ok("speak__apply is the first migration's, word for word, with 'grammar' added to its one list of games",
    !!first && !!mine && mine === first.replace("('sprint', 'treasure', 'showdown', 'talk')", "('sprint', 'treasure', 'showdown', 'talk', 'grammar')") && mine !== first);
  ok("it makes no new table, function, policy or grant", !/CREATE TABLE|CREATE POLICY|\bGRANT\b|CREATE (OR REPLACE )?FUNCTION public\.(?!speak__apply\()/.test(MINE));
  const still = await q(`SELECT has_function_privilege('authenticated', 'public.speak__apply(uuid, uuid, text, text, integer, integer, integer, jsonb, uuid)', 'EXECUTE') AS can`);
  eq("the inner function is still not callable by a signed-in user", still[0].can, false);
}

console.log("a Coach game at home");
{
  const r = (await finish(KID_USER, KID, VENUS, "grammar", lesson, { score: 900, coins: 120, seconds: 240 })).rows?.[0]?.r;
  ok("it is saved", !!r, "refused");
  eq("tasks, right answers and stars are counted", [r?.tasks, r?.rights, r?.stars], [7, 6, 13]);
  eq("class points: 5 per task said right, as in every speaking game", r?.points_awarded, 30);
  eq("the streak starts and the score is this game's first best", [r?.streak, r?.new_best], [1, true]);
  const play = await q(`SELECT game, place, tasks, rights, points FROM public.speak_plays WHERE student_id = $1`, [KID]);
  eq("the play is filed under its own name", play, [{ game: "grammar", place: "home", tasks: 7, rights: 6, points: 30 }]);
  const boxes = await q(`SELECT item_id, box FROM public.speak_mastery WHERE student_id = $1 ORDER BY item_id`, [KID]);
  eq("every task has its box: the missed 'choose it' is at 0, the others at 1", boxes.map((b) => [b.item_id, b.box]),
    [["d1:echo:aa", 1], ["d1:echo:ab", 1], ["d1:fix:f1", 1], ["d1:fix:f2", 1], ["d1:gap:g1", 1], ["d1:gap:g2", 0], ["d1:gap:g3", 1]]);
  const st = (await run(KID_USER, `SELECT public.speak_state($1, $2) AS r`, [KID, VENUS])).rows[0].r;
  eq("the Coach has a best score of its own beside the other games'", [st.best.grammar, st.best.sprint ?? null], [900, null]);
  const second = (await finish(MUM, KID, VENUS, "treasure", [A("d1:echo:aa", 30, true, 3)], { score: 100 })).rows[0].r;
  eq("the day's points are shared with the other games (30 + 5 of the 100 a day)", [second.points_awarded, second.points_today], [5, 35]);
}

console.log("what is still refused");
refused("an unknown game", await finish(KID_USER, KID, VENUS, "poker", lesson), /Unknown game/);
refused("Team Showdown at home", await finish(KID_USER, KID, VENUS, "showdown", lesson), /in class/);
{
  let err = null;
  try { await db.query(`INSERT INTO public.speak_plays (student_id, class_id, game, place, day) VALUES ($1, $2, 'poker', 'home', current_date)`, [KID, VENUS]); } catch (e) { err = e.message; }
  ok("the table itself refuses a game it does not know", err !== null && /speak_plays_game_check/.test(err), err ?? "it was allowed");
}

console.log("a Coach game run in class");
{
  const results = JSON.stringify([{ student_id: SIB, score: 300, answers: [A("d1:gap:g1", 46, true, 2), A("d1:fix:f1", 60, true, 2)] }]);
  refused("another class's teacher cannot save it", await run(T2, `SELECT public.speak_class_finish($1, 'grammar', 300, $2::jsonb) AS r`, [VENUS, results]), /Only a teacher/);
  const r = await run(T1, `SELECT public.speak_class_finish($1, 'grammar', 300, $2::jsonb) AS r`, [VENUS, results]);
  ok("the class's teacher can", r.err === null, r.err ?? "");
  eq("and the child who spoke gets the points", await q(`SELECT game, place, rights, points FROM public.speak_plays WHERE student_id = $1`, [SIB]), [{ game: "grammar", place: "class", rights: 2, points: 10 }]);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
