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

// Step 7 (31 Dec 2026): open a report page or TV page, go offline and open the app -> the app appears, not the report;
// an update while offline erases nothing.
{
  const APP_HTML = "<!doctype html><html><title>Happy English Club</title><div id='root'></div></html>";
  const REPORT_HTML = "<!doctype html><html><link rel='manifest' href='/r-manifest/0123456789abcdef0123456789abcdef'><title>Báo cáo buổi học</title></html>";
  const TV_HTML = "<!doctype html><html><title>HEC Reception TV</title></html>";
  const keyOf = (req) => {
    if (typeof req === "string") return req.startsWith("http") ? new URL(req).pathname : req;
    const u = req.url || String(req);
    return u.startsWith("http") ? new URL(u).pathname : u;
  };
  let online = true;
  const buckets = new Map([
    ["happy-class-mate-v6", new Map([["/index.html", res(APP_HTML, "text/html")]])],
    ["happy-class-mate-v7", new Map([["/index.html", res(APP_HTML, "text/html")]])],
    ["hec-voiceprint-v1", new Map([["/model.onnx", res("weights", "application/octet-stream")]])],
  ]);
  const handlers = {};
  const openBucket = (name) => {
    if (!buckets.has(name)) buckets.set(name, new Map());
    const b = buckets.get(name);
    return {
      match: async (req) => b.get(keyOf(req)),
      put: async (req, r) => { b.set(keyOf(req), r); },
      delete: async (req) => b.delete(keyOf(req)),
      addAll: async () => {},
    };
  };
  const net = {
    "https://x.test/": res(APP_HTML, "text/html"),
    "https://x.test/index.html": res(APP_HTML, "text/html"),
    "https://x.test/index.html?__hec_online=1": res("", "text/html"),
    "https://x.test/r/0123456789abcdef0123456789abcdef": res(REPORT_HTML, "text/html"),
    "https://x.test/reception-tv/": res(TV_HTML, "text/html"),
    "https://x.test/reception-tv/index.html": res(TV_HTML, "text/html"),
    "https://x.test/teacher/recorder": res(APP_HTML, "text/html"),
  };
  const ctx = {
    URL, console: { log() {} }, Promise, setTimeout,
    navigator: { get onLine() { return online; } },
    self: { addEventListener: (t, f) => { handlers[t] = f; }, skipWaiting() {}, clients: { claim() {} }, location: { origin: "https://x.test" }, registration: {} },
    caches: {
      match: async (req) => {
        for (const b of buckets.values()) if (b.has(keyOf(req))) return b.get(keyOf(req));
        return undefined;
      },
      open: async (name) => openBucket(name),
      keys: async () => [...buckets.keys()],
      delete: async (name) => buckets.delete(name),
    },
    fetch: async (req) => {
      if (!online) throw new TypeError("Failed to fetch");
      const u = typeof req === "string" ? (req.startsWith("http") ? req : `https://x.test${req}`) : req.url;
      if (!net[u]) throw new TypeError("Failed to fetch");
      return net[u];
    },
  };
  vm.runInNewContext(src, ctx);

  async function navigate(url) {
    let p = null;
    handlers.fetch({ request: { url, method: "GET", mode: "navigate" }, respondWith: (x) => { p = x; } });
    if (p === null) return { intercepted: false, response: null };
    const r = await p;
    await new Promise((resolveDone) => setTimeout(resolveDone, 5));
    return { intercepted: true, response: r };
  }

  // 1. Open the app start page online -> saved as /index.html
  const startOnline = await navigate("https://x.test/");
  ok("opening / online serves the app start page", startOnline.response?.body === APP_HTML);

  // 2. Open a private child report page and Reception TV page on the same computer
  const repNav = await navigate("https://x.test/r/0123456789abcdef0123456789abcdef");
  const tvNav = await navigate("https://x.test/reception-tv/index.html");
  ok("report and TV navigations bypass the app-shell cache", !repNav.intercepted && !tvNav.intercepted);
  ok("cached /index.html is still the app start page, never the report or TV page",
    buckets.get("happy-class-mate-v7")?.get("/index.html")?.body === APP_HTML);

  // 3. Go offline and open the app (/ and /teacher/recorder): the app appears, NOT the report!
  online = false;
  const offlineRoot = await navigate("https://x.test/");
  const offlineTeacher = await navigate("https://x.test/teacher/recorder");
  ok("going offline and opening the app serves the app start page, not the report",
    offlineRoot.response?.body === APP_HTML && offlineTeacher.response?.body === APP_HTML);

  // 4. An update/activate while offline erases nothing when the new cache has no shell yet
  buckets.get("happy-class-mate-v7").clear();
  let actDone = null;
  handlers.activate({ waitUntil: (p) => { actDone = p; } });
  await actDone;
  ok("activating while offline with an unpopulated cache erases nothing",
    buckets.has("happy-class-mate-v6") && buckets.get("happy-class-mate-v6").get("/index.html")?.body === APP_HTML
    && buckets.has("hec-voiceprint-v1"));
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
