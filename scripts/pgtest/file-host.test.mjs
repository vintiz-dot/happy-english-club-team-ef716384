// Which address the browser uses for the file service (src/lib/fileHost.ts), and the site's function that hands
// requests on to the file Worker (functions/hec-files/[[path]].js). 5 Dec 2026.
import { build } from "esbuild";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { makeWorkerPicker, choose, addresses, OWN_MOUNT, PAGES_ADDRESS, PROBE_BYTES } from "../../src/lib/fileHost.ts";
import { onRequest, WORKER } from "../../functions/hec-files/[[path]].js";
import { handle } from "../../hec-files/worker/src/index.ts";

let pass = 0, fail = 0;
const ok = (name, c, extra = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${name}${c ? "" : ` :: ${extra}`}`); c ? pass++ : fail++; };
const eq = (name, got, want) => ok(name, JSON.stringify(got) === JSON.stringify(want), `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
const tick = () => new Promise((r) => setTimeout(r, 5));

const SITE = "https://user.hanoienglish.com", OWN = `${SITE}${OWN_MOUNT}`, PAGES = `${PAGES_ADDRESS}${OWN_MOUNT}`, DEV = "https://hec-files.x.workers.dev";
const picker = (times) => {
  const asked = [];
  let t = 0;
  const pick = makeWorkerPicker({
    origin: SITE, hostname: "user.hanoienglish.com", direct: DEV, now: () => t,
    probe: async (base) => {
      asked.push(base);
      const v = times[base === OWN ? "own" : base === PAGES ? "pages" : "dev"];
      if (v === "throw") throw new Error("offline");
      return typeof v === "function" ? v() : v;
    },
  });
  return { pick, asked, at: (ms) => { t = ms; } };
};

console.log("=== which address ===");
eq("the three addresses: the Worker's own, pages.dev, the site", addresses(SITE, DEV), [DEV, PAGES, OWN]);
eq("all alike: the Worker's own (nothing changes on a good line)", choose([320, 300, 280]), 0);
eq("the Worker's own clearly slower: the next that is quick", choose([6000, 350, 400]), 1);
eq("only the last is quick: the last", choose([6000, 5000, 400]), 2);
eq("an address that does not answer is never used", choose([null, null, 900]), 2);
eq("none answers: the Worker's own", choose([null, null, null]), 0);

// The school laptop on 5 Dec: the Worker's address slow, the others quick.
let p = picker({ dev: 6000, own: 350, pages: 300 });
eq("the school laptop that evening: pages.dev", await p.pick(), PAGES);
eq("pages.dev slow too, the site quick: the site", await picker({ dev: 6000, own: 350, pages: 7000 }).pick(), OWN);
eq("each address is timed once", [...p.asked].sort(), [DEV, OWN, PAGES].sort());
await p.pick(); await p.pick();
eq("and not again for half an hour", p.asked.length, 3);

// Before the site's function is deployed, the site answers a page there: never used.
p = picker({ dev: 5000, own: null, pages: null });
eq("the function not there yet: the Worker's own address, however slow", await p.pick(), DEV);

// Measured again after half an hour, behind the scenes.
let dev = 300;
p = picker({ dev: () => dev, own: 320, pages: 310 });
eq("a good line: the Worker's own address", await p.pick(), DEV);
dev = 9000; p.at(31 * 60_000);
eq("after half an hour this request still goes by the last answer", await p.pick(), DEV);
await tick();
eq("and the next by the new measurement", await p.pick(), PAGES);

// No network: the Worker's address, asked again after a minute, never on every request.
p = picker({ dev: "throw", own: "throw", pages: "throw" });
eq("none answers: the Worker's own address", await p.pick(), DEV);
await p.pick();
eq("not asked again at once", p.asked.length, 3);
p.at(61_000); await p.pick(); await tick();
eq("asked again after a minute", p.asked.length, 6);

// Requests at once share one measurement.
p = picker({ dev: 300, own: 300, pages: 300 });
await Promise.all([p.pick(), p.pick(), p.pick()]);
eq("three requests at once: one measurement", p.asked.length, 3);

// Anywhere but the school site: the Worker's own address, nothing measured.
{
  const asked = [];
  const pick = makeWorkerPicker({ origin: "https://abc.happy-class-mate.pages.dev", hostname: "abc.happy-class-mate.pages.dev", direct: DEV, probe: async (b) => { asked.push(b); return 1; } });
  eq("a preview uses the Worker's own address", await pick(), DEV);
  eq("and measures nothing", asked.length, 0);
  pick.reportFailure(DEV);
  eq("reportFailure on a preview is a no-op and still measures nothing", [await pick(), asked.length], [DEV, 0]);
}

console.log("=== 256 KB probe body & immediate route failure feedback ===");
{
  eq("PROBE_BYTES is 256 KB so throttled routes cannot hide inside an initial burst", PROBE_BYTES, 256 * 1024);

  const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
  const filesSrc = readFileSync(resolve(repo, "src/lib/files.ts"), "utf8");
  ok("timeWorker cuts a stalled probe at 8 s instead of 12 s", /setTimeout\(\(\)\s*=>\s*ctl\.abort\(\),\s*8_000\)/.test(filesSrc));

  const bundled = await build({
    entryPoints: [resolve(repo, "src/lib/files.ts")],
    bundle: true, format: "esm", platform: "neutral", write: false, logLevel: "silent",
    define: { "import.meta.env.VITE_HEC_FILES_URL": "undefined" },
    plugins: [{
      name: "stub-supabase",
      setup(b) {
        b.onResolve({ filter: /^@\/integrations\/supabase\/client$/ }, () => ({ path: "supabase-stub", namespace: "stub" }));
        b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: "export const supabase = {};", loader: "js" }));
      },
    }],
  });
  const { makeProbeBody } = await import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString("base64")}`);

  const realBlob = makeProbeBody();
  eq("makeProbeBody() builds 262,144 bytes with real crypto.getRandomValues without exceeding the 64 KB quota", realBlob.size, 262_144);

  const chunkSizes = [];
  const customBlob = makeProbeBody(PROBE_BYTES, (a) => {
    if (a.byteLength > 65_536) throw new Error(`QuotaExceededError: ${a.byteLength}`);
    chunkSizes.push(a.byteLength);
    a.fill(chunkSizes.length);
    return a;
  });
  eq("makeProbeBody slices 256 KB into four <= 65,536-byte buffers", [customBlob.size, chunkSizes], [262_144, [65_536, 65_536, 65_536, 65_536]]);
  const customBytes = new Uint8Array(await customBlob.arrayBuffer());
  eq("makeProbeBody keeps every filled slice in order", [customBytes[0], customBytes[65_536], customBytes[131_072], customBytes[196_608]], [1, 2, 3, 4]);

  const oddSizes = [];
  const oddBlob = makeProbeBody(70_000, (a) => { oddSizes.push(a.byteLength); return a; });
  eq("makeProbeBody slices non-multiples of 64 KB into <= 65,536-byte calls", [oddBlob.size, oddSizes], [70_000, [65_536, 4_464]]);

  // Immediate failover when an actual upload fails mid-cache (well before the 30-minute keepMs).
  let devMs = 280, pagesMs = 310, ownMs = 340;
  const fp = picker({ dev: () => devMs, pages: () => pagesMs, own: () => ownMs });
  fp.pick.reportFailure(); // before any measurement: harmless no-op
  eq("starts on direct when all three probes look healthy", await fp.pick(), DEV);
  fp.at(5_000); // only 5 seconds into the 30-minute cache window
  devMs = null; // direct stalls on a real multi-MB upload
  fp.pick.reportFailure(`${DEV}/f/homework/lesson.mp4?o=w`);
  const askedBefore = fp.asked.length;
  eq("reportFailure switches immediately to the healthy backup (pages.dev) without waiting 30 min", await fp.pick(), PAGES);
  await tick();
  eq("and expires the 30-minute timer so a background re-probe runs", fp.asked.length, askedBefore + 3);

  // Second route fails too -> immediate switch to the site's own /hec-files route.
  pagesMs = null;
  fp.pick.reportFailure(`${PAGES}/v1/sign`);
  eq("when pages.dev fails too, switches immediately to user.hanoienglish.com/hec-files", await fp.pick(), OWN);
  await tick();

  // When every route that had answered is penalized, the next pick() awaits a fresh measurement and clears penalties.
  let allDev = 290, allPages = 300, allOwn = 320;
  const ap = picker({ dev: () => allDev, pages: () => allPages, own: () => allOwn });
  eq("fresh picker starts on direct", await ap.pick(), DEV);
  ap.pick.reportFailure(DEV);
  ap.pick.reportFailure(PAGES);
  ap.pick.reportFailure(OWN);
  allDev = null; allPages = null; allOwn = 410;
  const beforeAll = ap.asked.length;
  const recovered = await ap.pick();
  eq("when all routes were penalized, next pick() awaits a fresh measure() and recovers", [recovered, ap.asked.length], [OWN, beforeAll + 3]);
}

console.log("=== the site's function, in front of the real Worker code ===");
{
  // The Worker with a pretend R2 and database; the function's fetch() lands on it.
  const store = new Map();
  const R2 = {
    async put(k, body, opts) {
      const bytes = new Uint8Array(await new Response(body).arrayBuffer());
      store.set(k, { bytes, type: opts?.httpMetadata?.contentType });
      return { size: bytes.length, checksums: {} };
    },
    async get(k) {
      const o = store.get(k);
      return o ? { size: o.bytes.length, httpEtag: '"e"', body: new Blob([o.bytes]).stream(), writeHttpMetadata(h) { if (o.type) h.set("Content-Type", o.type); } } : null;
    },
    async head(k) { const o = store.get(k); return o ? { size: o.bytes.length } : null; },
  };
  const env = {
    FILES: R2, SUPABASE_URL: "https://db.example", SUPABASE_ANON_KEY: "anon", ALLOWED_ORIGINS: SITE, ALLOWED_ORIGIN_SUFFIX: ".pages.dev",
    R2_BUCKETS: "homework", LINK_SECRET: "x".repeat(40), SERVER_KEY: "s".repeat(40),
  };
  const toWorker = [];
  globalThis.fetch = async (input, init) => {
    const req = input instanceof Request ? input : new Request(input, init);
    const u = new URL(req.url);
    if (u.origin === WORKER) { toWorker.push({ method: req.method, path: u.pathname, edge: req.headers.get("x-hec-edge"), length: req.headers.get("Content-Length") }); return handle(req, env); }
    if (u.pathname.endsWith("/rpc/file_access_can_many")) return Response.json(JSON.parse(await req.text())._paths);
    if (u.pathname.includes("/file_objects") && req.method === "POST") return new Response("", { status: 201 });
    return new Response("{}", { status: 500 });
  };
  const jwt = `h.${Buffer.from(JSON.stringify({ sub: "22222222-2222-2222-2222-222222222222" })).toString("base64url")}.sig`;
  const via = (base, path, init = {}) => {
    const request = new Request(`${base}${path}`, init);
    Object.defineProperty(request, "cf", { value: { httpProtocol: "HTTP/2", colo: "HKG" } });
    return onRequest({ request });
  };

  for (const base of [OWN, PAGES]) {
    const name = base === OWN ? "the site" : "pages.dev";
    eq(`${name}: the health check answers as the Worker (by POST, with a body)`, await (await via(base, "/healthz", { method: "POST", body: "x".repeat(1000) })).json(), { ok: true, version: null }); // version: Admin > Fix it (8 Dec 2026)
    let r = await via(base, "/v1/sign", {
      method: "POST", body: JSON.stringify({ op: "write", bucket: "homework", path: `${name}/a.flac`, size: 3, type: "audio/flac" }),
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${jwt}`, Origin: SITE },
    });
    let j = await r.json();
    ok(`${name}: a write link points back at the address it was asked by`, r.status === 200 && j.url.startsWith(`${base}/f/homework/`), JSON.stringify(j));
    eq(`${name}: the Worker's permission for the page to read the answer is passed on`, r.headers.get("Access-Control-Allow-Origin"), SITE);
    toWorker.length = 0;
    r = await via(base, j.url.slice(base.length), { method: "PUT", body: "abc", headers: { "Content-Type": "audio/flac", "Content-Length": "3" } });
    j = await r.json();
    ok(`${name}: the upload through it lands in the store`, r.status === 200 && j.stored === true && store.has(`homework/${name}/a.flac`), JSON.stringify(j));
    eq(`${name}: the Worker is told how the browser reached Cloudflare`, [toWorker[0]?.edge, j.via], ["HTTP/2;HKG", { proto: "HTTP/2", colo: "HKG" }]);
    r = await via(base, "/v1/sign", {
      method: "POST", body: JSON.stringify({ op: "read", bucket: "homework", paths: [`${name}/a.flac`] }),
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${jwt}` },
    });
    j = await r.json();
    const link = j.urls?.[`${name}/a.flac`] ?? "";
    ok(`${name}: a read link points back too`, link.startsWith(`${base}/f/`), link);
    eq(`${name}: and reads the file`, await (await via(base, link.slice(base.length))).text(), "abc");
    eq(`${name}: the same link is good on the Worker's own address`, await (await handle(new Request(link.replace(base, WORKER)), env)).text(), "abc");
  }
  let r = await via(OWN, "/v1/sign", { method: "POST", body: "{}", headers: { "Content-Type": "application/json" } });
  eq("a refusal is passed on as it is", [r.status, (await r.json()).error], [401, "Sign in first"]);
  r = await via(OWN, "/v1/sign", { method: "OPTIONS", headers: { Origin: SITE, "Access-Control-Request-Method": "POST" } });
  eq("and so is the browser's question before an upload", [r.status, r.headers.get("Access-Control-Allow-Origin")], [204, SITE]);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
