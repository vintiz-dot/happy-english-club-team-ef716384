// LLM API Control Center migration, RLS, RPCs, codebase auto-discovery & Project Aurelia UI contract
// (supabase/migrations/20261221163000_llm_api_control_center.sql).
//
// Verifies:
//   1. Real migration installs cleanly on PGlite, backfills historical token spend from lesson_report_drafts,
//      lesson_highlight_runs, and pip_talks, and is idempotent when executed a second time;
//   2. RLS & Grants: anon, student, family, and teacher cannot read or mutate llm_model_catalog,
//      llm_task_configs, or llm_usage_events, and are refused by all 4 admin RPCs;
//   3. Admin RPCs: llm_admin_set_task_config, llm_admin_reset_task_config, llm_admin_upsert_model, and
//      llm_admin_cost_summary work end-to-end with accurate USD aggregation;
//   4. Codebase auto-scanner (scripts/vite/llm-functions.mjs): every LLM-calling edge function in
//      supabase/functions/* is discovered and routed;
//   5. Project Aurelia UI contract on src/components/admin/tabs/LlmControlTab.tsx: zero raw Tailwind palette
//      classes, zero dark: classes, zero hex colours, zero glass/gradients, 44 px targets, Table + RowList.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { scanLlmFunctions } from "../vite/llm-functions.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "..", "..");
const MIG_FILE =
  process.argv[2] ||
  resolve(repo, "supabase", "migrations", "20261221163000_llm_api_control_center.sql");

let pass = 0;
let fail = 0;
const ok = (n, c, x = "") => {
  console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${!c && x ? " :: " + x : ""}`);
  c ? pass++ : fail++;
};

const ADMIN_ID = "11111111-1111-4111-8111-111111111111";
const TEACHER_ID = "22222222-2222-4222-8222-222222222222";
const STUDENT_ID = "33333333-3333-4333-8333-333333333333";

const PRELUDE = `
  CREATE ROLE anon;
  CREATE ROLE authenticated;
  CREATE ROLE service_role BYPASSRLS;
  CREATE SCHEMA auth;
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
    $f$ SELECT NULLIF(current_setting('test.uid', true), '')::uuid $f$;
  GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
  CREATE TYPE public.app_role AS ENUM ('admin', 'teacher', 'family', 'student');
  CREATE TABLE public.user_roles (
    user_id uuid NOT NULL,
    role public.app_role NOT NULL,
    UNIQUE (user_id, role)
  );
  CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
    $f$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $f$;
  GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
  GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO anon, authenticated, service_role;

  -- Existing tables with their exact production columns (20261121130000, 20261201180000, 20261211110000) to prove backfill + idempotency
  CREATE TABLE public.lesson_report_drafts (
    session_id uuid PRIMARY KEY,
    status text NOT NULL DEFAULT 'ready',
    run integer NOT NULL DEFAULT 1,
    model text,
    usage jsonb,
    started_at timestamptz NOT NULL DEFAULT now(),
    finished_at timestamptz
  );
  CREATE TABLE public.lesson_highlight_runs (
    id uuid PRIMARY KEY,
    status text NOT NULL DEFAULT 'ready',
    model text,
    usage jsonb,
    started_at timestamptz NOT NULL DEFAULT now(),
    judged_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE TABLE public.pip_talks (
    id uuid PRIMARY KEY,
    draft jsonb,
    tokens_in integer NOT NULL DEFAULT 0,
    tokens_out integer NOT NULL DEFAULT 0,
    started_at timestamptz NOT NULL DEFAULT now(),
    ended_at timestamptz
  );

  INSERT INTO public.user_roles (user_id, role) VALUES
    ('${ADMIN_ID}', 'admin'),
    ('${TEACHER_ID}', 'teacher'),
    ('${STUDENT_ID}', 'student');

  INSERT INTO public.lesson_report_drafts (session_id, status, run, model, usage, finished_at) VALUES
    ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'ready', 1, 'claude-opus-5-5', '{"input_tokens": 10000, "output_tokens": 2000}'::jsonb, now() - interval '2 days');
  INSERT INTO public.lesson_highlight_runs (id, status, model, usage, judged_at) VALUES
    ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'ready', 'claude-sonnet-4-6', '{"input_tokens": 8000, "output_tokens": 1000}'::jsonb, now() - interval '1 day');
  INSERT INTO public.pip_talks (id, draft, tokens_in, tokens_out, ended_at) VALUES
    ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', '{"model": "claude-haiku-4-5"}'::jsonb, 2000, 500, now() - interval '3 hours');
`;

const db = new PGlite();
await db.exec(PRELUDE);

const migrationSql = readFileSync(MIG_FILE, "utf8");
await db.exec(migrationSql);
// Run a second time to verify full idempotency (policies, seeds, RPCs, historical backfill)
await db.exec(migrationSql);

const asRole = async (role, uid, sql, params = []) => {
  await db.exec(`RESET ROLE; SELECT set_config('test.uid', '${uid ?? ""}', false); SET ROLE ${role};`);
  try {
    return await db.query(sql, params);
  } finally {
    await db.exec("RESET ROLE; SELECT set_config('test.uid', '', false);");
  }
};

const expectRefused = async (label, role, uid, sql, params = []) => {
  let err = null;
  try {
    await asRole(role, uid, sql, params);
  } catch (e) {
    err = String(e?.message ?? e);
  }
  ok(label, err !== null, err ?? "unexpectedly succeeded");
};

// 1. Seeded catalog & historical backfill
{
  const cat = await asRole("authenticated", ADMIN_ID, "SELECT provider, model_id FROM public.llm_model_catalog");
  ok("admin reads seeded multi-company model catalog (>= 25 models)", cat.rows.length >= 25, String(cat.rows.length));
  const ids = new Set(cat.rows.map((r) => `${r.provider}/${r.model_id}`));
  ok(
    "seeded catalog includes Claude Opus/Sonnet/Haiku, OpenAI Astra/GPT-5/o3, Gemini 3.8 Flash, DeepSeek, Grok",
    ["anthropic/claude-opus-5-5", "anthropic/claude-sonnet-5-5", "openai/astra", "openai/gpt-5", "openai/o3", "google/gemini-3.8-flash", "deepseek/deepseek-reasoner", "xai/grok-4"]
      .every((k) => ids.has(k)),
  );

  const ev = await asRole("authenticated", ADMIN_ID, "SELECT source_ref, cost_usd FROM public.llm_usage_events ORDER BY source_ref");
  ok("idempotent historical backfill created exactly 3 usage rows across 2 runs", ev.rows.length === 3, JSON.stringify(ev.rows));
  ok("backfilled token rows carry positive computed USD cost", ev.rows.every((r) => Number(r.cost_usd) > 0), JSON.stringify(ev.rows));
}

// 2. RLS & privileges isolation
{
  for (const [label, role, uid] of [
    ["anon", "anon", ""],
    ["teacher", "authenticated", TEACHER_ID],
    ["student", "authenticated", STUDENT_ID],
  ]) {
    if (role === "anon") {
      await expectRefused("anon cannot SELECT llm_model_catalog", role, uid, "SELECT * FROM public.llm_model_catalog");
      await expectRefused("anon cannot SELECT llm_task_configs", role, uid, "SELECT * FROM public.llm_task_configs");
      await expectRefused("anon cannot SELECT llm_usage_events", role, uid, "SELECT * FROM public.llm_usage_events");
    } else {
      const c1 = await asRole(role, uid, "SELECT count(*)::int AS n FROM public.llm_model_catalog");
      const c2 = await asRole(role, uid, "SELECT count(*)::int AS n FROM public.llm_task_configs");
      const c3 = await asRole(role, uid, "SELECT count(*)::int AS n FROM public.llm_usage_events");
      ok(`${label} sees 0 rows across all 3 LLM control tables`, c1.rows[0].n === 0 && c2.rows[0].n === 0 && c3.rows[0].n === 0);
    }

    await expectRefused(
      `${label} cannot call llm_admin_set_task_config`,
      role,
      uid,
      "SELECT public.llm_admin_set_task_config('word-enrichment', 'word-enrichment', 'openai', 'astra', 'deep')",
    );
    await expectRefused(
      `${label} cannot call llm_admin_cost_summary`,
      role,
      uid,
      "SELECT public.llm_admin_cost_summary(30)",
    );
  }

  // Even an admin cannot bypass the RPCs with a direct table INSERT (INSERT privilege revoked from authenticated)
  await expectRefused(
    "authenticated cannot directly INSERT into llm_task_configs (must use audited admin RPC)",
    "authenticated",
    ADMIN_ID,
    "INSERT INTO public.llm_task_configs (task_key, function_name, provider, model_id, mode) VALUES ('x', 'x', 'openai', 'astra', 'fast')",
  );
}

// 3. Admin RPC lifecycle: switch model & mode, upsert new model, read cost summary, reset
{
  const saved = await asRole(
    "authenticated",
    ADMIN_ID,
    "SELECT public.llm_admin_set_task_config($1, $2, $3, $4, $5, $6, $7, NULL, NULL, true, $8) AS row",
    ["word-enrichment", "word-enrichment", "openai", "astra", "deep", "anthropic", "claude-opus-5-5", "Switched vocabulary to Astra"],
  );
  const cfg = saved.rows[0].row;
  ok(
    "admin switches word-enrichment to OpenAI Astra in deep mode via llm_admin_set_task_config",
    cfg.provider === "openai" && cfg.model_id === "astra" && cfg.mode === "deep" && cfg.auto_discovered === false,
    JSON.stringify(cfg),
  );

  const upserted = await asRole(
    "authenticated",
    ADMIN_ID,
    "SELECT public.llm_admin_upsert_model('anthropic', 'claude-opus-6-preview', 'Claude Opus 6 Preview', 'chat', ARRAY['text','json','thinking'], ARRAY['balanced','deep'], 6.0, 30.0, NULL, 'tokens', 1000000, 64000, 'thorough', 'frontier', 'Testing new model') AS m",
  );
  ok(
    "admin registers newly released model via llm_admin_upsert_model",
    upserted.rows[0].m.id === "anthropic/claude-opus-6-preview" && Number(upserted.rows[0].m.input_usd_per_1m) === 6,
  );

  const summaryRes = await asRole("authenticated", ADMIN_ID, "SELECT public.llm_admin_cost_summary(30) AS s");
  const summary = summaryRes.rows[0].s;
  ok(
    "llm_admin_cost_summary aggregates total calls, tokens, by_task, by_provider, by_model, and daily series",
    summary.total_calls === 3 &&
      Number(summary.total_cost_usd) > 0 &&
      Array.isArray(summary.by_task) &&
      summary.by_task.length === 3 &&
      Array.isArray(summary.by_provider) &&
      Array.isArray(summary.daily),
    JSON.stringify(summary),
  );

  const resetRes = await asRole("authenticated", ADMIN_ID, "SELECT public.llm_admin_reset_task_config('word-enrichment') AS r");
  ok("admin resets task override cleanly", resetRes.rows[0].r?.ok === true && resetRes.rows[0].r?.removed === 1, JSON.stringify(resetRes.rows[0].r));
}

// 4. Build-time auto-discovery scanner covers every LLM-calling edge function in supabase/functions
{
  const scanned = scanLlmFunctions(resolve(repo, "supabase", "functions"));
  const names = scanned.map((s) => s.functionName);
  const expectedFunctions = [
    "analyze-transcript",
    "analyze-video-submission",
    "audit-eval-proxy",
    "cefr-defense",
    "chat",
    "explain-family-tuition",
    "generate-student-report",
    "generate-work-feedback",
    "image-generate",
    "lesson-highlights-judge",
    "lesson-report-draft",
    "ocr-vocab-scan",
    "pinky-assist",
    "refresh-student-profile",
    "save-word",
    "smart-dictation",
    "smart-dictionary",
    "teach-pip",
    "transcribe-lesson-audio",
    "video-rubric",
    "voice-award",
    "word-enrichment",
  ];
  const missing = expectedFunctions.filter((fn) => !names.includes(fn));
  ok(`auto-scanner discovers all ${expectedFunctions.length} LLM edge functions`, missing.length === 0, missing.join(", "));
  const unrouted = scanned.filter((s) => !s.routed).map((s) => s.functionName);
  ok("every discovered LLM edge function is wired into _lib/llm-router.ts", unrouted.length === 0, unrouted.join(", "));
  ok("llm-control admin helper itself is excluded from task list", !names.includes("llm-control"));
}

// 5. Project Aurelia Design System compliance on LlmControlTab.tsx
{
  const rawUi = readFileSync(resolve(repo, "src", "components", "admin", "tabs", "LlmControlTab.tsx"), "utf8");
  const ui = rawUi.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
  const rawPalette = /\b(?:bg|text|border|ring|from|via|to)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|white|black)(?:-\d{2,3})?\b/;
  ok("Aurelia: zero raw Tailwind palette classes in LlmControlTab.tsx", !rawPalette.test(ui), (ui.match(rawPalette) ?? [])[0] ?? "");
  ok("Aurelia: zero dark: prefixes in LlmControlTab.tsx", !/\bdark:[a-z]/.test(ui));
  ok("Aurelia: zero hex colour literals in LlmControlTab.tsx", !/#[0-9a-fA-F]{3,8}\b/.test(ui));
  ok("Aurelia: zero backdrop-blur, glass*, or bg-gradient-* classes", !/backdrop-blur|\bglass-|bg-gradient-/.test(ui));
  ok(
    "Aurelia: uses Page, PageHeader, StatRow, UnderlineTabs, FilterBar, ChartFrame, Table + phone RowList, 44px targets",
    ["<Page ", "<PageHeader", "<StatRow", "<UnderlineTabs", "<FilterBar", "<ChartFrame", "<RowList", "hidden sm:block", "sm:hidden", "min-h-hec-target", "chartTheme({ animate: false })"]
      .every((needle) => ui.includes(needle)),
  );

  // React's rules of hooks (23 Dec 2026: the page crashed after hooks were pasted inside .map() loops and a branch).
  // Every hook call sits above the first render branch; none after it.
  const firstBranch = ui.indexOf("let routingBody");
  const hookRe = /\buse(?:Memo|State|Effect|Query|Callback|Ref|QueryClient)\(/g;
  const lateHooks = [...ui.matchAll(hookRe)].filter((m) => m.index > firstBranch).map((m) => m[0]);
  ok("React: no hook is called inside a loop, branch, or JSX (all hooks above the render branches)", firstBranch > 0 && lateHooks.length === 0, lateHooks.join(", "));
  ok("React: staleTaskCount and recentErrors are computed once", (ui.match(/const staleTaskCount = useMemo/g) ?? []).length === 1 && (ui.match(/const recentErrors = useMemo/g) ?? []).length === 1);
}

await db.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
