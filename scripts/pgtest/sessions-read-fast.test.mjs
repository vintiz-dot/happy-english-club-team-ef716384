// Who sees which lesson stays the same, asked once per query: 20270102040000_sessions_family_read_fast.sql.
// The real rules and check functions are read out of their migrations; the tables are stand-ins (made-up people).
//   - every kind of account sees the same lesson ids before and after, also at the borders of an enrolment;
//   - with 2,000 lessons a teacher's read asks the family question once, and each class once;
//   - the writing rules are untouched, the new functions take no user and are closed to anon.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const DIR = resolve(dirname(fileURLToPath(import.meta.url)), "../../supabase/migrations");
const mig = (start) => readFileSync(resolve(DIR, readdirSync(DIR).find((f) => f.startsWith(start))), "utf8");
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, g, w) => ok(n, JSON.stringify(g) === JSON.stringify(w), JSON.stringify(g) === JSON.stringify(w) ? "" : `got ${JSON.stringify(g)}, want ${JSON.stringify(w)}`);
/** One function as its migration makes it. */
const fn = (file, name) => {
  const s = mig(file), i = s.search(new RegExp(`CREATE( OR REPLACE)? FUNCTION public\\.${name}\\(`));
  const body = s.slice(i), tag = /AS (\$\w*\$)/.exec(body)[1], a = body.indexOf(tag) + tag.length;
  return body.slice(0, body.indexOf(tag, a) + tag.length) + ";\n";
};
const MINE = mig("20270102040000");

const db = new PGlite();
const q = async (s, p) => (await db.query(s, p)).rows;
await db.exec(`
CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
CREATE SCHEMA auth; GRANT USAGE ON SCHEMA auth TO anon, authenticated;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT NULLIF(current_setting('test.uid', true), '')::uuid $$;
CREATE TYPE public.app_role AS ENUM ('admin','teacher','family','student','teaching_assistant');
CREATE TYPE public.session_status AS ENUM ('Scheduled','Held','Canceled');
CREATE TABLE public.user_roles (user_id uuid, role public.app_role);
CREATE TABLE public.teachers (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid);
CREATE TABLE public.teaching_assistants (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid);
CREATE TABLE public.classes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text, default_teacher_id uuid, schedule_template jsonb);
CREATE TABLE public.families (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), primary_user_id uuid);
CREATE TABLE public.students (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text, family_id uuid, linked_user_id uuid, secondary_user_id uuid);
CREATE TABLE public.enrollments (student_id uuid, class_id uuid, start_date date NOT NULL, end_date date);
CREATE TABLE public.sessions (id serial PRIMARY KEY, class_id uuid NOT NULL REFERENCES public.classes, teacher_id uuid, date date NOT NULL, status public.session_status NOT NULL DEFAULT 'Held');
CREATE TABLE public.session_participants (session_id int, teaching_assistant_id uuid, participant_type text);
CREATE TABLE public.class_teaching_assistants (class_id uuid, teaching_assistant_id uuid);
ALTER TABLE public.sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
GRANT SELECT, UPDATE, DELETE ON public.sessions TO anon, authenticated; GRANT SELECT ON public.teachers TO anon, authenticated;
`);
await db.exec(fn("20251012023454", "has_role") + fn("20261111110000", "is_teacher_of_class") + fn("20260515144649", "is_student_enrolled_in_class")
  + fn("20261113130000", "is_family_student") + fn("20261130130000", "family_sees_session"));
await db.exec(`
CREATE POLICY "Admins can manage all sessions" ON public.sessions FOR ALL USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Teachers can view their sessions" ON public.sessions FOR SELECT USING (teacher_id IN (SELECT t.id FROM public.teachers t WHERE t.user_id = auth.uid()));
CREATE POLICY "Teachers can update their sessions" ON public.sessions FOR UPDATE USING (teacher_id IN (SELECT t.id FROM public.teachers t WHERE t.user_id = auth.uid()) AND status = 'Scheduled');
CREATE POLICY "Enrolled or teaching users view sessions" ON public.sessions FOR SELECT TO authenticated USING (
  public.has_role(auth.uid(), 'admin'::app_role) OR public.is_teacher_of_class(auth.uid(), class_id) OR public.is_student_enrolled_in_class(auth.uid(), class_id));
CREATE POLICY "family_read_sessions_while_enrolled" ON public.sessions FOR SELECT TO authenticated USING (public.family_sees_session(class_id, date, auth.uid()));
`);

// ------------------------------------------------------------ made-up people
const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const WHO = { admin: 1, teacher: 2, "teacher who is a parent": 3, "cover teacher": 4, "slot teacher": 5, "assistant (standing)": 6, "assistant (one lesson)": 7,
  "child's login": 10, "child's second login": 11, "family's primary login": 12, "login linked only to a brother": 13, "child who left": 14, "signed in, no role": 20 };
const uid = (w) => U(WHO[w]);
await q(`INSERT INTO public.user_roles VALUES ($1,'admin'),($2,'teacher'),($3,'teacher')`, [uid("admin"), uid("teacher"), uid("teacher who is a parent")]);
const one = async (s, p) => (await q(s, p))[0].id;
const staff = {};
for (const w of ["teacher", "teacher who is a parent", "cover teacher", "slot teacher"]) staff[w] = await one(`INSERT INTO public.teachers (user_id) VALUES ($1) RETURNING id`, [uid(w)]);
for (const w of ["assistant (standing)", "assistant (one lesson)"]) staff[w] = await one(`INSERT INTO public.teaching_assistants (user_id) VALUES ($1) RETURNING id`, [uid(w)]);
const klass = (n, t, tpl = null) => one(`INSERT INTO public.classes (name, default_teacher_id, schedule_template) VALUES ($1,$2,$3) RETURNING id`, [n, t, tpl]);
const C1 = await klass("Comet", staff.teacher);
const C2 = await klass("Rocket", staff["teacher who is a parent"]);
const C3 = await klass("Saturn", null, JSON.stringify({ weeklySlots: [{ teacherId: staff["slot teacher"] }, { teacherId: "not an id" }] }));
const C4 = await klass("Empty", null, JSON.stringify({ weeklySlots: "none" }));
const fam = await one(`INSERT INTO public.families (primary_user_id) VALUES ($1) RETURNING id`, [uid("family's primary login")]);
const fam2 = await one(`INSERT INTO public.families (primary_user_id) VALUES ($1) RETURNING id`, [uid("teacher who is a parent")]);
const child = (n, f, l = null, s = null) => one(`INSERT INTO public.students (name, family_id, linked_user_id, secondary_user_id) VALUES ($1,$2,$3,$4) RETURNING id`, [n, f, l, s]);
const ruby = await child("Ruby", fam, uid("child's login"), uid("child's second login"));
const leo = await child("Leo", fam, uid("login linked only to a brother"));
const daisy = await child("Daisy", fam2);
const bobby = await child("Bobby", null, uid("child who left"));
const enrol = (s, c, a, b = null) => q(`INSERT INTO public.enrollments VALUES ($1,$2,$3,$4)`, [s, c, a, b]);
await enrol(ruby, C1, "2026-03-10", "2026-03-20"); await enrol(ruby, C1, "2026-04-10");   // ended and began again
await enrol(leo, C2, "2026-03-12");                                                        // no end, another class
await enrol(daisy, C3, "2026-03-15", "2026-03-15");                                        // one day
await enrol(bobby, C1, "2026-03-10", "2026-03-20"); await enrol(bobby, C3, "2026-04-01", "2026-04-02");
for (const c of [C1, C2, C3, C4]) await q(`INSERT INTO public.sessions (class_id, date, status) SELECT $1, d::date, (CASE WHEN extract(day FROM d) = 13 THEN 'Canceled' ELSE 'Held' END)::public.session_status FROM generate_series('2026-03-01'::date, '2026-04-20', '1 day') d`, [c]);
await q(`INSERT INTO public.sessions (class_id, date, teacher_id, status) VALUES ($1, CURRENT_DATE, $2, 'Scheduled'), ($3, '2026-03-05', $2, 'Held')`, [C4, staff["cover teacher"], C1]);
const helped = await one(`INSERT INTO public.sessions (class_id, date) VALUES ($1, CURRENT_DATE + 1) RETURNING id`, [C3]);
await q(`INSERT INTO public.session_participants VALUES ($1,$2,'teaching_assistant')`, [helped, staff["assistant (one lesson)"]]);
await q(`INSERT INTO public.class_teaching_assistants VALUES ($1,$2)`, [C2, staff["assistant (standing)"]]);

async function as(u, role, sql) {
  await db.exec("BEGIN");
  try {
    await db.query(`SELECT set_config('test.uid', $1, true)`, [u ?? ""]); await db.exec(`SET LOCAL ROLE ${role}`);
    return await q(sql);
  } catch (e) { return e.message; } finally { await db.exec("ROLLBACK"); }
}
const ids = (r) => (Array.isArray(r) ? r.map((x) => x.id) : r);
const everyone = async () => {
  const out = { anon: ids(await as(null, "anon", "SELECT id FROM public.sessions ORDER BY id")), "signed in without an id": ids(await as(null, "authenticated", "SELECT id FROM public.sessions ORDER BY id")) };
  for (const w of Object.keys(WHO)) out[w] = ids(await as(uid(w), "authenticated", "SELECT id FROM public.sessions ORDER BY id"));
  return out;
};
const changed = async () => { const out = {}; for (const w of Object.keys(WHO)) out[w] = [ids(await as(uid(w), "authenticated", "UPDATE public.sessions SET date = date RETURNING id")), ids(await as(uid(w), "authenticated", "DELETE FROM public.sessions RETURNING id"))].map((l) => [...l].sort((a, b) => a - b)); return out; };
const rules = () => q(`SELECT policyname, cmd, roles::text, permissive, qual, with_check FROM pg_policies WHERE tablename = 'sessions' ORDER BY 1`);

const before = await everyone(), wrote = await changed(), rulesBefore = await rules();
await db.exec(MINE); await db.exec(MINE);
const after = await everyone(), rulesAfter = await rules();

console.log("=== the same lessons for everyone ===");
for (const w of Object.keys(before)) eq(`${w}: ${before[w].length} lessons`, after[w], before[w]);
eq("what each may change or delete is the same too", await changed(), wrote);
ok("the made-up people do differ (the comparison means something)", new Set(Object.values(before).map((v) => JSON.stringify(v))).size >= 9, String(new Set(Object.values(before).map((v) => JSON.stringify(v))).size));

console.log("=== the borders of an enrolment ===");
const days = async (w, c) => (await as(uid(w), "authenticated", `SELECT to_char(date, 'MM-DD') AS id FROM public.sessions WHERE class_id = '${c}' ORDER BY date`)).map((r) => r.id);
const left = await days("child who left", C1);
eq("first and last day in, the day before and after out", [left[0], left.at(-1), left.length], ["03-10", "03-20", 11]);
eq("a second short enrolment in another class", await days("child who left", C3), ["04-01", "04-02"]);
ok("two children in two classes: the family sees both", (await days("family's primary login", C1)).length > 0 && (await days("family's primary login", C2)).length > 0);

console.log("=== asked once, not once a lesson ===");
await q(`INSERT INTO public.sessions (class_id, date) SELECT $1, '2026-05-01'::date + (i % 200) FROM generate_series(1, 2000) i`, [C1]);
// Counting stand-ins with the same answers.
await db.exec(`CREATE SEQUENCE public.n_family; CREATE SEQUENCE public.n_class; GRANT USAGE ON SEQUENCE public.n_family, public.n_class TO authenticated;
ALTER FUNCTION public.my_family_class_periods() RENAME TO real_periods;
${fn("20261111110000", "is_teacher_of_class").replaceAll("is_teacher_of_class", "real_teacher")}
CREATE FUNCTION public.my_family_class_periods() RETURNS TABLE (class_id uuid, first_day date, last_day date) LANGUAGE plpgsql STABLE SECURITY DEFINER AS $$ BEGIN PERFORM nextval('public.n_family'); RETURN QUERY SELECT * FROM public.real_periods(); END $$;
CREATE OR REPLACE FUNCTION public.is_teacher_of_class(user_id uuid, class_id uuid) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER AS $$ BEGIN PERFORM nextval('public.n_class'); RETURN public.real_teacher($1, $2); END $$;`);
await db.exec(MINE.slice(MINE.indexOf("ALTER POLICY")));   // the rules take the counting one
const calls = async (s) => Number((await q(`SELECT CASE WHEN is_called THEN last_value ELSE 0 END AS n FROM public.${s}`))[0].n);
for (const w of ["teacher", "family's primary login"]) {
  await db.exec(`SELECT setval('public.n_family', 1, false), setval('public.n_class', 1, false)`);
  const seen = await as(uid(w), "authenticated", "SELECT id FROM public.sessions");
  const n = Array.isArray(seen) ? seen.length : seen;
  const [f, c] = [await calls("n_family"), await calls("n_class")];
  ok(`${w}, ${n} lessons: the family question at most once, each of the 4 classes once`, n >= 2000 && f <= 1 && c === 4, `${f} and ${c}`);
}
const plan = (await as(uid("teacher"), "authenticated", "EXPLAIN SELECT id FROM public.sessions")).map((r) => r["QUERY PLAN"]).join("\n");
ok("no check function that runs once a lesson is left in the two rules", !/family_sees_session|is_teacher_of_class|is_student_enrolled/.test(plan));

console.log("=== the rules ===");
const NAMED = ["Enrolled or teaching users view sessions", "family_read_sessions_while_enrolled"];
eq("only the two named reading rules changed", rulesBefore.filter((r, i) => JSON.stringify(r) !== JSON.stringify(rulesAfter[i])).map((r) => [r.policyname, r.cmd]), NAMED.map((n) => [n, "SELECT"]));
eq("same rules, same roles", rulesAfter.map((r) => [r.policyname, r.cmd, r.roles]), rulesBefore.map((r) => [r.policyname, r.cmd, r.roles]));
for (const f of ["real_periods", "my_lesson_class_ids"]) {
  const r = (await q(`SELECT pronargs::int AS args, has_function_privilege('anon', oid, 'EXECUTE') AS anon, has_function_privilege('authenticated', oid, 'EXECUTE') AS auth FROM pg_proc WHERE proname = $1`, [f]))[0];
  eq(`${f.replace("real_periods", "my_family_class_periods")}: takes no user, closed to anon`, r, { args: 0, anon: false, auth: true });
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
