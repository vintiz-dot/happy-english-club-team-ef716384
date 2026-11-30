// The student's hand-in journey against the real database rules (Aurelia C1 STU-HW, 30 Nov 2026).
//
// Home -> the exact homework -> hand in -> reload and see the saved result. The screen half is the preview; this is
// the database half: a child hands in exactly the row HomeworkSubmission.tsx writes (same columns, same values, the
// way PostgREST upserts it), and the saved result the dialog shows after a reload is what get_student_homeworks
// gives back. A changed answer ("Change my answer") updates the same row. Another child can neither read it nor hand
// in homework that is not theirs, and the form's columns pass the grade guard (a child cannot grade itself).
//
// Migrations: 20261116095000_homework_grade_staff_only.sql (the grade guard) and
// 20261122150000_homework_for_present.sql (get_student_homeworks, the hand-in policy, homework_is_for). The
// stand-ins below are production's tables and policies as far as these rules read them, as in
// homework-for-present.test.mjs; the update policy is 20260508153000's. Everyone here is made up.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const MIGS = process.argv.slice(2);
const GUARD = MIGS.find((f) => f.includes("20261116095000_homework_grade_staff_only"));
const PRESENT = MIGS.find((f) => f.includes("20261122150000_homework_for_present"));
if (!GUARD || !PRESENT) {
  console.log("usage: student-homework-journey.test.mjs <20261116095000_homework_grade_staff_only.sql> <20261122150000_homework_for_present.sql>");
  console.log("0 passed, 1 failed");
  process.exit(1);
}
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want),
  JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
const refused = (n, msg, re) => ok(n, msg !== null && re.test(msg), msg === null ? "it was allowed" : msg);

// ---- the row the form writes: read from the form itself, so this suite follows it ---------------------------------
const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const form = readFileSync(resolve(repo, "src/components/student/HomeworkSubmission.tsx"), "utf8");
const upsertBlock = /\.from\("homework_submissions"\)\.upsert\(\{([\s\S]*?)\}\);/.exec(form)?.[1] ?? "";
const formColumns = [...upsertBlock.matchAll(/^\s*([a-z_]+):/gm)].map((m) => m[1]);
const COLUMNS = ["id", "homework_id", "student_id", "submission_text", "storage_key", "file_name", "file_size", "status",
  "submitted_at", "assignment_instructions"];
console.log("the form's write");
eq("HomeworkSubmission upserts exactly these columns (update this suite with the form)", formColumns, COLUMNS);
ok("its status is 'submitted' and the instructions come from the send-time read", /status: "submitted"/.test(upsertBlock)
  && /assignment_instructions: homeworkData\?\.body \|\| null/.test(upsertBlock));

/** The object HomeworkSubmission builds for the upsert (same keys, same rules). */
const handInRow = ({ existing, homeworkId, studentId, text, storageKey, fileName, fileSize, body, at }) => ({
  id: existing?.id,
  homework_id: homeworkId,
  student_id: studentId,
  submission_text: text || null,
  storage_key: storageKey,
  file_name: fileName,
  file_size: fileSize,
  status: "submitted",
  submitted_at: at,
  assignment_instructions: body || null,
});

const PRELUDE = `
CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
CREATE SCHEMA auth;
CREATE TABLE auth.users (id uuid PRIMARY KEY);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $f$ SELECT NULLIF(current_setting('test.uid', true), '')::uuid $f$;
GRANT USAGE ON SCHEMA auth TO authenticated, anon;
CREATE TYPE public.app_role AS ENUM ('admin','teacher','student','family');
CREATE TABLE public.user_roles (user_id uuid, role public.app_role);
CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
  $f$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $f$;
CREATE TABLE public.teachers (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid);
CREATE TABLE public.classes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text, default_teacher_id uuid);
CREATE TABLE public.sessions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), class_id uuid, teacher_id uuid, date date DEFAULT CURRENT_DATE, status text DEFAULT 'Scheduled');
CREATE FUNCTION public.is_teacher_of_class(_uid uuid, _class uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
  $f$ SELECT EXISTS (SELECT 1 FROM public.classes c JOIN public.teachers t ON t.id = c.default_teacher_id WHERE c.id = _class AND t.user_id = _uid) $f$;
CREATE TABLE public.families (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), primary_user_id uuid);
CREATE TABLE public.students (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), full_name text, linked_user_id uuid, family_id uuid);
CREATE TABLE public.enrollments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), student_id uuid, class_id uuid, start_date date DEFAULT CURRENT_DATE, end_date date);
CREATE TABLE public.attendance (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), session_id uuid, student_id uuid, status text);
CREATE TABLE public.point_transactions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), student_id uuid, points int, date date);
CREATE TABLE public.notifications (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, type text, title text, message text, metadata jsonb);
CREATE TABLE public.homeworks (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), class_id uuid NOT NULL, title text NOT NULL, body text, due_date date,
  created_by uuid, created_at timestamptz DEFAULT now());
CREATE TABLE public.homework_files (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), homework_id uuid, file_name text, storage_key text, size_bytes int);
-- production's columns (src/integrations/supabase/types.ts)
CREATE TABLE public.homework_submissions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), homework_id uuid NOT NULL, student_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'submitted', grade text, teacher_feedback text, submission_text text, file_name text, file_size int, storage_key text,
  submitted_at timestamptz DEFAULT now(), graded_at timestamptz, assignment_instructions text, celebration_seen_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE public.homeworks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.homework_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.homework_submissions ENABLE ROW LEVEL SECURITY;
CREATE POLICY hw_admin_all ON public.homeworks USING (has_role(auth.uid(), 'admin'));
CREATE POLICY hw_teacher_all ON public.homeworks USING (is_teacher_of_class(auth.uid(), class_id));
CREATE POLICY hw_student_read ON public.homeworks FOR SELECT USING (true); -- the old one, replaced by the migration
CREATE POLICY hwf_teacher_all ON public.homework_files USING (EXISTS (SELECT 1 FROM homeworks h WHERE h.id = homework_files.homework_id AND is_teacher_of_class(auth.uid(), h.class_id)));
CREATE POLICY hwf_student_read ON public.homework_files FOR SELECT USING (true);
CREATE POLICY "Students can view own submissions" ON public.homework_submissions FOR SELECT USING (
  student_id IN (SELECT s.id FROM students s WHERE s.linked_user_id = auth.uid())
  OR student_id IN (SELECT s.id FROM students s WHERE s.family_id IN (SELECT f.id FROM families f WHERE f.primary_user_id = auth.uid())));
CREATE POLICY "Students can insert own submissions" ON public.homework_submissions FOR INSERT WITH CHECK (true); -- replaced by the migration
-- 20260508153000, as installed: a child (or its family) updates its own submission
CREATE POLICY "Students can update own submissions" ON public.homework_submissions FOR UPDATE USING (
  student_id IN (SELECT s.id FROM public.students s WHERE s.linked_user_id = auth.uid())
  OR student_id IN (SELECT s.id FROM public.students s WHERE s.family_id IN (SELECT f.id FROM public.families f WHERE f.primary_user_id = auth.uid())));
CREATE POLICY hw_sub_teacher_all ON public.homework_submissions TO authenticated USING (EXISTS (SELECT 1 FROM homeworks h WHERE h.id = homework_submissions.homework_id AND is_teacher_of_class(auth.uid(), h.class_id)));
CREATE FUNCTION public.notify_homework_assigned() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NEW; END $$;
CREATE TRIGGER trigger_notify_homework_assigned AFTER INSERT ON public.homeworks FOR EACH ROW EXECUTE FUNCTION public.notify_homework_assigned();
GRANT USAGE ON SCHEMA public TO authenticated, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
`;

const db = new PGlite();
const q = async (s, p) => (await db.query(s, p)).rows;
const one = async (s, p) => (await q(s, p))[0];
await db.exec(PRELUDE);
await db.exec(readFileSync(GUARD, "utf8"));
await db.exec(readFileSync(PRESENT, "utf8"));
ok("the two migrations apply", true);
await db.exec(`GRANT EXECUTE ON FUNCTION public.get_student_homeworks(uuid) TO authenticated`);

const U = (n) => `${String(n).repeat(8)}-0000-4000-8000-000000000000`;
const TEACHER = U(1), LOGIN_A = U(2), LOGIN_B = U(3);
await q(`INSERT INTO auth.users (id) SELECT unnest($1::uuid[])`, [[TEACHER, LOGIN_A, LOGIN_B]]);
await q(`INSERT INTO public.user_roles VALUES ($1,'teacher'),($2,'student'),($3,'student')`, [TEACHER, LOGIN_A, LOGIN_B]);
const t = (await one(`INSERT INTO public.teachers (user_id) VALUES ($1) RETURNING id`, [TEACHER])).id;
const CLASS = (await one(`INSERT INTO public.classes (name, default_teacher_id) VALUES ('Fictional Comets', $1) RETURNING id`, [t])).id;
const kid = async (name, login) => {
  const id = (await one(`INSERT INTO public.students (full_name, linked_user_id) VALUES ($1,$2) RETURNING id`, [name, login])).id;
  await q(`INSERT INTO public.enrollments (student_id, class_id) VALUES ($1,$2)`, [id, CLASS]);
  return id;
};
// two made-up children of the same class, each with their own login
const A = await kid("Fictional Kid A", LOGIN_A), B = await kid("Fictional Kid B", LOGIN_B);

async function as(uid, fn) {
  await db.exec("BEGIN");
  await db.query(`SELECT set_config('test.uid', $1, true)`, [uid ?? ""]);
  await db.exec(`SET LOCAL ROLE authenticated`);
  try { const out = await fn(); await db.exec("COMMIT"); return out; }
  catch (e) { await db.exec("ROLLBACK"); throw e; }
}
const tryAs = async (uid, fn) => { try { await as(uid, fn); return null; } catch (e) { return e.message; } };
const rowsAs = async (uid, s, p) => (await as(uid, () => db.query(s, p))).rows;
const post = (title, body, ids) => as(TEACHER, () => db.query(
  `INSERT INTO public.homeworks (class_id, title, body, due_date, student_ids) VALUES ($1,$2,$3, CURRENT_DATE + 2, $4) RETURNING id`, [CLASS, title, body, ids]))
  .then((r) => r.rows[0].id);

/** supabase-js .upsert(row) as PostgREST runs it: keys left undefined are not sent; ON CONFLICT on the primary key. */
const upsertAs = (uid, row) => tryAs(uid, () => {
  const body = JSON.parse(JSON.stringify(row));
  const cols = Object.keys(body).map((c) => `"${c}"`);
  const set = Object.keys(body).filter((c) => c !== "id").map((c) => `"${c}" = EXCLUDED."${c}"`).join(", ");
  return db.query(
    `INSERT INTO public.homework_submissions (${cols.join(", ")})
       SELECT ${cols.join(", ")} FROM json_populate_record(NULL::public.homework_submissions, $1::json)
     ON CONFLICT (id) DO UPDATE SET ${set}`, [JSON.stringify(body)]);
});
/** What the homework page reads (fetchStudentHomework): the homeworks and this child's submissions. */
const readList = async (uid, sid) => (await rowsAs(uid, `SELECT public.get_student_homeworks($1) AS r`, [sid]))[0].r;
const subFor = (list, hw) => (list.submissions || []).find((s) => s.homework_id === hw) ?? null;

// A homework for the whole class and one set only for Kid A (the children in the lesson).
const ALL = await post("Fictional reading log", "<p>Read pages 4 and 5 aloud.</p>", null);
const MINE = await post("Fictional speaking card", "<p>Say three sentences about your pet.</p>", [A]);

console.log("Kid A opens the exact homework and hands it in");
const before = await readList(LOGIN_A, A);
eq("A's list holds both homework", before.homeworks.map((h) => h.title).sort(), ["Fictional reading log", "Fictional speaking card"]);
eq("nothing handed in yet", subFor(before, MINE), null);
const hwRead = before.homeworks.find((h) => h.id === MINE);
const at1 = "2026-11-30T10:15:00.000Z";
const photo = `submissions/${MINE}/${A}/1764497700000-my_pet.jpg`;
eq("the hand-in is accepted", await upsertAs(LOGIN_A, handInRow({
  existing: null, homeworkId: MINE, studentId: A, text: "<p>My pet is a cat. She is grey. She likes milk.</p>",
  storageKey: photo, fileName: "my_pet.jpg", fileSize: 182000, body: hwRead.body, at: at1,
})), null);

console.log("reload: the saved result comes back from get_student_homeworks");
const after = await readList(LOGIN_A, A);
const saved = subFor(after, MINE);
ok("the submission is in the list", saved !== null);
eq("status", saved?.status, "submitted");
eq("the saved text", saved?.submission_text, "<p>My pet is a cat. She is grey. She likes milk.</p>");
eq("the photo's stored path and name", [saved?.storage_key, saved?.file_name], [photo, "my_pet.jpg"]);
eq("handed in at the time the form sent", Date.parse(saved?.submitted_at), Date.parse(at1));
eq("not graded, no grade", [saved?.grade, saved?.graded_at, saved?.teacher_feedback], [null, null, null]);
const stored = (await rowsAs(LOGIN_A, `SELECT assignment_instructions, file_size FROM public.homework_submissions WHERE id = $1`, [saved?.id]))[0];
eq("the instructions as read at the hand-in are kept with it", stored?.assignment_instructions, "<p>Say three sentences about your pet.</p>");
eq("the photo's size is kept", stored?.file_size, 182000);
eq("the other homework is still to do", subFor(after, ALL), null);

console.log("Change my answer: the same row is updated");
const at2 = "2026-11-30T10:40:00.000Z";
eq("the changed answer is accepted", await upsertAs(LOGIN_A, handInRow({
  // as the form sends it again: the list's submission (its file_size is not in get_student_homeworks, so it is undefined)
  existing: saved, homeworkId: MINE, studentId: A, text: "<p>My pet is a cat. She is grey and she likes milk.</p>",
  storageKey: saved?.storage_key, fileName: saved?.file_name, fileSize: undefined, body: hwRead.body, at: at2,
})), null);
const again = await readList(LOGIN_A, A);
eq("still one submission for that homework", (again.submissions || []).filter((s) => s.homework_id === MINE).length, 1);
eq("the new text and time are what a reload shows", [subFor(again, MINE)?.submission_text, Date.parse(subFor(again, MINE)?.submitted_at)],
  ["<p>My pet is a cat. She is grey and she likes milk.</p>", Date.parse(at2)]);
eq("the photo stays, size included", (await rowsAs(LOGIN_A, `SELECT storage_key, file_size FROM public.homework_submissions WHERE id = $1`, [saved?.id]))[0],
  { storage_key: photo, file_size: 182000 });

console.log("another child");
refused("Kid B cannot read Kid A's list", await tryAs(LOGIN_B, () => db.query(`SELECT public.get_student_homeworks($1)`, [A])), /Access denied/);
eq("nor Kid A's submission in the table", (await rowsAs(LOGIN_B, `SELECT 1 FROM public.homework_submissions WHERE student_id = $1`, [A])).length, 0);
const listB = await readList(LOGIN_B, B);
eq("Kid B's own list leaves out the homework set for A", listB.homeworks.map((h) => h.title), ["Fictional reading log"]);
eq("and holds none of A's submissions", (listB.submissions || []).length, 0);
refused("Kid B cannot hand in homework not set for them", await upsertAs(LOGIN_B, handInRow({
  existing: null, homeworkId: MINE, studentId: B, text: "<p>Not mine to send.</p>", body: hwRead.body, at: at2,
})), /row-level security/);
refused("nor hand in for Kid A", await upsertAs(LOGIN_B, handInRow({
  existing: null, homeworkId: ALL, studentId: A, text: "<p>Sent for someone else.</p>", body: null, at: at2,
})), /row-level security/);
refused("nor overwrite Kid A's saved answer by its id", await upsertAs(LOGIN_B, handInRow({
  existing: saved, homeworkId: ALL, studentId: B, text: "<p>Overwritten.</p>", body: null, at: at2,
})), /row-level security|Only the class/);
eq("Kid A's answer is unchanged by those tries", subFor(await readList(LOGIN_A, A), MINE)?.submission_text,
  "<p>My pet is a cat. She is grey and she likes milk.</p>");
eq("Kid B still hands in the whole-class homework", await upsertAs(LOGIN_B, handInRow({
  existing: null, homeworkId: ALL, studentId: B, text: "<p>I read pages 4 and 5.</p>", body: null, at: at2,
})), null);

console.log("the grade stays the teacher's");
refused("a child cannot mark its own hand-in graded", await upsertAs(LOGIN_A, { ...handInRow({
  existing: saved, homeworkId: MINE, studentId: A, text: "<p>x</p>", storageKey: photo, fileName: "my_pet.jpg", body: hwRead.body, at: at2,
}), status: "graded" }), /Only the class's teacher can grade homework/);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
