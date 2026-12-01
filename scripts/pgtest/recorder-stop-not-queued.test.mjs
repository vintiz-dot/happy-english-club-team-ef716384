// A Stop does not wait behind the upload queue (1 Dec 2026).
//
//   node scripts/pgtest/recorder-stop-not-queued.test.mjs
//
// Real case: capture closed 21:10, a backlog kept one drive() pass running for
// two hours, the Stop was sent only after it (23:02), the server answered
// "stopped after the lesson window" and abandoned a recording whose 394 chunks
// were all confirmed. The Stop is now sent by Recorder.stopSoon() beside the
// pass. What must still hold: no Stop before the server's start and pre-start,
// a Stop that is ALREADY too late still waits for the uploads (ruling (b)),
// one Stop at a time and never again once answered, and a write made from an
// older copy cannot bring an answered Stop back.
import { loadRecorder } from "../recorder/load-recorder.mjs";
import { createFakeServer, BUCKET as FAKE_BUCKET } from "../recorder/fake-recorder-server.mjs";
import { makeClient } from "../recorder/fake-supabase-client.mjs";

const R = await loadRecorder();
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => { const g = JSON.stringify(got), w = JSON.stringify(want); ok(n, g === w, g === w ? "" : `got ${g}, want ${w}`); };
let seed = 1;
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, n = 400) => { for (let i = 0; i < n; i++) { if (await f()) return true; await sleep(5); } return false; };
void FAKE_BUCKET;

const CLASS = "11111111-1111-4111-8111-111111111111";
const TEACHER = "22222222-2222-4222-8222-222222222222";
const OTHER = "33333333-3333-4333-8333-333333333333";
let clock = Date.parse("2026-11-12T09:55:00.000Z");
const now = () => clock;

function world(o = {}) {
  const server = createFakeServer({ now });
  server.addUser(TEACHER, ["teacher"]);
  server.addUser(OTHER, ["teacher"]);
  server.addClass(CLASS, { teachers: [TEACHER], ...o.cls });
  const sid = o.sid ?? crypto.randomUUID();
  const start = o.start ?? clock + 5 * 60000;
  server.addSession(sid, { class_id: CLASS, start, end: start + (o.lessonMs ?? 90 * 60000), teacher_id: TEACHER });
  const client = (uid) => makeClient((q) => server.handle(q, uid));
  const tc = client(TEACHER);
  return { server, sid, client, tc, backend: R.supabaseBackend(tc) };
}
const E = (w, endTime = "18:30") => ({ sessionId: w.sid, classId: CLASS, date: "2026-11-12", startTime: "17:00", endTime });

/** A capture source that plays two known signals, batch by batch, on the fake clock. */
class FakeSource {
  constructor(sampleRate = 48000) {
    this.sampleRate = sampleRate; this.contextState = "running"; this.lastFrame = 0;
    this.onBatch = null; this.onTick = null; this.onTrackEnded = null;
    this.fwd = false; this.open = false; this.played = { teacher: [], room: [] }; this.playedFrom = 0;
    this.devices = [
      { deviceId: "lapel-1", groupId: "g-lapel", label: "Microphone (2- USB Audio Device)", kind: "audioinput" },
      { deviceId: "s500-1", groupId: "g-s500", label: "Echo Cancelling Speakerphone (Anker PowerConf S500)", kind: "audioinput" },
    ];
    this.dead = { teacher: false, room: false }; this.reopenFails = 0;
    // B1: a dead / suspended context delivers nothing (no batches, no ticks, the frame count stands still).
    this.stalled = false; this.resumeHeals = false; this.rebuildHeals = true; this.rebuilds = 0; this.resumes = 0;
    this.onStateChange = null; this.onDeviceChange = null; this.clip = false;
  }
  get contextStateNow() { return this.stalled ? "suspended" : "running"; }
  // resumeLies: the context says "running" while nothing arrives (a dead worklet).
  async resume() { this.resumes++; if (this.resumeHeals) this.stalled = false; return this.resumeLies ? true : !this.stalled; }
  async rebuild() { this.rebuilds++; if (this.rebuildHeals) this.stalled = false; return !this.stalled; }
  async listDevices() { return this.devices; }
  async openTracks(ids) {
    this.opens = (this.opens ?? 0) + 1;
    if (this.holdOpen) await this.holdOpen;   // 19 Nov 2026: Chrome holds getUserMedia until the page has focus
    this.open = true;
    const t = (role, id) => ({ role, deviceId: id, label: this.devices.find((d) => d.deviceId === id).label, groupId: this.devices.find((d) => d.deviceId === id).groupId,
      requested: R.buildConstraints(id, {}), applied: { deviceId: id, echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1, sampleRate: 48000 }, notHonoured: [] });
    return { teacher: t("teacher", ids.teacher), room: t("room", ids.room) };
  }
  async reopen(role, id) {
    if (this.reopenFails-- > 0) throw new Error("NotFoundError");
    const d = this.devices.find((x) => x.deviceId === id);
    if (!d) throw new Error(`NotFoundError: no device ${id}`);
    this.dead[role] = false; this.reopenedWith = id;
    return { role, deviceId: id, label: d.label, groupId: d.groupId, requested: R.buildConstraints(id, {}), notHonoured: [],
      applied: { deviceId: id, echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1, sampleRate: 48000, reopened: true } };
  }
  closeTracks() { this.open = false; }
  forward(on) { this.fwd = on; }
  timestamp() { return { contextTime: this.lastFrame / this.sampleRate, performanceNow: performance.now() }; }
  /** Play `seconds` of audio: 2048-frame batches, the clock moving with them. */
  async play(seconds, rec, every = 40, { advance = true } = {}) {
    const n = 2048, batches = Math.round((seconds * this.sampleRate) / n);
    for (let i = 0; i < batches; i++) {
      if (advance) clock += (n / this.sampleRate) * 1000;
      if (this.stalled) {
        // Nothing from the audio side; the page's 1 s interval still runs.
        if (i % 24 === 0) rec.tick();
        if (i % every === 0) await rec.settle();
        continue;
      }
      if (this.fwd && this.open) {
        const t = Float32Array.from({ length: n }, (_, k) => this.dead.teacher ? 0 : this.clip ? (k % 2 ? 1 : -1) : 0.3 * Math.sin((this.lastFrame + k) / 9) + (rnd() - 0.5) * 0.05);
        const r = Float32Array.from({ length: n }, (_, k) => this.dead.room ? 0 : 0.1 * Math.sin((this.lastFrame + k) / 23) + (rnd() - 0.5) * 0.02);
        this.played.teacher.push({ frame: this.lastFrame, x: t }); this.played.room.push({ frame: this.lastFrame, x: r });
        const f = this.lastFrame; this.lastFrame += n;
        this.onBatch?.({ frame: f, teacher: t, room: r, missing: [false, false] });
      } else this.lastFrame += n;
      if (i % 12 === 0) this.onTick?.(this.lastFrame, this.lastFrame / this.sampleRate);
      if (i % every === 0) await rec.settle();
    }
    await rec.settle();
  }
  /** What a track should hold from absolute frame `from`, as 16-bit. */
  expected(track, from, frames) {
    const all = new Int16Array(frames); let p = 0;
    for (const { frame, x } of this.played[track]) {
      const i16 = new Int16Array(x.length); R.floatToInt16(x, i16);
      for (let k = 0; k < x.length && p < frames; k++) if (frame + k >= from) all[p++] = i16[k];
    }
    return all.subarray(0, p);
  }
  async close() {}
}

const profile = { version: 1, installId: "inst-1", userId: TEACHER, teacher: { deviceId: "lapel-1", groupId: "g-lapel", label: "Microphone (2- USB Audio Device)" }, room: { deviceId: "s500-1", groupId: "g-s500", label: "Echo Cancelling Speakerphone (Anker PowerConf S500)" }, checks: {}, verifiedAt: null };

function recorder(w, store, source, extra = {}) {
  const r = new R.Recorder({ backend: w.backend, store, source, userId: TEACHER, installId: "inst-1", profile, chunkMs: 10000, now, perfNow: now, autoTick: false, useLocks: false, ...extra });
  const errors = [], states = [];
  r.on("error", (e) => errors.push(e));
  r.on("state", (s) => states.push(s.state));
  return { r, errors, states };
}


/** A backend whose uploads wait for a gate and whose Stop calls are counted. */
function gated(w) {
  const g = { open: true, waiting: 0, stops: [], uploads: 0, log: [] };
  const wait = () => new Promise((res) => { g.waiting++; const t = setInterval(() => { if (g.open) { clearInterval(t); g.waiting--; res(); } }, 2); });
  const backend = new Proxy(w.backend, { get(t, k) {
    if (k === "upload") return async (...a) => { g.log.push("upload-start"); if (!g.open) await wait(); g.uploads++; const r = await t.upload(...a); g.log.push("upload-end"); return r; };
    if (k === "stop") return async (...a) => { g.stops.push({ at: clock, uploadsDone: g.uploads, waiting: g.waiting }); g.log.push("stop"); return t.stop(...a); };
    const v = t[k]; return typeof v === "function" ? v.bind(t) : v;
  } });
  return { g, backend };
}
const startLesson = async (lessonMs, endTime) => {
  clock = Date.parse("2026-11-12T09:55:00.000Z");
  const w = world({ lessonMs });
  const { g, backend } = gated(w);
  w.backend = backend;
  const store = new R.MemoryStore(), src = new FakeSource();
  const t = recorder(w, store, src);
  await t.r.prepare();
  const row = await t.r.arm(E(w, endTime));
  t.r.tick(); await t.r.settle();
  return { w, g, store, src, ...t, row };
};

console.log("=== a Stop mid-backlog reaches the server while the uploads are still queued ===");
{
  const { w, g, store, src, r, row } = await startLesson(90 * 60000, "18:30");
  await src.play(35, r);
  ok("setup: the lesson is recording and its uploads kept up", r.state === "recording" && w.server.chunkRows(row.id).every((c) => c.confirmed_at));
  g.open = false;                                   // the network now crawls: nothing is confirmed any more
  void src.play(40, r, 1e9);                        // more chunks than a pass will move (its final settle waits for the gate)
  await until(() => g.waiting > 0);
  const stopP = r.stop();                           // the teacher presses Stop
  const sent = await until(() => g.stops.length > 0);
  ok("backend.stop is called while uploads are still blocked", sent && g.waiting > 0, JSON.stringify(g.stops));
  const open = (await store.listChunks(row.id)).filter((c) => c.state !== "confirmed").length;
  ok("and a backlog of chunks is still unconfirmed at that moment", open >= 2, String(open));
  eq("the server has the recording stopped (uploading), not abandoned", w.server.recordings.get(row.id).status, "uploading");
  const loc = await store.getRecording(row.id);
  ok("the Stop is recorded as answered locally", loc.stopPending === false && loc.serverStatus === "uploading", JSON.stringify([loc.stopPending, loc.serverStatus]));
  // Two more asks while the pass is blocked, and a write from a copy older than the answer.
  await Promise.all([r.stopSoon(row.id), r.stopSoon(row.id)]); r.tick();
  await store.putRecording({ ...loc, stopPending: true, serverStatus: "recording", stopAttempts: 0, phase: "stopped" });
  const after = await store.getRecording(row.id);
  ok("a stale copy (stopPending true) written afterwards cannot bring the Stop back", after.stopPending === false && after.serverStatus === "uploading", JSON.stringify([after.stopPending, after.serverStatus]));
  g.open = true;
  await stopP; await r.settle(); r.tick(); await r.settle();
  eq("the lesson completes after the backlog drains", [w.server.recordings.get(row.id).status, r.state], ["complete", "complete"]);
  eq("exactly one Stop call in all", g.stops.length, 1);
  const rows = w.server.chunkRows(row.id);
  ok("every chunk confirmed", rows.length >= 4 && rows.every((c) => c.confirmed_at));
  await r.stopSoon(row.id); await r.settle();
  eq("a Stop asked for after it was answered is never sent", g.stops.length, 1);
  await r.dispose();
}

console.log("=== a failed Stop is retried by tick() beside the blocked pass, only after its backoff ===");
{
  const { w, g, store, src, r, row } = await startLesson(90 * 60000, "18:30");
  await src.play(25, r);
  w.server.failNext("update:class_recordings", 1);   // the first Stop fails (a flaky network)
  g.open = false;
  void src.play(30, r, 1e9);
  await until(() => g.waiting > 0);
  const stopP = r.stop();
  await until(() => g.stops.length >= 1);
  await sleep(30);
  const loc1 = await store.getRecording(row.id);
  ok("a Stop that failed stays pending, with a backoff set", loc1.stopPending === true && (loc1.stopAttempts ?? 0) === 1 && (loc1.stopNextAt ?? 0) > clock, JSON.stringify([loc1.stopPending, loc1.stopAttempts, loc1.stopNextAt]));
  r.tick(); await sleep(30);
  eq("not sent again before stopNextAt, even by tick() during the running pass", g.stops.length, 1);
  clock = loc1.stopNextAt + 1500;
  r.tick();                                         // stopNextAt passed: tick sends it beside the blocked pass
  const retried = await until(() => g.stops.length >= 2);
  ok("once stopNextAt has passed, tick() sends the Stop beside the blocked pass", retried && g.waiting > 0, JSON.stringify(g.stops));
  g.open = true; await stopP; await r.settle(); r.tick(); await r.settle();
  eq("two Stop calls in all (the failed one and its retry), then complete", [g.stops.length, w.server.recordings.get(row.id).status], [2, "complete"]);
  await r.dispose();
}

console.log("=== no early Stop: nothing is sent before the server's start and the pre-start ===");
{
  clock = Date.parse("2026-11-12T09:55:00.000Z");
  const w = world();
  const { g, backend } = gated(w);
  const store = new R.MemoryStore(), src = new FakeSource();
  w.backend = backend;
  const { r } = recorder(w, store, src);
  await r.prepare();
  const row = await r.arm(E(w));
  const rec0 = await store.getRecording(row.id);
  await store.putRecording({ ...rec0, phase: "stopped", stopPending: true, stopReason: "manual", startedAtServer: undefined, clientEndedAt: new Date(clock).toISOString() });
  await r.stopSoon(row.id);
  eq("startedAtServer not set: stopSoon sends nothing", g.stops.length, 0);
  const rec1 = await store.getRecording(row.id);
  await store.putRecording({ ...rec1, startedAtServer: rec1.startedAtServer ?? clock, preStartMs: 1500, preStartAcked: false, preStartNextAt: clock + 60000 });
  await r.stopSoon(row.id);
  eq("pre-start not acknowledged (and not due again): stopSoon sends nothing", g.stops.length, 0);
  await r.dispose();
}

console.log("=== the tooLate rule stays: a Stop already too late waits for the uploads ===");
{
  const { w, g, store, src, r, row } = await startLesson(60000, "17:01");
  await src.play(25, r);
  g.open = false;
  void src.play(15, r, 1e9);
  await until(() => g.waiting > 0);
  const closes = Date.parse(w.server.recordings.get(row.id).capture_closes_at);
  clock = closes + 30 * 60000;                      // the window and the late allowance are over
  const stopP = r.stop();
  await sleep(150); r.tick(); await sleep(150);
  eq("no Stop while the uploads are blocked and the Stop is already too late", g.stops.length, 0);
  g.open = true;
  await stopP; await r.settle(); r.tick(); await r.settle();
  eq("it is sent once, after the uploads", g.stops.length, 1);
  const i = g.log.lastIndexOf("stop"), j = g.log.lastIndexOf("upload-end");
  ok("the Stop came after the last upload finished", i > j, `stop at ${i}, last upload-end at ${j}`);
  const rows = w.server.chunkRows(row.id), local = await store.listChunks(row.id);
  ok("every local chunk is on the server", rows.length === local.length && rows.every((c) => c.confirmed_at), `${rows.length}/${local.length}`);
  await r.dispose();
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
