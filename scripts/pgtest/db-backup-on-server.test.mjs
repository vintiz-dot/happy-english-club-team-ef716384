// The nightly database backup made on the lesson server (10 Dec 2026): supabase/migrations/20261210130000_db_backup_on_server.sql
// and the hec-files Worker's PUT /v1/backup (hec-files/worker/src/index.ts).
//
// GitHub never started db-backup.yml's schedule, so the Oracle lesson server makes the copy (standby/db_backup.py) and
// its job account sends it to the private bucket hec-backups through the Worker. Holds:
//   - the migration installs on the real chain (check-in, backups table), twice;
//   - ops_backup_can_store: only the account that checks in as the lesson server, while it is an admin; nobody signed
//     out, another admin, a teacher, an account demoted from admin;
//   - ops_backup_note: only that account; writes one row marked made_by 'server'; a bad name is refused; a long reason
//     is cut to 500; admins read the rows, teachers do not; nobody writes the table directly;
//   - the Worker: stores only when the database says yes, only a backup's name, only with its size, refuses what is too
//     big, says so when the bucket is not connected, and with sha256 R2's check runs.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { handle, BACKUP_KEY } from "../../hec-files/worker/src/index.ts";

const here = dirname(fileURLToPath(import.meta.url));
const MIGS = process.argv.slice(2);
const find = (s) => MIGS.find((f) => f.includes(s));
const CHAIN = ["20260717090000", "20261111110000", "class_recorder", "lesson_monitor_pilot", "lesson_monitor_cover_earlier",
  "20261124120000_lesson_monitor_voiceprints", "recorder_delete_after_transcribed", "recorder_byte_floor_16khz",
  "recorder_import_recording", "recorder_audio_grace_3h", "recorder_audio_in_r2", "report_voice_part",
  "recorder_audio_kept_for_voice_groups", "recorder_lark_tracks", "report_mics_part", "transcribe_stopped_late",
  "lark_mics_for_late_stopped", "lesson_monitor_hold_and_start_now", "lark_raw_uploads", "ops_fix_it_uploads",
  "20261208160000_ops_server_checkin", "20261208235000_ops_backups", "20261210130000_db_backup_on_server"].map(find);
if (CHAIN.some((f) => !f)) { console.log(`usage: db-backup-on-server.test.mjs <its ${CHAIN.length} migrations>`); console.log("0 passed, 1 failed"); process.exit(1); }
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const canon = (v) => JSON.stringify(v, (_, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
const eq = (n, got, want) => ok(n, canon(got) === canon(want), canon(got) === canon(want) ? "" : `got ${canon(got)}, want ${canon(want)}`);
const refused = (n, msg, re) => ok(n, msg !== null && re.test(msg), msg === null ? "it was allowed" : msg);

const sibling = readFileSync(resolve(here, "recorder-audio-in-r2.test.mjs"), "utf8");
const cut = (name) => { const a = sibling.indexOf(`const ${name} = \``) + `const ${name} = \``.length; return sibling.slice(a, sibling.indexOf("\n`;", a)); };
const PRELUDE = cut("PRELUDE"), FILE_OBJECTS = cut("FILE_OBJECTS");
if (!PRELUDE.includes("CREATE ROLE") || !FILE_OBJECTS.includes("file_objects")) { console.log("could not read the prelude of recorder-audio-in-r2.test.mjs"); console.log("0 passed, 1 failed"); process.exit(1); }

const MINE_AT = CHAIN.length - 1;
const db = new PGlite();
await db.exec(PRELUDE);
await db.exec(FILE_OBJECTS);
for (const f of CHAIN.slice(0, 2)) await db.exec(readFileSync(f, "utf8"));
await db.exec(`GRANT EXECUTE ON FUNCTION public.is_teacher_of_class(uuid, uuid) TO authenticated`);
for (const [i, f] of CHAIN.entries()) if (i >= 2 && i < MINE_AT) await db.exec(readFileSync(f, "utf8"));
const MINE = readFileSync(CHAIN[MINE_AT], "utf8");

console.log("=== install ===");
await db.exec(MINE);
{
  let again = null;
  try { await db.exec(MINE); } catch (e) { again = e.message; }
  ok("installs on the real chain, and a second time", again === null, again ?? "");
}

const q = async (s, p) => (await db.query(s, p)).rows;
async function as(uid, fn, role = "authenticated") {
  await db.exec("BEGIN");
  await db.query(`SELECT set_config('test.uid', $1, true)`, [uid ?? ""]);
  if (role) await db.exec(`SET LOCAL ROLE ${role}`);
  try { const out = await fn(); await db.exec("COMMIT"); return out; } catch (e) { await db.exec("ROLLBACK"); throw e; }
}
const tryAs = async (uid, s, p, role) => { try { await as(uid, () => db.query(s, p), role); return null; } catch (e) { return e.message; } };
const callAs = async (uid, s, p, role) => (await as(uid, () => db.query(s, p), role)).rows[0];
const rowsAs = async (uid, s, p, role) => (await as(uid, () => db.query(s, p), role)).rows;

const U = (n) => `${String(n).repeat(8)}-0000-4000-8000-000000000000`;
const ADMIN = U(1), SERVER = U(5), TEACHER = U(3);
await q(`INSERT INTO public.user_roles VALUES ($1,'admin'),($2,'admin'),($3,'teacher')`, [ADMIN, SERVER, TEACHER]);
const CAN = `SELECT public.ops_backup_can_store() AS yes`;
const can = async (uid, role) => (await callAs(uid, CAN, [], role)).yes;
const NOTE = `SELECT public.ops_backup_note($1, $2, $3, $4) AS id`;

console.log("=== who may store a backup ===");
eq("before the server ever checked in: nobody", await can(SERVER), false);
await callAs(SERVER, `SELECT public.ops_server_checkin('lesson-monitor', 'v1', now(), 'idle', '{}'::jsonb)`);
eq("the lesson server's account: yes", await can(SERVER), true);
eq("another admin: no", await can(ADMIN), false);
eq("a teacher: no", await can(TEACHER), false);
eq("signed out (no user): no", await can(null), false);
refused("the public key cannot even ask", await tryAs(null, CAN, [], "anon"), /permission denied/);

console.log("=== writing the night down ===");
{
  const id = (await callAs(SERVER, NOTE, [true, 20614668, "daily/2026-12-11.tar.gz", null])).id;
  const row = (await q(`SELECT ok, bytes::bigint AS bytes, object_key, error, run_url, made_by FROM public.ops_backups WHERE id = $1`, [id]))[0];
  eq("a good night: one row, made by the server", { ...row, bytes: Number(row.bytes) },
    { ok: true, bytes: 20614668, object_key: "daily/2026-12-11.tar.gz", error: null, run_url: null, made_by: "server" });
  const bad = (await callAs(SERVER, NOTE, [false, null, null, "x".repeat(900)])).id;
  const b = (await q(`SELECT ok, length(error) AS n, made_by FROM public.ops_backups WHERE id = $1`, [bad]))[0];
  eq("a failed night: the reason, cut to 500", b, { ok: false, n: 500, made_by: "server" });
  refused("another admin cannot write one", await tryAs(ADMIN, NOTE, [true, 1, "daily/2026-12-11.tar.gz", null]), /only the lesson server/);
  refused("a teacher cannot", await tryAs(TEACHER, NOTE, [true, 1, "daily/2026-12-11.tar.gz", null]), /only the lesson server/);
  refused("not a backup's name", await tryAs(SERVER, NOTE, [true, 1, "../etc/passwd", null]), /not a backup file name/);
  refused("ok or not must be said", await tryAs(SERVER, NOTE, [null, 1, null, null]), /ok or not/);
  refused("nobody writes the table directly", await tryAs(SERVER, `INSERT INTO public.ops_backups (ok) VALUES (true)`), /permission denied|row-level security/);
  eq("admins read the rows (Fix it)", (await rowsAs(ADMIN, `SELECT made_by FROM public.ops_backups ORDER BY id`)).map((r) => r.made_by), ["server", "server"]);
  eq("teachers read none", (await rowsAs(TEACHER, `SELECT 1 FROM public.ops_backups`)).length, 0);
  refused("the made_by check holds", await tryAs(null, `INSERT INTO public.ops_backups (ok, made_by) VALUES (true, 'someone')`, [], null), /ops_backups_made_by_check/);
}

console.log("=== an account no longer admin ===");
await q(`DELETE FROM public.user_roles WHERE user_id = $1`, [SERVER]);
eq("the server's account demoted: no", await can(SERVER), false);
await q(`INSERT INTO public.user_roles VALUES ($1,'admin')`, [SERVER]);

console.log("=== the Worker's PUT /v1/backup ===");
const sub = (token) => JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString()).sub;
const tokenFor = (id) => `h.${Buffer.from(JSON.stringify({ sub: id })).toString("base64url")}.s`;
const stored = new Map();
const BACKUPS = {
  async put(k, body, o) {
    const b = new Uint8Array(await new Response(body).arrayBuffer());
    if (o.sha256) {
      const got = Buffer.from(await crypto.subtle.digest("SHA-256", b)).toString("hex");
      if (got !== o.sha256) throw new Error("The SHA-256 you specified did not match what we received");
    }
    stored.set(k, { b, t: o.httpMetadata.contentType });
    return { size: b.length, checksums: o.sha256 ? { sha256: new Uint8Array(Buffer.from(o.sha256, "hex")).buffer } : {} };
  },
};
let dbAnswer = null; // null: the real database above decides
globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  if (u === "https://db/rest/v1/rpc/ops_backup_can_store") {
    if (dbAnswer) return dbAnswer();
    const who = sub(String(new Headers(init.headers).get("Authorization")).replace(/^Bearer\s+/i, ""));
    return Response.json(await can(who));
  }
  return new Response("not here", { status: 404 });
};
const env = {
  FILES: {}, BACKUPS, SUPABASE_URL: "https://db", SUPABASE_ANON_KEY: "anon", ALLOWED_ORIGINS: "", ALLOWED_ORIGIN_SUFFIX: "",
  R2_BUCKETS: "x", LINK_SECRET: "k".repeat(40),
};
const W = "https://files.example";
const file = new Uint8Array(4096).map((_, i) => i % 251);
const sha = Buffer.from(await crypto.subtle.digest("SHA-256", file)).toString("hex");
const put = async (key, { who = SERVER, body = file, len = body.length, e = env, hash = sha } = {}) => {
  const headers = { "Content-Type": "application/gzip" };
  if (who) headers.Authorization = `Bearer ${tokenFor(who)}`;
  if (len !== null) headers["Content-Length"] = String(len);
  const qs = new URLSearchParams({ key, ...(hash ? { sha256: hash } : {}) });
  const r = await handle(new Request(`${W}/v1/backup?${qs}`, { method: "PUT", headers, body, duplex: "half" }), e);
  return { status: r.status, body: await r.json() };
};
{
  const r = await put("daily/2026-12-11.tar.gz");
  eq("the lesson server stores the night", [r.status, r.body.stored, r.body.size, r.body.sha256], [200, true, file.length, sha]);
  ok("in the backups bucket, as gzip", stored.get("daily/2026-12-11.tar.gz")?.t === "application/gzip" && stored.get("daily/2026-12-11.tar.gz").b.length === file.length);
  eq("the same night again replaces it", (await put("daily/2026-12-11.tar.gz")).status, 200);
  eq("monthly too", (await put("monthly/2026-12.tar.gz")).status, 200);
  eq("another admin: refused", (await put("daily/2026-12-12.tar.gz", { who: ADMIN })).status, 403);
  eq("a teacher: refused", (await put("daily/2026-12-12.tar.gz", { who: TEACHER })).status, 403);
  eq("no sign-in: 401", (await put("daily/2026-12-12.tar.gz", { who: null })).status, 401);
  ok("nothing stored for them", !stored.has("daily/2026-12-12.tar.gz"));
  for (const k of ["daily/2026-12-12.sql", "hec-files/x", "daily/../x.tar.gz", "daily/2026-12-12.tar.gz/x", "weekly/2026-12.tar.gz"]) {
    eq(`not a backup's name: ${k}`, (await put(k)).status, 400);
  }
  ok("BACKUP_KEY is the database's pattern", BACKUP_KEY.source.includes("daily") && MINE.includes("(daily/\\d{4}-\\d{2}-\\d{2}|monthly/\\d{4}-\\d{2})\\.tar\\.gz"));
  eq("bytes that differ from the checksum: refused", (await put("daily/2026-12-13.tar.gz", { hash: "0".repeat(64) })).status, 400);
  ok("and not stored", !stored.has("daily/2026-12-13.tar.gz"));
  eq("too big for one upload: 413", (await put("daily/2026-12-13.tar.gz", { len: 101 * 1024 * 1024 })).status, 413);
  eq("the backups bucket not connected: 501", (await put("daily/2026-12-13.tar.gz", { e: { ...env, BACKUPS: undefined } })).status, 501);
  dbAnswer = () => new Response("{}", { status: 503 });
  eq("the database not answering: 503, tried again later", (await put("daily/2026-12-13.tar.gz")).status, 503);
  dbAnswer = () => new Response("{}", { status: 401 });
  eq("an expired sign-in: 401", (await put("daily/2026-12-13.tar.gz")).status, 401);
  dbAnswer = null;
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
