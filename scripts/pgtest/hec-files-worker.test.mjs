// HEC Files Worker: links are signed and checked, every grant comes from the
// database as the caller, uploads are exact and never overwrite.
//
// Runs hec-files/worker/src/index.ts directly (Node strips the types) against
// a stand-in R2 bucket and a stand-in PostgREST that records every call.
import { handle, sigV4, signLink, pathOk, tokenSubject, servedAs, FILE_SANDBOX, READ_SECONDS, PART_BYTES } from "../../hec-files/worker/src/index.ts";

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want),
  JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

// ---- stand-in R2 ----
const store = new Map();
const mpus = new Map();
let mpuN = 0;
const R2 = {
  async head(k) { return store.has(k) ? { size: store.get(k).bytes.length } : null; },
  async delete(k) { store.delete(k); },
  async put(k, body, opts) {
    const bytes = new Uint8Array(await new Response(body).arrayBuffer());
    // Like R2: a sha256 given with the put is checked, the put refused when it differs, and kept on the object.
    let checksums = {};
    if (opts?.sha256) {
      const got = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
      const hex = [...got].map((x) => x.toString(16).padStart(2, "0")).join("");
      if (hex !== opts.sha256) throw new Error("put: The SHA-256 checksum you specified did not match what we received.");
      checksums = { sha256: got.buffer };
    }
    store.set(k, { bytes, type: opts?.httpMetadata?.contentType });
    return { size: bytes.length, checksums };
  },
  // Multipart, as R2: parts kept per upload id, joined in order on complete.
  async createMultipartUpload(k) { const id = `mpu${++mpuN}`; mpus.set(id, { key: k, parts: new Map() }); return { uploadId: id }; },
  resumeMultipartUpload(k, id) {
    return {
      async uploadPart(n, body) {
        const m = mpus.get(id);
        if (!m || m.key !== k) throw new Error("uploadPart: no such upload");
        const bytes = new Uint8Array(await new Response(body).arrayBuffer());
        m.parts.set(n, bytes);
        return { partNumber: n, etag: `etag${n}-${bytes.length}` };
      },
      async complete(parts) {
        const m = mpus.get(id);
        if (!m || m.key !== k) throw new Error("complete: no such upload");
        const chunks = parts.map((p) => { const b = m.parts.get(p.partNumber); if (!b || p.etag !== `etag${p.partNumber}-${b.length}`) throw new Error("bad etag"); return b; });
        const bytes = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
        let at = 0; for (const c of chunks) { bytes.set(c, at); at += c.length; }
        store.set(k, { bytes, type: "audio/wav" });
        mpus.delete(id);
        return { size: bytes.length };
      },
    };
  },
  async get(k, opts) {
    const o = store.get(k);
    if (!o) return null;
    let bytes = o.bytes, range;
    const r = opts?.range?.get?.("Range")?.match(/^bytes=(\d+)-(\d*)$/);
    if (r) {
      const offset = Number(r[1]);
      const end = r[2] ? Number(r[2]) : o.bytes.length - 1;
      range = { offset, length: end - offset + 1 };
      bytes = o.bytes.slice(offset, end + 1);
    }
    return {
      size: o.bytes.length, httpEtag: '"e"', range, body: new Blob([bytes]).stream(),
      writeHttpMetadata(h) { if (o.type) h.set("Content-Type", o.type); },
    };
  },
};

// ---- stand-in PostgREST ----
const calls = [];
let db = { allowedRead: ["classes/c1/a.jpg"], insert: 201, deleteRows: 1 };
globalThis.fetch = async (url, init) => {
  const u = String(url);
  calls.push({ url: u, method: init.method, auth: init.headers.Authorization, body: init.body ? JSON.parse(init.body) : null });
  if (init.headers.Authorization === "Bearer expired") return new Response("{}", { status: 401 });
  if (u.endsWith("/rpc/file_store_copy_list")) {
    // Only the service role may run it: the legacy JWT, or the new secret key as apikey.
    const isService = init.headers.Authorization === "Bearer service-jwt" || init.headers.apikey === "sb_secret_abc";
    return isService ? Response.json([]) : new Response('{"message":"permission denied"}', { status: 403 });
  }
  if (u.endsWith("/rpc/file_access_can_many")) {
    const b = JSON.parse(init.body);
    return Response.json(b._paths.filter((p) => db.allowedRead.includes(p)));
  }
  if (u.includes(".r2.cloudflarestorage.com/")) {
    calls[calls.length - 1].token = init.headers["x-amz-security-token"];
    return new Response(null, { status: db.r2 ?? 404 });
  }
  if (u.startsWith("https://api.cloudflare.com/")) {
    if (db.cf === "down") return new Response('{"success":false}', { status: 500 });
    if (db.cf === "refused") return new Response('{"success":false,"errors":[{"code":10000,"message":"Authentication error"}]}', { status: 403 });
    return Response.json({ success: true, result: { accessKeyId: "AK", secretAccessKey: "SK", sessionToken: "ST" } });
  }
  if (u.includes("/file_objects") && init.method === "POST") return new Response("", { status: db.insert });
  if (u.includes("/file_objects") && init.method === "GET") return Response.json(db.rows ?? []);
  if (u.includes("/file_objects") && init.method === "DELETE") return Response.json(Array.from({ length: db.deleteRows }, () => ({})));
  return new Response("{}", { status: 500 });
};

const SECRET = "x".repeat(40);
const env = {
  FILES: R2, SUPABASE_URL: "https://db.example", SUPABASE_ANON_KEY: "anon",
  ALLOWED_ORIGINS: "https://user.hanoienglish.com", ALLOWED_ORIGIN_SUFFIX: ".pages.dev",
  R2_BUCKETS: "student-work,homework,lark-raw", LINK_SECRET: SECRET, SERVER_KEY: "s".repeat(40),
};
const jwt = (sub) => `h.${Buffer.from(JSON.stringify({ sub })).toString("base64url")}.sig`;
const TEACHER = jwt("22222222-2222-2222-2222-222222222222");
const W = "https://files.example";
const sign = (body, token = TEACHER, extra = {}) => handle(new Request(`${W}/v1/sign`, {
  method: "POST", body: JSON.stringify(body),
  headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...extra },
}), env);

console.log("=== paths ===");
for (const p of ["a.jpg", "classes/c1/a b.jpg", "incoming/ảnh.jpg"]) ok(`fine: ${p}`, pathOk(p));
for (const p of ["", "/a", "a/../b", "a//b", "a\\b", "x".repeat(1025), 5]) ok(`refused: ${String(p).slice(0, 20)}`, !pathOk(p));
eq("token subject is read", tokenSubject(TEACHER), "22222222-2222-2222-2222-222222222222");
eq("a broken token has none", tokenSubject("nonsense"), null);

console.log("=== reading ===");
calls.length = 0;
let r = await sign({ op: "read", bucket: "student-work", paths: ["classes/c1/a.jpg", "classes/c2/b.jpg", "../x"] });
let j = await r.json();
eq("only the paths the database allows get a link", Object.keys(j.urls), ["classes/c1/a.jpg"]);
eq("one database call, as the caller, with only valid paths", calls.map((c) => [c.url.split("/rest/v1/")[1], c.auth, c.body._paths]),
  [["rpc/file_access_can_many", `Bearer ${TEACHER}`, ["classes/c1/a.jpg", "classes/c2/b.jpg"]]]);
store.set("student-work/classes/c1/a.jpg", { bytes: new TextEncoder().encode("0123456789"), type: "image/jpeg" });
r = await handle(new Request(j.urls["classes/c1/a.jpg"]), env);
eq("the link serves the file", [r.status, r.headers.get("Content-Type"), await r.text()], [200, "image/jpeg", "0123456789"]);
r = await handle(new Request(j.urls["classes/c1/a.jpg"], { headers: { Range: "bytes=2-4" } }), env);
eq("a range request gets that part (video seeking)", [r.status, r.headers.get("Content-Range"), await r.text()], [206, "bytes 2-4/10", "234"]);
const url = new URL(j.urls["classes/c1/a.jpg"]);
const other = new URL(url); other.pathname = "/f/student-work/classes/c2/b.jpg";
eq("the same signature on another path is refused", (await handle(new Request(other), env)).status, 403);
const forged = new URL(url); forged.searchParams.set("e", String(Number(url.searchParams.get("e")) + 9999));
eq("a later expiry is refused", (await handle(new Request(forged), env)).status, 403);
r = await handle(new Request(url), env, Date.now() + (READ_SECONDS + 5) * 1000);
eq("an expired link is refused", [r.status, (await r.json()).error], [403, "link expired"]);
eq("a read link cannot upload", (await handle(new Request(url, { method: "PUT", body: "x", headers: { "Content-Length": "1" } }), env)).status, 403);
eq("no token, no link", (await sign({ op: "read", bucket: "student-work", paths: ["a"] }, null)).status, 401);
eq("an expired token is told to sign in again", (await sign({ op: "read", bucket: "student-work", paths: ["classes/c1/a.jpg"] }, "expired")).status, 401);
eq("a bucket not served here is refused", (await sign({ op: "read", bucket: "student-avatars", paths: ["a"] })).status, 400);
eq("more than 200 paths is refused", (await sign({ op: "read", bucket: "student-work", paths: Array.from({ length: 201 }, (_, i) => `p${i}`) })).status, 400);

console.log("=== writing ===");
calls.length = 0;
r = await sign({ op: "write", bucket: "homework", path: "submissions/h/s/1.jpg", size: 5, type: "image/jpeg" });
j = await r.json();
eq("the row is added first, as the caller, owned by them", calls.map((c) => [c.method, c.url.split("/rest/v1/")[1], c.auth, c.body]),
  [["POST", "file_objects", `Bearer ${TEACHER}`, { bucket_id: "homework", path: "submissions/h/s/1.jpg", owner: "22222222-2222-2222-2222-222222222222", size_bytes: 5, mime_type: "image/jpeg" }]]);
const put = (u, body, len = String(body.length)) => handle(new Request(u, { method: "PUT", body, headers: { "Content-Length": len }, duplex: "half" }), env);
eq("a wrong size is refused", (await put(j.url, "1234")).status, 400);
eq("the exact size goes in", (await put(j.url, "12345")).status, 200);
eq("stored with its type", store.get("homework/submissions/h/s/1.jpg").type, "image/jpeg");
eq("the same link cannot overwrite it", (await put(j.url, "abcde")).status, 409);
eq("and the file is unchanged", new TextDecoder().decode(store.get("homework/submissions/h/s/1.jpg").bytes), "12345");
const bigger = new URL(j.url); bigger.searchParams.set("n", "999");
// 5 Dec 2026: the checksum on the link: R2 checks it, the answer says so, and the caller need not read the file back.
{
  const hex = async (t) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))].map((x) => x.toString(16).padStart(2, "0")).join("");
  r = await sign({ op: "write", bucket: "homework", path: "submissions/h/s/2.flac", size: 5, type: "audio/flac" });
  const u = new URL((await r.json()).url);
  const wrong = new URL(u); wrong.searchParams.set("sha256", await hex("other"));
  const bad = await put(wrong, "hello");
  eq("bytes that differ from the checksum are refused", [bad.status, /intact/.test((await bad.json()).error)], [400, true]);
  ok("and nothing is kept", !store.has("homework/submissions/h/s/2.flac"));
  const right = new URL(u); right.searchParams.set("sha256", (await hex("hello")).toUpperCase());
  const good = await put(right, "hello");
  const body = await good.json();
  eq("the right checksum goes in, and the answer gives the checksum R2 holds", [good.status, body.sha256], [200, await hex("hello")]);
  r = await sign({ op: "write", bucket: "homework", path: "submissions/h/s/3.flac", size: 5, type: "audio/flac" });
  const plain = await put((await r.json()).url, "hello");
  ok("without one, the answer has no checksum (as before)", !("sha256" in (await plain.json())));
}
eq("a link edited to a bigger size is refused", (await put(bigger, "x".repeat(999))).status, 403);
db.insert = 403;
eq("the database saying no means no link", (await sign({ op: "write", bucket: "homework", path: "x/y.jpg", size: 1, type: "image/jpeg" })).status, 403);
db.insert = 409;
eq("a path already taken is reported", (await sign({ op: "write", bucket: "homework", path: "x/y.jpg", size: 1, type: "image/jpeg" })).status, 409);
// The PUT that followed the row died (Wi-Fi): the row stands, R2 has nothing. The owner may try again;
// nobody else may, and an object that exists is never overwritten.
const ME = "22222222-2222-2222-2222-222222222222";
db.rows = [{ owner: ME, size_bytes: 1, mime_type: "image/jpeg" }];
r = await sign({ op: "write", bucket: "homework", path: "x/y.jpg", size: 1, type: "image/jpeg" });
j = await r.json();
eq("a row with no object behind it: its owner gets the link again", [r.status, typeof j.url], [200, "string"]);
eq("and the upload goes in", (await put(j.url, "z")).status, 200);
eq("once the object is there, a retry is 409 again", (await sign({ op: "write", bucket: "homework", path: "x/y.jpg", size: 1, type: "image/jpeg" })).status, 409);
db.rows = [{ owner: "33333333-3333-3333-3333-333333333333", size_bytes: 1, mime_type: "image/jpeg" }];
eq("another person's row with no object stays 409", (await sign({ op: "write", bucket: "homework", path: "x/q.jpg", size: 1, type: "image/jpeg" })).status, 409);
r = await sign({ op: "write", bucket: "homework", path: "x/q.jpg", size: 1, type: "image/jpeg" });
j = await r.json();
// Callers read "already there" as "stored, done". With no object behind the row it must not say so (Venus, 7 Dec 2026).
eq("a row with no object is never called 'already there'", [r.status, /already there/i.test(j.error), j.code], [409, false, "row_without_file"]);
db.rows = [{ owner: ME, size_bytes: 2, mime_type: "image/jpeg" }];
eq("own row at another size stays 409", (await sign({ op: "write", bucket: "homework", path: "x/q.jpg", size: 1, type: "image/jpeg" })).status, 409);
db.rows = [];
eq("a row the caller cannot read stays 409", (await sign({ op: "write", bucket: "homework", path: "x/q.jpg", size: 1, type: "image/jpeg" })).status, 409);
db.insert = 201;
eq("over 100 MB is refused before anything is written", (await sign({ op: "write", bucket: "homework", path: "x/z.mp4", size: 101 * 1048576, type: "video/mp4" })).status, 413);

console.log("=== deleting ===");
store.set("homework/a/b.jpg", { bytes: new Uint8Array([1]) });
db.deleteRows = 0;
eq("not allowed: refused and the file stays", [(await sign({ op: "delete", bucket: "homework", path: "a/b.jpg" })).status, store.has("homework/a/b.jpg")], [403, true]);
db.deleteRows = 1;
eq("allowed: the row then the file go", [(await sign({ op: "delete", bucket: "homework", path: "a/b.jpg" })).status, store.has("homework/a/b.jpg")], [200, false]);

console.log("=== edge functions ===");
calls.length = 0;
r = await sign({ op: "read", bucket: "homework", paths: ["any/where.jpg"] }, null, { "x-hec-server-key": env.SERVER_KEY });
eq("the server key gets a link without asking the database", [Object.keys((await r.json()).urls), calls.length], [["any/where.jpg"], 0]);
eq("a wrong server key does not", (await sign({ op: "read", bucket: "homework", paths: ["a.jpg"] }, null, { "x-hec-server-key": "s".repeat(39) + "t" })).status, 401);

console.log("=== the service key (edge functions) ===");
const asService = (token, body) => sign(body, token, { "x-hec-as": "service" });
calls.length = 0;
r = await asService("service-jwt", { op: "read", bucket: "homework", paths: ["any/where.jpg"] });
eq("the service JWT, confirmed by the database, gets a link without the per-file question",
  [Object.keys((await r.json()).urls), calls.map((c) => c.url.split("/rest/v1/")[1])], [["any/where.jpg"], ["rpc/file_store_copy_list"]]);
r = await asService("sb_secret_abc", { op: "read", bucket: "homework", paths: ["x.jpg"] });
eq("so does a new-style secret key, sent as the apikey", Object.keys((await r.json()).urls), ["x.jpg"]);
eq("a teacher's token claiming to be the service is refused", (await asService(TEACHER, { op: "read", bucket: "homework", paths: ["x.jpg"] })).status, 401);
calls.length = 0;
await asService("service-jwt", { op: "write", bucket: "homework", path: "moved/x.jpg", size: 3, type: "image/jpeg" });
eq("a service write records no row itself (the function does)", calls.filter((c) => c.url.includes("file_objects")).length, 0);
calls.length = 0;
await asService("service-jwt", { op: "read", bucket: "homework", paths: ["again.jpg"] });
eq("a confirmed service key is not asked of the database again within 10 minutes (Supabase quota, 7 Dec 2026)",
  calls.filter((c) => c.url.includes("file_store_copy_list")).length, 0);
calls.length = 0;
eq("a refused token is asked again each time, never remembered as a yes",
  [(await asService(TEACHER, { op: "read", bucket: "homework", paths: ["x.jpg"] })).status,
   calls.filter((c) => c.url.includes("file_store_copy_list")).length], [401, 1]);

// A server caller (the reception feed) may ask for a longer read link; a person never can.
const linkSeconds = async (res, path) => {
  const u = new URL((await res.json()).urls[path]);
  return Number(u.searchParams.get("e")) - Math.floor(Date.now() / 1000);
};
const near = (n, want) => Math.abs(n - want) <= 5;
eq("a service read with ttl 12 h gets a 12 h link", near(await linkSeconds(await asService("service-jwt", { op: "read", bucket: "homework", paths: ["a.jpg"], ttl: 43200 }), "a.jpg"), 43200), true);
eq("a longer ttl is capped at 12 h", near(await linkSeconds(await asService("service-jwt", { op: "read", bucket: "homework", paths: ["a.jpg"], ttl: 999999 }), "a.jpg"), 43200), true);
eq("a service read without ttl keeps the 5 minute link", near(await linkSeconds(await asService("service-jwt", { op: "read", bucket: "homework", paths: ["a.jpg"] }), "a.jpg"), READ_SECONDS), true);
eq("a person asking for ttl still gets 5 minutes", near(await linkSeconds(await sign({ op: "read", bucket: "student-work", paths: ["classes/c1/a.jpg"], ttl: 43200 }), "classes/c1/a.jpg"), READ_SECONDS), true);

console.log("=== multipart (lark-raw: the transmitters' whole files) ===");
{
  const size = PART_BYTES * 2 + 7;
  const path = "11111111-1111-1111-1111-111111111111/3/A.wav";
  eq("a one-piece bucket refuses a multipart upload", (await sign({ op: "mpu-create", bucket: "homework", path: "a.wav", size, type: "audio/wav" })).status, 400);
  eq("over 4 GB is refused", (await sign({ op: "mpu-create", bucket: "lark-raw", path, size: 5 * 1024 ** 3, type: "audio/wav" })).status, 413);
  db.insert = 403;
  eq("not allowed by the database: no upload", (await sign({ op: "mpu-create", bucket: "lark-raw", path, size, type: "audio/wav" })).status, 403);
  db.insert = 201;
  calls.length = 0;
  let r = await sign({ op: "mpu-create", bucket: "lark-raw", path, size, type: "audio/wav" });
  let j = await r.json();
  eq("the row is added as the caller, at the whole size", calls.map((c) => [c.method, c.url.split("/rest/v1/")[1], c.body?.size_bytes]), [["POST", "file_objects", size]]);
  eq("an upload id, the part size and a link", [r.status, typeof j.uploadId, j.partBytes, j.url.includes("o=m")], [200, "string", PART_BYTES, true]);
  const put = (n, bytes, u = j.url) => handle(new Request(`${u}&part=${n}`, { method: "PUT", body: bytes, headers: { "Content-Length": String(bytes.length) } }), env);
  const full = new Uint8Array(size); for (let i = 0; i < size; i++) full[i] = i % 251;
  eq("a part of the wrong size is refused", (await put(1, full.slice(0, 10))).status, 400);
  eq("a part number past the end is refused", (await put(4, full.slice(0, 7))).status, 400);
  const p1 = await (await put(1, full.slice(0, PART_BYTES))).json();
  const p3 = await (await put(3, full.slice(PART_BYTES * 2))).json();
  // A reload: the same upload goes on with a fresh link.
  db.rows = [{ owner: "22222222-2222-2222-2222-222222222222", size_bytes: size, mime_type: "audio/wav" }];
  const again = await (await sign({ op: "mpu-resume", bucket: "lark-raw", path, uploadId: j.uploadId })).json();
  eq("resume gives a link for the same upload", [again.uploadId, again.url.includes(`u=${j.uploadId}`)], [j.uploadId, true]);
  db.rows = [{ owner: "someone-else", size_bytes: size, mime_type: "audio/wav" }];
  eq("someone else cannot resume it", (await sign({ op: "mpu-resume", bucket: "lark-raw", path, uploadId: j.uploadId })).status, 403);
  db.rows = undefined;
  const p2 = await (await put(2, full.slice(PART_BYTES, PART_BYTES * 2), again.url)).json();
  const complete = (parts, u = j.url) => handle(new Request(`${u}&complete=1`, { method: "POST", body: JSON.stringify({ parts }) }), env);
  eq("completing with a part missing is refused", (await complete([p1, p3].map((p) => ({ partNumber: p.part, etag: p.etag })))).status, 400);
  r = await complete([p3, p1, p2].map((p) => ({ partNumber: p.part, etag: p.etag })));
  eq("complete joins every part, in order", [r.status, await r.json()], [200, { stored: true, size }]);
  const held = store.get(`lark-raw/${path}`).bytes;
  eq("the file in R2 is the file sent", [held.length, held[PART_BYTES], held[size - 1]], [size, full[PART_BYTES], full[size - 1]]);
  r = await complete([p1, p2, p3].map((p) => ({ partNumber: p.part, etag: p.etag })));
  eq("completing again (a lost answer) says it is stored", [r.status, (await r.json()).stored], [200, true]);
  eq("a new upload to a path that holds a file is refused", (await sign({ op: "mpu-create", bucket: "lark-raw", path, size, type: "audio/wav" })).status, 409);
  const forged = new URL(j.url); forged.searchParams.set("n", String(size + 1));
  eq("a link with another size is refused", (await handle(new Request(`${forged}&part=1`, { method: "PUT", body: "x", headers: { "Content-Length": "1" } }), env)).status, 403);
  r = await handle(new Request(`${j.url}&part=1`, { method: "PUT", body: "x", headers: { "Content-Length": "1" } }), env, Date.now() + 13 * 3600 * 1000);
  eq("a multipart link lasts 12 hours", r.status, 403);
}

console.log("=== s3-keys (rclone in the HEC Classroom app) ===");
{
  const size = 1000;
  const path = "11111111-1111-1111-1111-111111111111/2/B.wav";
  const s3env = { ...env, R2_PARENT_TOKEN: "parent", R2_PARENT_KEY_ID: "pk", CF_ACCOUNT_ID: "acct", R2_S3_BUCKET: "hec-files" };
  const keys = (body, token = TEACHER, e = s3env) => handle(new Request(`${W}/v1/sign`, {
    method: "POST", body: JSON.stringify(body), headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
  }), e);
  eq("not set up: 501, the app uses the old way", (await keys({ op: "s3-keys", bucket: "lark-raw", path, size }, TEACHER, env)).status, 501);
  eq("a one-piece bucket is refused", (await keys({ op: "s3-keys", bucket: "homework", path, size })).status, 400);
  eq("no size is refused", (await keys({ op: "s3-keys", bucket: "lark-raw", path })).status, 413);
  db.insert = 403;
  eq("not allowed by the database: no keys", (await keys({ op: "s3-keys", bucket: "lark-raw", path, size })).status, 403);
  db.insert = 201;
  calls.length = 0;
  let r = await keys({ op: "s3-keys", bucket: "lark-raw", path, size });
  let j = await r.json();
  eq("keys, the S3 address and the object key", [r.status, j.accessKeyId, j.secretAccessKey, j.sessionToken, j.endpoint, j.bucket, j.key],
    [200, "AK", "SK", "ST", "https://acct.r2.cloudflarestorage.com", "hec-files", `lark-raw/${path}`]);
  const cf = calls.find((c) => c.url.startsWith("https://api.cloudflare.com/"));
  eq("the row is added as the caller first", calls[0].url.split("/rest/v1/")[1], "file_objects");
  eq("keys asked for this ONE object, read-write, 12 hours, from the parent token",
    [cf.url, cf.auth, cf.body.objects, cf.body.permission, cf.body.ttlSeconds, cf.body.bucket, cf.body.parentAccessKeyId],
    ["https://api.cloudflare.com/client/v4/accounts/acct/r2/temp-access-credentials", "Bearer parent", [`lark-raw/${path}`], "object-read-write", 43200, "hec-files", "pk"]);
  // SKY 1, 8 Dec 2026: Cloudflare refused. The keys are made here instead (documented local signing).
  db.cf = "refused";
  r = await keys({ op: "s3-keys", bucket: "lark-raw", path, size });
  j = await r.json();
  eq("Cloudflare refuses: keys made here, the parent's key id", [r.status, j.via, j.accessKeyId, j.key], [200, "local", "pk", `lark-raw/${path}`]);
  {
    const jwt = atob(j.sessionToken).replace(/^jwt\//, "");
    const [hd, pl, sig] = jwt.split(".");
    const dec = (x) => JSON.parse(Buffer.from(x, "base64url").toString());
    const c = dec(pl);
    eq("the JWT: HS256, this bucket, read-write, ONE object, account, parent, R2 host, 12 hours",
      [dec(hd).alg, c.bucket, c.scope, c.paths.objectPaths, c.paths.prefixPaths, c.sub, c.iss, c.aud, c.exp - c.iat],
      ["HS256", "hec-files", "object-read-write", [`lark-raw/${path}`], [], "acct", "pk", "acct.r2.cloudflarestorage.com", 43200]);
    const { createHash, createHmac } = await import("node:crypto");
    const parentSecret = createHash("sha256").update("parent").digest("hex");
    eq("signed with the SHA-256 of the token value", sig, createHmac("sha256", parentSecret).update(`${hd}.${pl}`).digest("base64url"));
    eq("the secret is the SHA-256 of the JWT", j.secretAccessKey, createHash("sha256").update(jwt).digest("hex"));
    const hexSecret = "ab".repeat(32);
    const r2 = await keys({ op: "s3-keys", bucket: "lark-raw", path, size }, TEACHER, { ...s3env, R2_PARENT_TOKEN: hexSecret });
    const jwt2 = atob((await r2.json()).sessionToken).replace(/^jwt\//, "");
    const [h2, p2, s2] = jwt2.split(".");
    eq("a Secret Access Key pasted as the token is used as it is", s2, createHmac("sha256", hexSecret).update(`${h2}.${p2}`).digest("base64url"));
  }
  const minute = (n) => Date.now() + n * 61_000;
  calls.length = 0;
  r = await handle(new Request(`${W}/healthz?keys=1`), s3env, minute(1));
  eq("Fix it's check, Cloudflare refusing: made here, with Cloudflare's words", (await r.json()).keys,
    { state: "local", reason: "Cloudflare said: 10000 Authentication error (HTTP 403)" });
  const head = calls.find((c) => c.url.includes("r2.cloudflarestorage.com"));
  eq("the check tries the keys on storage: the unused name, signed, with the session token",
    [head?.url, head?.auth?.startsWith("AWS4-HMAC-SHA256 Credential=pk/"), head?.auth?.includes("SignedHeaders=host;x-amz-content-sha256;x-amz-date;x-amz-security-token"), !!head?.token],
    ["https://acct.r2.cloudflarestorage.com/hec-files/lark-raw/_fix-it-check", true, true, true]);
  db.r2 = 403;
  eq("Fix it's check: storage refuses the keys made here too", (await (await handle(new Request(`${W}/healthz?keys=1`), s3env, minute(2))).json()).keys,
    { state: "refused", reason: "Cloudflare said: 10000 Authentication error (HTTP 403); keys made here: storage answered HTTP 403" });
  db.r2 = undefined;
  db.cf = undefined;
  r = await handle(new Request(`${W}/healthz?keys=1`), s3env, minute(3));
  eq("Fix it's check: Cloudflare gives keys, and none are shown", (await r.json()).keys, { state: "ok" });
  {
    const t = minute(20), ask = async (at) => (await (await handle(new Request(`${W}/healthz?keys=1`), s3env, at)).json()).keys;
    db.r2 = 403; calls.length = 0;
    const first = await ask(t), asked = calls.length;
    db.r2 = undefined;
    eq("asked again within a minute: the same answer, a failure too, and nothing is asked outside", [asked > 0, await ask(t + 30_000), await ask(t + 59_000), calls.length - asked], [true, first, first, 0]);
    eq("after a minute it is asked again", [(await ask(t + 60_000)).state, calls.length > asked], ["ok", true]);
  }
  r = await handle(new Request(`${W}/healthz?keys=1`), env, minute(4));
  eq("Fix it's check: not set up", (await r.json()).keys, { state: "not_set_up" });
  store.set(`lark-raw/${path}`, { bytes: new Uint8Array(size), type: "audio/wav" });
  db.rows = [{ owner: "22222222-2222-2222-2222-222222222222", size_bytes: size, mime_type: "audio/wav" }];
  calls.length = 0;
  r = await keys({ op: "s3-keys", bucket: "lark-raw", path, size });
  eq("already up: its owner is told, no keys asked for", [r.status, await r.json(), calls.some((c) => c.url.includes("cloudflare"))], [200, { there: true, size }, false]);
  db.rows = [{ owner: "someone-else", size_bytes: size, mime_type: "audio/wav" }];
  eq("already up, someone else's: 409", (await keys({ op: "s3-keys", bucket: "lark-raw", path, size })).status, 409);
  db.rows = undefined;
}

console.log("=== how a stored file is handed back (security review, 12 Dec 2026) ===");
// An upload's type is the uploader's word. A child's or parent's "homework" named text/html, opened through the
// school site's /hec-files address, would run as a page of the app and read a teacher's session. Only types a browser
// shows without running anything are served as they are; the rest are downloads, and every answer but a PDF is sandboxed.
{
  const served = async (path, type, bytes = "<script>alert(1)</script>") => {
    store.set(`homework/${path}`, { bytes: new TextEncoder().encode(bytes), type });
    db.allowedRead = [path];
    const link = (await (await sign({ op: "read", bucket: "homework", paths: [path] })).json()).urls[path];
    const res = await handle(new Request(link), env);
    return { status: res.status, type: res.headers.get("Content-Type"), cd: res.headers.get("Content-Disposition"),
      csp: res.headers.get("Content-Security-Policy"), nosniff: res.headers.get("X-Content-Type-Options"), body: await res.text() };
  };
  let g = await served("submissions/h/s/page.html", "text/html");
  eq("an HTML upload is a download, never a page", [g.status, g.type, /^attachment;/.test(g.cd ?? ""), g.csp, g.nosniff],
    [200, "application/octet-stream", true, FILE_SANDBOX, "nosniff"]);
  ok("under its own name", /filename="page\.html"/.test(g.cd) && /filename\*=UTF-8''page\.html/.test(g.cd), g.cd);
  ok("and the bytes are unchanged", g.body === "<script>alert(1)</script>");
  for (const [name, type] of [["x.svg", "image/svg+xml"], ["x.xml", "text/xml"], ["x.xhtml", "application/xhtml+xml"],
    ["x.js", "text/javascript"], ["x.bin", "application/octet-stream"], ["x.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"]]) {
    g = await served(`submissions/h/s/${name}`, type);
    eq(`${type}: download, sandboxed`, [g.type, /^attachment;/.test(g.cd ?? ""), g.csp], ["application/octet-stream", true, FILE_SANDBOX]);
  }
  for (const type of ["image/jpeg", "image/png", "image/webp", "audio/flac", "audio/mp4", "video/mp4", "video/quicktime", "text/plain", "application/json"]) {
    g = await served(`submissions/h/s/inline.${type.split("/")[1]}`, type, "x");
    eq(`${type}: shown as it is, sandboxed`, [g.type, g.cd, g.csp], [type, null, FILE_SANDBOX]);
  }
  g = await served("submissions/h/s/sheet.pdf", "application/pdf", "%PDF-1.4");
  eq("a PDF opens in the browser's viewer (no sandbox: the viewers refuse to draw in one)", [g.type, g.cd, g.csp], ["application/pdf", null, null]);
  eq("a type with odd case or parameters is judged by its name", servedAs(" Text/HTML; charset=utf-8", "a/b.htm").type, "application/octet-stream");
  eq("no stored type at all is a download", servedAs(null, "a/b").type, "application/octet-stream");
  ok("a name with quotes or Vietnamese stays one safe header",
    /^attachment; filename="b_i _p.html"; filename\*=UTF-8''b%C3%A0i%20%22p.html$/.test(servedAs("text/html", "a/bài \"p.html").disposition ?? ""),
    servedAs("text/html", "a/bài \"p.html").disposition);
  r = await handle(new Request((await (await sign({ op: "read", bucket: "homework", paths: ["submissions/h/s/page.html"] })).json()).urls["submissions/h/s/page.html"],
    { headers: { Range: "bytes=0-7" } }), env);
  eq("a range of an HTML file is still a sandboxed download", [r.status, r.headers.get("Content-Type"), r.headers.get("Content-Security-Policy")],
    [206, "application/octet-stream", FILE_SANDBOX]);
  db.allowedRead = ["classes/c1/a.jpg"];
}

console.log("=== AWS Signature V4 (AWS's own GET example) ===");
eq("matches the signature in AWS's S3 documentation", await sigV4({
  method: "GET", host: "examplebucket.s3.amazonaws.com", path: "/test.txt",
  headers: { host: "examplebucket.s3.amazonaws.com", range: "bytes=0-9", "x-amz-content-sha256": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855", "x-amz-date": "20130524T000000Z" },
  payloadHash: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
  accessKeyId: "AKIAIOSFODNN7EXAMPLE", secretAccessKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY", region: "us-east-1", amzDate: "20130524T000000Z",
}), "AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE/20130524/us-east-1/s3/aws4_request, SignedHeaders=host;range;x-amz-content-sha256;x-amz-date, Signature=f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41");

console.log("=== set-up and CORS ===");
eq("no LINK_SECRET, nothing served", (await handle(new Request(`${W}/healthz`), { ...env, LINK_SECRET: "" })).status, 500);
// Admin > Fix it reads the running version here (8 Dec 2026); the page's speed probe reads only ok.
r = await handle(new Request(`${W}/healthz`), env);
eq("healthz without the version binding: ok, version null", await r.json(), { ok: true, version: null });
r = await handle(new Request(`${W}/healthz`, { method: "POST", body: "x".repeat(64) }),
  { ...env, CF_VERSION_METADATA: { id: "v-1", tag: "0123456789ab", timestamp: "2026-12-08T02:00:00Z" } });
eq("healthz says the deployed commit and when", await r.json(), { ok: true, version: { id: "v-1", tag: "0123456789ab", at: "2026-12-08T02:00:00Z" } });
eq("an untagged deploy says no tag", (await (await handle(new Request(`${W}/healthz`), { ...env, CF_VERSION_METADATA: { id: "v-2", tag: "", timestamp: "2026-12-08T03:00:00Z" } })).json()).version,
  { id: "v-2", tag: null, at: "2026-12-08T03:00:00Z" });
r = await handle(new Request(`${W}/v1/sign`, { method: "OPTIONS", headers: { Origin: "https://user.hanoienglish.com" } }), env);
eq("the app's origin may call", r.headers.get("Access-Control-Allow-Origin"), "https://user.hanoienglish.com");
r = await handle(new Request(`${W}/v1/sign`, { method: "OPTIONS", headers: { Origin: "https://evil.example" } }), env);
eq("another origin may not", r.headers.get("Access-Control-Allow-Origin"), null);
const own = await signLink(W, SECRET, "r", "homework", "a b/c.jpg", Date.now());
ok("links encode spaces and still verify", own.includes("/f/homework/a%20b/c.jpg?"));

console.log("=== the newest hourly copy (Control center) ===");
{
  const ADMIN = jwt("11111111-1111-1111-1111-111111111111");
  const objects = [["hourly/2027-01-02T05.tar.gz.age", "2027-01-01T22:14:00Z", 20], ["hourly/2027-01-02T06.tar.gz.age", "2027-01-01T23:14:00Z", 21],
    ["hourly/2027-01-02T06.manifest.json", "2027-01-01T23:15:00Z", 1]].map(([key, at, size]) => ({ key, size, uploaded: new Date(at) }));
  const was = globalThis.fetch;
  let asked = [], answer = true, status = 200;
  globalThis.fetch = async (u, init) => { asked.push([String(u).split("/rest/v1/")[1], init.headers.Authorization, JSON.parse(init.body)]); return Response.json(answer, { status }); };
  const ask = (list, token = ADMIN, bucket = { list: async ({ prefix }) => ({ objects: list.filter((o) => o.key.startsWith(prefix)) }) }) =>
    handle(new Request(`${W}/v1/backup/newest`, { headers: { Origin: "https://user.hanoienglish.com", ...(token ? { Authorization: `Bearer ${token}` } : {}) } }), { ...env, BACKUPS: bucket });
  let x = await ask(objects);
  eq("an admin is told when the newest copy arrived and its size, never its name", [x.status, await x.json()], [200, { hourly: { at: "2027-01-01T23:14:00.000Z", bytes: 21 } }]);
  eq("the database is asked, as the caller, whether this is an admin", asked, [["rpc/has_role", `Bearer ${ADMIN}`, { _user_id: "11111111-1111-1111-1111-111111111111", _role: "admin" }]]);
  eq("the app may read the answer, and it is not kept", [x.headers.get("Access-Control-Allow-Origin"), x.headers.get("Cache-Control")], ["https://user.hanoienglish.com", "no-store"]);
  eq("no copy there: says so", await (await ask([])).json(), { hourly: null });
  asked = []; answer = false;
  eq("a teacher is refused", (await ask(objects, TEACHER)).status, 403);
  eq("nobody signed in is refused before the database is asked", [(await ask(objects, null)).status, asked.length], [401, 1]);
  status = 401; eq("an expired sign-in is told to sign in again", (await ask(objects)).status, 401);
  status = 500; eq("a database that does not answer: no figure, not 'none'", (await ask(objects)).status, 503);
  status = 200; answer = true;
  eq("no bucket connected: says so", (await ask(objects, ADMIN, null)).status, 501);
  globalThis.fetch = was;
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
