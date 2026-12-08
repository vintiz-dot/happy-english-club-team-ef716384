// The Lark transmitters' files sent WHOLE (owner, 5 Dec 2026: "upload everything immediately to cloud ... then do
// the checks remotely"; chose "Raw whole files to cloud").
//
// 1. The SQL (20261205170000_lark_raw_uploads.sql) on PGlite with stand-ins for the tables it reads: begin, the
//    storage rule for the files, uploaded (every file at its size), the monitor's claim and done.
// 2. The laptop side: the REAL runLarkRaw (src/lib/recorder/larkRaw.ts) and the REAL file helper's multipart upload
//    (src/lib/fileStore.ts) against the REAL Worker (hec-files/worker/src/index.ts), on a line that drops parts
//    (school Wi-Fi, 5 Dec 2026: 5.4 % packet loss): every file arrives whole; a reload carries on with the parts
//    already up; Pause stops; a server from before 5 Dec answers "unavailable" so the queue uses the old parts.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { handle } from "../../hec-files/worker/src/index.ts";
import { makeFileStore } from "../../src/lib/fileStore.ts";
import { runLarkRaw, rawLayout, rawPath, safeName, RAW_UNAVAILABLE, FairGate } from "../../src/lib/recorder/larkRaw.ts";

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want), JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

// ---------------------------------------------------------------- 1. the SQL
const MIG = process.argv.slice(2).find((f) => f.includes("lark_raw_uploads"));
if (!MIG) { console.log("usage: lark-raw.test.mjs <20261205170000_lark_raw_uploads.sql>"); console.log("0 passed, 1 failed"); process.exit(1); }
console.log("=== the SQL ===");
{
  const db = new PGlite();
  await db.exec(`
    CREATE SCHEMA auth; CREATE SCHEMA storage;
    CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;
    CREATE TYPE public.app_role AS ENUM ('admin', 'teacher');
    CREATE TABLE public.roles (user_id uuid, role public.app_role);
    CREATE FUNCTION public.has_role(u uuid, r public.app_role) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT EXISTS (SELECT 1 FROM public.roles WHERE user_id = u AND role = r) $$;
    CREATE TABLE public.class_recordings (id uuid PRIMARY KEY, class_id uuid, armed_session_id uuid, audio_deleted_at timestamptz, deletion_requested_at timestamptz);
    CREATE FUNCTION public.recorder__may_record(u uuid, s uuid, c uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT u = '22222222-0000-4000-8000-000000000000'::uuid OR public.has_role(u, 'admin') $$;
    CREATE TABLE public.class_recording_tracks (recording_id uuid, track text, import_state text);
    CREATE TABLE public.file_objects (bucket_id text, path text, size_bytes bigint);
    CREATE TABLE storage.buckets (id text PRIMARY KEY, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    CREATE TABLE storage.objects (bucket_id text, name text);
    ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
  `);
  const SQL = readFileSync(MIG, "utf8");
  await db.exec(SQL);
  let again = null; try { await db.exec(SQL); } catch (e) { again = e.message; }
  ok("applies, and applies a second time", again === null, again ?? "");
  const TEACHER = "22222222-0000-4000-8000-000000000000", OTHER = "33333333-0000-4000-8000-000000000000", ADMIN = "44444444-0000-4000-8000-000000000000";
  const REC = "11111111-0000-4000-8000-000000000000";
  await db.query(`INSERT INTO roles VALUES ($1, 'admin')`, [ADMIN]);
  await db.query(`INSERT INTO class_recordings (id) VALUES ($1)`, [REC]);
  const as = (u) => db.query(`SELECT set_config('test.uid', $1, false)`, [u ?? ""]);
  const call = async (sql, p) => { try { return { rows: (await db.query(sql, p)).rows }; } catch (e) { return { error: e.message }; } };
  const layout = { files: [{ path: `${REC}/3/1-A.wav`, bytes: 100 }, { path: `${REC}/3/2-B.wav`, bytes: 50 }] };
  const begin = (tx = 3, lay = layout) => call(`SELECT * FROM lark_raw_begin($1, $2, 1800000, '{"files":[]}'::jsonb, $3::jsonb)`, [REC, tx, JSON.stringify(lay)]);

  await as(OTHER);
  ok("someone who may not record the lesson cannot begin", /Only a teacher/.test((await begin()).error ?? ""));
  await as(TEACHER);
  ok("transmitter 5 is refused", /1, 2, 3 or 4/.test((await begin(5)).error ?? ""));
  ok("no files is refused", /1 to 50/.test((await begin(3, { files: [] })).error ?? ""));
  const row = (await begin()).rows[0];
  eq("the teacher begins: a row, uploading", [row.transmitter, row.state, row.uploaded_by], [3, "uploading", TEACHER]);
  eq("beginning again returns the same row", (await begin()).rows[0].id, row.id);
  const can = (name, op) => call(`SELECT lark_raw_can($1, $2) AS c`, [name, op]).then((r) => r.rows?.[0]?.c);
  eq("the uploader may write a file the layout names", await can(`${REC}/3/1-A.wav`, "write"), true);
  eq("not a file it does not name", await can(`${REC}/3/9-X.wav`, "write"), false);
  eq("not another transmitter's folder", await can(`${REC}/2/1-A.wav`, "write"), false);
  eq("not a path of another shape", await can(`${REC}/1-A.wav`, "write"), false);
  await as(OTHER);
  eq("someone else may not write it", await can(`${REC}/3/1-A.wav`, "write"), false);
  eq("nor read it", await can(`${REC}/3/1-A.wav`, "read"), false);
  ok("someone else cannot take over a fresh upload", /Only a teacher|Someone else/.test((await begin()).error ?? ""));
  await as(ADMIN);
  eq("an admin may read it", await can(`${REC}/3/1-A.wav`, "read"), true);
  ok("an admin cannot claim it before it is uploaded", (await call(`SELECT lark_raw_claim($1) AS c`, [row.id])).rows[0].c === false);
  await as(TEACHER);
  await db.query(`INSERT INTO file_objects VALUES ('lark-raw', $1, 100), ('lark-raw', $2, 49)`, [`${REC}/3/1-A.wav`, `${REC}/3/2-B.wav`]);
  ok("uploaded refuses a file at the wrong size", /1 file\(s\) of transmitter 3/.test((await call(`SELECT * FROM lark_raw_uploaded($1)`, [row.id])).error ?? ""));
  await db.query(`UPDATE file_objects SET size_bytes = 50 WHERE path = $1`, [`${REC}/3/2-B.wav`]);
  eq("every file at its size: uploaded", (await call(`SELECT state FROM lark_raw_uploaded($1)`, [row.id])).rows[0].state, "uploaded");
  eq("no more writing once uploaded", await can(`${REC}/3/1-A.wav`, "write"), false);
  eq("beginning again (the transmitter plugged in again) changes nothing", (await begin()).rows[0].state, "uploaded");
  ok("a teacher cannot claim", /Admins only/.test((await call(`SELECT lark_raw_claim($1)`, [row.id])).error ?? ""));
  await as(ADMIN);
  eq("the monitor claims it once", [(await call(`SELECT lark_raw_claim($1) AS c`, [row.id])).rows[0].c, (await call(`SELECT lark_raw_claim($1) AS c`, [row.id])).rows[0].c], [true, false]);
  await call(`SELECT lark_raw_done($1, 'network', true)`, [row.id]);
  eq("requeued goes back to uploaded", (await db.query(`SELECT state FROM lark_raw_uploads WHERE id = $1`, [row.id])).rows[0].state, "uploaded");
  await call(`SELECT lark_raw_claim($1)`, [row.id]);
  await call(`SELECT lark_raw_done($1, NULL, false)`, [row.id]);
  eq("done", (await db.query(`SELECT state, processed_at IS NOT NULL AS p FROM lark_raw_uploads WHERE id = $1`, [row.id])).rows[0], { state: "done", p: true });
  await db.query(`INSERT INTO class_recording_tracks VALUES ($1, 'mic2', 'complete')`, [REC]);
  await as(TEACHER);
  ok("a transmitter already complete on the lesson is refused", /already added/.test((await begin(2, { files: [{ path: `${REC}/2/1-A.wav`, bytes: 1 }] })).error ?? ""));
  eq("storage policies are there", (await db.query(`SELECT count(*)::int AS n FROM pg_policies WHERE tablename = 'objects' AND policyname LIKE 'lark_raw_%'`)).rows[0].n, 3);
  eq("the bucket takes 4 GB WAVs", (await db.query(`SELECT file_size_limit FROM storage.buckets WHERE id = 'lark-raw'`)).rows[0].file_size_limit, 4294967296);

  // 8 Dec 2026, Jupiter: a fifth transmitter (Robot's) could only be numbered 1-4 and was refused. Mics go to 8.
  const UP8 = process.argv.slice(2).find((f) => f.includes("lark_mics_up_to_8"));
  if (UP8) {
    const S8 = readFileSync(UP8, "utf8");
    await as("");
    await db.exec(S8);
    let again8 = null; try { await db.exec(S8); } catch (e) { again8 = e.message; }
    ok("up-to-8 applies, and applies a second time", again8 === null, again8 ?? "");
    await as(TEACHER);
    const lay5 = { files: [{ path: `${REC}/5/1-R.wav`, bytes: 10 }] };
    eq("transmitter 5 begins", (await begin(5, lay5)).rows?.[0]?.transmitter, 5);
    eq("its folder may be written", await can(`${REC}/5/1-R.wav`, "write"), true);
    ok("transmitter 9 is refused", /1 to 8/.test((await begin(9, lay5)).error ?? ""));
    eq("the mic 4 slot still refuses a second mic 4", /already added/.test((await begin(2, { files: [{ path: `${REC}/2/1-A.wav`, bytes: 1 }] })).error ?? ""), true);
    ok("tracks take mic5", (await call(`INSERT INTO class_recording_tracks VALUES ($1, 'mic5', 'complete')`, [REC])).error === undefined);
  }
}

// ---------------------------------------------------------------- 2. the laptop side
console.log("=== paths and layout ===");
eq("a file name is made safe", safeName("2025 10/12 Lark#1.WAV"), "2025_10_12_Lark_1.WAV");
eq("path: recording / transmitter / n-name", rawPath("r1", 2, 0, "A.wav"), "r1/2/1-A.wav");
{
  const l = { transmitter: 1, outFrames: 32000, durationMs: 2000, files: [{ key: "k1", name: "A.wav", bytes: 384044 }] };
  const plan = { sampleRate: 48000, timelineFrames: 96000, files: [{ key: "k1", offsetFrames: 0, frames: 96000, dataOffset: 44, blockAlign: 4, bytesPerSample: 4, channels: 1, isFloat: true, bitDepth: 32 }] };
  const lay = rawLayout("r1", l, plan);
  eq("the layout carries the encode plan, the path and the size", [lay.outFrames, lay.files[0].path, lay.files[0].bytes, lay.files[0].dataOffset], [32000, "r1/1/1-A.wav", 384044, 44]);
}

console.log("=== whole files through the real Worker, on a line that drops parts ===");
// Stand-in R2 with multipart, and PostgREST rows for file_objects.
const r2 = new Map(), mpus = new Map(); let mpuN = 0;
const R2 = {
  async head(k) { return r2.has(k) ? { size: r2.get(k).length } : null; },
  async delete(k) { r2.delete(k); },
  async createMultipartUpload(k) { const id = `u${++mpuN}`; mpus.set(id, { k, parts: new Map() }); return { uploadId: id }; },
  resumeMultipartUpload(k, id) {
    return {
      async uploadPart(n, body) { const b = new Uint8Array(await new Response(body).arrayBuffer()); mpus.get(id).parts.set(n, b); return { partNumber: n, etag: `e${n}` }; },
      async complete(parts) {
        const m = mpus.get(id); const bs = parts.map((p) => m.parts.get(p.partNumber));
        const out = new Uint8Array(bs.reduce((n, b) => n + b.length, 0)); let at = 0; for (const b of bs) { out.set(b, at); at += b.length; }
        r2.set(k, out); return { size: out.length };
      },
    };
  },
};
const rows = new Map(); // path -> owner
const env = { FILES: R2, SUPABASE_URL: "https://db", SUPABASE_ANON_KEY: "anon", ALLOWED_ORIGINS: "", ALLOWED_ORIGIN_SUFFIX: "", R2_BUCKETS: "lark-raw", LINK_SECRET: "k".repeat(40) };
let dropEvery = 0, puts = 0, partPuts = 0, serverOld = false;
const worker = async (url, init = {}) => {
  const u = String(url);
  if (u.startsWith("https://db/")) {
    const b = init.body ? JSON.parse(init.body) : null;
    if (init.method === "POST") { if (rows.has(b.path)) return new Response("", { status: 409 }); rows.set(b.path, { owner: b.owner, size_bytes: b.size_bytes, mime_type: b.mime_type }); return new Response("", { status: 201 }); }
    if (init.method === "GET") { const p = decodeURIComponent(u.split("path=eq.")[1].split("&")[0]); return Response.json(rows.has(p) ? [rows.get(p)] : []); }
  }
  if (serverOld && u.endsWith("/v1/sign")) return Response.json({ error: "op must be read, write or delete" }, { status: 400 });
  if (init.method === "PUT" && u.includes("part=")) {
    partPuts++;
    if (dropEvery && ++puts % dropEvery === 0) throw new TypeError("Failed to fetch"); // the line dropped it
  }
  const headers = new Headers(init.headers ?? {});
  if (init.body instanceof Blob) headers.set("Content-Length", String(init.body.size));
  return handle(new Request(u, { ...init, headers, duplex: "half" }), env);
};
globalThis.fetch = worker;
const files = makeFileStore({
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: "h.eyJzdWIiOiJ1MSJ9.s" } } }) }, storage: { from: () => ({}) } },
  workerUrl: "https://files.example", r2Buckets: new Set(["lark-raw"]), fetch: worker,
});

// Two transmitters, 40 MB and 20 MB of "WAV" (3 and 2 parts of 16 MB).
const MB = 1024 * 1024;
const blob = (n, seed) => { const b = new Uint8Array(n); for (let i = 0; i < n; i += 4096) b[i] = (i / 4096 + seed) & 255; return new Blob([b]); };
const mk = (tx, sizes) => ({
  transmitter: tx,
  layout: { transmitter: tx, durationMs: 1800000 },
  files: sizes.map((n, i) => ({ key: `k${tx}${i}`, path: `rec/${tx}/${i + 1}-f.wav`, blob: blob(n, tx * 10 + i) })),
});
const jobs = [mk(1, [40 * MB]), mk(2, [12 * MB, 8 * MB])];
const begun = [], uploadedIds = [];
const io = {
  begin: async (tx) => { begun.push(tx); return { id: `row${tx}`, state: "uploading" }; },
  uploadParts: (path, file, o) => files.uploadParts("lark-raw", path, file, "audio/wav", o),
  uploaded: async (id) => { uploadedIds.push(id); return { id, state: "uploaded" }; },
  sleep: async () => {},
};
let inFlight = 0, most = 0;
const gate = { n: 0, q: [], async acquire() { if (this.n < 3) { this.n++; } else await new Promise((r) => this.q.push(r)); inFlight++; most = Math.max(most, inFlight); }, release() { inFlight--; const w = this.q.shift(); if (w) w(); else this.n--; } };
const saved = new Map();
const states = {};
dropEvery = 3;
let out = await runLarkRaw(jobs, io, {
  shouldStop: () => false, onState: (tx, s) => { states[tx] = s; }, gate,
  saved: (p) => saved.get(p) ?? null, save: (p, s) => { if (s) saved.set(p, JSON.parse(JSON.stringify(s))); else saved.delete(p); },
  pausedByTeacher: "you pressed Pause",
});
eq("both transmitters done, sent whole", [out[1].kind, out[1].raw, out[2].kind], ["done", true, "done"]);
const same = async (path, b) => { const held = r2.get(`lark-raw/${path}`); const want = new Uint8Array(await b.arrayBuffer()); return !!held && held.length === want.length && held.every((x, i) => x === want[i]); };
ok("every file in R2 is the file on the transmitter, byte for byte", (await same("rec/1/1-f.wav", jobs[0].files[0].blob)) && (await same("rec/2/1-f.wav", jobs[1].files[0].blob)) && (await same("rec/2/2-f.wav", jobs[1].files[1].blob)));
ok("dropped parts were sent again (the line lost every third)", partPuts > 6, `part PUTs ${partPuts}`);
ok("never more parts at once than the gate allows", most <= 3, `most ${most}`);
eq("the server was told each transmitter is up", uploadedIds.sort(), ["row1", "row2"]);
eq("nothing left to resume", saved.size, 0);

console.log("=== a reload carries on with the parts already up ===");
{
  dropEvery = 0;
  const job = mk(3, [40 * MB]);
  let stopAfter = 1, landed = 0;
  // One part at a time, so Pause lands between parts (the parts on their way always finish).
  const serial = { busy: false, q: [], async acquire() { if (this.busy) await new Promise((r) => this.q.push(r)); this.busy = true; }, release() { this.busy = false; this.q.shift()?.(); } };
  const o = (stop) => ({
    shouldStop: stop, onState: () => {}, gate: serial,
    saved: (p) => saved.get(p) ?? null, save: (p, s) => { if (s) saved.set(p, JSON.parse(JSON.stringify(s))); else saved.delete(p); },
    pausedByTeacher: "you pressed Pause",
  });
  // Pause after the first part lands: one part is up, the upload is remembered.
  const io2 = { ...io, uploadParts: (path, file, po) => files.uploadParts("lark-raw", path, file, "audio/wav", { ...po, onPart: (n, of) => { landed++; po.onPart?.(n, of); } }) };
  out = await runLarkRaw([job], io2, o(() => landed >= stopAfter));
  eq("Pause stops it, paused by the teacher", [out[3].kind, out[3].error], ["paused", "you pressed Pause"]);
  const kept = saved.get("rec/3/1-f.wav");
  ok("where it got to is kept", !!kept && Object.keys(kept.parts).length >= 1, JSON.stringify(kept));
  const before = partPuts;
  out = await runLarkRaw([job], io, o(() => false));
  eq("the next load finishes it", out[3].kind, "done");
  eq("only the parts not yet up were sent", partPuts - before, 3 - Object.keys(kept.parts).length);
  ok("and the file is whole", await same("rec/3/1-f.wav", job.files[0].blob));
  eq("the same upload was carried on (one upload id)", mpuN, 4);
}

console.log("=== already on the server, and a server from before 5 Dec ===");
{
  const io3 = { ...io, begin: async (tx) => ({ id: "x", state: "processing" }) };
  out = await runLarkRaw([mk(4, [MB])], io3, { shouldStop: () => false, onState: () => {}, gate: { acquire: async () => {}, release() {} }, saved: () => null, save: () => {}, pausedByTeacher: "p" });
  eq("a transmitter the server already holds is done at once", [out[4].kind, out[4].raw], ["done", true]);
  const io4 = { ...io, begin: async () => { throw new Error("Could not find the function public.lark_raw_begin(p_duration_ms, ...) in the schema cache"); } };
  out = await runLarkRaw([mk(4, [MB])], io4, { shouldStop: () => false, onState: () => {}, gate: { acquire: async () => {}, release() {} }, saved: () => null, save: () => {}, pausedByTeacher: "p" });
  eq("migration not pasted: unavailable (the old parts are used)", out, RAW_UNAVAILABLE);
  serverOld = true;
  out = await runLarkRaw([mk(5, [MB])], io, { shouldStop: () => false, onState: () => {}, gate: { acquire: async () => {}, release() {} }, saved: () => null, save: () => {}, pausedByTeacher: "p", tries: 2 });
  serverOld = false;
  eq("Worker not deployed: unavailable too (the old parts are used)", out, RAW_UNAVAILABLE);
}

console.log("=== every transmitter at once (Venus, 7 Dec 2026) ===");
{
  // Transmitter 1 queues 90 parts before the others queue theirs; the places must still go round all four.
  const g = new FairGate(12);
  const order = [];
  const lanes = [1, 2, 3, 4].map((tx) => g.lane(tx));
  const held = [];
  const take = (tx, n) => { for (let i = 0; i < n; i++) lanes[tx - 1].acquire().then(() => { order.push(tx); held.push(lanes[tx - 1]); }); };
  take(1, 90); take(2, 90); take(3, 90); take(4, 90);
  await new Promise((r) => setTimeout(r, 0));
  // The first 12 places were free when transmitter 1 asked: they are its. The old gate then kept every freed place
  // for its other 78 parts; the fair one hands them round.
  ok("never more than 12 at once", g.inUse <= 12, `in use ${g.inUse}`);
  for (let i = 0; i < 8; i++) held.shift().release();
  await new Promise((r) => setTimeout(r, 0));
  const next = order.slice(12, 20);
  ok("freed places go round the transmitters in turn", new Set(next).size === 4, JSON.stringify(next));
  for (const tx of [2, 3, 4]) ok(`transmitter ${tx} is sending while 1 still has parts waiting`, next.includes(tx), JSON.stringify(next));
  ok("still never more than 12", g.inUse <= 12, `in use ${g.inUse}`);
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
