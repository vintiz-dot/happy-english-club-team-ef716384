// HEC Files: the school app's files kept in Cloudflare R2 (free plan).
//
// R2 does not know who a parent or a teacher is. This Worker never decides
// that either: before it hands out a link it asks the school database AS THE
// SIGNED-IN PERSON, through PostgREST with their own token, and the database
// answers with the storage policies as installed (public.file_access_can,
// migration 20261118090000). So a file in R2 obeys exactly the rules it had
// in Supabase Storage.
//
//   POST /v1/sign   Authorization: Bearer <user's Supabase token>
//     { op: "read",   bucket, paths: [..] }          -> { urls: { path: url } }   (allowed paths only)
//     { op: "write",  bucket, path, size, type }     -> { url }    then PUT the bytes to url
//     { op: "delete", bucket, path }                 -> { deleted: true }
//     { op: "mpu-create", bucket, path, size, type } -> { uploadId, partBytes, url }   a big file in parts
//     { op: "mpu-resume", bucket, path, uploadId }    -> { url }    the same upload after a reload
//   PUT  <url>&part=N                    one part (every part partBytes long but the last), -> { part, etag }
//   POST <url>&complete=1  { parts: [{ partNumber, etag }] }    -> { stored: true, size }
//   GET  /f/<bucket>/<path>?...signed   the file (Range supported, for video)
//   PUT  /f/<bucket>/<path>?...signed   the upload; exact size and type, never overwrites
//   PUT  /v1/backup?key=daily/YYYY-MM-DD.tar.gz&sha256=<hex>   Authorization: Bearer <lesson server's token>
//     the nightly database backup into the private bucket hec-backups (BACKUPS); only the lesson server's
//     account may (the database says so: ops_backup_can_store). See handleBackup.
//   GET  /healthz
//
// A link is an HMAC over (op, bucket, path, expiry, size, type) with the
// LINK_SECRET; a read link lasts 5 minutes, an upload link 15. Like a
// Supabase signed URL, whoever holds a link may use it until it expires.
//
// Writing: the database row (file_objects) is added FIRST, as the person,
// and its insert policy is the permission check. Its primary key is what
// stops two uploads to one path. Deleting: the row goes first (its delete
// policy is the check), then the R2 object.
//
// Server callers sign without the per-file question and manage file_objects
// themselves: the copier sends `x-hec-server-key: <SERVER_KEY>`; edge
// functions send their own service key as the bearer token with
// `x-hec-as: service`, which the database confirms (isServiceToken).
//
// Free plan: 10 ms CPU and 50 outside calls per request, 100 MB per upload.
// One sign request makes ONE call to the database however many paths it has.

export interface Env {
  FILES: R2Bucket;
  /**
   * The private bucket hec-backups: the nightly database backup (owner, 8 Dec 2026). 10 Dec 2026: GitHub never
   * started a scheduled run in this repository, so the lesson server makes the copy (standby/db_backup.py) and
   * sends it here (PUT /v1/backup). Nothing here hands a copy out (an admin may ask how
   * old the newest hourly one is: GET /v1/backup/newest); restoring is done by hand (docs/BACKUPS.md).
   */
  BACKUPS?: R2Bucket;
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
  ALLOWED_ORIGINS: string;
  ALLOWED_ORIGIN_SUFFIX: string;
  /** Comma list of the buckets this Worker serves. */
  R2_BUCKETS: string;
  /** Secret (wrangler secret put LINK_SECRET): signs the links. */
  LINK_SECRET: string;
  /** Secret (wrangler secret put SERVER_KEY): lets edge functions ask for links. */
  SERVER_KEY?: string;
  /**
   * Direct upload with rclone from the HEC Classroom app (owner, 7 Dec 2026: "Use rclone inside the app"). The app
   * gets short-lived R2 keys for ONE object, never a lasting key. Set up once (docs/LARK_RCLONE.md):
   *   R2_PARENT_TOKEN   secret: an R2 API token (Object Read & Write, bucket hec-files), its token value;
   *   R2_PARENT_KEY_ID  secret: the same token's Access Key ID;
   *   CF_ACCOUNT_ID, R2_S3_BUCKET  vars in wrangler.toml.
   * Without them op "s3-keys" answers 501 and the app uploads the old way.
   */
  R2_PARENT_TOKEN?: string;
  R2_PARENT_KEY_ID?: string;
  CF_ACCOUNT_ID?: string;
  R2_S3_BUCKET?: string;
  /**
   * Which version of this Worker is running ([version_metadata] in wrangler.toml): `tag` is the commit it was
   * deployed from (`npm run deploy` runs deploy.mjs, which passes it), `timestamp` when that version was made.
   * /healthz says both, so Admin > Fix it can tell whether the Worker runs main's code (8 Dec 2026).
   */
  CF_VERSION_METADATA?: { id?: string; tag?: string; timestamp?: string };
}

/** What /healthz says about the running version; null where the binding is absent (an older deploy, a test). */
export function versionOf(env: Pick<Env, "CF_VERSION_METADATA">): { id: string | null; tag: string | null; at: string | null } | null {
  const m = env.CF_VERSION_METADATA;
  if (!m) return null;
  return { id: m.id || null, tag: m.tag || null, at: m.timestamp || null };
}

export const READ_SECONDS = 300;
export const WRITE_SECONDS = 900;
export const MAX_PATHS = 200;
/** The longest read link a SERVER caller (an edge function) may ask for: the reception TV keeps one for 12 hours. */
export const MAX_SERVER_READ_SECONDS = 12 * 3600;
export const MAX_UPLOAD_BYTES = 100 * 1024 * 1024; // the free plan's request body limit
/**
 * 5 Dec 2026 (owner: "upload everything immediately to cloud ... then do the checks remotely"): the Lark
 * transmitters' raw WAVs (about 345 MB per 30 minutes each) go up whole, in parts, and the lesson monitor makes the
 * mic tracks. Only these buckets take a multipart upload; the bucket's own size limit (storage.buckets, checked when
 * the file_objects row is added) still applies.
 */
export const MULTIPART_BUCKETS = new Set(["lark-raw"]);
export const MAX_MULTIPART_BYTES = 4 * 1024 * 1024 * 1024;
/** R2 wants every part but the last the same size, at least 5 MiB. 16 MiB: on a line losing 5 % of its packets (school, 5 Dec 2026) one stream moves well under 1 Mbit/s, so many small parts go at once. */
export const PART_BYTES = 16 * 1024 * 1024;
/** rclone's keys for one file last 12 hours, like a multipart link: a slow line or a sleeping laptop carries on. */
export const S3_KEY_SECONDS = 12 * 3600;
/** A multipart link lasts 12 hours: a slow line or a sleeping laptop carries on with the same upload. */
export const MULTIPART_SECONDS = 12 * 3600;

type Op = "r" | "w";
const enc = new TextEncoder();

// ---------- links ----------

export function pathOk(path: unknown): path is string {
  return typeof path === "string" && path.length >= 1 && path.length <= 1024
    && !path.startsWith("/") && !path.includes("..") && !path.includes("//")
    && !/[\u0000-\u001f\\]/.test(path);
}

const b64url = (buf: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

async function hmac(secret: string, msg: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(await crypto.subtle.sign("HMAC", key, enc.encode(msg)));
}

function equalStrings(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

const linkMessage = (op: Op, bucket: string, path: string, exp: number, size: string, type: string) =>
  [op, bucket, path, exp, size, type].join("\n");

export async function signLink(
  origin: string, secret: string, op: Op, bucket: string, path: string, now: number,
  size = "", type = "", seconds?: number,
): Promise<string> {
  const exp = Math.floor(now / 1000) + (seconds ?? (op === "r" ? READ_SECONDS : WRITE_SECONDS));
  const s = await hmac(secret, linkMessage(op, bucket, path, exp, size, type));
  const q = new URLSearchParams({ o: op, e: String(exp), s });
  if (op === "w") { q.set("n", size); q.set("t", type); }
  const p = path.split("/").map(encodeURIComponent).join("/");
  return `${origin}/f/${encodeURIComponent(bucket)}/${p}?${q}`;
}

/** The bucket and path of a /f/ link, or null. */
export function parseFileUrl(url: URL): { bucket: string; path: string } | null {
  const m = url.pathname.match(/^\/f\/([^/]+)\/(.+)$/);
  if (!m) return null;
  try {
    return { bucket: decodeURIComponent(m[1]), path: m[2].split("/").map(decodeURIComponent).join("/") };
  } catch {
    return null;
  }
}

export async function checkLink(url: URL, secret: string, op: Op, now: number):
  Promise<{ bucket: string; path: string; size: string; type: string } | string> {
  const at = parseFileUrl(url);
  if (!at || !pathOk(at.path)) return "bad link";
  const q = url.searchParams;
  const exp = Number(q.get("e"));
  if (q.get("o") !== op) return "bad link";
  if (!Number.isFinite(exp) || exp * 1000 < now) return "link expired";
  const size = op === "w" ? q.get("n") ?? "" : "";
  const type = op === "w" ? q.get("t") ?? "" : "";
  const want = await hmac(secret, linkMessage(op, at.bucket, at.path, exp, size, type));
  if (!equalStrings(want, q.get("s") ?? "")) return "bad link";
  return { ...at, size, type };
}

const multiMessage = (bucket: string, path: string, exp: number, size: string, type: string, uploadId: string) =>
  ["m", bucket, path, exp, size, type, uploadId].join("\n");

/** The link for one multipart upload: its parts and its completion. */
export async function signMultiLink(
  origin: string, secret: string, bucket: string, path: string, now: number, size: string, type: string, uploadId: string,
): Promise<string> {
  const exp = Math.floor(now / 1000) + MULTIPART_SECONDS;
  const s = await hmac(secret, multiMessage(bucket, path, exp, size, type, uploadId));
  const q = new URLSearchParams({ o: "m", e: String(exp), n: size, t: type, u: uploadId, s });
  const p = path.split("/").map(encodeURIComponent).join("/");
  return `${origin}/f/${encodeURIComponent(bucket)}/${p}?${q}`;
}

export async function checkMultiLink(url: URL, secret: string, now: number):
  Promise<{ bucket: string; path: string; size: number; type: string; uploadId: string } | string> {
  const at = parseFileUrl(url);
  if (!at || !pathOk(at.path)) return "bad link";
  const q = url.searchParams;
  const exp = Number(q.get("e"));
  if (q.get("o") !== "m") return "bad link";
  if (!Number.isFinite(exp) || exp * 1000 < now) return "link expired";
  const size = q.get("n") ?? "", type = q.get("t") ?? "", uploadId = q.get("u") ?? "";
  const want = await hmac(secret, multiMessage(at.bucket, at.path, exp, size, type, uploadId));
  if (!equalStrings(want, q.get("s") ?? "") || !uploadId) return "bad link";
  return { ...at, size: Number(size), type, uploadId };
}

// ---------- the database, as the caller ----------

/** The user id in a Supabase token. Not trusted on its own: PostgREST checks the token. */
export function tokenSubject(token: string): string | null {
  try {
    const part = token.split(".")[1];
    const json = JSON.parse(atob(part.replace(/-/g, "+").replace(/_/g, "/")));
    return typeof json.sub === "string" ? json.sub : null;
  } catch {
    return null;
  }
}

function rest(env: Env, token: string, path: string, init: RequestInit = {}): Promise<Response> {
  // A new-style secret key (sb_secret_...) is not a JWT: it goes as the apikey.
  const auth: Record<string, string> = token.startsWith("sb_secret_")
    ? { apikey: token }
    : { apikey: env.SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` };
  return fetch(`${env.SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: { ...auth, "Content-Type": "application/json", ...(init.headers ?? {}) },
  });
}

/**
 * Is this the project's service key? Asked of the database itself: only the
 * service role may run file_store_copy_list (migration 20261118090000), so
 * a 200 proves it. Used by edge functions, which hold that key already.
 */
// A "yes" is remembered for 10 minutes in this Worker instance: the reception feed and other edge functions
// sign links many times an hour, and asking the database each time was ~6,400 requests a day (7 Dec 2026,
// Supabase quota). Only a yes is kept, under a hash of the token, never the token itself.
const serviceYes = new Map<string, number>();
const SERVICE_YES_MS = 10 * 60 * 1000;
/** A person's "yes, may read this file" (file_access_can_many), remembered briefly: shorter than a link lives. */
const READ_YES_MS = 3 * 60 * 1000;
const readYes = new Map<string, number>();

async function tokenHash(token: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function isServiceToken(env: Env, token: string, now = Date.now()): Promise<boolean> {
  const key = await tokenHash(token);
  const until = serviceYes.get(key);
  if (until && until > now) return true;
  const r = await rest(env, token, "rpc/file_store_copy_list", { method: "POST", body: JSON.stringify({ _bucket: "" }) });
  if (!r.ok) { serviceYes.delete(key); return false; }
  if (serviceYes.size > 50) serviceYes.clear();
  serviceYes.set(key, now + SERVICE_YES_MS);
  return true;
}

// ---------- HTTP ----------

function originAllowed(origin: string, env: Env): boolean {
  if (env.ALLOWED_ORIGINS.split(",").map((s) => s.trim()).includes(origin)) return true;
  try {
    const u = new URL(origin);
    return u.protocol === "https:" && !!env.ALLOWED_ORIGIN_SUFFIX && u.hostname.endsWith(env.ALLOWED_ORIGIN_SUFFIX);
  } catch {
    return false;
  }
}

function cors(req: Request, env: Env): Record<string, string> {
  const origin = req.headers.get("Origin");
  if (!origin || !originAllowed(origin, env)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, PUT, POST, OPTIONS",
    "Access-Control-Allow-Headers": "authorization, content-type, range",
    "Access-Control-Expose-Headers": "content-length, content-range, accept-ranges, etag",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

const json = (body: unknown, status: number, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...extra } });

const keyOf = (bucket: string, path: string) => `${bucket}/${path}`;
const hexOf = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");

/**
 * Add the file's database row as the caller (its insert policy is the permission check). null when it may go on.
 * A row already there with no file behind it, the caller's own at the same size and type (an upload that died
 * after the row was added), may go on too; anything else is refused.
 */
async function addRow(env: Env, token: string, bucket: string, path: string, size: number, mime: string, h: Record<string, string>): Promise<Response | null> {
  const owner = tokenSubject(token);
  if (!owner) return json({ error: "Sign in again" }, 401, h);
  const r = await rest(env, token, "file_objects", {
    method: "POST", headers: { Prefer: "return=minimal" },
    body: JSON.stringify({ bucket_id: bucket, path, owner, size_bytes: size, mime_type: mime }),
  });
  if (r.status === 409) {
    // The row is there. Usually so is the file, and nothing may overwrite it. But when the PUT that
    // followed the row died (school Wi-Fi mid-upload: the recorder's normal bad day), the row stands
    // with no object behind it, and every retry would get this 409 for ever (the chunk could never
    // be uploaded, the caller cannot delete the row). So: if R2 has NO object at that key, and the
    // caller can read the row and it is THEIR row at the SAME size and type, sign the PUT once more.
    // handlePut still refuses to overwrite an object that exists; anyone else still gets 409.
    if (!(await env.FILES.head(keyOf(bucket, path)))) {
      const row = await ownRow(env, token, bucket, path);
      if (row && row.owner === owner && Number(row.size_bytes) === size && row.mime_type === mime) return null;
      // No file behind the row, and it is not this caller's own unfinished upload. Never say "already
      // there" here: callers read those words as "done" and go on as if the file were stored, so a
      // later reader finds no file (Venus 7 Dec 2026, mics 2 and 3: "HTTP 404: No such file").
      return json({ error: "An unfinished upload by someone else holds that name, and its file is missing", code: "row_without_file" }, 409, h);
    }
    return json({ error: "A file with that name is already there" }, 409, h);
  }
  if (r.status === 401) return json({ error: "Sign in again" }, 401, h);
  if (r.status === 403) return json({ error: "Not allowed to upload there" }, 403, h);
  if (!r.ok) {
    const msg = await r.json().then((j: any) => j?.message).catch(() => null);
    return json({ error: typeof msg === "string" ? msg : "Could not record the file" }, 400, h);
  }
  return null;
}

async function ownRow(env: Env, token: string, bucket: string, path: string): Promise<any | null> {
  const q = await rest(env, token,
    `file_objects?bucket_id=eq.${encodeURIComponent(bucket)}&path=eq.${encodeURIComponent(path)}&select=owner,size_bytes,mime_type`,
    { method: "GET" });
  const rows = q.ok ? await q.json().catch(() => []) as any[] : [];
  return Array.isArray(rows) && rows.length === 1 ? rows[0] : null;
}

const mimeOf = (type: unknown) =>
  typeof type === "string" && type.length <= 255 && /^[\w.+-]+\/[\w.+-]+$/.test(type) ? type : "application/octet-stream";

/**
 * How a stored file is handed back to a browser (security review, 12 Dec 2026).
 *
 * The type a file is served with is the one its uploader named when signing the upload, and the /hec-files address on
 * the school site (functions/hec-files) hands these answers back on the app's own address. A parent's or a child's
 * upload named text/html (or SVG, or XML) would then open as a page of the app itself, where its script reads the
 * signed-in teacher's or admin's session. So only types a browser shows without running anything are served as they
 * are: pictures (not SVG), sound, video, PDF, plain text and JSON. Everything else is served as a download
 * (application/octet-stream, Content-Disposition: attachment), under its own name. And every answer but a PDF's carries
 * a sandbox policy, so even a file a browser does open runs no script and is not the app's origin. A PDF is left
 * without it because the browsers' PDF viewers refuse to draw in a sandboxed page; they run no script of the page.
 */
const INLINE_TYPES = /^(?:image\/(?:jpeg|png|gif|webp|avif|heic|heif|bmp)|audio\/[\w.+-]+|video\/[\w.+-]+|application\/pdf|text\/plain|application\/json)$/;
// The sandbox alone: it stops scripts and takes away the origin, and still lets a browser show a picture or play a video.
export const FILE_SANDBOX = "sandbox";

export function servedAs(stored: string | null | undefined, path: string):
  { type: string; disposition: string | null; sandbox: boolean } {
  const type = String(stored ?? "").split(";")[0].trim().toLowerCase();
  if (INLINE_TYPES.test(type)) return { type, disposition: null, sandbox: type !== "application/pdf" };
  const name = path.split("/").pop() || "file";
  // RFC 6266: an ASCII fallback (quotes and anything outside printable ASCII replaced) and the real name, encoded.
  const ascii = name.replace(/[^\x20-\x7e]|["\\]/g, "_");
  return {
    type: "application/octet-stream",
    disposition: `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`,
    sandbox: true,
  };
}

async function handleSign(req: Request, env: Env, now: number, h: Record<string, string>): Promise<Response> {
  const origin = new URL(req.url).origin;
  const serverKey = req.headers.get("x-hec-server-key");
  let asServer = !!env.SERVER_KEY && !!serverKey && equalStrings(serverKey, env.SERVER_KEY);
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!asServer && !token) return json({ error: "Sign in first" }, 401, h);
  if (!asServer && req.headers.get("x-hec-as") === "service") {
    if (!(await isServiceToken(env, token, now))) return json({ error: "Not the service key" }, 401, h);
    asServer = true;
  }

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "Body must be JSON" }, 400, h); }
  const bucket = body?.bucket;
  const served = env.R2_BUCKETS.split(",").map((s) => s.trim()).filter(Boolean);
  if (typeof bucket !== "string" || !served.includes(bucket)) return json({ error: "Bucket not served here" }, 400, h);

  if (body.op === "read") {
    const paths: unknown[] = Array.isArray(body.paths) ? body.paths : body.path ? [body.path] : [];
    const wanted = [...new Set(paths.filter(pathOk))];
    if (wanted.length === 0) return json({ error: "No valid paths" }, 400, h);
    if (wanted.length > MAX_PATHS) return json({ error: `At most ${MAX_PATHS} paths` }, 400, h);
    let allowed: string[] = wanted;
    if (!asServer) {
      // 11 Dec 2026: this check was the busiest request on the database (6,033 a day): the same person asks for the
      // same files again within minutes (pages re-render, links last 5 minutes). A yes is remembered for READ_YES_MS
      // in this Worker; a no, or anything unknown, is always asked again.
      const who = await tokenHash(token);
      const known = wanted.filter((p) => (readYes.get(`${who}|${bucket}|${p}`) ?? 0) > now);
      const ask = wanted.filter((p) => !known.includes(p));
      let fresh: string[] = [];
      if (ask.length > 0) {
        const r = await rest(env, token, "rpc/file_access_can_many", {
          method: "POST", body: JSON.stringify({ _bucket: bucket, _paths: ask, _op: "read" }),
        });
        if (r.status === 401) return json({ error: "Sign in again" }, 401, h);
        if (!r.ok) return json({ error: "Could not check access" }, 502, h);
        fresh = (await r.json() as unknown[]).filter((p): p is string => typeof p === "string" && ask.includes(p));
        if (readYes.size > 5000) readYes.clear();
        for (const p of fresh) readYes.set(`${who}|${bucket}|${p}`, now + READ_YES_MS);
      }
      allowed = wanted.filter((p) => known.includes(p) || fresh.includes(p));
    }
    // Only a server caller may ask for a longer link (`ttl`, seconds); a person's link is always 5 minutes.
    const ttl = asServer && Number.isInteger(body.ttl)
      ? Math.min(Math.max(body.ttl, READ_SECONDS), MAX_SERVER_READ_SECONDS) : undefined;
    const urls: Record<string, string> = {};
    for (const p of allowed) urls[p] = await signLink(origin, env.LINK_SECRET, "r", bucket, p, now, "", "", ttl);
    return json({ urls }, 200, h);
  }

  if (body.op === "write") {
    const { path, size, type } = body;
    if (!pathOk(path)) return json({ error: "Bad path" }, 400, h);
    if (!Number.isInteger(size) || size < 0 || size > MAX_UPLOAD_BYTES) {
      return json({ error: `File must be at most ${MAX_UPLOAD_BYTES / 1048576} MB` }, 413, h);
    }
    const mime = mimeOf(type);
    if (!asServer) {
      const refused = await addRow(env, token, bucket, path, size, mime, h);
      if (refused) return refused;
    }
    return json({ url: await signLink(origin, env.LINK_SECRET, "w", bucket, path, now, String(size), mime) }, 200, h);
  }

  if (body.op === "mpu-create" || body.op === "mpu-resume") {
    const { path } = body;
    if (!MULTIPART_BUCKETS.has(bucket)) return json({ error: "This bucket takes files in one piece" }, 400, h);
    if (!pathOk(path)) return json({ error: "Bad path" }, 400, h);
    if (await env.FILES.head(keyOf(bucket, path))) return json({ error: "A file with that name is already there" }, 409, h);
    if (body.op === "mpu-resume") {
      // The same upload after a reload: only the person whose row it is, while the file is not complete.
      const uploadId = body.uploadId;
      if (typeof uploadId !== "string" || !uploadId || uploadId.length > 1024) return json({ error: "Bad upload id" }, 400, h);
      let size: number, mime: string;
      if (asServer) {
        if (!Number.isInteger(body.size) || body.size <= 0) return json({ error: "Give the size" }, 400, h);
        size = body.size; mime = mimeOf(body.type);
      } else {
        const row = await ownRow(env, token, bucket, path);
        if (!row || row.owner !== tokenSubject(token)) return json({ error: "Not your upload" }, 403, h);
        size = Number(row.size_bytes); mime = row.mime_type;
      }
      return json({ uploadId, partBytes: PART_BYTES, url: await signMultiLink(origin, env.LINK_SECRET, bucket, path, now, String(size), mime, uploadId) }, 200, h);
    }
    const { size } = body;
    if (!Number.isInteger(size) || size <= 0 || size > MAX_MULTIPART_BYTES) {
      return json({ error: `File must be at most ${MAX_MULTIPART_BYTES / 1073741824} GB` }, 413, h);
    }
    const mime = mimeOf(body.type);
    if (!asServer) {
      const refused = await addRow(env, token, bucket, path, size, mime, h);
      if (refused) return refused;
    }
    const mpu = await env.FILES.createMultipartUpload(keyOf(bucket, path), { httpMetadata: { contentType: mime } });
    return json({
      uploadId: mpu.uploadId, partBytes: PART_BYTES,
      url: await signMultiLink(origin, env.LINK_SECRET, bucket, path, now, String(size), mime, mpu.uploadId),
    }, 200, h);
  }

  if (body.op === "s3-keys") {
    // Keys for rclone to send ONE file of a multipart bucket straight to R2 (S3 API), with its own retries.
    const { path, size } = body;
    if (!MULTIPART_BUCKETS.has(bucket)) return json({ error: "This bucket takes files in one piece" }, 400, h);
    if (!pathOk(path)) return json({ error: "Bad path" }, 400, h);
    if (!Number.isInteger(size) || size <= 0 || size > MAX_MULTIPART_BYTES) {
      return json({ error: `File must be at most ${MAX_MULTIPART_BYTES / 1073741824} GB` }, 413, h);
    }
    if (!env.R2_PARENT_TOKEN || !env.R2_PARENT_KEY_ID || !env.CF_ACCOUNT_ID || !env.R2_S3_BUCKET) {
      return json({ error: "Direct upload not set up" }, 501, h);
    }
    const key = keyOf(bucket, path);
    const there = await env.FILES.head(key);
    if (there) {
      // Already up (a finished earlier run): say so to its owner, so the app skips it. Anyone else: 409.
      if (!asServer) {
        const row = await ownRow(env, token, bucket, path);
        if (!row || row.owner !== tokenSubject(token)) return json({ error: "A file with that name is already there" }, 409, h);
      }
      return json({ there: true, size: there.size }, 200, h);
    }
    if (!asServer) {
      const refused = await addRow(env, token, bucket, path, size, "audio/wav", h);
      if (refused) return refused;
    }
    const got = await s3Keys(env, key, now);
    if (!got.ok) {
      console.error(`s3-keys refused: ${got.reason}`);
      return json({ error: "Could not get upload keys", reason: got.reason }, 502, h);
    }
    const res = got.keys;
    return json({
      endpoint: `https://${env.CF_ACCOUNT_ID}.r2.cloudflarestorage.com`, bucket: env.R2_S3_BUCKET, key,
      accessKeyId: res.accessKeyId, secretAccessKey: res.secretAccessKey, sessionToken: res.sessionToken,
      expiresAt: now + S3_KEY_SECONDS * 1000, via: got.via,
    }, 200, h);
  }

  if (body.op === "delete") {
    const { path } = body;
    if (!pathOk(path)) return json({ error: "Bad path" }, 400, h);
    if (!asServer) {
      const r = await rest(env, token,
        `file_objects?bucket_id=eq.${encodeURIComponent(bucket)}&path=eq.${encodeURIComponent(path)}`,
        { method: "DELETE", headers: { Prefer: "return=representation" } });
      if (r.status === 401) return json({ error: "Sign in again" }, 401, h);
      if (!r.ok) return json({ error: "Could not delete" }, 502, h);
      const rows = await r.json() as unknown[];
      if (rows.length === 0) return json({ error: "Not allowed, or no such file" }, 403, h);
    }
    await env.FILES.delete(keyOf(bucket, path));
    return json({ deleted: true }, 200, h);
  }

  return json({ error: "op must be read, write, delete, mpu-create, mpu-resume or s3-keys" }, 400, h);
}

async function handleGet(req: Request, env: Env, url: URL, now: number, h: Record<string, string>): Promise<Response> {
  const link = await checkLink(url, env.LINK_SECRET, "r", now);
  if (typeof link === "string") return json({ error: link }, 403, h);
  const obj = await env.FILES.get(keyOf(link.bucket, link.path), { range: req.headers });
  if (!obj) return json({ error: "No such file" }, 404, h);
  const headers = new Headers(h);
  obj.writeHttpMetadata(headers);
  // Never the uploader's word for how to open it: see servedAs.
  const served = servedAs(headers.get("Content-Type"), link.path);
  headers.set("Content-Type", served.type);
  headers.delete("Content-Disposition");
  if (served.disposition) headers.set("Content-Disposition", served.disposition);
  if (served.sandbox) headers.set("Content-Security-Policy", FILE_SANDBOX);
  headers.set("ETag", obj.httpEtag);
  headers.set("Accept-Ranges", "bytes");
  headers.set("Cache-Control", "private, max-age=300");
  headers.set("X-Content-Type-Options", "nosniff");
  const range = (obj as R2ObjectBody & { range?: { offset?: number; length?: number; suffix?: number } }).range;
  if (req.headers.has("Range") && range) {
    const start = range.suffix !== undefined ? obj.size - range.suffix : range.offset ?? 0;
    const length = range.suffix !== undefined ? range.suffix : range.length ?? obj.size - start;
    headers.set("Content-Range", `bytes ${start}-${start + length - 1}/${obj.size}`);
    headers.set("Content-Length", String(length));
    return new Response(obj.body, { status: 206, headers });
  }
  headers.set("Content-Length", String(obj.size));
  return new Response(obj.body, { status: 200, headers });
}

/**
 * How this upload reached Cloudflare (5 Dec 2026: the school's Lark uploads crawled at 0.2 Mbit/s on a line that
 * tests at 120): the protocol the browser used ("HTTP/3" is QUIC over UDP, which some networks throttle) and the
 * Cloudflare site that took it. Shown beside the upload speed on the Lark panel; nothing about the person.
 */
function via(req: Request): { proto: string | null; colo: string | null } {
  // Through the site's /hec-files address (functions/hec-files) the Worker only sees the site's function: it says
  // how the browser reached Cloudflare in x-hec-edge. Only shown to the teacher, never trusted for anything.
  const said = (req.headers.get("x-hec-edge") ?? "").match(/^([\w/. -]{1,20});([A-Z]{3})$/);
  if (said) return { proto: said[1], colo: said[2] };
  const cf = (req as unknown as { cf?: { httpProtocol?: unknown; colo?: unknown } }).cf;
  return { proto: typeof cf?.httpProtocol === "string" ? cf.httpProtocol : null, colo: typeof cf?.colo === "string" ? cf.colo : null };
}

async function handlePut(req: Request, env: Env, url: URL, now: number, h: Record<string, string>): Promise<Response> {
  const link = await checkLink(url, env.LINK_SECRET, "w", now);
  if (typeof link === "string") return json({ error: link }, 403, h);
  const size = Number(link.size);
  if (req.headers.get("Content-Length") !== link.size) {
    return json({ error: `Send exactly ${size} bytes with a Content-Length` }, 400, h);
  }
  if (!req.body) return json({ error: "No file" }, 400, h);
  const key = keyOf(link.bucket, link.path);
  if (await env.FILES.head(key)) return json({ error: "A file with that name is already there" }, 409, h);
  // 5 Dec 2026: `sha256=<64 hex>` on the link (not signed: it only makes R2 stricter). R2 checks the bytes it
  // received against it and refuses the upload when they differ, so the caller need not download the file again to
  // compare (the recorder's and the Lark import's read-back: half of the after-class traffic). The answer carries
  // the checksum R2 holds, so a caller knows this Worker version checked it; an older one answers without it.
  const want = (url.searchParams.get("sha256") ?? "").toLowerCase();
  const sha256 = /^[0-9a-f]{64}$/.test(want) ? want : null;
  let put: R2Object | null;
  try {
    put = await env.FILES.put(key, req.body, { httpMetadata: { contentType: link.type }, ...(sha256 ? { sha256 } : {}) });
  } catch (e) {
    await env.FILES.delete(key).catch(() => {});
    if (sha256) return json({ error: "The file did not arrive intact (checksum differs); try again" }, 400, h);
    throw e;
  }
  if (!put || put.size !== size) {
    await env.FILES.delete(key);
    return json({ error: "The upload was cut short; try again" }, 400, h);
  }
  const held = sha256 && put.checksums?.sha256 ? hexOf(put.checksums.sha256) : null;
  return json(held ? { stored: true, size: put.size, sha256: held, via: via(req) } : { stored: true, size: put.size, via: via(req) }, 200, h);
}

/** One part of a multipart upload: exactly PART_BYTES, or what is left for the last part. */
async function handlePart(req: Request, env: Env, url: URL, now: number, h: Record<string, string>): Promise<Response> {
  const link = await checkMultiLink(url, env.LINK_SECRET, now);
  if (typeof link === "string") return json({ error: link }, 403, h);
  const n = Number(url.searchParams.get("part"));
  const parts = Math.ceil(link.size / PART_BYTES);
  if (!Number.isInteger(n) || n < 1 || n > parts) return json({ error: `part must be 1 to ${parts}` }, 400, h);
  const want = n < parts ? PART_BYTES : link.size - PART_BYTES * (parts - 1);
  if (req.headers.get("Content-Length") !== String(want)) {
    return json({ error: `Send exactly ${want} bytes for part ${n} with a Content-Length` }, 400, h);
  }
  if (!req.body) return json({ error: "No bytes" }, 400, h);
  const up = env.FILES.resumeMultipartUpload(keyOf(link.bucket, link.path), link.uploadId);
  const done = await up.uploadPart(n, req.body);
  return json({ part: done.partNumber, etag: done.etag, via: via(req) }, 200, h);
}

/** Every part is up: R2 joins them; the file must come out at the size the link names. */
async function handleComplete(req: Request, env: Env, url: URL, now: number, h: Record<string, string>): Promise<Response> {
  const link = await checkMultiLink(url, env.LINK_SECRET, now);
  if (typeof link === "string") return json({ error: link }, 403, h);
  const key = keyOf(link.bucket, link.path);
  const there = await env.FILES.head(key);
  // Already joined (the answer to an earlier try was lost on the way): fine when it is the right size.
  if (there) return there.size === link.size ? json({ stored: true, size: there.size }, 200, h) : json({ error: "A different file is there" }, 409, h);
  let body: any;
  try { body = await req.json(); } catch { return json({ error: "Body must be JSON" }, 400, h); }
  const expected = Math.ceil(link.size / PART_BYTES);
  const parts = Array.isArray(body?.parts) ? body.parts : [];
  const clean = parts
    .filter((p: any) => Number.isInteger(p?.partNumber) && typeof p?.etag === "string")
    .map((p: any) => ({ partNumber: p.partNumber, etag: p.etag }))
    .sort((a: any, b: any) => a.partNumber - b.partNumber);
  if (clean.length !== expected || clean.some((p: any, i: number) => p.partNumber !== i + 1)) {
    return json({ error: `Send all ${expected} parts` }, 400, h);
  }
  const up = env.FILES.resumeMultipartUpload(key, link.uploadId);
  const obj = await up.complete(clean);
  if (obj.size !== link.size) {
    await env.FILES.delete(key);
    return json({ error: "The parts did not add up to the file; send it again" }, 400, h);
  }
  return json({ stored: true, size: obj.size }, 200, h);
}

type S3KeySet = { accessKeyId: string; secretAccessKey: string; sessionToken: string };

/** Cloudflare's own words when it refuses keys (its errors[]), else the HTTP status. */
function cfReason(r: Response | null, k: any): string {
  if (!r) return "Cloudflare's key service did not answer";
  const e = Array.isArray(k?.errors) ? k.errors.map((x: any) => [x?.code, x?.message].filter(Boolean).join(" ")).filter(Boolean).join("; ") : "";
  return e ? `Cloudflare said: ${e} (HTTP ${r.status})` : `Cloudflare answered HTTP ${r.status}`;
}

/**
 * Keys for ONE object of R2_S3_BUCKET, read-write, S3_KEY_SECONDS. First Cloudflare's Temporary Credentials API.
 * If Cloudflare refuses (SKY 1, 8 Dec 2026, the first real lesson: "Could not get upload keys"), the same keys are
 * made here instead, the documented local way (developers.cloudflare.com/r2/examples/authenticate-r2-temp-credentials):
 * an HS256 JWT signed with the parent token's Secret Access Key, which is the SHA-256 of the token value (or the
 * value itself, when the Secret Access Key was what got pasted into R2_PARENT_TOKEN). R2 checks those keys when
 * rclone uses them; if it refuses them too, the page sends the file its own way.
 */
export async function s3Keys(env: Env, key: string, now: number, ttl = S3_KEY_SECONDS):
  Promise<{ ok: true; keys: S3KeySet; via: "cloudflare" | "local"; refused?: string } | { ok: false; reason: string }> {
  const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${env.CF_ACCOUNT_ID}/r2/temp-access-credentials`, {
    method: "POST",
    headers: { Authorization: `Bearer ${(env.R2_PARENT_TOKEN ?? "").trim()}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      bucket: env.R2_S3_BUCKET, parentAccessKeyId: (env.R2_PARENT_KEY_ID ?? "").trim(),
      permission: "object-read-write", ttlSeconds: ttl, objects: [key],
    }),
  }).catch(() => null);
  const k: any = r ? await r.json().catch(() => null) : null;
  const res = k?.result;
  if (r?.ok && k?.success && res?.accessKeyId && res?.secretAccessKey && res?.sessionToken) {
    return { ok: true, keys: { accessKeyId: res.accessKeyId, secretAccessKey: res.secretAccessKey, sessionToken: res.sessionToken }, via: "cloudflare" };
  }
  const refused = cfReason(r, k);
  try {
    return { ok: true, keys: await localS3Keys(env, key, now, ttl), via: "local", refused };
  } catch (e) {
    return { ok: false, reason: `${refused}; made here instead: ${(e as Error)?.message ?? e}` };
  }
}

const hex = (b: ArrayBuffer) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, "0")).join("");
const b64urlText = (t: string) => b64url(new TextEncoder().encode(t).buffer as ArrayBuffer);

export async function localS3Keys(env: Env, key: string, now: number, ttl = S3_KEY_SECONDS): Promise<S3KeySet> {
  const token = (env.R2_PARENT_TOKEN ?? "").trim(), keyId = (env.R2_PARENT_KEY_ID ?? "").trim();
  if (!token || !keyId || !env.CF_ACCOUNT_ID || !env.R2_S3_BUCKET) throw new Error("not set up");
  const enc = new TextEncoder();
  const secret = /^[0-9a-f]{64}$/i.test(token) ? token.toLowerCase() : hex(await crypto.subtle.digest("SHA-256", enc.encode(token)));
  const iat = Math.floor(now / 1000);
  const claims = {
    bucket: env.R2_S3_BUCKET, scope: "object-read-write", paths: { prefixPaths: [], objectPaths: [key] },
    sub: env.CF_ACCOUNT_ID, iss: keyId, aud: `${env.CF_ACCOUNT_ID}.r2.cloudflarestorage.com`, iat, exp: iat + ttl,
  };
  const body = `${b64urlText(JSON.stringify({ alg: "HS256", typ: "JWT" }))}.${b64urlText(JSON.stringify(claims))}`;
  const hk = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const jwt = `${body}.${b64url(await crypto.subtle.sign("HMAC", hk, enc.encode(body)))}`;
  return { accessKeyId: keyId, secretAccessKey: hex(await crypto.subtle.digest("SHA-256", enc.encode(jwt))), sessionToken: btoa(`jwt/${jwt}`) };
}

/**
 * /healthz?keys=1, for Admin > Fix it (8 Dec 2026): can the Worker get keys for the fast Lark upload? Asks
 * Cloudflare for 15-minute keys to a name no file uses and gives back only the outcome, never the keys.
 */
export async function keysCheck(env: Env, now: number) {
  if (!env.R2_PARENT_TOKEN || !env.R2_PARENT_KEY_ID || !env.CF_ACCOUNT_ID || !env.R2_S3_BUCKET) return { state: "not_set_up" as const };
  const key = "lark-raw/_fix-it-check";
  const got = await s3Keys(env, key, now, 900);
  if (!got.ok) return { state: "refused" as const, reason: got.reason };
  // Do the keys open storage? A HEAD on the unused name, signed with them: 404 = let in (no such file), 403 = refused.
  const r = await fetch(...(await signS3(env, got.keys, "HEAD", key, now))).catch(() => null);
  const r2 = !r ? "storage did not answer" : r.status === 404 || r.ok ? null : `storage answered HTTP ${r.status}`;
  if (got.via === "cloudflare") return r2 ? { state: "refused" as const, reason: `Cloudflare's keys: ${r2}` } : { state: "ok" as const };
  return r2 ? { state: "refused" as const, reason: `${got.refused}; keys made here: ${r2}` } : { state: "local" as const, reason: got.refused };
}

const KEYS_CHECK_MS = 60_000;
let keysChecked: { set: string; at: number; said: ReturnType<typeof keysCheck> } | null = null;
/** keysCheck's answer, asked at most once a minute by each running copy, failures too: the address is open to all. */
function keysCheckOnceAMinute(env: Env, now: number) {
  const set = [env.R2_PARENT_TOKEN, env.R2_PARENT_KEY_ID, env.CF_ACCOUNT_ID, env.R2_S3_BUCKET].join("|");
  if (!keysChecked || keysChecked.set !== set || now - keysChecked.at >= KEYS_CHECK_MS || now < keysChecked.at) {
    const said = keysCheck(env, now).catch(() => ({ state: "refused" as const, reason: "The check did not finish" }));
    keysChecked = { set, at: now, said: said as ReturnType<typeof keysCheck> };
  }
  return keysChecked.said;
}

const sha256hex = async (t: string | Uint8Array) =>
  hex(await crypto.subtle.digest("SHA-256", typeof t === "string" ? new TextEncoder().encode(t) : t));
async function hmacRaw(key: ArrayBuffer | Uint8Array, msg: string): Promise<ArrayBuffer> {
  const k = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return crypto.subtle.sign("HMAC", k, new TextEncoder().encode(msg));
}

/** AWS Signature V4 headers for one S3 request (no query string). Exported for the test against AWS's own example. */
export async function sigV4(o: {
  method: string; host: string; path: string; headers: Record<string, string>; payloadHash: string;
  accessKeyId: string; secretAccessKey: string; region: string; amzDate: string;
}): Promise<string> {
  const day = o.amzDate.slice(0, 8);
  const names = Object.keys(o.headers).map((n) => n.toLowerCase()).sort();
  const lower: Record<string, string> = {};
  for (const [n, v] of Object.entries(o.headers)) lower[n.toLowerCase()] = String(v).trim();
  const canonical = [o.method, o.path, "", ...names.map((n) => `${n}:${lower[n]}`), "", names.join(";"), o.payloadHash].join("\n");
  const scope = `${day}/${o.region}/s3/aws4_request`;
  const toSign = ["AWS4-HMAC-SHA256", o.amzDate, scope, await sha256hex(canonical)].join("\n");
  let k = await hmacRaw(new TextEncoder().encode(`AWS4${o.secretAccessKey}`), day);
  for (const part of [o.region, "s3", "aws4_request"]) k = await hmacRaw(k, part);
  const sig = hex(await hmacRaw(k, toSign));
  return `AWS4-HMAC-SHA256 Credential=${o.accessKeyId}/${scope}, SignedHeaders=${names.join(";")}, Signature=${sig}`;
}

async function signS3(env: Env, keys: S3KeySet, method: string, key: string, now: number): Promise<[string, RequestInit]> {
  const host = `${env.CF_ACCOUNT_ID}.r2.cloudflarestorage.com`;
  const path = `/${env.R2_S3_BUCKET}/${key.split("/").map(encodeURIComponent).join("/")}`;
  const amzDate = new Date(now).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const payloadHash = "UNSIGNED-PAYLOAD";
  const headers: Record<string, string> = { host, "x-amz-content-sha256": payloadHash, "x-amz-date": amzDate, "x-amz-security-token": keys.sessionToken };
  const auth = await sigV4({ method, host, path, headers, payloadHash, accessKeyId: keys.accessKeyId, secretAccessKey: keys.secretAccessKey, region: "auto", amzDate });
  const { host: _h, ...send } = headers;
  return [`https://${host}${path}`, { method, headers: { ...send, Authorization: auth } }];
}

// ---------- the nightly database backup ----------

/** daily/YYYY-MM-DD.tar.gz (a rule on the bucket deletes them after 14 days) or monthly/YYYY-MM.tar.gz (kept). */
export const BACKUP_KEY = /^(daily\/\d{4}-\d{2}-\d{2}|monthly\/\d{4}-\d{2})\.tar\.gz$/;

/**
 * hourly/YYYY-MM-DDTHH.tar.gz.age: our own server's hourly copy, encrypted before it leaves there. Sent with the
 * server key, which opens only these names: nothing unencrypted comes in this way. The newest 48 are kept.
 */
export const HOURLY_BACKUP_KEY = /^hourly\/\d{4}-\d{2}-\d{2}T\d{2}\.tar\.gz\.age$/;
export const KEEP_HOURLY = 48;

function hasServerKey(req: Request, env: Env): boolean {
  const sent = req.headers.get("x-hec-server-key");
  return !!env.SERVER_KEY && env.SERVER_KEY.length >= 32 && !!sent && equalStrings(sent, env.SERVER_KEY);
}

/** The names sort by time, so all but the last KEEP_HOURLY are the oldest. Never the one just stored. */
async function dropOldHourly(bucket: R2Bucket, justStored: string): Promise<void> {
  const names = (await bucket.list({ prefix: "hourly/", limit: 1000 })).objects.map((o) => o.key)
    .filter((k) => HOURLY_BACKUP_KEY.test(k)).sort();
  const old = names.slice(0, Math.max(0, names.length - KEEP_HOURLY)).filter((k) => k !== justStored);
  if (old.length) await bucket.delete(old);
}

/**
 * PUT /v1/backup?key=...&sha256=...: one backup file from the lesson server (scripts/lesson-monitor/backup_hook.py).
 * The database decides who may, as the caller (ops_backup_can_store: only the account the lesson server signs in
 * with). A file of the same name is replaced: the same night's copy made again is the newer one. With sha256, R2
 * refuses bytes that differ from what the server made.
 */
async function handleBackup(req: Request, env: Env, url: URL, h: Record<string, string>): Promise<Response> {
  if (!env.BACKUPS) return json({ error: "The backup bucket is not connected to this Worker" }, 501, h);
  const key = url.searchParams.get("key") ?? "";
  const hourly = HOURLY_BACKUP_KEY.test(key);
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (hourly ? !hasServerKey(req, env) : !token) return json({ error: "Sign in first" }, 401, h);
  if (!hourly && !BACKUP_KEY.test(key)) return json({ error: "Not a backup file name" }, 400, h);
  const size = Number(req.headers.get("Content-Length") ?? "");
  if (!Number.isInteger(size) || size < 1) return json({ error: "Send the file with a Content-Length" }, 400, h);
  if (size > MAX_UPLOAD_BYTES) return json({ error: "The backup is bigger than one upload may be (100 MB)" }, 413, h);
  if (!req.body) return json({ error: "No file" }, 400, h);

  if (!hourly) {
    const r = await rest(env, token, "rpc/ops_backup_can_store", { method: "POST", body: "{}" });
    if (r.status === 401) return json({ error: "Sign in again" }, 401, h);
    if (!r.ok) return json({ error: "Could not ask the database" }, r.status >= 500 ? 503 : 403, h);
    if ((await r.json().catch(() => false)) !== true) return json({ error: "Only the lesson server stores backups" }, 403, h);
  }

  const want = (url.searchParams.get("sha256") ?? "").toLowerCase();
  const sha256 = /^[0-9a-f]{64}$/.test(want) ? want : null;
  let put: R2Object | null;
  try {
    put = await env.BACKUPS.put(key, req.body, { httpMetadata: { contentType: hourly ? "application/octet-stream" : "application/gzip" }, ...(sha256 ? { sha256 } : {}) });
  } catch {
    return json({ error: sha256 ? "The file did not arrive intact (checksum differs); try again" : "Could not store it; try again" }, 400, h);
  }
  if (!put || put.size !== size) return json({ error: "The upload was cut short; try again" }, 400, h);
  if (hourly) await dropOldHourly(env.BACKUPS, key).catch(() => undefined); // the copy is safe; the next hour tries again
  return json({ stored: true, key, size: put.size, sha256: put.checksums?.sha256 ? hexOf(put.checksums.sha256) : null }, 200, h);
}

/**
 * GET /v1/backup/newest: when the newest hourly copy arrived here and how big it is, for Admin > Control center
 * (2 Jan 2027). Admins only, asked of the database as the caller. It is read from the bucket itself, so it says what
 * is really stored away from the server, not what the server believes it sent. Never a name, a link or the file.
 */
async function handleNewestBackup(req: Request, env: Env, h: Record<string, string>): Promise<Response> {
  if (!env.BACKUPS) return json({ error: "The backup bucket is not connected to this Worker" }, 501, h);
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const sub = token ? tokenSubject(token) : null;
  if (!sub) return json({ error: "Sign in first" }, 401, h);
  const r = await rest(env, token, "rpc/has_role", { method: "POST", body: JSON.stringify({ _user_id: sub, _role: "admin" }) });
  if (r.status === 401) return json({ error: "Sign in again" }, 401, h);
  if (!r.ok) return json({ error: "Could not ask the database" }, r.status >= 500 ? 503 : 403, h);
  if ((await r.json().catch(() => false)) !== true) return json({ error: "Admins only" }, 403, h);
  const newest = (await env.BACKUPS.list({ prefix: "hourly/", limit: 1000 })).objects
    .filter((o) => HOURLY_BACKUP_KEY.test(o.key)).sort((a, b) => a.uploaded.getTime() - b.uploaded.getTime()).pop();
  return json({ hourly: newest ? { at: newest.uploaded.toISOString(), bytes: newest.size } : null }, 200, { ...h, "Cache-Control": "no-store" });
}

// ---------- the stored files' backup (11 Dec 2026) ----------

/** storage/<bucket>/<path>: a Supabase Storage file's copy (edge function storage-backup). Kept; never deleted here. */
export const STORAGE_BACKUP_KEY = /^storage\/[a-z0-9][a-z0-9_-]{0,62}\/[^\x00-\x1f]{1,900}$/;

/**
 * PUT /v1/storage-backup?key=storage/<bucket>/<path>: one file from Supabase Storage, sent by the edge function
 * storage-backup with the service key (`x-hec-as: service`, confirmed by the database). The same name is replaced:
 * the file changed since its last copy.
 */
async function handleStorageBackup(req: Request, env: Env, url: URL, now: number, h: Record<string, string>): Promise<Response> {
  if (!env.BACKUPS) return json({ error: "The backup bucket is not connected to this Worker" }, 501, h);
  if (!hasServerKey(req, env)) {
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    if (!token || req.headers.get("x-hec-as") !== "service") return json({ error: "Only the service may store file backups" }, 401, h);
    if (!(await isServiceToken(env, token, now))) return json({ error: "Not the service key" }, 401, h);
  }
  const key = url.searchParams.get("key") ?? "";
  if (!STORAGE_BACKUP_KEY.test(key) || key.includes("/../") || key.endsWith("/..")) return json({ error: "Not a file backup name" }, 400, h);
  const size = Number(req.headers.get("Content-Length") ?? "");
  if (!Number.isInteger(size) || size < 0) return json({ error: "Send the file with a Content-Length" }, 400, h);
  if (size > MAX_UPLOAD_BYTES) return json({ error: "The file is bigger than one upload may be (100 MB)" }, 413, h);
  if (!req.body && size > 0) return json({ error: "No file" }, 400, h);
  let put: R2Object | null;
  try {
    put = await env.BACKUPS.put(key, req.body ?? new Uint8Array(0), { httpMetadata: { contentType: mimeOf(req.headers.get("Content-Type")) } });
  } catch {
    return json({ error: "Could not store it; try again" }, 400, h);
  }
  if (!put || put.size !== size) return json({ error: "The upload was cut short; try again" }, 400, h);
  return json({ stored: true, key, size: put.size }, 200, h);
}

async function handleStorageBackupRead(req: Request, env: Env, url: URL, h: Record<string, string>): Promise<Response> {
  if (!env.BACKUPS) return json({ error: "The backup bucket is not connected to this Worker" }, 501, h);
  if (!hasServerKey(req, env)) {
    return json({ error: "Only the server key may read file backups" }, 401, h);
  }
  const key = url.searchParams.get("key") ?? "";
  if (!STORAGE_BACKUP_KEY.test(key) || key.includes("/../") || key.endsWith("/..")) {
    return json({ error: "Not a file backup name" }, 400, h);
  }
  const obj = await env.BACKUPS.get(key);
  if (!obj) return json({ error: "No such file backup" }, 404, h);
  return new Response(obj.body, {
    status: 200,
    headers: {
      "Content-Type": obj.httpMetadata?.contentType ?? "application/octet-stream",
      "Content-Length": String(obj.size),
      "Cache-Control": "no-store",
      ...h,
    },
  });
}

export async function handle(req: Request, env: Env, now = Date.now()): Promise<Response> {
  const url = new URL(req.url);
  const h = cors(req, env);
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: h });
  if (!env.LINK_SECRET || env.LINK_SECRET.length < 32) return json({ error: "Worker not set up (LINK_SECRET)" }, 500, h);
  if (url.pathname === "/healthz") {
    if (url.searchParams.get("keys") === "1") return json({ ok: true, version: versionOf(env), keys: await keysCheckOnceAMinute(env, now) }, 200, h);
    return json({ ok: true, version: versionOf(env) }, 200, h);
  }
  if (url.pathname === "/v1/sign" && req.method === "POST") return handleSign(req, env, now, h);
  if (url.pathname === "/v1/backup" && req.method === "PUT") return handleBackup(req, env, url, h);
  if (url.pathname === "/v1/backup/newest" && req.method === "GET") return handleNewestBackup(req, env, h);
  if (url.pathname === "/v1/storage-backup" && req.method === "PUT") return handleStorageBackup(req, env, url, now, h);
  if (url.pathname === "/v1/storage-backup" && req.method === "GET") return handleStorageBackupRead(req, env, url, h);
  if (url.pathname.startsWith("/f/")) {
    if (req.method === "GET" || req.method === "HEAD") return handleGet(req, env, url, now, h);
    const multi = url.searchParams.get("o") === "m";
    if (req.method === "PUT") return multi ? handlePart(req, env, url, now, h) : handlePut(req, env, url, now, h);
    if (req.method === "POST" && multi && url.searchParams.get("complete") === "1") return handleComplete(req, env, url, now, h);
  }
  return json({ error: "Not found" }, 404, h);
}

export default { fetch: (req: Request, env: Env) => handle(req, env) };
