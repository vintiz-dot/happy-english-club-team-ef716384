// Speaking games: the database side, supabase/migrations/20261211100000_speak_games.sql (owner, 10 Dec 2026).
//
// Holds:
//   - it installs, and a second time;
//   - nobody writes the three tables directly; a child's own login and family read their rows, a teacher of the
//     class reads the class, another family, another class's teacher and anon read nothing;
//   - speak_finish: only for your own child, only in a class they are in today, never Team Showdown; the skill
//     number and the boxes move exactly as src/lib/speakGames/ladder.ts says (both are run and compared);
//   - a missed task goes back to box 0 and is due at once; a right one rests 1, 2, 4, 8, 16 days;
//   - class points: 5 per task said right, at most 40 a game and 100 a day, paid as one 'engagement' row;
//   - coins are never more than the right answers could bring; spending never goes below zero;
//   - the day streak grows once a day, only on a day with a task said right, and reads 0 after a missed day;
//   - speak_class_finish: only a teacher of the class, each child's answers saved, a child of another class skipped;
//   - speak_class_week: a teacher sees every child, a family its own child and the class total.
import { PGlite } from "@electric-sql/pglite";
import { build } from "esbuild";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "..", "..");
const MINE_FILE = process.argv.slice(2).find((f) => f.includes("speak_games"));
if (!MINE_FILE) { console.log("usage: speak-games-db.test.mjs <speak_games.sql>"); console.log("0 passed, 1 failed"); process.exit(1); }
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want),
  JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
const refused = (n, r, like) => ok(n, r.err !== null && (!like || like.test(r.err)), r.err === null ? "it was allowed" : r.err);

const out = resolve(tmpdir(), `sgdb-ladder.${process.pid}.mjs`);
await build({ entryPoints: [resolve(repo, "src/lib/speakGames/ladder.ts")], bundle: true, format: "esm", outfile: out, logLevel: "silent" });
const L = await import(pathToFileURL(out).href);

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
const OTHER_MUM = "66666666-6666-6666-6666-666666666666";

const db = new PGlite();
await db.exec(PRELUDE);
await db.exec(`INSERT INTO public.user_roles VALUES ('${ADMIN}','admin'), ('${T1}','teacher'), ('${T2}','teacher'), ('${KID_USER}','student'), ('${MUM}','student'), ('${OTHER_MUM}','student')`);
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
  await db.exec(`SET LOCAL ROLE ${role}`);
  try { const r = await fn(); await db.exec("COMMIT"); return r; } catch (e) { await db.exec("ROLLBACK"); throw e; }
}
const run = async (uid, s, p, role) => { try { return { rows: (await as(uid, () => db.query(s, p), role)).rows, err: null }; } catch (e) { return { rows: null, err: e.message }; } };

const [{ id: VENUS }] = await q(`INSERT INTO public.classes (name, teacher_user) VALUES ('Venus', $1) RETURNING id`, [T1]);
const [{ id: MARS }] = await q(`INSERT INTO public.classes (name, teacher_user) VALUES ('Mars', $1) RETURNING id`, [T2]);
const [{ id: FAM }] = await q(`INSERT INTO public.families (primary_user_id) VALUES ($1) RETURNING id`, [MUM]);
const [{ id: FAM2 }] = await q(`INSERT INTO public.families (primary_user_id) VALUES ($1) RETURNING id`, [OTHER_MUM]);
const [{ id: KID }] = await q(`INSERT INTO public.students (full_name, linked_user_id, family_id) VALUES ('Linh', $1, $2) RETURNING id`, [KID_USER, FAM]);
const [{ id: SIB }] = await q(`INSERT INTO public.students (full_name, family_id) VALUES ('Minh', $1) RETURNING id`, [FAM]);
const [{ id: OTHER }] = await q(`INSERT INTO public.students (full_name, family_id) VALUES ('An', $1) RETURNING id`, [FAM2]);
await q(`INSERT INTO public.enrollments (student_id, class_id) VALUES ($1, $2), ($3, $2), ($4, $5)`, [KID, VENUS, SIB, OTHER, MARS]);
const [{ id: OLD_ENR }] = await q(`INSERT INTO public.enrollments (student_id, class_id, end_date) VALUES ($1, $2, '2026-06-30') RETURNING id`, [OTHER, VENUS]);

const finish = (uid, student, cls, game, answers, o = {}) =>
  run(uid, `SELECT public.speak_finish($1, $2, $3, $4, $5, $6, $7::jsonb) AS r`, [student, cls, game, o.seconds ?? 90, o.score ?? 500, o.coins ?? 0, JSON.stringify(answers)]);
const state = async (uid, student, cls) => (await run(uid, `SELECT public.speak_state($1, $2) AS r`, [student, cls]));
const A = (id, level, okk, stars = 2) => ({ id, level, ok: okk, stars });

console.log("who may play");
refused("anon cannot finish a game", await finish(null, KID, VENUS, "sprint", [], {}), /Sign in|permission/i);
refused("another family cannot play as this child", await finish(OTHER_MUM, KID, VENUS, "sprint", [A("d:echo:1", 30, true)]), /not your child/);
refused("a teacher does not play as a child at home", await finish(T1, KID, VENUS, "sprint", [A("d:echo:1", 30, true)]), /not your child/);
refused("not in a class the child is not in", await finish(MUM, KID, MARS, "sprint", [A("d:echo:1", 30, true)]), /not in this class/);
refused("not in a class the child has left", await finish(OTHER_MUM, OTHER, VENUS, "sprint", [A("d:echo:1", 30, true)]), /not in this class/);
refused("Team Showdown is not a home game", await finish(MUM, KID, VENUS, "showdown", [A("d:echo:1", 30, true)]), /in class/);
refused("an unknown game", await finish(MUM, KID, VENUS, "poker", []), /Unknown game/);
refused("answers must be a list", await run(MUM, `SELECT public.speak_finish($1, $2, 'sprint', 10, 0, 0, '{"a":1}'::jsonb)`, [KID, VENUS]), /list/);
refused("not more answers than any game asks", await finish(MUM, KID, VENUS, "sprint", Array.from({ length: 81 }, (_, i) => A(`d:echo:${i}`, 30, true))), /Too many/);
eq("nothing was saved by any refusal", (await q(`SELECT count(*)::int AS n FROM public.speak_plays`))[0].n, 0);

console.log("a first game");
const before = (await state(KID_USER, KID, VENUS)).rows[0].r;
eq("a new child starts at 35, no coins, no streak", [Number(before.skill), before.coins, before.streak, before.played_today, before.mastery], [35, 0, 0, false, {}]);
const game1 = [A("d1:echo:aa", 24, true, 3), A("d1:name:bb", 12, true, 2), A("d1:fix:cc", 58, false), A("d1:recall:dd", 44, true, 1), A("d1:fix:cc", 58, true, 2)];
const r1 = (await finish(KID_USER, KID, VENUS, "sprint", game1, { score: 720, coins: 500, seconds: 95 })).rows[0].r;
let skill = L.START_SKILL;
for (const a of game1) skill = L.nextSkill(skill, a.level, a.ok);
eq("the skill number is ladder.ts's, answer by answer", Number(r1.skill), skill);
eq("tasks, right answers and stars are counted", [r1.tasks, r1.rights, r1.stars], [5, 4, 8]);
eq("class points: 5 per task said right", r1.points_awarded, 20);
eq("coins: never more than the right answers could bring (4 x 60)", [r1.coins_earned, r1.coins], [240, 240]);
eq("the streak starts", [r1.streak, r1.streak_grew, r1.new_best], [1, true, true]);
const pts = await q(`SELECT points, type, notes, created_by, month = to_char(date, 'YYYY-MM') AS month_ok FROM public.point_transactions WHERE student_id = $1`, [KID]);
eq("one 'engagement' row on the class board, in the child's name", pts.map((p) => [p.points, p.type, p.created_by, p.month_ok]), [[20, "engagement", KID_USER, true]]);
ok("its note says what it was for", /Speaking game: sprint, 4 said right/.test(pts[0].notes), pts[0].notes);
const m = Object.fromEntries((await q(`SELECT item_id, box, tries, rights, round(extract(epoch FROM (due - now())) / 86400)::int AS days FROM public.speak_mastery WHERE student_id = $1`, [KID])).map((x) => [x.item_id, x]));
eq("right once: box 1, due tomorrow", [m["d1:echo:aa"].box, m["d1:echo:aa"].days], [1, 1]);
eq("missed then said right in the same game: box 1 after two tries", [m["d1:fix:cc"].box, m["d1:fix:cc"].tries, m["d1:fix:cc"].rights], [1, 2, 1]);

console.log("boxes over the days (the database and ladder.ts agree)");
{
  let mm; const now = new Date();
  const seq = [true, true, true, false, true, true, true, true, true, true];
  let dbBoxes = [], tsBoxes = [];
  for (const okk of seq) {
    await finish(MUM, SIB, VENUS, "treasure", [A("d2:echo:zz", 30, okk)], { score: 10 });
    const [row] = await q(`SELECT box, round(extract(epoch FROM (due - now())) / 86400)::int AS days FROM public.speak_mastery WHERE student_id = $1 AND item_id = 'd2:echo:zz'`, [SIB]);
    dbBoxes.push([row.box, row.days]);
    mm = L.nextMastery(mm, okk, now);
    tsBoxes.push([mm.box, Math.round((new Date(mm.due) - now) / 86_400_000)]);
  }
  eq("box and rest days after every answer", dbBoxes, tsBoxes);
  eq("three right, a miss back to 0 and due now, then up to the top box and no further", dbBoxes.map((b) => b[0]), [1, 2, 3, 0, 1, 2, 3, 4, 5, 5]);
}

console.log("caps");
const big = Array.from({ length: 20 }, (_, i) => A(`d3:echo:${i}`, 30, true, 3));
const r2 = (await finish(KID_USER, KID, VENUS, "treasure", big, { score: 100, coins: 90 })).rows[0].r;
eq("one game pays at most 40", r2.points_awarded, 40);
eq("a lower score is not a new best; coins as reported when within the cap", [r2.new_best, r2.coins_earned, r2.coins], [true, 90, 330]);
const r3 = (await finish(KID_USER, KID, VENUS, "sprint", big, { score: 100 })).rows[0].r;
const r4 = (await finish(KID_USER, KID, VENUS, "sprint", big, { score: 100 })).rows[0].r;
const r5 = (await finish(KID_USER, KID, VENUS, "sprint", big, { score: 100 })).rows[0].r;
eq("a day pays at most 100 (20 + 40 + 40, then nothing)", [r3.points_awarded, r4.points_awarded, r5.points_awarded, r5.points_today], [40, 0, 0, 100]);
eq("the class board holds exactly those 100", (await q(`SELECT sum(points)::int AS n FROM public.point_transactions WHERE student_id = $1`, [KID]))[0].n, 100);
eq("a game with no points writes no points row", (await q(`SELECT count(*)::int AS n FROM public.point_transactions WHERE student_id = $1`, [KID]))[0].n, 3);
eq("sprint's best is still the 720; the streak grew once today", [r5.new_best, r5.streak, r5.streak_grew], [false, 1, false]);
const st = (await state(MUM, KID, VENUS)).rows[0].r;
eq("the family reads the child's state: seconds and points today, played today", [st.seconds_today, st.points_today, st.played_today, st.best.sprint, st.best.treasure], [95 + 90 * 4, 100, true, 720, 100]);
ok("the state carries every task's box", Object.keys(st.mastery).length === 24 && st.mastery["d1:echo:aa"].box === 1);
eq("limits come with it", [st.limits.seconds_a_day, st.limits.points_a_day], [900, 100]);

console.log("coins");
eq("spending takes coins", (await run(KID_USER, `SELECT public.speak_spend($1, $2, 30) AS r`, [KID, VENUS])).rows[0].r, 300);
refused("never below zero", await run(KID_USER, `SELECT public.speak_spend($1, $2, 301)`, [KID, VENUS]), /Not enough coins/);
refused("not another child's coins", await run(OTHER_MUM, `SELECT public.speak_spend($1, $2, 1)`, [KID, VENUS]), /not your child/);
refused("not a negative price", await run(KID_USER, `SELECT public.speak_spend($1, $2, -5)`, [KID, VENUS]), /Not a price/);

console.log("the day streak");
await db.exec(`UPDATE public.speak_players SET last_day = last_day - 1 WHERE student_id = '${KID}'`);
const nextDay = (await finish(KID_USER, KID, VENUS, "sprint", [A("d1:echo:aa", 24, false)])).rows[0].r;
eq("a day with nothing said right does not count", [nextDay.streak, nextDay.streak_grew], [1, false]);
const nextDay2 = (await finish(KID_USER, KID, VENUS, "sprint", [A("d1:echo:aa", 24, true)])).rows[0].r;
eq("the next day with a task said right: 2 days", [nextDay2.streak, nextDay2.streak_grew], [2, true]);
await db.exec(`UPDATE public.speak_players SET last_day = last_day - 3 WHERE student_id = '${KID}'`);
eq("after a missed day the streak reads 0, the best is kept", [(await state(KID_USER, KID, VENUS)).rows[0].r.streak, (await state(KID_USER, KID, VENUS)).rows[0].r.best_streak], [0, 2]);
eq("and starts again at 1", (await finish(KID_USER, KID, VENUS, "sprint", [A("d1:echo:aa", 24, true)])).rows[0].r.streak, 1);

console.log("reading the tables");
const count = async (uid, table, role) => { const r = await run(uid, `SELECT count(*)::int AS n FROM public.${table}`, [], role); return r.err ? "refused" : r.rows[0].n; };
ok("the child reads their own plays, mastery and record", (await count(KID_USER, "speak_plays")) > 0 && (await count(KID_USER, "speak_mastery")) > 0 && (await count(KID_USER, "speak_players")) === 1);
eq("the family reads both its children", await count(MUM, "speak_players"), 2);
eq("another family reads nothing", [await count(OTHER_MUM, "speak_plays"), await count(OTHER_MUM, "speak_mastery"), await count(OTHER_MUM, "speak_players")], [0, 0, 0]);
eq("another class's teacher reads nothing; the class's teacher and an admin read it", [await count(T2, "speak_players"), await count(T1, "speak_players"), await count(ADMIN, "speak_players")], [0, 2, 2]);
eq("anon is refused", await count(null, "speak_plays", "anon"), "refused");
for (const [table, sql] of [
  ["speak_players", `UPDATE public.speak_players SET coins = 99999, skill = 98`],
  ["speak_mastery", `UPDATE public.speak_mastery SET box = 5`],
  ["speak_plays", `INSERT INTO public.speak_plays (student_id, class_id, game, place, day, points) VALUES ('${KID}', '${VENUS}', 'sprint', 'home', current_date, 1000)`],
  ["speak_plays", `DELETE FROM public.speak_plays`],
]) refused(`nobody writes ${table} directly (${sql.split(" ")[0]})`, await run(KID_USER, sql), /permission denied/);
refused("the inner function is not for callers", await run(KID_USER, `SELECT public.speak__apply($1, $2, 'sprint', 'home', 1, 1, 1, '[]'::jsonb, NULL)`, [KID, VENUS]), /permission denied/);
refused("a family cannot read another child's state", await state(OTHER_MUM, KID, VENUS), /not your child/);
ok("a teacher of the class can read a child's state", (await state(T1, KID, VENUS)).err === null);
refused("another class's teacher cannot", await state(T2, KID, VENUS), /not your child/);

console.log("a game in class");
const classRun = (uid, cls, results) => run(uid, `SELECT public.speak_class_finish($1, 'showdown', 480, $2::jsonb) AS r`, [cls, JSON.stringify(results)]);
refused("a family cannot save a class game", await classRun(MUM, VENUS, []), /Only a teacher/);
refused("nor a teacher of another class", await classRun(T2, VENUS, []), /Only a teacher/);
const cr = (await classRun(T1, VENUS, [
  { student_id: SIB, score: 300, answers: [A("d4:answer:q1", 66, true, 3), A("d4:fix:q2", 55, true, 2)] },
  { student_id: OTHER, score: 100, answers: [A("d4:echo:q3", 20, true)] },
  { student_id: "not-a-uuid", score: 1, answers: [] },
])).rows[0].r;
eq("the child in the class is saved; the child of another class and a bad id are skipped", [cr.saved.length, cr.saved[0].student_id, cr.skipped], [1, SIB, [OTHER, "not-a-uuid"]]);
const [cp] = await q(`SELECT game, place, rights, points, coins, run_by FROM public.speak_plays WHERE student_id = $1 AND place = 'class'`, [SIB]);
eq("a class play: points for the board, no coins, run by the teacher", [cp.game, cp.place, cp.rights, cp.points, cp.coins, cp.run_by], ["showdown", "class", 2, 10, 0, T1]);
eq("its points row is in the teacher's name", (await q(`SELECT created_by FROM public.point_transactions WHERE student_id = $1 ORDER BY created_at DESC LIMIT 1`, [SIB]))[0].created_by, T1);
eq("class time is not counted against the home limit", (await state(MUM, SIB, VENUS)).rows[0].r.seconds_today, 900);

console.log("the class's week");
const wk = (await run(T1, `SELECT public.speak_class_week($1) AS r`, [VENUS])).rows[0].r;
ok("the teacher sees every child who played, most said first", wk.children.length === 2 && wk.children[0].said_right >= wk.children[1].said_right && wk.class_players === 2);
const fw = (await run(MUM, `SELECT public.speak_class_week($1, $2) AS r`, [VENUS, KID])).rows[0].r;
ok("a family sees its own child's line and the class total only", fw.children.length === 1 && fw.children[0].student_id === KID && fw.class_said_right === wk.class_said_right);
refused("another family sees nothing of the class", await run(OTHER_MUM, `SELECT public.speak_class_week($1, $2)`, [VENUS, OTHER]), /not your class/);
refused("a family must name its child", await run(MUM, `SELECT public.speak_class_week($1)`, [VENUS]), /not your class/);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
