// The app's file helper (src/lib/fileStore.ts) against the REAL Worker code
// (hec-files/worker/src/index.ts) and a stand-in Supabase: a bucket not in
// R2 goes to Supabase untouched; a bucket in R2 goes through the Worker; a
// file not copied yet falls back to Supabase.
import { makeFileStore, DEFAULT_TIMEOUTS, xhrSender } from "../../src/lib/fileStore.ts";
import { handle } from "../../hec-files/worker/src/index.ts";

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want),
  JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

// Stand-in R2 + PostgREST for the Worker.
const r2 = new Map();
const R2 = {
  async head(k) { return r2.has(k) ? {} : null; },
  async delete(k) { r2.delete(k); },
  async put(k, body, o) { const b = new Uint8Array(await new Response(body).arrayBuffer()); r2.set(k, { b, t: o.httpMetadata.contentType }); return { size: b.length }; },
  async get(k) { const o = r2.get(k); return o && { size: o.b.length, httpEtag: '"e"', body: new Blob([o.b]).stream(), writeHttpMetadata(h) { h.set("Content-Type", o.t); } }; },
};
const rows = new Set(); // file_objects
const env = {
  FILES: R2, SUPABASE_URL: "https://db", SUPABASE_ANON_KEY: "anon", ALLOWED_ORIGINS: "", ALLOWED_ORIGIN_SUFFIX: "",
  R2_BUCKETS: "homework", LINK_SECRET: "k".repeat(40),
};
const W = "https://files.example";
const worker = async (url, init = {}) => {
  const u = String(url);
  if (u.startsWith("https://db/")) {
    const b = init.body ? JSON.parse(init.body) : null;
    if (u.endsWith("rpc/file_access_can_many")) return Response.json(b._paths.filter((p) => rows.has(p) && !p.startsWith("secret/")));
    if (init.method === "POST") { if (rows.has(b.path)) return new Response("", { status: 409 }); rows.add(b.path); return new Response("", { status: 201 }); }
    if (init.method === "DELETE") { const p = decodeURIComponent(u.split("path=eq.")[1]); const had = rows.delete(p); return Response.json(had ? [{}] : []); }
  }
  // A browser sends a Blob with its Content-Length; an in-process Request does not.
  const headers = new Headers(init.headers ?? {});
  if (init.body instanceof Blob) headers.set("Content-Length", String(init.body.size));
  return handle(new Request(u, { ...init, headers, duplex: "half" }), env);
};
globalThis.fetch = worker; // the Worker's own calls to the database

// Stand-in Supabase Storage.
const sb = new Map([["homework/old/kept.jpg", "old"], ["student-work/a.jpg", "sw"]]);
const log = [];
const supabase = {
  auth: { getSession: async () => ({ data: { session: { access_token: "h.eyJzdWIiOiJ1MSJ9.s" } } }) },
  storage: {
    from: (bucket) => ({
      upload: async (p, body, o) => { log.push(["sb.upload", bucket, p, o.upsert]); sb.set(`${bucket}/${p}`, await body.text()); return { data: {}, error: null }; },
      createSignedUrls: async (ps) => { log.push(["sb.sign", bucket, ps]); return { data: ps.filter((p) => sb.has(`${bucket}/${p}`)).map((p) => ({ path: p, signedUrl: `sb://${bucket}/${p}` })), error: null }; },
      download: async (p) => ({ data: new Blob([sb.get(`${bucket}/${p}`)]), error: null }),
      remove: async (ps) => { log.push(["sb.remove", bucket, ps]); ps.forEach((p) => sb.delete(`${bucket}/${p}`)); return { data: {}, error: null }; },
    }),
  },
};
const files = makeFileStore({ supabase, workerUrl: W, r2Buckets: new Set(["homework"]), fetch: worker });

console.log("=== a bucket still in Supabase ===");
eq("links come from Supabase", await files.signedUrls("student-work", ["a.jpg"]), { "a.jpg": "sb://student-work/a.jpg" });
await files.upload("student-work", "b.jpg", new Blob(["x"], { type: "image/jpeg" }));
eq("uploads go to Supabase, never overwriting", log.at(-1), ["sb.upload", "student-work", "b.jpg", false]);
eq("downloads come from Supabase", await (await files.download("student-work", "a.jpg")).text(), "sw");

console.log("=== a bucket in R2 ===");
await files.upload("homework", "new/1.jpg", new Blob(["hello"], { type: "image/jpeg" }));
eq("the upload lands in R2 with its type", [new TextDecoder().decode(r2.get("homework/new/1.jpg").b), r2.get("homework/new/1.jpg").t], ["hello", "image/jpeg"]);
ok("and not in Supabase", !sb.has("homework/new/1.jpg"));
let err = await files.upload("homework", "new/1.jpg", new Blob(["again"])).then(() => null, (e) => e.message);
eq("a second upload to the same path is refused", err, "A file with that name is already there");
const urls = await files.signedUrls("homework", ["new/1.jpg", "old/kept.jpg", "nowhere.jpg"]);
ok("an R2 file gets a Worker link", urls["new/1.jpg"]?.startsWith(`${W}/f/homework/new/1.jpg?`));
eq("a file not copied yet falls back to Supabase", urls["old/kept.jpg"], "sb://homework/old/kept.jpg");
ok("a file nowhere gets no link", !("nowhere.jpg" in urls));
eq("download reads the R2 copy", await (await files.download("homework", "new/1.jpg")).text(), "hello");
rows.add("secret/x.jpg"); r2.set("homework/secret/x.jpg", { b: new Uint8Array([1]), t: "image/jpeg" });
eq("a file the database refuses gets no link", await files.signedUrls("homework", ["secret/x.jpg"]), {});
await files.remove("homework", ["new/1.jpg"]);
ok("remove takes the R2 file and its row", !r2.has("homework/new/1.jpg") && !rows.has("new/1.jpg"));
await files.remove("homework", ["old/kept.jpg"]);
ok("remove of a file only in Supabase removes it there", !sb.has("homework/old/kept.jpg"));
const many = Array.from({ length: 450 }, (_, i) => `bulk/${i}.jpg`);
many.forEach((p) => { rows.add(p); r2.set(`homework/${p}`, { b: new Uint8Array([1]), t: "image/jpeg" }); });
eq("450 links are fetched in batches the Worker accepts", Object.keys(await files.signedUrls("homework", many)).length, 450);

// 5 Dec 2026: a request that never answers is cut, with words the recorder and the Lark import retry.
{
  let aborted = 0;
  const hang = (url, init) => {
    if (String(url).includes("/v1/sign")) return worker(url, init);
    return new Promise((_, reject) => init?.signal?.addEventListener("abort", () => { aborted++; reject(new Error("aborted")); }));
  };
  const slow = makeFileStore({ supabase, workerUrl: W, r2Buckets: new Set(["homework"]), fetch: hang, timeouts: { uploadMs: () => 50, downloadMs: 50 } });
  let err = "";
  const t0 = Date.now();
  try { await slow.upload("homework", "hang/1.flac", new Blob(["abc"]), "audio/flac"); } catch (e) { err = String(e.message); }
  ok("a hung upload is given up", /File service error \(timed out/.test(err) && Date.now() - t0 < 2000, err);
  ok("and its request is aborted", aborted === 1);
  r2.set("homework/hang/2.jpg", { b: new Uint8Array([1]), t: "image/jpeg" }); rows.add("hang/2.jpg");
  err = "";
  try { await slow.download("homework", "hang/2.jpg"); } catch (e) { err = String(e.message); }
  ok("a hung download is given up too", /timed out/.test(err), err);
  ok("without a sender that sees the bytes, a 3.5 MB part may take 17 minutes in all", DEFAULT_TIMEOUTS.uploadMs(3.5e6) > 15 * 60_000 && DEFAULT_TIMEOUTS.uploadMs(3.5e6) < 20 * 60_000);
}

// 5 Dec 2026 (evening): the browser's sender. A part that is slow but moving is never cut (the 17-minute limit threw
// away parts that needed 20 minutes on the school's line, for over an hour); one where nothing moves is.
{
  // A pretend XMLHttpRequest: `plan(x)` drives it (progress, load, nothing).
  const fakeXHR = (plan) => class {
    constructor() { this.upload = {}; this.status = 0; this.responseText = ""; this.aborted = false; }
    open(m, u) { this.method = m; this.url = u; }
    setRequestHeader(k, v) { this.type = v; }
    send(body) { this.body = body; plan(this); }
    abort() { this.aborted = true; }
  };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const limits = { stallMs: 60, tailMs: 200, maxMs: 5000 };
  // Moving slowly: 10 steps 30 ms apart (300 ms in all, five times the stall limit), then the answer.
  let moved = [];
  let made = null;
  const slowButMoving = xhrSender(fakeXHR(async (x) => {
    made = x;
    for (let i = 1; i <= 10; i++) { await wait(30); x.upload.onprogress({ loaded: i * 100 }); }
    await wait(120); // every byte handed over; the answer comes later than the stall limit (the tail limit applies)
    x.status = 200; x.responseText = JSON.stringify({ stored: true, size: 1000, via: { proto: "HTTP/2", colo: "HKG" } }); x.onload();
  }));
  const body = new Blob([new Uint8Array(1000)]);
  const a = await slowButMoving("https://w/x", body, "audio/flac", limits, (n) => moved.push(n));
  ok("a part that keeps moving is not cut, however long it takes", a.ok && a.status === 200 && a.j.stored === true && !made.aborted);
  eq("its bytes are reported as they leave, each once", moved.reduce((n, v) => n + v, 0), 1000);
  ok("it is sent by PUT with its type", made.method === "PUT" && made.type === "audio/flac" && made.body === body);

  // Nothing moves after the first bytes: cut after the stall limit, with words that are retried.
  let stalledX = null, err = "";
  const stalled = xhrSender(fakeXHR(async (x) => { stalledX = x; await wait(10); x.upload.onprogress({ loaded: 100 }); }));
  let t0 = Date.now();
  try { await stalled("https://w/x", body, "audio/flac", limits, () => {}); } catch (e) { err = String(e.message); }
  ok("a part where nothing moves is cut", /File service error \(timed out: nothing moved/.test(err) && Date.now() - t0 < 1000 && stalledX.aborted, err);

  // All handed over but no answer: the longer tail limit, then cut.
  err = ""; t0 = Date.now();
  const noAnswer = xhrSender(fakeXHR(async (x) => { await wait(5); x.upload.onprogress({ loaded: 1000 }); }));
  try { await noAnswer("https://w/x", body, "audio/flac", limits, () => {}); } catch (e) { err = String(e.message); }
  ok("no answer after every byte left: cut after the longer wait", /timed out/.test(err) && Date.now() - t0 >= 190, `${err} ${Date.now() - t0}`);

  // Moving, but past the limit in all.
  err = "";
  const forever = xhrSender(fakeXHR(async (x) => { for (let i = 1; i < 500 && !x.aborted; i++) { await wait(20); x.upload.onprogress?.({ loaded: i }); } }));
  try { await forever("https://w/x", body, "audio/flac", { stallMs: 60, tailMs: 200, maxMs: 150 }, () => {}); } catch (e) { err = String(e.message); }
  ok("and nothing runs past the limit in all", /timed out after/.test(err), err);

  // A dropped connection reads as a network failure (what the recorder and the Lark import retry).
  let dropped = null;
  const drop = xhrSender(fakeXHR(async (x) => { await wait(5); x.onerror(); }));
  try { await drop("https://w/x", body, "audio/flac", limits, () => {}); } catch (e) { dropped = e; }
  ok("a dropped connection is a network error", dropped instanceof TypeError && /failed to fetch/i.test(dropped.message));
  let refused = await xhrSender(fakeXHR(async (x) => { await wait(1); x.status = 400; x.responseText = '{"error":"The file did not arrive intact"}'; x.onload(); }))("https://w/x", body, "audio/flac", limits, (n) => moved.push(-n));
  ok("a refusal is an answer, not counted as sent", !refused.ok && refused.status === 400 && /intact/.test(refused.j.error) && moved.every((n) => n > 0));

  // The store uses the sender for uploads and parts, and says so to the meter.
  const seen = { moved: 0, sent: [] };
  const viaSender = makeFileStore({
    supabase, workerUrl: W, r2Buckets: new Set(["homework"]), fetch: worker,
    sender: async (url, b, type, lim, mv) => {
      mv(b.size);
      const r = await worker(url, { method: "PUT", body: b, headers: { "Content-Type": type } });
      return { ok: r.ok, status: r.status, j: await r.json().catch(() => null) };
    },
    onMoved: (n) => { seen.moved += n; }, onSent: (n, how) => seen.sent.push({ n, live: how?.live }),
  });
  await viaSender.upload("homework", "sender/1.flac", new Blob(["abcd"]), "audio/flac");
  ok("an upload goes through the sender", r2.has("homework/sender/1.flac") && seen.moved === 4);
  ok("and the landed part is marked as already counted", seen.sent.length === 1 && seen.sent[0].n === 4 && seen.sent[0].live === true);
  ok("a slow line gets two hours for a Lark part, three minutes without a byte", DEFAULT_TIMEOUTS.uploadMaxMs(3.6e6) > 100 * 60_000 && DEFAULT_TIMEOUTS.stallMs === 180_000 && DEFAULT_TIMEOUTS.tailMs >= 600_000);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
