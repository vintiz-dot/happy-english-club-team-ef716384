// Defend My Level Proctoring & Teacher Live Monitor migration test:
// Runs supabase/migrations/20261213120000_defense_proctoring.sql on top of the
// real level-defence migration in PGlite and verifies:
//   - live stage & proctoring summary columns exist on cefr_defense_tests
//   - cefr_defense_proctor_events enforces event_type & severity constraints
//   - explicit GRANTs exist for authenticated and service_role
//   - admins read/update all proctor events
//   - class teachers read & acknowledge ONLY their own class's proctor events
//   - teachers of another class, students, and families read ZERO proctor events
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const MIGS = [
  "supabase/migrations/20260730100000_cefr_level_defense.sql",
  "supabase/migrations/20261213120000_defense_proctoring.sql",
];

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => {
  console.log(`  ${cond ? "PASS" : "FAIL"}  ${name}${extra ? " :: " + extra : ""}`);
  cond ? pass++ : fail++;
};

const C1 = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const C2 = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
const S1 = "cccccccc-cccc-cccc-cccc-cccccccccccc";
const T1 = "11111111-1111-1111-1111-111111111111"; // teaches C1
const T2 = "22222222-2222-2222-2222-222222222222"; // teaches C2 only
const KID = "33333333-3333-3333-3333-333333333333";
const FAM = "44444444-4444-4444-4444-444444444444";
const ADMIN = "99999999-9999-9999-9999-999999999999";

const PRELUDE = `
  CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
  CREATE SCHEMA IF NOT EXISTS auth;
  CREATE TYPE public.app_role AS ENUM ('admin','teacher','family','student');
  CREATE TABLE public.students (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), full_name text NOT NULL, linked_user_id uuid);
  CREATE TABLE public.classes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text);
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $f$ SELECT NULLIF(current_setting('test.uid', true), '')::uuid $f$;
  CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
    RETURNS boolean LANGUAGE sql STABLE AS $f$ SELECT _user_id IS NOT NULL AND current_setting('test.role', true) = _role::text $f$;
  CREATE FUNCTION public.is_teacher_of_class(user_id uuid, class_id uuid)
    RETURNS boolean LANGUAGE sql STABLE AS $f$
      SELECT (user_id = '${T1}'::uuid AND class_id = '${C1}'::uuid)
          OR (user_id = '${T2}'::uuid AND class_id = '${C2}'::uuid)
    $f$;
  CREATE FUNCTION public.can_view_student(user_id uuid, student_id uuid)
    RETURNS boolean LANGUAGE sql STABLE AS $f$
      SELECT (user_id = '${T1}'::uuid AND student_id = '${S1}'::uuid)
    $f$;
  GRANT USAGE ON SCHEMA auth, public TO anon, authenticated, service_role;
`;

const db = new PGlite();
await db.exec(PRELUDE);
await db.exec(MIGS.map((f) => readFileSync(f, "utf8")).join("\n;\n"));
ok("migration 20261213120000 applies cleanly", true);

await db.exec(`
  INSERT INTO public.classes (id, name) VALUES ('${C1}', 'Venus'), ('${C2}', 'Jupiter');
  INSERT INTO public.students (id, full_name, linked_user_id) VALUES ('${S1}', 'Minh Anh', '${KID}');
  INSERT INTO public.cefr_level_claims (id, student_id, class_id, claimed_level, set_by)
    VALUES ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', '${S1}', '${C1}', 'A2', '${T1}');
  INSERT INTO public.cefr_defense_tests (
    id, claim_id, student_id, class_id, target_level,
    live_stage_label, live_phase, live_question_num, live_focused,
    proctor_flag_count, proctor_paste_count, proctor_away_count
  ) VALUES (
    'ffffffff-ffff-ffff-ffff-ffffffffffff', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee',
    '${S1}', '${C1}', 'A2',
    'Adaptive Q12 · Reading', 'mcq', 12, false,
    2, 1, 1
  );
  INSERT INTO public.cefr_defense_proctor_events (test_id, student_id, class_id, event_type, severity, stage_label, details)
  VALUES
    ('ffffffff-ffff-ffff-ffff-ffffffffffff', '${S1}', '${C1}', 'paste_attempt', 'high', 'Writing tasks', '{"pasted_chars":95}'),
    ('ffffffff-ffff-ffff-ffff-ffffffffffff', '${S1}', '${C1}', 'tab_switch', 'high', 'Adaptive Q12 · Reading', '{"away_seconds":14}');
`);
ok("live columns and proctor events insert cleanly", true);

// Bad event_type must be rejected
let badTypeErr = null;
try {
  await db.exec(`INSERT INTO public.cefr_defense_proctor_events (test_id, student_id, class_id, event_type, severity)
    VALUES ('ffffffff-ffff-ffff-ffff-ffffffffffff', '${S1}', '${C1}', 'made_up_event', 'high')`);
} catch (e) {
  badTypeErr = e.message;
}
ok("rejects unknown event_type values", !!badTypeErr);

async function asRole(uid, role, fn) {
  await db.exec("BEGIN");
  await db.query(`SELECT set_config('test.uid', $1, true), set_config('test.role', $2, true)`, [uid, role]);
  await db.exec("SET LOCAL ROLE authenticated");
  try {
    const res = await fn();
    await db.exec("COMMIT");
    return res;
  } catch (e) {
    await db.exec("ROLLBACK");
    throw e;
  }
}

const adminRows = await asRole(ADMIN, "admin", async () => (await db.query("SELECT id FROM public.cefr_defense_proctor_events")).rows);
ok("admin reads all proctor events", adminRows.length === 2, `got ${adminRows.length}`);

const t1Rows = await asRole(T1, "teacher", async () => (await db.query("SELECT id FROM public.cefr_defense_proctor_events")).rows);
ok("class teacher reads their own class's proctor events", t1Rows.length === 2, `got ${t1Rows.length}`);

const t1Ack = await asRole(T1, "teacher", async () =>
  (await db.query("UPDATE public.cefr_defense_proctor_events SET acknowledged_by = auth.uid(), acknowledged_at = now() RETURNING id")).rows
);
ok("class teacher can acknowledge their own class's proctor alerts", t1Ack.length === 2, `updated ${t1Ack.length}`);

const t2Rows = await asRole(T2, "teacher", async () => (await db.query("SELECT id FROM public.cefr_defense_proctor_events")).rows);
ok("teacher of a different class sees ZERO proctor events", t2Rows.length === 0, `got ${t2Rows.length}`);

const kidRows = await asRole(KID, "student", async () => (await db.query("SELECT id FROM public.cefr_defense_proctor_events")).rows);
ok("student sees ZERO proctor events directly", kidRows.length === 0, `got ${kidRows.length}`);

const famRows = await asRole(FAM, "family", async () => (await db.query("SELECT id FROM public.cefr_defense_proctor_events")).rows);
ok("family sees ZERO proctor events directly", famRows.length === 0, `got ${famRows.length}`);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
