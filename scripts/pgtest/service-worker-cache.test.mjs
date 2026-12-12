// The service worker never keeps or serves a web page under a script's address (Mars, 9 Dec 2026: a cached page
// under /assets/*.js made the app reload without end). Runs public/service-worker.js against fake caches and network.
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };

const src = readFileSync(resolve(repo, "public/service-worker.js"), "utf8");
const res = (body, type, status = 200) => ({ body, status, type: "basic", headers: new Map([["content-type", type]]), clone() { return this; } });
function world({ cached = {}, network = {} }) {
  const store = new Map(Object.entries(cached));
  const handlers = {};
  const cache = { put: async (req, r) => { store.set(req.url, r); }, delete: async (req) => store.delete(req.url), addAll: async () => {} };
  const ctx = {
    URL, console: { log() {} }, Promise, setTimeout,
    self: { addEventListener: (t, f) => { handlers[t] = f; }, skipWaiting() {}, clients: { claim() {} }, location: { origin: "https://x.test" } },
    caches: { match: async (req) => store.get(req.url), open: async () => cache, keys: async () => [...store.keys()], delete: async () => true },
    fetch: async (req) => network[req.url],
  };
  ctx.self.registration = {};
  vm.runInNewContext(src, ctx);
  return { store, handlers };
}
async function get(w, url) {
  let p;
  w.handlers.fetch({ request: { url, method: "GET", mode: "cors" }, respondWith: (x) => { p = x; } });
  const r = await p;
  await new Promise((r) => setTimeout(r, 5));
  return r;
}

ok("a new cache name, so every old cache is dropped", !/happy-class-mate-v1"/.test(src.split("\n").find((l) => l.startsWith("const CACHE_NAME")) || ""));

const JS = "https://x.test/assets/TeacherDashboard-abc.js";
{
  const w = world({ cached: { [JS]: res("<html>", "text/html") }, network: { [JS]: res("export{}", "application/javascript") } });
  const r = await get(w, JS);
  ok("a page cached under a script's address is not served; the network's script is", r && r.body === "export{}", r && r.body);
  ok("and the script replaces it in the cache", w.store.get(JS)?.body === "export{}");
}
{
  const w = world({ network: { [JS]: res("<html>blocked</html>", "text/html; charset=utf-8") } });
  await get(w, JS);
  ok("a page answered for a script is never kept", !w.store.has(JS));
}
{
  const w = world({ cached: { [JS]: res("old", "application/javascript") }, network: { [JS]: res("<html>", "text/html") } });
  const r = await get(w, JS);
  ok("a good cached script is served, and a page from the background refresh never overwrites it", r.body === "old" && w.store.get(JS).body === "old");
}
{
  // Calendar links (11 Dec 2026): the worker leaves them to the network, so a stopped link is seen as stopped.
  const CAL = "https://x.test/cal/0123456789abcdef0123456789abcdef.ics?peek=1";
  const w = world({ cached: { [CAL]: res("BEGIN:VCALENDAR", "text/calendar") }, network: { [CAL]: res("Not found", "text/plain", 404) } });
  let answered = false;
  w.handlers.fetch({ request: { url: CAL, method: "GET", mode: "cors" }, respondWith: () => { answered = true; } });
  ok("a calendar file is never answered from the cache (the worker steps aside)", answered === false);
  const w2 = world({ network: { [CAL]: res("BEGIN:VCALENDAR", "text/calendar") } });
  w2.handlers.fetch({ request: { url: CAL, method: "GET", mode: "cors" }, respondWith: () => {} });
  await new Promise((r) => setTimeout(r, 5));
  ok("and never kept", !w2.store.has(CAL));
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
