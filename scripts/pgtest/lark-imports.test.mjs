// Lark mic imports outlive their page (src/lib/larkImports; owner, 2 Dec 2026).
//
// Why: Jupiter, 1 Dec 2026. The import ran inside the "Add Lark mics" panel and stopped when the page reloaded 25 s
// after a deploy (23:30); half of each mic was on the server and nothing said so. This runs the REAL queue (queue.ts)
// with the REAL scheduler (larkPipeline.ts) against a stand-in server, device store and file keeper, and holds it to:
//   - an import added from the panel runs with nobody looking at it, all the way to "you can wipe";
//   - a reload (the page's queue gone, a new one on the same device store) carries on by itself: only the parts the
//     server does not hold yet are made and uploaded again;
//   - where the browser wants the teacher's tap to read the kept files again, it waits for "Allow", then carries on;
//   - where the device kept nothing, it names the files to choose again and carries on when they are chosen (matched
//     by name and size, even from another folder);
//   - one tab per person runs it (the Web Lock): a second tab shows it and does not run it, nor add another;
//   - Pause and Continue; a stop after the pipeline's tries is tried again when the connection is back;
//   - chunkReload does not reload the page after a deploy while an import runs, and does once it is done;
//   - the words: true about what pauses it, and never "in the background" alone;
//   - the wiring: the Boot is mounted beside the highlight clips' one, and the panel no longer runs the pipeline.
import { build } from "esbuild";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const tmp = mkdtempSync(join(tmpdir(), "lark-imports-"));
async function bundle(name, contents, resolveDir) {
  const out = await build({ stdin: { contents, resolveDir, loader: "ts" }, bundle: true, write: false, format: "esm", platform: "neutral", logLevel: "silent" });
  const file = join(tmp, `${name}.mjs`);
  writeFileSync(file, out.outputFiles[0].text);
  return import(pathToFileURL(file).href);
}
const Q = await bundle("queue", `export * from "./larkImports/queue"; export * from "./larkImports/store"; export * from "./larkImports/words"; export * from "./larkImports/tabLock";
  export { runLarkPipeline, PAUSED_BY_TEACHER } from "./recorder/larkPipeline"; export { chunkPlan, LARK_CHUNK_FRAMES } from "./recorder/larkImport";`, resolve(repo, "src/lib"));
const R = await bundle("reload", `export * from "./chunkReload";`, resolve(repo, "src/lib"));

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => { const a = JSON.stringify(got), b = JSON.stringify(want); ok(n, a === b, a === b ? "" : `got ${a}, want ${b}`); };
const tick = () => new Promise((r) => setTimeout(r, 1));
async function until(fn, ms = 4000) { const end = Date.now() + ms; while (Date.now() < end) { if (fn()) return true; await tick(); } return false; }
/** The page that went away may still land the parts it had in flight: wait until the server has been quiet a while. */
async function settled(srv) { for (let last = -1; last !== srv.confirms; ) { last = srv.confirms; await new Promise((r) => setTimeout(r, 150)); } }
const sha = (b) => createHash("sha256").update(b).digest("hex");

const ME = "11111111-1111-1111-1111-111111111111";
const REC = "rrrrrrrr-0000-0000-0000-000000000001";
const PARTS = 5;

// ---- a stand-in server holding the same rules the SQL does: register, upload, read back, confirm, finish ----------
function server({ uploadMs = 2 } = {}) {
  const s = { chunks: new Map(), objects: new Map(), encodes: [], uploads: [], finished: [], confirms: 0, failUploads: 0, onConfirm: null };
  s.io = (job) => ({
    async begin(tx) { await tick(); return { chunks: [...s.chunks.values()].filter((c) => c.job === job.recordingId && c.tx === tx).map((c) => ({ seq: c.seq, sha256: c.sha, confirmed: c.confirmed })) }; },
    async register(tx, span, made) {
      await tick();
      const k = `${job.recordingId}/${tx}/${span.seq}`;
      const had = s.chunks.get(k);
      if (had && had.sha !== made.sha256) throw new Error("already registered with different audio");
      if (!had) s.chunks.set(k, { job: job.recordingId, tx, seq: span.seq, sha: made.sha256, confirmed: false, path: k });
      const row = s.chunks.get(k);
      return { chunk_id: k, storage_path: row.path, confirmed: row.confirmed };
    },
    async upload(path, bytes) {
      await new Promise((r) => setTimeout(r, uploadMs));
      if (s.failUploads > 0) { s.failUploads--; throw new Error("Failed to fetch"); }
      if (s.objects.has(path)) throw new Error("A file with that name is already there");
      s.objects.set(path, Buffer.from(bytes)); s.uploads.push(path);
    },
    async readBack(path) { await tick(); return new Uint8Array(s.objects.get(path)); },
    async confirm(id, back) {
      await tick();
      const c = s.chunks.get(id);
      if (back !== c.sha) throw new Error("does not match");
      c.confirmed = true; s.confirms++;
      s.onConfirm?.(s);
      return true;
    },
    async finish(tx) {
      await tick();
      const mine = [...s.chunks.values()].filter((c) => c.job === job.recordingId && c.tx === tx);
      if (mine.length !== PARTS || mine.some((c) => !c.confirmed)) throw new Error(`${mine.filter((c) => !c.confirmed).length} chunk(s) are not confirmed in storage`);
      s.finished.push(tx);
      return { chunks: PARTS, audio_ms: PARTS * 240000 };
    },
    async sha256(b) { return sha(Buffer.from(b)); },
    async sleep() { await tick(); },
    online: () => true,
  });
  return s;
}

/** A file keeper as each kind of browser gives: "blob" keeps copies, "handle" needs Allow after a reload, "none" keeps nothing. */
function keeper(kind) {
  const k = { kept: new Map(), granted: true, allowCalls: 0, forgets: [] };
  k.api = {
    async keep(jobId, key, file) { if (kind === "none") return "none"; k.kept.set(`${jobId}|${key}`, file); return kind; },
    async open(jobId, key) {
      const f = k.kept.get(`${jobId}|${key}`);
      if (!f) return null;
      if (kind === "handle" && !k.granted) return "permission";
      return f;
    },
    async allow() { k.allowCalls++; k.granted = true; return true; },
    async forget(jobId) { k.forgets.push(jobId); for (const x of [...k.kept.keys()]) if (x.startsWith(`${jobId}|`)) k.kept.delete(x); },
  };
  return k;
}

/** One tab's queue. `lockFree`: what the Web Lock answers this tab. */
function tab({ store, keep, srv, lockFree = true, busy, alreadyThere, raw, now, tryLock }) {
  return Q.makeLarkQueue({
    ...(now ? { now } : {}),
    ...(alreadyThere ? { alreadyThere } : {}),
    ...(raw ? { raw } : {}),
    store, keeper: keep.api, runPipeline: Q.runLarkPipeline,
    concurrency: () => ({ encoders: 2, uploads: 2, lanes: 3 }),
    plan: (l) => ({ spans: Q.chunkPlan(l.outFrames), plan: { tx: l.transmitter } }),
    io: (job) => srv.io(job),
    encoders: () => ({
      async encode(tx, plan, span, files) {
        await tick();
        srv.encodes.push(`${tx}/${span.seq}`);
        const names = Object.keys(files).sort().join(",");
        const bytes = new Uint8Array(Buffer.from(`mic${tx} part ${span.seq} of ${names.length} `.repeat(50)));
        return { bytes, sha256: sha(Buffer.from(bytes)), tStartMs: span.tStartMs, tEndMs: span.tEndMs };
      },
      terminate() {},
    }),
    pausedByTeacher: Q.PAUSED_BY_TEACHER,
    setBusy: busy ?? R.setLarkImportBusy,
    tryLock: tryLock ?? (async () => lockFree),
  });
}

const layout = (tx) => ({ transmitter: tx, files: [], sampleRate: 48000, timelineFrames: 0, outFrames: PARTS * Q.LARK_CHUNK_FRAMES, durationMs: PARTS * 240000, placedBy: "single", problems: [], notes: [] });
const blob = (n) => ({ size: n, slice() { return this; } });
const picked = (tx, name = `TX${tx}/REC_0001.WAV`, bytes = 1000 + tx) => ({
  key: `${name}|${bytes}|42`, file: blob(bytes), name: name.split("/").pop(), relativePath: name, bytes, lastModified: 42, transmitter: tx, device: `lark-${tx}`,
});
const addInput = (txs = [1, 2]) => ({ recordingId: REC, label: "Jupiter, 1 Dec", layouts: txs.map(layout), files: txs.map((t) => picked(t)) });
const jobOf = (q) => q.snapshot().find((j) => j.recordingId === REC);

// ---- 1. it runs with nobody looking -----------------------------------------------------------------------------
console.log("=== an import runs to the end with no page watching ===");
{
  const store = Q.memoryLarkStore(), keep = keeper("blob"), srv = server();
  const q = tab({ store, keep, srv });
  await q.start(ME);
  let sawBusy = false;
  q.subscribe(() => { if (R.larkImportBusy()) sawBusy = true; });
  await q.add(addInput());
  ok("added: saved on the device at once", store.records.has(REC));
  ok("it reaches done", await until(() => jobOf(q)?.phase === "done"), jobOf(q)?.phase);
  eq("both transmitters checked by the server", [...srv.finished].sort(), [1, 2]);
  eq("every part uploaded once", srv.uploads.length, 2 * PARTS);
  ok("chunkReload was told it was running", sawBusy);
  ok("and that it is not any more", !R.larkImportBusy());
  ok("the files are forgotten once done", keep.forgets.includes(REC) && keep.kept.size === 0);
  ok("the job stays on the device to show it is done", store.records.get(REC)?.states?.[1]?.kind === "done");
  ok("the line says it may be wiped", /uploaded and checked, you can wipe them/.test(Q.jobLine(jobOf(q))), Q.jobLine(jobOf(q)));
  q.stop();
}

// ---- 1b. transmitters plugged in one after another join the upload under way (5 Dec 2026) ---------------------------
console.log("=== a transmitter added while the upload runs joins it, instead of waiting for it to end ===");
{
  const store = Q.memoryLarkStore(), keep = keeper("blob"), srv = server({ uploadMs: 5 });
  const q = tab({ store, keep, srv });
  await q.start(ME);
  await q.add(addInput([1]));
  ok("mic1 is running", await until(() => jobOf(q)?.phase === "running"));
  await until(() => srv.confirms >= 1);
  await q.add({ recordingId: REC, label: "Jupiter, 1 Dec", layouts: [layout(2), layout(3)], files: [picked(2), picked(3)] });
  eq("mics 2 and 3 are waiting to join", q.joiningOf(REC), [2, 3]);
  let threw = "";
  try { await q.add({ recordingId: REC, label: "Jupiter, 1 Dec", layouts: [layout(1)], files: [picked(1)] }); } catch (e) { threw = String(e.message); }
  ok("mic1 again while it runs is refused", /already on their way/.test(threw), threw);
  try { threw = ""; await q.add({ recordingId: REC, label: "Jupiter, 1 Dec", layouts: [layout(2)], files: [picked(2)] }); } catch (e) { threw = String(e.message); }
  ok("mic2 twice while it waits to join is refused", /already on their way/.test(threw), threw);
  ok("it ends done", await until(() => jobOf(q)?.phase === "done", 8000), jobOf(q)?.phase);
  eq("all three transmitters checked by the server", [...srv.finished].sort(), [1, 2, 3]);
  eq("no part uploaded twice", new Set(srv.uploads).size, srv.uploads.length);
  eq("every part uploaded", srv.uploads.length, 3 * PARTS);
  const firstOf = (tx) => srv.encodes.findIndex((e) => e.startsWith(`${tx}/`));
  const lastOf = (tx) => srv.encodes.length - 1 - [...srv.encodes].reverse().findIndex((e) => e.startsWith(`${tx}/`));
  ok("mic2 started before mic1's last part (together, not after)", firstOf(2) < lastOf(1), `mic2 first ${firstOf(2)}, mic1 last ${lastOf(1)}`);
  ok("the job on the device lists the three", store.records.get(REC)?.layouts?.length === 3);
  ok("nothing waits to join any more", q.joiningOf(REC).length === 0);
  q.stop();
}

// ---- 1b. whole files: a transmitter found later joins the run AT ONCE (Mars, 7 Dec 2026) --------------------------
console.log("=== whole files: a transmitter found later starts at once, and the one running is not stopped ===");
{
  const store = Q.memoryLarkStore(), keep = keeper("blob"), srv = server({ uploadMs: 5 });
  const calls = [], stops = [], doneAt = {};
  let t = 0;
  const raw = {
    async run(job, layouts, blobs, o) {
      const txs = layouts.map((l) => l.transmitter);
      calls.push({ txs, at: t });
      for (let step = 0; step < 20; step++) {
        await new Promise((r) => setTimeout(r, 10)); t++;
        if (o.shouldStop()) { stops.push(txs); for (const tx of txs) o.onState(tx, { kind: "paused", done: step, total: 20, error: Q.PAUSED_BY_TEACHER }); return {}; }
        for (const tx of txs) o.onState(tx, { kind: "working", done: step, total: 20, note: "" });
      }
      for (const tx of txs) { o.onState(tx, { kind: "done", chunks: 20, minutes: 1, raw: true }); doneAt[tx] = t; o.onDone?.(tx); }
      return {};
    },
  };
  const q = tab({ store, keep, srv, raw });
  await q.start(ME);
  await q.add(addInput([3]));
  ok("mic3 is running", await until(() => jobOf(q)?.phase === "running" && calls.length === 1));
  await until(() => t >= 5);
  await q.add({ recordingId: REC, label: "Mars, 7 Dec", layouts: [layout(1), layout(2)], files: [picked(1), picked(2)] });
  ok("mics 1 and 2 start without waiting", await until(() => calls.length === 2, 2000), JSON.stringify(calls));
  eq("they start as their own run", calls[1]?.txs, [1, 2]);
  ok("they start while mic3 is still going", calls[1] && calls[1].at < 20, JSON.stringify(calls));
  eq("mic3 was never stopped", stops, []);
  ok("it ends done", await until(() => jobOf(q)?.phase === "done", 8000), jobOf(q)?.phase);
  ok("mic3 finished first, on its own time", doneAt[3] < doneAt[1], JSON.stringify(doneAt));
  eq("the job lists the three", store.records.get(REC)?.layouts?.map((l) => l.transmitter), [1, 2, 3]);
  eq("nothing waits to join", q.joiningOf(REC), []);
  q.stop();
}

// ---- 1c. storage checked the part's SHA-256: no read-back (5 Dec 2026) ------------------------------------------------
console.log("=== a part storage checked on arrival is not downloaded again; an unchecked one still is ===");
for (const mode of ["checked", "old store", "wrong answer"]) {
  const store = Q.memoryLarkStore(), keep = keeper("blob"), srv = server();
  let readBacks = 0;
  const base = srv.io;
  srv.io = (job) => {
    const io = base(job);
    return {
      ...io,
      async upload(path, bytes, want) {
        await io.upload(path, bytes);
        if (mode === "checked") return { verifiedSha256: sha(Buffer.from(bytes)) === want ? want : null };
        if (mode === "wrong answer") return { verifiedSha256: "0".repeat(64) };
        return undefined;
      },
      async readBack(path) { readBacks++; return io.readBack(path); },
    };
  };
  const q = tab({ store, keep, srv });
  await q.start(ME);
  await q.add(addInput([1, 2]));
  ok(`${mode}: done`, await until(() => jobOf(q)?.phase === "done"), jobOf(q)?.phase);
  eq(`${mode}: every part confirmed`, srv.confirms, 2 * PARTS);
  eq(`${mode}: parts read back`, readBacks, mode === "checked" ? 0 : 2 * PARTS);
  q.stop();
}

// ---- 1d. an upload that finished but never let go of the line (Jupiter, 8 Dec 2026) --------------------------------
console.log("=== a job that holds the line with nothing left to send is let go, and the next one runs ===");
{
  const store = Q.memoryLarkStore(), keep = keeper("blob"), srv = server();
  let clock = 1_000_000;
  const REC2 = "rrrrrrrr-0000-0000-0000-000000000002";
  const hung = new Set([REC]);
  const raw = {
    async run(job, layouts, blobs, o) {
      for (const l of layouts) o.onState(l.transmitter, { kind: "done", chunks: 1, minutes: 1, raw: true });
      if (hung.has(job.recordingId)) { hung.delete(job.recordingId); await new Promise(() => {}); }
      return {};
    },
  };
  const q = tab({ store, keep, srv, raw, now: () => clock });
  await q.start(ME);
  await q.add({ ...addInput([2]), label: "SKY 1, 8 Dec" });
  ok("the first job's files are all on the server", await until(() => jobOf(q)?.states?.[2]?.kind === "done"));
  await q.add({ recordingId: REC2, label: "Jupiter, 8 Dec", layouts: [layout(4)], files: [picked(4)] });
  const second = () => q.snapshot().find((j) => j.recordingId === REC2);
  ok("the second waits behind it", second()?.phase === "queued", second()?.phase);
  clock += 60_000;
  ok("one minute: left alone", q.tick() === false);
  clock += Q.STUCK_ENDED_MS;
  ok("after the limit: the queue starts again", q.tick() === true);
  ok("the second runs to done", await until(() => second()?.phase === "done"), second()?.phase);
  ok("the first shows done too", await until(() => jobOf(q)?.phase === "done"), jobOf(q)?.phase);
  q.stop();
}
{
  // A job still sending (a transmitter not finished) is not cut off, even after a long quiet spell.
  const store = Q.memoryLarkStore(), keep = keeper("blob"), srv = server();
  let clock = 1_000_000;
  const raw = { async run(job, layouts, blobs, o) { for (const l of layouts) o.onState(l.transmitter, { kind: "working", done: 0, total: 9, note: "" }); await new Promise(() => {}); } };
  const q = tab({ store, keep, srv, raw, now: () => clock });
  await q.start(ME);
  await q.add(addInput([1]));
  await until(() => jobOf(q)?.phase === "running");
  await q.add({ recordingId: "rrrrrrrr-0000-0000-0000-000000000003", label: "Venus", layouts: [layout(3)], files: [picked(3)] });
  clock += 60 * 60_000;
  ok("a slow upload still sending is left alone after an hour", q.tick() === false);
  q.stop();
}

// ---- 1e. the page that holds the queue keeps it when the queue starts itself again (Jupiter, 10 Dec 2026) ---------
console.log("=== the window that runs the uploads still runs them after the queue starts again ===");
{
  // The browser's lock, as it behaves: held until the page closes, and refused to anyone who asks while it is held,
  // the holder included.
  const browser = () => {
    const taken = new Set();
    return { asked: 0, request(name, opts, cb) {
      this.asked++;
      if (taken.has(name)) return Promise.resolve(cb(null));
      taken.add(name);
      return Promise.resolve(cb({ name }));
    } };
  };
  const b = browser();
  const pageA = Q.makeTabLock(() => b, (u) => `hec-lark-imports:${u}`);
  const pageB = Q.makeTabLock(() => b, (u) => `hec-lark-imports:${u}`);
  ok("the first page gets the queue", await pageA(ME) === true);
  ok("asked again, the same page still has it", await pageA(ME) === true);
  ok("it did not ask the browser a second time", b.asked === 1, String(b.asked));
  ok("a second page of the same person does not", await pageB(ME) === false);
  ok("and still does not when it asks again", await pageB(ME) === false);
  ok("another person in the first page is asked for by name", await pageA("someone-else") === true && await pageB("someone-else") === false);
  ok("a browser with no Web Locks: the page runs the queue", await Q.makeTabLock(() => undefined, (u) => u)(ME) === true);

  // The whole path of that night: one lesson holds the line, the queue starts again, and the lesson behind it must
  // run in THIS window (before: it turned "elsewhere", and nothing could be added).
  const store = Q.memoryLarkStore(), keep = keeper("blob"), srv = server();
  let clock = 1_000_000;
  const REC2 = "rrrrrrrr-0000-0000-0000-000000000002";
  const REC3 = "rrrrrrrr-0000-0000-0000-000000000003";
  const hung = new Set([REC]);
  const raw = {
    async run(job, layouts, blobs, o) {
      for (const l of layouts) o.onState(l.transmitter, { kind: "done", chunks: 1, minutes: 1, raw: true });
      if (hung.has(job.recordingId)) { hung.delete(job.recordingId); await new Promise(() => {}); }
      return {};
    },
  };
  const one = browser();
  const q1 = tab({ store, keep, srv, raw, now: () => clock, tryLock: Q.makeTabLock(() => one, (u) => u) });
  await q1.start(ME);
  await q1.add({ ...addInput([2]), label: "Venus, 10 Dec" });
  await until(() => jobOf(q1)?.states?.[2]?.kind === "done");
  await q1.add({ recordingId: REC2, label: "Jupiter, 10 Dec", layouts: [layout(3)], files: [picked(3)] });
  clock += 60_000 + Q.STUCK_ENDED_MS;
  ok("the queue starts again", q1.tick() === true);
  const second = () => q1.snapshot().find((j) => j.recordingId === REC2);
  ok("the lesson behind runs to done in this window", await until(() => second()?.phase === "done"), second()?.phase);
  ok("nothing is shown as \"in another tab\"", !q1.snapshot().some((j) => j.phase === "elsewhere"), q1.snapshot().map((j) => j.phase).join(","));
  let threw = null;
  try { await q1.add({ recordingId: REC3, label: "Mars", layouts: [layout(1)], files: [picked(1)] }); } catch (e) { threw = String(e?.message ?? e); }
  ok("a new upload can still be added here", threw === null, threw ?? "");
  q1.stop();
  // Signed out and in again in the same page: the same.
  await q1.start(ME);
  ok("after stop and start, this window still holds the queue", !q1.snapshot().some((j) => j.phase === "elsewhere"), q1.snapshot().map((j) => j.phase).join(","));
  q1.stop();
}

// ---- 2. a reload carries on --------------------------------------------------------------------------------------
console.log("=== a reload (or the deploy's reload) carries on by itself ===");
for (const kind of ["blob", "handle"]) {
  const store = Q.memoryLarkStore(), keep = keeper(kind), srv = server({ uploadMs: 3 });
  const a = tab({ store, keep, srv });
  await a.start(ME);
  srv.onConfirm = (s) => { if (s.confirms === 4) a.stop(); }; // the page goes away after 4 parts
  await a.add(addInput());
  await until(() => srv.confirms >= 4);
  await settled(srv); // the parts in flight land (or not)
  srv.onConfirm = null;
  const before = srv.confirms;
  ok(`${kind}: stopped part way`, srv.finished.length === 0 && before < 2 * PARTS, `confirmed ${before}`);
  ok(`${kind}: the job is still on the device, wanting to run`, store.records.get(REC)?.wanted === "run");
  if (kind === "handle") keep.granted = false; // a reload: Chrome may want the teacher's tap again
  const encodesBefore = srv.encodes.length;
  const b = tab({ store, keep, srv });
  await b.start(ME);
  if (kind === "handle") {
    ok("handle: it waits for Allow", await until(() => jobOf(b)?.phase === "needs_permission"), jobOf(b)?.phase);
    ok("handle: the line asks for Allow", /Press Allow/.test(Q.jobLine(jobOf(b))));
    eq("handle: the toast stays and offers Allow", (({ sticky, action }) => ({ sticky, action }))(Q.toastFor(jobOf(b), false)), { sticky: true, action: "allow" });
    await b.allow(REC);
  }
  ok(`${kind}: the new page finishes it`, await until(() => jobOf(b)?.phase === "done"), jobOf(b)?.phase);
  eq(`${kind}: both transmitters checked`, [...srv.finished].sort(), [1, 2]);
  const remade = srv.encodes.length - encodesBefore;
  ok(`${kind}: only the parts the server lacked were made again`, remade === 2 * PARTS - before, `remade ${remade}, server had ${before}`);
  eq(`${kind}: no part uploaded twice`, new Set(srv.uploads).size, srv.uploads.length);
  b.stop();
}

// ---- 2b. the files are gone from the device, but the server already has the audio (6 Dec 2026, Sun Class) -----------
console.log("=== the device kept nothing but the server already holds the audio: nothing is asked of the teacher ===");
{
  const store = Q.memoryLarkStore(), keep = keeper("none"), srv = server({ uploadMs: 3 });
  const a = tab({ store, keep, srv });
  await a.start(ME);
  srv.onConfirm = (s) => { if (s.confirms === 3) a.stop(); };
  await a.add(addInput());
  await until(() => srv.confirms >= 3);
  await settled(srv);
  srv.onConfirm = null;
  // The page comes back; the server says both mics are whole there.
  const asked = [];
  const b = tab({ store, keep, srv, alreadyThere: async (job, txs) => { asked.push([job.recordingId, [...txs].sort()]); return [1, 2]; } });
  await b.start(ME);
  ok("it ends as done, without asking for files", await until(() => jobOf(b)?.phase === "done"), jobOf(b)?.phase);
  eq("the server was asked about the unfinished mics of that lesson, once", asked, [[REC, [1, 2]]]);
  eq("nothing is listed as missing", jobOf(b).missing, []);
  ok("both mics are marked done on the device", store.records.get(REC)?.states?.[1]?.kind === "done" && store.records.get(REC)?.states?.[2]?.kind === "done");
  ok("the line no longer says stopped", !/stopped|choose .* again/.test(Q.jobLine(jobOf(b))), Q.jobLine(jobOf(b)));
  b.stop();

  // Only one of two is there: only the other's file is asked for.
  const store2 = Q.memoryLarkStore(), keep2 = keeper("none"), srv2 = server({ uploadMs: 3 });
  const c = tab({ store: store2, keep: keep2, srv: srv2 });
  await c.start(ME);
  srv2.onConfirm = (s) => { if (s.confirms === 3) c.stop(); };
  await c.add(addInput());
  await until(() => srv2.confirms >= 3);
  await settled(srv2);
  srv2.onConfirm = null;
  const d = tab({ store: store2, keep: keep2, srv: srv2, alreadyThere: async () => [1] });
  await d.start(ME);
  ok("one mic still needs its file", await until(() => jobOf(d)?.phase === "needs_files"), jobOf(d)?.phase);
  eq("only that mic's file is named", jobOf(d).missing, ["TX2/REC_0001.WAV"]);
  d.stop();

  // The server cannot be asked (no network): as before, the files are asked for.
  const store3 = Q.memoryLarkStore(), keep3 = keeper("none"), srv3 = server({ uploadMs: 3 });
  const e = tab({ store: store3, keep: keep3, srv: srv3 });
  await e.start(ME);
  srv3.onConfirm = (s) => { if (s.confirms === 3) e.stop(); };
  await e.add(addInput());
  await until(() => srv3.confirms >= 3);
  await settled(srv3);
  srv3.onConfirm = null;
  const f = tab({ store: store3, keep: keep3, srv: srv3, alreadyThere: async () => { throw new Error("Failed to fetch"); } });
  await f.start(ME);
  ok("the server not reachable: it asks for the files, as before", await until(() => jobOf(f)?.phase === "needs_files"), jobOf(f)?.phase);
  f.stop();
}

// ---- 2c. a mic this device had finished is sent again (31 Dec 2026) ---------------------------------------------------
console.log("=== a finished mic sent again: uploaded again unless the server still holds it ===");
for (const [what, holds, parts] of [["the server lost it", [], PARTS], ["the server still holds it", [1], 0]]) {
  const store = Q.memoryLarkStore(), keep = keeper("blob"), srv = server();
  const q = tab({ store, keep, srv, alreadyThere: async () => holds });
  await q.start(ME);
  await q.add(addInput([1]));
  await until(() => jobOf(q)?.phase === "done");
  const before = srv.encodes.length;
  srv.objects?.clear?.(); srv.finished.length = 0; srv.chunks?.clear?.();
  await q.add(addInput([1]));
  ok(`${what}: it ends done`, await until(() => jobOf(q)?.phase === "done"), jobOf(q)?.phase);
  eq(`${what}: parts made again`, srv.encodes.length - before, parts);
  ok(`${what}: the mic shows as done`, jobOf(q).states[1]?.kind === "done" && !jobOf(q).again);
  q.stop();
}

// ---- 3. a browser that kept nothing: choose the files again --------------------------------------------------------
console.log("=== where the device kept nothing, it names the files and carries on when they are chosen ===");
{
  const store = Q.memoryLarkStore(), keep = keeper("none"), srv = server({ uploadMs: 3 });
  const a = tab({ store, keep, srv });
  await a.start(ME);
  srv.onConfirm = (s) => { if (s.confirms === 3) a.stop(); };
  await a.add(addInput());
  await until(() => srv.confirms >= 3);
  await settled(srv);
  srv.onConfirm = null;
  const b = tab({ store, keep, srv });
  await b.start(ME);
  ok("it asks for the files", await until(() => jobOf(b)?.phase === "needs_files"), jobOf(b)?.phase);
  eq("by their paths", jobOf(b).missing, ["TX1/REC_0001.WAV", "TX2/REC_0001.WAV"]);
  ok("the line names them", /choose 2 files again/.test(Q.jobLine(jobOf(b))) && /TX2\/REC_0001\.WAV/.test(Q.jobLine(jobOf(b))));
  const left = b.provide(REC, [{ file: blob(1001), name: "REC_0001.WAV", bytes: 1001 }, { file: blob(999), name: "REC_0001.WAV", bytes: 999 }]);
  eq("a file of another size is not taken: one still missing", left, ["TX2/REC_0001.WAV"]);
  ok("and it keeps waiting", jobOf(b).phase === "needs_files");
  b.provide(REC, [{ file: blob(1002), name: "REC_0001.WAV", bytes: 1002 }]);
  ok("chosen again (from another folder): it finishes", await until(() => jobOf(b)?.phase === "done"), jobOf(b)?.phase);
  eq("both checked", [...srv.finished].sort(), [1, 2]);
  b.stop();
}

// ---- 4. one tab runs it --------------------------------------------------------------------------------------------
console.log("=== one tab per person runs the imports (Web Lock hec-lark-imports:<user>) ===");
{
  const store = Q.memoryLarkStore(), keep = keeper("blob"), srv = server({ uploadMs: 5 });
  const a = tab({ store, keep, srv });
  await a.start(ME);
  await a.add(addInput([1]));
  const flag = { on: false };
  const b = tab({ store, keep, srv, lockFree: false, busy: (on) => { flag.on = on; } });
  await b.start(ME);
  ok("the second tab sees it as running elsewhere", jobOf(b)?.phase === "elsewhere", jobOf(b)?.phase);
  let refused = null;
  try { await b.add(addInput([2])); } catch (e) { refused = e.message; }
  ok("and may not add another", /another tab/i.test(refused ?? ""), refused);
  ok("the first finishes it", await until(() => jobOf(a)?.phase === "done"));
  ok("the second never ran a part", !flag.on && srv.finished.length === 1);
  const src = readFileSync(resolve(repo, "src/lib/larkImports/index.ts"), "utf8");
  const lockSrc = readFileSync(resolve(repo, "src/lib/larkImports/tabLock.ts"), "utf8");
  ok("the lock is named per person", /`hec-lark-imports:\$\{userId\}`/.test(src) && /ifAvailable: true/.test(lockSrc));
  a.stop(); b.stop();
}

// ---- 5. Pause, Continue, and a stop after the tries -----------------------------------------------------------------
console.log("=== Pause and Continue; a stopped import goes again when the connection is back ===");
{
  const store = Q.memoryLarkStore(), keep = keeper("blob"), srv = server({ uploadMs: 3 });
  const q = tab({ store, keep, srv });
  await q.start(ME);
  srv.onConfirm = (s) => { if (s.confirms === 2) q.pause(REC); };
  await q.add(addInput([1]));
  ok("paused", await until(() => jobOf(q)?.phase === "paused"), jobOf(q)?.phase);
  ok("by the teacher: no error, nothing toasted", jobOf(q).error === null && Q.toastFor(jobOf(q), false) === null);
  ok("saved as paused (a reload keeps it paused)", store.records.get(REC)?.wanted === "pause");
  srv.onConfirm = null;
  q.resume(REC);
  ok("Continue finishes it", await until(() => jobOf(q)?.phase === "done"));
  q.stop();

  const store2 = Q.memoryLarkStore(), srv2 = server({ uploadMs: 1 });
  const q2 = tab({ store: store2, keep: keeper("blob"), srv: srv2 });
  await q2.start(ME);
  srv2.failUploads = 1000; // the Wi-Fi is gone
  await q2.add(addInput([1]));
  ok("after its tries it stops, saying why", await until(() => jobOf(q2)?.phase === "paused" && !!jobOf(q2)?.error, 8000), jobOf(q2)?.phase);
  const t = Q.toastFor(jobOf(q2), false);
  ok("the stopped toast stays until opened", t?.tone === "problem" && t.sticky && t.action === "open");
  srv2.failUploads = 0;
  q2.retryAll(); // the 'online' event
  ok("the connection is back: it finishes", await until(() => jobOf(q2)?.phase === "done", 8000), jobOf(q2)?.phase);
  q2.stop();

  // 2 Jan 2027: a failing upload is never set aside for good. It waits longer each time and goes again by the clock.
  let clock3 = 1_000_000;
  const store3 = Q.memoryLarkStore(), srv3 = server({ uploadMs: 1 });
  const q3 = tab({ store: store3, keep: keeper("blob"), srv: srv3, now: () => clock3 });
  await q3.start(ME);
  srv3.failUploads = 10000;
  await q3.add(addInput([1]));
  ok("try 1 fails and pauses", await until(() => jobOf(q3)?.phase === "paused" && jobOf(q3)?.tries === 1, 8000));
  q3.retryAll();
  ok("try 2 fails and pauses", await until(() => jobOf(q3)?.phase === "paused" && jobOf(q3)?.tries === 2, 8000));
  q3.retryAll();
  ok("try 3 fails: it stops, but nobody paused it", await until(() => jobOf(q3)?.phase === "paused" && jobOf(q3)?.tries === 3, 8000) && jobOf(q3)?.wanted === "run");
  q3.retryAll();
  await new Promise((r) => setTimeout(r, 30));
  ok("a blinking connection does not start it a 4th time at once", jobOf(q3)?.phase === "paused" && jobOf(q3)?.tries === 3);
  eq("it waits 15 minutes now", jobOf(q3)?.retryAt - clock3, 15 * 60000);
  clock3 += 15 * 60000 - 1; q3.tick();
  ok("not a moment early", jobOf(q3)?.phase === "paused");
  clock3 += 1; q3.tick();
  ok("then it tries again with nobody there, fails, and waits 30 minutes", await until(() => jobOf(q3)?.phase === "paused" && jobOf(q3)?.tries === 4, 8000) && jobOf(q3)?.retryAt - clock3 === 30 * 60000);
  srv3.failUploads = 0;
  clock3 += 30 * 60000; q3.tick();
  ok("the night's connection comes back: it finishes with nobody there", await until(() => jobOf(q3)?.phase === "done", 8000), jobOf(q3)?.phase);
  q3.stop();

  // One the teacher paused stays paused, whatever the clock says.
  let clock4 = 1_000_000;
  const srv4 = server({ uploadMs: 3 }), q4 = tab({ store: Q.memoryLarkStore(), keep: keeper("blob"), srv: srv4, now: () => clock4 });
  await q4.start(ME);
  srv4.onConfirm = (s) => { if (s.confirms === 1) q4.pause(REC); };
  await q4.add(addInput([1]));
  await until(() => jobOf(q4)?.phase === "paused");
  clock4 += 24 * 3600000; q4.tick();
  await new Promise((r) => setTimeout(r, 30));
  ok("paused by the teacher: the clock never starts it", jobOf(q4)?.phase === "paused" && jobOf(q4)?.wanted === "pause");
  q4.stop();
}

// ---- 6. chunkReload waits ------------------------------------------------------------------------------------------
console.log("=== chunkReload does not reload while an import runs ===");
{
  let reloads = 0;
  const session = new Map();
  const store = { getItem: (k) => session.get(k) ?? null, setItem: (k, v) => session.set(k, v) };
  globalThis.window = { location: { pathname: "/teacher/schedule", search: "", hash: "", reload: () => { reloads++; } } };
  const srv = server({ uploadMs: 4 });
  const q = tab({ store: Q.memoryLarkStore(), keep: keeper("blob"), srv });
  await q.start(ME);
  await q.add(addInput([1]));
  await until(() => jobOf(q)?.phase === "running");
  ok("running: reloadBlocked", R.reloadBlocked() && R.larkImportBusy());
  ok("a stale chunk does not reload the page", R.reloadForNewVersion(store, 1_000_000) === false && reloads === 0);
  ok("and does not spend the one reload of this URL", session.size === 0);
  await until(() => jobOf(q)?.phase === "done");
  // The reload follows the app cache being emptied (9 Dec 2026, PR 81), so it comes a moment later.
  const again = R.reloadForNewVersion(store, 1_000_100);
  await until(() => reloads > 0, 3000);
  ok("done: the next stale chunk reloads once", again === true && reloads === 1);
  q.stop();
  delete globalThis.window;
  const eb = readFileSync(resolve(repo, "src/components/ErrorBoundary.tsx"), "utf8");
  ok("the error page says an import is running and offers no home link then", /larkImportBusy\(\)/.test(eb) && /"error\.larkImport"/.test(eb) && /!busy && !lark/.test(eb));
}

// ---- 7. words ------------------------------------------------------------------------------------------------------
console.log("=== the words are true ===");
{
  const base = { id: REC, userId: ME, recordingId: REC, label: "Jupiter, 1 Dec", layouts: [layout(1), layout(2)], files: [], wanted: "run", addedAt: 0, updatedAt: 0, pausing: false, missing: ["A.WAV"], lanes: null, error: null,
    states: { 1: { kind: "working", done: 3, total: 5, note: "" }, 2: { kind: "done", chunks: 5, minutes: 20 } } };
  const lines = ["running", "queued", "checking_files", "needs_permission", "needs_files", "paused", "done", "elsewhere"].map((phase) => Q.jobLine({ ...base, phase }));
  ok("never 'in the background'", lines.every((l) => !/background/i.test(l)) && !/background/i.test(Q.LARK_KEEP_APP_OPEN));
  ok("says what pauses it", /sleeps/.test(Q.LARK_KEEP_APP_OPEN) && /browser is closed/.test(Q.LARK_KEEP_APP_OPEN));
  ok("counts parts on the server", /8 of 10 parts on the server/.test(lines[0]), lines[0]);
  ok("no toast while on the page for a running import; one when it is left", Q.toastFor({ ...base, phase: "running" }, true) === null && Q.toastFor({ ...base, phase: "running" }, false)?.action === "open");
  ok("a toast key does not change as parts land", Q.toastKey({ ...base, phase: "running" }) === Q.toastKey({ ...base, phase: "running", states: { 1: { kind: "working", done: 4, total: 5, note: "" } } }));
  const ws = readFileSync(resolve(repo, "src/lib/lessonWorkspace.ts"), "utf8");
  ok("the lesson step no longer says leaving the page stops it", !/leaving or reloading that page stops it/.test(ws));
}

// ---- 8. wiring -----------------------------------------------------------------------------------------------------
console.log("=== the wiring ===");
{
  const app = readFileSync(resolve(repo, "src/App.tsx"), "utf8");
  const after = app.slice(app.indexOf("<AfterSignIn>"), app.indexOf("</AfterSignIn>"));
  ok("LarkImportsBoot is mounted once, inside AfterSignIn beside HighlightUploadsBoot", /<LarkImportsBoot \/>/.test(after) && app.split("<LarkImportsBoot />").length === 2);
  const panel = readFileSync(resolve(repo, "src/components/recorder/LarkImport.tsx"), "utf8");
  ok("the panel is a view: it does not run the pipeline itself", !/runLarkPipeline|LarkWorkerPool|new Worker/.test(panel) && /larkImports\.add/.test(panel));
  ok("the panel no longer blocks leaving it", !/beforeunload/.test(panel));
  const boot = readFileSync(resolve(repo, "src/components/recorder/LarkImportsBoot.tsx"), "utf8");
  ok("the Boot retries on online and visibilitychange and warns before closing a running import", /"online"/.test(boot) && /visibilitychange/.test(boot) && /beforeunload/.test(boot));
  ok("the Boot lets a stuck job go every minute", /setInterval\(\(\) => larkImports\.tick\(\), 60_000\)/.test(boot));
  const wiring = readFileSync(resolve(repo, "src/lib/larkImports/index.ts"), "utf8");
  ok("the app's queue asks for its lock through tabLock (the holder keeps it across a restart)", /tryLock = makeTabLock\(/.test(wiring) && !/locks\.request\(/.test(wiring));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
