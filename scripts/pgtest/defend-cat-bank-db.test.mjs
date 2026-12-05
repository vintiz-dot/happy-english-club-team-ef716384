// Defend My Level's question bank (owner, 5 Dec 2026): the tables of
// 20261205150000_defend_level_adaptive_bank.sql, run against an in-process
// Postgres after the original level-defence migration.
//
// What it holds: a question has a sound shape (four options and a key, or a
// writing task with neither; listening has something to hear); only a
// teacher's review makes a question count; a child or family reads no
// question (answer keys) and no answers; a teacher reads the bank but not
// the children's answers; one answer per question per test; old tests stay
// 'mst'.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const MIGS = [
  "supabase/migrations/20260730100000_cefr_level_defense.sql",
  "supabase/migrations/20261205150000_defend_level_adaptive_bank.sql",
];
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };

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
    RETURNS boolean LANGUAGE sql STABLE AS $f$ SELECT current_setting('test.role', true) = 'teacher' $f$;
  GRANT USAGE ON SCHEMA auth, public TO anon, authenticated, service_role;
`;
const db = new PGlite();
await db.exec(PRELUDE);
await db.exec(MIGS.map((f) => readFileSync(f, "utf8")).join("\n;\n"));
ok("applies", true);
{
  let again = null;
  try { await db.exec(readFileSync(MIGS[1], "utf8")); } catch (e) { again = e.message; }
  ok("and applies a second time unchanged", again === null, again ?? "");
}

const ADMIN = "99999999-9999-9999-9999-999999999999";
const T1 = "11111111-1111-1111-1111-111111111111";
const KID = "33333333-3333-3333-3333-333333333333";
const S1 = "cccccccc-cccc-cccc-cccc-cccccccccccc";
await db.exec(`
  INSERT INTO public.students (id, full_name, linked_user_id) VALUES ('${S1}', 'A child', '${KID}');
  INSERT INTO public.cefr_level_claims (id, student_id, claimed_level, set_by) VALUES ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', '${S1}', 'A2', '${T1}');
  INSERT INTO public.cefr_defense_tests (id, claim_id, student_id, target_level) VALUES ('ffffffff-ffff-ffff-ffff-ffffffffffff', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', '${S1}', 'A2');
`);

async function as(uid, role, dbRole, fn) {
  await db.exec("BEGIN");
  await db.query(`SELECT set_config('test.uid', $1, true), set_config('test.role', $2, true)`, [uid ?? "", role ?? ""]);
  await db.exec(`SET LOCAL ROLE ${dbRole}`);
  try { const out = await fn(); await db.exec("COMMIT"); return out; }
  catch (e) { await db.exec("ROLLBACK"); throw e; }
}
const tryExec = async (sql) => { try { await db.exec(sql); return null; } catch (e) { return e.message; } };
const rows = async (uid, role, q) => as(uid, role, "authenticated", async () => (await db.query(q)).rows);

const item = (over = {}) => {
  const v = { kind: "'mcq'", skill: "'grammar'", cefr_level: "'A2'", prompt: "'She ___ to school.'",
    options: `'["go","goes","going","gone"]'::jsonb`, correct_index: "1", difficulty: "-1.4", difficulty_prior: "-1.4",
    audio_script: "NULL", status: "'draft'", reviewed_by: "NULL", ...over };
  return `INSERT INTO public.defense_items (${Object.keys(v).join(", ")}) VALUES (${Object.values(v).join(", ")}) RETURNING id`;
};

console.log("=== shape ===");
ok("a sound multiple-choice draft is saved", (await tryExec(item())) === null);
ok("three options are refused", (await tryExec(item({ options: `'["a","b","c"]'::jsonb` }))) !== null);
ok("a key outside 0-3 is refused", (await tryExec(item({ correct_index: "4" }))) !== null);
ok("a writing task with options is refused", (await tryExec(item({ kind: "'writing'", skill: "'writing'" }))) !== null);
ok("a writing task without options is saved", (await tryExec(item({ kind: "'writing'", skill: "'writing'", options: "NULL", correct_index: "NULL" }))) === null);
ok("a listening question with nothing to hear is refused", (await tryExec(item({ skill: "'listening'" }))) !== null);
ok("a listening question with its script is saved", (await tryExec(item({ skill: "'listening'", audio_script: "'Tom: Where is my bag?'" }))) === null);
ok("a live question nobody reviewed is refused", (await tryExec(item({ status: "'live'" }))) !== null);
ok("a live question a teacher reviewed is saved", (await tryExec(item({ status: "'live'", reviewed_by: `'${T1}'` }))) === null);
ok("an unknown level is refused", (await tryExec(item({ cefr_level: "'C2'" }))) !== null);

const itemId = (await db.query(`SELECT id FROM public.defense_items WHERE status = 'live' LIMIT 1`)).rows[0].id;

console.log("=== answers ===");
const answer = `INSERT INTO public.defense_item_responses (test_id, student_id, item_id, seq, scored, answer, correct)
  VALUES ('ffffffff-ffff-ffff-ffff-ffffffffffff', '${S1}', '${itemId}', 1, true, 1, true)`;
ok("an answer is recorded", (await tryExec(answer)) === null);
ok("the same question twice in one test is refused", (await tryExec(answer)) !== null);
ok("an answer outside 0-3 is refused", (await tryExec(answer.replace("1, true, 1, true", "2, true, 7, false"))) !== null);

console.log("=== tests ===");
ok("an existing test stays the staged one", (await db.query(`SELECT engine FROM public.cefr_defense_tests`)).rows[0].engine === "mst");
ok("an unknown engine is refused", (await tryExec(`UPDATE public.cefr_defense_tests SET engine = 'x'`)) !== null);

console.log("=== who reads what ===");
ok("a child reads no question (answer keys)", (await rows(KID, "student", "SELECT id FROM public.defense_items")).length === 0);
ok("a family reads no question", (await rows(KID, "family", "SELECT id FROM public.defense_items")).length === 0);
ok("a child reads no answers", (await rows(KID, "student", "SELECT id FROM public.defense_item_responses")).length === 0);
ok("a teacher reads the bank", (await rows(T1, "teacher", "SELECT id FROM public.defense_items")).length >= 4);
ok("a teacher reads no child's answers here", (await rows(T1, "teacher", "SELECT id FROM public.defense_item_responses")).length === 0);
ok("a teacher cannot write the bank directly", await (async () => {
  try { await as(T1, "teacher", "authenticated", () => db.exec(`UPDATE public.defense_items SET prompt = 'x'`)); }
  catch { return true; }
  return (await db.query(`SELECT count(*)::int AS n FROM public.defense_items WHERE prompt = 'x'`)).rows[0].n === 0;
})());
ok("an admin reads the answers", (await rows(ADMIN, "admin", "SELECT id FROM public.defense_item_responses")).length === 1);
ok("an admin reads the calibration runs", (await rows(ADMIN, "admin", "SELECT id FROM public.defense_calibration_runs")).length === 0);

console.log(`defend-cat-bank-db: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
