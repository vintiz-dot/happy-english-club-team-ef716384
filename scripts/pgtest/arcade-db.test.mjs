// The games arcade: the database side, supabase/migrations/20261211130000_arcade_games.sql (owner, 11 Dec 2026:
// "the teacher uploads a spreadsheet of questions", "all games must be accessible by the teacher and only the
// teacher can assign a game").
//
// Holds:
//   - it installs, and a second time;
//   - a teacher keeps question sets; a child, a parent and a signed-out visitor cannot make or read one; another
//     teacher does not see a set until it is assigned to a class of theirs; nobody can take a set over;
//   - only staff of a class assign its games (one open assignment a class, game and place), and end them;
//   - a class game is kept by staff of that class only, and no child or parent can read the plays;
//   - a child's page learns which games are set for the classes the child is in now, and nothing about other
//     classes or other children;
//   - ONLY THE TEACHER ASSIGNS: a home game (Speak Sprint, Treasure Talk, Grammar Coach) is refused until the
//     class's teacher has set it, is saved once set, and refused again once taken away; speak_finish is otherwise
//     the first migration's function word for word.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const args = process.argv.slice(2);
const FIRST_FILE = args.find((f) => f.includes("speak_games")), COACH_FILE = args.find((f) => f.includes("speak_grammar_coach")), MINE_FILE = args.find((f) => f.includes("arcade_games")), ONCE_FILE = args.find((f) => f.includes("count_once"));
if (!FIRST_FILE || !COACH_FILE || !MINE_FILE || !ONCE_FILE) { console.log("usage: arcade-db.test.mjs <speak_games.sql> <speak_grammar_coach.sql> <arcade_games.sql> <count_once.sql>"); console.log("0 passed, 1 failed"); process.exit(1); }
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want),
  JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
const refused = (n, r, like) => ok(n, r.err !== null && (!like || like.test(r.err)), r.err === null ? "it was allowed" : r.err);
const allowed = (n, r) => ok(n, r.err === null, r.err ?? "");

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
const FIRST = readFileSync(FIRST_FILE, "utf8"), COACH = readFileSync(COACH_FILE, "utf8"), MINE = readFileSync(MINE_FILE, "utf8");
await db.exec(FIRST);
await db.exec(COACH);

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

const finish = (uid, student, cls, game) =>
  run(uid, `SELECT public.speak_finish($1, $2, $3, 240, 900, 0, $4::jsonb) AS r`, [student, cls, game, JSON.stringify([{ id: "d1:echo:aa", level: 30, ok: true, stars: 3 }])]);
const plays = async () => (await q(`SELECT count(*)::int AS n FROM public.speak_plays`))[0].n;

console.log("before the migration");
allowed("a child plays a home game by themselves (what the owner asked to end)", await finish(KID_USER, KID, VENUS, "sprint"));
await q(`DELETE FROM public.speak_plays`);

console.log("the migration");
{
  let a = null, b = null;
  try { await db.exec(MINE); } catch (e) { a = e.message; }
  try { await db.exec(MINE); } catch (e) { b = e.message; }
  ok("installs", a === null, a ?? "");
  ok("installs a second time", b === null, b ?? "");
  const body = (sql) => { const i = sql.indexOf("CREATE OR REPLACE FUNCTION public.speak_finish("); return i < 0 ? null : sql.slice(i, sql.indexOf("$$;", i) + 3); };
  const first = body(FIRST), mine = body(MINE);
  const gate = `  IF p_game IN ('sprint', 'treasure', 'grammar', 'talk') AND NOT public.arcade__assigned(p_class, p_game, 'home') THEN\n    RAISE EXCEPTION 'Your teacher has not set this game for your class' USING ERRCODE = '42501';\n  END IF;\n`;
  ok("speak_finish is the first migration's, word for word, with the one new check before the save",
    !!first && !!mine && mine === first.replace("  RETURN public.speak__apply(", gate + "  RETURN public.speak__apply(") && mine !== first);
  const can = async (who, fn) => (await q(`SELECT has_function_privilege($1, $2, 'EXECUTE') AS can`, [who, fn]))[0].can;
  eq("a browser cannot call the inner check or the trigger; a signed-in user can ask what is set; a visitor cannot",
    [await can("authenticated", "public.arcade__assigned(uuid, text, text)"), await can("authenticated", "public.arcade_assigned(uuid)"), await can("anon", "public.arcade_assigned(uuid)"), await can("anon", "public.speak_finish(uuid, uuid, text, integer, integer, integer, jsonb)")],
    [false, true, false, false]);
  const rls = await q(`SELECT relname, relrowsecurity FROM pg_class WHERE relname IN ('arcade_sets', 'arcade_assignments', 'arcade_plays') ORDER BY 1`);
  eq("row-level security is on for all three tables", rls.map((r) => r.relrowsecurity), [true, true, true]);
  const anon = await q(`SELECT count(*)::int AS n FROM information_schema.role_table_grants WHERE grantee = 'anon' AND table_name LIKE 'arcade_%'`);
  eq("a signed-out visitor holds no right on them", anon[0].n, 0);
}

const QS = JSON.stringify([{ id: "q1", q: "What is it?", type: "say", answer: "It's a cat.", accept: ["a cat"], options: [], explain: "One cat, two cats.", picture: "", level: 1, seconds: null, keywords: [], by: null }]);
const addSet = (uid, title = "Unit 3 review", qs = QS) => run(uid, `INSERT INTO public.arcade_sets (title, questions) VALUES ($1, $2::jsonb) RETURNING id, created_by`, [title, qs]);

console.log("question sets");
let SET1;
{
  const made = await addSet(T1);
  allowed("a teacher keeps a set", made);
  SET1 = made.rows?.[0]?.id;
  eq("it is theirs", made.rows?.[0]?.created_by, T1);
  refused("a child cannot make one", await addSet(KID_USER), /row-level security/);
  refused("a parent cannot", await addSet(MUM), /row-level security/);
  refused("an account with no role cannot", await addSet(NOBODY), /row-level security/);
  refused("a signed-out visitor cannot", await run(null, `INSERT INTO public.arcade_sets (title, questions, created_by) VALUES ('x', $1::jsonb, $2)`, [QS, T1], "anon"), /permission denied/);
  refused("a set cannot be made in another teacher's name", await run(T2, `INSERT INTO public.arcade_sets (title, questions, created_by) VALUES ('x', $1::jsonb, $2)`, [QS, T1]), /row-level security/);
  refused("an empty set is refused", await addSet(T1, "Empty", "[]"), /check constraint/);
  refused("questions must be a list", await addSet(T1, "Odd", `{"a":1}`), /check constraint/);
  refused("a set needs a name", await addSet(T1, "   "), /check constraint/);
  eq("its teacher reads it; another teacher, a child, a parent do not; the admin does",
    [(await run(T1, `SELECT id FROM public.arcade_sets`)).rows.length, (await run(T2, `SELECT id FROM public.arcade_sets`)).rows.length, (await run(KID_USER, `SELECT id FROM public.arcade_sets`)).rows.length, (await run(MUM, `SELECT id FROM public.arcade_sets`)).rows.length, (await run(ADMIN, `SELECT id FROM public.arcade_sets`)).rows.length],
    [1, 0, 0, 0, 1]);
  refused("a visitor reads nothing", await run(null, `SELECT id FROM public.arcade_sets`, [], "anon"), /permission denied/);
  eq("another teacher's change touches nothing", (await run(T2, `UPDATE public.arcade_sets SET title = 'Mine now' WHERE id = $1 RETURNING id`, [SET1])).rows, []);
  eq("nor a child's delete", (await run(KID_USER, `DELETE FROM public.arcade_sets WHERE id = $1 RETURNING id`, [SET1])).rows, []);
  const renamed = await run(T1, `UPDATE public.arcade_sets SET title = 'Unit 3: animals', created_by = $2 WHERE id = $1 RETURNING title, created_by, updated_at > created_at AS touched`, [SET1, T2]);
  eq("its teacher renames it; the owner never changes; the change is dated", [renamed.rows?.[0]?.title, renamed.rows?.[0]?.created_by, renamed.rows?.[0]?.touched], ["Unit 3: animals", T1, true]);
}

console.log("assigning: only staff of the class");
const give = (uid, cls, game, place = "home", extra = {}) =>
  run(uid, `INSERT INTO public.arcade_assignments (class_id, game, place, set_id, due_on) VALUES ($1, $2, $3, $4, $5) RETURNING id`, [cls, game, place, extra.set ?? null, extra.due ?? null]);
let A_SPRINT;
{
  refused("a child cannot set a game for their class", await give(KID_USER, VENUS, "sprint"), /row-level security/);
  refused("a parent cannot", await give(MUM, VENUS, "sprint"), /row-level security/);
  refused("another class's teacher cannot", await give(T2, VENUS, "sprint"), /row-level security/);
  refused("a visitor cannot", await run(null, `INSERT INTO public.arcade_assignments (class_id, game, place, created_by) VALUES ($1, 'sprint', 'home', $2)`, [VENUS, T1], "anon"), /permission denied/);
  const a = await give(T1, VENUS, "sprint", "home", { due: "2026-12-18" });
  allowed("the class's teacher sets Speak Sprint for home, with a date", a);
  A_SPRINT = a.rows?.[0]?.id;
  refused("the same game is not set twice", await give(T1, VENUS, "sprint"), /duplicate key|unique/);
  allowed("the admin sets a class-screen mode with a question set, for any class", await give(ADMIN, MARS, "crew_run", "class", { set: SET1 }));
  refused("a game's name is a plain lowercase word", await give(T1, VENUS, "Crew Run!"), /check constraint/);
  refused("a place is class or home", await give(T1, VENUS, "treasure", "moon"), /check constraint/);
  eq("the teacher of the class a set was assigned to can now read that set", (await run(T2, `SELECT id FROM public.arcade_sets`)).rows.map((r) => r.id), [SET1]);
  eq("but still cannot change it", (await run(T2, `UPDATE public.arcade_sets SET title = 'x' WHERE id = $1 RETURNING id`, [SET1])).rows, []);
  eq("a child and a parent read no assignment rows directly", [(await run(KID_USER, `SELECT id FROM public.arcade_assignments`)).rows.length, (await run(MUM, `SELECT id FROM public.arcade_assignments`)).rows.length], [0, 0]);
  eq("a teacher reads their own class's only", (await run(T1, `SELECT game FROM public.arcade_assignments`)).rows.map((r) => r.game), ["sprint"]);
}

console.log("what a child's page is told");
const told = (uid, student) => run(uid, `SELECT public.arcade_assigned($1) AS r`, [student]);
{
  eq("the child: Speak Sprint for home, with its date", (await told(KID_USER, KID)).rows?.[0]?.r?.map((r) => [r.class_id, r.game, r.place, r.due_on, Object.keys(r).length]), [[VENUS, "sprint", "home", "2026-12-18", 4]]);
  eq("the parent is told the same", (await told(MUM, KID)).rows?.[0]?.r?.length, 1);
  eq("the class's teacher and the admin may ask too", [(await told(T1, KID)).rows?.[0]?.r?.length, (await told(ADMIN, KID)).rows?.[0]?.r?.length], [1, 1]);
  refused("another child may not ask about this one", await told(OTHER_KID_USER, KID), /not your child/);
  refused("another class's teacher may not", await told(T2, KID), /not your child/);
  refused("a visitor may not", await run(null, `SELECT public.arcade_assigned($1)`, [KID], "anon"), /permission denied/);
  eq("a child in another class sees that class's games, not Venus's", (await told(OTHER_KID_USER, OTHER)).rows?.[0]?.r?.map((r) => r.game), ["crew_run"]);
  eq("a child who left the class is told nothing", (await told(ADMIN, LEFT)).rows?.[0]?.r, []);
}

console.log("only the teacher assigns: home games");
{
  allowed("Speak Sprint is set, so the child's game is saved", await finish(KID_USER, KID, VENUS, "sprint"));
  refused("Treasure Talk is not set, so it is refused", await finish(KID_USER, KID, VENUS, "treasure"), /Your teacher has not set this game/);
  refused("Grammar Coach is not set either", await finish(MUM, KID, VENUS, "grammar"), /Your teacher has not set this game/);
  refused("a game set for another class does not count", await finish(OTHER_KID_USER, OTHER, MARS, "sprint"), /Your teacher has not set this game/);
  refused("Team Showdown is still not a home game", await finish(KID_USER, KID, VENUS, "showdown"), /played in class/);
  refused("an unknown game is still refused", await finish(KID_USER, KID, VENUS, "chess"), /Unknown game/);
  refused("another child's game is still refused", await finish(OTHER_KID_USER, KID, VENUS, "sprint"), /not your child/);
  eq("one play was saved", await plays(), 1);
  eq("a child cannot end the assignment", (await run(KID_USER, `UPDATE public.arcade_assignments SET ended_at = now() WHERE id = $1 RETURNING id`, [A_SPRINT])).rows, []);
  eq("nor another class's teacher", (await run(T2, `UPDATE public.arcade_assignments SET ended_at = now() WHERE id = $1 RETURNING id`, [A_SPRINT])).rows, []);
  eq("the teacher takes the game away", (await run(T1, `UPDATE public.arcade_assignments SET ended_at = now() WHERE id = $1 RETURNING id`, [A_SPRINT])).rows?.length, 1);
  refused("and it is refused again", await finish(KID_USER, KID, VENUS, "sprint"), /Your teacher has not set this game/);
  eq("the child's page is told nothing is set", (await told(KID_USER, KID)).rows?.[0]?.r, []);
  allowed("the teacher sets it again (the ended one does not block it)", await give(T1, VENUS, "sprint"));
  allowed("and the child plays", await finish(KID_USER, KID, VENUS, "sprint"));
}

console.log("a finished game counts once");
{
  const P1 = "99999999-0000-4000-8000-000000000001", P2 = "99999999-0000-4000-8000-000000000002", P3 = "99999999-0000-4000-8000-000000000003";
  const points = async (kid = KID) => (await q(`SELECT coalesce(sum(points), 0)::int AS n FROM public.point_transactions WHERE student_id = $1`, [kid]))[0].n;
  const coins = async () => (await q(`SELECT coalesce(sum(coins), 0)::int AS n FROM public.speak_players WHERE student_id = $1`, [KID]))[0].n;
  const ANSWERS = JSON.stringify([{ id: "d1:echo:bb", level: 30, ok: true, stars: 3 }]);
  const send = (uid, play, { kid = KID, cls = VENUS, game = "sprint" } = {}) => run(uid, `SELECT public.speak_finish(p_student => $1, p_class => $2, p_game => $3, p_seconds => 60, p_score => 900, p_coins => 2, p_answers => $4::jsonb${play ? ", p_play => $5" : ""}) AS r`, play ? [kid, cls, game, ANSWERS, play] : [kid, cls, game, ANSWERS]);
  // as it was: the same game sent again is a second game
  const p0 = await points(), n0 = await plays();
  await send(KID_USER, null); await send(KID_USER, null);
  eq("before the update the same game sent twice was paid twice", [await plays() - n0, await points() - p0], [2, 10]);
  let a = null, b = null;
  const ONCE = readFileSync(ONCE_FILE, "utf8");
  try { await db.exec(ONCE); } catch (e) { a = e.message; }
  try { await db.exec(ONCE); } catch (e) { b = e.message; }
  eq("the update installs, and a second time", [a, b], [null, null]);
  const p1 = await points(), n1 = await plays(), c1 = await coins();
  const first = await send(KID_USER, P1), p2 = await points(), c2 = await coins(), again = await send(KID_USER, P1);
  allowed("a game sent with its id is saved", first);
  eq("sent again: the first answer comes back, and nothing more is counted", [again.err, JSON.stringify(again.rows[0].r) === JSON.stringify(first.rows[0].r), await plays() - n1, p2 - p1, await points() - p2, c2 > c1, await coins() - c2], [null, true, 1, 5, 0, true, 0]);
  eq("the next game has its own id and counts", [(await send(KID_USER, P2)).err, await plays() - n1], [null, 2]);
  eq("a page opened before the update sends no id and works as before", [(await send(KID_USER, null)).err, await plays() - n1], [null, 3]);
  refused("an id opens no door: another child's game is still refused, even one already saved", await send(OTHER_KID_USER, P1), /not your child/);
  refused("and a game the teacher has not set", await send(KID_USER, P1, { game: "treasure" }), /Your teacher has not set this game/);
  // a class game
  const [{ id: PAL }] = await q(`INSERT INTO public.students (full_name) VALUES ('Ruby') RETURNING id`);
  await q(`INSERT INTO public.enrollments (student_id, class_id) VALUES ($1, $2)`, [PAL, VENUS]);
  const results = JSON.stringify([KID, PAL, OTHER].map((id) => ({ student_id: id, score: 100, answers: JSON.parse(ANSWERS) })));
  const save = (uid, play) => run(uid, `SELECT public.speak_class_finish(p_class => $1, p_game => 'showdown', p_seconds => 300, p_results => $2::jsonb${play ? ", p_play => $3" : ""}) AS r`, play ? [VENUS, results, play] : [VENUS, results]);
  const n2 = await plays(), one = await save(T1, P3), two = await save(T1, P3);
  eq("a class game saved twice under one id: each child once, the same answer", [one.err, one.rows[0].r.saved.length, one.rows[0].r.skipped, JSON.stringify(two.rows[0].r) === JSON.stringify(one.rows[0].r), await plays() - n2, await points(PAL)], [null, 2, [OTHER], true, 2, 5]);
  eq("without an id, as an older page sends it", [(await save(T1, null)).err, await plays() - n2], [null, 4]);
  refused("another class's teacher still cannot", await save(T2, P3), /Only a teacher of this class/);
  const can = async (who, fn) => (await q(`SELECT has_function_privilege($1, $2, 'EXECUTE') AS can`, [who, fn]))[0].can;
  eq("who may call what: the two for signed-in users, never a visitor; the inner one for nobody outside",
    [await can("authenticated", "public.speak_finish(uuid, uuid, text, integer, integer, integer, jsonb, uuid)"), await can("anon", "public.speak_finish(uuid, uuid, text, integer, integer, integer, jsonb, uuid)"),
      await can("authenticated", "public.speak_class_finish(uuid, text, integer, jsonb, uuid)"), await can("anon", "public.speak_class_finish(uuid, text, integer, jsonb, uuid)"),
      await can("authenticated", "public.speak__apply_once(uuid, uuid, text, text, integer, integer, integer, jsonb, uuid, uuid)"), await can("anon", "public.speak__apply_once(uuid, uuid, text, text, integer, integer, integer, jsonb, uuid, uuid)")],
    [true, false, true, false, false, false]);
  eq("one form of each, so a call without the id finds it", (await q(`SELECT proname, count(*)::int AS n FROM pg_proc WHERE proname IN ('speak_finish', 'speak_class_finish') GROUP BY 1 ORDER BY 1`)).map((r) => r.n), [1, 1]);
}

console.log("class games kept");
{
  const SUMMARY = JSON.stringify({ asked: 12, right: 9, crews: [{ name: "Tigers", gems: 1400 }, { name: "Dragons", gems: 1250 }] });
  const keep = (uid, cls, extra = "") => run(uid, `INSERT INTO public.arcade_plays (class_id, game, set_id, set_title, seconds, summary${extra ? ", run_by" : ""}) VALUES ($1, 'crew_run', $2, 'Unit 3: animals', 640, $3::jsonb${extra ? ", $4" : ""}) RETURNING id`, extra ? [cls, SET1, SUMMARY, extra] : [cls, SET1, SUMMARY]);
  allowed("the class's teacher keeps a finished game", await keep(T1, VENUS));
  refused("not for another teacher's class", await keep(T1, MARS), /row-level security/);
  refused("not in another teacher's name", await keep(T1, VENUS, T2), /row-level security/);
  refused("a child cannot write one", await keep(KID_USER, VENUS), /row-level security/);
  refused("a summary must be an object", await run(T1, `INSERT INTO public.arcade_plays (class_id, game, summary) VALUES ($1, 'crew_run', '[]'::jsonb)`, [VENUS]), /check constraint/);
  eq("staff of the class read it; another teacher, the child and the parent do not",
    [(await run(T1, `SELECT id FROM public.arcade_plays`)).rows.length, (await run(ADMIN, `SELECT id FROM public.arcade_plays`)).rows.length, (await run(T2, `SELECT id FROM public.arcade_plays`)).rows.length, (await run(KID_USER, `SELECT id FROM public.arcade_plays`)).rows.length, (await run(MUM, `SELECT id FROM public.arcade_plays`)).rows.length],
    [1, 1, 0, 0, 0]);
  eq("nobody can change a kept game (no update policy)", (await run(T1, `UPDATE public.arcade_plays SET seconds = 1 RETURNING id`)).rows, []);
  // a set taken off the list stays for the games that used it
  eq("a set is taken off the list, not deleted", (await run(T1, `UPDATE public.arcade_sets SET archived_at = now() WHERE id = $1 RETURNING id`, [SET1])).rows?.length, 1);
  eq("the kept game still names it", (await q(`SELECT set_title FROM public.arcade_plays`))[0].set_title, "Unit 3: animals");
  await as(ADMIN, () => db.query(`DELETE FROM public.arcade_sets WHERE id = $1`, [SET1]));
  eq("and if a set is ever deleted, the games and assignments that used it stay, without it", [(await q(`SELECT set_id FROM public.arcade_plays`))[0].set_id, (await q(`SELECT count(*)::int AS n FROM public.arcade_assignments WHERE game = 'crew_run'`))[0].n], [null, 1]);
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
