// What the teacher saw each child do, one tap each (20270103000000_lesson_child_taps.sql): who may write and read a
// tap, what is refused, and that a child's taps are replaced whole. The real migrations; every name is made up.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, g, w) => { const a = JSON.stringify(g), b = JSON.stringify(w); ok(n, a === b, a === b ? "" : `got ${a}, want ${b}`); };
const U = (n) => `${String(n).padStart(8, "0")}-0000-4000-8000-${String(n).padStart(12, "0")}`;
const [ADMIN, TEACHER, TA, OTHER_TEACHER, PARENT, CHILD] = [1, 2, 3, 4, 5, 6].map(U);
const [CLASS_A, CLASS_B, LESSON, LESSON_2, LESSON_B, MAI, BAO, LEFT, NEW, FAR] = [11, 12, 21, 22, 23, 31, 32, 33, 34, 35].map(U);

const db = new PGlite();
await db.exec(`
  CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
  CREATE SCHEMA auth;
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $f$ SELECT NULLIF(current_setting('test.uid', true), '')::uuid $f$;
  GRANT USAGE ON SCHEMA auth, public TO anon, authenticated, service_role;
  -- As on the real server: a new table or function is open to everyone until its migration closes it.
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;
  CREATE TABLE public.sessions (id uuid PRIMARY KEY, class_id uuid, date date);
  CREATE TABLE public.students (id uuid PRIMARY KEY, full_name text);
  CREATE TABLE public.enrollments (student_id uuid, class_id uuid, start_date date, end_date date);
  CREATE TABLE public.test_staff (user_id uuid, class_id uuid);
  CREATE FUNCTION public.lesson_report_staff_can(p_session uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
    $f$ SELECT auth.uid() IS NOT NULL AND (auth.uid() = '${ADMIN}' OR EXISTS (SELECT 1 FROM public.test_staff t JOIN public.sessions s ON s.class_id = t.class_id WHERE s.id = p_session AND t.user_id = auth.uid())) $f$;
  INSERT INTO public.test_staff VALUES ('${TEACHER}', '${CLASS_A}'), ('${TA}', '${CLASS_A}'), ('${OTHER_TEACHER}', '${CLASS_B}');
  INSERT INTO public.sessions VALUES ('${LESSON}', '${CLASS_A}', '2026-12-10'), ('${LESSON_2}', '${CLASS_A}', '2026-12-12'), ('${LESSON_B}', '${CLASS_B}', '2026-12-10');
  INSERT INTO public.students VALUES ('${MAI}', 'Mai Tran'), ('${BAO}', 'Bao Le'), ('${LEFT}', 'Vy Dinh'), ('${NEW}', 'Nam Cao'), ('${FAR}', 'Thu Dang');
  INSERT INTO public.enrollments VALUES ('${MAI}', '${CLASS_A}', '2026-09-01', NULL), ('${BAO}', '${CLASS_A}', '2026-12-10', '2026-12-10'),
    ('${LEFT}', '${CLASS_A}', '2026-09-01', '2026-12-09'), ('${NEW}', '${CLASS_A}', '2026-12-11', NULL), ('${FAR}', '${CLASS_B}', '2026-09-01', NULL);
`);
for (const m of process.argv.slice(2)) await db.exec(readFileSync(m, "utf8"));
for (const m of process.argv.slice(2)) await db.exec(readFileSync(m, "utf8"));
ok("the migration can run twice", true);

/** One call as a signed-in person (null: nobody). Answers the rows, or the error's code. */
async function as(uid, sql, params = [], role = uid ? "authenticated" : "anon") {
  await db.exec("BEGIN");
  try {
    await db.query("SELECT set_config('test.uid', $1, true)", [uid ?? ""]);
    await db.exec(`SET LOCAL ROLE ${role}`);
    const r = await db.query(sql, params);
    await db.exec("COMMIT");
    return r.rows;
  } catch (e) { await db.exec("ROLLBACK"); return e.code ?? String(e); }
}
const set = async (uid, session, child, taps) => {
  const r = await as(uid, "SELECT public.set_lesson_child_taps($1, $2, $3::jsonb) AS taps", [session, child, taps === undefined ? null : JSON.stringify(taps)]);
  return typeof r === "string" ? r : r[0].taps;
};
const stored = async () => (await db.query("SELECT student_id, position, chip, target, tapped_by FROM public.lesson_child_taps ORDER BY session_id, student_id, position")).rows;
const T = (chip, target = "") => ({ chip, target });

eq("the lesson's teacher taps two things: answered back in the order tapped, the words trimmed", await set(TEACHER, LESSON, MAI, [T("kept_trying"), T("full_sentences", "  have to ")]), [T("kept_trying"), T("full_sentences", "have to")]);
eq("... stored with who tapped", (await stored()).map((r) => [r.position, r.chip, r.target, r.tapped_by]), [[1, "kept_trying", "", TEACHER], [2, "full_sentences", "have to", TEACHER]]);
eq("tapping again replaces the child's taps whole", await set(TA, LESSON, MAI, [T("read_aloud")]), [T("read_aloud")]);
eq("... leaving nothing of the old ones", (await stored()).map((r) => [r.chip, r.tapped_by]), [["read_aloud", TA]]);
eq("another child's taps and another lesson's are their own", [await set(ADMIN, LESSON, BAO, [T("goal_met")]), await set(TEACHER, LESSON_2, MAI, [T("next_words", "soil")]), (await stored()).length], [[T("goal_met")], [T("next_words", "soil")], 3]);
eq("an empty list clears them", [await set(TEACHER, LESSON, BAO, []), (await stored()).length], [[], 2]);

const before = JSON.stringify(await stored());
eq("another class's teacher, a parent, a child and nobody signed in are refused",
  [await set(OTHER_TEACHER, LESSON, MAI, [T("read_aloud")]), await set(PARENT, LESSON, MAI, []), await set(CHILD, LESSON, MAI, []), await set(null, LESSON, MAI, [])], ["42501", "42501", "42501", "42501"]);
eq("a child of another class, one who had left, and one who joined later are refused",
  [await set(TEACHER, LESSON, FAR, [T("read_aloud")]), await set(TEACHER, LESSON, LEFT, [T("read_aloud")]), await set(TEACHER, LESSON, NEW, [T("read_aloud")])], ["22023", "22023", "22023"]);
eq("not a list, nothing at all, or four taps are refused", [await set(TEACHER, LESSON, MAI, { chip: "read_aloud" }), await set(TEACHER, LESSON, MAI, undefined), await set(TEACHER, LESSON, MAI, ["read_aloud", "kept_trying", "goal_met", "next_words"].map((c) => T(c)))], ["22023", "22023", "22023"]);
eq("an unknown chip, no chip, the same chip twice and words that are too long are refused",
  [await set(TEACHER, LESSON, MAI, [T("handed_out")]), await set(TEACHER, LESSON, MAI, [{}]), await set(TEACHER, LESSON, MAI, [T("read_aloud"), T("read_aloud")]), await set(TEACHER, LESSON, MAI, [T("read_aloud", "x".repeat(61))])],
  ["23514", "23502", "23505", "23514"]);
ok("after every refusal the taps are as they were", JSON.stringify(await stored()) === before);

const SEE = "SELECT count(*)::int AS n FROM public.lesson_child_taps";
eq("the class's staff and an admin read them; another class's teacher, a parent and a child see none",
  [await as(TEACHER, SEE), await as(TA, SEE), await as(ADMIN, SEE), await as(OTHER_TEACHER, SEE), await as(PARENT, SEE), await as(CHILD, SEE)].map((r) => r[0]?.n ?? r), [2, 2, 2, 0, 0, 0]);
eq("nobody signed in cannot read the table at all", await as(null, SEE), "42501");
eq("nobody writes past the function, not even the lesson's teacher",
  [await as(TEACHER, "INSERT INTO public.lesson_child_taps (session_id, student_id, position, chip) VALUES ($1, $2, 1, 'read_aloud')", [LESSON, BAO]),
    await as(TEACHER, "UPDATE public.lesson_child_taps SET chip = 'kept_trying'"), await as(TEACHER, "DELETE FROM public.lesson_child_taps")], ["42501", "42501", "42501"]);
eq("the service key may", (await as(ADMIN, SEE, [], "service_role"))[0]?.n, 2);

await db.query("DELETE FROM public.sessions WHERE id = $1", [LESSON_2]);
eq("a lesson that is deleted takes its taps with it", (await stored()).length, 1);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
