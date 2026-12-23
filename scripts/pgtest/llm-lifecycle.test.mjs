// PGlite regression test for 20261223030000_llm_error_visibility_and_lifecycle.sql:
//   - Widens lesson_report_drafts.error (<=1000) and lesson_report_finish (<=900)
//   - Widens llm_usage_events.error_code (<=600)
//   - Creates llm_model_replacements with admin-only SELECT RLS
//   - Installs llm_admin_model_lifecycle_status() RPC with admin gate
//   - Fully idempotent on re-run
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "..", "..");
const BASE_MIG = resolve(repo, "supabase", "migrations", "20261221163000_llm_api_control_center.sql");
const NEW_MIG = resolve(repo, "supabase", "migrations", "20261223030000_llm_error_visibility_and_lifecycle.sql");

let pass = 0;
let fail = 0;
const ok = (n, c, x = "") => {
  console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${!c && x ? " :: " + x : ""}`);
  c ? pass++ : fail++;
};

const ADMIN_ID = "11111111-1111-4111-8111-111111111111";
const TEACHER_ID = "22222222-2222-4222-8222-222222222222";

const db = new PGlite();
await db.exec(`
  CREATE ROLE anon;
  CREATE ROLE authenticated;
  CREATE ROLE service_role BYPASSRLS;
  CREATE SCHEMA auth;
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
    $f$ SELECT NULLIF(current_setting('test.uid', true), '')::uuid $f$;
  GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
  CREATE TYPE public.app_role AS ENUM ('admin', 'teacher', 'family', 'student');
  CREATE TABLE public.user_roles (user_id uuid NOT NULL, role public.app_role NOT NULL, UNIQUE (user_id, role));
  CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
    $f$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $f$;
  GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
  GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO anon, authenticated, service_role;
  CREATE FUNCTION public.lesson_report_teacher_can(p_session uuid) RETURNS boolean
    LANGUAGE sql STABLE AS $f$ SELECT true $f$;
  CREATE TABLE public.lesson_report_drafts (
    session_id uuid PRIMARY KEY,
    status text NOT NULL DEFAULT 'building',
    run integer NOT NULL DEFAULT 1,
    body jsonb,
    model text,
    usage jsonb,
    error text CHECK (error IS NULL OR length(error) <= 200),
    started_at timestamptz NOT NULL DEFAULT now(),
    finished_at timestamptz
  );
  INSERT INTO public.user_roles VALUES ('${ADMIN_ID}', 'admin'), ('${TEACHER_ID}', 'teacher');
`);

await db.exec(readFileSync(BASE_MIG, "utf8"));
const migSql = readFileSync(NEW_MIG, "utf8");
await db.exec(migSql);
await db.exec(migSql); // idempotent re-run

const asRole = async (role, uid, sql, params = []) => {
  await db.exec(`RESET ROLE; SELECT set_config('test.uid', '${uid ?? ""}', false); SET ROLE ${role};`);
  try {
    return await db.query(sql, params);
  } finally {
    await db.exec("RESET ROLE; SELECT set_config('test.uid', '', false);");
  }
};

// 1. Long error message (>200 chars) survives lesson_report_finish and llm_usage_events
const longErr = "openai 404 (model_not_found): " + "The model `gpt-5` has been deprecated. ".repeat(10);
await db.query("INSERT INTO public.lesson_report_drafts (session_id, status, run) VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'building', 1)");
await db.query("SELECT public.lesson_report_finish('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 1, NULL, NULL, NULL, $1)", [longErr]);
const dRes = await db.query("SELECT error FROM public.lesson_report_drafts WHERE session_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'");
ok("lesson_report_finish stores >200 char error without truncating at 200", dRes.rows[0].error.length === longErr.length, String(dRes.rows[0].error.length));

const usageErr = "openai 404 (model_not_found): " + "x".repeat(350);
await db.query(
  "INSERT INTO public.llm_usage_events (task_key, function_name, provider, model_id, status, error_code) VALUES ('lesson-report-draft', 'lesson-report-draft', 'openai', 'gpt-5', 'error', $1)",
  [usageErr],
);
const uRes = await db.query("SELECT error_code FROM public.llm_usage_events LIMIT 1");
ok("llm_usage_events accepts error_code up to 600 chars", uRes.rows[0].error_code.length === usageErr.length);

// 2. Replacement log RLS & admin RPC
await db.query(
  "INSERT INTO public.llm_model_replacements (trigger, action, provider, old_model_id, new_provider, new_model_id, task_key, reason) VALUES ('cron', 'replaced_primary', 'openai', 'gpt-5', 'openai', 'gpt-5.6-luna', 'lesson-report-draft', 'Deprecated 404')",
);
const tRows = await asRole("authenticated", TEACHER_ID, "SELECT count(*)::int AS n FROM public.llm_model_replacements");
ok("teacher reads 0 rows from llm_model_replacements", tRows.rows[0].n === 0);

let teacherRpcErr = null;
try {
  await asRole("authenticated", TEACHER_ID, "SELECT public.llm_admin_model_lifecycle_status()");
} catch (e) {
  teacherRpcErr = String(e);
}
ok("teacher is refused by llm_admin_model_lifecycle_status()", teacherRpcErr !== null);

const statusRes = await asRole("authenticated", ADMIN_ID, "SELECT public.llm_admin_model_lifecycle_status() AS s");
ok("admin reads lifecycle status with replacement audit row", statusRes.rows[0].s.recent.length === 1 && statusRes.rows[0].s.recent[0].new_model_id === "gpt-5.6-luna");

await db.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
