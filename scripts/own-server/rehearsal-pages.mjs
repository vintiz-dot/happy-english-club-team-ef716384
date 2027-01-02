#!/usr/bin/env node
// Opens the app's main pages in a real browser as each made-up person of rehearsal_setup.py and lists what broke.
//   node rehearsal-pages.mjs --config <rehearsal-config.json>     needs playwright-core and Edge or Chrome
//
// Safety rails:
//   - Strict allowlist: refuses every target URL except http://127.0.0.1:18000 before the first network request.
//   - Practice marker check: refuses unless the database behind http://127.0.0.1:18000 carries public.hec_rehearsal_marker.
//   - Prints page addresses, request paths without their query, and statuses. Never names, contents or passwords.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  SYNTHETIC_EMAIL_RE,
  assertAllowedRehearsalUrl,
  assertRehearsalDatabaseMarker,
} from "./rehearsal-walk.mjs";

export function validatePagesConfig(rawCfg) {
  if (!rawCfg || typeof rawCfg !== "object") {
    throw new Error("Rehearsal pages config is required");
  }
  const supabaseBaseUrl = assertAllowedRehearsalUrl(String(rawCfg.supabaseBaseUrl ?? ""), "supabaseBaseUrl");
  const appBaseUrl =
    rawCfg.appBaseUrl !== undefined && rawCfg.appBaseUrl !== null && String(rawCfg.appBaseUrl).trim() !== ""
      ? assertAllowedRehearsalUrl(String(rawCfg.appBaseUrl), "appBaseUrl")
      : supabaseBaseUrl;

  if (!rawCfg.anonKey || typeof rawCfg.anonKey !== "string") {
    throw new Error("anonKey is required");
  }
  for (const role of ["admin", "teacher", "family", "student"]) {
    const acct = rawCfg.accounts?.[role];
    if (!acct?.email || !acct?.password) {
      throw new Error(`Missing credentials for synthetic ${role} account`);
    }
    if (!SYNTHETIC_EMAIL_RE.test(String(acct.email).trim())) {
      throw new Error(`Refusing non-synthetic email for ${role}`);
    }
  }
  const fx = rawCfg.fixtures ?? {};
  if (!fx.studentId || !fx.classId) {
    throw new Error("Missing synthetic fixtures (studentId / classId)");
  }
  return {
    supabaseBaseUrl,
    appBaseUrl,
    anonKey: rawCfg.anonKey,
    accounts: rawCfg.accounts,
    fixtures: fx,
  };
}

export async function runRehearsalPages(
  rawCfg,
  {
    fetchImpl = fetch,
    launchBrowser = null,
    log = (line) => console.log(line),
  } = {},
) {
  const cfg = validatePagesConfig(rawCfg);
  await assertRehearsalDatabaseMarker(cfg, fetchImpl);

  const base = new URL(cfg.appBaseUrl).origin;
  const f = cfg.fixtures;
  const PAGES = {
    admin: ["/admin", "/students", `/students/${f.studentId}`, `/students/${f.studentId}/tuition`, "/families", "/classes", `/admin/classes/${f.classId}`, "/teachers", "/tuition", "/schedule", "/admin/tuition-review", "/lesson-packs"],
    teacher: ["/teacher/dashboard", "/teacher/attendance", `/teacher/classes/${f.classId}`, "/teacher/recorder", "/teacher/leaderboards", "/teacher/lesson-reports", "/teacher/resources", "/teacher/assignments", "/teacher/payroll", "/teacher/arcade"],
    family: ["/family/dashboard", "/dashboard", "/tuition", "/schedule"],
    student: ["/student/dashboard", "/student/assignments", "/student/lessons", "/student/lesson-reports", "/student/vocabulary", "/student/games", "/student/resources"],
  };

  const browser = launchBrowser
    ? await launchBrowser()
    : await (await import("playwright-core")).chromium.launch({ channel: process.env.HEC_BROWSER || "msedge" });

  let bad = 0;
  try {
    for (const [role, pages] of Object.entries(PAGES)) {
      const ctx = await browser.newContext();
      const page = await ctx.newPage();
      let seen = [];
      page.on("response", (r) => {
        const u = new URL(r.url());
        if (r.status() >= 400 && u.origin === base) seen.push(`${r.status()} ${r.request().method()} ${u.pathname}`);
      });
      page.on("pageerror", (e) => seen.push(`page error: ${e.name}`));
      page.on("dialog", (d) => d.dismiss());
      await page.goto(`${base}/auth`);
      await page.locator('input[type="password"]').first().waitFor({ timeout: 30000 });
      await page.locator('input[type="email"], input[name="email"], input#email, input[autocomplete~="username"]').first().fill(cfg.accounts[role].email);
      await page.locator('input[type="password"]').first().fill(cfg.accounts[role].password);
      await page.locator('input[type="password"]').first().press("Enter");
      const inside = await page.waitForURL((u) => !u.pathname.startsWith("/auth"), { timeout: 30000 }).then(() => true, () => false);
      log(`${inside ? "ok " : "BAD"} ${role} signs in`);
      if (!inside) bad++;
      for (const p of inside ? pages : []) {
        seen = [];
        await page.goto(base + p);
        await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {});
        const text = (await page.locator("body").innerText()).trim();
        const sentBack = new URL(page.url()).pathname.startsWith("/auth");
        const broke = /something went wrong|could not load|couldn't load|failed to load/i.exec(text)?.[0];
        const faults = [...new Set(seen), ...(sentBack ? ["sent back to sign-in"] : []), ...(broke ? [`says "${broke}"`] : []), ...(text.length < 40 ? ["empty page"] : [])];
        if (faults.length) bad++;
        log(`${faults.length ? "BAD" : "ok "} ${role} ${p.replace(/[0-9a-f-]{36}/, ":id")}${faults.length ? "\n      " + faults.join("\n      ") : ""}`);
      }
      await ctx.close();
    }
  } finally {
    await browser.close();
  }
  log(bad ? `${bad} to look at` : "every page opened clean");
  return { ok: bad === 0, bad };
}

const isCli = Boolean(process.argv[1]) && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isCli) {
  const cfgIdx = process.argv.indexOf("--config");
  const cfgPath = cfgIdx > 0 ? process.argv[cfgIdx + 1] : "";
  if (!cfgPath) {
    console.error("Usage: node scripts/own-server/rehearsal-pages.mjs --config <rehearsal-config.json>");
    process.exit(2);
  }
  let raw;
  try {
    raw = JSON.parse(readFileSync(cfgPath, "utf8"));
  } catch {
    console.error("Could not read rehearsal config file.");
    process.exit(2);
  }
  try {
    const res = await runRehearsalPages(raw);
    process.exit(res.ok ? 0 : 1);
  } catch (e) {
    console.error(`Refused or failed: ${e instanceof Error ? e.message : String(e)}`);
    process.exit(1);
  }
}
