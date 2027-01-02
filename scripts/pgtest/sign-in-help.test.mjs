// Sign-in tells the truth (2 Jan 2027): no mail leaves our server and the school makes the accounts. The real page,
// rendered with and without VITE_AUTH_MAIL over a pretend sign-in service that counts its calls; then the real
// manage-admin-users function setting a teacher's password. Made-up people only.
import { build } from "esbuild";
import { JSDOM } from "jsdom";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repo = fileURLToPath(new URL("../../", import.meta.url));
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want), JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

async function page(mail, url) {
  const out = await build({
    absWorkingDir: repo, bundle: true, write: false, format: "iife", jsx: "automatic", logLevel: "silent", alias: { "@": "./src" },
    define: { "process.env.NODE_ENV": '"production"', "import.meta.env": JSON.stringify(mail ? { VITE_AUTH_MAIL: "on" } : {}) },
    loader: { ".css": "empty", ".png": "empty", ".jpg": "empty", ".svg": "empty", ".webp": "empty", ".woff2": "empty" },
    plugins: [{ name: "fakes", setup(b) {
      b.onResolve({ filter: /^@\/(integrations\/supabase\/client|hooks\/useAuth)$/ }, (a) => ({ path: a.path, namespace: "fake" }));
      b.onLoad({ filter: /.*/, namespace: "fake" }, (a) => ({ loader: "js", contents: a.path.endsWith("useAuth")
        ? "export const useAuth = () => ({ user: null, session: null, loading: false });"
        : `window.__calls = []; const say = (n) => async (...x) => { window.__calls.push([n, ...x]); return { data: { hasAdmins: true }, error: null }; };
           export const supabase = { functions: { invoke: async () => ({ data: { hasAdmins: true }, error: null }) },
             auth: { signInWithPassword: say("signIn"), signUp: say("signUp"), resetPasswordForEmail: say("reset") } };` }));
    } }],
    stdin: { resolveDir: repo, loader: "tsx", contents: `
      import { createRoot } from "react-dom/client";
      import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
      import Auth from "@/pages/Auth";
      const Claim = () => { const l = useLocation(); return <p id="claim">{l.pathname + l.search}</p>; };
      createRoot(document.getElementById("app")).render(<BrowserRouter><Routes><Route path="/auth" element={<Auth />} /><Route path="/claim" element={<Claim />} /></Routes></BrowserRouter>);` },
  });
  const w = new JSDOM('<div id="app"></div>', { url: `https://hec.test${url}`, runScripts: "outside-only", pretendToBeVisual: true }).window;
  w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
  w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder;
  w.eval(out.outputFiles[0].text);
  const doc = w.document;
  const until = async (read) => { const end = Date.now() + 5000; do { const v = read(); if (v) return v; await new Promise((r) => setTimeout(r, 15)); } while (Date.now() < end); return null; };
  const press = async (re) => { const b = await until(() => [...doc.querySelectorAll("button, a")].find((x) => re.test(x.textContent))); b?.click(); await new Promise((r) => setTimeout(r, 60)); return !!b; };
  await until(() => doc.querySelector("#email"));
  return { w, doc, press, until, text: () => doc.body.textContent, mailCalls: () => w.__calls.filter((c) => c[0] !== "signIn") };
}

console.log("\n1. no mail service (the default)");
{
  const p = await page(false, "/auth");
  ok("the page offers no account of one's own", !/Create account|Tạo tài khoản|Join Happy/.test(p.text()) && !p.doc.querySelector('[name="signup-role"], [role="tab"]'));
  ok("'Forgot password?' is there", await p.press(/Forgot password\?/));
  ok("it says to ask the school for a code, in both languages", /Ask the school for a code/.test(p.text()) && /xin trường một mã truy cập/.test(p.text()));
  ok("and what a teacher does", /the admin sets a new password for you/.test(p.text()) && /quản trị viên sẽ đặt mật khẩu mới/.test(p.text()));
  ok("no address is asked for and nothing promises a mail", !p.doc.querySelector("#email, form") && !/email you|Send reset link|Gửi đường dẫn/.test(p.text()));
  await p.press(/Back to sign in/);
  ok("back to sign in", !!p.doc.querySelector("#email") && !!p.doc.querySelector("#password"));
  await p.press(/Forgot password\?/);
  await p.press(/Use my access code/);
  eq("the button opens /claim", (await p.until(() => p.doc.querySelector("#claim")))?.textContent, "/claim");
  eq("no call to sign-up or reset mail was made", p.mailCalls(), []);
}
for (const url of ["/auth?mode=signup", "/auth?tab=signup", "/auth?signup", "/auth#signup"]) {
  const p = await page(false, url);
  ok(`an old link (${url}) shows sign-in and one line why`, !!p.doc.querySelector("#password") && /The school makes the accounts/.test(p.text()) && /Nhà trường tạo tài khoản/.test(p.text()) && p.mailCalls().length === 0);
}
ok("nobody else sees that line", !/The school makes the accounts/.test((await page(false, "/auth")).text()));

console.log("\n2. with a mail service (VITE_AUTH_MAIL=on)");
{
  const p = await page(true, "/auth");
  const send = async (value) => {
    const field = p.doc.querySelector("#email");
    Object.getOwnPropertyDescriptor(p.w.HTMLInputElement.prototype, "value").set.call(field, value);
    field.dispatchEvent(new p.w.Event("input", { bubbles: true }));
    await p.press(/Send reset link/);
  };
  ok("still no account of one's own", !/Create account/.test(p.text()));
  await p.press(/Forgot password\?/);
  await send("ruby@ruby.com");
  eq("a school login is refused as before", p.mailCalls().length, 0);
  await send("parent@example.test");
  eq("the reset mail goes as before", p.mailCalls(), [["reset", "parent@example.test", { redirectTo: "https://hec.test/auth/reset-password" }]]);
  ok("and the page says it was sent", !!(await p.until(() => p.doc.querySelector("#password"))) && !!p.doc.querySelector('[role="status"]').textContent);
}

console.log("\n3. the admin sets a teacher's password");
{
  const roles = { "u-admin": ["admin"], "u-admin2": ["admin", "teacher"], "u-teacher": ["teacher"], "u-family": ["family"] };
  const calls = [], audit = [];
  let signOutError = null;
  globalThis.__client = () => ({
    auth: {
      getUser: async (t) => ({ data: { user: roles[t] ? { id: t } : null }, error: null }),
      signInWithPassword: async (a) => { calls.push(["in", a.email, a.password]); return { data: { session: { access_token: "one-use" } }, error: null }; },
      admin: {
        updateUserById: async (id, v) => { calls.push(["set", id, v.password]); return { data: { user: { id, email: `${id}@example.test` } }, error: null }; },
        signOut: async (t, scope) => { calls.push(["out", t, scope]); return { error: signOutError }; },
      },
    },
    from: (t) => ({
      select: () => ({ eq: async (_, id) => ({ data: (roles[id] ?? []).map((role) => ({ role })), error: null }) }),
      insert: async (row) => { if (t === "audit_log") audit.push(row); return { error: null }; },
    }),
  });
  let handler = null;
  globalThis.Deno = { serve: (h) => { handler = h; }, env: { get: (k) => ({ SUPABASE_URL: "https://x.test", SUPABASE_SERVICE_ROLE_KEY: "s", SUPABASE_ANON_KEY: "a" })[k] } };
  const out = await build({ entryPoints: [join(repo, "supabase/functions/manage-admin-users/index.ts")], bundle: true, format: "esm", platform: "node", write: false, logLevel: "error",
    plugins: [{ name: "net", setup(b) { b.onResolve({ filter: /^https:/ }, (a) => ({ path: a.path, namespace: "n" })); b.onLoad({ filter: /.*/, namespace: "n" }, () => ({ contents: "export const createClient = (...a) => globalThis.__client(...a);" })); } }] });
  const file = join(mkdtempSync(join(tmpdir(), "set-password-")), "fn.mjs");
  writeFileSync(file, out.outputFiles[0].text);
  const log = console.log, warn = console.warn, logged = [];
  console.log = (...a) => logged.push(a.join(" ")); console.warn = console.log;
  await import(pathToFileURL(file).href);
  const ask = async (as, userId, password = "maple-tree-9") => {
    const r = await handler(new Request("http://x/fn", { method: "POST", headers: { "content-type": "application/json", ...(as ? { Authorization: `Bearer ${as}` } : {}) }, body: JSON.stringify({ action: "setTeacherPassword", userId, password }) }));
    return [r.status, await r.json()];
  };
  const good = await ask("u-admin", "u-teacher"), goodCalls = calls.splice(0), goodAudit = audit.splice(0);
  const refusals = { "an admin's own kind": await ask("u-admin", "u-admin2"), "a family": await ask("u-admin", "u-family"), "nobody by that id": await ask("u-admin", "u-none"),
    "asked by a teacher": await ask("u-teacher", "u-teacher"), "asked by nobody": await ask(null, "u-teacher"), "too short": await ask("u-admin", "u-teacher", "short") };
  const afterRefusals = [calls.splice(0), audit.splice(0)];
  signOutError = { message: "busy" };
  const halfway = await ask("u-admin", "u-teacher");
  console.log = log; console.warn = warn;
  eq("a teacher: set, and every device signed out", good, [200, { success: true, signedOut: true }]);
  eq("in that order", goodCalls, [["set", "u-teacher", "maple-tree-9"], ["in", "u-teacher@example.test", "maple-tree-9"], ["out", "one-use", "global"]]);
  eq("who did it is kept, without the password", goodAudit, [{ actor_user_id: "u-admin", action: "set_teacher_password", entity: "user", entity_id: "u-teacher", diff: { signed_out: true } }]);
  eq("refused", Object.fromEntries(Object.entries(refusals).map(([k, v]) => [k, v[0]])), { "an admin's own kind": 403, "a family": 403, "nobody by that id": 403, "asked by a teacher": 403, "asked by nobody": 401, "too short": 400 });
  eq("and nothing was changed or written", afterRefusals, [[], []]);
  eq("devices that could not be signed out: it says so", halfway, [200, { success: true, signedOut: false }]);
  ok("no password in the logs", !logged.some((l) => l.includes("maple-tree-9")));
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
