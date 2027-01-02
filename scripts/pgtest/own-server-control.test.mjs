// Control center on our own server (2 Jan 2027). The setting is supabase/functions/_lib/app-host.ts. With it as it is,
// the real page and the real functions ops-control, db-nightly-restart and rebuild-kit make no request to the hosted
// project, and the page shows only measured facts. With the setting turned back, each does what it did before.
// Every outside call is answered here and counted; nothing leaves this machine.
import { build } from "esbuild";
import { JSDOM } from "jsdom";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repo = fileURLToPath(new URL("../../", import.meta.url));
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want), JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
const SETTING = 'APP_HOST: AppHost = "own-server"';
const HOSTED = /supabase\.(com|co)\b/;
/** The way back: the same code with the one word changed. */
const turnedBack = (host) => ({ name: "setting", setup(b) {
  if (host === "own-server") return;
  b.onLoad({ filter: /_lib[\\/]app-host\.ts$/ }, (a) => {
    const s = readFileSync(a.path, "utf8");
    if (!s.includes(SETTING)) throw new Error("the setting moved");
    return { loader: "ts", contents: s.replace(SETTING, 'APP_HOST: AppHost = "hosted"') };
  });
} });
ok("our own server is the default", readFileSync(join(repo, "supabase/functions/_lib/app-host.ts"), "utf8").includes(SETTING));

const H = 3.6e6;
const ago = (h) => new Date(Date.now() - h * H).toISOString();
const row = (h, restore = { ok: true, tables: 300, rows: 90000, auth_users: 80, tested_at: ago(h) }) => ({ at: ago(h), ok: true, bytes: 21e6, made_by: "server", restore });

async function page(host, { hourly, backups = [row(6)], vitals = true, log = [] }) {
  const answers = {
    "rpc:ops_db_vitals": vitals && { at: ago(0), size_bytes: 240e6, connections: 14, max_connections: 100, started_at: ago(5), longest_s: 0, recording: 0, uploading: 0 },
    ops_backups: backups, ops_fix_log: log,
  };
  const out = await build({
    absWorkingDir: repo, bundle: true, write: false, format: "iife", jsx: "automatic", logLevel: "silent", alias: { "@": "./src" },
    define: { "process.env.NODE_ENV": '"production"', "import.meta.env": "{}", "import.meta.glob": "__glob" },
    loader: { ".css": "empty", ".png": "empty", ".jpg": "empty", ".svg": "empty", ".webp": "empty", ".woff2": "empty" },
    plugins: [turnedBack(host), { name: "fakes", setup(b) {
      b.onResolve({ filter: /^@\/(integrations\/supabase\/client|hooks\/useAuth)$/ }, (a) => ({ path: a.path, namespace: "fake" }));
      b.onResolve({ filter: /^virtual:/ }, (a) => ({ path: a.path, external: false, namespace: "none" }));
      b.onLoad({ filter: /.*/, namespace: "none" }, () => ({ contents: "module.exports = {};" }));
      b.onLoad({ filter: /.*/, namespace: "fake" }, (a) => ({ loader: "js", contents: a.path.endsWith("useAuth")
        ? "export const useAuth = () => ({ user: { id: 'u-admin' }, session: null, loading: false });"
        : `const A = ${JSON.stringify(answers)};
           const ask = (k) => { const q = new Proxy(function () {}, { get: (_, p) => p === "then"
             ? (yes) => yes(A[k] === false ? { data: null, error: { message: "fetch failed" }, status: 503 } : { data: A[k] ?? (k.startsWith("rpc:") ? null : []), error: null, status: 200 }) : () => q }); return q; };
           export const supabase = { from: (t) => ask(t), rpc: (f) => ask("rpc:" + f), functions: { invoke: async () => ({ data: null, error: null }) },
             channel: () => ({ on() { return this; }, subscribe() { return this; }, unsubscribe() {} }), removeChannel() {},
             auth: { getSession: async () => ({ data: { session: { access_token: "t" } } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) } };` }));
    } }],
    stdin: { resolveDir: repo, loader: "tsx", contents: `
      import { createRoot } from "react-dom/client";
      import { BrowserRouter } from "react-router-dom";
      import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
      import { TooltipProvider } from "@/components/ui/tooltip";
      import Tab from "@/components/admin/tabs/ControlCenterTab";
      createRoot(document.getElementById("app")).render(<QueryClientProvider client={new QueryClient()}><TooltipProvider><BrowserRouter><Tab /></BrowserRouter></TooltipProvider></QueryClientProvider>);` },
  });
  const w = new JSDOM('<div id="app"></div>', { url: "https://user.hanoienglish.com/admin?tab=control-center", runScripts: "outside-only", pretendToBeVisual: true }).window;
  w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
  w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  Object.assign(w, { TextEncoder, TextDecoder, AbortSignal, AbortController, Headers, Request, Response });
  w.__glob = () => ({});
  const asked = [];
  w.fetch = async (u) => {
    asked.push(String(u));
    if (String(u).endsWith("/v1/backup/newest")) return hourly === "down" ? new Response("{}", { status: 503 }) : new Response(JSON.stringify({ hourly }));
    if (String(u).endsWith("/functions/v1/ops-control")) return new Response(JSON.stringify({ mgmt: true, fallback: true, project: { status: "ACTIVE_HEALTHY", region: "ap-southeast-1" }, services: [], machine: null }));
    return new Response("{}", { status: 503 });
  };
  w.eval(out.outputFiles[0].text);
  const end = Date.now() + 8000;
  const card = () => w.document.querySelector('section[aria-label="Main database"]');
  while (Date.now() < end && !(card() && (!vitals || /Running for.*since/.test(card().textContent)))) await new Promise((r) => setTimeout(r, 20));
  await new Promise((r) => setTimeout(r, 400));
  const fact = (label) => { const dt = [...(card()?.querySelectorAll("dt") ?? [])].find((x) => x.textContent === label); const dd = dt?.parentElement?.querySelector("dd"); return dd ? [dd.textContent, dd.querySelector("[data-level]")?.dataset.level ?? null] : null; };
  const res = { text: w.document.body.textContent, card: card()?.textContent ?? "", fact, asked, hrefs: [...w.document.querySelectorAll("a")].map((a) => a.href), buttons: [...(card()?.querySelectorAll("button, a") ?? [])].length, top: w.document.querySelector('[aria-label="How everything is"]')?.textContent ?? "" };
  setTimeout(() => w.close(), 0);
  return res;
}

console.log("\n1. the page, as the setting is");
{
  const p = await page("own-server", { hourly: { at: ago(0.5), bytes: 22 * 1048576 }, log: [{ at: ago(300), action: "db_restart", ok: true, detail: {} }] });
  ok("the card is there, with the database's own figures", /The database is running/.test(p.card) && p.fact("Connections")?.[0] === "14 of 100" && /229 MB/.test(p.fact("Size")?.[0] ?? ""), JSON.stringify([p.fact("Connections"), p.fact("Size")]));
  eq("requests to the hosted project", p.asked.filter((u) => HOSTED.test(u)), []);
  eq("and none to the function that used to ask it", p.asked.filter((u) => /ops-control/.test(u)), []);
  eq("links to it", p.hrefs.filter((u) => HOSTED.test(u)), []);
  ok('the word "Supabase" is nowhere on the page', !/supabase/i.test(p.text), p.text.match(/.{40}supabase.{20}/i)?.[0]);
  ok('"Restart in" is nowhere on the page', !/Restart in(?![a-z])/.test(p.text));
  eq("no button and no link on the database's card", p.buttons, 0);
  ok("no set-up sheet, no old copy, no Google guard, no old restart in the presses", !/Set up the restart|Backup copy of the database|Check database from outside|Restart the database/.test(p.text));
  eq("the hourly copy: half an hour old", p.fact("Hourly backup"), ["Less than an hour ago, 22 MB", "ok"]);
  eq("the last restore test", p.fact("Last restore test"), ["Passed, 6 hours ago", "ok"]);
}
for (const [name, hourly, want, said] of [
  ["3 hours old: says so, amber", { at: ago(3), bytes: null }, ["3 hours ago", "watch"], /The last hourly backup was made 3 hours ago/],
  ["27 hours old: red", { at: ago(27), bytes: null }, ["27 hours ago", "act"], /The last hourly backup was made 27 hours ago/],
  ["none there: says so, not green", null, ["No backup seen", "act"], /No backup seen/],
  ["could not be asked: says that, not green", "down", ["Could not be read this time", "unknown"], null],
]) {
  const p = await page("own-server", { hourly });
  eq(`the hourly copy, ${name}`, p.fact("Hourly backup"), want);
  if (said) ok("  and the line at the top says it", said.test(p.top), p.top);
}
{
  const p = await page("own-server", { hourly: null, backups: [] });
  eq("no nightly row either: No backup seen", p.fact("Nightly backup"), ["No backup seen", "act"]);
  eq("and no test is claimed", p.fact("Last restore test"), ["No test seen", null]);
  const q = await page("own-server", { hourly: null, vitals: false });
  ok("a database that does not answer: says so, offers no restart", /The database is not answering/.test(q.card) && /ask Claude to look at the server/.test(q.card) && q.buttons === 0, q.card.slice(0, 200));
}
console.log("\n2. the page, with the setting turned back");
{
  const p = await page("hosted", { hourly: null });
  ok("it asks the old function again and never the hourly copy", p.asked.some((u) => /ops-control/.test(u)) && !p.asked.some((u) => /backup\/newest/.test(u)));
  ok("the restart button, the links and the old copy are back", /Restart the database/.test(p.card) && p.hrefs.some((u) => HOSTED.test(u)) && /Backup copy of the database/.test(p.text));
}

console.log("\n3. the functions");
const outside = [], wrote = [];
globalThis.fetch = async (u, init) => { outside.push(`${init?.method ?? "GET"} ${u}`); return new Response(JSON.stringify({ status: "ACTIVE_HEALTHY" }), { status: 200 }); };
globalThis.__client = () => {
  const q = (t) => { const p = new Proxy(function () {}, { get: (_, k) => k === "then" ? (yes) => yes({ data: t === "user_roles" ? [{ role: "admin" }] : t.startsWith("rpc:") ? true : [], error: null, count: 0 })
    : k === "insert" ? (v) => { wrote.push([t, v]); return p; } : () => p }); return p; };
  return { auth: { getUser: async () => ({ data: { user: { id: ADMIN } }, error: null }) }, from: q, rpc: (f) => { if (/note/.test(f)) wrote.push([f]); return q(`rpc:${f}`); } };
};
const ADMIN = "0a000000-0000-4000-8000-000000000001";
const jwt = `h.${Buffer.from(JSON.stringify({ sub: ADMIN, role: "authenticated", exp: 4e9 })).toString("base64url")}.s`;
let handler = null;
globalThis.Deno = { serve: (h) => { handler = h; }, env: { get: (k) => ({ SUPABASE_URL: "https://own.test", SUPABASE_SERVICE_ROLE_KEY: "service", SUPABASE_ANON_KEY: "anon", HEC_SUPABASE_MGMT_TOKEN: "m", HEC_MGMT_TOKEN: "m", HEC_CLOUD_RUN_SECRET: "worker-secret" })[k] } };
const dir = mkdtempSync(join(tmpdir(), "own-server-"));
let made = 0;
async function fn(name, host) {
  const out = await build({ entryPoints: [join(repo, `supabase/functions/${name}/index.ts`)], bundle: true, format: "esm", platform: "node", write: false, logLevel: "error",
    plugins: [turnedBack(host), { name: "net", setup(b) { b.onResolve({ filter: /^https:/ }, (a) => ({ path: a.path, namespace: "n" })); b.onLoad({ filter: /.*/, namespace: "n" }, () => ({ contents: "export const createClient = (...a) => globalThis.__client(...a);" })); } }] });
  const file = join(dir, `${name}-${host}-${++made}.mjs`);
  writeFileSync(file, out.outputFiles[0].text);
  await import(pathToFileURL(file).href);
  const mine = handler;
  return async (body, headers = { Authorization: `Bearer ${jwt}` }) => {
    outside.length = 0; wrote.length = 0;
    const r = await mine(new Request("http://x/fn", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) }));
    return { status: r.status, body: await r.json(), outside: [...outside], wrote: [...wrote] };
  };
}
const realDate = Date;
const atNight = () => { const t = Date.UTC(2027, 0, 5, 21, 17); globalThis.Date = class extends realDate { constructor(...a) { a.length ? super(...a) : super(t); } static now() { return t; } }; };
const cases = [
  ["ops-control", "restart", { action: "restart", confirm: "restart", during: true }, undefined],
  ["db-nightly-restart", "the nightly call", {}, { "x-cloud-run-worker-secret": "worker-secret" }],
  ["rebuild-kit", "save a copy now", {}, undefined],
];
const mute = async (f) => { const c = { ...console }; console.log = console.error = console.warn = () => {}; try { return await f(); } finally { Object.assign(console, c); } };
atNight();
for (const [name, what, body, headers] of cases) {
  const here = await (await fn(name, "own-server"))(body, headers);
  eq(`${name}, ${what}: 409 "not on this server", nobody called, nothing written`, [here.status, here.body.error, here.outside, here.wrote], [409, "not on this server", [], []]);
  const back = await fn(name, "hosted");
  const there = await mute(() => back(body, headers));
  ok(`  turned back, it asks the hosted project as before`, there.outside.some((u) => HOSTED.test(u)), JSON.stringify(there.outside.slice(0, 2)));
}
{
  const f = await fn("ops-control", "own-server");
  const s = await f({ action: "status" });
  eq("ops-control, status: says where it runs, nobody called", [s.status, s.body.host, s.body.project, s.outside], [200, "own-server", null, []]);
  eq("signed out: still refused first", (await f({ action: "restart", confirm: "restart" }, {})).status, 401);
  eq("the nightly call without its secret: still refused first", (await (await fn("db-nightly-restart", "own-server"))({}, {})).status, 401);
}
globalThis.Date = realDate;
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
