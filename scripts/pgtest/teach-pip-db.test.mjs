// Teach Pip: the database side, supabase/migrations/20261211110000_teach_pip.sql (owner, 10 Dec 2026).
//
// Holds:
//   - it installs after the speaking games' migration, and a second time; Teach Pip starts switched OFF and only
//     an admin switches it;
//   - nobody writes the tables from the browser; a teacher of the class and an admin read them; the child, the
//     family, another class's teacher and anon read no row (the draft and the teacher's ideas are staff's);
//   - one talk per child per day;
//   - pip_home: the child's own login and family; nothing about how a talk went until a teacher approves it,
//     then the teacher's count and note; the ideas approved so far per unit;
//   - pip_queue: the class's teacher sees what was said, the ideas and the draft, a talk Pip stopped first;
//   - pip_review: only a teacher of the class or an admin; ideas outside the list and repeats are dropped;
//   - pip_close: the edge function only; 10 class points once the child has spoken three times, inside the
//     games' daily cap, one 'engagement' row; none for a talk Pip stopped; the day streak counts a talk day;
//     a talk does not use the games' minutes; closing twice pays once.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const files = process.argv.slice(2);
const GAMES_FILE = files.find((f) => f.includes("speak_games")), MINE_FILE = files.find((f) => f.includes("teach_pip"));
if (!GAMES_FILE || !MINE_FILE) { console.log("usage: teach-pip-db.test.mjs <speak_games.sql> <teach_pip.sql>"); console.log("0 passed, 1 failed"); process.exit(1); }
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want),
  JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
const refused = (n, r, like) => ok(n, r.err !== null && (!like || like.test(r.err)), r.err === null ? "it was allowed" : r.err);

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
await db.exec(readFileSync(GAMES_FILE, "utf8"));
const MINE = readFileSync(MINE_FILE, "utf8");
{
  let a = null, b = null;
  try { await db.exec(MINE); } catch (e) { a = e.message; }
  try { await db.exec(MINE); } catch (e) { b = e.message; }
  ok("installs after the speaking games", a === null, a ?? "");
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
const [{ id: KID }] = await q(`INSERT INTO public.students (full_name, linked_user_id, family_id) VALUES ('Linh Tran', $1, $2) RETURNING id`, [KID_USER, FAM]);
const [{ id: SIB }] = await q(`INSERT INTO public.students (full_name, family_id) VALUES ('Minh Tran', $1) RETURNING id`, [FAM]);
const [{ id: OTHER }] = await q(`INSERT INTO public.students (full_name, family_id) VALUES ('An Le', $1) RETURNING id`, [FAM2]);
await q(`INSERT INTO public.enrollments (student_id, class_id) VALUES ($1, $2), ($3, $2), ($4, $5)`, [KID, VENUS, SIB, OTHER, MARS]);
const today = (await q(`SELECT (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date::text AS d`))[0].d;
const IDEAS = ["People help when they notice a need.", "A need is not a want.", "Helping can make the helper happy."];

// As the edge function does it (service role): a talk, its turns, the count of the child's turns.
async function talk(student, cls, o = {}) {
  const day = o.day ?? today;
  const r = await run(null, `INSERT INTO public.pip_talks (student_id, class_id, day, unit_key, unit_title, question, ideas, level, started_by, concern, draft, tokens_in, tokens_out)
    VALUES ($1, $2, $3::date, $4, 'Happy to Help', 'How do people help each other?', $5::jsonb, 4, $6, $7, $8::jsonb, 3000, 900) RETURNING id`,
    [student, cls, day, o.unit ?? "reach-higher:3:1", JSON.stringify(IDEAS), o.by ?? MUM, o.concern ?? false, JSON.stringify(o.draft ?? null)], "service_role");
  if (r.err) return r;
  const id = r.rows[0].id;
  const said = ["Hi! I am Pip. Can you teach me?", ...Array.from({ length: (o.turns ?? 0) * 2 }, (_, i) => (i % 2 === 0 ? `child line ${i / 2 + 1}` : `Why ${i}?`))];
  for (let i = 0; i < said.length; i++) await run(null, `INSERT INTO public.pip_turns (talk_id, n, who, said) VALUES ($1, $2, $3, $4)`, [id, i + 1, i % 2 === 0 ? "pip" : "child", said[i]], "service_role");
  await run(null, `UPDATE public.pip_talks SET child_turns = $2 WHERE id = $1`, [id, o.turns ?? 0], "service_role");
  return { id, err: null };
}
const close = (id, seconds = 240) => run(null, `SELECT public.pip_close($1, $2) AS r`, [id, seconds], "service_role");
const home = (uid, student, cls) => run(uid, `SELECT public.pip_home($1, $2) AS r`, [student, cls]);

console.log("the switch");
eq("Teach Pip starts switched off", (await q(`SELECT enabled FROM public.pip_settings`)).map((r) => r.enabled), [false]);
refused("a teacher cannot switch it", await run(T1, `SELECT public.pip_set_enabled(true)`), /Only an admin/);
refused("a family cannot switch it", await run(MUM, `SELECT public.pip_set_enabled(true)`), /Only an admin/);
refused("nobody edits the settings row directly", await run(ADMIN, `UPDATE public.pip_settings SET enabled = true`), /permission denied/);
eq("an admin switches it on", (await run(ADMIN, `SELECT public.pip_set_enabled(true) AS r`)).rows[0].r, true);
eq("and the child's page hears it", (await home(MUM, KID, VENUS)).rows[0].r.enabled, true);

console.log("who reads and writes");
const DRAFT = { ideas: [{ n: 1, state: "explained", evidence: "child line 1" }], summary: "s", note: "draft note", next_question: "w?" };
const t1 = await talk(KID, VENUS, { turns: 4, draft: DRAFT });
ok("the function opens a talk", t1.err === null, t1.err ?? "");
refused("one talk per child per day", await talk(KID, VENUS, { turns: 1 }), /pip_talks_one_a_day|duplicate/);
refused("a family cannot insert a talk", await run(MUM, `INSERT INTO public.pip_talks (student_id, class_id, day, unit_key, unit_title, ideas) VALUES ($1, $2, '2026-01-01', 'abc', 'T', '["an idea here"]'::jsonb)`, [KID, VENUS]), /permission denied/);
refused("a teacher cannot add a turn", await run(T1, `INSERT INTO public.pip_turns (talk_id, n, who, said) VALUES ($1, 99, 'child', 'x')`, [t1.id]), /permission denied/);
refused("a teacher cannot change a talk except by approving", await run(T1, `UPDATE public.pip_talks SET covered = '{1,2,3}' WHERE id = $1`, [t1.id]), /permission denied/);
const count = async (uid, table) => (await run(uid, `SELECT count(*)::int AS n FROM public.${table}`)).rows?.[0]?.n;
eq("the class's teacher and an admin read the talk and its turns", [await count(T1, "pip_talks"), await count(T1, "pip_turns"), await count(ADMIN, "pip_talks")], [1, 9, 1]);
eq("the child, the family, another family and another class's teacher read no row (the draft is staff's)", [await count(KID_USER, "pip_talks"), await count(MUM, "pip_talks"), await count(MUM, "pip_turns"), await count(OTHER_MUM, "pip_talks"), await count(T2, "pip_talks"), await count(T2, "pip_turns")], [0, 0, 0, 0, 0, 0]);
refused("anon reads nothing", await run(null, `SELECT count(*) FROM public.pip_talks`, [], "anon"), /permission denied/);
refused("the browser cannot end a talk or pay its points", await run(MUM, `SELECT public.pip_close($1, 10)`, [t1.id]), /permission denied/);

console.log("the child's page");
refused("another family cannot look", await home(OTHER_MUM, KID, VENUS), /Not your child/);
refused("not for a class the child is not in", await home(MUM, KID, MARS), /Not in this class/);
refused("anon cannot look", await run(null, `SELECT public.pip_home($1, $2)`, [KID, VENUS], "anon"), /permission denied|Not your child/);
let h = (await home(KID_USER, KID, VENUS)).rows[0].r;
eq("today's talk is open and can be picked up", [h.today.id, h.today.status, h.today.child_turns], [t1.id, "open", 4]);
eq("the limits come with it", [h.limits.turns, h.limits.points, h.limits.turns_for_points], [10, 10, 3]);
ok("nothing of the draft or the teacher's ideas is in what the child reads", !/draft note|explained|People help when|child line/.test(JSON.stringify(h)), JSON.stringify(h));

console.log("ending a talk");
const c1 = (await close(t1.id, 250)).rows[0].r;
eq("a talk where the child spoke four times pays 10 class points", [c1.points, c1.already], [10, false]);
eq("closing it again pays nothing more", [(await close(t1.id)).rows[0].r.already, (await q(`SELECT count(*)::int AS n FROM public.point_transactions WHERE student_id = $1`, [KID]))[0].n], [true, 1]);
const pt = (await q(`SELECT points, type, notes, created_by, date::text AS date FROM public.point_transactions WHERE student_id = $1`, [KID]))[0];
eq("one 'engagement' row on the class board, with what it was for", [pt.points, pt.type, pt.notes, pt.created_by, pt.date], [10, "engagement", "Teach Pip: Happy to Help", MUM, today]);
const play = (await q(`SELECT game, place, seconds, tasks, rights, points FROM public.speak_plays WHERE student_id = $1`, [KID]))[0];
eq("it is on the games' record as a talk that used none of the day's minutes", play, { game: "talk", place: "home", seconds: 0, tasks: 4, rights: 0, points: 10 });
eq("a talk day counts for the day streak", (await q(`SELECT streak, last_day::text AS d FROM public.speak_players WHERE student_id = $1`, [KID])).map((r) => [r.streak, r.d]), [[1, today]]);
eq("the talk is ended, with its length", (await q(`SELECT status, seconds, points FROM public.pip_talks WHERE id = $1`, [t1.id]))[0], { status: "ended", seconds: 250, points: 10 });

const t2 = await talk(SIB, VENUS, { turns: 2 });
eq("a talk where the child spoke twice pays nothing and counts no streak day", [(await close(t2.id)).rows[0].r.points, (await q(`SELECT count(*)::int AS n FROM public.speak_players WHERE student_id = $1`, [SIB]))[0].n], [0, 0]);
const t3 = await talk(OTHER, MARS, { turns: 5, concern: true, by: OTHER_MUM });
eq("a talk Pip stopped pays nothing", (await close(t3.id)).rows[0].r.points, 0);
{
  // the daily cap is the games' cap: 95 already paid today leaves 5
  const [{ id: CAPKID }] = await q(`INSERT INTO public.students (full_name, family_id) VALUES ('Cap Kid', $1) RETURNING id`, [FAM2]);
  await q(`INSERT INTO public.enrollments (student_id, class_id) VALUES ($1, $2)`, [CAPKID, MARS]);
  await q(`INSERT INTO public.speak_plays (student_id, class_id, game, place, day, points) VALUES ($1, $2, 'sprint', 'home', $3::date, 95)`, [CAPKID, MARS, today]);
  const t = await talk(CAPKID, MARS, { turns: 6, by: OTHER_MUM });
  eq("inside the games' 100 points a day: 95 paid leaves 5", (await close(t.id)).rows[0].r.points, 5);
}

console.log("before and after the teacher approves");
h = (await home(MUM, KID, VENUS)).rows[0].r;
eq("ended, not yet read: no count, no note, and today is used", [h.talks[0].status, h.talks[0].learned, h.talks[0].note, h.today.status, h.taught], ["ended", null, null, "ended", {}]);
refused("a family cannot approve", await run(MUM, `SELECT public.pip_review($1, '{1,2}', 'well done me')`, [t1.id]), /Not your class/);
refused("another class's teacher cannot approve", await run(T2, `SELECT public.pip_review($1, '{1}', 'x')`, [t1.id]), /Not your class/);
refused("a note has a length", await run(T1, `SELECT public.pip_review($1, '{1}', $2)`, [t1.id, "x".repeat(601)]), /too long/);
const rv = (await run(T1, `SELECT public.pip_review($1, '{3,1,1,9,0}', '  You explained needs and wants clearly. Next time, tell Pip why helping feels good.  ') AS r`, [t1.id])).rows[0].r;
eq("the teacher's ticks are saved: repeats and ideas outside the list dropped, the note trimmed", [rv.covered, rv.note], [[1, 3], "You explained needs and wants clearly. Next time, tell Pip why helping feels good."]);
h = (await home(KID_USER, KID, VENUS)).rows[0].r;
eq("now the child reads the teacher's count and note", [h.talks[0].status, h.talks[0].learned, h.talks[0].ideas, h.talks[0].note], ["reviewed", 2, 3, "You explained needs and wants clearly. Next time, tell Pip why helping feels good."]);
eq("and the ideas approved for the unit", h.taught, { "reach-higher:3:1": [1, 3] });
ok("still nothing of the draft", !/draft note|child line/.test(JSON.stringify(h)));
{
  // an earlier day's talk about the same unit adds its approved ideas
  const old = await talk(KID, VENUS, { turns: 3, day: "2026-12-01" });
  await run(T1, `SELECT public.pip_review($1, '{2}', NULL)`, [old.id]);
  h = (await home(MUM, KID, VENUS)).rows[0].r;
  eq("ideas approved on different days add up per unit", h.taught, { "reach-higher:3:1": [1, 2, 3] });
  eq("a talk approved without a note shows none", h.talks.find((t) => t.id === old.id).note, null);
}
eq("the teacher may correct an approval", (await run(T1, `SELECT public.pip_review($1, '{1}', 'Changed.') AS r`, [t1.id])).rows[0].r.covered, [1]);
refused("a talk where nothing was said cannot be approved", await run(T2, `SELECT public.pip_review($1, '{1}', 'x')`, [(await talk(OTHER, MARS, { turns: 0, day: "2026-12-02", by: OTHER_MUM })).id]), /Nothing was said/);

console.log("the teacher's list");
refused("a family cannot read the class's talks", await run(MUM, `SELECT public.pip_queue($1)`, [VENUS]), /Not your class/);
refused("another class's teacher cannot", await run(T2, `SELECT public.pip_queue($1)`, [VENUS]), /Not your class/);
const qv = (await run(T1, `SELECT public.pip_queue($1) AS r`, [VENUS])).rows[0].r;
eq("waiting talks first, then the ones already read", qv.talks.map((t) => [t.student_name, t.status]), [["Minh Tran", "ended"], ["Linh Tran", "reviewed"], ["Linh Tran", "reviewed"]].slice(0, qv.talks.length));
const mine = qv.talks.find((t) => t.id === t1.id);
eq("a talk comes with what was said, the ideas, the draft and the teacher's ticks", [mine.turns.length, mine.turns[1], mine.ideas.length, mine.draft.note, mine.covered, mine.note], [9, { who: "child", said: "child line 1" }, 3, "draft note", [1], "Changed."]);
eq("the month's use for this class: talks, children and tokens", [qv.month.talks >= 2, qv.month.children, qv.month.tokens_in >= 6000], [true, 2, true]);
const qm = (await run(ADMIN, `SELECT public.pip_queue($1) AS r`, [MARS])).rows[0].r;
eq("an admin reads any class; a talk Pip stopped comes first and is flagged", [qm.talks[0].student_name, qm.talks[0].concern], ["An Le", true]);
{
  // left open on an earlier day: shown to the teacher as ended and unfinished
  const [{ id: LATE }] = await q(`INSERT INTO public.students (full_name, family_id) VALUES ('Late Kid', $1) RETURNING id`, [FAM]);
  await q(`INSERT INTO public.enrollments (student_id, class_id) VALUES ($1, $2)`, [LATE, VENUS]);
  const stale = await talk(LATE, VENUS, { turns: 2, day: "2026-12-05" });
  const fresh = await talk(LATE, VENUS, { turns: 2, day: today });
  const list = (await run(T1, `SELECT public.pip_queue($1) AS r`, [VENUS])).rows[0].r.talks;
  eq("a talk left open on an earlier day is shown as ended and unfinished; today's open one is not listed", [list.find((t) => t.id === stale.id)?.unfinished, list.find((t) => t.id === stale.id)?.status, list.some((t) => t.id === fresh.id)], [true, "ended", false]);
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
