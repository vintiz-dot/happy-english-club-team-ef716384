// Home Missions: the database side, supabase/migrations/20261211140000_arcade_missions.sql (owner, 11 Dec 2026:
// the arcade's games on the teacher's question sets, set for home by the teacher; "only the teacher can assign a
// game").
//
// Holds:
//   - it installs, and a second time, over the arcade's first migration;
//   - a child (or their family) gets a mission's questions ONLY while the teacher's assignment is open, for home,
//     with a set, and the child is in that class today; nobody else gets them, and the table of sets stays closed;
//   - a finished game is kept through the function only, held to what a game can bring, at most thirty a day;
//   - the teacher of the class reads who has played; the child and the family read the child's own games; another
//     class's teacher, another child and a visitor read nothing; nobody writes or changes a row directly;
//   - the child's page is told each assignment's id, its set's name and how often the child has played, and still
//     no question and no answer;
//   - the microphone's daily limit is one limit for the older home games and the missions together;
//   - no class points and no money are written.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const args = process.argv.slice(2);
const FIRST_FILE = args.find((f) => f.includes("speak_games")), COACH_FILE = args.find((f) => f.includes("speak_grammar_coach")), ARCADE_FILE = args.find((f) => f.includes("arcade_games")), MINE_FILE = args.find((f) => f.includes("arcade_missions"));
if (!FIRST_FILE || !COACH_FILE || !ARCADE_FILE || !MINE_FILE) { console.log("usage: arcade-missions-db.test.mjs <speak_games.sql> <speak_grammar_coach.sql> <arcade_games.sql> <arcade_missions.sql>"); console.log("0 passed, 1 failed"); process.exit(1); }
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want),
  JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
const refused = (n, r, like) => ok(n, r.err !== null && (!like || like.test(r.err)), r.err === null ? "it was allowed" : r.err);
const allowed = (n, r) => ok(n, r.err === null, r.err ?? "");

// the same stand-in for production's tables and rules as arcade-db.test.mjs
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
const ADMIN = "11111111-1111-1111-1111-111111111111";
const T1 = "22222222-2222-2222-2222-222222222222";
const T2 = "33333333-3333-3333-3333-333333333333";
const KID_USER = "44444444-4444-4444-4444-444444444444";
const MUM = "55555555-5555-5555-5555-555555555555";
const OTHER_KID_USER = "66666666-6666-6666-6666-666666666666";
const NOBODY = "77777777-7777-7777-7777-777777777777"; // signed in, asked to be a teacher, holds no role

const db = new PGlite();
await db.exec(PRELUDE);
await db.exec(`INSERT INTO public.user_roles VALUES ('${ADMIN}','admin'), ('${T1}','teacher'), ('${T2}','teacher'), ('${KID_USER}','student'), ('${MUM}','student'), ('${OTHER_KID_USER}','student')`);
const MINE = readFileSync(MINE_FILE, "utf8");
await db.exec(readFileSync(FIRST_FILE, "utf8"));
await db.exec(readFileSync(COACH_FILE, "utf8"));
await db.exec(readFileSync(ARCADE_FILE, "utf8"));

const q = async (s, p) => (await db.query(s, p)).rows;
async function as(uid, fn, role = "authenticated") {
  await db.exec("BEGIN");
  await db.query(`SELECT set_config('test.uid', $1, true)`, [uid ?? ""]);
  await db.exec(`SET LOCAL ROLE ${role}`);
  try { const r = await fn(); await db.exec("COMMIT"); return r; } catch (e) { await db.exec("ROLLBACK"); throw e; }
}
const run = async (uid, s, p, role) => { try { return { rows: (await as(uid, () => db.query(s, p), role)).rows, err: null }; } catch (e) { return { rows: null, err: e.message }; } };

const [{ id: VENUS }] = await q(`INSERT INTO public.classes (name, teacher_user) VALUES ('Venus', $1) RETURNING id`, [T1]);
const [{ id: MARS }] = await q(`INSERT INTO public.classes (name, teacher_user) VALUES ('Mars', $1) RETURNING id`, [T2]);
const [{ id: FAM }] = await q(`INSERT INTO public.families (primary_user_id) VALUES ($1) RETURNING id`, [MUM]);
const [{ id: KID }] = await q(`INSERT INTO public.students (full_name, linked_user_id, family_id) VALUES ('Linh', $1, $2) RETURNING id`, [KID_USER, FAM]);
const [{ id: OTHER }] = await q(`INSERT INTO public.students (full_name, linked_user_id) VALUES ('Bao', $1) RETURNING id`, [OTHER_KID_USER]);
const [{ id: LEFT }] = await q(`INSERT INTO public.students (full_name) VALUES ('Left last term') RETURNING id`);
await q(`INSERT INTO public.enrollments (student_id, class_id) VALUES ($1, $2), ($3, $4)`, [KID, VENUS, OTHER, MARS]);
await q(`INSERT INTO public.enrollments (student_id, class_id, end_date) VALUES ($1, $2, '2026-06-30')`, [LEFT, VENUS]);


const QS = [
  { id: "q1", q: "What is it?", type: "say", answer: "It's a cat.", accept: ["a cat"], options: [], explain: "One cat, two cats.", picture: "", level: 1, seconds: null, keywords: [], by: null },
  { id: "q2", q: "She ___ to school.", type: "choose", answer: "goes", accept: [], options: ["go", "goes", "going"], explain: "He, she, it: add -es.", picture: "", level: 2, seconds: null, keywords: [], by: null },
];
const [{ id: SET1 }] = (await run(T1, `INSERT INTO public.arcade_sets (title, questions) VALUES ('Unit 3 review', $1::jsonb) RETURNING id`, [JSON.stringify(QS)])).rows;
const give = (uid, cls, game, place, set, due = null) =>
  run(uid, `INSERT INTO public.arcade_assignments (class_id, game, place, set_id, due_on, shift, answers) VALUES ($1, $2, $3, $4, $5, -1, 'quiet') RETURNING id`, [cls, game, place, set, due]);
const A_DASH = (await give(T1, VENUS, "lane_dash", "home", SET1, "2026-12-18")).rows[0].id;   // a mission
const A_CLASS = (await give(T1, VENUS, "crew_run", "class", SET1)).rows[0].id;                 // the class screen: not a mission
const A_SPRINT = (await give(T1, VENUS, "sprint", "home", null)).rows[0].id;                   // an older home game: no set, not a mission
const A_MARS = (await give(T2, MARS, "lane_dash", "home", SET1)).rows[0].id;                   // another class's mission

console.log("the migration");
{
  let a = null, b = null;
  try { await db.exec(MINE); } catch (e) { a = e.message; }
  try { await db.exec(MINE); } catch (e) { b = e.message; }
  ok("installs", a === null, a ?? "");
  ok("installs a second time", b === null, b ?? "");
  const can = async (who, fn) => (await q(`SELECT has_function_privilege($1, $2, 'EXECUTE') AS can`, [who, fn]))[0].can;
  const FIN = "public.arcade_mission_finish(uuid, uuid, integer, integer, integer, integer, integer)";
  eq("a browser cannot call the inner checks; a signed-in user can ask for a mission and keep a game; a visitor can do neither",
    [await can("authenticated", "public.arcade__mission(uuid, uuid)"), await can("authenticated", "public.arcade__mic_left(uuid)"), await can("authenticated", "public.arcade_mission(uuid, uuid)"), await can("authenticated", FIN),
      await can("anon", "public.arcade_mission(uuid, uuid)"), await can("anon", FIN), await can("anon", "public.arcade_assigned(uuid)"), await can("anon", "public.arcade_mission_limits()")],
    [false, false, true, true, false, false, false, false]);
  eq("row-level security is on for the games kept", (await q(`SELECT relrowsecurity FROM pg_class WHERE relname = 'arcade_mission_plays'`))[0].relrowsecurity, true);
  eq("a signed-in user may only read that table; a visitor holds no right on it",
    [(await q(`SELECT privilege_type FROM information_schema.role_table_grants WHERE grantee = 'authenticated' AND table_name = 'arcade_mission_plays' ORDER BY 1`)).map((r) => r.privilege_type),
      (await q(`SELECT count(*)::int AS n FROM information_schema.role_table_grants WHERE grantee = 'anon' AND table_name = 'arcade_mission_plays'`))[0].n],
    [["SELECT"], 0]);
  ok("the file writes no class points and touches no money", !/point_transactions|invoice|payment|tuition|payroll/i.test(MINE.replace(/^\s*--.*$/gm, "")));
}

const mission = (uid, student, a) => run(uid, `SELECT public.arcade_mission($1, $2) AS r`, [student, a]);
const finish = (uid, student, a, o = {}) => run(uid, `SELECT public.arcade_mission_finish($1, $2, $3, $4, $5, $6, $7) AS r`, [student, a, o.seconds ?? 300, o.mic ?? 0, o.asked ?? 8, o.right ?? 6, o.gems ?? 900]);
const kept = async () => (await q(`SELECT count(*)::int AS n FROM public.arcade_mission_plays`))[0].n;

console.log("a mission's questions");
{
  const m = (await mission(KID_USER, KID, A_DASH)).rows?.[0]?.r;
  eq("the child gets the mission: the game, the set's name, the teacher's choices, the date", [m?.id, m?.class_id, m?.game, m?.title, m?.shift, m?.answers, m?.clock, m?.due_on], [A_DASH, VENUS, "lane_dash", "Unit 3 review", -1, "quiet", "auto", "2026-12-18"]);
  eq("with its questions, answers and explanations (the game judges on the device)", [m?.questions?.length, m?.questions?.[0]?.answer, m?.questions?.[1]?.explain], [2, "It's a cat.", "He, she, it: add -es."]);
  eq("nothing played yet, a whole day's microphone left, and the limits", [m?.plays, m?.class_gems, m?.mic_left, m?.limits?.plays_a_day], [0, 0, 900, 30]);
  eq("the parent gets the same", (await mission(MUM, KID, A_DASH)).rows?.[0]?.r?.questions?.length, 2);
  refused("another child cannot ask in this child's name", await mission(OTHER_KID_USER, KID, A_DASH), /not your child/);
  refused("a teacher's login is not the child's (the teacher plays from the Games page)", await mission(T1, KID, A_DASH), /not your child/);
  refused("a child of another class cannot take this class's mission", await mission(OTHER_KID_USER, OTHER, A_DASH), /not in this class now/);
  refused("a game set for the class screen is not a mission", await mission(KID_USER, KID, A_CLASS), /Your teacher has not set this game/);
  refused("an older home game has no question set to hand out", await mission(KID_USER, KID, A_SPRINT), /Your teacher has not set this game/);
  refused("an assignment that does not exist", await mission(KID_USER, KID, "99999999-9999-9999-9999-999999999999"), /Your teacher has not set this game/);
  refused("a visitor", await run(null, `SELECT public.arcade_mission($1, $2)`, [KID, A_DASH], "anon"), /permission denied/);
  refused("no child named", await mission(KID_USER, null, A_DASH), /not your child/);
  eq("the table of sets itself stays closed to the child and the parent", [(await run(KID_USER, `SELECT id FROM public.arcade_sets`)).rows.length, (await run(MUM, `SELECT id FROM public.arcade_sets`)).rows.length], [0, 0]);
}

console.log("a finished game");
{
  const r = (await finish(KID_USER, KID, A_DASH, { seconds: 310, mic: 120, asked: 8, right: 6, gems: 900 })).rows?.[0]?.r;
  eq("the child's game is kept: the first, with what the class has brought home", [r?.first, r?.asked, r?.right, r?.gems, r?.plays, r?.class_gems], [true, 8, 6, 900, 1, 900]);
  const second = (await finish(MUM, KID, A_DASH, { asked: 8, right: 9, gems: 99999, seconds: 999999, mic: 999999 })).rows?.[0]?.r;
  eq("a second, from the parent's login, is held to what a game can bring", [second?.first, second?.right, second?.gems, second?.plays, second?.class_gems], [false, 8, 3200, 2, 4100]);
  const row = (await q(`SELECT game, class_id, seconds, mic_seconds, saved_by, day = (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS today FROM public.arcade_mission_plays ORDER BY played_at DESC, gems DESC LIMIT 1`))[0];
  eq("the row names the game and class from the ASSIGNMENT, who saved it, the day in Hanoi, and no more than an hour", [row.game, row.class_id, row.seconds, row.mic_seconds, row.saved_by, row.today], ["lane_dash", VENUS, 3600, 3600, MUM, true]);
  refused("a game with no question answered is not kept", await finish(KID_USER, KID, A_DASH, { asked: 0, right: 0, gems: 0 }), /No question was answered/);
  refused("another child cannot keep a game in this child's name", await finish(OTHER_KID_USER, KID, A_DASH), /not your child/);
  refused("nor the teacher", await finish(T1, KID, A_DASH), /not your child/);
  refused("a class-screen game is not kept as a mission", await finish(KID_USER, KID, A_CLASS), /Your teacher has not set this game/);
  refused("nor another class's mission", await finish(KID_USER, KID, A_MARS), /not in this class now/);
  refused("a visitor keeps nothing", await run(null, `SELECT public.arcade_mission_finish($1, $2, 1, 0, 1, 1, 1)`, [KID, A_DASH], "anon"), /permission denied/);
  refused("nobody writes a row directly: not the child", await run(KID_USER, `INSERT INTO public.arcade_mission_plays (assignment_id, class_id, student_id, game, day, asked, rights, gems) VALUES ($1, $2, $3, 'lane_dash', current_date, 8, 8, 9999)`, [A_DASH, VENUS, KID]), /permission denied/);
  refused("not the teacher", await run(T1, `INSERT INTO public.arcade_mission_plays (assignment_id, class_id, student_id, game, day, asked, rights, gems) VALUES ($1, $2, $3, 'lane_dash', current_date, 8, 8, 9999)`, [A_DASH, VENUS, KID]), /permission denied/);
  refused("nor changes one", await run(KID_USER, `UPDATE public.arcade_mission_plays SET gems = 99999`), /permission denied/);
  refused("nor deletes one", await run(T1, `DELETE FROM public.arcade_mission_plays`), /permission denied/);
  eq("two games are kept", await kept(), 2);
  eq("no class points were written", (await q(`SELECT count(*)::int AS n FROM public.point_transactions`))[0].n, 0);
}

console.log("who reads the games kept");
{
  const n = async (uid) => (await run(uid, `SELECT id FROM public.arcade_mission_plays`)).rows.length;
  allowed("a child of the other class plays that class's mission", await finish(OTHER_KID_USER, OTHER, A_MARS, { gems: 500 }));
  eq("the class's teacher reads the class's; the other teacher theirs; the admin all; the child and the parent the child's own; the other child only theirs",
    [await n(T1), await n(T2), await n(ADMIN), await n(KID_USER), await n(MUM), await n(OTHER_KID_USER), await n(NOBODY)], [2, 1, 3, 2, 2, 1, 0]);
  refused("a visitor reads nothing", await run(null, `SELECT id FROM public.arcade_mission_plays`, [], "anon"), /permission denied/);
  eq("what one class brought home does not count for another", (await mission(KID_USER, KID, A_DASH)).rows[0].r.class_gems, 4100);
}

console.log("what a child's page is told");
{
  const told = (await run(KID_USER, `SELECT public.arcade_assigned($1) AS r`, [KID])).rows[0].r;
  const dash = told.find((r) => r.game === "lane_dash"), sprint = told.find((r) => r.game === "sprint");
  eq("the mission: its id, the set's name, played twice", [dash?.id, dash?.title, dash?.done, dash?.place, dash?.due_on], [A_DASH, "Unit 3 review", 2, "home", "2026-12-18"]);
  eq("an older home game: no set, never played as a mission", [sprint?.id, sprint?.title, sprint?.done], [A_SPRINT, null, 0]);
  ok("and still no question and no answer", !/cat|goes|explain|questions/.test(JSON.stringify(told)));
  eq("the class's teacher may still ask, and is told the child's count", (await run(T1, `SELECT public.arcade_assigned($1) AS r`, [KID])).rows[0].r.find((r) => r.game === "lane_dash")?.done, 2);
  refused("another child still may not", await run(OTHER_KID_USER, `SELECT public.arcade_assigned($1) AS r`, [KID]), /not your child/);
}

console.log("the microphone's day");
{
  // 3600 s of mission microphone were reported above (held to the game's hour): nothing is left today
  eq("the mission's own microphone time counts", (await mission(KID_USER, KID, A_DASH)).rows[0].r.mic_left, 0);
  await q(`UPDATE public.arcade_mission_plays SET mic_seconds = 100 WHERE student_id = $1 AND mic_seconds = 3600`, [KID]);
  eq("120 s and 100 s of missions leave 680 s", (await mission(KID_USER, KID, A_DASH)).rows[0].r.mic_left, 680);
  await q(`INSERT INTO public.speak_plays (student_id, class_id, game, place, day, seconds) VALUES ($1, $2, 'sprint', 'home', (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date, 500), ($1, $2, 'showdown', 'class', (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date, 2000)`, [KID, VENUS]);
  eq("the older home games share the same limit; a game in class does not count", (await mission(KID_USER, KID, A_DASH)).rows[0].r.mic_left, 180);
  await q(`UPDATE public.arcade_mission_plays SET day = day - 1 WHERE student_id = $1`, [KID]);
  eq("yesterday's missions do not count today", (await mission(KID_USER, KID, A_DASH)).rows[0].r.mic_left, 400);
  eq("another child's day is their own", (await mission(OTHER_KID_USER, OTHER, A_MARS)).rows[0].r.mic_left, 900);
}

console.log("a day's limit, and taking a mission away");
{
  await q(`INSERT INTO public.arcade_mission_plays (assignment_id, class_id, student_id, game, day, asked, rights, gems, saved_by)
           SELECT $1, $2, $3, 'lane_dash', (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date, 8, 4, 100, $4 FROM generate_series(1, 29)`, [A_DASH, VENUS, KID, KID_USER]);
  allowed("the thirtieth game of the day is kept", await finish(KID_USER, KID, A_DASH));
  refused("the thirty-first is not", await finish(KID_USER, KID, A_DASH), /enough games for today/);
  allowed("another child is not held by it", await finish(OTHER_KID_USER, OTHER, A_MARS));
  await q(`DELETE FROM public.arcade_mission_plays WHERE student_id = $1 AND day = (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date`, [KID]);
  eq("the teacher takes the mission away", (await run(T1, `UPDATE public.arcade_assignments SET ended_at = now() WHERE id = $1 RETURNING id`, [A_DASH])).rows?.length, 1);
  refused("its questions are no longer handed out", await mission(KID_USER, KID, A_DASH), /Your teacher has not set this game/);
  refused("and a game of it is no longer kept", await finish(KID_USER, KID, A_DASH), /Your teacher has not set this game/);
  eq("the games already kept stay for the teacher", await (async () => (await run(T1, `SELECT id FROM public.arcade_mission_plays`)).rows.length)(), 2);
  const again = (await give(T1, VENUS, "lane_dash", "home", SET1)).rows?.[0]?.id;
  allowed("set again, it plays again", await mission(KID_USER, KID, again));
  await q(`UPDATE public.enrollments SET end_date = '2026-06-30' WHERE student_id = $1`, [KID]);
  refused("a child who has left the class gets nothing", await mission(KID_USER, KID, again), /not in this class now/);
  await q(`UPDATE public.enrollments SET end_date = NULL WHERE student_id = $1`, [KID]);
  await as(ADMIN, () => db.query(`DELETE FROM public.arcade_sets WHERE id = $1`, [SET1]));
  refused("if the set is ever deleted the mission stops, in plain words", await mission(KID_USER, KID, again), /Your teacher has not set this game/);
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
