// The reception TV keeps its permission to run our display without the laptop (owner, 11 Dec 2026: "Yes. Oh my
// God, if that option was available why didn't you do it from the first time you built the app?").
//
// The TV runs the display in LG's Developer Mode: 50 hours a renewal, and when it runs out the TV removes the
// display at its next restart. Only the laptop's helper renewed it, and only on the TV's own Wi-Fi. Now the helper
// hands the TV's code to the server (reception-feed, op "permission"), the server renews twice a day (edge function
// reception-tv-permission), the helper renews with the kept code from anywhere, and Fix it says how it stands.
//
// Holds:
//   - migration 20261211210000 installs, twice; admins read the status row and nobody else does; the code table is
//     the server's alone; a code that is not one is refused by the table itself;
//   - _lib/tv-permission.ts: what counts as a code, LG's answers read right, a failed try never wipes a renewal;
//   - reception-feed op "permission" (the real function, a fake database): keeps the code, says who renewed, clears
//     an old refusal when a new code comes, and never sends the code back;
//   - reception-tv-permission (the real function, a fake database and a fake LG): timer and admin only; renewed,
//     refused, unreachable; the code is in no answer and no log line;
//   - the helper (the real script in a scratch home, a fake LG and feed): `renew` renews with the kept code from
//     anywhere, once a day, hands the code in, and neither its output, its log nor `status` shows the code;
//   - the Fix it words for each state.
import { PGlite } from "@electric-sql/pglite";
import { build, transform } from "esbuild";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (rel) => readFileSync(resolve(repo, rel), "utf8");
const MIGS = process.argv.slice(2);
const MINE_FILE = MIGS.find((f) => f.includes("reception_tv_permission"));
if (!MINE_FILE) { console.log("usage: reception-tv-permission.test.mjs <20261211210000_reception_tv_permission.sql>"); console.log("0 passed, 1 failed"); process.exit(1); }
const tmp = mkdtempSync(join(tmpdir(), "reception-tv-permission-"));

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${!c && x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  ok(n, g === w, g === w ? "" : `got ${g}, want ${w}`);
};
const refused = (n, msg, re) => ok(n, msg !== null && re.test(msg), msg === null ? "it was allowed" : msg);

// Made-up codes of the TV's shape (the real one never leaves the TV, the laptop and the server).
const CODE = "Ab3dEf6hIj9kLm2nOp5qRs8tUv1wXy4zAb3dEf6hIj9kLm2n";
const CODE2 = "Zz9yXx8wVv7uTt6sRr5qPp4oNn3mLl2kJj1iHh0gFf9eDd8c";

// ---------------------------------------------------------------- the migration
console.log("=== migration 20261211210000 ===");
const PRELUDE = `
  CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
  CREATE SCHEMA auth;
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
    $f$ SELECT NULLIF(current_setting('test.uid', true), '')::uuid $f$;
  GRANT USAGE ON SCHEMA auth TO anon, authenticated;
  CREATE TYPE public.app_role AS ENUM ('admin','teacher','family','student');
  CREATE TABLE public.user_roles (user_id uuid NOT NULL, role public.app_role NOT NULL, UNIQUE (user_id, role));
  CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
    $f$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $f$;
  GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
  GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO anon, authenticated;
`;
const ADMIN = "11111111-1111-1111-1111-111111111111";
const TEACHER = "22222222-2222-2222-2222-222222222222";
const FAMILY = "44444444-4444-4444-4444-444444444444";
const db = new PGlite();
await db.exec(PRELUDE);
await db.exec(`INSERT INTO public.user_roles VALUES ('${ADMIN}','admin'),('${TEACHER}','teacher'),('${FAMILY}','family')`);
const MINE = readFileSync(MINE_FILE, "utf8");
{
  let first = null, again = null;
  try { await db.exec(MINE); } catch (e) { first = e.message; }
  try { await db.exec(MINE); } catch (e) { again = e.message; }
  ok("installs (no timer where pg_cron is missing)", first === null, first ?? "");
  ok("and a second time", again === null, again ?? "");
}
const q = async (s, p) => (await db.query(s, p)).rows;
async function as(uid, fn, role = "authenticated") {
  await db.exec("BEGIN");
  await db.query(`SELECT set_config('test.uid', $1, true)`, [uid ?? ""]);
  await db.exec(`SET LOCAL ROLE ${role}`);
  try { return { rows: await fn(), err: null }; }
  catch (e) { return { rows: null, err: e.message }; }
  finally { await db.exec("ROLLBACK"); }
}
eq("one status row from the start: no code, nothing renewed", await q(`SELECT code_at, renewed_at, renewed_by, tried_at, error, refused FROM public.reception_tv_permission`),
  [{ code_at: null, renewed_at: null, renewed_by: null, tried_at: null, error: null, refused: false }]);
eq("an admin reads it", (await as(ADMIN, () => q(`SELECT count(*)::int AS n FROM public.reception_tv_permission`))).rows, [{ n: 1 }]);
eq("a teacher reads nothing", (await as(TEACHER, () => q(`SELECT count(*)::int AS n FROM public.reception_tv_permission`))).rows, [{ n: 0 }]);
eq("a family account reads nothing", (await as(FAMILY, () => q(`SELECT count(*)::int AS n FROM public.reception_tv_permission`))).rows, [{ n: 0 }]);
refused("nobody signed out reads it", (await as(null, () => q(`SELECT 1 FROM public.reception_tv_permission`), "anon")).err, /permission denied/);
refused("an admin cannot write it (only the server does)", (await as(ADMIN, () => q(`UPDATE public.reception_tv_permission SET renewed_at = now()`))).err, /permission denied/);
await db.query(`INSERT INTO public.reception_tv_permission_code (code) VALUES ($1)`, [CODE]);
refused("an admin cannot read the code", (await as(ADMIN, () => q(`SELECT code FROM public.reception_tv_permission_code`))).err, /permission denied/);
refused("nor a teacher", (await as(TEACHER, () => q(`SELECT code FROM public.reception_tv_permission_code`))).err, /permission denied/);
refused("nor anyone signed out", (await as(null, () => q(`SELECT code FROM public.reception_tv_permission_code`), "anon")).err, /permission denied/);
refused("an admin cannot replace the code", (await as(ADMIN, () => q(`UPDATE public.reception_tv_permission_code SET code = '${CODE2}'`))).err, /permission denied/);
eq("the server reads the code", (await as(null, () => q(`SELECT code FROM public.reception_tv_permission_code`), "service_role")).rows, [{ code: CODE }]);
eq("row security is on for both tables, with no policy on the code", await q(`
  SELECT c.relname AS t, c.relrowsecurity AS rls, (SELECT count(*)::int FROM pg_policies p WHERE p.tablename = c.relname) AS policies
  FROM pg_class c WHERE c.relname IN ('reception_tv_permission','reception_tv_permission_code') ORDER BY 1`),
  [{ t: "reception_tv_permission", rls: true, policies: 1 }, { t: "reception_tv_permission_code", rls: true, policies: 0 }]);
{
  let bad = null, two = null, who = null;
  try { await db.query(`UPDATE public.reception_tv_permission_code SET code = 'rm -rf / ; not a code'`); } catch (e) { bad = e.message; }
  try { await db.query(`INSERT INTO public.reception_tv_permission_code (id, code) VALUES (false, $1)`, [CODE2]); } catch (e) { two = e.message; }
  try { await db.query(`UPDATE public.reception_tv_permission SET renewed_by = 'somebody'`); } catch (e) { who = e.message; }
  refused("the table refuses a code that is not one", bad, /check constraint/);
  refused("and a second row", two, /check constraint/);
  refused("a renewal is by the server or the laptop only", who, /check constraint/);
}
ok("the timer calls the function twice a day with the runner token, read at run time",
  /cron\.schedule\(\s*'reception-tv-permission',\s*'11 1,13 \* \* \*'/.test(MINE) && /functions\/v1\/reception-tv-permission/.test(MINE)
  && /'x-schedule-runner-secret', \(select token from public\.schedule_runner where id = 1\)/.test(MINE));

// ---------------------------------------------------------------- the pure part
console.log("=== _lib/tv-permission.ts ===");
const ts = async (rel, name) => {
  const out = join(tmp, name);
  writeFileSync(out, (await transform(read(rel), { loader: "ts", format: "esm" })).code);
  return import(pathToFileURL(out).href);
};
const lib = await ts("supabase/functions/_lib/tv-permission.ts", "tv-permission.mjs");
eq("a code is letters and digits, 16 to 128 of them", [lib.cleanCode(CODE), lib.cleanCode(` ${CODE}\n`), lib.cleanCode("short"), lib.cleanCode(`${CODE}&x=1`), lib.cleanCode(null), lib.cleanCode(12345678901234567)],
  [CODE, CODE, null, null, null, null]);
eq("LG's address carries the code", lib.renewUrl(CODE), `https://developer.lge.com/secure/ResetDevModeSession.dev?sessionToken=${CODE}`);
eq("LG says success", lib.readAnswer(200, '{"result":"success","errorCode":"200","errorMsg":"GNL_SUCCESS"}'), { ok: true });
eq("LG answers and says no: refused, with its word", lib.readAnswer(200, '{"result":"fail","errorCode":"500","errorMsg":"Invalid Token"}'), { ok: false, refused: true, why: "LG said no: Invalid Token" });
eq("LG's answer with another result and no word: refused", lib.readAnswer(200, '{"result":"fail"}'), { ok: false, refused: true, why: "LG said no to the TV's code" });
eq("a page that is not LG's answer (sign-in, busy) says nothing about the code: not a refusal", lib.readAnswer(200, "<html>Sign in</html>"), { ok: false, refused: false, why: "LG's server answered with a page that is not a renewal" });
eq("LG's server is down: not a refusal", lib.readAnswer(503, "Service Unavailable"), { ok: false, refused: false, why: "LG's server answered 503" });
eq("a renewal writes who and when and clears the last error", lib.rowAfter({ ok: true }, "2026-12-12T01:11:00.000Z"),
  { renewed_at: "2026-12-12T01:11:00.000Z", renewed_by: "server", tried_at: "2026-12-12T01:11:00.000Z", error: null, refused: false });
eq("a failed try leaves the last good renewal alone", Object.keys(lib.rowAfter({ ok: false, refused: false, why: "LG's server answered 503" }, "2026-12-12T01:11:00.000Z")).sort(), ["error", "refused", "tried_at"]);
eq("a long reason is cut to what the table takes", lib.rowAfter({ ok: false, refused: true, why: "x".repeat(900) }, "2026-12-12T01:11:00.000Z").error.length, 300);

// ---------------------------------------------------------------- a fake database for the two functions
const TOKEN = "a".repeat(48);
const RUNNER = "runner-token-0123456789";
function fakeDb() {
  const t = {
    reception_settings: { id: true, display_token: TOKEN },
    schedule_runner: { token: RUNNER },
    reception_tv_permission_code: null,
    reception_tv_permission: { id: true, code_at: null, renewed_at: null, renewed_by: null, tried_at: null, error: null, refused: false },
    user_roles: [],
  };
  const users = { "admin-jwt": { id: ADMIN, roles: ["admin"] }, "teacher-jwt": { id: TEACHER, roles: ["teacher"] } };
  const client = {
    auth: { getUser: async (jwt) => (users[jwt] ? { data: { user: { id: users[jwt].id, email: null } }, error: null } : { data: { user: null }, error: { message: "bad jwt" } }) },
    from(name) {
      let uid = null;
      const api = {
        select() { return api; },
        eq(col, v) { if (col === "user_id") uid = v; return api; },
        limit() { return api; },
        maybeSingle() { return api; },
        upsert(row) { t[name] = { ...(t[name] ?? {}), ...row }; return Promise.resolve({ data: null, error: null }); },
        update(row) { t[name] = { ...(t[name] ?? {}), ...row }; return api; },
        then(res, rej) {
          const data = name === "user_roles" ? Object.values(users).filter((u) => u.id === uid).flatMap((u) => u.roles.map((role) => ({ role }))) : t[name];
          return Promise.resolve({ data, error: null }).then(res, rej);
        },
      };
      return api;
    },
  };
  return { t, client };
}
const env = { SUPABASE_URL: "https://example.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "service-key" };
async function load(fn) {
  let handler = null;
  globalThis.Deno = { serve: (h) => { handler = h; }, env: { get: (k) => env[k] } };
  const bundled = await build({
    entryPoints: [resolve(repo, `supabase/functions/${fn}/index.ts`)],
    bundle: true, format: "esm", platform: "neutral", write: false, logLevel: "silent",
    plugins: [{
      name: "remote-imports",
      setup(b) {
        b.onResolve({ filter: /^(npm:|https:\/\/)/ }, (a) => ({ path: a.path, namespace: "stub" }));
        b.onLoad({ filter: /.*/, namespace: "stub" }, (a) => ({
          loader: "js",
          contents: /supabase-js/.test(a.path) ? "export const createClient = (...a) => globalThis.__fakeCreateClient(...a);"
            : "export default { toString: async () => '<svg/>' };",
        }));
      },
    }],
  });
  const out = join(tmp, `${fn}.mjs`);
  writeFileSync(out, bundled.outputFiles[0].text);
  await import(pathToFileURL(out).href);
  return handler;
}

// ---------------------------------------------------------------- the feed takes the code from the helper
console.log("=== reception-feed, op \"permission\" (the real function, a fake database) ===");
{
  let fake = fakeDb();
  globalThis.__fakeCreateClient = () => fake.client;
  const feed = await load("reception-feed");
  const hand = async (body, token = TOKEN) => {
    const res = await feed(new Request("https://example.supabase.co/functions/v1/reception-feed", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token, screen: "helper", op: "permission", ...body }),
    }));
    return { status: res.status, text: await res.text() };
  };
  const a = await hand({ code: CODE, renewed: true });
  eq("the helper hands in the code after renewing: taken", [a.status, JSON.parse(a.text)], [200, { ok: true }]);
  eq("the code is kept for the server", fake.t.reception_tv_permission_code?.code, CODE);
  eq("the status says the laptop renewed, just now", [fake.t.reception_tv_permission.renewed_by, fake.t.reception_tv_permission.renewed_at === fake.t.reception_tv_permission.code_at, !!fake.t.reception_tv_permission.code_at], ["laptop", true, true]);
  ok("the answer does not carry the code", !a.text.includes(CODE));

  fake.t.reception_tv_permission = { ...fake.t.reception_tv_permission, renewed_at: "2026-12-10T12:07:16.000Z", renewed_by: "server", error: "LG's server answered 503", refused: false };
  await hand({ code: CODE });
  eq("the same code handed in again without a renewal changes neither the renewal nor the last error",
    [fake.t.reception_tv_permission.renewed_at, fake.t.reception_tv_permission.renewed_by, fake.t.reception_tv_permission.error], ["2026-12-10T12:07:16.000Z", "server", "LG's server answered 503"]);

  await hand({ code: CODE, renewed: true });
  eq("a laptop renewal does not hide what the server's own last try said",
    [fake.t.reception_tv_permission.renewed_by, fake.t.reception_tv_permission.error, fake.t.reception_tv_permission.refused], ["laptop", "LG's server answered 503", false]);

  fake.t.reception_tv_permission = { ...fake.t.reception_tv_permission, error: "LG said no: Invalid Token", refused: true };
  await hand({ code: CODE });
  eq("the same code handed in again does not clear a refusal", fake.t.reception_tv_permission.refused, true);
  await hand({ code: CODE2 });
  eq("a new code (Developer Mode set up again) clears what LG said to the old one", [fake.t.reception_tv_permission_code.code, fake.t.reception_tv_permission.error, fake.t.reception_tv_permission.refused], [CODE2, null, false]);

  const bad = await hand({ code: "not a code", renewed: true });
  eq("something that is not a code is not kept", [JSON.parse(bad.text), fake.t.reception_tv_permission_code.code], [{ ok: false }, CODE2]);
  const stranger = await hand({ code: CODE, renewed: true }, "b".repeat(48));
  eq("without the display token nothing is taken", [stranger.status, fake.t.reception_tv_permission_code.code], [401, CODE2]);
}

// ---------------------------------------------------------------- the server renews
console.log("=== reception-tv-permission (the real function, a fake database, a fake LG) ===");
{
  let fake = fakeDb();
  globalThis.__fakeCreateClient = () => fake.client;
  const lines = [];
  const realLog = console.log, realErr = console.error, realFetch = globalThis.fetch;
  const asked = [];
  let lg = () => new Response('{"result":"success","errorCode":"200","errorMsg":"GNL_SUCCESS"}', { status: 200 });
  const fn = await load("reception-tv-permission");
  const call = async (headers, body = {}) => {
    console.log = (...a) => lines.push(a.join(" "));
    console.error = (...a) => lines.push(a.join(" "));
    globalThis.fetch = async (url) => { asked.push(String(url)); return lg(); };
    try {
      const res = await fn(new Request("https://example.supabase.co/functions/v1/reception-tv-permission", {
        method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body),
      }));
      return { status: res.status, text: await res.text() };
    } finally { console.log = realLog; console.error = realErr; globalThis.fetch = realFetch; }
  };
  const timer = { "x-schedule-runner-secret": RUNNER, authorization: "Bearer anon" };

  eq("a timer call with the wrong token is turned away", (await call({ "x-schedule-runner-secret": "wrong-token-0123456789x" })).status, 401);
  eq("nobody signed in is turned away", (await call({}, { action: "renew" })).status, 401);
  eq("a teacher is turned away", (await call({ authorization: "Bearer teacher-jwt" }, { action: "renew" })).status, 403);
  eq("the server's own key is not a person: turned away", (await call({ authorization: "Bearer service-key" }, { action: "renew" })).status, 403);
  eq("an admin must say what they want", (await call({ authorization: "Bearer admin-jwt" }, { action: "anything" })).status, 400);
  eq("none of those reached LG", asked.length, 0);

  const none = await call(timer, { action: "timer" });
  eq("no code yet: waits, and LG is not asked", [JSON.parse(none.text), asked.length, fake.t.reception_tv_permission.tried_at], [{ ok: false, waiting: true }, 0, null]);

  fake.t.reception_tv_permission_code = { id: true, code: CODE };
  fake.t.reception_tv_permission = { ...fake.t.reception_tv_permission, renewed_at: "2026-12-10T12:07:16.000Z", renewed_by: "laptop" };
  const good = await call(timer, { action: "timer" });
  eq("the timer renews: LG is asked once, with the kept code", [good.status, JSON.parse(good.text).ok, asked], [200, true, [lib.renewUrl(CODE)]]);
  eq("the status says the server renewed, now", [fake.t.reception_tv_permission.renewed_by, fake.t.reception_tv_permission.renewed_at === JSON.parse(good.text).at, fake.t.reception_tv_permission.error, fake.t.reception_tv_permission.refused], ["server", true, null, false]);

  const at = fake.t.reception_tv_permission.renewed_at;
  lg = () => new Response("Service Unavailable", { status: 503 });
  const down = await call({ authorization: "Bearer admin-jwt" }, { action: "renew" });
  eq("an admin's Renew now while LG is down: says why, not a refusal", JSON.parse(down.text), { ok: false, refused: false, why: "LG's server answered 503" });
  eq("the last good renewal is still there, with the reason beside it", [fake.t.reception_tv_permission.renewed_at, fake.t.reception_tv_permission.renewed_by, fake.t.reception_tv_permission.error], [at, "server", "LG's server answered 503"]);

  lg = () => { throw new TypeError(`fetch failed for ${lib.renewUrl(CODE)}`); };
  const cut = await call(timer, { action: "timer" });
  eq("LG cannot be reached: said without the address", JSON.parse(cut.text), { ok: false, refused: false, why: "LG's server could not be reached" });

  lg = () => new Response('{"result":"fail","errorCode":"500","errorMsg":"Invalid Token"}', { status: 200 });
  const no = await call(timer, { action: "timer" });
  eq("LG says no to the code: refused", [JSON.parse(no.text), fake.t.reception_tv_permission.refused], [{ ok: false, refused: true, why: "LG said no: Invalid Token" }, true]);

  ok("the code is in no answer", ![none, good, down, cut, no].some((r) => r.text.includes(CODE)));
  ok("and in no log line", lines.length >= 5 && !lines.some((l) => l.includes(CODE)), lines.find((l) => l.includes(CODE)) ?? `${lines.length} lines`);
  ok("nor in what is saved for Fix it", !JSON.stringify(fake.t.reception_tv_permission).includes(CODE));
  ok("the function is listed with JWT checking on", /\[functions\.reception-tv-permission\]\s*\nverify_jwt = true/.test(read("supabase/config.toml")));
}

// ---------------------------------------------------------------- the helper, away from the TV
console.log("=== the helper (the real script in a scratch home, a fake LG and feed) ===");
{
  const home = join(tmp, "home");
  const dir = join(home, ".hec-reception");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "config.json"), JSON.stringify({ tvIp: "192.0.2.10", token: TOKEN, feedUrl: "https://example.supabase.co/functions/v1/reception-feed", apiKey: "anon-key" }));
  const calls = join(tmp, "calls.jsonl");
  const fakeNet = join(tmp, "fake-net.mjs");
  writeFileSync(fakeNet, `
    import { appendFileSync } from "node:fs";
    globalThis.fetch = async (url, init) => {
      appendFileSync(${JSON.stringify(calls)}, JSON.stringify({ url: String(url), body: init?.body ? JSON.parse(init.body) : null }) + "\\n");
      if (String(url).includes("developer.lge.com")) {
        if (process.env.FAKE_LG === "down") throw new TypeError("fetch failed: " + url);
        return new Response(process.env.FAKE_LG === "no" ? '{"result":"fail","errorMsg":"Invalid Token"}' : '{"result":"success"}', { status: 200 });
      }
      return new Response(JSON.stringify({ ok: process.env.FAKE_FEED !== "old" }), { status: 200, headers: { "content-type": "application/json" } });
    };
  `);
  const run = (args, extra = {}) => {
    const r = spawnSync(process.execPath, ["--import", pathToFileURL(fakeNet).href, resolve(repo, "scripts/reception-tv.mjs"), ...args],
      { encoding: "utf8", env: { ...process.env, HOME: home, USERPROFILE: home, FAKE_LG: "", FAKE_FEED: "", ...extra } });
    return { code: r.status, out: `${r.stdout}${r.stderr}` };
  };
  const seen = () => { try { return readFileSync(calls, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)); } catch { return []; } };
  const keptFile = () => JSON.parse(readFileSync(join(dir, "tv-permission.json"), "utf8"));
  const logText = () => { try { return readFileSync(join(dir, "helper.log"), "utf8"); } catch { return ""; } };
  const stateText = () => { try { return readFileSync(join(dir, "state.json"), "utf8"); } catch { return ""; } };

  const empty = run(["renew"]);
  eq("no code kept yet: says so and asks nobody", [empty.code, /No code kept yet/.test(empty.out), seen().length], [0, true, 0]);

  writeFileSync(join(dir, "tv-permission.json"), JSON.stringify({ code: CODE }));
  const down = run(["renew"], { FAKE_LG: "down" });
  eq("LG unreachable: not renewed, but the code still goes to the server", [down.code, seen().map((c) => c.body?.op ?? "lg"), keptFile().awayOn ?? null, !!keptFile().sentAt],
    [1, ["permission", "lg"], null, true]);
  eq("handed in without claiming a renewal", seen()[0].body.renewed, false);

  writeFileSync(calls, "");
  const first = run(["renew"]);
  const c1 = seen();
  eq("renews with the kept code from anywhere: LG asked once, then the server told", [first.code, c1.map((c) => (c.body ? `${c.body.op}:${c.body.renewed}` : "lg")), c1[0].url],
    [0, ["lg", "permission:true"], lib.renewUrl(CODE)]);
  ok("says it renewed and that the server has the code", /Developer Mode renewed: 50 hours from now\. The server has the code too\./.test(first.out), first.out);
  const again = run(["renew"]);
  eq("once a day: a second run the same day asks nobody", [/Already renewed today/.test(again.out), seen().length], [true, 2]);
  const forced = run(["renew", "now"]);
  eq("`renew now` renews again", [forced.code, seen().length], [0, 4]);

  writeFileSync(calls, "");
  const no = run(["renew", "now"], { FAKE_LG: "no" });
  eq("LG says no (the TV has a new session): not renewed, nothing claimed", [no.code, seen().map((c) => c.body?.op ?? "lg")], [1, ["lg"]]);
  ok("the log gives LG's reason", /renewal with the kept code failed: LG refused the renewal \(200\)/.test(logText()), logText().split("\n").slice(-1)[0]);

  writeFileSync(join(dir, "tv-permission.json"), JSON.stringify({ code: CODE2 }));
  writeFileSync(calls, "");
  run(["renew"], { FAKE_FEED: "old" });
  eq("a server that does not take the code yet (older feed): the helper still renews, and will offer the code again", [seen().map((c) => c.body?.op ?? "lg"), keptFile().sentAt ?? null, !!keptFile().awayOn], [["permission", "lg", "permission"], null, true]);

  const status = run(["status"]);
  const everything = [empty, down, first, again, forced, no, status].map((r) => r.out).join("\n") + logText() + stateText();
  ok("`status` runs and shows what the helper knows", status.code === 0 && /"schedule"/.test(status.out), status.out.slice(0, 200));
  ok("the code is in no output, not in the log, not in state.json, not in `status`", !everything.includes(CODE) && !everything.includes(CODE2));
}
{
  const src = read("scripts/reception-tv.mjs");
  ok("at the TV the helper keeps the code it read and hands it in, also when LG could not be reached",
    /async function extendDevMode\(\) \{\s*const code = await readDevCode\(\);\s*if \(kept\.code !== code\) \{ kept\.code = code; delete kept\.sentAt; savePermission\(\); \}[\s\S]{0,260}await handInCode\(!failed\);\s*if \(failed\) throw failed;/.test(src));
  ok("the helper looks at the permission every hour, wherever the laptop is", /lastAway >= 60 \* 60 \* 1000\) \{\s*lastAway = Date\.now\(\);\s*try \{ await renewAway\(\); \}/.test(src));
  ok("the code has its own file, outside state.json", /const PERMISSION = join\(HOME, "tv-permission\.json"\);/.test(src) && !/state\.(code|devToken|devCode)\b/.test(src));
  ok("no log line or error carries the code", !/log\([^\n]*kept\.code/.test(src) && !/console\.log\([^\n]*kept\.code/.test(src) && /text\.split\(code\)\.join\("\(code\)"\)/.test(src));
}

// ---------------------------------------------------------------- the Fix it words
console.log("=== Fix it: the reception TV's permission ===");
{
  const { tvPermissionWords, hoursLeft } = await ts("src/lib/ops/tvPermissionCheck.ts", "tvPermissionCheck.mjs");
  const NOW = Date.parse("2026-12-12T10:00:00Z");
  const hAgo = (h) => new Date(NOW - h * 3.6e6).toISOString();
  const row = (over = {}) => ({ codeAt: hAgo(30), renewedAt: hAgo(2), renewedBy: "server", triedAt: hAgo(2), error: null, refused: false, ...over });
  const w0 = tvPermissionWords(row({ codeAt: null, renewedAt: null, renewedBy: null, triedAt: null }), NOW);
  eq("no code yet: needs the laptop at the centre once, no button", [w0.level, w0.canRenew, /HEC Wi-Fi/.test(w0.fix), /once/.test(w0.fix)], ["act", false, true, true]);
  const w1 = tvPermissionWords(row(), NOW);
  eq("renewed two hours ago: fine, 48 hours left, nothing to do", [w1.level, w1.fix, /Renewed by the server; 48 hours left of 50/.test(w1.why)], ["ok", null, true]);
  eq("renewed by the laptop is said so", /Renewed by the laptop/.test(tvPermissionWords(row({ renewedBy: "laptop" }), NOW).why), true);
  const w2 = tvPermissionWords(row({ renewedAt: hAgo(30), error: "LG's server answered 503" }), NOW);
  eq("two renewals missed: running out, with the hours, the reason and the button", [w2.level, w2.title, /503/.test(w2.why), w2.canRenew], ["soon", "The TV's permission runs out in 20 hours", true, true]);
  const w3 = tvPermissionWords(row({ renewedAt: hAgo(55) }), NOW);
  eq("past 50 hours: run out, says the display runs until the TV restarts", [w3.level, /until the TV next restarts/.test(w3.why), /Renew now/.test(w3.fix)], ["act", true, true]);
  const w4 = tvPermissionWords(row({ error: "LG said no: Invalid Token", refused: true }), NOW);
  eq("LG refuses the code: the laptop must read the new one at the TV", [w4.level, /Invalid Token/.test(w4.why), /HEC Wi-Fi/.test(w4.fix)], ["act", true, true]);
  const w5 = tvPermissionWords(row({ renewedAt: hAgo(12), error: "LG's server could not be reached" }), NOW);
  eq("one failed try with plenty of time left is not an alarm, but is said", [w5.level, /could not be reached/.test(w5.why)], ["ok", true]);
  eq("hours left are counted from the last accepted renewal", [Math.round(hoursLeft(row({ renewedAt: hAgo(10) }), NOW)), hoursLeft(row({ renewedAt: null }), NOW), hoursLeft(null, NOW)], [40, null, null]);
  const page = read("src/components/admin/tabs/FixItTab.tsx");
  ok("Fix it shows the line", /<TvPermissionCheck \/>/.test(page));
  const data = read("src/components/admin/fixit/tvPermissionData.ts");
  ok("the page never reads the code table", !/reception_tv_permission_code/.test(data.replace(/\/\*[\s\S]*?\*\//g, "")) && !/reception_tv_permission_code/.test(read("src/components/admin/fixit/TvPermissionCheck.tsx")));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
