#!/usr/bin/env node
// Opens the app's main pages in a real browser as each made-up person of rehearsal_setup.py and lists what broke.
//   node rehearsal-pages.mjs --config <rehearsal-config.json>     needs playwright-core and Edge or Chrome
// Prints page addresses, request paths without their query, and statuses. Never names, contents or passwords.
import { readFileSync } from "node:fs";
import { chromium } from "playwright-core";

const cfg = JSON.parse(readFileSync(process.argv[process.argv.indexOf("--config") + 1], "utf8"));
const base = new URL(cfg.supabaseBaseUrl).origin;
const f = cfg.fixtures;
const PAGES = {
  admin: ["/admin", "/students", `/students/${f.studentId}`, `/students/${f.studentId}/tuition`, "/families", "/classes", `/admin/classes/${f.classId}`, "/teachers", "/tuition", "/schedule", "/admin/tuition-review", "/lesson-packs"],
  teacher: ["/teacher/dashboard", "/teacher/attendance", `/teacher/classes/${f.classId}`, "/teacher/recorder", "/teacher/leaderboards", "/teacher/lesson-reports", "/teacher/resources", "/teacher/assignments", "/teacher/payroll", "/teacher/arcade"],
  family: ["/family/dashboard", "/dashboard", "/tuition", "/schedule"],
  student: ["/student/dashboard", "/student/assignments", "/student/lessons", "/student/lesson-reports", "/student/vocabulary", "/student/games", "/student/resources"],
};
const browser = await chromium.launch({ channel: process.env.HEC_BROWSER || "msedge" });
let bad = 0;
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
  console.log(`${inside ? "ok " : "BAD"} ${role} signs in`);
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
    console.log(`${faults.length ? "BAD" : "ok "} ${role} ${p.replace(/[0-9a-f-]{36}/, ":id")}${faults.length ? "\n      " + faults.join("\n      ") : ""}`);
  }
  await ctx.close();
}
await browser.close();
console.log(bad ? `${bad} to look at` : "every page opened clean");
process.exit(bad ? 1 : 0);
