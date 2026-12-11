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
const FIRST_FILE = args.find((f) => f.includes("speak_games")), COACH_FILE = args.find((f) => f.includes("speak_grammar_coach")), MINE_FILE = args.find((f) => f.includes("arcade_games"));
if (!FIRST_FILE || !COACH_FILE || !MINE_FILE) { console.log("usage: arcade-db.test.mjs <speak_games.sql> <speak_grammar_coach.sql> <arcade_games.sql>"); console.log("0 passed, 1 failed"); process.exit(1); }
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
