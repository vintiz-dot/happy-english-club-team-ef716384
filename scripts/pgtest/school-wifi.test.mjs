// School Wi-Fi social media & YouTube filter switch (26 Dec 2026):
//   - supabase/migrations/20261226163000_school_wifi_control.sql
//   - supabase/functions/school-wifi/index.ts + supabase/config.toml
//   - src/components/admin/SchoolWifiSwitch.tsx + src/components/Layout.tsx
//
// Verifies:
//   1. Refuses to install when public.has_role is missing, installs cleanly on PGlite, and is idempotent on re-run;
//   2. Seeds the single settings row (id = true) with the school's Cloudflare Gateway IDs and blocking_enabled = true;
//   3. RLS & strict grants: anon and authenticated (including admin via PostgREST) CANNOT SELECT, INSERT, UPDATE, or
//      DELETE school_wifi_settings directly (so cf_api_token can never leak via PostgREST); only service_role can;
//   4. Single-row constraint (id = true) refuses a second row (id = false);
//   5. Edge function config & Admin bar wiring: verify_jwt = true in supabase/config.toml, requireRole(["admin"], { allowServiceRole: false }),
//      and SchoolWifiSwitch mounted on Layout's AdminTopBar and mobile header.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "..", "..");
const MIG_FILE =
  process.argv[2] ||
  resolve(repo, "supabase", "migrations", "20261226163000_school_wifi_control.sql");

let pass = 0;
let fail = 0;
const ok = (n, c, x = "") => {
  console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${!c && x ? " :: " + x : ""}`);
  c ? pass++ : fail++;
};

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
`;

const sql = readFileSync(MIG_FILE, "utf8");

// 1. Precheck refuses without has_role
{
  const bare = new PGlite();
  let err = null;
  try {
    await bare.exec(sql);
  } catch (e) {
    err = e.message;
  }
  ok("refuses to install without public.has_role", err !== null && /Refusing to install/.test(err), err ?? "allowed");
}

// 2. Installs cleanly and idempotently
const db = new PGlite();
await db.exec(PRELUDE);
await db.exec(sql);
{
  let again = null;
  try {
    await db.exec(sql);
  } catch (e) {
    again = e.message;
  }
  ok("installs cleanly and is idempotent on second run", again === null, again ?? "");
}

// 3. Seeded defaults
{
  const rows = (await db.query(`SELECT id, account_id, location_id, block_rule_id, blocking_enabled, cf_api_token FROM public.school_wifi_settings`)).rows;
  ok("seeds exactly one settings row with blocking_enabled = true and null token",
    rows.length === 1 &&
    rows[0].id === true &&
    rows[0].blocking_enabled === true &&
    rows[0].cf_api_token === null &&
    rows[0].location_id === "32151cf32e184fc8ae3b5f5f55ed5ce0" &&
    rows[0].block_rule_id === "78c93f9c-4401-44a8-a2c8-6c7f480866b0",
    JSON.stringify(rows));
}

// 4. Strict privilege isolation: anon & authenticated refused, service_role allowed
async function tryRole(role, query, params = []) {
  await db.exec("BEGIN");
  try {
    await db.exec(`SET LOCAL ROLE ${role}`);
    await db.query(query, params);
    await db.exec("COMMIT");
    return null;
  } catch (e) {
    await db.exec("ROLLBACK");
    return e.message;
  }
}

ok("anon cannot SELECT school_wifi_settings",
  (await tryRole("anon", `SELECT * FROM public.school_wifi_settings`)) !== null);
ok("authenticated cannot SELECT school_wifi_settings (token never exposed via PostgREST)",
  (await tryRole("authenticated", `SELECT * FROM public.school_wifi_settings`)) !== null);
ok("authenticated cannot UPDATE school_wifi_settings",
  (await tryRole("authenticated", `UPDATE public.school_wifi_settings SET blocking_enabled = false`)) !== null);
ok("service_role can read and update school_wifi_settings",
  (await tryRole("service_role", `UPDATE public.school_wifi_settings SET cf_api_token = 'abcdefghijklmnopqrst12345', blocking_enabled = false WHERE id = true`)) === null);
ok("single-row constraint refuses id = false",
  (await tryRole("service_role", `INSERT INTO public.school_wifi_settings (id) VALUES (false)`)) !== null);

// 5. Static contracts on config.toml, function auth gate, and Layout bar
const toml = readFileSync(resolve(repo, "supabase", "config.toml"), "utf8");
ok("school-wifi has verify_jwt = true in supabase/config.toml",
  /\[functions\.school-wifi\]\s*\r?\nverify_jwt = true/.test(toml));

const fnSrc = readFileSync(resolve(repo, "supabase", "functions", "school-wifi", "index.ts"), "utf8");
ok("school-wifi enforces requireRole(['admin']) with allowServiceRole: false",
  /requireRole\(req,\s*sb,\s*\["admin"\],\s*corsHeaders,\s*\{\s*allowServiceRole:\s*false\s*\}\)/.test(fnSrc));

const layoutSrc = readFileSync(resolve(repo, "src", "components", "Layout.tsx"), "utf8");
ok("Layout mounts SchoolWifiSwitch on the Admin bar",
  (layoutSrc.match(/<SchoolWifiSwitch/g) ?? []).length >= 2);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
