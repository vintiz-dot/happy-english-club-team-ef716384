// The door in front of every paid AI call (supabase/functions/_lib/ai-gate.ts), run as written with a stand-in
// Supabase client: a student account passes only when it is connected to a child. And no Google key in an address.
import { build } from "esbuild";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want), JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

const world = { roles: {}, linked: new Set(), main: new Set(), asks: 0, broken: false };
globalThis.__client = () => ({
  auth: { getUser: async (t) => (world.roles[t] ? { data: { user: { id: t, email: null } }, error: null } : { data: null, error: { message: "no" } }) },
  from: (table) => {
    const b = {
      select: () => b,
      eq(_c, v) { b.v = v; return table === "user_roles" ? Promise.resolve({ data: (world.roles[v] ?? []).map((role) => ({ role })) }) : b; },
      or(f) { b.v = /^linked_user_id\.eq\.(\w+),secondary_user_id\.eq\.\1$/.exec(f)[1]; return b; },
      limit: async () => { world.asks++; return world.broken ? { data: null, error: { message: "down" } } : { data: (table === "families" ? world.main : world.linked).has(b.v) ? [{ id: "kid" }] : [], error: null }; },
    };
    return b;
  },
});
globalThis.Deno = { env: { get: () => "service-key" } };
const out = await build({
  absWorkingDir: repo, entryPoints: ["supabase/functions/_lib/ai-gate.ts"], bundle: true, format: "esm", platform: "neutral", write: false, logLevel: "silent",
  plugins: [{ name: "client", setup(b) {
    b.onResolve({ filter: /supabase-js/ }, () => ({ path: "client", namespace: "stub" }));
    b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: "export const createClient = () => globalThis.__client();", loader: "js" }));
  } }],
});
const A = await import("data:text/javascript;base64," + Buffer.from(out.outputFiles[0].text).toString("base64"));
const gate = { name: "t", limit: 3, windowMs: 60000 };
const call = async (who, g = gate) => { const r = await A.requireSpender(new Request("https://x.test", { headers: { Authorization: `Bearer ${who}` } }), {}, g); return r instanceof Response ? r.status : "in"; };

world.roles = { kid: ["student"], stranger: ["student"], mum: ["family"], teacher: ["teacher"], both: ["student", "teacher"], none: [] };
world.linked.add("kid");
eq("a student account connected to a child passes", await call("kid"), "in");
eq("a student account connected to no child is refused", await call("stranger"), 403);
eq("a family, a teacher, and a teacher who is also a student pass without the question", [await call("mum"), await call("teacher"), await call("both"), world.asks], ["in", "in", "in", 3]);
eq("no role, or no session: refused as before", [await call("none"), await call("nobody")], [403, 401]);
eq("the database is asked once for a connected child, and the limit still counts", [await call("kid"), await call("kid"), await call("kid"), world.asks], ["in", "in", 429, 3]);
world.linked.add("stranger");
eq("connected later: passes at once", await call("stranger"), "in");
world.roles.home = ["student"]; world.main.add("home");
eq("a student account that is the family's main account passes", await call("home"), "in");
world.roles.late = ["student"]; world.broken = true;
eq("the question cannot be asked: refused, nothing is spent", await call("late"), 503);

{
  const t = await build({ absWorkingDir: repo, entryPoints: ["supabase/functions/_lib/text-limit.ts"], bundle: true, format: "esm", write: false });
  const T = await import("data:text/javascript;base64," + Buffer.from(t.outputFiles[0].text).toString("base64"));
  const said = (v, max) => T.textRefused({ word: [v, max] }, {})?.status ?? "read";
  eq("a text at the limit is read, one over is not, and neither is something that is not text",
    [said("a".repeat(64), 64), said("a".repeat(65), 64), said({ length: 1 }, 64), said(["a"], 64), said(undefined, 64)], ["read", 400, 400, 400, "read"]);
  for (const f of ["smart-dictation", "pronounce-syllables", "pronounce-viseme", "sapling-grammar", "smart-dictionary"]) {
    const src = readFileSync(join(repo, "supabase/functions", f, "index.ts"), "utf8");
    const at = (re) => src.search(re);
    ok(`${f} checks the length after the door and before it spends`, at(/await requireSpender\(/) < at(/textRefused\(\{/) && at(/textRefused\(\{/) < at(/await (fetch|runLlm|handleV|new Promise<sdk)/));
  }
}

const files = []; const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); statSync(p).isDirectory() ? walk(p) : p.endsWith(".ts") && files.push(p); } };
walk(join(repo, "supabase/functions"));
const bad = files.filter((f) => /googleapis\.com[^\n]*[?&]key=|:generateContent\?key=|v1beta[^\n]*[?&]key=|&cx=[^\n]*&key=/.test(readFileSync(f, "utf8")));
eq("no function puts a Google key in a web address", bad.map((f) => f.slice(repo.length + 1)), []);
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
