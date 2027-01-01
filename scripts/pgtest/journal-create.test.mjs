// Who a journal may be opened for (20270102052000_journal_create.sql), on the real rules of 20251101045236.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const [OLD, MIG] = ["20251101045236", "journal_create"].map((n) => process.argv.slice(2).find((f) => f.includes(n)));
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
if (!OLD || !MIG) { console.log("usage: journal-create.test.mjs <20251101045236_...sql> <20270102052000_journal_create.sql>"); console.log("0 passed, 1 failed"); process.exit(1); }
const id = (n) => `00000000-0000-4000-8000-0000000000${n}`;
const [ADMIN, TEACHER, TA, RUBYS, LEOS, MUM, RUBY, LEO, CLASS, OTHER, FAM] = ["a1", "a2", "a3", "b1", "b2", "b3", "c1", "c2", "d1", "d2", "e1"].map(id);
const db = new PGlite();
await db.exec(`
  CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
  CREATE SCHEMA auth; GRANT USAGE ON SCHEMA auth TO authenticated;
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('t.uid', true), '')::uuid $$;
  CREATE TYPE public.app_role AS ENUM ('admin','teacher','student','family');
  CREATE TYPE public.journal_type AS ENUM ('personal','student','class','collab_student_teacher');
  CREATE TABLE public.user_roles (user_id uuid, role public.app_role);
  CREATE TABLE public.families (id uuid, primary_user_id uuid);
  CREATE TABLE public.students (id uuid PRIMARY KEY, linked_user_id uuid, secondary_user_id uuid, family_id uuid);
  CREATE TABLE public.enrollments (student_id uuid, class_id uuid, end_date date);
  CREATE TABLE public.class_staff (user_id uuid, class_id uuid);
  CREATE TABLE public.journal_members (journal_id uuid, user_id uuid);
  CREATE TABLE public.journals (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), type public.journal_type NOT NULL, title text, owner_user_id uuid NOT NULL,
    student_id uuid, class_id uuid, is_deleted boolean NOT NULL DEFAULT false,
    CONSTRAINT journal_type_check CHECK (
      (type = 'personal' AND student_id IS NULL AND class_id IS NULL) OR (type = 'student' AND student_id IS NOT NULL AND class_id IS NULL) OR
      (type = 'class' AND class_id IS NOT NULL AND student_id IS NULL) OR (type = 'collab_student_teacher' AND student_id IS NULL AND class_id IS NULL)));
  ALTER TABLE public.journals ENABLE ROW LEVEL SECURITY;
  CREATE FUNCTION public.has_role(u uuid, r public.app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = u AND role = r) $$;
  CREATE FUNCTION public.is_journal_member(j uuid, u uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$ SELECT EXISTS (SELECT 1 FROM public.journal_members WHERE journal_id = j AND user_id = u) $$;
  CREATE FUNCTION public.is_teacher_of_class(user_id uuid, class_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS
    $$ SELECT EXISTS (SELECT 1 FROM public.class_staff c WHERE c.user_id = is_teacher_of_class.user_id AND c.class_id = is_teacher_of_class.class_id) $$;
  -- as 20260515144649 and 20261210030000
  CREATE FUNCTION public.can_view_student(student_id uuid, user_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$
    SELECT EXISTS (SELECT 1 FROM public.students s WHERE s.id = student_id AND (s.linked_user_id = user_id OR s.secondary_user_id = user_id
      OR EXISTS (SELECT 1 FROM public.families f WHERE f.id = s.family_id AND f.primary_user_id = user_id))) $$;
  CREATE FUNCTION public.can_manage_student_nicknames(_student_id uuid, _uid uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$
    SELECT _uid IS NOT NULL AND (public.has_role(_uid, 'admin') OR EXISTS (SELECT 1 FROM public.enrollments e
      WHERE e.student_id = _student_id AND (e.end_date IS NULL OR e.end_date >= CURRENT_DATE) AND public.is_teacher_of_class(_uid, e.class_id))) $$;
  GRANT ALL ON ALL TABLES IN SCHEMA public TO authenticated;
  INSERT INTO public.user_roles VALUES ('${ADMIN}','admin'), ('${TEACHER}','teacher'), ('${RUBYS}','student'), ('${LEOS}','student'), ('${MUM}','family');
  INSERT INTO public.families VALUES ('${FAM}','${MUM}');
  INSERT INTO public.students VALUES ('${RUBY}','${RUBYS}',NULL,'${FAM}'), ('${LEO}','${LEOS}',NULL,NULL);
  INSERT INTO public.enrollments VALUES ('${RUBY}','${CLASS}',NULL), ('${LEO}','${OTHER}',NULL), ('${LEO}','${CLASS}',CURRENT_DATE - 30);
  INSERT INTO public.class_staff VALUES ('${TEACHER}','${CLASS}'), ('${TA}','${CLASS}');
`);
const src = readFileSync(OLD, "utf8");
await db.exec(src.slice(src.indexOf("-- Create refined journal RLS policies"), src.indexOf("-- Add avatar_url column")));
const as = async (uid, sql) => {
  await db.exec(`SELECT set_config('t.uid','${uid}',false); SET ROLE authenticated`);
  try { return (await db.query(sql)).affectedRows; } catch (e) { return e.message; } finally { await db.exec(`RESET ROLE; SELECT set_config('t.uid','',false)`); }
};
const q = (v) => (v ? `'${v}'` : "NULL");
const open = (uid, type, student = null, cls = null, owner = uid) =>
  as(uid, `INSERT INTO public.journals (type, title, owner_user_id, student_id, class_id) VALUES ('${type}','t',${q(owner)},${q(student)},${q(cls)})`);
const yes = async (n, ...a) => { const r = await open(...a); ok(n, r === 1, r === 1 ? "" : String(r)); };
const no = async (n, ...a) => { const r = await open(...a); ok(n, /row-level security/.test(String(r)), String(r)); };

await yes("before: a shared journal with no child was open to anybody signed in", LEOS, "collab_student_teacher");
await yes("before: a teacher could open one about a child of another class", TEACHER, "student", LEO);
const migration = readFileSync(MIG, "utf8");
await db.exec(migration); await db.exec(migration);
ok("installs twice, over the journals that are there", true);

console.log("=== a child and a family ===");
await yes("a child shares a journal that names them", RUBYS, "collab_student_teacher", RUBY);
await yes("a parent shares one that names their child", MUM, "collab_student_teacher", RUBY);
await no("not one that names nobody", RUBYS, "collab_student_teacher");
await no("a parent neither", MUM, "collab_student_teacher");
await no("not one that names another child", RUBYS, "collab_student_teacher", LEO);
await no("not in another person's name", RUBYS, "collab_student_teacher", RUBY, null, LEOS);
await yes("a child's own private journal, as before", RUBYS, "personal");
await yes("a child's journal about themselves, as before", RUBYS, "student", RUBY);
await no("not about another child", RUBYS, "student", LEO);
console.log("=== staff ===");
await yes("a teacher writes about a child of their class", TEACHER, "student", RUBY);
await yes("so does the class's assistant", TA, "student", RUBY);
await no("not about a child of another class, or one who left theirs", TEACHER, "student", LEO);
await yes("a teacher shares a journal with a child of their class", TEACHER, "collab_student_teacher", RUBY);
await yes("or one that names no child", TEACHER, "collab_student_teacher");
await no("not one that names a child of another class", TEACHER, "collab_student_teacher", LEO);
await yes("a class journal, as before", TEACHER, "class", null, CLASS);
await no("not for another class", TEACHER, "class", null, OTHER);
await yes("an admin writes about any child", ADMIN, "student", LEO);
await yes("and shares one that names any child or none", ADMIN, "collab_student_teacher", LEO);
console.log("=== after it is made ===");
for (const [n, set] of [["kind", `type = 'collab_student_teacher'`], ["owner", `owner_user_id = '${LEOS}'`], ["child", `student_id = '${LEO}'`]]) {
  const r = await as(RUBYS, `UPDATE public.journals SET ${set} WHERE owner_user_id = '${RUBYS}'`);
  ok(`its ${n} stays`, /keeps its kind|row-level security|journal_type_check/.test(String(r)), String(r));
}
ok("its words can be changed", (await as(RUBYS, `UPDATE public.journals SET title = 'new' WHERE owner_user_id = '${RUBYS}' AND type = 'personal'`)) === 1);
ok("an older shared journal with no child can still be written in", (await as(LEOS, `UPDATE public.journals SET title = 'new' WHERE owner_user_id = '${LEOS}'`)) === 1);
ok("an admin can move one", (await as(ADMIN, `UPDATE public.journals SET student_id = '${RUBY}' WHERE owner_user_id = '${ADMIN}' AND type = 'student'`)) === 1);
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
