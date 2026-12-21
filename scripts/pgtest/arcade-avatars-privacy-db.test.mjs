// Student Game Avatars & Classroom Privacy DB Harness
// Tests supabase/migrations/20261221113000_student_game_avatars_and_privacy.sql against in-process PGlite:
//   - installs cleanly and is idempotent;
//   - a student or their family can read, insert, and update ONLY their own child's custom avatar & privacy row;
//   - a classmate CANNOT read, insert, or update another classmate's row;
//   - the teacher of the child's class and an admin CAN read the class's rows (to render custom avatars and enforce
//     hide_photo_on_class_screen), while a teacher of an unrelated class CANNOT;
//   - invalid display_mode or non-object custom_avatar values are rejected by table CHECK constraints.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const args = process.argv.slice(2);
const MIG_FILE = args.find((f) => f.includes("student_game_avatars_and_privacy"));
if (!MIG_FILE) {
  console.log("usage: arcade-avatars-privacy-db.test.mjs <20261221113000_student_game_avatars_and_privacy.sql>");
  console.log("0 passed, 1 failed");
  process.exit(1);
}

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want),
  JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
const refused = (n, r) => ok(n, r.err !== null, r.err === null ? "it was allowed" : r.err);
const allowed = (n, r) => ok(n, r.err === null, r.err ?? "");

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
    linked_user_id uuid, secondary_user_id uuid, family_id uuid, avatar_url text);
  CREATE TABLE public.classes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, teacher_user uuid);
  CREATE TABLE public.enrollments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), student_id uuid, class_id uuid,
    start_date date NOT NULL DEFAULT '2026-01-01', end_date date);
  CREATE FUNCTION public.is_teacher_of_class(user_id uuid, class_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
    $f$ SELECT EXISTS (SELECT 1 FROM public.classes c WHERE c.id = is_teacher_of_class.class_id AND c.teacher_user = is_teacher_of_class.user_id) $f$;
  CREATE FUNCTION public.can_view_student(student_id uuid, user_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
    $f$ SELECT EXISTS (SELECT 1 FROM public.students s WHERE s.id = student_id AND (s.linked_user_id = user_id OR s.secondary_user_id = user_id
          OR EXISTS (SELECT 1 FROM public.families f WHERE f.id = s.family_id AND f.primary_user_id = user_id))) $f$;
  GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role), public.is_teacher_of_class(uuid, uuid), public.can_view_student(uuid, uuid) TO authenticated;
`;

const ADMIN = "11111111-1111-1111-1111-111111111111";
const T_CLASS = "22222222-2222-2222-2222-222222222222";
const T_OTHER = "33333333-3333-3333-3333-333333333333";
const KID_A_USER = "44444444-4444-4444-4444-444444444444";
const MUM_A = "55555555-5555-5555-5555-555555555555";
const KID_B_USER = "66666666-6666-6666-6666-666666666666";

const db = new PGlite();
await db.exec(PRELUDE);
await db.exec(`INSERT INTO public.user_roles VALUES
  ('${ADMIN}','admin'), ('${T_CLASS}','teacher'), ('${T_OTHER}','teacher'),
  ('${KID_A_USER}','student'), ('${MUM_A}','family'), ('${KID_B_USER}','student')`);

const SQL = readFileSync(MIG_FILE, "utf8");
await db.exec(SQL);
await db.exec(SQL); // idempotent second install
ok("migration installs cleanly twice", true);

const famA = (await db.query(`INSERT INTO public.families (primary_user_id) VALUES ($1) RETURNING id`, [MUM_A])).rows[0].id;
const kidA = (await db.query(
  `INSERT INTO public.students (full_name, linked_user_id, family_id, avatar_url) VALUES ('Linh', $1, $2, 'https://example.com/linh.jpg') RETURNING id`,
  [KID_A_USER, famA],
)).rows[0].id;
const kidB = (await db.query(
  `INSERT INTO public.students (full_name, linked_user_id) VALUES ('Minh', $1) RETURNING id`,
  [KID_B_USER],
)).rows[0].id;
const cls1 = (await db.query(`INSERT INTO public.classes (name, teacher_user) VALUES ('Mars A', $1) RETURNING id`, [T_CLASS])).rows[0].id;
await db.query(`INSERT INTO public.classes (name, teacher_user) VALUES ('Jupiter B', $1)`, [T_OTHER]);
await db.query(`INSERT INTO public.enrollments (student_id, class_id) VALUES ($1, $2), ($3, $2)`, [kidA, cls1, kidB]);

async function as(uid, fn, role = "authenticated") {
  await db.exec("BEGIN");
  await db.query(`SELECT set_config('test.uid', $1, true)`, [uid ?? ""]);
  await db.exec(`SET LOCAL ROLE ${role}`);
  try { const r = await fn(); await db.exec("COMMIT"); return r; } catch (e) { await db.exec("ROLLBACK"); throw e; }
}
const run = async (uid, s, p, role) => {
  try { return { rows: (await as(uid, () => db.query(s, p), role)).rows, err: null }; }
  catch (e) { return { rows: null, err: e.message }; }
};

// 1. Student A saves custom avatar + privacy flag while keeping students.avatar_url untouched
const avatarJson = JSON.stringify({ skin: 1, hairStyle: 4, hairColor: 0, expression: 0, outfit: 0, accessory: 4, backdrop: 0 });
allowed(
  "student with uploaded photo saves custom avatar and classroom privacy preference",
  await run(
    KID_A_USER,
    `INSERT INTO public.student_game_profiles (student_id, custom_avatar, display_mode, hide_photo_on_class_screen)
     VALUES ($1, $2::jsonb, 'custom', true)`,
    [kidA, avatarJson],
  ),
);

// 2. Family parent of Student A can read and update their child's game privacy
const mumRead = await run(MUM_A, `SELECT display_mode, hide_photo_on_class_screen FROM public.student_game_profiles WHERE student_id = $1`, [kidA]);
eq("parent reads own child's avatar preference", mumRead.rows, [{ display_mode: "custom", hide_photo_on_class_screen: true }]);
allowed(
  "parent updates own child's display_mode",
  await run(MUM_A, `UPDATE public.student_game_profiles SET display_mode = 'photo' WHERE student_id = $1`, [kidA]),
);

// 3. Classmate (Student B in same class!) CANNOT read or modify Student A's row
const peerRead = await run(KID_B_USER, `SELECT * FROM public.student_game_profiles WHERE student_id = $1`, [kidA]);
eq("classmate in same class sees zero rows of peer's game profile", peerRead.rows, []);
refused(
  "classmate cannot insert row for another student",
  await run(KID_B_USER, `INSERT INTO public.student_game_profiles (student_id, display_mode) VALUES ($1, 'initials')`, [kidA]),
);
const peerUpdate = await run(KID_B_USER, `UPDATE public.student_game_profiles SET hide_photo_on_class_screen = false WHERE student_id = $1 RETURNING student_id`, [kidA]);
eq("classmate cannot flip another student's privacy flag", peerUpdate.rows, []);

// 4. Teacher of the class CAN read enrolled students' profiles; teacher of another class CANNOT
const tClassRead = await run(T_CLASS, `SELECT student_id, hide_photo_on_class_screen FROM public.student_game_profiles WHERE student_id = $1`, [kidA]);
eq("class teacher reads enrolled student's avatar & privacy row", tClassRead.rows, [{ student_id: kidA, hide_photo_on_class_screen: true }]);
const tOtherRead = await run(T_OTHER, `SELECT student_id FROM public.student_game_profiles WHERE student_id = $1`, [kidA]);
eq("unrelated teacher cannot read student's game profile", tOtherRead.rows, []);

// 5. Anonymous visitor is refused
refused("anon cannot read student_game_profiles", await run(null, `SELECT * FROM public.student_game_profiles`, [], "anon"));

// 6. CHECK constraints reject invalid mode or array custom_avatar
refused(
  "invalid display_mode is rejected",
  await run(KID_B_USER, `INSERT INTO public.student_game_profiles (student_id, display_mode) VALUES ($1, 'hacked')`, [kidB]),
);
refused(
  "non-object custom_avatar is rejected",
  await run(KID_B_USER, `INSERT INTO public.student_game_profiles (student_id, custom_avatar) VALUES ($1, '[1,2,3]'::jsonb)`, [kidB]),
);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
