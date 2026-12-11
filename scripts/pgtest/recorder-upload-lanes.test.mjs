// The class recorder's upload lanes and per-leg timings (owner, 1 Dec 2026).
//
//   node scripts/pgtest/recorder-upload-lanes.test.mjs
//
// Why: a 30 s chunk took 5-9 s from registered to confirmed on a good day and 90 s to 50 minutes on
// bad evenings, because the uploader moved ONE chunk at a time per track and a failed step held the
// whole track behind its backoff; on 1 Dec the room track's registration lagged a median 422 s behind
// the chunks, and the device-takeover rule closes a recording that registers nothing for 120 s.
//
// The uploader (src/lib/recorder/uploader.ts), bundled with esbuild, against a scripted backend whose
// every call can be held, slowed or failed per chunk:
//   - registration is its own lane: in seq order, never past a hole, and prompt while every upload
//     lane is stalled;
//   - a slow chunk does not hold later ones; a failing one retries on its own backoff (capped at 15 s);
//   - HALTING stops every lane; TRACK_ENDING at k starts nothing >= k; a read-back mismatch refuses one
//     chunk; not_in_storage at confirm puts it back to registered; offline ends the pass;
//   - lanes halve on a failed try and grow back by one per confirmed chunk, 1 to 3, and never more
//     legs (byte arrays) in flight per track than that;
//   - the timings (uploadStats.ts): percentiles, errors, throughput, lag, the screen's line; saved into
//     client_info.upload_stats at most every 2 minutes and once when a stopped recording is all sent,
//     keeping the row's other keys (supabaseBackend against the fake server).
import { createHash } from "node:crypto";
import { bundleRecorder } from "../recorder/load-recorder.mjs";
import { createFakeServer } from "../recorder/fake-recorder-server.mjs";
import { makeClient } from "../recorder/fake-supabase-client.mjs";

// Bundled in memory (a data: URL), so nothing is written anywhere.
const load = async (entry) => import(`data:text/javascript;base64,${Buffer.from(await bundleRecorder({ entry })).toString("base64")}`);
const R = await load("index.ts");
const S = await load("uploadStats.ts");

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => { const g = JSON.stringify(got), w = JSON.stringify(want); ok(n, g === w, g === w ? "" : `got ${g}, want ${w}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 3000) => { const t = Date.now(); for (;;) { if (await f()) return true; if (Date.now() - t > ms) return false; await sleep(2); } };
const gate = () => { let open; const p = new Promise((r) => { open = r; }); return { p, open }; };
const sha = (b) => createHash("sha256").update(b).digest("hex");
const iso = (ms) => new Date(ms).toISOString();
const MIN = 60000;

const transient = () => new R.RecorderError("server_unavailable", "The server did not answer properly: it is tried again", { retryable: true });
const halting = () => new R.RecorderError("server_refused", "This recording is abandoned and takes no more audio", { refusal: "recording_closed" });
const afterStop = () => new R.RecorderError("server_refused", "This audio is from after Stop: refused", { refusal: "after_stop" });
const afterWindow = () => new R.RecorderError("server_refused", "This audio is from after the lesson window: it is refused", { refusal: "after_window" });
const offline = () => new R.RecorderError("offline", "No connection: it will be sent when the network is back", { retryable: true });
const notInStorage = () => new R.RecorderError("server_refused", "The file is not in storage: keep the local copy", { refusal: "not_in_storage", retryable: true });

const T0 = Date.parse("2026-12-01T10:00:00Z");
function recording(id, o = {}) {
  return {
    id, ownerUserId: "u1", classId: "c1", sessionId: "s1", format: "flac", chunkMs: 30000, sampleRate: 16000, purpose: "lesson",
    serverStatus: "recording", phase: o.phase ?? "capturing", scheduledStart: iso(T0), scheduledEnd: iso(T0 + 90 * MIN),
    captureOpensAt: iso(T0 - 5 * MIN), captureClosesAt: iso(T0 + 100 * MIN), sessionDate: "2026-12-01", minBytesPerSec: 0,
    clockToleranceMs: 15000, maxDurationMs: 105 * MIN, lateAfterMs: 10 * MIN, startedAtServer: iso(T0), preStartMs: 0, preStartAcked: true,
    tracks: ["teacher", "room"].map((track) => ({ track, deviceId: "d", deviceLabel: "mic", deviceHash: "h", groupHash: "g", requestedConstraints: {}, appliedSettings: {}, notHonoured: [], framesCaptured: 0, framesWritten: 0 })),
    anchors: [], discontinuities: [], installId: "i1", appVersion: "test", userAgent: "node", createdAt: T0, updatedAt: T0,
  };
}
const bytesOf = (track, seq) => Uint8Array.from({ length: 400 + seq }, (_, i) => (i * 7 + seq * 13 + (track === "room" ? 5 : 0)) & 255);
/** A chunk cut now: `captured`, or already `registered` (its row on the server) to start at the upload. */
async function addChunk(store, recId, track, seq, o = {}) {
  const bytes = bytesOf(track, seq);
  const state = o.state ?? "captured";
  const meta = {
    recordingId: recId, track, seq, startFrame: seq * 480000, endFrame: (seq + 1) * 480000, sampleRate: 16000, tStartMs: seq * 30000, tEndMs: (seq + 1) * 30000,
    byteSize: bytes.length, sha256: sha(bytes), mime: "audio/flac", ext: "flac", encoding: "fixed", state, attempts: o.attempts ?? 0, createdAt: o.createdAt ?? Date.now(),
    ...(state === "captured" ? {} : { chunkId: `${track}-${seq}`, storagePath: `c1/${recId}/${track}/${seq}.flac`, registeredAt: o.registeredAt ?? Date.now() }),
  };
  await store.addChunk(meta, bytes);
}
async function world(id = "r1", o = {}) {
  const store = new R.MemoryStore();
  await store.putRecording(recording(id, o));
  return store;
}
const states = async (store, id, track) => (await store.listChunks(id)).filter((c) => c.track === track).sort((a, b) => a.seq - b.seq).map((c) => c.state);

/**
 * A backend whose calls are logged in order (`log`: op, track, seq, n) and can be held, slowed or failed
 * per chunk through `hook.<op>(track, seq, tryNumber)`. `inflight` counts uploads + read-backs per track:
 * the legs that hold a chunk's bytes.
 */
function scripted() {
  const b = { objects: new Map(), log: [], n: 0, regs: [], confirms: [], inflight: { teacher: 0, room: 0 }, maxInflight: { teacher: 0, room: 0 }, tries: new Map(), hook: {} };
  const parse = (path) => { const m = /\/(teacher|room)\/(\d+)\.flac$/.exec(path); return [m[1], Number(m[2])]; };
  const tryNo = (k) => { const v = (b.tries.get(k) ?? 0) + 1; b.tries.set(k, v); return v; };
  const note = (op, track, seq) => b.log.push({ op, track, seq, n: ++b.n });
  const hold = (t) => { b.inflight[t]++; b.maxInflight[t] = Math.max(b.maxInflight[t], b.inflight[t]); };
  b.backend = {
    async registerChunk(a) {
      note("register", a.track, a.seq);
      const n = tryNo(`register|${a.track}|${a.seq}`);
      await b.hook.register?.(a.track, a.seq, n);
      b.regs.push(`${a.track}${a.seq}`);
      return { chunk_id: `${a.track}-${a.seq}`, storage_path: `c1/${a.recording}/${a.track}/${a.seq}.flac`, already_registered: false, confirmed: false, late: false, below_floor: false };
    },
    async upload(path, bytes) {
      const [t, s] = parse(path);
      note("upload", t, s); hold(t);
      try {
        const n = tryNo(`upload|${t}|${s}`);
        await b.hook.upload?.(t, s, n);
        if (b.objects.has(path)) return "already";
        b.objects.set(path, bytes.slice());
        return "stored";
      } finally { b.inflight[t]--; }
    },
    async download(path) {
      const [t, s] = parse(path);
      note("download", t, s); hold(t);
      try {
        const n = tryNo(`download|${t}|${s}`);
        const swap = await b.hook.download?.(t, s, n);
        const have = b.objects.get(path);
        if (!have) throw notInStorage();
        return swap ?? have.slice();
      } finally { b.inflight[t]--; }
    },
    async confirmChunk(id) {
      const [t, s] = id.split("-");
      note("confirm", t, Number(s));
      const n = tryNo(`confirm|${t}|${s}`);
      await b.hook.confirm?.(t, Number(s), n);
      b.confirms.push(`${t}${s}`);
      return true;
    },
  };
  return b;
}
function uploader(store, b, o = {}) {
  const errors = [], chunks = [];
  const up = new R.Uploader(store, b.backend, {
    rescanMs: 5, maxBackoffMs: 30, random: () => 0.5,
    onError: (e, c) => errors.push({ e, c: c ? { track: c.track, seq: c.seq } : null }), onChunk: (c) => chunks.push({ track: c.track, seq: c.seq, state: c.state }), ...o,
  });
  return { up, errors, chunks };
}
/** Pass after pass, as the controller's ticks would, until nothing is pending. */
async function drain(up, id, gapMs = 20, max = 60) {
  let p = await up.run(id);
  for (let i = 0; i < max && p.pending > 0 && !p.halted && !p.offline; i++) { await sleep(gapMs); p = await up.run(id); }
  return p;
}

console.log("=== registration keeps up while every upload lane is stalled (coordinator, 1 Dec 2026) ===");
{
  const store = await world();
  for (let s = 0; s < 3; s++) await addChunk(store, "r1", "teacher", s);
  const b = scripted();
  const g = gate();
  b.hook.upload = async () => { await g.p; };          // every upload hangs until released
  const { up } = uploader(store, b, { rescanMs: 20 });
  const run = up.run("r1");
  ok("chunks 0-2 registered", await until(() => b.regs.length === 3));
  ok("three uploads of the track stalled", await until(() => b.inflight.teacher === 3));
  const delays = [];
  for (let s = 3; s < 8; s++) {
    await sleep(15);
    await addChunk(store, "r1", "teacher", s);           // a chunk cut while the pass is stuck on its uploads
    const t = Date.now();
    delays.push((await until(() => b.regs.includes(`teacher${s}`), 2000)) ? Date.now() - t : Infinity);
  }
  ok("every newly cut chunk was registered within moments, with all lanes stalled", delays.every((d) => d < 400), delays.join(", ") + " ms");
  eq("registered in seq order", b.regs, [0, 1, 2, 3, 4, 5, 6, 7].map((s) => `teacher${s}`));
  eq("and still only the three stalled uploads in flight (no fourth lane)", b.inflight.teacher, 3);
  g.open();
  const p = await run;
  eq("released: the pass sends everything and ends", [p.confirmed, p.pending], [8, 0]);
}
{
  // The same with the lanes backing off instead of hanging: one upload holds the pass open, the rest fail and wait.
  const store = await world();
  for (let s = 0; s < 3; s++) await addChunk(store, "r1", "teacher", s);
  const b = scripted();
  const g = gate();
  b.hook.upload = async (t, s) => { if (s === 0) await g.p; else throw transient(); };
  const { up } = uploader(store, b, { rescanMs: 20, maxBackoffMs: 2000 });
  const run = up.run("r1");
  ok("chunks 0-2 registered", await until(() => b.regs.length === 3));
  const delays = [];
  for (let s = 3; s < 6; s++) {
    await addChunk(store, "r1", "teacher", s);
    const t = Date.now();
    delays.push((await until(() => b.regs.includes(`teacher${s}`), 2000)) ? Date.now() - t : Infinity);
  }
  ok("registration does not wait for the failing uploads' backoff", delays.every((d) => d < 400), delays.join(", ") + " ms");
  g.open();
  await run;
  b.hook.upload = null;
  const p = await drain(up, "r1", 50, 100);
  eq("and everything is sent once the uploads work", [p.confirmed, p.pending], [6, 0]);
}
{
  // A registration that fails: the chunks after it wait (seq order), the uploads do not.
  const store = await world();
  for (let s = 0; s < 5; s++) await addChunk(store, "r1", "teacher", s);
  const b = scripted();
  b.hook.register = async (t, s, n) => { if (s === 2 && n <= 2) throw transient(); };
  b.hook.upload = async () => { await sleep(3); };
  const { up } = uploader(store, b);
  const p = await drain(up, "r1");
  const regCalls = b.log.filter((x) => x.op === "register").map((x) => x.seq);
  ok("chunk 3 was never sent for registration before chunk 2 was registered", regCalls.indexOf(3) > regCalls.lastIndexOf(2), regCalls.join(","));
  eq("first registrations reached the server in seq order", b.regs, [0, 1, 2, 3, 4].map((s) => `teacher${s}`));
  ok("chunks 0 and 1 were uploaded while chunk 2's registration was failing", b.log.findIndex((x) => x.op === "upload" && x.seq === 0) < b.log.findIndex((x) => x.op === "register" && x.seq === 3));
  eq("all confirmed", [p.confirmed, p.pending], [5, 0]);
}

console.log("=== a hole: k+1 is never registered while k is missing ===");
{
  const store = await world();
  for (const s of [0, 1, 3, 4]) await addChunk(store, "r1", "teacher", s);
  const b = scripted();
  let held = true;
  const { up, errors } = uploader(store, b, { isHeld: (id, t, s) => held && t === "teacher" && s === 2 });
  await up.run("r1");
  eq("chunk 2 still held in memory: 0 and 1 registered, nothing above the gap", b.regs, ["teacher0", "teacher1"]);
  ok("and 0 and 1 are uploaded meanwhile", b.confirms.includes("teacher0") && b.confirms.includes("teacher1"));
  held = false;
  await up.run("r1");
  const rec = await store.getRecording("r1");
  eq("chunk 2 never stored: 3 and 4 are never registered, the track ends at 2", [b.regs, (await states(store, "r1", "teacher")).slice(2), rec.tracks.find((t) => t.track === "teacher").refusedFromSeq], [["teacher0", "teacher1"], ["refused", "refused"], 2]);
  ok("the hole was reported", errors.some((x) => x.e.code === "local_store_failed"));
}

console.log("=== a slow chunk does not hold the later ones ===");
{
  const store = await world();
  for (let s = 0; s < 6; s++) await addChunk(store, "r1", "teacher", s);
  const b = scripted();
  const g = gate();
  b.hook.upload = async (t, s) => { if (s === 0) await g.p; else await sleep(3); };
  const { up } = uploader(store, b);
  const run = up.run("r1");
  const later = await until(() => [1, 2, 3, 4, 5].every((s) => b.confirms.includes(`teacher${s}`)));
  ok("chunks 1-5 confirmed while chunk 0's upload is still on its way", later && !b.confirms.includes("teacher0"), b.confirms.join(","));
  ok("never more than 3 uploads / read-backs of the track at once (bytes in memory)", b.maxInflight.teacher === 3, String(b.maxInflight.teacher));
  g.open();
  const p = await run;
  eq("then chunk 0 too, in the same pass", [b.confirms.includes("teacher0"), p.confirmed, p.pending], [true, 6, 0]);
}

console.log("=== a failing chunk retries on its own backoff while the later ones confirm ===");
{
  const store = await world();
  for (let s = 0; s < 6; s++) await addChunk(store, "r1", "teacher", s, { state: "registered" });
  const b = scripted();
  b.hook.upload = async (t, s, n) => { if (s === 1 && n <= 3) throw transient(); };
  const { up, errors } = uploader(store, b, { maxBackoffMs: 80 });
  const p = await drain(up, "r1");
  eq("chunk 1 was tried four times", b.tries.get("upload|teacher|1"), 4);
  ok("chunks 2-5 were confirmed before chunk 1", ["teacher2", "teacher3", "teacher4", "teacher5"].every((k) => b.confirms.indexOf(k) < b.confirms.indexOf("teacher1")), b.confirms.join(","));
  eq("each failed try was reported with its chunk", errors.filter((x) => x.c?.seq === 1).length, 3);
  eq("all six confirmed in the end", [p.confirmed, p.pending], [6, 0]);
}
{
  const store = await world();
  await addChunk(store, "r1", "teacher", 0, { state: "registered", attempts: 12 });
  const b = scripted();
  b.hook.upload = async () => { throw transient(); };
  const up = new R.Uploader(store, b.backend, { random: () => 1 });
  const t = Date.now();
  await up.run("r1");
  const c = (await store.listChunks("r1"))[0];
  ok("the default backoff is capped at 15 s (was 60 s)", c.nextAttemptAt - t <= 15000 + 100 && c.nextAttemptAt - t >= 15000 - 100, `${c.nextAttemptAt - t} ms`);
}

console.log("=== HALTING stops every lane of the recording ===");
{
  const store = await world();
  for (const track of ["teacher", "room"]) for (let s = 0; s < 6; s++) await addChunk(store, "r1", track, s, { state: "registered" });
  const b = scripted();
  let haltAt = Infinity;
  b.hook.upload = async (t, s) => { await sleep(4); if (t === "teacher" && s === 1) { haltAt = b.n; throw halting(); } };
  const { up } = uploader(store, b);
  const p = await up.run("r1");
  eq("the pass reports the halt", p.halted, "recording_closed");
  const after = b.log.filter((x) => x.n > haltAt);
  ok("no call of either track started after it", after.length === 0, JSON.stringify(after));
  ok("what was not sent stays pending", p.pending > 0, String(p.pending));
}

console.log("=== a TRACK_ENDING refusal at seq k starts nothing >= k ===");
{
  const store = await world();
  for (let s = 0; s < 6; s++) await addChunk(store, "r1", "teacher", s, { state: "registered" });
  for (let s = 0; s < 3; s++) await addChunk(store, "r1", "room", s, { state: "registered" });
  const b = scripted();
  const refused = gate();
  b.hook.upload = async (t, s) => {
    if (t !== "teacher") return;
    if (s === 2) {
      // Refused once the lanes have moved on to chunks 3 and 4 (whose uploads finish only after it).
      await until(() => b.log.some((x) => x.op === "upload" && x.track === "teacher" && x.seq === 4));
      setTimeout(refused.open, 20);
      throw afterStop();
    }
    if (s === 3 || s === 4) await refused.p;
  };
  const { up } = uploader(store, b);
  const p = await up.run("r1");
  const rec = await store.getRecording("r1");
  eq("no read-back or confirm of chunk 2 or later", b.log.filter((x) => x.track === "teacher" && x.seq >= 2 && (x.op === "download" || x.op === "confirm")).length, 0);
  ok("chunk 5 was never started", !b.log.some((x) => x.track === "teacher" && x.seq === 5));
  eq("teacher: 0 and 1 confirmed, 2 onwards refused, the track ends at 2", [await states(store, "r1", "teacher"), rec.tracks.find((t) => t.track === "teacher").refusedFromSeq], [["confirmed", "confirmed", "refused", "refused", "refused", "refused"], 2]);
  ok("every chunk from 2 carries the refusal", (await store.listChunks("r1")).filter((c) => c.track === "teacher" && c.seq >= 2).every((c) => c.refusal === "after_stop"));
  eq("the room track is not touched", [await states(store, "r1", "room"), rec.tracks.find((t) => t.track === "room").refusedFromSeq ?? null], [["confirmed", "confirmed", "confirmed"], null]);
  eq("nothing left pending", p.pending, 0);
}
{
  // At registration (the server's own refusals happen there): later chunks are never registered.
  const store = await world();
  for (let s = 0; s < 5; s++) await addChunk(store, "r1", "teacher", s);
  const b = scripted();
  b.hook.register = async (t, s) => { if (s === 2) throw afterWindow(); };
  const { up } = uploader(store, b);
  await up.run("r1");
  eq("refused at registration of 2: 3 and 4 are never sent, 0 and 1 are", [b.regs, await states(store, "r1", "teacher")], [["teacher0", "teacher1"], ["confirmed", "confirmed", "refused", "refused", "refused"]]);
}

console.log("=== a read-back mismatch refuses only that chunk ===");
{
  const store = await world();
  for (let s = 0; s < 4; s++) await addChunk(store, "r1", "teacher", s, { state: "registered" });
  const b = scripted();
  b.hook.download = async (t, s) => { if (s === 1) { const x = bytesOf(t, s); x[0] ^= 0xff; return x; } };
  const { up, errors } = uploader(store, b);
  const p = await up.run("r1");
  const c1 = (await store.listChunks("r1")).find((c) => c.seq === 1);
  eq("chunk 1 refused as readback_mismatch, the others confirmed", [await states(store, "r1", "teacher"), c1.refusal], [["confirmed", "refused", "confirmed", "confirmed"], "readback_mismatch"]);
  ok("never confirmed what did not round-trip", !b.log.some((x) => x.op === "confirm" && x.seq === 1));
  ok("the track does not end there", (await store.getRecording("r1")).tracks.find((t) => t.track === "teacher").refusedFromSeq === undefined);
  ok("reported", errors.some((x) => x.e.refusal === "readback_mismatch") && p.refused === 1);
}

console.log("=== not_in_storage at confirm puts the chunk back to registered ===");
{
  const store = await world();
  for (let s = 0; s < 3; s++) await addChunk(store, "r1", "teacher", s, { state: "registered" });
  const b = scripted();
  b.hook.confirm = async (t, s, n) => { if (s === 1 && n === 1) throw notInStorage(); };
  const { up } = uploader(store, b, { maxBackoffMs: 400 });
  await up.run("r1");
  const c1 = (await store.listChunks("r1")).find((c) => c.seq === 1);
  eq("after the first pass: back to registered, one attempt, the others confirmed", [c1.state, c1.attempts, await states(store, "r1", "teacher")], ["registered", 1, ["confirmed", "registered", "confirmed"]]);
  const p = await drain(up, "r1", 50);
  eq("later: uploaded again (already there) and confirmed", [b.tries.get("upload|teacher|1"), p.confirmed], [2, 3]);
}

console.log("=== offline ends the pass ===");
{
  const store = await world();
  for (let s = 0; s < 6; s++) await addChunk(store, "r1", "teacher", s, { state: "registered" });
  const b = scripted();
  let offAt = Infinity;
  b.hook.upload = async (t, s) => { await sleep(5); if (s === 1) { offAt = b.n; throw offline(); } };
  const { up } = uploader(store, b);
  const p = await up.run("r1");
  ok("the pass says offline and leaves the rest pending", p.offline && p.pending > 0, `${p.offline} ${p.pending}`);
  eq("no call started after it", b.log.filter((x) => x.n > offAt).length, 0);
}

console.log("=== lanes: halved by a failed try, one more per confirmed chunk, 1 to 3 ===");
{
  const store = await world();
  for (let s = 0; s < 10; s++) await addChunk(store, "r1", "teacher", s, { state: "registered" });
  const b = scripted();
  const failed = gate(), release2 = gate();
  const starts = new Map();   // `${seq}|${try}` -> [lanes when it started, other legs of the track in flight]
  let afterFail = null;
  const { up } = uploader(store, b, { maxBackoffMs: 600 });   // chunk 0 retries well after the others (Windows timers are coarse)
  b.hook.upload = async (t, s, n) => {
    starts.set(`${s}|${n}`, [up.lanes("r1").teacher, b.inflight.teacher - 1]);
    if (s === 0 && n === 1) { await sleep(2); failed.open(); throw transient(); }
    if (s === 1) { await failed.p; await sleep(5); afterFail = up.lanes("r1").teacher; }
    if (s === 2) { await failed.p; await release2.p; }
    if (s === 3) release2.open();
  };
  eq("3 lanes per track to begin with", up.lanes("r1"), { teacher: 3, room: 3 });
  const p = await drain(up, "r1");
  // Chunks 1 and 2 were on their way when chunk 0 failed: 3 -> 1, chunk 1 confirmed: 2 (chunk 3 starts beside chunk 2),
  // chunk 2 or 3 confirmed: 3.
  eq("after the failed try 3 -> 1; chunk 3 started at 2; chunk 4 at 3", [afterFail, starts.get("3|1")?.[0], starts.get("4|1")?.[0]], [1, 2, 3]);
  ok("chunk 3 started beside one leg only (chunk 2), not the two that were in flight", starts.get("3|1")?.[1] === 1, JSON.stringify(starts.get("3|1")));
  ok("never above 3 lanes, nor more than 3 legs of the track in flight", [...starts.values()].every(([l, f]) => l <= 3 && f < 3) && b.maxInflight.teacher <= 3);
  eq("all sent, 3 lanes again", [p.confirmed, up.lanes("r1").teacher], [10, 3]);
}

console.log("=== the timings: uploadStats.ts (pure) ===");
{
  eq("nearest-rank percentiles", [S.percentile([1, 2, 3, 4], 50), S.percentile(Array.from({ length: 20 }, (_, i) => i + 1), 95), S.percentile([7], 95), S.percentile([], 50)], [2, 19, 7, null]);
  const c = new S.UploadStatsCollector();
  for (let i = 1; i <= 100; i++) c.sample("upload", i * 10, T0 + i);
  c.error("confirm", "x".repeat(300), T0 + 200);
  c.error("confirm", "The file is not in storage: keep the local copy", T0 + 201);
  const s = c.summary(T0 + 1000);
  eq("per step: n, p50, p95, max", s.steps.upload, { n: 100, p50: 500, p95: 950, max: 1000, errors: 0, lastError: null });
  eq("failures counted with the last message", [s.steps.confirm.errors, s.steps.confirm.lastError, s.steps.confirm.n, s.retries], [2, "The file is not in storage: keep the local copy", 0, 2]);
  const k = new S.UploadStatsCollector({ keep: 10 });
  for (let i = 1; i <= 100; i++) k.sample("readback", i * 10, T0);
  k.error("readback", "y".repeat(300), T0);
  const ks = k.summary(T0).steps.readback;
  eq("percentiles over the latest samples kept, n and max over all", [ks.n, ks.p50, ks.max, ks.lastError.length], [100, 950, 1000, 200]);
  const t = new S.UploadStatsCollector();
  for (let i = 0; i <= 20; i++) t.confirmed(T0 + i * 15000, 6000);
  eq("throughput: 21 confirms over 5 minutes = 4.2 a minute", t.summary(T0 + 300000).confirmedPerMin, 4.2);
  eq("only the last 5 minutes count", t.summary(T0 + 601000).confirmedPerMin, 0);
  const young = new S.UploadStatsCollector();
  young.confirmed(T0, 5000);
  eq("not stated before 30 s have been watched", young.summary(T0 + 20000).confirmedPerMin, null);
  eq("lag: now minus the oldest chunk not yet on the server (0 when none, null when not given)",
    [t.summary(T0 + 300000, { oldestOpenAt: T0 + 210000 }).lagMs, t.summary(T0, { oldestOpenAt: null }).lagMs, t.summary(T0).lagMs], [90000, 0, null]);
  const base = new S.UploadStatsCollector().summary(T0);
  const st = (o) => ({ ...base, ...o, steps: { ...base.steps, ...(o.steps ?? {}) } });
  const line = S.uploadStatsLine(st({ chunk: { n: 30, p50: 6100, p95: 9000, max: 12000 }, retries: 2, lagMs: 20000,
    steps: { upload: { n: 30, p50: 1500, p95: 3000, max: 4000, errors: 2, lastError: "x" }, readback: { n: 30, p50: 3900, p95: 5000, max: 6000, errors: 0, lastError: null } } }));
  eq("the screen's line", line, { tone: "info", text: "Upload 6.1 s per chunk · slowest: read-back 3.9 s · 2 retries" });
  eq("behind by 2 minutes or more: said, as a warning", S.uploadStatsLine(st({ chunk: { n: 3, p50: 42000, p95: 42000, max: 42000 }, retries: 1, lagMs: 240000 })),
    { tone: "warn", text: "Upload 42 s per chunk · 1 retry · 4 min behind" });
  eq("nothing measured yet: no line", [S.uploadStatsLine(base), S.uploadStatsLine(null), S.uploadStatsLine(undefined)], [null, null, null]);
  eq("short durations", ["0.4 s", "6.1 s", "42 s", "3 min"].map((x) => x), [S.durationShort(400), S.durationShort(6100), S.durationShort(42000), S.durationShort(180000)]);
}

console.log("=== the timings, measured by the uploader ===");
{
  // One chunk at a time on a virtual clock that the backend moves, so every leg's time is exact.
  let vt = T0 + 60 * MIN;
  const vnow = () => vt;
  const store = await world();
  const b = scripted();
  const ms = { register: 100, upload: [1000, 1500, 1500, 4000, 1500], download: 3900, confirm: 700 };
  b.hook.register = async () => { vt += ms.register; };
  b.hook.upload = async (t, s) => { vt += ms.upload[s]; };
  b.hook.download = async () => { vt += ms.download; };
  b.hook.confirm = async (t, s, n) => { vt += ms.confirm; if (s === 4 && n === 1) throw transient(); };
  const { up } = uploader(store, b, { now: vnow, perfNow: vnow, maxLanes: 1, maxBackoffMs: 2000 });
  for (let s = 0; s < 4; s++) { await addChunk(store, "r1", "teacher", s, { createdAt: vt }); await up.run("r1"); vt += 30000; }
  let p = await up.progress("r1");
  eq("register / upload / read-back / confirm: n, p50, p95, max", ["register", "upload", "readback", "confirm"].map((k) => { const x = p.stats.steps[k]; return [k, x.n, x.p50, x.p95, x.max]; }),
    [["register", 4, 100, 100, 100], ["upload", 4, 1500, 4000, 4000], ["readback", 4, 3900, 3900, 3900], ["confirm", 4, 700, 700, 700]]);
  eq("the hash is timed too", p.stats.steps.hash.n, 4);
  eq("registered -> confirmed per chunk", [p.stats.chunk.n, p.stats.chunk.p50, p.stats.chunk.max], [4, 6100, 8600]);
  ok("confirmed per minute is stated", typeof p.stats.confirmedPerMin === "number" && p.stats.confirmedPerMin > 0, String(p.stats.confirmedPerMin));
  eq("nothing waiting: no lag", p.stats.lagMs, 0);
  eq("UploadProgress.stats is what the screen words", S.uploadStatsLine(p.stats)?.text, "Upload 6.1 s per chunk · slowest: read-back 3.9 s");
  await addChunk(store, "r1", "teacher", 4, { createdAt: vt - 90000 });
  p = await up.progress("r1");
  eq("lag: the oldest chunk not yet confirmed", p.stats.lagMs, 90000);
  await up.run("r1");
  vt += 5000;
  p = await up.run("r1");
  eq("a failed confirm: counted, with its message, and the chunk still confirmed on the next try", [p.stats.steps.confirm.errors, p.stats.steps.confirm.lastError, p.stats.retries, p.confirmed], [1, transient().message, 1, 5]);
  eq("the line counts the retry", S.uploadStatsLine(p.stats)?.text, "Upload 6.1 s per chunk · slowest: read-back 3.9 s · 1 retry");
  eq("lanes in the stats", p.stats.lanes, { teacher: 1, room: 1 });
}

console.log("=== the timings reach the server: at most every 2 minutes, and once when all is sent ===");
{
  let vt = T0 + 60 * MIN;
  const vnow = () => vt;
  const store = await world();
  const b = scripted();
  const saves = [];
  let refuse = false;
  b.backend.saveUploadStats = async (id, s) => { if (refuse) throw new Error("Failed to fetch"); saves.push({ id, at: vt, s: JSON.parse(JSON.stringify(s)) }); };
  const { up } = uploader(store, b, { now: vnow, perfNow: vnow });
  const step = async (seq, advance) => { vt += advance; await addChunk(store, "r1", "teacher", seq, { createdAt: vt }); await up.run("r1"); await sleep(5); };
  await step(0, 0);
  eq("the first pass that measured something saves", saves.length, 1);
  await step(1, 30000);
  await step(2, 30000);
  eq("not again within 2 minutes", saves.length, 1);
  await step(3, 70000);
  eq("again once 2 minutes have passed", saves.length, 2);
  ok("what is saved: the summary, for this recording, with no chunk ids or paths", saves[1].id === "r1" && saves[1].s.steps.upload.n === 4 && !/c1\/r1|teacher-/.test(JSON.stringify(saves[1].s)));
  const rec = await store.getRecording("r1");
  await store.putRecording({ ...rec, phase: "stopped" });
  await step(4, 10000);
  eq("a stopped recording with nothing left pending: saved at once (the last figures)", [saves.length, saves[2].s.steps.upload.n], [3, 5]);
  await up.run("r1"); await sleep(5);
  eq("and not again while nothing changed", saves.length, 3);
  refuse = true;
  vt += 5 * MIN;
  await addChunk(store, "r1", "teacher", 5, { createdAt: vt });
  let threw = null;
  try { await up.run("r1"); } catch (e) { threw = e; }
  ok("a failed save is ignored: the pass still ends normally", threw === null && (await up.progress("r1")).pending === 0);
}

console.log("=== supabaseBackend.saveUploadStats keeps client_info's other keys ===");
{
  let now = T0 - 5 * MIN;
  const server = createFakeServer({ now: () => now });
  const TEACHER = "22222222-2222-4222-8222-222222222222", CLASS = "11111111-1111-4111-8111-111111111111", SID = "44444444-4444-4444-8444-444444444444";
  server.addUser(TEACHER, ["teacher"]);
  server.addClass(CLASS, { teachers: [TEACHER] });
  server.addSession(SID, { class_id: CLASS, start: T0, end: T0 + 90 * MIN, teacher_id: TEACHER });
  const client = makeClient((q) => server.handle(q, TEACHER));
  const plain = R.supabaseBackend(client);
  const be = R.supabaseBackend(client, { uploadStats: true });
  ok("off for a backend made from the client alone (the engine's tests count class_recordings updates)", plain.saveUploadStats === undefined);
  ok("on where the app makes it (with the file store), or when asked", typeof be.saveUploadStats === "function"
    && typeof R.supabaseBackend(client, { files: { upload: async () => {}, download: async () => new Blob([]) } }).saveUploadStats === "function"
    && R.supabaseBackend(client, { files: { upload: async () => {}, download: async () => new Blob([]) }, uploadStats: false }).saveUploadStats === undefined);
  const row = await be.arm({ session_id: SID, format: "flac", chunk_ms: 30000, client_info: { app_version: "1.2", teacher_on_phone: false } });
  const stats1 = { chunk: { n: 3, p50: 6100, p95: 7000, max: 7000 }, retries: 0 };
  await be.saveUploadStats(row.id, stats1);
  eq("written beside the keys already there", server.recordings.get(row.id).client_info, { app_version: "1.2", teacher_on_phone: false, upload_stats: stats1 });
  const stats2 = { chunk: { n: 9, p50: 5000, p95: 8000, max: 9000 }, retries: 1 };
  await be.saveUploadStats(row.id, stats2);
  eq("a later save replaces upload_stats only", server.recordings.get(row.id).client_info, { app_version: "1.2", teacher_on_phone: false, upload_stats: stats2 });
  const other = makeClient((q) => server.handle(q, "33333333-3333-4333-8333-333333333333"));
  server.addUser("33333333-3333-4333-8333-333333333333", ["teacher"]);
  await R.supabaseBackend(other, { uploadStats: true }).saveUploadStats(row.id, { chunk: { n: 1 } }).catch(() => null);
  eq("another account writes nothing (it cannot read the row)", server.recordings.get(row.id).client_info.upload_stats, stats2);
  server.recordings.get(row.id).status = "complete";
  await be.saveUploadStats(row.id, { chunk: { n: 99 } }).catch(() => null);
  eq("a complete recording keeps what it had", server.recordings.get(row.id).client_info.upload_stats, stats2);
}

console.log("=== a register or confirm that never answers does not hold the track for good (10 Dec 2026) ===");
{
  // The RPCs go through supabase-js, which has no time limit; on 8 Dec 2026 the database froze for 21 minutes and
  // calls waited on it. A hung register held the registration lane, and the pass (shared by every later run()) with it.
  const store = await world();
  for (let s = 0; s < 3; s++) await addChunk(store, "r1", "teacher", s);
  const b = scripted();
  const never = new Promise(() => {});
  b.hook.register = async (t, s, n) => { if (s === 1 && n === 1) await never; };
  b.hook.confirm = async (t, s, n) => { if (s === 0 && n === 1) await never; };
  const { up, errors } = uploader(store, b, { callTimeoutMs: 60 });
  const first = await Promise.race([up.run("r1").then(() => "ended"), sleep(3000).then(() => "still waiting")]);
  eq("the pass ends instead of waiting for ever", first, "ended");
  ok("the cut call is said as the server not answering in time", errors.some((x) => x.e.code === "server_unavailable" && /in time/.test(x.e.message)));
  const p = await drain(up, "r1", 20, 100);
  eq("tried again: every chunk confirmed, registered in seq order", [p.confirmed, p.pending, b.regs], [3, 0, ["teacher0", "teacher1", "teacher2"]]);
}
{
  // The default is long enough for a slow evening and shorter than the 120 s with nothing registered after which the
  // server takes a recording over.
  const store = await world();
  await addChunk(store, "r1", "teacher", 0);
  const b = scripted();
  b.hook.register = async () => { await sleep(150); };
  const { up } = uploader(store, b);
  const p = await up.run("r1");
  eq("a slow register (not hung) is not cut by the default limit", [p.confirmed, b.tries.get("register|teacher|0")], [1, 1]);
}

console.log("=== a file-store 5xx / 408 / 429 is the server not answering, not a refusal (10 Dec 2026) ===");
{
  for (const m of ["Upload failed (502)", "Upload failed (503)", "Could not open the file (504)", "Upload failed (429)", "Upload failed (408)"]) {
    const e = R.fromFileStore(new Error(m), "upload");
    eq(`${m}: server_unavailable, retryable`, [e.code, e.retryable], ["server_unavailable", true]);
  }
  // "Upload failed" holds "load failed" (Safari's network error): a 403 read as "no connection" before.
  const refused = R.fromFileStore(new Error("Upload failed (403)"), "upload");
  eq("a bare 403 is not \"no connection\"; it stays retryable (no refusal the school stated)", [refused.code, refused.retryable], ["server_refused", true]);
  eq("Safari's own \"Load failed\" is still no connection", R.toRecorderError(new TypeError("Load failed")).code, "offline");
  eq("a plain status 429 / 408 on an error is retried too", [R.toRecorderError({ message: "x", status: 429 }).code, R.toRecorderError({ message: "x", statusCode: "408" }).code], ["server_unavailable", "server_unavailable"]);
  // Before: a 502 at read-back was taken for "not in storage" and the chunk was uploaded again.
  const files = { async upload() {}, async download() { throw new Error("Could not open the file (502)"); } };
  const client = { storage: { from: () => ({ async download() { return { data: null, error: { message: "Object not found" } }; } }) } };
  const be = R.supabaseBackend(client, { files });
  const err = await be.download("c1/r1/teacher/000000.flac").catch((e) => e);
  eq("a 502 at read-back is retried as a read-back, not sent back to the upload", [err.code, err.refusal ?? null], ["server_unavailable", null]);
  // The read from Supabase after the file service failed has a time limit too (supabase-js has none).
  const hung = { storage: { from: () => ({ download: () => new Promise(() => {}) }) } };
  const be2 = R.supabaseBackend(hung, { files, fallbackReadMs: 50 });
  const t0 = Date.now();
  const err2 = await Promise.race([be2.download("c1/r1/teacher/000000.flac").catch((e) => e), sleep(3000).then(() => "still waiting")]);
  eq("a hung fallback read gives up and says the file service's failure", [err2?.code, Date.now() - t0 < 2000], ["server_unavailable", true]);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
