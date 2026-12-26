// Adaptive Diagnostic Test for New Students (26 Dec 2026):
// Executes 20261226170000_adaptive_diagnostic_tests.sql against an in-process
// Postgres (PGlite) on top of the real Level Defence, CEFR Model Drafts, and
// Adaptive Question Bank migrations.
//
// Verifies:
//   1. Clean apply + idempotent re-apply;
//   2. Table & token constraints (prospective nullable student_id, 32-hex invite_token,
//      unique answer per test+item);
//   3. Strict S1 RLS isolation: anon, student, and family read ZERO diagnostic rows;
//      a teacher reads ONLY diagnostics for students/classes they teach (never unlinked
//      prospective walk-ins or another teacher's class); admin reads & manages all;
//   4. Model draft guard (`cefr_model_point_guard`): even `service_role` cannot insert
//      `source = 'diagnostic_test'` directly into `public.cefr_assessments`; it MUST
//      enter `public.cefr_assessment_drafts` and be published only through
//      `public.approve_cefr_draft`.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const MIGS = [
  "supabase/migrations/20260730100000_cefr_level_defense.sql",
  "supabase/migrations/20261117151000_cefr_model_drafts.sql",
  "supabase/migrations/20261205150000_defend_level_adaptive_bank.sql",
  "supabase/migrations/20261226170000_adaptive_diagnostic_tests.sql",
];

let pass = 0, fail = 0;
const ok = (name, cond, detail = "") => {
  console.log(`  ${cond ? "PASS" : "FAIL"}  ${name}${detail ? " :: " + detail : ""}`);
  if (cond) pass++;
  else fail++;
};

const ADMIN = "99999999-9999-9999-9999-999999999999";
const T_OWN = "11111111-1111-1111-1111-111111111111";
const T_OTHER = "22222222-2222-2222-2222-222222222222";
const KID_UID = "33333333-3333-3333-3333-333333333333";
const FAM_UID = "44444444-4444-4444-4444-444444444444";

const CLS_OWN = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const CLS_OTHER = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
const STU_OWN = "cccccccc-cccc-cccc-cccc-cccccccccccc";
const STU_OTHER = "dddddddd-dddd-dddd-dddd-dddddddddddd";

const PRELUDE = `
  CREATE ROLE anon;
  CREATE ROLE authenticated;
  CREATE ROLE service_role BYPASSRLS;
  CREATE SCHEMA IF NOT EXISTS auth;
  CREATE TYPE public.app_role AS ENUM ('admin','teacher','family','student');

  CREATE TABLE public.classes (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL,
    teacher_uid uuid
  );
  CREATE TABLE public.students (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name text NOT NULL,
    linked_user_id uuid,
    class_id uuid
  );
  CREATE TABLE public.student_reports (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
    published boolean NOT NULL DEFAULT false
  );
  ALTER TABLE public.student_reports ENABLE ROW LEVEL SECURITY;

  CREATE TABLE public.cefr_assessments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
    class_id uuid REFERENCES public.classes(id) ON DELETE SET NULL,
    source text NOT NULL CONSTRAINT cefr_assessments_source_check
      CHECK (source IN ('ai_report', 'transcript', 'manual', 'vocab_analysis', 'exam')),
    source_id uuid,
    level text NOT NULL,
    level_score numeric NOT NULL,
    sub_scores jsonb,
    confidence numeric,
    evidence text,
    assessed_at date NOT NULL DEFAULT CURRENT_DATE,
    created_by uuid,
    created_at timestamptz NOT NULL DEFAULT now()
  );
  ALTER TABLE public.cefr_assessments ENABLE ROW LEVEL SECURITY;
  GRANT SELECT, INSERT, UPDATE, DELETE ON public.cefr_assessments TO authenticated;
  GRANT ALL ON public.cefr_assessments TO service_role;

  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $f$
    SELECT NULLIF(current_setting('test.uid', true), '')::uuid
  $f$;
  CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
    RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $f$
    SELECT _user_id IS NOT NULL AND current_setting('test.role', true) = _role::text
  $f$;
  CREATE FUNCTION public.is_teacher_of_class(user_id uuid, class_id uuid)
    RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $f$
    SELECT current_setting('test.role', true) = 'teacher'
       AND EXISTS (SELECT 1 FROM public.classes c WHERE c.id = class_id AND c.teacher_uid = user_id)
  $f$;
  CREATE FUNCTION public.can_view_student_in_class(_student_id uuid, _user_id uuid)
    RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $f$
    SELECT current_setting('test.role', true) = 'teacher'
       AND EXISTS (
         SELECT 1 FROM public.students s
         JOIN public.classes c ON c.id = s.class_id
         WHERE s.id = _student_id AND c.teacher_uid = _user_id
       )
  $f$;
  CREATE FUNCTION public.staff_may_write_for(_class_id uuid, _student_id uuid)
    RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $f$
    SELECT public.is_teacher_of_class(auth.uid(), _class_id)
  $f$;

  GRANT USAGE ON SCHEMA auth, public TO anon, authenticated, service_role;
`;

const db = new PGlite();
await db.exec(PRELUDE);
for (const f of MIGS) {
  await db.exec(readFileSync(f, "utf8"));
}
ok("applies migration stack cleanly", true);

{
  let againErr = null;
  try {
    await db.exec(readFileSync(MIGS[3], "utf8"));
  } catch (e) {
    againErr = e.message;
  }
  ok("applies 20261226170000_adaptive_diagnostic_tests.sql idempotently a second time", againErr === null, againErr ?? "");
}

await db.exec(`
  INSERT INTO public.classes (id, name, teacher_uid) VALUES
    ('${CLS_OWN}', 'Jupiter A2', '${T_OWN}'),
    ('${CLS_OTHER}', 'Saturn B1', '${T_OTHER}');
  INSERT INTO public.students (id, full_name, linked_user_id, class_id) VALUES
    ('${STU_OWN}', 'Minh Anh', '${KID_UID}', '${CLS_OWN}'),
    ('${STU_OTHER}', 'Gia Bảo', NULL, '${CLS_OTHER}');
  INSERT INTO public.defense_items
    (id, kind, skill, cefr_level, prompt, options, correct_index, difficulty, difficulty_prior, status, reviewed_by)
  VALUES
    ('77777777-7777-7777-7777-777777777777', 'mcq', 'grammar', 'A2', 'They ___ football yesterday.',
     '["play","played","playing","plays"]'::jsonb, 1, -1.4, -1.4, 'live', '${T_OWN}');
`);

async function asRole(uid, role, dbRole, fn) {
  await db.exec("BEGIN");
  await db.query(`SELECT set_config('test.uid', $1, true), set_config('test.role', $2, true)`, [uid ?? "", role ?? ""]);
  await db.exec(`SET LOCAL ROLE ${dbRole}`);
  try {
    const out = await fn();
    await db.exec("COMMIT");
    return out;
  } catch (e) {
    await db.exec("ROLLBACK");
    throw e;
  }
}

const tryExec = async (sql) => {
  try {
    await db.exec(sql);
    return null;
  } catch (e) {
    return e.message;
  }
};

console.log("=== shape & token constraints ===");
const WALKIN_ID = "10000000-0000-0000-0000-000000000001";
const OWN_DIAG_ID = "10000000-0000-0000-0000-000000000002";
const OTHER_DIAG_ID = "10000000-0000-0000-0000-000000000003";

ok(
  "saves a prospective walk-in diagnostic with NULL student_id and 32-hex invite_token",
  (await tryExec(`
    INSERT INTO public.cefr_diagnostic_tests (id, candidate_name, candidate_age, access_mode, invite_token, start_level)
    VALUES ('${WALKIN_ID}', 'Walk-in Child', 9, 'link', '0123456789abcdef0123456789abcdef', 'A1')
  `)) === null,
);
ok(
  "refuses malformed invite_token",
  (await tryExec(`
    INSERT INTO public.cefr_diagnostic_tests (candidate_name, invite_token)
    VALUES ('Bad Token', 'not-a-32-char-hex-token')
  `)) !== null,
);
ok(
  "refuses duplicate invite_token",
  (await tryExec(`
    INSERT INTO public.cefr_diagnostic_tests (candidate_name, invite_token)
    VALUES ('Dup Token', '0123456789abcdef0123456789abcdef')
  `)) !== null,
);
ok(
  "saves student-linked diagnostics across two classes",
  (await tryExec(`
    INSERT INTO public.cefr_diagnostic_tests (id, student_id, class_id, candidate_name, access_mode, start_level, status)
    VALUES
      ('${OWN_DIAG_ID}', '${STU_OWN}', '${CLS_OWN}', 'Minh Anh', 'both', 'A2', 'graded'),
      ('${OTHER_DIAG_ID}', '${STU_OTHER}', '${CLS_OTHER}', 'Gia Bảo', 'portal', 'B1', 'invited')
  `)) === null,
);
ok(
  "records item response and blocks duplicate item in the same diagnostic test",
  (await tryExec(`
    INSERT INTO public.cefr_diagnostic_item_responses (diagnostic_test_id, item_id, seq, scored, answer, correct)
    VALUES ('${WALKIN_ID}', '77777777-7777-7777-7777-777777777777', 1, true, 1, true)
  `)) === null &&
  (await tryExec(`
    INSERT INTO public.cefr_diagnostic_item_responses (diagnostic_test_id, item_id, seq, scored, answer, correct)
    VALUES ('${WALKIN_ID}', '77777777-7777-7777-7777-777777777777', 2, true, 0, false)
  `)) !== null,
);

console.log("=== RLS isolation ===");
const readIds = async (uid, role, dbRole = "authenticated") =>
  asRole(uid, role, dbRole, async () =>
    (await db.query(`SELECT id FROM public.cefr_diagnostic_tests ORDER BY id`)).rows.map((r) => r.id),
  );

let anonBlocked = false;
try {
  await readIds(null, "", "anon");
} catch {
  anonBlocked = true;
}
ok("anon has zero table access to cefr_diagnostic_tests", anonBlocked);
ok("signed-in student reads zero rows directly from cefr_diagnostic_tests", (await readIds(KID_UID, "student")).length === 0);
ok("signed-in family reads zero rows directly from cefr_diagnostic_tests", (await readIds(FAM_UID, "family")).length === 0);

const teacherRows = await readIds(T_OWN, "teacher");
ok(
  "teacher sees ONLY their own class/student diagnostic — never prospective walk-ins or another teacher's class",
  teacherRows.length === 1 && teacherRows[0] === OWN_DIAG_ID,
  JSON.stringify(teacherRows),
);

const adminRows = await readIds(ADMIN, "admin");
ok("admin sees all diagnostics including prospective walk-ins", adminRows.length === 3);

console.log("=== model draft guard & teacher approval ===");
let directServiceBlocked = false;
try {
  await asRole(null, "", "service_role", () =>
    db.exec(`
      INSERT INTO public.cefr_assessments (student_id, class_id, source, source_id, level, level_score)
      VALUES ('${STU_OWN}', '${CLS_OWN}', 'diagnostic_test', '${OWN_DIAG_ID}', 'A2', 2)
    `),
  );
} catch (e) {
  directServiceBlocked = String(e.message || "").includes("draft until a teacher approves");
}
ok("service_role is blocked by cefr_model_point_guard from writing diagnostic_test directly to cefr_assessments", directServiceBlocked);

const draftId = await asRole(null, "", "service_role", async () => {
  const res = await db.query(`
    INSERT INTO public.cefr_assessment_drafts
      (student_id, class_id, source, source_id, level, level_score, confidence, evidence)
    VALUES
      ('${STU_OWN}', '${CLS_OWN}', 'diagnostic_test', '${OWN_DIAG_ID}', 'A2', 2, 0.84, 'Adaptive diagnostic measured A2.')
    RETURNING id
  `);
  return res.rows[0].id;
});
ok("service_role inserts undecided diagnostic_test draft into cefr_assessment_drafts", !!draftId);

let wrongTeacherBlocked = false;
try {
  await asRole(T_OTHER, "teacher", "authenticated", () =>
    db.query(`SELECT public.approve_cefr_draft($1::uuid, 'A2')`, [draftId]),
  );
} catch {
  wrongTeacherBlocked = true;
}
ok("another class's teacher cannot approve the diagnostic draft", wrongTeacherBlocked);

await asRole(T_OWN, "teacher", "authenticated", () =>
  db.query(`SELECT public.approve_cefr_draft($1::uuid, 'A2+')`, [draftId]),
);
const published = (
  await db.query(`SELECT source, level, created_by FROM public.cefr_assessments WHERE id = $1::uuid`, [draftId])
).rows[0];
ok(
  "the student's teacher approves diagnostic_test draft onto cefr_assessments",
  published?.source === "diagnostic_test" && published?.level === "A2+" && published?.created_by === T_OWN,
);

console.log(`adaptive-diagnostic-db: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
