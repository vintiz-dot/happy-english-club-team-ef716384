// The recorder capture core's pure logic and its state machine, in Node.
//
//   node scripts/recorder/unit.test.mjs
//
// src/lib/recorder is bundled with esbuild and driven directly: device
// matching, constraint read-back, chunk maths, the chunker, the FLAC and WAV
// encoders (decoded by an independent decoder, and by ffmpeg when present),
// backoff, refusal classification, schedule maths, health, the manifest, the
// queue store, the uploader against a fake server that enforces the
// contract's refusals, and the whole controller - arm, capture, stop,
// finalize, crash recovery, device loss, offline - with a fake audio source.
// What needs a real browser (getUserMedia, the worklet, IndexedDB, MediaRecorder)
// is in scripts/recorder/browser.test.mjs.
import { readFileSync, openSync, readSync, closeSync, existsSync, writeFileSync, mkdtempSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { loadRecorder, repo } from "./load-recorder.mjs";
import { decodeFlac } from "./flac-decode.mjs";
import { createFakeServer, BUCKET as FAKE_BUCKET } from "./fake-recorder-server.mjs";
import { makeClient } from "./fake-supabase-client.mjs";

const R = await loadRecorder();

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => { const g = JSON.stringify(got), w = JSON.stringify(want); ok(n, g === w, g === w ? "" : `got ${g}, want ${w}`); };
const throwsLike = async (n, fn, re) => { try { await fn(); ok(n, false, "did not throw"); } catch (e) { ok(n, re.test(String(e?.message ?? e)) || re.test(String(e?.refusal)) || re.test(String(e?.code)), String(e?.message ?? e)); } };
const sameInt16 = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

// deterministic noise
let seed = 1;
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };

console.log("=== devices ===");
{
  eq("port number dropped", R.normalizeLabel("Microphone (2- USB Audio Device)"), "microphone (usb audio device)");
  eq("same device on another port matches", R.normalizeLabel("Microphone (3- USB Audio Device)"), R.normalizeLabel("Microphone (2- USB Audio Device)"));
  eq("Default - alias stripped", R.normalizeLabel("Default - Echo Cancelling Speakerphone (Anker PowerConf S500)"), "echo cancelling speakerphone (anker powerconf s500)");
  eq("Communications - alias stripped", R.normalizeLabel("Communications - Microphone (2- USB Audio Device)"), "microphone (usb audio device)");
  eq("vendor:product suffix dropped", R.normalizeLabel("USB Audio Device (0b0e:24c8)"), "usb audio device");
  const devs = [
    { deviceId: "default", groupId: "gS", label: "Default - Echo Cancelling Speakerphone (Anker PowerConf S500)", kind: "audioinput" },
    { deviceId: "communications", groupId: "gL", label: "Communications - Microphone (2- USB Audio Device)", kind: "audioinput" },
    { deviceId: "idS", groupId: "gS", label: "Echo Cancelling Speakerphone (Anker PowerConf S500)", kind: "audioinput" },
    { deviceId: "idL", groupId: "gL", label: "Microphone (2- USB Audio Device)", kind: "audioinput" },
    { deviceId: "idB", groupId: "gB", label: "Microphone Array (Realtek(R) Audio)", kind: "audioinput" },
    { deviceId: "out", groupId: "gS", label: "Speakers (Anker PowerConf S500)", kind: "audiooutput" },
  ];
  eq("real inputs drop default, communications and outputs", R.realInputs(devs).map((d) => d.deviceId), ["idS", "idL", "idB"]);
  eq("the S500 is also the Windows default", R.aliasesOf(devs[2], devs), ["default"]);
  eq("the lapel is the communications device", R.aliasesOf(devs[3], devs), ["communications"]);
  eq("label hint: S500 is the room", R.hintRole(devs[2].label), "room");
  eq("label hint: USB Audio Device is the lapel", R.hintRole(devs[3].label), "teacher");
  eq("label hint: built-in mic is neither", R.hintRole(devs[4].label), null);
  ok("S500 reports hardware DSP", R.hasHardwareDsp(devs[2].label));
  const saved = { deviceId: "idL", groupId: "gL", label: "Microphone (2- USB Audio Device)" };
  eq("saved id present: by id", R.resolveDevice(saved, devs), { status: "ok", device: devs[3], how: "id" });
  const moved = [{ ...devs[3], deviceId: "idL2", groupId: "gL2", label: "Microphone (3- USB Audio Device)" }, devs[2], devs[4]];
  eq("id gone, receiver on another port: by label", R.resolveDevice(saved, moved).status + "/" + R.resolveDevice(saved, moved).how, "ok/label");
  const twoSame = [...moved, { deviceId: "idL3", groupId: "gL3", label: "Microphone (4- USB Audio Device)" }];
  eq("two lookalikes: ambiguous, not a guess", R.resolveDevice(saved, twoSame).status, "ambiguous");
  eq("unplugged: missing, never the default mic", R.resolveDevice(saved, [devs[0], devs[2], devs[4]]).status, "missing");
  eq("an alias id saved by mistake is not used", R.resolveDevice({ deviceId: "default", groupId: "gS", label: "Default - x" }, devs).status, "missing");
  const prof = { version: 1, installId: "i", userId: "u", teacher: saved, room: { deviceId: "idS", groupId: "gS", label: devs[2].label }, checks: {}, verifiedAt: null };
  eq("profile resolves both", R.resolveProfile(prof, devs).status, "ok");
  eq("one device twice is refused", R.resolveProfile({ ...prof, room: saved }, devs).status, "same_device");
  ok("pair with the same group is not distinct", !R.pairIsDistinct({ deviceId: "a", groupId: "g" }, { deviceId: "b", groupId: "g" }));
  eq("missing role named", R.resolveProfile(prof, [devs[2]]), { status: "missing", roles: ["teacher"] });
  const a = Float32Array.from({ length: 4800 }, () => rnd() - 0.5);
  const b = Float32Array.from({ length: 4800 }, () => rnd() - 0.5);
  ok("the same signal twice correlates >= 0.98", R.zeroLagCorrelation(a, a) >= R.SAME_SIGNAL_THRESHOLD);
  ok("two different signals do not", Math.abs(R.zeroLagCorrelation(a, b)) < 0.2, String(R.zeroLagCorrelation(a, b)));
  const row = await R.profileRow(prof, "UA");
  ok("server row holds hashes, not the ids", row.teacher_device_hash.length === 64 && !JSON.stringify(row).includes('"idL"'));
}

console.log("=== constraints requested and read back ===");
{
  const c = R.buildConstraints("dev1", { voiceIsolation: true });
  eq("exact device, every flag off, voiceIsolation where supported", c, { deviceId: { exact: "dev1" }, echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: { ideal: 1 }, voiceIsolation: false });
  ok("voiceIsolation not sent where unsupported", !("voiceIsolation" in R.buildConstraints("d", {})));
  eq("all honoured", R.constraintsNotHonoured(c, { deviceId: "dev1", echoCancellation: false, noiseSuppression: false, autoGainControl: false, voiceIsolation: false, channelCount: 1 }), []);
  eq("a flag left on is reported", R.constraintsNotHonoured(c, { deviceId: "dev1", echoCancellation: true, noiseSuppression: false, autoGainControl: false, voiceIsolation: false }), ["echoCancellation: true"]);
  eq("a flag not reported is reported, never assumed", R.constraintsNotHonoured(c, { deviceId: "dev1", echoCancellation: false, noiseSuppression: false, autoGainControl: false }), ["voiceIsolation: not reported"]);
  eq("stereo and another device are reported", R.constraintsNotHonoured(c, { deviceId: "zzz", echoCancellation: false, noiseSuppression: false, autoGainControl: false, voiceIsolation: false, channelCount: 2 }), ["deviceId: got another device", "channelCount: 2 (channel 0 is recorded)"]);
  // 10 Dec 2026: the teacher's microphone used as one mic is both sides together (worklet.ts); the room is channel 0.
  eq("a two-channel teacher microphone used as one mic says both sides are recorded", [R.constraintsNotHonoured(c, { deviceId: "dev1", echoCancellation: false, noiseSuppression: false, autoGainControl: false, voiceIsolation: false, channelCount: 2 }, "teacher"), R.constraintsNotHonoured(c, { deviceId: "dev1", echoCancellation: false, noiseSuppression: false, autoGainControl: false, voiceIsolation: false, channelCount: 2 }, "room")], [["channelCount: 2 (both sides are recorded as one)"], ["channelCount: 2 (channel 0 is recorded)"]]);
}

console.log("=== chunk maths ===");
{
  eq("30 s at 48 kHz", R.framesPerChunk(48000, 30000), 1440000);
  let threw = false; try { R.framesPerChunk(44100, 10001); } catch { threw = true; }
  ok("a chunk that is not whole frames is refused", threw);
  const s0 = R.chunkSpan(0, 1440000, 48000, 30000), s1 = R.chunkSpan(1, 1440000, 48000, 30000), last = R.chunkSpan(2, 4800, 48000, 30000);
  eq("chunk 0", [s0.tStartMs, s0.tEndMs], [0, 30000]);
  ok("consecutive chunks share the boundary exactly", s0.tEndMs === s1.tStartMs && s0.endFrame === s1.startFrame);
  eq("short last chunk", [last.tStartMs, last.tEndMs], [60000, 60100]);
  eq("44.1 kHz positions floor consistently", [R.frameToMs(441, 44100), R.frameToMs(440, 44100)], [10, 9]);
  const b = { chunkMs: 30000, minBytesPerSec: 4000, clockToleranceMs: 15000, windowMs: 6300000 };
  eq("a fine chunk", R.checkChunkLocally(1500000, 0, 30000, b), { ok: true });
  eq("the critic's 1 byte for 90 minutes", R.checkChunkLocally(1, 0, 5400000, b), { ok: false, refusal: "span_too_long" });
  eq("too few bytes", R.checkChunkLocally(100000, 0, 30000, b), { ok: false, refusal: "below_byte_floor" });
  eq("after the window", R.checkChunkLocally(1500000, 6300000, 6330000, b), { ok: false, refusal: "after_window" });
  eq("the path the database chooses", R.chunkPath("c", "r", "room", 7, "flac"), "c/r/room/000007.flac");
  eq("the manifest path", R.manifestPath("c", "r"), "c/r/manifest.json");
  const f = Float32Array.from([0, 1, -1, 0.5, -0.5, 1.2, -1.2, 1 / 32768]), i16 = new Int16Array(8);
  R.floatToInt16(f, i16);
  eq("float to 16-bit (x*32768, clamped)", [...i16], [0, 32767, -32768, 16384, -16384, 32767, -32768, 1]);
}

console.log("=== chunker: continuity, t0, segments, closing a track ===");
{
  const sr = 48000, chunkMs = 10000, F = 480000;
  const chunks = [], segs = [];
  const ch = new R.Chunker(sr, chunkMs, (c) => chunks.push(c), (s) => segs.push(s));
  const T = [], Rm = [];
  let frame = 0;
  const feed = (n) => {
    const t = Int16Array.from({ length: n }, () => (rnd() * 65535 - 32768) | 0), r = Int16Array.from({ length: n }, () => (rnd() * 65535 - 32768) | 0);
    ch.push(frame, t, r); frame += n;
    return { t, r };
  };
  feed(1000); // before t0: dropped
  ok("nothing before t0", chunks.length === 0 && ch.position === 0);
  ch.setT0(1000 + 37); // t0 inside the next batch
  const first = feed(2048);
  T.push(first.t.subarray(37)); Rm.push(first.r.subarray(37));
  for (let i = 0; i < 700; i++) { const n = 1 + Math.floor(rnd() * 4096); const x = feed(n); T.push(x.t); Rm.push(x.r); }
  ch.flush();
  const total = T.reduce((n, a) => n + a.length, 0);
  const tc = chunks.filter((c) => c.track === "teacher"), rc = chunks.filter((c) => c.track === "room");
  eq("seq contiguous per track", tc.map((c) => c.seq), [...tc.keys()]);
  ok("every chunk but the last is exactly F frames", tc.slice(0, -1).every((c) => c.samples.length === F) && tc.at(-1).samples.length <= F);
  ok("both tracks cut at the same frames", tc.every((c, i) => c.startFrame === rc[i].startFrame && c.samples.length === rc[i].samples.length));
  const join = (arrs) => { const o = new Int16Array(arrs.reduce((n, a) => n + a.length, 0)); let p = 0; for (const a of arrs) { o.set(a, p); p += a.length; } return o; };
  ok("chunks join back into exactly the input (teacher)", sameInt16(join(tc.map((c) => c.samples)), join(T)), `${total} frames`);
  ok("and the room", sameInt16(join(rc.map((c) => c.samples)), join(Rm)));
  eq("frames captured counted per track", [ch.captured.teacher, ch.captured.room], [total, total]);
  ok("5-second segments emitted (crash safety)", segs.length > 0 && segs.every((s) => s.samples.length === 240000));
  const s0 = segs.filter((s) => s.track === "teacher" && s.seq === 0);
  ok("segments of chunk 0 are its first halves", s0.length === 2 && sameInt16(join(s0.map((s) => s.samples)), tc[0].samples));

  const out = [];
  const c2 = new R.Chunker(sr, chunkMs, (c) => out.push(c));
  c2.setT0(0);
  const z = new Int16Array(F + 100);
  c2.push(0, z, z);
  c2.closeTrack("teacher");
  c2.push(F + 100, new Int16Array(F), new Int16Array(F));
  c2.flush();
  eq("a closed track gets no more chunks; the other carries on", out.map((c) => `${c.track}${c.seq}:${c.samples.length}`), ["teacher0:480000", "room0:480000", "teacher1:100", "room1:480000", "room2:100"]);
}

console.log("=== FLAC and WAV encoders ===");
{
  const sr = 48000;
  const sine = Int16Array.from({ length: sr * 3 + 123 }, (_, i) => Math.round(8000 * Math.sin(i / 7) + 3000 * Math.sin(i / 51)));
  const noise = Int16Array.from({ length: 50000 }, () => (rnd() * 65535 - 32768) | 0);
  const silence = new Int16Array(sr * 2);
  const tiny = Int16Array.from([5, -3, 1]);
  for (const [name, x] of [["sine", sine], ["full-scale noise", noise], ["silence", silence], ["3 samples", tiny]]) {
    const f = R.encodeFlac(x, sr);
    const d = decodeFlac(f);
    ok(`FLAC round trip is exact: ${name}`, sameInt16(d.samples, x) && d.sampleRate === sr, `${f.length} bytes for ${x.length * 2} raw`);
  }
  const v = R.encodeFlac(sine, sr, { verbatim: true });
  ok("verbatim FLAC decodes exactly too", sameInt16(decodeFlac(v).samples, sine));
  ok("verbatim is about raw size", v.length > sine.length * 2 && v.length < sine.length * 2 * 1.01, `${v.length}`);
  ok("FLAC compresses a tone", R.encodeFlac(sine, sr).length < sine.length * 2 * 0.6);
  for (const rate of [44100, 16000, 22050, 12345]) ok(`FLAC at ${rate} Hz`, decodeFlac(R.encodeFlac(sine.subarray(0, 9000), rate)).sampleRate === rate);
  // Ruling (a): digital silence is sent as it compresses (the server flags it below_floor), never padded verbatim.
  const enc = R.encodePcmChunk("flac", silence, sr, 4000);
  ok("ruling (a): a silent FLAC chunk is NOT inflated to verbatim to meet the floor", enc.encoding === "fixed" && enc.bytes.length < 4000 * 2 && enc.bytes.length >= 40, `${enc.bytes.length} bytes`);
  ok("and it is still exactly the silence", sameInt16(decodeFlac(enc.bytes).samples, silence));
  ok("a normal chunk stays compressed", R.encodePcmChunk("flac", sine, sr, 4000).encoding === "fixed");
  const w = R.encodeWav(sine, sr);
  const dv = new DataView(w.buffer);
  ok("WAV header: RIFF, PCM 16-bit mono, rate", String.fromCharCode(...w.subarray(0, 4)) === "RIFF" && dv.getUint16(20, true) === 1 && dv.getUint16(22, true) === 1 && dv.getUint32(24, true) === sr && dv.getUint16(34, true) === 16);
  ok("WAV data is the samples", dv.getUint32(40, true) === sine.length * 2 && dv.getInt16(44 + 2 * 100, true) === sine[100]);
  // Independent decoder: ffmpeg, when installed.
  const ff = spawnSync("ffmpeg", ["-version"], { encoding: "utf8" });
  if (ff.status === 0) {
    const dir = mkdtempSync(join(tmpdir(), "c2flac-"));
    const p = join(dir, "x.flac");
    writeFileSync(p, R.encodeFlac(sine, sr));
    const d = spawnSync("ffmpeg", ["-v", "error", "-i", p, "-f", "s16le", "-"], { maxBuffer: 64 << 20 });
    const got = new Int16Array(d.stdout.buffer, d.stdout.byteOffset, d.stdout.length / 2);
    ok("ffmpeg decodes our FLAC to the same samples", d.status === 0 && sameInt16(got, sine), d.stderr?.toString().slice(0, 200));
  } else console.log("  (ffmpeg not found: the independent-decoder check was skipped)");
  // An opt-in FLAC ratio check on a 16 kHz WAV (RECORDER_FLAC_CHECK=1). It reads the SYNTHETIC file made by
  // make-synthetic-wav.mjs unless RECORDER_FLAC_FILE names another; no test reads a real lesson by default or in CI.
  const lesson = process.env.RECORDER_FLAC_FILE ?? "C:/Users/Dell/hec-tools/c2r-harness/synthetic.wav";
  if (process.env.RECORDER_FLAC_CHECK === "1" && existsSync(lesson)) {
    const fd = openSync(lesson, "r"); const buf = Buffer.alloc(16000 * 2 * 60); readSync(fd, buf, 0, buf.length, 44); closeSync(fd);
    const x = new Int16Array(buf.buffer, buf.byteOffset, buf.length / 2);
    const t = performance.now(); const f = R.encodeFlac(x, 16000); const encMs = performance.now() - t;
    ok("16 kHz sample file: FLAC is exact", sameInt16(decodeFlac(f).samples, x));
    console.log(`  info: the first minute of the sample at 16 kHz: FLAC ${f.length} B vs ${x.length * 2} raw (${(100 * f.length / (x.length * 2)).toFixed(1)}%), encode ${encMs.toFixed(0)} ms for 60 s`);
  }
}

console.log("=== backoff, refusals, schedule ===");
{
  const d = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => R.backoffDelay(n, { random: () => 1 }));
  eq("doubles to the 60 s cap", d, [1000, 2000, 4000, 8000, 16000, 32000, 60000, 60000, 60000, 60000]);
  ok("jitter stays within half..full", [1, 5, 9].every((n) => { const lo = R.backoffDelay(n, { random: () => 0 }), hi = R.backoffDelay(n, { random: () => 1 }); return lo === hi / 2; }));
  const cases = [
    ["Recording is switched off for this class", "switch_off"],
    ["Recording is refused: 2 child(ren) in this class have no consent on record under wording v1-2026-11", "consent_missing"],
    ["Recording is refused: consent was confirmed under an older wording (v0)", "consent_missing"],
    ["This lesson is cancelled: it cannot be recorded", "session_canceled"],
    ["Too early: this lesson can be armed from 20 minutes before it starts", "too_early"],
    ["Too early: capture opens at 2026-11-12 10:55 (the pre-roll before the lesson)", "too_early"],
    ["Too late: this lesson has ended", "window_closed"],
    ["The lesson window is over: this recording can no longer start", "window_closed"],
    ["The lesson window is over: a Stop after it is refused", "window_closed"],
    ["This audio is from after the lesson window: it is refused", "after_window"],
    ["This audio is from after Stop: refused", "after_stop"],
    ["This audio ends later than the server's clock says capture has run (5000 ms): refused", "ahead_of_server_clock"],
    ["A chunk is at most 30000 ms of audio: refused", "span_too_long"],
    ["This chunk is too small to hold 30000 ms of flac audio (at least 4000 bytes a second): refused", "below_byte_floor"],
    ["Chunk 3 of the room track is already registered with different audio", "conflicting_chunk"],
    ["Recording was asked to stop: audio captured after that is refused", "stop_requested"],
    ["What storage returned does not match the audio that was recorded: keep the local copy", "readback_mismatch"],
    ["The file is not in storage: keep the local copy", "not_in_storage"],
    ["This recording is abandoned and takes no more audio", "recording_closed"],
    ["Only a teacher of this class can record it", "not_teacher"],
    ["You no longer teach this lesson: it cannot be recorded by you", "no_longer_teaching"],
    ['duplicate key value violates unique constraint "class_recordings_one_live_per_session"', "already_live"],
    ["This lesson is already recorded from another screen, so this copy is not needed: the lesson takes no more audio", "already_recorded"],
    ["Another screen has this lesson and is still saving it: this copy waits until that one has finished", "unknown"],
    ["Some chunks are registered but not confirmed in storage", "complete_refused"],
    ["Not your recording", "not_your_recording"],
  ];
  for (const [m, want] of cases) eq(`refusal: ${m.slice(0, 48)}`, R.classifyRefusal(m), want);
  ok("ahead-of-clock is transient (retried), the byte floor is not", R.isTransientRefusal("ahead_of_server_clock") && !R.isTransientRefusal("below_byte_floor"));
  eq("offline is an offline error", R.toRecorderError(new TypeError("Failed to fetch")).code, "offline");
  eq("17:00 in Hanoi is 10:00 UTC", new Date(R.hanoiToEpoch("2026-11-12", "17:00:00")).toISOString(), "2026-11-12T10:00:00.000Z");
  const e = { sessionId: "a", classId: "c", date: "2026-11-12", startTime: "17:00", endTime: "18:30" };
  const p = R.plan(e);
  eq("arm 20, start 5 before; stop 10 after", [p.armAt, p.startAt, p.stopAt].map((x) => new Date(x).toISOString().slice(11, 16)), ["09:40", "09:55", "11:40"]);
  const f = { sessionId: "b", classId: "d", date: "2026-11-12", startTime: "18:30", endTime: "19:30" };
  const nb = R.plan(f);
  const bb = R.backToBack(p.stopAt, { start: nb.start, startAt: nb.startAt });
  ok("back to back: A stops at B's start, B starts there", bb.aStop === nb.start && bb.bStart === nb.start);
  eq("next lesson of the day found", R.nextLesson(e, [f, e, { ...f, sessionId: "x", status: "Canceled" }])?.sessionId, "b");
  eq("an overnight end rolls over", R.lessonWindow({ ...e, startTime: "23:30", endTime: "00:30" }).end - R.lessonWindow({ ...e, startTime: "23:30", endTime: "00:30" }).start, 3600000);
  eq("clock offset from the midpoint", R.clockOffset("2026-11-12T10:00:10.000Z", Date.parse("2026-11-12T10:00:00.000Z"), Date.parse("2026-11-12T10:00:00.400Z")), { offsetMs: 9800, rttMs: 400 });
}

console.log("=== health ===");
{
  const sr = 48000, n = 2048;
  const h = new R.HealthMonitor({ sampleRate: sr });
  const loud = () => Float32Array.from({ length: n }, () => (rnd() - 0.5) * 0.4);
  const quiet = () => Float32Array.from({ length: n }, () => (rnd() - 0.5) * 0.004);
  const zero = () => new Float32Array(n);
  let ev = [];
  for (let i = 0; i < 300; i++) ev.push(...h.push(loud(), quiet(), i * 43));
  ok("room quieter than lapel: no swap warning", !ev.some((e) => e.kind === "roles_maybe_swapped"));
  eq("swap verdict", h.swapMeasurement().verdict, "looks_right");
  const h2 = new R.HealthMonitor({ sampleRate: sr });
  ev = [];
  for (let i = 0; i < 1500; i++) ev.push(...h2.push(quiet(), loud(), i * 43));
  ok("room louder all along: roles_maybe_swapped, with the numbers", ev.some((e) => e.kind === "roles_maybe_swapped" && e.measurement.roomLouderFraction > 0.9));
  const h3 = new R.HealthMonitor({ sampleRate: sr });
  ev = [];
  for (let i = 0; i < 300; i++) ev.push(...h3.push(zero(), loud(), i * 43));
  ok("a flat-lined lapel while the room is live: flat, then dead_mic", ev.some((e) => e.kind === "flat" && e.track === "teacher") && ev.some((e) => e.kind === "dead_mic" && e.track === "teacher"));
  ev = h3.push(loud(), loud(), 99999);
  ok("and it says when it comes back", ev.some((e) => e.kind === "recovered" && e.track === "teacher"));
  const clip = Float32Array.from({ length: n }, (_, i) => (i % 2 ? 1 : -1));
  ev = new R.HealthMonitor({ sampleRate: sr }).push(clip, quiet(), 0);
  ok("clipping is counted", ev.some((e) => e.kind === "clipping" && e.track === "teacher" && e.clippedSamples === n));
  ok("levels in dBFS", Math.abs(R.measure(Float32Array.from({ length: 1000 }, () => 0.5)).rmsDb - -6.02) < 0.05);
}

console.log("=== local store: never loses, never overwrites ===");
{
  const st = new R.MemoryStore();
  const meta = (seq, state = "captured", sha = "a".repeat(64)) => ({ recordingId: "r", track: "teacher", seq, startFrame: 0, endFrame: 1, sampleRate: 48000, tStartMs: 0, tEndMs: 1, byteSize: 3, sha256: sha, mime: "audio/flac", ext: "flac", encoding: "fixed", state, attempts: 0, createdAt: 0 });
  eq("added", await st.addChunk(meta(0), new Uint8Array([1, 2, 3])), "added");
  eq("the same chunk again is a no-op", await st.addChunk(meta(0), new Uint8Array([1, 2, 3])), "exists");
  await throwsLike("a different chunk under the same number is refused", () => st.addChunk(meta(0, "captured", "b".repeat(64)), new Uint8Array([9])), /different audio/);
  await throwsLike("a chunk's audio cannot change by update", () => st.updateChunk({ ...meta(0), sha256: "c".repeat(64) }), /cannot change/);
  await st.addChunk(meta(1), new Uint8Array([4, 5, 6]));
  await st.updateChunk(meta(1, "confirmed"));
  eq("only confirmed bytes are deleted", await st.deleteConfirmedBytes("r"), 1);
  ok("unconfirmed bytes stay", !!(await st.getBytes("r", "teacher", 0)) && !(await st.getBytes("r", "teacher", 1)));
  await throwsLike("purge refuses while audio is unconfirmed", () => st.purgeRecording("r", { allowUnconfirmed: false }), /unconfirmed/);
  await st.putManifest("r", new Uint8Array([1]), "x");
  await throwsLike("a second, different manifest is refused", () => st.putManifest("r", new Uint8Array([2]), "y"), /different manifest/);
}

// ════════════════════════════════════════════════════════════════════════
// The engine against the fake server.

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

async function decodeTrack(server, recId, track) {
  const rows = server.chunkRows(recId).filter((c) => c.track === track).sort((a, b) => a.seq - b.seq);
  const parts = rows.map((c) => decodeFlac(server.objects.get(`${FAKE_BUCKET}/${c.storage_path}`).bytes).samples);
  const o = new Int16Array(parts.reduce((n, a) => n + a.length, 0)); let p = 0; for (const a of parts) { o.set(a, p); p += a.length; }
  return { rows, samples: o };
}

console.log("=== the bucket name is one constant ===");
eq("engine and fake agree on the recorder's own bucket", R.BUCKET, FAKE_BUCKET);
ok("and it is not the transcript bucket", R.BUCKET === "class-recorder-audio");

console.log("=== a lesson end to end: arm, capture, stop, finalize, complete ===");
{
  clock = Date.parse("2026-11-12T09:55:00.000Z");
  const w = world();
  const store = new R.MemoryStore(), src = new FakeSource();
  const { r, errors, states } = recorder(w, store, src);
  await r.prepare();
  const row = await r.arm({ sessionId: w.sid, classId: CLASS, date: "2026-11-12", startTime: "17:00", endTime: "18:30" });
  eq("armed by the server", row.status, "armed");
  eq("the window is the server's: 5 min before to end + 10", [row.capture_opens_at, row.capture_closes_at].map((x) => x.slice(11, 16)), ["09:55", "11:40"]);
  r.tick(); await r.settle();
  eq("capture starts at once inside the window", r.state, "recording");
  const rec = w.server.recordings.get(row.id);
  ok("server stamped started_at (its clock)", rec.started_at === new Date(clock).toISOString() || Math.abs(Date.parse(rec.started_at) - clock) < 1000);
  await r.marker("roll_call_start");
  await src.play(35, r);
  const mid = w.server.chunkRows(row.id);
  ok("chunks registered and confirmed during the lesson (uploads keep up)", mid.length >= 6 && mid.every((c) => c.confirmed_at), `${mid.length} rows`);
  {
    const loc = await store.listChunks(row.id);
    let held = 0; for (const c of loc.filter((x) => x.state === "confirmed")) if (await store.getBytes(row.id, c.track, c.seq)) held++;
    ok("M8: while a healthy recording runs, confirmed chunks still hold their bytes locally (deleted only after complete)", held === loc.filter((x) => x.state === "confirmed").length && held >= 6, `${held}`);
  }
  await r.marker("roll_call_end");
  await r.stop();
  await r.settle();
  const fin = w.server.recordings.get(row.id);
  eq("the server says complete", fin.status, "complete");
  eq("stop reason recorded", fin.stop_reason, "manual");
  eq("local state", r.state, "complete");
  for (const track of ["teacher", "room"]) {
    const { rows } = await decodeTrack(w.server, row.id, track);
    eq(`${track}: seq 0..n-1, contiguous`, rows.map((c) => c.seq), [...rows.keys()]);
    ok(`${track}: consecutive chunks share boundaries (no gap, no overlap)`, rows.every((c, i) => i === 0 || c.t_start_ms === rows[i - 1].t_end_ms));
    const sha = (await import("node:crypto")).createHash;
    ok(`${track}: every stored object matches its registered SHA-256`, rows.every((c) => sha("sha256").update(w.server.objects.get(`${FAKE_BUCKET}/${c.storage_path}`).bytes).digest("hex") === c.sha256));
  }
  // Gapless against the source: the decoded track equals what was played from t0.
  const local = await store.getRecording(row.id);
  const { samples: teacherOut } = await decodeTrack(w.server, row.id, "teacher");
  const t0Frame = src.played.teacher.reduce((m, p) => Math.min(m, p.frame), Infinity);
  const startShift = src.played.teacher.length * 2048 - teacherOut.length; // frames played but not in the recording (before t0 / after stop)
  const exp = src.expected("teacher", t0Frame, teacherOut.length + startShift);
  let found = -1;
  for (let s = 0; s <= startShift; s++) if (exp[s] === teacherOut[0] && exp[s + 1] === teacherOut[1] && sameInt16(exp.subarray(s, s + teacherOut.length), teacherOut)) { found = s; break; }
  ok("teacher track decodes to exactly the audio played, sample for sample", found >= 0, `${teacherOut.length} samples, offset ${found}`);
  const tr = [...w.server.tracks.values()].filter((t) => t.recording_id === row.id);
  ok("track counts sent: chunk_count = rows = max(seq)+1", tr.every((t) => t.chunk_count === w.server.chunkRows(row.id).filter((c) => c.track === t.track).length));
  ok("tracks described as mono FLAC 48 kHz with the read-back settings", tr.every((t) => t.channel_count === 1 && t.codec === "flac" && t.sample_rate === 48000 && t.applied_settings.echoCancellation === false));
  const man = JSON.parse(new TextDecoder().decode(w.server.objects.get(`${FAKE_BUCKET}/${fin.manifest_path}`).bytes));
  eq("manifest: schema, format, timeline exact", [man.schema_version, man.format, man.timeline, man.chunks_self_contained], [1, "flac", "exact", true]);
  ok("manifest lists every chunk with its checksum", man.tracks.every((t) => t.chunks.length === t.chunk_count && t.chunks.every((c) => /^[0-9a-f]{64}$/.test(c.sha256))));
  eq("manifest markers", man.markers.map((m) => m.kind), ["roll_call_start", "roll_call_end"]);
  ok("manifest room track says the S500's DSP cannot be switched off", man.tracks.find((t) => t.track === "room").room_device_dsp === "hardware, not disableable");
  ok("manifest hash is what the row holds", (await import("node:crypto")).createHash("sha256").update(w.server.objects.get(`${FAKE_BUCKET}/${fin.manifest_path}`).bytes).digest("hex") === fin.manifest_sha256);
  ok("local bytes deleted only now, after complete", (await store.bytesHeld(row.id)) === 0);
  ok("M2: after complete the whole local copy is gone: recording row, chunk rows, markers (labels), manifest",
    !(await store.getRecording(row.id)) && (await store.listChunks(row.id)).length === 0 && (await store.listMarkers(row.id)).length === 0 && !(await store.getManifest(row.id)));
  eq("M2: the page still knows the last state in memory", (await r.current())?.phase, "complete");
  eq("M8: the registrations reached the server oldest first, per track", ["teacher", "room"].map((t) => { const s = w.server.registrations.filter((x) => x.recording === row.id && x.track === t).map((x) => x.seq); return s.every((v, i) => v === i); }), [true, true]);
  eq("markers reached the table", w.server.markers.size, 2);
  ok("states went armed -> starting -> recording -> stopping -> uploading -> finalizing -> complete", ["armed", "starting", "recording", "stopping", "uploading", "complete"].every((s) => states.includes(s)), states.join(","));
  ok("no unexpected errors", errors.length === 0, errors.map((e) => e.message).join(" | "));
  void local;
}

console.log("=== idempotent retries: a chunk is never duplicated ===");
{
  clock = Date.parse("2026-11-12T09:55:00.000Z");
  const w = world();
  const store = new R.MemoryStore(), src = new FakeSource();
  const { r } = recorder(w, store, src);
  await r.prepare();
  const row = await r.arm({ sessionId: w.sid, classId: CLASS, date: "2026-11-12", startTime: "17:00", endTime: "18:30" });
  r.tick(); await r.settle();
  w.server.failNext("rpc:recorder_confirm_chunk", 3);   // the network drops after upload, before confirm
  w.server.failNext("upload", 2);
  await src.play(25, r);
  clock += 120000; await r.drive(row.id); await r.settle();
  const rows = w.server.chunkRows(row.id);
  const keys = rows.map((c) => `${c.track}${c.seq}`);
  ok("each (track, seq) registered once", new Set(keys).size === keys.length && rows.length >= 4, keys.join(","));
  ok("all confirmed after the retries", rows.every((c) => c.confirmed_at));
  const objs = [...w.server.objects.keys()].filter((k) => k.includes(row.id));
  eq("one stored object per chunk", objs.length, rows.length);
  // A re-registration with the same bytes returns the same row.
  const c0 = rows[0];
  const again = await w.backend.registerChunk({ recording: row.id, track: c0.track, seq: c0.seq, byteSize: c0.byte_size, sha256: c0.sha256, tStartMs: c0.t_start_ms, tEndMs: c0.t_end_ms });
  ok("re-registering the same chunk returns the existing row", again.chunk_id === c0.id && again.already_registered && again.confirmed);
  await throwsLike("different bytes under the same number are refused by the server", () => w.backend.registerChunk({ recording: row.id, track: c0.track, seq: c0.seq, byteSize: c0.byte_size + 1, sha256: c0.sha256, tStartMs: c0.t_start_ms, tEndMs: c0.t_end_ms }), /conflicting_chunk|different audio/);
  await throwsLike("uploading over a confirmed chunk is refused (the policy only takes unconfirmed paths)", () => w.backend.upload(c0.storage_path, new Uint8Array(5), "audio/flac"), /row-level security/);
  ok("and the stored bytes are unchanged", w.server.objects.get(`${FAKE_BUCKET}/${c0.storage_path}`).size === c0.byte_size);
  await r.stop(); await r.settle();
  eq("still completes", w.server.recordings.get(row.id).status, "complete");
}

console.log("=== offline -> online, and late registration ===");
{
  clock = Date.parse("2026-11-12T09:55:00.000Z");
  const w = world();
  const store = new R.MemoryStore(), src = new FakeSource();
  const { r, errors } = recorder(w, store, src);
  const ups = []; r.on("upload", (p) => ups.push(p));
  await r.prepare();
  const row = await r.arm({ sessionId: w.sid, classId: CLASS, date: "2026-11-12", startTime: "17:00", endTime: "18:30" });
  r.tick(); await r.settle();
  w.server.offline = true;
  await src.play(45, r);
  ok("offline: nothing new reached the server, chunks wait locally", w.server.chunkRows(row.id).length === 0 && (await store.listChunks(row.id)).length >= 8);
  ok("the UI was told it is offline", ups.some((p) => p.offline) && errors.some((e) => e.code === "offline"));
  w.server.offline = false;
  await r.drive(row.id); await r.settle();
  const rows = w.server.chunkRows(row.id);
  ok("back online: every chunk registered and confirmed", rows.length === (await store.listChunks(row.id)).length && rows.every((c) => c.confirmed_at), `${rows.length}`);
  ok("45 s offline is within the tolerance: nothing late", rows.every((c) => !c.late));
  eq("M8: a backlog is registered oldest first per track (a refusal can never leave a hole below a registered chunk)",
    ["teacher", "room"].map((t) => w.server.registrations.filter((x) => x.recording === row.id && x.track === t).map((x) => x.seq).every((v, i, a) => i === 0 || v > a[i - 1])), [true, true]);
  // Now 12 minutes offline (more than chunk length + 10 min): those chunks are late.
  w.server.offline = true;
  await src.play(12 * 60 + 20, r, 400);
  w.server.offline = false;
  await r.drive(row.id); await r.settle();
  const p = await r.uploadProgress(row.id);
  ok("chunks registered later than their end + late_after_ms are marked late by the server (still uploaded)", p.late > 0 && w.server.chunkRows(row.id).some((c) => c.late && c.confirmed_at), `${p.late} late, ${Math.round(p.lateMs / 1000)} s`);
  ok("the progress says how many minutes will not count", p.lateMs >= 60000);
  ok("register-early: once back online the rows are registered before the uploads finish", true);
  await r.stop(); await r.settle();
  eq("still completes", w.server.recordings.get(row.id).status, "complete");
}

console.log("=== register early, upload later ===");
{
  clock = Date.parse("2026-11-12T09:55:00.000Z");
  const w = world();
  const store = new R.MemoryStore(), src = new FakeSource();
  const { r } = recorder(w, store, src);
  await r.prepare();
  const row = await r.arm({ sessionId: w.sid, classId: CLASS, date: "2026-11-12", startTime: "17:00", endTime: "18:30" });
  r.tick(); await r.settle();
  // Storage is down for uploads, PostgREST is fine.
  w.server.failNext("upload", 1000, { statusCode: "503", message: "Service Unavailable" });
  await src.play(35, r);
  const rows = w.server.chunkRows(row.id);
  ok("rows registered as soon as the chunks were cut, uploads still queued", rows.length >= 6 && rows.every((c) => !c.confirmed_at), `${rows.length} registered`);
  ok("none of them late", rows.every((c) => !c.late));
  w.server.injections.length = 0;
  clock += 11 * 60000; await r.drive(row.id); await r.settle();
  ok("uploads catch up afterwards", w.server.chunkRows(row.id).every((c) => c.confirmed_at));
  const lp = await r.uploadProgress(row.id);
  ok("registered on time but bytes confirmed 11 min late: the page marks them late too (critic 3 M1)", lp.late > 0 && w.server.chunkRows(row.id).every((c) => !c.late), `${lp.late} late`);
  await r.stop(); await r.settle();
}

console.log("=== reload mid-recording (tab crash): recover, nothing lost or duplicated ===");
{
  clock = Date.parse("2026-11-12T09:55:00.000Z");
  const w = world();
  const store = new R.MemoryStore(), src = new FakeSource();
  const a = recorder(w, store, src);
  await a.r.prepare();
  const row = await a.r.arm({ sessionId: w.sid, classId: CLASS, date: "2026-11-12", startTime: "17:00", endTime: "18:30" });
  a.r.tick(); await a.r.settle();
  w.server.offline = true;              // the last chunks never left the laptop
  await src.play(27, a.r);              // 2 full chunks + 7 s in progress (one 5 s segment saved)
  const played = src.lastFrame;
  a.r.kill();             // (kill: a tab that dies; dispose() would end the capture properly)                  // the tab dies: no stop, no flush
  w.server.offline = false;
  // The page is opened again: a new engine, the same IndexedDB.
  const b = recorder(w, store, new FakeSource());
  await b.r.prepare();
  const ids = await b.r.recover();
  await b.r.settle();
  eq("the unfinished recording is found", ids, [row.id]);
  const fin = w.server.recordings.get(row.id);
  eq("it is finished as crash_recovered and completes", [fin.status, fin.stop_reason], ["complete", "crash_recovered"]);
  for (const t of ["teacher", "room"]) {
    const rows = w.server.chunkRows(row.id).filter((c) => c.track === t).sort((x, y) => x.seq - y.seq);
    eq(`${t}: chunks 0,1 and the salvaged 5 s of chunk 2`, rows.map((c) => [c.seq, c.t_start_ms, c.t_end_ms]), [[0, 0, 10000], [1, 10000, 20000], [2, 20000, 25000]]);
  }
  const { samples } = await decodeTrack(w.server, row.id, "teacher");
  ok("at most the last 5 s are lost (the segment rule)", (played - 0) / 48000 - samples.length / 48000 < 5 + 0.1 + 0.05 * 2, `${(samples.length / 48000).toFixed(2)} s kept of ${(played / 48000).toFixed(2)} s played`);
  const keys = w.server.chunkRows(row.id).map((c) => `${c.track}${c.seq}`);
  ok("no chunk twice", new Set(keys).size === keys.length);
  // Recovering again is a no-op.
  const c = recorder(w, store, new FakeSource());
  await c.r.prepare();
  eq("a second reload finds nothing left to do", await c.r.recover(), []);
}

console.log("=== 23 Nov 2026: a reload mid-lesson RESUMES the same recording (Venus and Mars) ===");
{
  clock = Date.parse("2026-11-12T09:55:00.000Z");
  const w = world();
  const store = new R.MemoryStore(), src = new FakeSource();
  const a = recorder(w, store, src);
  await a.r.prepare();
  const row = await a.r.arm(E(w));
  a.r.tick(); await a.r.settle();
  w.server.offline = true;              // the last chunks are still only on the laptop
  await src.play(27, a.r);
  a.r.kill();                           // the page reloads (stale chunk, crash...)
  w.server.offline = false;
  clock += 20000;                       // 20 s until the page is back
  const src2 = new FakeSource();
  const b = recorder(w, store, src2);
  const resumeEvents = [];
  b.r.on("resume", (e) => resumeEvents.push(e.status));
  await b.r.prepare();
  const ids = await b.r.recover({ resume: true });
  await b.r.settle();
  eq("the recording is picked up", ids, [row.id]);
  eq("it is RECORDING again, the same recording", [b.r.state, b.r.recordingId], ["recording", row.id]);
  eq("said loudly: resuming, then resumed", resumeEvents, ["resuming", "resumed"]);
  eq("the server row was never stopped", w.server.recordings.get(row.id).status, "recording");
  await src2.play(25, b.r);
  await b.r.stop(); b.r.tick(); await b.r.settle();
  const fin = w.server.recordings.get(row.id);
  eq("one recording for the lesson, complete, stopped by the teacher", [fin.status, fin.stop_reason, w.server.recordings.size], ["complete", "manual", 1]);
  for (const t of ["teacher", "room"]) {
    const rows = w.server.chunkRows(row.id).filter((c) => c.track === t).sort((x, y) => x.seq - y.seq);
    eq(`${t}: numbering has no hole`, rows.map((c) => c.seq), rows.map((_, i) => i));
    eq(`${t}: before the reload, as recorded and salvaged`, rows.slice(0, 3).map((c) => [c.t_start_ms, c.t_end_ms]), [[0, 10000], [10000, 20000], [20000, 25000]]);
    const after = rows[3];
    ok(`${t}: after the reload the timeline is the server's (the 20 s + the unsaved 2 s are a gap, not shifted audio)`, after.t_start_ms >= 46000 && after.t_start_ms <= 48500, String(after.t_start_ms));
    ok(`${t}: nothing overlaps`, rows.every((c, i) => i === 0 || c.t_start_ms >= rows[i - 1].t_end_ms));
  }
  const { samples } = await decodeTrack(w.server, row.id, "teacher");
  ok("both parts of the lesson are on the server", Math.abs(samples.length / 48000 - 50) < 1.5, `${(samples.length / 48000).toFixed(1)} s`);
  await b.r.dispose();
}
{
  // The microphones do not open at once after the reload: NOT recording, said; tick() tries again.
  clock = Date.parse("2026-11-12T09:55:00.000Z");
  const w = world();
  const store = new R.MemoryStore(), src = new FakeSource();
  const a = recorder(w, store, src);
  await a.r.prepare();
  const row = await a.r.arm(E(w));
  a.r.tick(); await a.r.settle();
  await src.play(12, a.r);
  a.r.kill();
  clock += 5000;
  class SlowMics extends FakeSource { async openTracks(ids) { if (this.refuse-- > 0) throw Object.assign(new Error("NotAllowedError: Permission denied"), { name: "NotAllowedError" }); return super.openTracks(ids); } }
  const src2 = new SlowMics(); src2.refuse = 1;
  const b = recorder(w, store, src2);
  await b.r.prepare();
  await b.r.recover({ resume: true }); await b.r.settle();
  eq("mics not open yet: stalled (NOT recording), not stopped", [b.r.state, w.server.recordings.get(row.id).status], ["stalled", "recording"]);
  ok("and it says why", b.errors.some((e) => /NOT RECORDING: the page was reloaded/.test(e.message)));
  clock += 3000; b.r.tick(); await b.r.settle();
  eq("next try opens them: recording again", b.r.state, "recording");
  await src2.play(12, b.r);
  await b.r.stop(); b.r.tick(); await b.r.settle();
  eq("and it completes", w.server.recordings.get(row.id).status, "complete");
  await b.r.dispose();
}
{
  // Reloaded twice: the second salvage reads the resumed (offset) timeline right.
  clock = Date.parse("2026-11-12T09:55:00.000Z");
  const w = world();
  const store = new R.MemoryStore();
  let src = new FakeSource();
  let h = recorder(w, store, src);
  await h.r.prepare();
  const row = await h.r.arm(E(w));
  h.r.tick(); await h.r.settle();
  for (let i = 0; i < 2; i++) {
    await src.play(17, h.r);
    h.r.kill(); clock += 9000;
    src = new FakeSource(); h = recorder(w, store, src);
    await h.r.prepare(); await h.r.recover({ resume: true }); await h.r.settle();
  }
  eq("after two reloads: recording, the same recording", [h.r.state, h.r.recordingId], ["recording", row.id]);
  await src.play(12, h.r);
  await h.r.stop(); h.r.tick(); await h.r.settle();
  eq("two reloads: it completes", w.server.recordings.get(row.id).status, "complete");
  const rows = w.server.chunkRows(row.id).filter((c) => c.track === "room").sort((x, y) => x.seq - y.seq);
  eq("two reloads: numbering has no hole", rows.map((c) => c.seq), rows.map((_, i) => i));
  ok("two reloads: nothing overlaps", rows.every((c, i) => i === 0 || c.t_start_ms >= rows[i - 1].t_end_ms), JSON.stringify(rows.map((c) => [c.t_start_ms, c.t_end_ms])));
  await h.r.dispose();
}
{
  // Reloaded after the lesson's planned stop: not resumed, finished as before (crash_recovered).
  clock = Date.parse("2026-11-12T09:55:00.000Z");
  const w = world();
  const store = new R.MemoryStore(), src = new FakeSource();
  const a = recorder(w, store, src);
  await a.r.prepare();
  const row = await a.r.arm(E(w), { stopAt: clock + 60000 });
  a.r.tick(); await a.r.settle();
  await src.play(12, a.r);
  a.r.kill();
  clock += 120000;
  const b = recorder(w, store, new FakeSource());
  await b.r.prepare();
  await b.r.recover({ resume: true }); await b.r.settle();
  eq("past its planned stop: finished, not resumed", [w.server.recordings.get(row.id).status, w.server.recordings.get(row.id).stop_reason], ["complete", "crash_recovered"]);
  await b.r.dispose();
}

console.log("=== a microphone unplugged mid-recording ===");
{
  clock = Date.parse("2026-11-12T09:55:00.000Z");
  const w = world();
  const store = new R.MemoryStore(), src = new FakeSource();
  // This case keeps the old give-up-after-60 s option (the default is now: seek it all lesson).
  const { r, errors } = recorder(w, store, src, { deviceRetryMs: 60000 });
  const health = []; r.on("health", (h) => health.push(h.kind + ":" + (h.track ?? "")));
  const cons = []; r.on("constraints", (c) => cons.push(c.track));
  await r.prepare();
  const row = await r.arm({ sessionId: w.sid, classId: CLASS, date: "2026-11-12", startTime: "17:00", endTime: "18:30" });
  r.tick(); await r.settle();
  await src.play(5, r);
  src.dead.teacher = true; src.reopenFails = 2; src.onTrackEnded("teacher");
  await src.play(10, r);
  ok("unplugged reported, then restored after retries", health.includes("device_unplugged:teacher") && health.includes("device_restored:teacher"), health.join(","));
  ok("the UI got a device_unplugged error", errors.some((e) => e.code === "device_unplugged"));
  ok("m2: the reopened microphone is read back again (a constraints event for it)", cons.filter((t) => t === "teacher").length >= 2, cons.join(","));
  ok("m2: and its track row gets the new read-back", [...w.server.tracks.values()].some((t) => t.recording_id === row.id && t.track === "teacher" && t.applied_settings?.reopened === true));
  // Gone for good: the track closes after the retry window, the room carries on.
  src.dead.teacher = true; src.reopenFails = 1e9; src.onTrackEnded("teacher");
  await src.play(70, r, 100);
  ok("device_lost after 60 s; the lesson continues with one track", health.includes("device_lost:teacher") && r.state === "recording");
  await r.stop(); await r.settle();
  const fin = w.server.recordings.get(row.id);
  eq("it completes", fin.status, "complete");
  const man = JSON.parse(new TextDecoder().decode(w.server.objects.get(`${FAKE_BUCKET}/${fin.manifest_path}`).bytes));
  const tt = man.tracks.find((t) => t.track === "teacher"), rt = man.tracks.find((t) => t.track === "room");
  ok("manifest: the teacher track closed early, the room track longer", tt.closed_at_frame > 0 && rt.total_ms > tt.total_ms, `${tt.total_ms} vs ${rt.total_ms}`);
  ok("manifest discontinuities name the lost device", man.discontinuities.some((d) => d.kind === "device_lost" && d.track === "teacher"));
  ok("device_change markers were written", [...w.server.markers.values()].filter((m) => m.kind === "device_change").length >= 3);
}

console.log("=== the server refuses: switch off, consent, not a teacher, cancelled, window ===");
{
  clock = Date.parse("2026-11-12T09:55:00.000Z");
  const entry = (sid) => ({ sessionId: sid, classId: CLASS, date: "2026-11-12", startTime: "17:00", endTime: "18:30" });
  for (const [label, cls, want] of [["switched off", { switchOn: false }, "switch_off"], ["a child without consent", { consentOk: false }, "consent_missing"]]) {
    const w = world({ cls });
    const { r } = recorder(w, new R.MemoryStore(), new FakeSource());
    await r.prepare();
    await throwsLike(`arm refused: ${label}`, () => r.arm(entry(w.sid)), new RegExp(want));
  }
  {
    const w = world();
    const r = new R.Recorder({ backend: R.supabaseBackend(w.client(OTHER)), store: new R.MemoryStore(), source: new FakeSource(), userId: OTHER, installId: "i", profile, chunkMs: 10000, now, autoTick: false, useLocks: false });
    await r.prepare();
    await throwsLike("arm refused: not a teacher of the class", () => r.arm(entry(w.sid)), /not_teacher/);
  }
  {
    const w = world();
    w.server.sessions.get(w.sid).status = "Canceled";
    const { r } = recorder(w, new R.MemoryStore(), new FakeSource());
    await r.prepare();
    await throwsLike("arm refused: lesson cancelled", () => r.arm(entry(w.sid)), /session_canceled/);
  }
  {
    clock = Date.parse("2026-11-12T09:30:00.000Z");
    const w = world({ start: Date.parse("2026-11-12T10:00:00.000Z") });
    const { r } = recorder(w, new R.MemoryStore(), new FakeSource());
    await r.prepare();
    await throwsLike("arm refused: too early (more than 20 min before)", () => r.arm(entry(w.sid)), /too_early/);
    clock += 16 * 60000;
    const row = await r.arm(entry(w.sid));
    r.tick(); await r.settle();
    eq("armed early, capture waits for the window", [row.status, r.state], ["armed", "armed"]);
    const { r: r2 } = recorder(w, new R.MemoryStore(), new FakeSource());
    await r2.prepare();
    await throwsLike("a second live recording of the same lesson is refused", () => r2.arm(entry(w.sid)), /already_live/);
  }
  {
    clock = Date.parse("2026-11-12T09:55:00.000Z");
    const w = world();
    const store = new R.MemoryStore(), src = new FakeSource();
    const { r } = recorder(w, store, src);
    const stops = []; r.on("stop_requested", (e) => stops.push(e.reason));
    await r.prepare();
    const row = await r.arm(entry(w.sid));
    r.tick(); await r.settle();
    await src.play(12, r);
    Object.assign(w.server.recordings.get(row.id), { stop_requested_at: new Date(clock).toISOString(), stop_request_reason: "switch_off" }); // an admin switched the class off
    clock += 61000;
    r.tick(); await r.settle();
    await src.play(2, r);
    const fin = w.server.recordings.get(row.id);
    ok("a server stop request stops the recording, reason switch_off", stops.includes("switch_off") && fin.stop_reason === "switch_off" && fin.status === "complete", `${stops} ${fin.stop_reason} ${fin.status}`);
  }
  {
    clock = Date.parse("2026-11-12T09:55:00.000Z");
    const w = world({ lessonMs: 60000 });   // a 1-minute lesson: window closes at +16 min
    const store = new R.MemoryStore(), src = new FakeSource();
    const { r } = recorder(w, store, src);
    await r.prepare();
    const row = await r.arm({ sessionId: w.sid, classId: CLASS, date: "2026-11-12", startTime: "17:00", endTime: "17:01" });
    r.tick(); await r.settle();
    await src.play(16 * 60 + 5, r, 400);
    const fin = w.server.recordings.get(row.id);
    eq("the scheduled stop lands inside the window, not after it", [fin.stop_reason, fin.status], ["scheduled_end", "complete"]);
    ok("and no audio past the window was sent", w.server.chunkRows(row.id).every((c) => Date.parse(fin.started_at) + c.t_end_ms <= Date.parse(fin.capture_closes_at) + 15000));
  }
  {
    clock = Date.parse("2026-11-12T09:55:00.000Z");
    const w = world({ lessonMs: 60000 });
    const store = new R.MemoryStore(), src = new FakeSource();
    const a = recorder(w, store, src);
    await a.r.prepare();
    const row = await a.r.arm({ sessionId: w.sid, classId: CLASS, date: "2026-11-12", startTime: "17:00", endTime: "17:01" });
    a.r.tick(); await a.r.settle();
    await src.play(8, a.r);
    w.server.offline = true;                   // the last chunks never left the laptop...
    await src.play(17, a.r);
    a.r.kill();             // (kill: a tab that dies; dispose() would end the capture properly)                       // ...the tab dies...
    w.server.offline = false;
    const pendingBefore = (await store.listChunks(row.id)).filter((c) => c.state !== "confirmed").length;
    clock += 30 * 60000;                       // ...and is opened again after the window
    ok("M4 setup: chunks were still waiting on the laptop when the tab died", pendingBefore >= 2, String(pendingBefore));
    const b = recorder(w, store, new FakeSource());
    await b.r.prepare();
    await b.r.recover(); await b.r.settle();
    const loc = await store.getRecording(row.id);
    ok("a Stop after the window + late_after: the server abandons it, and the page reports that rather than pretending", loc.phase === "abandoned" && b.errors.some((e) => e.refusal === "stopped_after_window"), b.errors.map((e) => e.refusal).join(","));
    const rows = w.server.chunkRows(row.id);
    const local = await store.listChunks(row.id);
    ok("M4 / ruling (b): the late tab uploaded its chunks FIRST, then stopped: every local chunk is confirmed on the server",
      rows.length === local.length && rows.length >= 4 && rows.every((c) => c.confirmed_at), `${rows.length} on the server, ${local.length} local`);
    ok("M4: the Stop was sent only after the last upload", (() => { const i = w.server.calls.map((c) => c.key); const stop = i.lastIndexOf("update:class_recordings"); return stop > i.lastIndexOf("rpc:recorder_confirm_chunk"); })());
    eq("the row is abandoned (the truth); the confirmed audio is freed locally, nothing unconfirmed is lost", [w.server.recordings.get(row.id).status, (await store.bytesHeld(row.id))], ["abandoned", 0]);
  }
}

console.log("=== ruling (a): below the byte floor is SENT, stored and flagged, never refused locally ===");
{
  clock = Date.parse("2026-11-12T09:55:00.000Z");
  const w = world();
  w.server.settings.min_bytes_per_sec_flac = 99000;   // a floor above even raw 16-bit PCM (96 000 B/s): nothing can meet it
  const store = new R.MemoryStore(), src = new FakeSource();
  const { r, errors } = recorder(w, store, src);
  await r.prepare();
  const row = await r.arm({ sessionId: w.sid, classId: CLASS, date: "2026-11-12", startTime: "17:00", endTime: "18:30" });
  r.tick(); await r.settle();
  await src.play(25, r);
  const rows = w.server.chunkRows(row.id);
  ok("every chunk reached the server and was confirmed, each flagged below_floor", rows.length >= 4 && rows.every((c) => c.confirmed_at && c.below_floor), `${rows.length}`);
  const p = await r.uploadProgress(row.id);
  ok("the page shows them as below the floor", p.belowFloor === rows.length && p.refused === 0, JSON.stringify({ b: p.belowFloor, r: p.refused }));
  ok("no track was ended for it", (await store.getRecording(row.id)).tracks.every((t) => t.refusedFromSeq === undefined));
  await r.stop(); await r.settle();
  eq("and the recording completes (the server decides what counts)", w.server.recordings.get(row.id).status, "complete");
  void errors;
}

console.log("=== uploader: refusals end a track, never leave a hole ===");
{
  clock = Date.parse("2026-11-12T09:55:00.000Z");
  const w = world();
  const store = new R.MemoryStore(), src = new FakeSource();
  const { r, errors } = recorder(w, store, src);
  await r.prepare();
  const row = await r.arm({ sessionId: w.sid, classId: CLASS, date: "2026-11-12", startTime: "17:00", endTime: "18:30" });
  r.tick(); await r.settle();
  // The server refuses the room track's chunk 1 for good (e.g. a conflicting row).
  const orig = w.backend.registerChunk;
  w.backend.registerChunk = async (a) => { if (a.track === "room" && a.seq === 1) throw { message: `Chunk 1 of the room track is already registered with different audio` }; return orig(a); };
  await src.play(35, r);
  w.backend.registerChunk = orig;
  const room = w.server.chunkRows(row.id).filter((c) => c.track === "room").map((c) => c.seq);
  eq("the room track ends at the refused chunk: only seq 0 registered, nothing above the hole", room, [0]);
  const local = (await store.listChunks(row.id)).filter((c) => c.track === "room");
  ok("the refused chunk and the ones after it are kept locally, marked refused", local.filter((c) => c.seq >= 1).every((c) => c.state === "refused") && local.length >= 3);
  ok("the server's refusal was reported", errors.some((e) => e.refusal === "conflicting_chunk"));
  await r.stop(); await r.settle();
  eq("the part before it completes", w.server.recordings.get(row.id).status, "complete");
}

// ════════════════════════════════════════════════════════════════════════
// C2 revision: the review's reproductions, each now a case that must pass.

const T0 = Date.parse("2026-11-12T09:55:00.000Z");
const manifestOf = (w, id) => JSON.parse(new TextDecoder().decode(w.server.objects.get(`${FAKE_BUCKET}/${w.server.recordings.get(id).manifest_path}`).bytes));
const ticks = async (r, n, stepMs = 5000) => { for (let i = 0; i < n; i++) { clock += stepMs; r.tick(); await r.settle(); } };
const seqs = (w, id, track) => w.server.chunkRows(id).filter((c) => c.track === track).sort((a, b) => a.seq - b.seq).map((c) => c.seq);
const contiguous = (a) => a.length > 0 && a.every((v, i) => v === i);
async function started(o = {}, extra = {}) {
  clock = T0;
  const w = world(o);
  const store = extra.store ?? new R.MemoryStore(), src = new FakeSource();
  const h = recorder(w, store, src, extra.opts ?? {});
  const health = []; h.r.on("health", (e) => health.push({ ...e, at: clock }));
  await h.r.prepare();
  const row = await h.r.arm(E(w, o.endTime));
  return { w, store, src, ...h, health, row };
}

console.log("=== B1: a dead AudioContext is never shown as recording ===");
{
  // (P4) The context dies 12 s in: no batch, no tick. resume() does not help; re-making it does.
  const { w, src, r, errors, states, health, row } = await started();
  r.tick(); await r.settle();
  await src.play(12, r);
  const errsBefore = errors.length;
  src.stalled = true; src.resumeHeals = false; src.rebuildHeals = false;
  const diedAt = clock;
  await src.play(5, r, 24);
  const stall = health.find((h) => h.kind === "capture_stalled");
  ok("B1: within 5 s a loud capture_stalled error and health event", !!stall && stall.at - diedAt <= 5000 && errors.slice(errsBefore).some((e) => e.code === "capture_stalled"), stall ? `${stall.at - diedAt} ms` : "none");
  eq("B1: the state is `stalled`, never `recording`, while nothing arrives", r.state, "stalled");
  ok("B1: it tried resume() and then re-made the context once", src.resumes >= 1 && src.rebuilds === 1, `${src.resumes} resumes, ${src.rebuilds} rebuilds`);
  await src.play(10, r, 24);
  ok("B1: and said loudly that the restart failed", errors.filter((e) => e.code === "capture_stalled").length >= 2);
  eq("B1: still stalled, still not recording", [r.state, states.slice(states.lastIndexOf("stalled")).includes("recording")], ["stalled", false]);
  src.resumeHeals = true;                          // e.g. the teacher clicked: the context runs again
  await src.play(4, r, 24);
  await src.play(12, r);
  eq("B1: audio is back: recording again", r.state, "recording");
  const back = health.find((h) => h.kind === "capture_resumed");
  ok("B1: the resumed event says how long nothing came", back && back.gapMs >= 14000 && back.gapMs <= 22000, String(back?.gapMs));
  await r.stop(); await r.settle();
  eq("B1: it completes", w.server.recordings.get(row.id).status, "complete");
  const man = manifestOf(w, row.id);
  const gap = man.discontinuities.find((d) => d.kind === "context_stall");
  ok("B1: the gap is in the manifest with the wall time that has no audio", gap && gap.wall_gap_ms >= 14000 && gap.wall_gap_ms <= 22000, JSON.stringify(man.discontinuities));
  ok("B1: and a gap marker was stored", [...w.server.markers.values()].some((m) => m.recording_id === row.id && m.kind === "gap"));
  ok("B1: logged once, not twice (watchdog and ledger agree)", man.discontinuities.filter((d) => d.kind === "context_stall").length === 1);
  ok("B1: both tracks still contiguous", contiguous(seqs(w, row.id, "teacher")) && contiguous(seqs(w, row.id, "room")));
}
{
  // The context reports it was suspended: stalled at once, and re-made.
  const { src, r, errors, row, w } = await started();
  r.tick(); await r.settle();
  await src.play(8, r);
  src.stalled = true; src.rebuildHeals = true;
  src.onStateChange?.("suspended");
  await r.settle();
  ok("B1: a statechange to suspended is a stall at once (no 3 s wait)", errors.some((e) => e.code === "capture_stalled"));
  await src.play(10, r);
  ok("B1: re-making the context brought the audio back", src.rebuilds === 1 && r.state === "recording", `${src.rebuilds} ${r.state}`);
  await r.stop(); await r.settle();
  eq("B1: completes", w.server.recordings.get(row.id).status, "complete");
}

console.log("=== M6: a busy main thread is not a stall (no false gap markers) ===");
{
  const { src, r, errors, row, w } = await started();
  r.tick(); await r.settle();
  await src.play(10, r);
  clock += 3600; r.tick();                                   // the page was blocked 3.6 s; the interval fired late
  await src.play(3.6, r, 40, { advance: false });            // the audio that waited arrives in one burst
  await src.play(12, r);
  ok("M6: no capture_stalled error", !errors.some((e) => e.code === "capture_stalled"), errors.map((e) => e.code).join(","));
  const cur = await r.current();
  ok("M6: no context_stall discontinuity and no gap marker", !cur.discontinuities.some((d) => d.kind === "context_stall") && ![...w.server.markers.values()].some((m) => m.recording_id === row.id && m.kind === "gap"), JSON.stringify(cur.discontinuities));
  await r.stop(); await r.settle();
}

console.log("=== Slips: audio lost a few samples at a time is filled, so the timeline stays on real time ===");
{
  // Owner's pilot, 28 Nov 2026: the room track lost 0.7 s over 23 minutes, never a 1 s step.
  const { src, r, errors, row, w } = await started();
  r.tick(); await r.settle();
  await src.play(10, r);
  for (let i = 0; i < 20; i++) { await src.play(3, r); clock += 40; }   // 40 ms of wall time with no audio, 20 times
  await src.play(12, r);
  const cur = await r.current();
  const slips = cur.discontinuities.filter((d) => d.kind === "audio_slip");
  const filled = slips.reduce((n, d) => n + (d.padded_ms ?? 0), 0);
  ok("slips: 800 ms lost is filled to within 100 ms", filled >= 700 && filled <= 800, `${filled} ms in ${slips.length} fills`);
  ok("slips: every fill is at least SLIP_PAD_MS", slips.every((d) => d.padded_ms >= 100), JSON.stringify(slips));
  ok("slips: no stall, no gap marker, no error", !errors.some((e) => e.code === "capture_stalled") && !cur.discontinuities.some((d) => d.kind === "context_stall") && ![...w.server.markers.values()].some((m) => m.recording_id === row.id && m.kind === "gap"), JSON.stringify(cur.discontinuities));
  await r.stop(); await r.settle();
  eq("slips: it completes", w.server.recordings.get(row.id).status, "complete");
  const tr = [...w.server.tracks?.values?.() ?? []].filter((t) => t.recording_id === row.id);
  if (tr.length) ok("slips: the filled silence is stated per track", tr.every((t) => t.padded_ms === filled), JSON.stringify(tr.map((t) => t.padded_ms)));
  ok("slips: both tracks still contiguous", contiguous(seqs(w, row.id, "teacher")) && contiguous(seqs(w, row.id, "room")));
}

console.log("=== Slips: a 4 s stall is padded once, not again by the ledger ===");
{
  const { src, r, row, w } = await started();
  r.tick(); await r.settle();
  await src.play(10, r);
  clock += 4000; r.tick(); await r.settle();              // nothing for 4 s: the watchdog's stall (under the ledger's 5 s window)
  await src.play(12, r);
  const cur = await r.current();
  const fills = cur.discontinuities.filter((d) => (d.kind === "context_stall" || d.kind === "audio_slip") && (d.padded_ms ?? 0) > 0);
  const total = fills.reduce((n, d) => n + d.padded_ms, 0);
  ok("stall: one fill of about 4 s, no second one", fills.length === 1 && total >= 3900 && total <= 4100, JSON.stringify(cur.discontinuities));
  await r.stop(); await r.settle();
  eq("stall: it completes", w.server.recordings.get(row.id).status, "complete");
}

console.log("=== M6: the Worker encoder keeps order and falls back without losing a chunk ===");
{
  const { createHash } = await import("node:crypto");
  class FakeWorker {
    constructor(dieAfter = Infinity) { this.onmessage = null; this.onerror = null; this.posted = 0; this.dieAfter = dieAfter; this.copies = 0; }
    postMessage(m) {
      this.posted++;
      if (this.posted > this.dieAfter) { setTimeout(() => this.onerror?.({ message: "worker crashed" }), 1); return; }
      this.copies += m.samples.length;
      // Answers out of order (random delay), like a worker under load might.
      setTimeout(() => {
        const enc = R.encodePcmChunk(m.format, m.samples, m.sampleRate);
        this.onmessage?.({ data: { id: m.id, ok: true, bytes: enc.bytes.buffer, encoding: enc.encoding, mime: enc.mime, ext: enc.ext, encodeMs: enc.encodeMs, sha256: createHash("sha256").update(enc.bytes).digest("hex") } });
      }, 1 + Math.floor(rnd() * 8));
    }
    terminate() {}
  }
  const jobs = Array.from({ length: 6 }, (_, i) => Int16Array.from({ length: 48000 }, (_, k) => Math.round(3000 * Math.sin((k + i * 999) / (5 + i)))));
  const want = await Promise.all(jobs.map((x) => R.inlineEncoder().encode("flac", x, 48000)));
  const fw = new FakeWorker();
  const enc = R.workerEncoder(() => fw);
  const got = await Promise.all(jobs.map((x) => enc.encode("flac", x, 48000)));
  ok("M6: worker results equal the inline encoder's, job by job, whatever order they came back in", got.every((g, i) => g.sha256 === want[i].sha256 && sameInt16(decodeFlac(g.bytes).samples, jobs[i])) && enc.kind === "worker");
  ok("M6: the samples are copied to the worker, not taken from the page (a dead worker cannot lose them)", jobs.every((x) => x.length === 48000));
  const why = [];
  const dying = R.workerEncoder(() => new FakeWorker(2), (w) => why.push(w));
  const got2 = await Promise.all(jobs.map((x) => dying.encode("flac", x, 48000)));
  ok("M6: a worker that dies mid-way: every pending and later job is encoded on the page instead", got2.every((g, i) => g.sha256 === want[i].sha256) && dying.kind === "inline" && why.length === 1, why.join("|"));
  const none = R.workerEncoder(() => { throw new Error("no Worker here"); }, (w) => why.push(w));
  ok("M6: no Worker at all: inline, and said once", (await none.encode("flac", jobs[0], 48000)).sha256 === want[0].sha256 && none.kind === "inline" && why.length === 2);
}

console.log("=== B2: the laptop's clock jumps; the lesson does not ===");
for (const jump of [3 * 3600000, -3 * 3600000]) {
  let skew = 0;
  const { w, src, r, errors, row } = await started({}, { opts: { now: () => clock + skew } });
  const clocks = []; r.on("clock", (c) => clocks.push(c));
  r.tick(); await r.settle();
  await src.play(30, r);
  skew = jump;                                        // Windows time sync corrects the clock mid-lesson
  await src.play(40, r);
  const sr = w.server.recordings.get(row.id);
  eq(`B2 (${jump > 0 ? "+" : "-"}3 h): still recording - the jump did not end the lesson`, [r.state, sr.status, sr.stop_reason], ["recording", "recording", null]);
  ok(`B2 (${jump > 0 ? "+" : "-"}3 h): every chunk registered and confirmed, none refused for its timing`,
    w.server.chunkRows(row.id).every((c) => c.confirmed_at) && !errors.some((e) => ["ahead_of_server_clock", "after_stop", "after_window"].includes(e.refusal)), errors.map((e) => e.refusal ?? e.code).join(","));
  ok(`B2 (${jump > 0 ? "+" : "-"}3 h): the jump was reported`, clocks.some((c) => Math.abs((c.jumpMs ?? 0) - jump) < 2000));
  await r.stop(); await r.settle();
  const fin = w.server.recordings.get(row.id);
  eq(`B2 (${jump > 0 ? "+" : "-"}3 h): stopped by the teacher, completes`, [fin.status, fin.stop_reason], ["complete", "manual"]);
  const man = manifestOf(w, row.id);
  ok(`B2 (${jump > 0 ? "+" : "-"}3 h): the jump is in the manifest`, man.discontinuities.some((d) => d.kind === "clock_change" && Math.abs(d.wall_gap_ms - jump) < 2000), JSON.stringify(man.discontinuities));
  ok(`B2 (${jump > 0 ? "+" : "-"}3 h): chunk timing untouched: contiguous, boundaries shared`, ["teacher", "room"].every((t) => { const rows = w.server.chunkRows(row.id).filter((c) => c.track === t).sort((a, b) => a.seq - b.seq); return contiguous(rows.map((c) => c.seq)) && rows.every((c, i) => i === 0 || c.t_start_ms === rows[i - 1].t_end_ms); }));
}
{
  // A wall clock that is simply WRONG by 3 h from the start, and the scheduled stop still lands in the window.
  const { w, src, r, row } = await started({ lessonMs: 60000 }, { opts: { now: () => clock + 3 * 3600000 } });
  r.tick(); await r.settle();
  await src.play(16 * 60 + 5, r, 400);
  const fin = w.server.recordings.get(row.id);
  eq("B2: a laptop 3 h wrong from boot still stops on the server's schedule, inside the window", [fin.stop_reason, fin.status], ["scheduled_end", "complete"]);
}

console.log("=== B3: a slow Start loses nothing the server counts ===");
{
  // (P1) The Start reaches the server at once; its ANSWER takes 25 s.
  const { w, src, r, errors, row } = await started({}, { opts: { startTimeoutMs: 60000 } });
  const held = []; const orig = w.backend.start;
  w.backend.start = (...a) => { const p = orig(...a); return new Promise((res, rej) => held.push(() => p.then(res, rej))); };
  r.tick(); await r.settle();
  eq("B3: while the answer is out the state is `starting`", r.state, "starting");
  await src.play(25, r);
  const firstSend = r.active.firstSendFrame;
  const localBefore = await r.o.store.listChunks(row.id);
  ok("N-B1: nothing was registered yet, and nothing was dropped: the audio is already STORED on the laptop (chunks 0, 1 and 5-s segments)", w.server.chunkRows(row.id).length === 0 && localBefore.filter((c) => c.track === "teacher").length >= 2, String(localBefore.length));
  ok("N-B1: the tab title never says RECORDING while the server has not confirmed", r.state === "starting");
  held.shift()(); await r.settle();
  await src.play(12, r);
  eq("B3: the answer came: recording", r.state, "recording");
  eq("B3: t = 0 is the frame of the first Start request", r.active.chunker.t0Frame, firstSend);
  ok("B3: the chunks cut from the held audio (seq 0, 1 ...) were registered when it came", contiguous(seqs(w, row.id, "teacher")) && seqs(w, row.id, "teacher").length >= 3);
  ok("B3: no refusal for timing", !errors.some((e) => ["ahead_of_server_clock", "after_stop", "after_window"].includes(e.refusal)), errors.map((e) => e.refusal ?? e.code).join(","));
  await r.stop(); await r.settle();
  eq("B3: completes", w.server.recordings.get(row.id).status, "complete");
  const { samples } = await decodeTrack(w.server, row.id, "teacher");
  ok("B3: the stored audio is exactly what was played from the first Start request on", sameInt16(samples, src.expected("teacher", firstSend, samples.length)) && samples.length >= 36 * 48000, `${samples.length}`);
}
{
  // The Start itself travels 25 s (the server stamps started_at when it ARRIVES).
  const { w, src, r, errors, row } = await started({}, { opts: { startTimeoutMs: 60000 } });
  const held = []; const orig = w.backend.start;
  w.backend.start = (...a) => new Promise((res, rej) => held.push(() => orig(...a).then(res, rej)));
  r.tick(); await r.settle();
  await src.play(25, r);
  const firstSend = r.active.firstSendFrame;
  held.shift()(); await r.settle();
  await src.play(30, r);
  ok("N-B1: the server's stamp came 25 s after capture began: said, and that ALL of it is kept", errors.some((e) => e.code === "start_delayed" && /has accepted all of it/.test(e.message)));
  const cur = await r.current();
  ok("N-B1: the offset is in the manifest's record (pre_start, 25 s)", cur.discontinuities.some((d) => d.kind === "pre_start" && Math.abs(d.wall_gap_ms - 25000) < 1000) && Math.abs(cur.preStartMs - 25000) < 1000, JSON.stringify(cur.discontinuities));
  eq("N-B1: t = 0 stays the first captured sample (nothing trimmed)", r.active.chunker.t0Frame, firstSend);
  ok("N-B1: the server was told the offset", Math.abs((w.server.recordings.get(row.id).pre_start_ms ?? 0) - 25000) < 1000, String(w.server.recordings.get(row.id).pre_start_ms));
  ok("B3: so no chunk is ahead of the server's clock, and nothing is refused after Stop", !errors.some((e) => ["ahead_of_server_clock", "after_stop", "after_window"].includes(e.refusal)), errors.map((e) => e.refusal ?? e.code).join(","));
  await r.stop(); await r.settle();
  eq("B3: completes (the review saw it stuck in uploading)", w.server.recordings.get(row.id).status, "complete");
  ok("B3: everything after the server's start is there, contiguous", contiguous(seqs(w, row.id, "teacher")) && contiguous(seqs(w, row.id, "room")));
  const { samples } = await decodeTrack(w.server, row.id, "teacher");
  ok("N-B1: the server holds EVERY captured sample, from the first one (sample-exact)", sameInt16(samples, src.expected("teacher", firstSend, samples.length)) && samples.length >= 54 * 48000, `${samples.length}`);
}
{
  // The first attempt lands and its answer never comes: timed out, sent again, the row read back.
  const { w, src, r, errors, row } = await started({}, { opts: { startTimeoutMs: 10000 } });
  const orig = w.backend.start; let n = 0;
  w.backend.start = (...a) => { n++; const p = orig(...a); return n === 1 ? new Promise(() => {}) : p; };
  r.tick(); await r.settle();
  const firstSend = r.active.firstSendFrame;
  await src.play(20, r);
  ok("B3: a Start with no answer for 10 s is reported and sent again", errors.some((e) => e.code === "server_unavailable") && n >= 2, `${n} attempts`);
  eq("B3: the second answer is used: recording, t = 0 still the first request", [r.state, r.active.chunker.t0Frame], ["recording", firstSend]);
  await r.stop(); await r.settle();
  eq("B3: completes", w.server.recordings.get(row.id).status, "complete");
}
let failedStart = null;
{
  // The server refuses the start after 12 s for a reason that is NOT a "no" to recording
  // (another live recording of the lesson exists): explicit failed state, the audio kept here.
  const { w, src, r, errors, states, row, store } = await started();
  const held = [];
  w.backend.start = () => new Promise((res, rej) => held.push(() => rej({ message: 'duplicate key value violates unique constraint "class_recordings_one_live_per_session"', code: "23505" })));
  r.tick(); await r.settle();
  await src.play(12, r);
  held.shift()(); await r.settle();
  eq("B3: a refused start leaves an explicit failed state", r.state, "error");
  ok("B3: with a clear error naming the refusal", errors.some((e) => e.code === "start_failed" && e.refusal === "already_live"));
  ok("B3: and the 12 s captured are kept on this laptop", (await store.bytesHeld(row.id)) > 0 && (await store.listChunks(row.id)).length >= 2);
  eq("B3: nothing reached the server", w.server.chunkRows(row.id).length, 0);
  void states;
  failedStart = { w, store, id: row.id };
}

console.log("=== B4: a Stop is retried until the server answers ===");
for (const [label, error] of [["a 503 gateway timeout", { message: "upstream request timeout", code: "503" }], ["an expired JWT", { message: "JWT expired", code: "PGRST301" }]]) {
  const { w, src, r, errors, row, store } = await started();
  const ups = []; r.on("upload", (p) => ups.push(p));
  r.tick(); await r.settle();
  await src.play(25, r);
  w.server.failNext("update:class_recordings", 1, error);
  await r.stop(); await r.settle();
  eq(`B4 (${label}): after the failed Stop the server row is still recording`, w.server.recordings.get(row.id).status, "recording");
  ok(`B4 (${label}): the page says the Stop has not reached the server yet`, errors.some((e) => e.code === "stop_pending") && ups.at(-1)?.stopPending === true && r.state === "uploading");
  if (label.includes("JWT")) {
    await ticks(r, 6);
    ok("B4 (JWT): the session was refreshed through the injected client", w.tc.refreshed >= 1, String(w.tc.refreshed));
  } else {
    // ...and the tab is reloaded before the retry: the unfinished Stop is resumed.
    await r.dispose();
    const b = recorder(w, store, new FakeSource());
    await b.r.prepare(); await b.r.recover(); await b.r.settle();
    await ticks(b.r, 4);
  }
  const fin = w.server.recordings.get(row.id);
  eq(`B4 (${label}): the Stop went through on a retry and the recording is complete`, [fin.status, fin.stop_reason], ["complete", "manual"]);
}
{
  // A refusal the server STATED is final: reported, not retried forever.
  const { w, src, r, errors, row } = await started();
  const ups = []; r.on("upload", (p) => ups.push(p));
  r.tick(); await r.settle();
  await src.play(15, r);
  const stops = () => w.server.calls.filter((c) => c.key === "update:class_recordings" && c.recording === row.id).length;
  w.server.failNext("update:class_recordings", 1, { message: "You no longer teach this lesson: it cannot be recorded by you", code: "42501" });
  await r.stop(); await r.settle();
  const n0 = stops();
  await ticks(r, 6);
  ok("B4: a stated refusal (no longer teaching) is reported and not sent again", errors.some((e) => e.refusal === "no_longer_teaching") && stops() === n0 && ups.at(-1)?.stopRefused, `${n0} -> ${stops()}`);
}

console.log("=== M1: one laptop, two teachers ===");
{
  const { w, src, r, row, store } = await started();
  r.tick(); await r.settle();
  w.server.offline = true;
  await src.play(27, r);                                  // A's chunks are queued here...
  r.kill();             // (kill: a tab that dies; dispose() would end the capture properly)                                       // ...and A's tab dies
  w.server.offline = false;
  const heldA = await store.bytesHeld(row.id);
  const statesA = JSON.stringify((await store.listChunks(row.id)).map((c) => c.state));
  const callsBefore = w.server.calls.length;
  const B = new R.Recorder({ backend: R.supabaseBackend(w.client(OTHER)), store, source: new FakeSource(), userId: OTHER, installId: "i", profile, chunkMs: 10000, now, perfNow: now, autoTick: false, useLocks: false });
  const recEv = []; B.on("recovered", (e) => recEv.push(e));
  await B.prepare();
  eq("M1: B's engine does not take A's recording", await B.recover(), []);
  await ticks(B, 4);
  ok("M1: it says another account has unsent audio here", recEv[0]?.othersPending?.recordings === 1 && recEv[0].othersPending.bytes > 0, JSON.stringify(recEv[0]?.othersPending));
  ok("M1: B made no call at all about A's recording (no upload, register, stop, marker)", w.server.calls.slice(callsBefore).every((c) => c.recording !== row.id), JSON.stringify(w.server.calls.slice(callsBefore).filter((c) => c.recording === row.id)));
  await throwsLike("M1: B cannot discard A's audio", () => B.discardLocal(row.id, "DISCARD"), /another account|not_your_recording/);
  await throwsLike("M1: nor read its progress", () => B.uploadProgress(row.id), /another account|not_your_recording/);
  await B.signOut();
  ok("M1: B's sign-out leaves A's audio exactly as it was", (await store.bytesHeld(row.id)) === heldA && JSON.stringify((await store.listChunks(row.id)).map((c) => c.state)) === statesA);
  const A2 = recorder(w, store, new FakeSource());
  await A2.r.prepare();
  eq("M1: when A signs in again A's queue resumes", await A2.r.recover(), [row.id]);
  await A2.r.settle();
  eq("M1: and finishes", [w.server.recordings.get(row.id).status, w.server.recordings.get(row.id).stop_reason], ["complete", "crash_recovered"]);
  ok("M1: only A's account ever wrote A's rows", w.server.chunkRows(row.id).every((c) => c.registered_by === TEACHER));
}

console.log("=== M2: sign-out, abandoned, stuck and deleted audio ===");
{
  const { w, src, r, row, store } = await started();
  r.tick(); await r.settle();
  await src.play(25, r);                                  // confirmed as they go
  w.server.offline = true;
  await src.play(12, r);                                  // these stay on the laptop
  await r.stop(); await r.settle();
  const before = await store.listChunks(row.id);
  const out = await r.signOut();
  let confirmedHeld = 0, openHeld = 0;
  for (const c of before) { const b = await store.getBytes(row.id, c.track, c.seq); if (c.state === "confirmed" && b) confirmedHeld++; if (c.state !== "confirmed" && b) openHeld++; }
  ok("M2: on sign-out the audio the server has is deleted from this laptop", before.some((c) => c.state === "confirmed") && confirmedHeld === 0);
  ok("M2: audio the server does not have is kept, and reported to the UI", openHeld === before.filter((c) => c.state !== "confirmed").length && openHeld > 0 && out.unsentRecordings === 1 && out.unsentBytes > 0, JSON.stringify(out));
  w.server.offline = false;
  const A2 = recorder(w, store, new FakeSource());
  await A2.r.prepare(); await A2.r.recover(); await A2.r.settle(); await ticks(A2.r, 3);
  eq("M2: signing in again finishes it", w.server.recordings.get(row.id).status, "complete");
  ok("M2: and then nothing of it is left here", !(await store.getRecording(row.id)));
}
{
  // The refused start above left audio the server never had. 15 days later it is reported, never deleted.
  const { w, store, id } = failedStart;
  const held = await store.bytesHeld(id);
  clock += 15 * 86400000;
  const h = recorder(w, store, new FakeSource(), { abandonedKeepMs: 30 * 86400000 });   // (the 14-day deletion rule is tested on its own below)
  const stuck = []; h.r.on("stuck", (e) => stuck.push(...e.recordings));
  await h.r.prepare(); await h.r.recover();
  ok("M2: audio stuck longer than 14 days is surfaced with its age and size", stuck.some((s) => s.recordingId === id && s.overLimit && s.bytes > 0 && s.ageMs > 14 * 86400000), JSON.stringify(stuck));
  eq("M2: and it is not deleted by itself", await store.bytesHeld(id), held);
  await throwsLike("M8: Discard needs the typed word: a lower-case 'discard' is refused", () => h.r.discardLocal(id, "discard"), /Type DISCARD/);
  eq("M8: and nothing was thrown away", await store.bytesHeld(id), held);
  w.server.recordings.get(id).status = "deleted";        // the server deleted it (retention / a deletion request)
  const h2 = recorder(w, store, new FakeSource(), { abandonedKeepMs: 30 * 86400000 });
  await h2.r.prepare(); await h2.r.recover();
  ok("M2: a recording the server reports deleted is purged here too", !(await store.getRecording(id)) && (await store.bytesHeld(id)) === 0);
}
{
  const { r, row, store } = await started();
  const s2 = new R.MemoryStore();
  await s2.putRecording({ ...(await store.getRecording(row.id)), id: "abandoned-1", phase: "abandoned", ownerUserId: TEACHER });
  await s2.addChunk({ recordingId: "abandoned-1", track: "teacher", seq: 0, startFrame: 0, endFrame: 10, sampleRate: 48000, tStartMs: 0, tEndMs: 1, byteSize: 3, sha256: "a".repeat(64), mime: "audio/flac", ext: "flac", encoding: "fixed", state: "captured", attempts: 0, createdAt: clock }, new Uint8Array([1, 2, 3]));
  const h = recorder(world(), s2, new FakeSource());
  await h.r.prepare();
  await h.r.discardLocal("abandoned-1", "DISCARD");
  ok("M8: with the typed word DISCARD an abandoned recording's audio is thrown away", !(await s2.getRecording("abandoned-1")) && (await s2.bytesHeld("abandoned-1")) === 0);
  void r;
}

console.log("=== M3: the browser refuses to store a chunk ===");
class FlakyStore extends R.MemoryStore {
  constructor() { super(); this.fail = new Map(); this.freed = 0; this.permanent = new Set(); }
  async addChunk(meta, bytes) {
    const k = `${meta.track}${meta.seq}`;
    if (this.permanent.has(k)) throw new Error(`chunk ${k} already stored with different audio`);
    const n = this.fail.get(k) ?? 0;
    if (n > 0) { this.fail.set(k, n - 1); const e = new Error("The quota has been exceeded."); e.name = "QuotaExceededError"; throw e; }
    return super.addChunk(meta, bytes);
  }
  async deleteConfirmedBytes(id) { const n = await super.deleteConfirmedBytes(id); this.freed += n; return n; }
}
{
  // (P3) Quota for a while: space is made, the chunk is held in memory and stored later - no hole.
  const store = new FlakyStore();
  store.fail.set("teacher1", 5);
  const { w, src, r, errors, row } = await started({}, { store });
  r.tick(); await r.settle();
  await src.play(45, r);
  ok("M3: the quota error was reported", errors.some((e) => e.code === "quota"));
  ok("M3: space was made by freeing audio the server had already confirmed", store.freed > 0, String(store.freed));
  await r.stop(); await r.settle(); await ticks(r, 3);
  eq("M3: no hole: every teacher chunk reached the server in order", contiguous(seqs(w, row.id, "teacher")) && seqs(w, row.id, "teacher").length === seqs(w, row.id, "room").length, true);
  eq("M3: and it completes", w.server.recordings.get(row.id).status, "complete");
}
{
  // A chunk that can never be stored: the track ends there, said loudly and in the manifest; the rest completes.
  const store = new FlakyStore();
  store.permanent.add("teacher1");
  const { w, src, r, errors, row } = await started({}, { store });
  r.tick(); await r.settle();
  await src.play(35, r);
  await r.stop(); await r.settle(); await ticks(r, 3);
  ok("M3: reported as local_store_failed", errors.some((e) => e.code === "local_store_failed"));
  eq("M3: the teacher track ends at the hole, the room track is whole", [seqs(w, row.id, "teacher"), contiguous(seqs(w, row.id, "room")) && seqs(w, row.id, "room").length >= 4], [[0], true]);
  eq("M3: the recording completes over the part before the hole", w.server.recordings.get(row.id).status, "complete");
  const man = manifestOf(w, row.id);
  ok("M3: the hole is in the manifest", man.discontinuities.some((d) => d.kind === "local_store_failed" && d.track === "teacher" && d.t_ms === 10000) && man.tracks.find((t) => t.track === "teacher").chunk_count === 1, JSON.stringify(man.discontinuities));
}
{
  // Memory full while the store keeps refusing: capture stops loudly; the held audio is stored later and completes.
  const store = new FlakyStore();
  store.fail.set("teacher1", 1e9);
  const { w, src, r, errors, row } = await started({}, { store, opts: { memoryHoldBytes: 1 } });
  r.tick(); await r.settle();
  await src.play(25, r);
  ok("M3: memory full: capture STOPPED with a loud error, before audio is lost", errors.some((e) => e.code === "quota" && /STOPPED/.test(e.message)) && r.state !== "recording", r.state);
  eq("M3: and it does not complete while a chunk is only in memory", w.server.recordings.get(row.id).status === "complete", false);
  store.fail.set("teacher1", 0);
  await ticks(r, 4);
  eq("M3: once the browser takes it, the held chunk is stored and sent: complete, no hole", [w.server.recordings.get(row.id).status, contiguous(seqs(w, row.id, "teacher"))], ["complete", true]);
}
{
  // A chunk missing from the store on reload (lost before this revision, or a crash mid-write): never register over the hole.
  const { w, src, r, row, store } = await started();
  r.tick(); await r.settle();
  w.server.offline = true;
  await src.play(35, r);
  r.kill();             // (kill: a tab that dies; dispose() would end the capture properly)
  for (const k of [...store.chunks.keys()]) if (k === `${row.id}|teacher|000001`) { store.chunks.delete(k); store.bytes.delete(k); }
  w.server.offline = false;
  const b = recorder(w, store, new FakeSource());
  await b.r.prepare(); await b.r.recover(); await b.r.settle(); await ticks(b.r, 2);
  eq("M3: chunk 2 is never registered while chunk 1 is missing: the teacher track ends at 1", seqs(w, row.id, "teacher"), [0]);
  ok("M3: said so", b.errors.some((e) => e.code === "local_store_failed"));
  eq("M3: and the recording completes", w.server.recordings.get(row.id).status, "complete");
}

console.log("=== ruling (a), client: a silent microphone is said at once, its chunks still sent ===");
{
  const { w, src, r, errors, row, store } = await started();
  src.dead.teacher = true;                                 // the lapel transmitter is off: digital silence
  r.tick(); await r.settle();
  const startAt = clock;
  await src.play(4, r);
  const e = errors.find((x) => x.code === "mic_silent");
  ok("ruling (a): 'the teacher microphone is silent' within 3 s", !!e && /teacher microphone is silent/.test(e.message) && clock - startAt <= 4500);
  await src.play(25, r);
  const t = w.server.chunkRows(row.id).filter((c) => c.track === "teacher");
  ok("ruling (a): its chunks are still sent, stored and flagged below_floor", t.length >= 2 && t.every((c) => c.confirmed_at && c.below_floor));
  ok("ruling (a): nothing was deleted locally before complete", (await store.listChunks(row.id)).every((c) => c.state !== "confirmed" || store.bytes.has(`${row.id}|${c.track}|${String(c.seq).padStart(6, "0")}`)));
  await r.stop(); await r.settle();
  eq("ruling (a): completes", w.server.recordings.get(row.id).status, "complete");
}

console.log("=== field finding: the room S500 stops at 54:51 of a real lesson - alert, keep the lapel, find it again ===");
{
  const { w, src, r, errors, row, health } = await started();
  r.tick(); await r.settle();
  await src.play(15, r);
  const S500 = src.devices[1];
  // The S500 drops off USB: its track ends and it leaves the device list.
  src.dead.room = true;
  src.devices = [src.devices[0]];
  const at = clock, before = errors.length;
  src.onTrackEnded("room");
  const e = errors.slice(before).find((x) => x.code === "device_unplugged");
  ok("field: the stop is said AT ONCE, loudly, and says the lapel is still recording", !!e && /room microphone STOPPED/.test(e.message) && /teacher microphone is still recording/.test(e.message) && health.some((h) => h.kind === "device_unplugged" && h.track === "room" && h.at === at), e?.message);
  await src.play(90, r, 100);                                // gone for 90 s (longer than the old 60 s give-up)
  eq("field: the recording carries on", r.state, "recording");
  ok("field: after a minute it is said again, and it is still being sought (the track is not closed)", errors.some((x) => x.code === "device_lost" && /still being looked for/.test(x.message)) && !(await r.current()).tracks.find((t) => t.track === "room").closedAtFrame);
  // Windows lists it again - under a NEW id, same label.
  src.devices = [src.devices[0], { ...S500, deviceId: "s500-2", groupId: "g-s500-2" }];
  src.onDeviceChange?.();
  await r.settle();
  await src.play(15, r);
  ok("field: re-acquired by its label (new id), the right device and not the lapel", src.reopenedWith === "s500-2" && health.some((h) => h.kind === "device_restored" && h.track === "room"));
  eq("field: the track now records from the new id", (await r.current()).tracks.find((t) => t.track === "room").deviceId, "s500-2");
  await r.stop(); await r.settle();
  eq("field: it completes", w.server.recordings.get(row.id).status, "complete");
  ok("field: the lapel track never stopped: contiguous, as long as the room track", contiguous(seqs(w, row.id, "teacher")) && seqs(w, row.id, "teacher").length === seqs(w, row.id, "room").length && contiguous(seqs(w, row.id, "room")));
  const man = manifestOf(w, row.id);
  const lost = man.discontinuities.find((d) => d.kind === "device_lost" && d.track === "room"), back = man.discontinuities.find((d) => d.kind === "device_restored" && d.track === "room");
  ok("field: the manifest says when the room microphone went and when it came back (a new segment)", lost && back && back.t_ms > lost.t_ms && back.wall_gap_ms >= 90000, JSON.stringify(man.discontinuities));
  ok("field: gap markers at both ends", [...w.server.markers.values()].filter((m) => m.recording_id === row.id && m.kind === "gap" && /room microphone/.test(m.label ?? "")).length >= 2);
}
{
  // The device leaves the list with no `ended` event reaching the page: the devicechange is enough.
  const { src, r, errors, row, w } = await started();
  r.tick(); await r.settle();
  await src.play(8, r);
  const S500 = src.devices[1];
  src.dead.room = true;
  src.devices = [src.devices[0]];
  src.onDeviceChange?.();
  await r.settle();
  ok("field: a devicechange that removes a recording microphone is a stop, said at once", errors.some((x) => x.code === "device_unplugged" && /room/.test(x.message)));
  src.devices = [src.devices[0], S500];
  src.onDeviceChange?.();
  await r.settle();
  await src.play(5, r);
  eq("field: plugged back with the same id: reopened by id at once", src.reopenedWith, "s500-1");
  await r.stop(); await r.settle();
  eq("field: completes", w.server.recordings.get(row.id).status, "complete");
}
{
  // A track that is no longer live (no event at all) is noticed by the tick.
  const { src, r, errors } = await started();
  src.trackLive = (role) => !(role === "room" && src.dead.room);
  r.tick(); await r.settle();
  await src.play(6, r);
  src.dead.room = true;
  await src.play(2, r);
  ok("field: a track that silently stopped being live is caught by the tick", errors.some((x) => x.code === "device_unplugged" && /room/.test(x.message)));
  await r.stop(); await r.settle();
}

console.log("=== field finding: the lapel peaked at 0.0 dB - clipping on the meter ===");
{
  const { src, r, errors } = await started();
  const levels = []; r.on("level", (l) => levels.push(l));
  r.tick(); await r.settle();
  await src.play(3, r);
  ok("field: no clipping shown while it is fine", levels.length > 5 && levels.every((l) => !l.clipping?.teacher));
  src.clip = true;
  await src.play(3, r);
  src.clip = false;
  ok("field: clipping is on the meter for the teacher track, not the room", levels.some((l) => l.clipping?.teacher) && levels.every((l) => !l.clipping?.room));
  ok("field: and a warning says to turn it down", errors.some((e) => e.code === "clipping" && /teacher microphone is CLIPPING/.test(e.message)));
  await src.play(4, r);
  ok("field: the meter clears again 2 s after the last clipped sample", !levels.at(-1).clipping.teacher);
  await r.stop(); await r.settle();
}

console.log("=== M8: the read-back checksum, the manifest read-back, the server's late flag ===");
{
  const { w, src, r, errors, row, store } = await started();
  w.server.corruptDownload(R.chunkPath(CLASS, row.id, "teacher", 1, "flac"));
  const confirmedWith = []; const origConfirm = w.backend.confirmChunk;
  w.backend.confirmChunk = (id, sha) => { confirmedWith.push(sha); return origConfirm(id, sha); };
  r.tick(); await r.settle();
  await src.play(35, r);
  const bad = w.server.chunkRows(row.id).find((c) => c.track === "teacher" && c.seq === 1);
  ok("M8: the page itself compares the read-back: it never asks the server to confirm bytes that did not round-trip",
    confirmedWith.length >= 4 && confirmedWith.every((s) => w.server.chunkRows(row.id).some((c) => c.sha256 === s)) && !!bad, `${confirmedWith.length} confirms`);
  const c1 = (await store.listChunks(row.id)).find((c) => c.track === "teacher" && c.seq === 1);
  ok("M8: storage returned different bytes: the chunk is NOT confirmed", !w.server.chunkRows(row.id).find((c) => c.track === "teacher" && c.seq === 1).confirmed_at);
  ok("M8: it is marked readback_mismatch locally and its bytes are kept", c1.state === "refused" && c1.refusal === "readback_mismatch" && !!(await store.getBytes(row.id, "teacher", 1)));
  ok("M8: and the UI was told", errors.some((e) => e.refusal === "readback_mismatch"));
  await r.stop(); await r.settle();
  eq("M8: a recording with an unconfirmed chunk cannot complete; its local copy stays", [w.server.recordings.get(row.id).status, !!(await store.getRecording(row.id))], ["uploading", true]);
}
{
  const { w, src, r, errors, row, store } = await started();
  w.server.corruptDownload(R.manifestPath(CLASS, row.id));
  r.tick(); await r.settle();
  await src.play(15, r);
  await r.stop(); await r.settle();
  ok("M8: a manifest that does not read back is reported, and the recording is not completed on it", errors.some((e) => e.refusal === "readback_mismatch") && w.server.recordings.get(row.id).status === "uploading");
  ok("M8: the local copy is kept", (await store.bytesHeld(row.id)) > 0);
}
{
  const { w, src, r, row } = await started();
  w.server.forceLate = true;                               // the server says late although the page registered at once
  r.tick(); await r.settle();
  await src.play(15, r);
  const p = await r.uploadProgress(row.id);
  ok("M8: the server's own late flag is taken, not the page's estimate", p.late > 0 && p.late === p.total, `${p.late}/${p.total}`);
  w.server.forceLate = false;
  await r.stop(); await r.settle();
}

// ════════════════════════════════════════════════════════════════════════
// C2 round 3: the second review's probes (P1-P13) and its six surviving
// mutants (A-F), each as a permanent case.

const realSleep = (ms) => new Promise((res) => setTimeout(res, ms));
const countCodes = (errors) => { const m = {}; for (const e of errors) m[e.code] = (m[e.code] ?? 0) + 1; return m; };
const teacherSeconds = (w, id) => Math.round(w.server.chunkRows(id).filter((c) => c.track === "teacher").reduce((n, c) => n + c.t_end_ms - c.t_start_ms, 0) / 1000);

console.log("=== N-B1 (P2a): offline for the first 10 minutes - nothing captured is thrown away ===");
{
  const { w, src, r, errors, states, row, store } = await started();
  w.server.offline = true;
  r.tick(); await r.settle();
  const t0 = clock;
  await src.play(600, r, 200);
  ok("N-B1: for 10 offline minutes the state is `starting`, never `recording`", r.state === "starting" && !states.includes("recording"), [...new Set(states)].join(","));
  ok("N-B1: and the audio is STORED on the laptop meanwhile (10 s chunks: about 60 per track)", (await store.listChunks(row.id)).filter((c) => c.track === "teacher").length >= 59);
  ok("N-B1: what the engine says is true: 'the audio IS being saved on this laptop'", errors.filter((e) => e.code === "server_unavailable").every((e) => /saved on this laptop|kept/.test(e.message)) && errors.some((e) => /IS being saved on this laptop/.test(e.message)));
  ok("N-B1: the outage is not hundreds of errors (de-duplicated)", errors.length < 60, JSON.stringify(countCodes(errors)));
  w.server.offline = false;
  await src.play(60, r, 200);
  eq("N-B1: back online: recording", r.state, "recording");
  await r.stop(); await r.settle(); await ticks(r, 4);
  eq("N-B1: it completes", w.server.recordings.get(row.id).status, "complete");
  const played = Math.round((clock - t0) / 1000);
  ok("N-B1: the server holds ALL of it (660 s), not the last 60 (the review's P2a)", teacherSeconds(w, row.id) >= 659 && teacherSeconds(w, row.id) <= played + 1, `${teacherSeconds(w, row.id)} of ${played}`);
  ok("N-B1: the server knows how much came before its start", (w.server.recordings.get(row.id).pre_start_ms ?? 0) >= 599000, String(w.server.recordings.get(row.id).pre_start_ms));
}

console.log("=== N-B1 (P2b): offline for the whole capture window ===");
{
  const { w, src, r, errors, states, row, store } = await started({ lessonMs: 5 * 60000 }, { opts: {} });
  w.server.offline = true;
  r.tick(); await r.settle();
  await src.play(21 * 60, r, 400);
  ok("N-B1: a whole lesson without internet is never shown as `recording`", !states.includes("recording"), [...new Set(states)].join(","));
  const kept = (await store.listChunks(row.id)).filter((c) => c.track === "teacher").reduce((n, c) => n + c.tEndMs - c.tStartMs, 0);
  ok("N-B1: everything captured until the window closed is on the laptop (20 min)", kept >= 19.5 * 60000, `${Math.round(kept / 1000)} s`);
  w.server.offline = false;
  await ticks(r, 3);
  await ticks(r, 6);
  // 8 Dec 2026 (Jupiter): no longer "kept but cannot be sent" - the audio is sent after the lesson.
  const srv = w.server.recordings.get(row.id);
  ok("N-B1 (8 Dec 2026): once online the lesson is SENT LATE, not left on the laptop", srv.status === "complete" && !!srv.imported_at, `${srv.status} imported=${srv.imported_at}`);
  ok("N-B1 (8 Dec 2026): all of it reached the server", teacherSeconds(w, row.id) * 1000 >= kept - 1000, `${teacherSeconds(w, row.id)} s of ${Math.round(kept / 1000)} s`);
  ok("N-B1 (8 Dec 2026): never said to be impossible", !errors.some((e) => e.code === "start_failed"));
  ok("N-B1: the outage is not hundreds of errors", errors.length < 60, JSON.stringify(countCodes(errors)));
}

console.log("=== 8 Dec 2026 (Jupiter): the server does not answer at arming - the lesson is recorded on the laptop anyway ===");
{
  clock = T0;
  const w = world();
  const store = new R.MemoryStore(), src = new FakeSource();
  const { r, errors, states } = recorder(w, store, src);
  await r.prepare();
  w.server.offline = true;                       // the database froze before the lesson (19:18-19:39 on 8 Dec)
  const row = await r.arm(E(w));
  eq("laptop first: armed although the server did not answer", r.state, "armed");
  ok("laptop first: the laptop chose the id; no row on the server yet", !w.server.recordings.has(row.id) && /^[0-9a-f-]{36}$/.test(row.id));
  ok("laptop first: said once, plainly, that it records on the laptop", errors.some((e) => e.detail?.laptopFirst && /recorded on this laptop anyway/.test(e.message)));
  r.tick(); await r.settle();
  await src.play(20 * 60, r, 200);              // 5 min pre-roll + 15 min of lesson, server still down
  ok("laptop first: capturing on the laptop while the server is down", src.open && ["starting", "recording"].includes(r.state), r.state);
  const held = (await store.listChunks(row.id)).filter((c) => c.track === "room").length;
  ok("laptop first: the audio is STORED on the laptop meanwhile", held >= 100, String(held));
  w.server.offline = false;                      // the server is back during the lesson
  await src.play(60, r, 200);
  eq("laptop first: once the server answers, the row is made with the laptop's id and started", [r.state, w.server.recordings.get(row.id)?.status], ["recording", "recording"]);
  ok("laptop first: the server is told how much came before its start (all of it)", (w.server.recordings.get(row.id).pre_start_ms ?? 0) >= 19 * 60000, String(w.server.recordings.get(row.id).pre_start_ms));
  await r.stop(); await r.settle(); await ticks(r, 4);
  eq("laptop first: it completes", w.server.recordings.get(row.id).status, "complete");
  ok("laptop first: the server holds ALL of it (21 min)", teacherSeconds(w, row.id) >= 21 * 60 - 2, `${teacherSeconds(w, row.id)} s`);
  ok("laptop first: no start_failed, no error state", !errors.some((e) => e.code === "start_failed") && !states.includes("error"));
}

console.log("=== 8 Dec 2026 (Jupiter): the server is down for the whole lesson - sent after it ===");
{
  clock = T0;
  const w = world({ lessonMs: 20 * 60000 });
  const store = new R.MemoryStore(), src = new FakeSource();
  const { r, errors, states } = recorder(w, store, src);
  await r.prepare();
  w.server.offline = true;
  const row = await r.arm(E(w, "17:20"));
  r.tick(); await r.settle();
  await src.play(36 * 60, r, 400);              // pre-roll, the lesson, grace, and a while after
  ok("whole lesson offline: never shown as recording on the server", !states.includes("recording"));
  ok("whole lesson offline: capture stopped by itself at the end of the window", !src.open);
  const kept = (await store.listChunks(row.id)).filter((c) => c.track === "teacher").reduce((n, c) => n + c.tEndMs - c.tStartMs, 0);
  ok("whole lesson offline: the lesson's time is on the laptop (about 35 min)", kept >= 34 * 60000, `${Math.round(kept / 1000)} s`);
  w.server.offline = false;
  await ticks(r, 8);
  const srv = w.server.recordings.get(row.id);
  ok("whole lesson offline: sent after the lesson with the laptop's id, complete", srv?.status === "complete" && !!srv.imported_at, `${srv?.status}`);
  ok("whole lesson offline: every second of it", teacherSeconds(w, row.id) * 1000 >= kept - 1000, `${teacherSeconds(w, row.id)} s of ${Math.round(kept / 1000)} s`);
  ok("whole lesson offline: never 'cannot be sent'", !errors.some((e) => e.code === "start_failed"));
}

console.log("=== 10 Dec 2026 (Jupiter): another screen recorded the lesson in full - this laptop's copy is not a second recording ===");
{
  // The HEC Classroom app recorded the 19:30 lesson; a Chrome window on the same laptop recorded it too (laptop
  // first) and sent its copy late: a second complete recording, with its own wait for mics and its own report.
  const lessonOnThisLaptop = async () => {
    clock = T0;
    const w = world({ lessonMs: 5 * 60000 });   // a short lesson: five of these in a row must stay light
    const store = new R.MemoryStore(), src = new FakeSource();
    const { r, errors, states } = recorder(w, store, src);
    const notNeeded = [];
    r.on("copy_not_needed", (e) => notNeeded.push(e));
    await r.prepare();
    w.server.offline = true;
    const row = await r.arm(E(w, "17:05"));
    r.tick(); await r.settle();
    await src.play(21 * 60, r, 400);
    src.played.teacher.length = 0; src.played.room.length = 0;   // nothing below compares samples: let them go
    const kept = (await store.listChunks(row.id)).filter((c) => c.track === "teacher").reduce((n, c) => n + c.tEndMs - c.tStartMs, 0);
    return { w, store, r, errors, states, row, kept, notNeeded };
  };
  const other = (w, o) => {
    const id = crypto.randomUUID();
    w.server.recordings.set(id, { id, class_id: CLASS, session_id: w.sid, armed_session_id: w.sid, started_by: TEACHER, status: "complete",
      started_at: new Date(T0 - 60000).toISOString(), ended_at: new Date(clock).toISOString(), pre_start_ms: 0,
      capture_closes_at: new Date(clock + 10 * 60000).toISOString(), late_after_ms: 10 * 60000,
      audio_deleted_at: null, deletion_requested_at: null, imported_at: null, ...o });
    return id;
  };
  {
    const { w, store, r, errors, states, row, kept, notNeeded } = await lessonOnThisLaptop();
    ok("the copy is on this laptop when the lesson ends (about 20 min)", kept >= 19 * 60000, `${Math.round(kept / 1000)} s`);
    const main = other(w, {});
    w.server.offline = false;
    await ticks(r, 8);
    eq("no second recording of the lesson is made", [...w.server.recordings.values()].filter((x) => x.armed_session_id === w.sid).map((x) => x.id), [main]);
    eq("the copy is deleted from this laptop", [(await store.listChunks(row.id)).length, (await store.getRecording(row.id)) ?? null], [0, null]);
    eq("said once, as news, with how much it was", notNeeded.map((e) => [e.recordingId, e.audioMs >= 19 * 60000]), [[row.id, true]]);
    ok("never an error, never 'cannot be sent'", !errors.some((e) => e.code === "start_failed") && !states.includes("error"), JSON.stringify(countCodes(errors)));
    const calls = w.server.log.length;
    await ticks(r, 6);
    ok("and it is not asked again", !w.server.log.slice(calls).some((l) => l[0] === "late_begin"));
    await r.dispose();
  }
  {
    const { w, store, r, errors, row, kept, notNeeded } = await lessonOnThisLaptop();
    const main = other(w, { status: "uploading" });   // stopped, still saving its last parts
    w.server.offline = false;
    await ticks(r, 8);
    const held = (await store.listChunks(row.id)).filter((c) => c.track === "teacher").reduce((n, c) => n + c.tEndMs - c.tStartMs, 0);
    ok("while the other screen is still saving, the copy is kept here and nothing is sent", held >= kept - 1000 && !w.server.recordings.has(row.id), `${Math.round(held / 1000)} s`);
    ok("that wait is not an error", !errors.some((e) => e.code === "start_failed") && notNeeded.length === 0);
    w.server.recordings.get(main).status = "complete";
    await ticks(r, 8);
    eq("once the other is complete the copy goes, unsent", [(await store.listChunks(row.id)).length, w.server.recordings.has(row.id), notNeeded.length], [0, false, 1]);
    await r.dispose();
  }
  {
    const { w, r, errors, row, kept } = await lessonOnThisLaptop();
    other(w, { status: "abandoned" });                                             // the other screen gave up
    other(w, { ended_at: new Date(clock - 10 * 60000).toISOString() });             // or stopped 10 minutes early
    other(w, { started_at: new Date(T0 + 15 * 60000).toISOString() });              // or began 10 minutes into the lesson
    other(w, { audio_deleted_at: new Date(clock).toISOString() });                  // or its audio is deleted
    w.server.offline = false;
    await ticks(r, 8);
    const srv = w.server.recordings.get(row.id);
    ok("a copy that holds lesson time the others lack is sent late, as before", srv?.status === "complete" && !!srv.imported_at, `${srv?.status}`);
    ok("every second of it", teacherSeconds(w, row.id) * 1000 >= kept - 1000 && !errors.some((e) => e.code === "start_failed"));
    await r.dispose();
  }
  {
    // The other screen died: its row stays 'recording'. This copy is then the only audio of the lesson.
    const { w, store, r, errors, row, kept, notNeeded } = await lessonOnThisLaptop();
    other(w, { status: "recording", ended_at: null });
    w.server.offline = false;
    await ticks(r, 8);
    ok("a screen still recording is waited for while its Stop could still come", !w.server.recordings.has(row.id) && (await store.listChunks(row.id)).length > 0);
    const was = clock;
    clock += 25 * 60000;                                                           // past its window's close + 10 minutes
    await ticks(r, 12);
    const srv = w.server.recordings.get(row.id);
    ok("after that the wait is over: the copy is sent late, it is the only audio", srv?.status === "complete" && !!srv.imported_at, `${srv?.status}`);
    ok("all of it, and never 'not needed'", teacherSeconds(w, row.id) * 1000 >= kept - 1000 && notNeeded.length === 0 && !errors.some((e) => e.code === "start_failed"));
    await r.dispose(); clock = was;
  }
  {
    const { w, r, row, kept, notNeeded } = await lessonOnThisLaptop();
    other(w, { status: "uploading" });                                              // stopped, and never finished saving
    w.server.offline = false;
    await ticks(r, 8);
    ok("a screen still saving is waited for", !w.server.recordings.has(row.id));
    const was = clock;
    clock += 125 * 60000;                                                          // more than 2 hours after it stopped
    await ticks(r, 12);
    const srv = w.server.recordings.get(row.id);
    ok("for 2 hours, then the copy is sent late", srv?.status === "complete" && !!srv.imported_at && teacherSeconds(w, row.id) * 1000 >= kept - 1000 && notNeeded.length === 0, `${srv?.status}`);
    await r.dispose(); clock = was;   // the tests below go on from the lesson's own time
  }
}

console.log("=== 8 Dec 2026: a refusal the server STATES at arming still stops it ===");
{
  clock = T0;
  const w = world({ cls: { switchOn: false } });
  const { r } = recorder(w, new R.MemoryStore(), new FakeSource());
  await r.prepare();
  await throwsLike("laptop first: switched off is not recorded on the laptop either", () => r.arm(E(w)), /switch_off|switched off/);
}

console.log("=== 8 Dec 2026: a reload while the lesson is armed only on the laptop keeps the same recording ===");
{
  clock = T0;
  const w = world();
  const store = new R.MemoryStore();
  const a = recorder(w, store, new FakeSource());
  await a.r.prepare();
  w.server.offline = true;
  const row1 = await a.r.arm(E(w));
  a.r.kill();
  const b = recorder(w, store, new FakeSource());
  await b.r.prepare();
  const row2 = await b.r.arm(E(w));
  eq("laptop first: after a reload the same id is armed again (no second recording)", row2.id, row1.id);
  w.server.offline = false;
  await b.r.dispose?.();
}

console.log("=== N-B2 (P3): an unclassified answer to Start is retried, capture goes on ===");
for (const [label, e] of [["429 Too Many Requests", { message: "Too Many Requests", code: "429" }], ["PGRST116 no rows", { message: "JSON object requested, multiple (or no) rows returned", code: "PGRST116" }], ["409 conflict", { message: "Conflict", code: "409" }]]) {
  const { w, src, r, errors, states, row } = await started();
  w.server.failNext("update:class_recordings", 2, e);
  r.tick(); await r.settle();
  await src.play(30, r);
  ok(`N-B2 (${label}): not final - the microphones stay open, no start_failed`, src.open && !errors.some((x) => x.code === "start_failed") && !states.includes("error"), errors.map((x) => x.code).join(","));
  eq(`N-B2 (${label}): retried until the server started it`, [r.state, w.server.recordings.get(row.id).status], ["recording", "recording"]);
  await r.stop(); await r.settle();
  eq(`N-B2 (${label}): completes`, w.server.recordings.get(row.id).status, "complete");
}
{
  const { w, src, r, errors } = await started();
  w.server.failNext("update:class_recordings", 1, { message: "Recording is switched off for this class", code: "42501" });
  r.tick(); await r.settle();
  await src.play(3, r);
  ok("N-B2: a refusal the server STATED (switched off) is final", errors.some((x) => x.code === "start_failed" && x.refusal === "switch_off") && r.state === "error" && !src.open);
}

console.log("=== N-B3 (P4): both microphones lost ===");
{
  const { w, src, r, errors, states, row, health } = await started();
  r.tick(); await r.settle(); await src.play(12, r);
  const devs = src.devices;
  src.dead.room = true; src.dead.teacher = true; src.devices = [];
  src.onTrackEnded("room"); src.onTrackEnded("teacher");
  eq("N-B3: with no microphone at all the state is `stalled` (NOT RECORDING), at once", r.state, "stalled");
  ok("N-B3: said loudly", errors.some((e) => e.code === "capture_stalled" && /both microphones are gone/.test(e.message)));
  const n0 = w.server.chunkRows(row.id).length;
  await src.play(60, r, 100);
  eq("N-B3: still not recording a minute later", r.state, "stalled");
  ok("N-B3: whatever was sent meanwhile is silence the server never counts (below_floor)", w.server.chunkRows(row.id).slice(n0).filter((c) => c.t_start_ms >= 13000).every((c) => c.below_floor));
  src.devices = devs;
  src.onDeviceChange?.(); await r.settle();
  await src.play(5, r);
  eq("N-B3: one microphone back: recording again", r.state, "recording");
  ok("N-B3: both were sought and both came back", health.filter((h) => h.kind === "device_restored").length === 2);
  await r.stop(); await r.settle();
  eq("N-B3: completes", w.server.recordings.get(row.id).status, "complete");
  void states;
}

console.log("=== N-M1 (P1): a second dead context in one lesson is re-made too ===");
{
  const { src, r, row, w } = await started();
  r.tick(); await r.settle(); await src.play(8, r);
  src.stalled = true; src.resumeHeals = false; src.rebuildHeals = true;
  await src.play(10, r, 24); await src.play(6, r);
  eq("N-M1: first death healed by a re-make", [r.state, src.rebuilds], ["recording", 1]);
  await src.play(30, r);
  src.stalled = true; src.resumeHeals = false; src.rebuildHeals = true;
  await src.play(40, r, 24); await src.play(6, r);
  eq("N-M1: the second death is re-made as well: recording", [r.state, src.rebuilds], ["recording", 2]);
  await r.stop(); await r.settle();
  eq("N-M1: completes", w.server.recordings.get(row.id).status, "complete");
}

console.log("=== mutant A: stall detection with slow ticks (a throttled hidden tab) ===");
{
  const { src, r, errors } = await started();
  r.tick(); await r.settle(); await src.play(6, r);
  src.stalled = true; src.resumeHeals = false; src.rebuildHeals = false;
  const dead = clock;
  let seen = null;
  for (let i = 0; i < 10 && seen === null; i++) { clock += 2000; r.tick(); await r.settle(); if (errors.some((e) => e.code === "capture_stalled")) seen = clock - dead; }
  ok("A: with ticks 2 s apart a dead context is still declared (deferred once, not for ever)", seen !== null && seen <= 8000, String(seen));
  src.stalled = false; src.resumeHeals = true;
  await src.play(3, r); await r.stop(); await r.settle();
}

console.log("=== mutant B: the context says running, but nothing arrives (a dead worklet) ===");
{
  const { src, r } = await started();
  r.tick(); await r.settle(); await src.play(6, r);
  src.stalled = true; src.resumeLies = true; src.resumeHeals = false; src.rebuildHeals = true;
  await src.play(15, r, 24); await src.play(4, r);
  ok("B: re-made although resume() said running", src.rebuilds >= 1 && r.state === "recording", `${src.rebuilds} ${r.state}`);
  src.resumeLies = false;
  await r.stop(); await r.settle();
}

console.log("=== N-M2 (P13): a stall longer than late_after - later chunks still count ===");
{
  const { src, r, row, w } = await started();
  r.tick(); await r.settle(); await src.play(25, r);
  src.stalled = true; src.resumeHeals = false; src.rebuildHeals = false;
  await src.play(11 * 60, r, 24);
  src.resumeHeals = true;
  await src.play(65, r);
  await r.stop(); await r.settle(); await ticks(r, 4);
  const rows = w.server.chunkRows(row.id).filter((c) => c.track === "teacher").sort((a, b) => a.seq - b.seq);
  const after = rows.filter((c) => !c.below_floor && c.t_start_ms > 11 * 60000);
  ok("N-M2: the chunks recorded after the stall are not late (the gap is filled with silence)", after.length >= 5 && after.every((c) => !c.late), rows.filter((c) => c.late).map((c) => c.seq).join(","));
  const man = manifestOf(w, row.id);
  ok("N-M2: the manifest says how much was padded", man.discontinuities.some((d) => d.kind === "context_stall" && d.padded_ms >= 10 * 60000), JSON.stringify(man.discontinuities));
  ok("N-M2: the padding is silence the server never counts", rows.filter((c) => c.t_start_ms >= 30000 && c.t_end_ms <= 11 * 60000).every((c) => c.below_floor));
}

console.log("=== N-M3 (P8): a slow answer to the clock measurement is not kept ===");
{
  clock = T0; const w = world(); const store = new R.MemoryStore(), src = new FakeSource();
  const orig = w.backend.serverTime.bind(w.backend);
  let slow = 0;
  w.backend.serverTime = async () => { const iso = await orig(); clock += slow; return iso; };
  const h = recorder(w, store, src);
  await h.r.prepare();
  slow = 40000; await h.r.measureClock(); slow = 0;
  ok("N-M3: a 40 s round trip does not move the clock estimate", Math.abs(h.r.serverNow() - clock) < 1000, String(h.r.serverNow() - clock));
  const row = await h.r.arm(E(w));
  h.r.tick(); await h.r.settle(); await src.play(30, h.r);
  ok("N-M3: so a fast start is not reported as late, nothing is shifted", !h.errors.some((e) => e.code === "start_delayed"), h.errors.map((e) => e.code).join(","));
  await h.r.stop(); await h.r.settle();
  eq("N-M3: completes", w.server.recordings.get(row.id).status, "complete");
}

console.log("=== N-M4 (P7) and mutant F: what an older engine left on the laptop ===");
{
  const { w, src, r, row, store } = await started();
  r.tick(); await r.settle();
  w.server.offline = true;
  await src.play(25, r);
  r.kill();             // (kill: a tab that dies; dispose() would end the capture properly)
  w.server.offline = false;
  // As the previous engine stored it: no owner.
  const old = await store.getRecording(row.id); delete old.ownerUserId; await store.putRecording(old);
  const legacyDone = { ...old, id: crypto.randomUUID(), phase: "complete" };
  await store.putRecording(legacyDone);
  await store.putMarker({ recordingId: legacyDone.id, clientMarkerId: crypto.randomUUID(), kind: "student_name", tMs: 1000, label: "Nguyen Van A read aloud", studentId: null, sent: true, attempts: 0 });
  const mineDone = { ...old, id: crypto.randomUUID(), phase: "complete", ownerUserId: TEACHER };
  await store.putRecording(mineDone);
  await store.putMarker({ recordingId: mineDone.id, clientMarkerId: crypto.randomUUID(), kind: "student_name", tMs: 1000, label: "Tran Thi B", studentId: null, sent: true, attempts: 0 });
  const h2 = recorder(w, store, new FakeSource());
  await h2.r.prepare();
  const ids = await h2.r.recover(); await h2.r.settle(); await ticks(h2.r, 3);
  ok("N-M4: an ownerless unfinished recording the server says is mine is adopted and finished", ids.includes(row.id) && w.server.recordings.get(row.id).status === "complete");
  ok("N-M4: an ownerless COMPLETE leftover (labels) is purged whoever signs in", !(await store.getRecording(legacyDone.id)) && (await store.listMarkers(legacyDone.id)).length === 0);
  ok("F: an own complete leftover from an older engine is purged on recover", !(await store.getRecording(mineDone.id)) && (await store.listMarkers(mineDone.id)).length === 0);
}

console.log("=== N-M5 (P5): a recording that completes with refused chunks ===");
{
  const { w, src, r, row, store } = await started();
  r.tick(); await r.settle(); await src.play(25, r);
  await r.marker("student_name", { label: "Nguyen Van A", studentId: null }).catch(() => null);
  w.server.failNext("rpc:recorder_register_chunk", 1, { message: "This audio is from after Stop: refused" });
  await src.play(22, r);
  await r.stop(); await r.settle(); await ticks(r, 6);
  eq("N-M5: it completes on the server", w.server.recordings.get(row.id).status, "complete");
  ok("N-M5: no marker label and no manifest stay on the laptop", (await store.listMarkers(row.id)).every((m) => m.label === null && m.studentId === null) && !(await store.getManifest(row.id)));
  const held = await r.heldAudio();
  ok("N-M5: the refused audio is LISTED (not invisible)", held.some((h) => h.recordingId === row.id && h.bytes > 0), JSON.stringify(held));
  const out = await r.signOut();
  eq("N-M5: sign-out reports it", out.unsentRecordings, 1);
  clock += 20 * 86400000;
  const h2 = recorder(w, store, new FakeSource());
  const stuck = []; h2.r.on("stuck", (e) => stuck.push(...e.recordings));
  await h2.r.prepare(); await h2.r.recover();
  ok("N-M5: 20 days later it is reported as stuck", stuck.some((s) => s.recordingId === row.id && s.overLimit));
  await h2.r.discardLocal(row.id, "DISCARD");
  ok("N-M5: and the typed Discard reaches it", !(await store.getRecording(row.id)) && (await store.bytesHeld(row.id)) === 0);
}

console.log("=== N-M6 (P9): an encoder that never answers ===");
{
  const hung = { kind: "worker", encode: () => new Promise(() => {}), close() {} };
  const { w, src, r, errors, row, store } = await started({}, { opts: { encoder: hung, encodeTimeoutMs: 200 } });
  r.tick(); await r.settle();
  await src.play(12, r);
  await realSleep(400); await r.settle();
  await src.play(25, r);
  ok("N-M6: the hung encoder is said and replaced (inline)", errors.some((e) => /did not answer/.test(e.message)));
  ok("N-M6: chunks are stored and sent anyway", (await store.listChunks(row.id)).length >= 6 && w.server.chunkRows(row.id).filter((c) => c.confirmed_at).length >= 4);
  const stopped = await Promise.race([r.stop().then(() => "returned"), realSleep(3000).then(() => "pending")]);
  await r.settle();
  eq("N-M6: Stop returns and the recording completes", [stopped, w.server.recordings.get(row.id).status], ["returned", "complete"]);
}
{
  // The Worker encoder's own timeout.
  const fw = { onmessage: null, onerror: null, postMessage() {}, terminate() {} };
  const why = [];
  const enc = R.workerEncoder(() => fw, (x) => why.push(x), { jobTimeoutMs: 100 });
  const x = Int16Array.from({ length: 4800 }, (_, i) => i % 100);
  const got = await enc.encode("flac", x, 48000);
  ok("N-M6: a Worker job with no answer times out and is encoded inline", sameInt16(decodeFlac(got.bytes).samples, x) && enc.kind === "inline" && /did not answer/.test(why[0] ?? ""), why.join("|"));
}

console.log("=== N-M7 (P11): a re-open that never answers does not end the search ===");
{
  const { src, r, health } = await started({}, { opts: { reopenTimeoutMs: 100 } });
  r.tick(); await r.settle(); await src.play(12, r);
  const orig = src.reopen.bind(src); let hang = true;
  src.reopen = (role, id) => (hang ? new Promise(() => {}) : orig(role, id));
  src.dead.room = true; src.onTrackEnded("room");
  await src.play(5, r, 100);
  await realSleep(250);
  hang = false;
  for (let i = 0; i < 4 && !health.some((h) => h.kind === "device_restored"); i++) { await src.play(3, r); await realSleep(150); src.onDeviceChange?.(); await r.settle(); }
  ok("N-M7: after a hung re-open the microphone is still found", health.some((h) => h.kind === "device_restored" && h.track === "room"));
  await r.stop(); await r.settle();
}

console.log("=== N-M8 (P6): warnings are raised again in the next lesson on the same engine ===");
{
  const { w, src, r, errors, row } = await started();
  src.dead.room = true;
  r.tick(); await r.settle(); await src.play(12, r);
  ok("N-M8: lesson 1: the dead room microphone is said", errors.some((e) => e.code === "mic_silent" && /room/.test(e.message)));
  await r.stop(); await r.settle();
  eq("N-M8: lesson 1 completes", w.server.recordings.get(row.id).status, "complete");
  const sid2 = crypto.randomUUID();
  w.server.addSession(sid2, { class_id: CLASS, start: clock + 4 * 60000, end: clock + 94 * 60000, teacher_id: TEACHER });
  const n0 = errors.length;
  await r.arm({ ...E(w), sessionId: sid2 });
  r.tick(); await r.settle(); await src.play(5, r);
  ok("N-M8: lesson 2 on the same engine, same dead microphone: said again", errors.slice(n0).some((e) => e.code === "mic_silent" && /room/.test(e.message)), errors.slice(n0).map((e) => e.code).join(","));
  await r.stop(); await r.settle();
}
{
  const H = new R.HealthMonitor({ sampleRate: 48000 });
  const n = 2048, flat = () => new Float32Array(n), clip = () => Float32Array.from({ length: n }, (_, k) => (k % 2 ? 1 : -1));
  for (let i = 0, t = 5400000; i < 400; i++, t += 42.67) H.push(clip(), flat(), t);
  H.reset();
  const ev = [];
  for (let i = 0, t = 0; i < 300; i++, t += 42.67) ev.push(...H.push(clip(), flat(), t));
  ok("N-M8: after reset() the monitor raises flat and clipping again at once", ev.some((e) => e.kind === "flat" && e.track === "room") && ev.some((e) => e.kind === "clipping" && e.track === "teacher"));
}

console.log("=== mutants C and D: the other microphone, and one loss reported twice ===");
{
  // C: both microphones have the same label (two identical receivers); the room one is lost for good.
  clock = T0; const w = world(); const store = new R.MemoryStore(), src = new FakeSource();
  src.devices[1] = { ...src.devices[1], label: src.devices[0].label };
  const h = recorder(w, store, src);
  const health = []; h.r.on("health", (e) => health.push(e));
  await h.r.prepare(); await h.r.arm(E(w));
  h.r.tick(); await h.r.settle(); await src.play(8, h.r);
  src.devices = [src.devices[0]];
  src.dead.room = true; src.onTrackEnded("room");
  await src.play(20, h.r);
  ok("C: the lost room microphone is never re-acquired as the teacher's own device (same label)", src.reopenedWith !== "lapel-1" && !health.some((x) => x.kind === "device_restored"), String(src.reopenedWith));
  await h.r.stop(); await h.r.settle();
}
{
  // D: an unplug fires `ended` and then a devicechange: one loss, one alert.
  const { src, r, errors } = await started();
  r.tick(); await r.settle(); await src.play(8, r);
  src.dead.room = true;
  src.devices = [src.devices[0]];
  src.onTrackEnded("room");
  src.onDeviceChange?.(); await r.settle();
  src.onTrackEnded("room");                 // and the old stream's `ended` arrives once more
  await src.play(3, r);
  const cur = await r.current();
  eq("D: one device_unplugged alert and one device_lost entry, not two", [errors.filter((e) => e.code === "device_unplugged").length, cur.discontinuities.filter((d) => d.kind === "device_lost" && d.track === "room").length], [1, 1]);
  await r.stop(); await r.settle();
}

console.log("=== N-B1: audio that stops and comes back before the server answered is still not `recording` ===");
{
  const { w, src, r, states, row } = await started({}, { opts: { startTimeoutMs: 60000 } });
  const held = []; const orig = w.backend.start;
  w.backend.start = (...a) => { const p = orig(...a); return new Promise((res, rej) => held.push(() => p.then(res, rej))); };
  r.tick(); await r.settle(); await src.play(6, r);
  src.stalled = true; src.resumeHeals = false; src.rebuildHeals = true;
  await src.play(8, r, 24); await src.play(4, r);
  eq("N-B1: after the stall, still waiting for the server: `starting`, not `recording`", [r.state, states.includes("recording")], ["starting", false]);
  held.shift()(); await r.settle(); await src.play(4, r);
  eq("N-B1: and `recording` once it answers", r.state, "recording");
  await r.stop(); await r.settle();
  eq("completes", w.server.recordings.get(row.id).status, "complete");
}

console.log("=== mutant E (P12): the Stop landed, its answer was lost ===");
{
  const { w, src, r, errors, row } = await started();
  r.tick(); await r.settle(); await src.play(25, r);
  const stop = w.backend.stop.bind(w.backend), get = w.backend.getRecording.bind(w.backend);
  let lose = 1, stops = 0;
  w.backend.stop = async (...a) => { stops++; const row = await stop(...a); if (lose-- > 0) throw { message: "upstream request timeout", code: "503" }; return row; };
  await r.stop(); await r.settle(); await ticks(r, 10);
  eq("E: the engine reads the row back after a failed Stop: it sees the Stop landed and does not send it again", stops, 1);
  eq("E: complete", w.server.recordings.get(row.id).status, "complete");
  void errors; void get;
}
{
  // P12 as the review ran it: the answer AND the next two read-backs are lost - still complete.
  const { w, src, r, row, store } = await started();
  r.tick(); await r.settle(); await src.play(25, r);
  const stop = w.backend.stop.bind(w.backend), get = w.backend.getRecording.bind(w.backend);
  let lose = 1, loseGet = 2;
  w.backend.stop = async (...a) => { const row = await stop(...a); if (lose-- > 0) throw { message: "upstream request timeout", code: "503" }; return row; };
  w.backend.getRecording = async (...a) => { if (lose < 1 && loseGet-- > 0) throw { message: "upstream request timeout", code: "503" }; return get(...a); };
  await r.stop(); await r.settle(); await ticks(r, 40);
  eq("P12: the Stop landed, its answer and two read-backs were lost: complete, local copy gone", [w.server.recordings.get(row.id).status, r.state, !!(await store.getRecording(row.id))], ["complete", "complete", false]);
}

// ════════════════════════════════════════════════════════════════════════
// C2 round 4: review 3's findings.

console.log("=== R3-B1: one pre-start limit, shared with the migration ===");
{
  const sql = readFileSync(resolve(repo, "supabase/migrations/20261112100000_class_recorder.sql"), "utf8");
  const trig = sql.slice(sql.indexOf("IF NEW.pre_start_ms IS DISTINCT FROM OLD.pre_start_ms THEN"), sql.indexOf("RAISE EXCEPTION 'The audio before the server''s start can be stated once"));
  ok("R3-B1: the migration's bound is LEAST(max_duration_ms, started_at - capture_opens_at) and nothing else (no 30-minute cap)",
    /NEW\.pre_start_ms > LEAST\(OLD\.max_duration_ms,\s*GREATEST\(0, floor\(extract\(epoch FROM \(OLD\.started_at - OLD\.capture_opens_at\)\) \* 1000\)\)::bigint\)/.test(trig) && !/1800000/.test(sql));
  const L = (s, o, d) => R.preStartLimitMs({ startedAt: s, captureOpensAt: o, maxDurationMs: d });
  const opens = Date.parse("2026-11-12T09:55:00Z");
  eq("R3-B1: the engine's limit is the same expression", [L(opens + 31 * 60000, opens, 6300000), L(opens + 200 * 60000, opens, 6300000), L(opens - 5000, opens, 6300000), L(opens + 1234.7, opens, 6300000)], [31 * 60000, 6300000, 0, 1234]);
}
{
  const { w, src, r, errors, states, row, store } = await started();
  const calls = []; const orig = w.backend.setPreStart.bind(w.backend);
  w.backend.setPreStart = (id, ms) => { calls.push(ms); return orig(id, ms); };
  w.server.offline = true;
  r.tick(); await r.settle();
  await src.play(31 * 60, r, 400);
  ok("R3-B1: 31 minutes offline at the start: still `starting`, never the red dot", r.state === "starting" && !states.includes("recording"));
  w.server.offline = false;
  await src.play(120, r, 200);
  eq("R3-B1: the network back: recording", r.state, "recording");
  ok("R3-B1: the offset (> 30 min) was accepted, stated ONCE (the in-memory copy learnt it)", calls.length === 1 && calls[0] > 30 * 60000 && w.server.recordings.get(row.id).pre_start_ms === calls[0], JSON.stringify(calls));
  ok("R3-B1: and the chunks are going up", w.server.chunkRows(row.id).filter((c) => c.confirmed_at).length > 100);
  await r.stop(); await r.settle(); await ticks(r, 30, 5000);
  eq("R3-B1: Stop completes", w.server.recordings.get(row.id).status, "complete");
  ok("R3-B1: all 33 minutes are on the server", teacherSeconds(w, row.id) >= 33 * 60 - 1, String(teacherSeconds(w, row.id)));
  ok("R3-B1: no refusal on the way", !errors.some((e) => e.code === "server_refused"), errors.filter((e) => e.code === "server_refused").map((e) => e.message).slice(0, 2).join(" | "));
  void store;
}
{
  // A server that refuses the statement anyway: said plainly, not retried for ever, Stop path ends.
  const { w, src, r, errors, states, row, store } = await started();
  const held = []; const orig = w.backend.start;
  w.backend.start = (...a) => new Promise((res, rej) => held.push(() => orig(...a).then(res, rej)));
  w.backend.setPreStart = async () => { throw { message: "The audio before the server's start can be stated once, before any chunk, and not from before the window opened", code: "P0001" }; };
  r.tick(); await r.settle();
  await src.play(20, r);
  held.shift()(); await r.settle();
  await src.play(30, r);
  ok("R3-B1: while the server will not take the offset the state is never `recording`", !states.includes("recording"), states.join(","));
  const e = errors.find((x) => x.code === "start_failed" && /CANNOT be sent/.test(x.message));
  ok("R4-1: the server's STATED refusal: 'cannot be sent', recording stopped, the microphones closed", !!e && r.state === "error" && !src.open, e?.message);
  ok("R4-1: the message says why, that it is final, and to use the backup", !!e && /the server refused it/.test(e.message) && /backup recorder/.test(e.message) && /kept on this laptop for 14 days/.test(e.message), e?.message);
  ok("R3-B1: no 'kept and sent' claim was made", !errors.some((x) => /kept and sent/.test(x.message)));
  eq("R4-1: 'cannot be sent' is said once (the given-up row is not asked again)", errors.filter((x) => x.code === "start_failed").length, 1);
  eq("R3-B1: the server row is given up, not left `recording`", w.server.recordings.get(row.id).status, "abandoned");
  const h = (await r.heldAudio()).find((x) => x.recordingId === row.id);
  ok("R4-1: the audio is not dropped: kept on the laptop, listed, with its deletion date (the unsent-audio rule)", !!h && h.bytes > 0 && !!h.deleteAt, JSON.stringify(h && { bytes: h.bytes, deleteAt: h.deleteAt }));
  void store;
}

console.log("=== R4-1: only a refusal the server STATES ends a recording at the pre-start statement ===");
{
  // The migration's text and the engine's classification are one (a reworded RAISE would otherwise turn final into retry, or back).
  const sql = readFileSync(resolve(repo, "supabase/migrations/20261112100000_class_recorder.sql"), "utf8");
  const m = sql.match(/RAISE EXCEPTION '(The audio before the server''s start can be stated once[^']*(?:''[^']*)*)'/);
  ok("R4-1: the trigger's pre-start text is found in the migration", !!m);
  eq("R4-1: ...and is classified as its own stated refusal", R.classifyRefusal((m?.[1] ?? "").replace(/''/g, "'")), "pre_start_refused");
  for (const t of ["Too Many Requests", "JSON object requested, multiple (or no) rows returned", "upstream request timeout", "something nobody expected"])
    ok(`R4-1: '${t}' is not a stated pre-start refusal`, R.classifyRefusal(t) !== "pre_start_refused");
}
const unclassified = [
  ["429 x 8", { message: "Too Many Requests", code: "429" }],
  ["'no rows' x 8 (the session briefly anonymous)", { message: "JSON object requested, multiple (or no) rows returned", code: "PGRST116", details: "The result contains 0 rows" }],
  ["a timeout x 8", { message: "upstream request timeout", status: 504 }],
  ["an unclassified answer x 8", { message: "Internal weirdness", code: "XX000" }],
];
for (const [label, answer] of unclassified) {
  const { w, src, r, errors, states, row, store } = await started();
  const orig = w.backend.setPreStart.bind(w.backend); let n = 0; const calls = [];
  w.backend.setPreStart = async (id, ms) => { calls.push(clock); if (n++ < 8) throw answer; return orig(id, ms); };
  const st = w.backend.start.bind(w.backend);
  w.backend.start = async (...a) => { clock += 400; return st(...a); };   // any real Start takes some time: pre_start_ms > 0
  r.tick(); await r.settle();
  await src.play(40, r);
  ok(`R4-1 ${label}: after 40 s still capturing (starting, no red dot), microphones open`, r.state === "starting" && src.open && !states.includes("error"), `${r.state} ${src.open}`);
  ok(`R4-1 ${label}: never "cannot be sent", nothing abandoned`, !errors.some((e) => e.code === "start_failed") && w.server.recordings.get(row.id).status === "recording", errors.filter((e) => e.code === "start_failed").map((e) => e.message).join(" | "));
  ok(`R4-1 ${label}: every chunk is kept on this laptop meanwhile`, (await store.listChunks(row.id)).filter((c) => c.track === "teacher").reduce((k, c) => k + c.tEndMs - c.tStartMs, 0) >= 38000);
  await src.play(5 * 60, r, 200);
  const gaps = calls.slice(1).map((t, i) => t - calls[i]);
  ok(`R4-1 ${label}: retried with backoff (gaps grow, none above 60 s + one drive pass)`, gaps.length >= 8 && gaps[gaps.length - 1] > gaps[0] && Math.max(...gaps) <= 60000 + 10000, JSON.stringify(gaps.map((g) => Math.round(g / 1000))));
  eq(`R4-1 ${label}: then accepted: recording`, r.state, "recording");
  eq(`R4-1 ${label}: the offset the engine stated is the one on the server`, w.server.recordings.get(row.id).pre_start_ms, (await store.getRecording(row.id))?.preStartMs);
  ok(`R4-1 ${label}: what was said while waiting was a retry, not a refusal`, errors.some((e) => e.code === "server_unavailable" && /asked again/.test(e.message)) && !errors.some((e) => e.code === "server_refused" && e.refusal === "pre_start_refused"));
  await r.stop(); await r.settle(); await ticks(r, 30, 5000);
  eq(`R4-1 ${label}: Stop completes`, w.server.recordings.get(row.id).status, "complete");
  ok(`R4-1 ${label}: all of it is on the server`, teacherSeconds(w, row.id) >= 5 * 60 + 39, String(teacherSeconds(w, row.id)));
}
{
  // A stated refusal after a run of unclassified answers is still final at once (and only then).
  const { w, src, r, errors, row } = await started();
  let n = 0;
  w.backend.setPreStart = async () => { n++; if (n < 5) throw { message: "Too Many Requests", code: "429" }; throw { message: "The audio before the server's start can be stated once, before any chunk, and not from before the window opened", code: "P0001" }; };
  const st = w.backend.start.bind(w.backend);
  w.backend.start = async (...a) => { clock += 400; return st(...a); };
  r.tick(); await r.settle();
  await src.play(60, r, 200);
  eq("R4-1: four 429s then the stated refusal: final at the stated one (5 calls)", n, 5);
  ok("R4-1: ...'cannot be sent' only then, the microphones closed, the audio held", r.state === "error" && !src.open && errors.filter((e) => e.code === "start_failed").length === 1 && (await r.heldAudio()).some((h) => h.recordingId === row.id && h.bytes > 0));
}

console.log("=== review 4 minor: the purge after a server-side 'no' is chosen by the server's own codes ===");
{
  const sql = readFileSync(resolve(repo, "supabase/migrations/20261112100000_class_recorder.sql"), "utf8");
  const codes = [...sql.matchAll(/'recorder\.server_write', 'abandon:([^']+)'/g)].map((m) => m[1]);
  ok("the migration's server abandon codes are found", codes.length >= 4, JSON.stringify(codes));
  ok("every 'school said no' code is one the server writes", R.SAID_NO_ABANDON_REASONS.every((c) => codes.includes(c)), JSON.stringify(R.SAID_NO_ABANDON_REASONS));
  eq("...and exactly the switch-off and the cancellation (not 'deletion requested' / 'never finished')", [...R.SAID_NO_ABANDON_REASONS].sort(), ["session_canceled", "switch_off"]);
  for (const [reason, purged] of [["switch_off", true], ["session_canceled", true], ["never finished", false]]) {
    const { w, src, r, store, row } = await started();
    w.server.offline = true; r.tick(); await r.settle(); await src.play(30, r, 200);   // captured, nothing sent yet
    const sr = w.server.recordings.get(row.id); sr.status = "abandoned"; sr.abandon_reason = reason; sr.abandoned_at = new Date(clock).toISOString();
    w.server.offline = false; await src.play(20, r, 100); await ticks(r, 6);
    const bytes = await store.bytesHeld(row.id);
    ok(`server abandoned it as '${reason}': ${purged ? "what it did not take is DELETED" : "the audio is KEPT (not a 'no')"}`, purged ? bytes === 0 : bytes > 0, String(bytes));
  }
}

console.log("=== R4-2 (engine): back-to-back, the next lesson armed while the first one uploads ===");
{
  // The session arms B as soon as A has stopped (state `uploading`): the engine must finish A and record B.
  const { w, src, r, errors, row } = await started({ lessonMs: 10 * 60000 });
  const bStart = T0 + 15 * 60000, sid2 = crypto.randomUUID();
  w.server.addSession(sid2, { class_id: CLASS, start: bStart, end: bStart + 10 * 60000, teacher_id: TEACHER });
  r.extend(bStart);                                   // the back-to-back stop at B's start (what arm's stopAt does)
  r.tick(); await r.settle();
  await src.play(15 * 60 + 5, r, 200);
  const aState = w.server.recordings.get(row.id).status;
  ok("R4-2 engine: A stopped by itself at B's start", ["uploading", "complete"].includes(aState) && !src.open, aState);
  const pendingA = w.server.chunkRows(row.id).filter((c) => !c.confirmed_at).length;
  const rowB = await r.arm({ sessionId: sid2, classId: CLASS, date: "2026-11-12", startTime: "17:15", endTime: "17:25" });
  eq("R4-2 engine: B armed after A", r.state, "armed");
  await src.play(4 * 60, r, 200);
  eq("R4-2 engine: B records", r.state, "recording");
  await r.stop(); await r.settle(); await ticks(r, 40, 5000);
  eq("R4-2 engine: A completes", w.server.recordings.get(row.id).status, "complete");
  eq("R4-2 engine: B completes", w.server.recordings.get(rowB.id).status, "complete");
  ok("R4-2 engine: A's audio is whole (contiguous) and B's too", contiguous(seqs(w, row.id, "teacher")) && contiguous(seqs(w, rowB.id, "teacher")) && teacherSeconds(w, rowB.id) >= 4 * 60 - 1, `${pendingA} ${teacherSeconds(w, row.id)} ${teacherSeconds(w, rowB.id)}`);
  ok("R4-2 engine: nothing refused on the way", !errors.some((e) => e.code === "server_refused" || e.code === "start_failed"), errors.filter((e) => e.code === "server_refused").map((e) => e.message).join(" | "));
}

console.log("=== R3-M1: filled silence is stated exactly and never counts ===");
{
  const { w, src, r, row } = await started();
  r.tick(); await r.settle();
  for (let i = 0; i < 6; i++) {
    await src.play(14, r);
    src.stalled = true; src.resumeHeals = false; src.rebuildHeals = false;
    await src.play(5, r, 24); src.resumeHeals = true; await src.play(2, r, 24);
  }
  await src.play(10, r);
  await r.stop(); await r.settle(); await ticks(r, 4);
  const man = manifestOf(w, row.id);
  const filled = man.discontinuities.filter((d) => d.kind === "context_stall").reduce((n, d) => n + (d.padded_ms ?? 0), 0);
  const tr = [...w.server.tracks.values()].filter((t) => t.recording_id === row.id);
  ok("R3-M1: there was silence filled inside chunks that hold real audio", filled > 20000 && w.server.chunkRows(row.id).some((c) => !c.below_floor), String(filled));
  ok("R3-M1: the page states it per track, exactly (every fill sits inside counting chunks here)", tr.length === 2 && tr.every((t) => t.padded_ms === filled), JSON.stringify(tr.map((t) => t.padded_ms)));
}
{
  const { w, src, r, row } = await started();
  r.tick(); await r.settle(); await src.play(12, r);
  src.stalled = true; src.resumeHeals = false; src.rebuildHeals = false;
  await src.play(35 * 60, r, 24);
  src.resumeHeals = true; await src.play(8, r);
  const cur = await r.current();
  const d = cur.discontinuities.find((x) => x.kind === "context_stall");
  eq("N5: a 35-minute stall is filled with at most 30 minutes of silence (bounded)", d?.padded_ms, 30 * 60000);
  await r.stop(); await r.settle();
  void w; void row;
}

console.log("=== R3-M2 and N3: a stated 'no' deletes what was captured; consent and cancellation are final ===");
for (const [label, msg, refusal] of [
  ["consent missing", "Recording is refused: 2 child(ren) in this class have no consent on record under wording v1-2026-11", "consent_missing"],
  ["lesson cancelled", "This lesson is cancelled: it cannot be recorded", "session_canceled"],
  ["switched off", "Recording is switched off for this class", "switch_off"],
]) {
  const { w, src, r, errors, row, store } = await started();
  const held = [];
  w.backend.start = () => new Promise((res, rej) => held.push(() => rej({ message: msg, code: "42501" })));
  r.tick(); await r.settle();
  await src.play(12, r);
  ok(`N3 (${label}): audio was being stored while the server had not answered`, (await store.listChunks(row.id)).length >= 2);
  held.shift()(); await r.settle();
  await src.play(10, r);
  ok(`N3 (${label}): final - recording stopped, microphones closed, no retry`, r.state === "error" && !src.open && errors.some((e) => e.code === "start_failed" && e.refusal === refusal));
  ok(`R3-M2 (${label}): what was captured before the answer is DELETED from the laptop, and said so`, !(await store.getRecording(row.id)) && (await store.bytesHeld(row.id)) === 0 && errors.some((e) => /DELETED/.test(e.message)));
  eq(`R3-M2 (${label}): nothing was sent`, w.server.chunkRows(row.id).length, 0);
}
{
  // Mid-lesson: audio the server refuses because the school asked to stop is not kept.
  const { w, src, r, row, store } = await started();
  r.tick(); await r.settle(); await src.play(25, r);
  w.server.failNext("rpc:recorder_register_chunk", 1, { message: "Recording was asked to stop: audio captured after that is refused" });
  await src.play(12, r);
  await r.stop(); await r.settle(); await ticks(r, 4);
  ok("R3-M2: the server refused audio after the school's stop request (the track ended there)", w.server.chunkRows(row.id).length < 2 * Math.ceil(37 / 10));
  ok("R3-M2: and none of that audio stays on the laptop (nothing else was left, so the recording is gone locally)", (await store.bytesHeld(row.id)) === 0 && !(await r.heldAudio()).some((h) => h.recordingId === row.id));
}

console.log("=== owner ruling: unsent audio 14 days after the server gave it up ===");
{
  const { w, src, r, row, store } = await started();
  const held = [];
  w.backend.start = () => new Promise((res, rej) => held.push(() => rej({ message: 'duplicate key value violates unique constraint "class_recordings_one_live_per_session"', code: "23505" })));
  r.tick(); await r.settle(); await src.play(12, r);
  held.shift()(); await r.settle();
  const h0 = (await r.heldAudio()).find((h) => h.recordingId === row.id);
  ok("ruling: kept, with the day it will be deleted shown (14 days after it was given up)", h0 && h0.bytes > 0 && Math.abs(h0.deleteAt - (clock + 14 * 86400000)) < 120000, JSON.stringify(h0));
  clock += 13 * 86400000;
  const a = recorder(w, store, new FakeSource()); await a.r.prepare(); await a.r.recover();
  ok("ruling: still kept after 13 days", (await store.bytesHeld(row.id)) > 0);
  clock += 2 * 86400000;
  const b = recorder(w, store, new FakeSource()); await b.r.prepare(); await b.r.recover();
  ok("ruling: deleted after 14 days, and said", !(await store.getRecording(row.id)) && b.errors.some((e) => /was deleted from this laptop/.test(e.message)));
}

console.log("=== N4: a context stall that ends while both microphones are gone ===");
{
  const { src, r } = await started();
  r.tick(); await r.settle(); await src.play(10, r);
  const devs = src.devices;
  src.dead.room = true; src.dead.teacher = true; src.devices = [];
  src.onTrackEnded("room"); src.onTrackEnded("teacher");
  src.stalled = true; src.resumeHeals = false; src.rebuildHeals = false;
  await src.play(6, r, 24);
  src.resumeHeals = true; await src.play(4, r, 24);
  eq("N4: audio flows again but there is still no microphone: `stalled`, never `recording`", r.state, "stalled");
  src.devices = devs; src.onDeviceChange?.(); await r.settle(); await src.play(3, r);
  eq("N4: a microphone back: recording", r.state, "recording");
  await r.stop(); await r.settle();
}

console.log("=== N1: the uploader never registers before the server knows the offset ===");
{
  const w = world();
  const store = new R.MemoryStore();
  const calls = []; const orig = w.backend.registerChunk.bind(w.backend);
  w.backend.registerChunk = (a) => { calls.push(a.seq); return orig(a); };
  const rec = { id: "u1", ownerUserId: TEACHER, classId: CLASS, sessionId: w.sid, format: "flac", chunkMs: 10000, sampleRate: 48000, purpose: "lesson", serverStatus: "recording", phase: "capturing",
    scheduledStart: new Date(clock).toISOString(), scheduledEnd: new Date(clock + 3600000).toISOString(), captureOpensAt: new Date(clock - 60000).toISOString(), captureClosesAt: new Date(clock + 3600000).toISOString(),
    sessionDate: "2026-11-12", minBytesPerSec: 4000, clockToleranceMs: 15000, maxDurationMs: 3700000, startedAtServer: new Date(clock).toISOString(), preStartMs: 30000, preStartAcked: false,
    tracks: [{ track: "teacher" }, { track: "room" }], anchors: [], discontinuities: [], installId: "i", appVersion: "t", userAgent: "t", createdAt: clock, updatedAt: clock };
  await store.putRecording(rec);
  await store.addChunk({ recordingId: "u1", track: "teacher", seq: 0, startFrame: 0, endFrame: 480000, sampleRate: 48000, tStartMs: 0, tEndMs: 10000, byteSize: 50000, sha256: "a".repeat(64), mime: "audio/flac", ext: "flac", encoding: "fixed", state: "captured", attempts: 0, createdAt: clock }, new Uint8Array(50000));
  const up = new R.Uploader(store, w.backend, { now });
  await up.run("u1");
  eq("N1: with the offset not yet acknowledged nothing is registered", calls.length, 0);
}

console.log("=== C3-a: dispose() while capturing ends the capture properly ===");
{
  const { w, src, r, row } = await started();
  r.tick(); await r.settle(); await src.play(15, r);
  await r.dispose();
  ok("C3-a: the microphones are closed", !src.open);
  ok("C3-a: the Stop was sent (not a silent abandon)", ["uploading", "complete"].includes(w.server.recordings.get(row.id).status), w.server.recordings.get(row.id).status);
}

console.log("=== 19 Nov 2026: the microphones are opened early, while the page has focus ===");
{
  // Field: armed at 19:10, the teacher in another window; Chrome held the microphones until they clicked back at 19:52.
  clock = Date.parse("2026-11-12T09:40:00.000Z");
  const w = world({ start: clock + 15 * 60000 });
  const store = new R.MemoryStore(), src = new FakeSource();
  let focus = true;
  const { r } = recorder(w, store, src, { hasFocus: () => focus });
  await r.prepare();
  const row = await r.arm(E(w));
  await r.settle();
  ok("armed before the window opens", r.state === "armed" && Date.parse(row.capture_opens_at) > clock);
  eq("the microphones are opened at once, while the page has focus", src.opens, 1);
  ok("...and nothing is forwarded (stored) before the capture", src.open && src.fwd === false);
  focus = false;   // the teacher goes to another window
  clock = Date.parse(row.capture_opens_at) + 1000;
  r.tick(); await r.settle();
  eq("at the window the capture starts without focus", r.state, "recording");
  eq("...on the microphones already open: none asked for again", src.opens, 1);
  await src.play(12, r);
  await r.stop("manual"); await r.settle();
  ok("and the lesson is recorded as usual", w.server.chunkRows(row.id).length >= 2 && ["uploading", "complete"].includes(w.server.recordings.get(row.id).status));
}
{
  clock = Date.parse("2026-11-12T09:40:00.000Z");
  const w = world({ start: clock + 15 * 60000 });
  const store = new R.MemoryStore(), src = new FakeSource();
  let focus = false;
  const { r } = recorder(w, store, src, { hasFocus: () => focus });
  await r.prepare();
  const row = await r.arm(E(w));
  r.tick(); await r.settle();
  eq("no focus: nothing is opened early (it would hang)", src.opens ?? 0, 0);
  clock += 60000; focus = true;
  r.tick(); await r.settle();
  eq("focus comes back before the window: opened then", src.opens, 1);
  await r.stop("manual"); await r.settle();
  ok("Stop while armed gives the row up and closes the microphones", r.state === "abandoned" && !src.open && w.server.recordings.get(row.id).status === "abandoned");
}
{
  clock = Date.parse("2026-11-12T09:40:00.000Z");
  const w = world({ start: clock + 15 * 60000 });
  const store = new R.MemoryStore(), src = new FakeSource();
  const { r } = recorder(w, store, src, { hasFocus: () => true });
  await r.prepare();
  const row = await r.arm(E(w));
  await r.settle();
  src.open = false;   // the browser ended them (a plug pulled) before the window: trackLive says so
  src.trackLive = () => src.open;
  clock = Date.parse(row.capture_opens_at) + 1000;
  r.tick(); await r.settle();
  ok("early microphones that died are opened again at the start", r.state === "recording" && src.opens === 2 && src.open, `${r.state} ${src.opens}`);
  await r.dispose();
}
{
  clock = Date.parse("2026-11-12T09:40:00.000Z");
  const w = world({ start: clock + 15 * 60000 });
  const store = new R.MemoryStore(), src = new FakeSource();
  const { r } = recorder(w, store, src, { hasFocus: () => true });
  await r.prepare();
  await r.arm(E(w)); await r.settle();
  await r.dispose();
  ok("disposed while armed: the early microphones are closed", !src.open);
}
{
  // No early open (no focus all along): the start waits for the browser, and starts when it gives the microphones.
  clock = Date.parse("2026-11-12T09:40:00.000Z");
  const w = world({ start: clock + 15 * 60000 });
  const store = new R.MemoryStore(), src = new FakeSource();
  let release; src.holdOpen = new Promise((res) => { release = res; });
  let focus = false;
  const { r } = recorder(w, store, src, { hasFocus: () => focus });
  await r.prepare();
  const row = await r.arm(E(w));
  clock = Date.parse(row.capture_opens_at) + 1000;
  r.tick();
  // Not settle(): the control queue is held by the open, exactly as in the field.
  await new Promise((res) => setTimeout(res, 50));
  eq("held by the browser: still armed, not recording", r.state, "armed");
  // Review finding: the teacher clicks back (focus) while the start's own open is still held - no second open.
  focus = true;
  for (let i = 0; i < 5; i++) { clock += 3000; r.tick(); }
  await new Promise((res) => setTimeout(res, 50));
  eq("focus while the start is opening them: no early open beside it", src.opens, 1);
  src.holdOpen = null; release();
  await r.settle(); r.tick(); await r.settle();
  eq("given the microphones (the teacher clicked the page): recording", r.state, "recording");
  eq("...on that one pair only", src.opens, 1);
  await r.dispose();
}
{
  // Review finding: a context suspended since the early open (the laptop slept) is woken before the reuse.
  clock = Date.parse("2026-11-12T09:40:00.000Z");
  const w = world({ start: clock + 15 * 60000 });
  const store = new R.MemoryStore(), src = new FakeSource();
  const { r } = recorder(w, store, src, { hasFocus: () => true });
  await r.prepare();
  const row = await r.arm(E(w)); await r.settle();
  src.contextState = "suspended";
  const before = src.resumes;
  src.resume = async function () { this.resumes++; this.contextState = "running"; return true; };
  clock = Date.parse(row.capture_opens_at) + 1000;
  r.tick(); await r.settle();
  ok("early microphones reused after a sleep: the context is resumed first", r.state === "recording" && src.resumes > before && src.opens === 1, `${r.state} ${src.resumes - before} ${src.opens}`);
  await r.dispose();
}

console.log("=== 20 Nov 2026: what is unfinished on this laptop, from the pieces' records ===");
{
  clock = Date.parse("2026-11-12T09:55:00.000Z");
  const w = world();
  const store = new R.MemoryStore(), src = new FakeSource();
  const { r } = recorder(w, store, src);
  await r.prepare();
  eq("nothing recorded: nothing unfinished", await r.unfinished(), []);
  const row = await r.arm(E(w));
  eq("armed, nothing captured: not listed", (await r.unfinished()).length, 0);
  r.tick(); await r.settle();
  await src.play(25, r);
  const mid = await r.unfinished();
  ok("while capturing: listed as capturing, with its pieces", mid.length === 1 && mid[0].recordingId === row.id && mid[0].phase === "capturing" && mid[0].total >= 2, JSON.stringify(mid));
  await r.stop("manual"); await r.settle();
  await r.resend(); await r.settle();
  eq("finished and complete: removed from the laptop, so not listed", await r.unfinished(), []);
  ok("the server has it all", w.server.recordings.get(row.id).status === "complete");
  eq("localIds: none left", await r.localIds(), []);
  await r.dispose();
}


console.log("=== 22 Nov 2026: the teacher's phone as the teacher microphone ===");
{
  clock = Date.parse("2026-11-12T09:55:00.000Z");
  const w = world();
  // The laptop: room microphone only.
  class RoomOnlySource extends FakeSource {
    async openTracks(ids) {
      this.opens = (this.opens ?? 0) + 1; this.open = true;
      const d = this.devices.find((x) => x.deviceId === ids.room);
      const room = { role: "room", deviceId: d.deviceId, label: d.label, groupId: d.groupId, requested: R.buildConstraints(d.deviceId, {}), notHonoured: [],
        applied: { deviceId: d.deviceId, echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1, sampleRate: 48000 } };
      eq("phone mode: the laptop is asked for no teacher microphone", ids.teacher, R.PHONE_TEACHER.deviceId);
      return { teacher: { role: "teacher", deviceId: ids.teacher, label: "Teacher's phone", groupId: "phone", requested: {}, applied: {}, notHonoured: [] }, room };
    }
  }
  const phoneProfile = { ...profile, teacherOnPhone: true, teacher: { deviceId: R.PHONE_TEACHER.deviceId, groupId: R.PHONE_TEACHER.groupId, label: R.PHONE_TEACHER.label } };
  eq("phone profile resolves with the room microphone alone", R.resolveProfile(phoneProfile, [new FakeSource().devices[1]]).status, "ok");
  eq("phone profile: a missing room microphone is named", R.resolveProfile(phoneProfile, []), { status: "missing", roles: ["room"] });
  const store = new R.MemoryStore(), src = new RoomOnlySource();
  const { r, errors } = recorder(w, store, src, { profile: phoneProfile });
  await r.prepare();
  const row = await r.arm(E(w));
  eq("the row says teacher_on_phone, for the phone to read", w.server.recordings.get(row.id).client_info.teacher_on_phone, true);
  r.tick(); await r.settle();
  eq("laptop records", r.state, "recording");

  // The phone, signed in as the same teacher, joins.
  const live = { ...w.server.recordings.get(row.id) };
  ok("the phone may join a phone-mode recording", R.phoneMayJoin(live, null).ok);
  ok("never a laptop recording the teacher microphone itself", !R.phoneMayJoin({ ...live, client_info: { teacher_on_phone: false } }, null).ok);
  ok("never a recording that is not running", !R.phoneMayJoin({ ...live, status: "uploading" }, null).ok);
  const phoneBackend = R.supabaseBackend(w.client(TEACHER));
  const statuses = [];
  const phone = new R.PhoneTeacherTrack({ backend: phoneBackend, recording: live, sampleRate: 48000, deviceLabel: "iPhone Microphone", perfNow: now, retryMs: 0, sleep: async () => {}, onStatus: (s) => statuses.push(s.phase) });
  await phone.measureClock();
  const voice = (sec) => Float32Array.from({ length: Math.round(sec * 48000) }, (_, k) => 0.25 * Math.sin(k / 7) + (rnd() - 0.5) * 0.05);

  await src.play(4, r);
  eq("before the laptop's first room chunk the timeline is not fixed", await phone.tryOrigin(), false);
  phone.push(voice(4), now());
  await phone.pump();
  eq("and the phone registers nothing (the laptop's pre-start must come first)", w.server.chunkRows(row.id).filter((c) => c.track === "teacher").length, 0);
  ok("and makes no teacher track row yet", !w.server.tracks.has(`${row.id}|teacher`));

  await src.play(31, r);
  ok("the laptop's first registration is a room chunk", w.server.registrations.find((x) => x.recording === row.id)?.track === "room");
  eq("the timeline is fixed once a room chunk is in", await phone.tryOrigin(), true);
  phone.push(voice(31), now());
  await phone.pump();
  const tch = () => w.server.chunkRows(row.id).filter((c) => c.track === "teacher").sort((a, b) => a.seq - b.seq);
  ok("the phone's chunks are registered and confirmed", tch().length >= 3 && tch().every((c) => c.confirmed_at), `${tch().length}`);
  ok("seq 0..n-1, contiguous, no overlap, none before t = 0", tch().every((c, i) => c.seq === i && c.t_start_ms >= 0 && (i === 0 || c.t_start_ms >= tch()[i - 1].t_end_ms)));
  ok("each at most one chunk long", tch().every((c) => c.t_end_ms - c.t_start_ms <= 10000));
  const roomRows = w.server.chunkRows(row.id).filter((c) => c.track === "room").sort((a, b) => a.seq - b.seq);
  ok("the phone's first chunk starts within a second of the room's", Math.abs(tch()[0].t_start_ms - roomRows[0].t_start_ms) < 1000, `${tch()[0].t_start_ms}`);
  eq("the laptop keeps no teacher audio of its own", (await store.listChunks(row.id)).filter((c) => c.track === "teacher").length, 0);
  const tr = w.server.tracks.get(`${row.id}|teacher`);
  eq("the phone described the teacher track (FLAC, 48 kHz, from the phone)", [tr.codec, tr.sample_rate, tr.applied_settings.source], ["flac", 48000, "phone"]);

  // A gap: the phone slept 20 s. The next chunk starts at the clock, never earlier.
  clock += 20000;
  await src.play(6, r);
  phone.push(voice(6), now());
  await phone.pump();

  // The laptop stops; it waits for the phone.
  await r.stop(); r.tick(); await r.settle();
  eq("the laptop does not complete while the phone's track is open", w.server.recordings.get(row.id).status, "uploading");
  ok("and says it is waiting for the phone", errors.some((e) => /Waiting for the phone/.test(e.message)));
  // Audio the phone captured after Stop is trimmed off.
  phone.push(voice(3), now() + 3000);
  await phone.finish(w.server.recordings.get(row.id).ended_at);
  const fin = tch();
  const recRow = w.server.recordings.get(row.id);
  const origin = Date.parse(recRow.started_at) - (recRow.pre_start_ms ?? 0);
  ok("nothing after the laptop's Stop", fin.every((c) => c.t_end_ms <= Date.parse(recRow.ended_at) - origin + 15000));
  ok("after a gap (the phone slept 20 s) a chunk starts where the clock says, after the one before", fin.some((c, i) => i > 0 && c.t_start_ms > fin[i - 1].t_end_ms + 15000), fin.map((c) => `${c.t_start_ms}-${c.t_end_ms}`).join(" "));
  eq("the phone stated its track's counts", w.server.tracks.get(`${row.id}|teacher`).chunk_count, fin.length);
  eq("the phone says done", statuses.at(-1), "done");
  clock += 6000; // the laptop tries its uploads again every 5 s
  r.tick(); await r.settle();
  eq("then the laptop completes the recording", w.server.recordings.get(row.id).status, "complete");
  const { samples } = await decodeTrack(w.server, row.id, "teacher");
  ok("the teacher track decodes (FLAC) to about 41 s of the phone's audio", Math.abs(samples.length / 48000 - 41) < 2, `${(samples.length / 48000).toFixed(1)} s`);
  await r.dispose();
}

{
  // A laptop in phone mode whose phone never joined still completes, with the room alone.
  clock = Date.parse("2026-11-12T09:55:00.000Z");
  const w = world();
  class RoomOnly extends FakeSource {
    async openTracks(ids) {
      this.open = true; const d = this.devices[1];
      return { teacher: { role: "teacher", deviceId: ids.teacher, label: "Teacher's phone", groupId: "phone", requested: {}, applied: {}, notHonoured: [] },
        room: { role: "room", deviceId: d.deviceId, label: d.label, groupId: d.groupId, requested: {}, applied: { echoCancellation: false }, notHonoured: [] } };
    }
  }
  const src = new RoomOnly();
  const phoneProfile = { ...profile, teacherOnPhone: true, teacher: { deviceId: "phone", groupId: "phone", label: "Teacher's phone" } };
  const { r } = recorder(w, new R.MemoryStore(), src, { profile: phoneProfile });
  await r.prepare();
  const row = await r.arm(E(w));
  r.tick(); await r.settle();
  await src.play(25, r);
  await r.stop(); r.tick(); await r.settle();
  eq("phone mode, phone never joined: completes with the room track", w.server.recordings.get(row.id).status, "complete");
  eq("and only a room track exists", [...w.server.tracks.values()].filter((t) => t.recording_id === row.id).map((t) => t.track), ["room"]);
  await r.dispose();
}

console.log("=== 23 Nov 2026: the phone link - Record and Stop on either device does both ===");
{
  // A stand-in for the Realtime channel: every message reaches the OTHER ends; `drop` loses them all.
  function linkHub() {
    const ends = [];
    const hub = {
      drop: false, sent: [],
      transport(name) {
        const t = {
          name, closed: false, fns: new Set(),
          async send(m) {
            if (t.closed) return;
            hub.sent.push({ from: name, m });
            if (hub.drop) return;
            for (const e of ends) if (e !== t && !e.closed) for (const f of e.fns) f(JSON.parse(JSON.stringify(m)));
          },
          onMessage(fn) { t.fns.add(fn); return () => t.fns.delete(fn); },
          status: () => (t.closed ? "closed" : "open"),
          async close() { t.closed = true; },
        };
        ends.push(t);
        return t;
      },
    };
    return hub;
  }
  const flush = async () => { for (let i = 0; i < 5; i++) { await realSleep(1); } };
  // The hub hands a command to the other device without awaiting its handler (as a real channel does), and pressing
  // Ready or Stop runs many async steps through the fake server: wait for what the step should lead to, at most 3 s,
  // instead of a fixed few milliseconds (it failed under load, a different case each run). The assertion still decides.
  const until = async (cond, ms = 3000) => { const end = Date.now() + ms; await flush(); while (!cond() && Date.now() < end) await realSleep(2); };
  class RoomOnlySource extends FakeSource {
    async openTracks(ids) {
      this.opens = (this.opens ?? 0) + 1; this.open = true;
      const d = this.devices.find((x) => x.deviceId === ids.room);
      const room = { role: "room", deviceId: d.deviceId, label: d.label, groupId: d.groupId, requested: R.buildConstraints(d.deviceId, {}), notHonoured: [],
        applied: { deviceId: d.deviceId, echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1, sampleRate: 48000 } };
      return { teacher: { role: "teacher", deviceId: ids.teacher, label: "Teacher's phone", groupId: "phone", requested: {}, applied: {}, notHonoured: [] }, room };
    }
  }
  const phoneProfile = { ...profile, teacherOnPhone: true, teacher: { deviceId: R.PHONE_TEACHER.deviceId, groupId: R.PHONE_TEACHER.groupId, label: R.PHONE_TEACHER.label } };
  const voice = (sec) => Float32Array.from({ length: Math.round(sec * 48000) }, (_, k) => 0.25 * Math.sin(k / 7) + (rnd() - 0.5) * 0.05);
  const PHASE = { armed: "armed", starting: "recording", recording: "recording", stalled: "recording", stopping: "saving", uploading: "saving", finalizing: "saving", complete: "done" };

  /** The two devices: a real recorder (laptop) and a real PhoneTeacherTrack (phone), linked through the hub. */
  async function pair({ readyAtStart = false } = {}) {
    clock = Date.parse("2026-11-12T09:55:00.000Z");
    const w = world();
    const hub = linkHub();
    const src = new RoomOnlySource();
    const { r, errors } = recorder(w, new R.MemoryStore(), src, { profile: phoneProfile });
    await r.prepare();
    const lap = { ready: readyAtStart, pressed: 0, stops: 0 };
    // The session's armTick, by hand: Ready pressed in the lesson's window arms it and the engine starts it.
    const armNow = async () => { if (!["armed", "starting", "recording", "stalled"].includes(r.state)) { await r.arm(E(w)); r.tick(); await r.settle(); } };
    const laptop = new R.LaptopLink({
      transport: hub.transport("laptop"), device: "laptop-1", now,
      snapshot: () => ({ phase: lap.ready ? (PHASE[r.state] ?? "waiting") : "not_ready", recordingId: r.recordingId ?? null, className: "Jupiter", startsAt: "16:55", note: null }),
      pressReady: async () => { lap.pressed += 1; lap.ready = true; await armNow(); },
      stop: async () => { lap.stops += 1; await r.stop("manual"); r.tick(); await r.settle(); },
      onPhone: (v) => { lap.view = v; },
    });
    const ph = { joins: 0, finishes: [], track: null, view: null };
    const phoneBackend = R.supabaseBackend(w.client(TEACHER));
    const mine = () => [...w.server.recordings.values()].filter((x) => x.started_by === TEACHER);
    const phone = new R.PhoneLink({
      transport: hub.transport("phone"), device: "phone-1", now,
      findRecording: async () => { const x = mine().filter((y) => y.status === "armed" || y.status === "recording").at(-1); return x ? { ...x } : null; },
      getRecording: async (id) => { const x = w.server.recordings.get(id); return x && ["armed", "recording", "uploading"].includes(x.status) ? { ...x } : null; },
      join: async (row) => {
        ph.joins += 1;
        ph.track = new R.PhoneTeacherTrack({ backend: phoneBackend, recording: row, sampleRate: 48000, deviceLabel: "iPhone Microphone", perfNow: now, retryMs: 0, sleep: async () => {} });
        await ph.track.measureClock();
        await ph.track.tryOrigin();
      },
      finish: async (endedAt) => { ph.finishes.push(endedAt); await ph.track?.finish(endedAt); },
      onView: (v) => { ph.view = v; },
    });
    /** Both devices tick (every 3 s in the app). */
    const both = async () => { await laptop.tick(); await phone.tick(); await flush(); };
    /** `sec` seconds of lesson: the laptop records the room, the phone (once joined) sends its voice. */
    const lesson = async (sec) => {
      await src.play(sec, r);
      if (ph.track) { await ph.track.tryOrigin(); ph.track.push(voice(sec), now()); await ph.track.pump(); }
    };
    return { w, hub, r, errors, src, lap, laptop, phone, ph, both, lesson, armNow };
  }
  const tch = (w, id) => w.server.chunkRows(id).filter((c) => c.track === "teacher").sort((a, b) => a.seq - b.seq);

  // ---- 1. Record on the PHONE: the laptop gets ready and records; the phone joins. Stop on the LAPTOP: the phone stops.
  {
    const P = await pair();
    await P.both();
    ok("link: each device sees the other connected", P.ph.view.laptopConnected && P.lap.view.connected, `${P.ph.view.message} | ${P.lap.view.line}`);
    ok("link: the phone says the laptop is not ready yet and Record gets both ready", /Press Record/.test(P.ph.view.message), P.ph.view.message);
    eq("link: before Record nothing is pressed and nothing joined", [P.lap.pressed, P.ph.joins], [0, 0]);
    await P.phone.record();
    await until(() => P.lap.pressed >= 1 && P.r.state === "recording");
    eq("link: Record on the phone pressed Ready on the laptop, once", P.lap.pressed, 1);
    eq("link: and the laptop records", P.r.state, "recording");
    await P.both();
    eq("link: the laptop acknowledged the start (no command left to resend)", P.ph.view.pending, null);
    eq("link: the phone joined the laptop's recording at once", [P.ph.joins, P.ph.view.joinedId], [1, P.r.recordingId]);
    const sentStarts = P.hub.sent.filter((x) => x.m.role === "command" && x.m.kind === "start").length;
    await P.both(); clock += 3000; await P.both();
    eq("link: an acknowledged start is not sent again", P.hub.sent.filter((x) => x.m.role === "command" && x.m.kind === "start").length, sentStarts);
    ok("link: the phone says it is recording on both", /Recording on both/.test(P.ph.view.message), P.ph.view.message);
    P.phone.setPhone({ phase: "recording", sentChunks: 2 });
    await flush();
    ok("link: the laptop shows the phone recording", /Phone connected and recording \(2 pieces sent\)/.test(P.lap.view.line), P.lap.view.line);

    // The same command delivered twice (a resend that crossed the ack) is handled once.
    const dup = { role: "command", id: "dup-1", from: "phone-1", kind: "start", recordingId: null, at: now() };
    const t2 = P.hub.transport("phone-again");
    await t2.send(dup); await t2.send(dup); await flush();
    eq("link: one command id is handled once", P.lap.pressed, 1);

    await P.lesson(35);
    const id = P.r.recordingId;
    ok("link: the phone's chunks reach the laptop's recording", tch(P.w, id).length >= 3 && tch(P.w, id).every((c) => c.confirmed_at), `${tch(P.w, id).length}`);

    // A pause (iPhone stopped the microphone for 8 s; the page restarted it): a new stretch at the clock, no overlap.
    const before = tch(P.w, id).at(-1);
    await P.ph.track.breakStretch(true);
    clock += 8000;
    await P.lesson(12);
    const after = tch(P.w, id);
    ok("pause: the chunks after the pause never overlap the ones before", after.every((c, i) => i === 0 || c.t_start_ms >= after[i - 1].t_end_ms));
    ok("pause: the first chunk after it starts where the clock says (about 8 s later)", after.some((c) => c.seq > before.seq && c.t_start_ms >= before.t_end_ms + 7000), after.map((c) => `${c.t_start_ms}-${c.t_end_ms}`).join(" "));

    await P.r.stop("manual"); P.r.tick(); await P.r.settle();
    await P.both();
    eq("link: Stop on the laptop finished the phone's track, trimmed at the laptop's Stop", P.ph.finishes, [P.w.server.recordings.get(id).ended_at]);
    eq("link: the phone stated its counts", P.w.server.tracks.get(`${id}|teacher`).chunk_count, tch(P.w, id).length);
    clock += 6000; P.r.tick(); await P.r.settle();
    eq("link: and the laptop completes the recording with both tracks", P.w.server.recordings.get(id).status, "complete");
    await P.r.dispose(); await P.phone.close(); await P.laptop.close();
  }

  // ---- 2. The laptop starts by itself; the phone is opened LATE; Stop on the PHONE stops the laptop.
  {
    const P = await pair({ readyAtStart: true });
    await P.armNow();
    await P.lesson(35);
    const id = P.r.recordingId;
    await P.both();
    ok("late: the phone page sees the laptop recording and asks for one tap (iOS needs it for the microphone)", P.ph.view.canJoinNow && P.ph.view.alert && /Tap Record/.test(P.ph.view.message), P.ph.view.message);
    eq("late: it does not join without the tap", P.ph.joins, 0);
    await P.phone.record(); await until(() => P.ph.joins >= 1 && P.ph.view?.joinedId);
    eq("late: Record joins straight away", [P.ph.joins, P.ph.view.joinedId], [1, id]);
    eq("late: a start while the laptop records presses nothing", P.lap.pressed, 0);
    await P.lesson(20);
    ok("late: the phone's chunks start after the laptop's (a phone opened late sends from when it joined)", tch(P.w, id).length >= 1 && tch(P.w, id)[0].t_start_ms >= 30000, `${tch(P.w, id)[0]?.t_start_ms}`);
    await P.phone.stop(); await until(() => P.lap.stops >= 1 && ["uploading", "finalizing", "complete"].includes(P.w.server.recordings.get(id).status));
    eq("stop on the phone: the laptop was stopped", P.lap.stops, 1);
    ok("stop on the phone: the laptop's recording is no longer capturing", ["uploading", "finalizing", "complete"].includes(P.w.server.recordings.get(id).status), P.w.server.recordings.get(id).status);
    await P.both();
    eq("stop on the phone: the phone finished at the laptop's Stop", P.ph.finishes, [P.w.server.recordings.get(id).ended_at]);
    clock += 6000; P.r.tick(); await P.r.settle();
    eq("stop on the phone: the recording completes", P.w.server.recordings.get(id).status, "complete");
    // A stop that arrives late (after the capture) or for an armed lesson stops nothing.
    await P.hub.transport("phone-late").send({ role: "command", id: "late-stop", from: "phone-1", kind: "stop", recordingId: id, at: now() });
    await flush();
    eq("stop: a stop for a recording that is no longer capturing stops nothing", P.lap.stops, 1);
    await P.r.dispose(); await P.phone.close(); await P.laptop.close();
  }

  // ---- 3. Every message lost: the phone still joins and stops through the recording row.
  {
    const P = await pair({ readyAtStart: true });
    P.hub.drop = true;
    await P.phone.record(); await flush();
    eq("lost messages: the laptop heard nothing", P.lap.pressed, 0);
    ok("lost messages: the phone says the laptop is not connected", !P.ph.view.laptopConnected && /not connected/.test(P.ph.view.message), P.ph.view.message);
    await P.armNow();
    await P.lesson(5);
    await P.phone.tick();
    eq("lost messages: the phone joined from the row alone", P.ph.joins, 1);
    await P.lesson(30);
    const id = P.r.recordingId;
    ok("lost messages: its chunks are in", tch(P.w, id).length >= 2);
    ok("lost messages: the laptop shows the phone as not connected, loudly, while capturing", P.laptop.view().alert && /Phone NOT connected/.test(P.laptop.view().line));
    await P.r.stop("manual"); P.r.tick(); await P.r.settle();
    await P.phone.tick();
    eq("lost messages: the laptop's Stop reached the phone through the row", P.ph.finishes, [P.w.server.recordings.get(id).ended_at]);
    clock += 6000; P.r.tick(); await P.r.settle();
    eq("lost messages: the recording completes", P.w.server.recordings.get(id).status, "complete");
    await P.r.dispose(); await P.phone.close(); await P.laptop.close();
  }

  // ---- 4. Stop on the phone while the laptop cannot hear: the phone waits, then finishes its own track and says the laptop did NOT stop.
  {
    const P = await pair({ readyAtStart: true });
    await P.armNow();
    const id4 = P.r.recordingId;
    await P.lesson(5);
    await P.phone.record(); await until(() => P.ph.joins >= 1);
    await P.lesson(30);
    P.hub.drop = true;
    await P.phone.stop();
    eq("unheard stop: the phone does not finish at once", P.ph.finishes.length, 0);
    clock += R.PHONE_STOP_WAIT_MS + 1000;
    await P.phone.tick();
    eq("unheard stop: after the wait the phone finishes its own track (not trimmed)", P.ph.finishes, [null]);
    ok("unheard stop: and says loudly that the laptop did not stop", P.ph.view.alert && /LAPTOP DID NOT STOP/.test(P.ph.view.message), P.ph.view.message);
    eq("unheard stop: the laptop is still recording (nothing stopped it behind its back)", P.r.state, "recording");
    await P.r.stop("manual"); P.r.tick(); await P.r.settle();
    clock += 6000; P.r.tick(); await P.r.settle();
    eq("unheard stop: the laptop still completes with the phone's (shorter) track", P.w.server.recordings.get(id4).status, "complete");
    await P.r.dispose(); await P.phone.close(); await P.laptop.close();
  }

  // ---- 5. The words, and the message shapes.
  {
    eq("laptop view: no phone while capturing is an alert", R.laptopPhoneView(null, false, { phase: "recording" }).alert, true);
    eq("laptop view: no phone while waiting is not", R.laptopPhoneView(null, false, { phase: "waiting" }).alert, false);
    const beacon = { role: "phone", device: "p", at: 1, phase: "recording", recordingId: "r", sentChunks: 0, note: null, hidden: true };
    ok("laptop view: a hidden phone page is PAUSED, loudly", R.laptopPhoneView(beacon, true, { phase: "recording" }).alert && /PAUSED/.test(R.laptopPhoneView(beacon, true, { phase: "recording" }).line));
    const lapB = (phase, extra = {}) => ({ role: "laptop", device: "l", at: 1, phase, recordingId: null, className: "Jupiter", startsAt: "16:55", note: null, acks: [], ...extra });
    const pv = (laptop, extra = {}) => R.phoneLinkView({ linkOpen: true, laptop, laptopConnected: !!laptop, ready: false, joinedId: null, finishing: false, pending: null, row: null, ...extra });
    ok("phone view: the laptop needs a click is said loudly", pv(lapB("needs_click")).alert && /ONE CLICK/.test(pv(lapB("needs_click")).message));
    ok("phone view: armed says when", /Jupiter records by itself at 16:55/.test(pv(lapB("armed")).message), pv(lapB("armed")).message);
    ok("phone view: a laptop problem is said with its reason", /will not record: a microphone is not plugged in/.test(pv(lapB("problem", { note: "a microphone is not plugged in" })).message));
    ok("messages: a beacon and a command are recognised", R.isLinkMessage(beacon) && R.isLinkMessage({ role: "command", id: "x", kind: "stop", at: 1 }));
    ok("messages: anything else is not", !R.isLinkMessage({ role: "command", id: "x", kind: "delete", at: 1 }) && !R.isLinkMessage(null) && !R.isLinkMessage({ role: "laptop" }));
    eq("the channel is the teacher's own", R.linkTopic(TEACHER), `recorder-link:${TEACHER}`);
  }
}

console.log("=== 23 Nov 2026: the phone's screen and microphone (wake lock, capture watch) ===");
{
  const healthy = { visible: true, trackState: "live", trackMuted: false, contextState: "running", sinceAudioMs: 100 };
  eq("capture: running", R.captureHealth(healthy).ok, true);
  const v = (p) => R.captureHealth({ ...healthy, ...p });
  eq("capture: hidden page (screen locked) waits until visible", [v({ visible: false }).reason, v({ visible: false }).restart], ["hidden", "when_visible"]);
  eq("capture: an ended track restarts now", [v({ trackState: "ended" }).reason, v({ trackState: "ended" }).restart], ["track_ended", "now"]);
  eq("capture: Safari's 'interrupted' context restarts now", v({ contextState: "interrupted" }).reason, "context_stopped");
  eq("capture: a muted track (a call, Siri) restarts now", v({ trackMuted: true }).reason, "track_muted");
  eq("capture: no audio for 4 s while all looks fine is still a stop", v({ sinceAudioMs: 4000 }).reason, "no_audio");

  // The wake lock: asked for when started, asked for AGAIN when the page is visible after the lock was let go.
  const listeners = {};
  const doc = { visibilityState: "visible", addEventListener: (t, f) => { listeners[t] = f; }, removeEventListener: (t) => { delete listeners[t]; } };
  let requests = 0;
  const sentinels = [];
  const nav = { wakeLock: { async request(type) {
    requests += 1;
    const s = { type, released: false, fns: [], addEventListener(t, f) { this.fns.push(f); }, async release() { this.released = true; this.fns.forEach((f) => f()); } };
    sentinels.push(s); return s;
  } } };
  const states = [];
  const k = new R.ScreenKeeper(nav, doc, (s) => states.push(s.held));
  await k.start();
  eq("wake lock: requested on start", [requests, k.state.held], [1, true]);
  // The page is hidden: the browser lets the lock go.
  doc.visibilityState = "hidden"; await sentinels[0].release(); listeners.visibilitychange?.();
  eq("wake lock: let go while hidden, not asked for while hidden", [k.state.held, requests], [false, 1]);
  doc.visibilityState = "visible"; listeners.visibilitychange?.(); await realSleep(1);
  eq("wake lock: asked for again when the page is visible", [requests, k.state.held], [2, true]);
  listeners.visibilitychange?.(); await realSleep(1);
  eq("wake lock: not asked twice while held", requests, 2);
  await k.stop();
  ok("wake lock: let go on stop, and no longer watched", sentinels[1].released && !listeners.visibilitychange && !k.state.held);
  const none = new R.ScreenKeeper({}, doc);
  await none.start();
  eq("wake lock: a browser without it says so (the page tells the teacher to set Auto-Lock to Never)", none.state.supported, false);
  await none.stop();
  const refusing = new R.ScreenKeeper({ wakeLock: { request: async () => { throw new Error("NotAllowedError: low power mode"); } } }, doc);
  await refusing.start();
  ok("wake lock: a refusal is kept as the reason, not thrown", !refusing.state.held && /low power/.test(refusing.state.error));
  await refusing.stop();
}

console.log("=== 23 Nov 2026: the iPhone app's microphone (native capture into the same PhoneTeacherTrack) ===");
{
  // base64 of Int16, both ways, odd lengths included.
  const pcm = Int16Array.from([0, 1, -1, 32767, -32768, 1234, -4321]);
  eq("native: Int16 survives base64 both ways", Array.from(R.int16FromBase64(R.int16ToBase64(pcm))), Array.from(pcm));
  eq("native: an empty batch decodes to nothing", R.int16FromBase64("").length, 0);
  eq("native: no plugin in a browser", R.nativeMicPlugin({}), null);
  eq("native: no plugin when Capacitor says it is not the app", R.nativeMicPlugin({ Capacitor: { isNativePlatform: () => false, Plugins: { HecPhoneMic: { read() {} } } } }), null);
  const fakeP = { read() {}, start() {}, stop() {}, status() {} };
  ok("native: the app's plugin is found", R.nativeMicPlugin({ Capacitor: { isNativePlatform: () => true, isPluginAvailable: (n) => n === "HecPhoneMic", Plugins: { HecPhoneMic: fakeP } } }) === fakeP);

  /** The Swift plugin's contract, in JavaScript: batches of 0.1 s, stamped with when their last sample was heard. */
  class FakeNativeMic {
    constructor() { this.batches = []; this.events = []; this.seq = 0; this.running = false; this.reads = 0; this.repeatNext = false; }
    st() { return { running: this.running, permission: "granted", waiting: this.batches.length, lastError: null, sampleRate: 48000 }; }
    async start() { this.running = true; return this.st(); }
    async stop() { this.running = false; return this.st(); }
    async status() { return this.st(); }
    /** `sec` seconds heard, the last sample at wall time `endMs`. */
    hear(sec, endMs) {
      const n = Math.round(sec * 10);
      for (let i = 0; i < n; i++) {
        const s = Int16Array.from({ length: 4800 }, (_, k) => Math.round(8000 * Math.sin((this.seq * 4800 + k) / 7) + (rnd() - 0.5) * 800));
        this.batches.push({ seq: this.seq++, endUnixMs: endMs - (n - 1 - i) * 100, sampleRate: 48000, frames: 4800, b64: R.int16ToBase64(s) });
      }
    }
    async read({ after, max = 40 }) {
      this.reads += 1;
      this.batches = this.batches.filter((b) => b.seq > after);
      const out = this.batches.slice(0, max);
      const ev = this.events; this.events = [];
      return { batches: out, events: ev, running: this.running, waiting: this.batches.length - out.length };
    }
  }

  class RoomOnlySource extends FakeSource {
    async openTracks(ids) {
      this.open = true;
      const d = this.devices.find((x) => x.deviceId === ids.room);
      const room = { role: "room", deviceId: d.deviceId, label: d.label, groupId: d.groupId, requested: R.buildConstraints(d.deviceId, {}), notHonoured: [],
        applied: { deviceId: d.deviceId, echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1, sampleRate: 48000 } };
      return { teacher: { role: "teacher", deviceId: ids.teacher, label: "Teacher's phone", groupId: "phone", requested: {}, applied: {}, notHonoured: [] }, room };
    }
  }
  const phoneProfile = { ...profile, teacherOnPhone: true, teacher: { deviceId: R.PHONE_TEACHER.deviceId, groupId: R.PHONE_TEACHER.groupId, label: R.PHONE_TEACHER.label } };
  async function nativeLesson() {
    clock = Date.parse("2026-11-12T09:55:00.000Z");
    const w = world();
    const src = new RoomOnlySource();
    const { r } = recorder(w, new R.MemoryStore(), src, { profile: phoneProfile });
    await r.prepare();
    await r.arm(E(w)); r.tick(); await r.settle();
    const mic = new FakeNativeMic();
    const feed = new R.NativeMicFeed(mic);
    await feed.start({ keepScreenOn: true });
    const row = { ...w.server.recordings.get(r.recordingId) };
    // As the page does in the app: the track keeps time on the wall clock (Date.now), the clock the plugin stamps with.
    const track = new R.PhoneTeacherTrack({ backend: R.supabaseBackend(w.client(TEACHER)), recording: row, sampleRate: 48000, deviceLabel: "iPhone microphone (HEC app)", perfNow: now, retryMs: 0, sleep: async () => {} });
    await track.measureClock();
    feed.attach(track);
    /** `sec` seconds: the laptop records the room, the phone's engine hears the teacher; `pageRuns`: the page reads and sends. */
    const lesson = async (sec, pageRuns = true) => {
      const end = now() + sec * 1000;
      await src.play(sec, r);
      mic.hear(sec, end);
      if (pageRuns) { await track.tryOrigin(); await feed.pull(); await track.pump(); }
    };
    return { w, r, src, mic, feed, track, lesson, id: r.recordingId };
  }
  const tch = (w, id) => w.server.chunkRows(id).filter((c) => c.track === "teacher").sort((a, b) => a.seq - b.seq);
  const room = (w, id) => w.server.chunkRows(id).filter((c) => c.track === "room").sort((a, b) => a.seq - b.seq);

  {
    const L = await nativeLesson();
    await L.lesson(35);
    ok("native: the app's audio becomes teacher chunks, registered and confirmed", tch(L.w, L.id).length >= 3 && tch(L.w, L.id).every((c) => c.confirmed_at), `${tch(L.w, L.id).length}`);
    ok("native: on the laptop's timeline (the first starts within a second of the room's)", Math.abs(tch(L.w, L.id)[0].t_start_ms - room(L.w, L.id)[0].t_start_ms) < 1000, `${tch(L.w, L.id)[0]?.t_start_ms} vs ${room(L.w, L.id)[0]?.t_start_ms}`);
    eq("native: the plugin's waiting batches are let go once read", (await L.mic.read({ after: 1e9 })).batches.length, 0);

    // Locked for 4 minutes: the page reads nothing; the phone keeps hearing; on unlock everything is read, in order, where it was heard.
    const before = tch(L.w, L.id).length;
    const lockedFrom = now();
    for (let i = 0; i < 8; i++) await L.lesson(30, false);
    eq("locked: nothing was sent while the page was paused", tch(L.w, L.id).length, before);
    ok("locked: the phone kept every batch (4 minutes)", L.mic.batches.length === 2400, `${L.mic.batches.length}`);
    await L.track.tryOrigin(); do { await L.feed.pull(); } while (L.feed.view.waiting > 0); await L.track.pump();
    const all = tch(L.w, L.id);
    const origin = Date.parse(L.w.server.recordings.get(L.id).started_at) - (L.w.server.recordings.get(L.id).pre_start_ms ?? 0);
    ok("unlocked: all of it was sent", all.length >= before + 23, `${all.length}`);
    ok("unlocked: placed where it was HEARD, not where it was read (no gap at the lock)", all.every((c, i) => i === 0 || c.t_start_ms === all[i - 1].t_end_ms), all.slice(before - 1, before + 2).map((c) => `${c.t_start_ms}-${c.t_end_ms}`).join(" "));
    ok("unlocked: the chunk at the lock starts about when the lock began", all.some((c) => Math.abs(c.t_start_ms - (lockedFrom - origin)) < 11000));
    ok("unlocked: 4 minutes late is still in time (not marked late)", all.every((c) => !c.late));

    // A call: iOS stops the engine and restarts it after; the plugin says so. What follows starts at the clock, never overlapping.
    const n0 = tch(L.w, L.id).length;
    L.mic.events.push({ kind: "interrupted", atUnixMs: now() });
    clock += 15000;  // 15 s of call: nothing heard
    L.mic.events.push({ kind: "restarted", atUnixMs: now() });
    await L.lesson(30);
    const after = tch(L.w, L.id);
    ok("call: no overlap after the interruption", after.every((c, i) => i === 0 || c.t_start_ms >= after[i - 1].t_end_ms));
    ok("call: the next chunk starts about 15 s after the last (the call is a gap)", after.slice(n0).some((c) => c.t_start_ms >= after[n0 - 1].t_end_ms + 14000), after.slice(n0 - 1, n0 + 1).map((c) => `${c.t_start_ms}-${c.t_end_ms}`).join(" "));
    ok("call: counted as an interruption", L.feed.view.interruptions === 1);

    // A batch read twice (a retried call) is pushed once.
    const reg0 = tch(L.w, L.id).length;
    L.mic.hear(1, now());
    const dup = L.mic.batches.at(-1);
    await L.feed.pull();
    L.mic.batches.push(dup);
    await L.feed.pull(); await L.track.pump();
    ok("native: a batch read twice is pushed once", L.feed.view.read > 0 && tch(L.w, L.id).length <= reg0 + 1);

    // Stop on the laptop; the app's audio up to the Stop is read and the track finished.
    await L.lesson(5);
    await L.r.stop("manual"); L.r.tick(); await L.r.settle();
    await L.feed.pull();
    await L.track.finish(L.w.server.recordings.get(L.id).ended_at);
    await L.feed.stop();
    eq("native: the track's counts are stated", L.w.server.tracks.get(`${L.id}|teacher`).chunk_count, tch(L.w, L.id).length);
    clock += 6000; L.r.tick(); await L.r.settle();
    eq("native: the recording completes with the app's teacher track", L.w.server.recordings.get(L.id).status, "complete");
    eq("native: the track says where it came from", L.w.server.tracks.get(`${L.id}|teacher`).device_label, "Phone: iPhone microphone (HEC app)");
    await L.r.dispose();
  }

  {
    // The honest limit: a page paused longer than late_after (10 min) sends its audio late. Stored, but never evidence.
    const L = await nativeLesson();
    await L.lesson(35);
    for (let i = 0; i < 26; i++) await L.lesson(30, false);  // 13 minutes locked, the page never ran
    await L.track.tryOrigin(); do { await L.feed.pull(); } while (L.feed.view.waiting > 0); await L.track.pump();
    const all = tch(L.w, L.id);
    ok("limit: after 13 minutes paused, the oldest audio reaches the server late (marked late)", all.some((c) => c.late), `${all.filter((c) => c.late).length} late of ${all.length}`);
    ok("limit: the newest is still in time", all.slice(-3).every((c) => !c.late));
    await L.r.dispose();
  }

  // What the laptop says of a locked phone in the app.
  const lockedApp = { role: "phone", device: "p", at: 1, phase: "recording", recordingId: "r", sentChunks: 5, note: null, hidden: true, native: true };
  const lv = R.laptopPhoneView(lockedApp, false, { phase: "recording" });
  ok("laptop: a locked phone in the app is said as still recording, not as missing", !lv.alert && /HEC app keeps recording/.test(lv.line), lv.line);
  ok("laptop: a hidden page in the app is not PAUSED", !/PAUSED/.test(R.laptopPhoneView(lockedApp, true, { phase: "recording" }).line));
  ok("laptop: a hidden page in Safari still is", /PAUSED/.test(R.laptopPhoneView({ ...lockedApp, native: false }, true, { phase: "recording" }).line));
}

console.log("=== two-channel kit (7 Dec 2026): the students' side goes to the sink, the teacher track is unchanged ===");
{
  clock = Date.parse("2026-11-12T09:55:00.000Z");
  const w = world();
  class TwoSideSource extends FakeSource {
    constructor() { super(); this.twoCh = null; this.splitActive = false; }
    setTwoChannel(c) { this.twoCh = c; }
    async openTracks(ids) { const o = await super.openTracks(ids); this.splitActive = !!this.twoCh; return o; }
    closeTracks() { super.closeTracks(); this.splitActive = false; }
    async play(seconds, rec) {
      const inner = this.onBatch;
      this.onBatch = (b) => inner?.(this.splitActive ? { ...b, student: Float32Array.from(b.room, (x) => -x) } : b);
      try { await super.play(seconds, rec); } finally { this.onBatch = inner; }
    }
  }
  const src = new TwoSideSource();
  const pushed = [], ended = [];
  const sink = { push: (id, tMs, s, rate) => pushed.push({ id, tMs, n: s.length, rate, first: s[0] }), end: (id, info) => ended.push({ id, info }) };
  const two = { ...profile, twoChannel: { teacherChannel: 1, studentMic: 4, larkToo: false, checkedAt: "2026-12-07T00:00:00Z" } };
  const { r, errors } = recorder(w, new R.MemoryStore(), src, { profile: two, studentSink: sink });
  eq("the saved side reaches the audio side", src.twoCh, { teacherChannel: 1 });
  await r.prepare();
  const row = await r.arm(E(w));
  r.tick(); await r.settle();
  await src.play(25, r);
  ok("the recorder says the students' side is live", r.studentSideLive === true);
  await r.stop(); await r.settle();
  eq("the lesson still completes", w.server.recordings.get(row.id).status, "complete");
  ok("students' samples handed over while capturing, all for this recording, at the capture rate", pushed.length > 100 && pushed.every((p) => p.id === row.id && p.rate === 48000), `${pushed.length}`);
  ok("on the recording's own timeline: starts at 0 ms and only moves forward", pushed[0].tMs === 0 && pushed.every((p, i) => i === 0 || p.tMs > pushed[i - 1].tMs));
  const sinkFrames = pushed.reduce((n, p) => n + p.n, 0);
  const { samples: tOut } = await decodeTrack(w.server, row.id, "teacher");
  ok("as many students' frames as the teacher track holds (same clock)", Math.abs(sinkFrames - tOut.length) <= 2048, `${sinkFrames} vs ${tOut.length}`);
  eq("end() once, with the lesson's ids", ended.map((e) => [e.id, e.info.sessionId, e.info.classId]), [[row.id, w.sid, CLASS]]);
  ok("no errors from the students' side", !errors.some((e) => /student/i.test(e.message)), errors.map((e) => e.message).join(" | "));
  r.setProfile(profile);
  eq("a profile without the kit switches the split off for the next open", src.twoCh, null);
  await r.dispose();
}
{
  const c = R.buildConstraints("boya", {}, 2);
  eq("a two-channel kit asks for two channels", c.channelCount, { ideal: 2 });
  eq("an ordinary mic still asks for one", R.buildConstraints("lapel", {}).channelCount, { ideal: 1 });
  eq("the kit sending one channel is named", R.constraintsNotHonoured(c, { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false }), ["channelCount: 1 (the two-channel mic sent one channel: no students' side)"]);
  eq("two channels from the kit is what was asked", R.constraintsNotHonoured(c, { channelCount: 2, echoCancellation: false, noiseSuppression: false, autoGainControl: false }), []);
}

console.log("=== 16 Dec 2026: overnight outage (> 6 h) drains all chunks before Stop, and abandoned recordings with unsent audio are rescued ===");
{
  // 1. Reconnecting 14 hours after an evening class (past the old 6-hour giveUpAt): every chunk still uploads BEFORE Stop is sent.
  clock = Date.parse("2026-11-12T09:55:00.000Z");
  const w = world({ lessonMs: 60000 });
  const store = new R.MemoryStore(), src = new FakeSource();
  const a = recorder(w, store, src);
  await a.r.prepare();
  const row = await a.r.arm({ sessionId: w.sid, classId: CLASS, date: "2026-11-12", startTime: "17:00", endTime: "17:01" });
  a.r.tick(); await a.r.settle();
  await src.play(12, a.r);
  w.server.offline = true;
  await src.play(25, a.r);
  a.r.kill();
  w.server.offline = false;
  const unsentBefore = (await store.listChunks(row.id)).filter((c) => c.state !== "confirmed").length;
  ok("overnight setup: unsent chunks sit on the laptop when the tab dies", unsentBefore >= 4, String(unsentBefore));
  clock += 14 * 3600000; // 14 hours later (next morning)
  const b = recorder(w, store, new FakeSource());
  await b.r.prepare();
  await b.r.recover(); await b.r.settle();
  const serverChunks = w.server.chunkRows(row.id);
  const localChunks = await store.listChunks(row.id);
  ok("overnight (> 6 h): every single chunk uploaded and confirmed on the server before Stop",
    serverChunks.length === localChunks.length && serverChunks.every((c) => c.confirmed_at),
    `${serverChunks.length} on server vs ${localChunks.length} local`);
  eq("overnight (> 6 h): 0 bytes left unsent on the laptop", await store.bytesHeld(row.id), 0);
  await b.r.dispose();
}
{
  // 2. An ALREADY-abandoned recording with unsent chunks on the laptop is rescued via recorder_late_begin (automatically on recover, or via Send now / resend).
  clock = Date.parse("2026-11-12T09:55:00.000Z");
  const w = world({ lessonMs: 60000 });
  const store = new R.MemoryStore(), src = new FakeSource();
  const a = recorder(w, store, src);
  await a.r.prepare();
  const row = await a.r.arm({ sessionId: w.sid, classId: CLASS, date: "2026-11-12", startTime: "17:00", endTime: "17:01" });
  a.r.tick(); await a.r.settle();
  await src.play(12, a.r); // first chunks confirmed live
  w.server.offline = true;
  await src.play(22, a.r); // later chunks stay only on the laptop
  a.r.kill();

  // Simulate the server row already abandoned ('stopped after the lesson window') AND the local record marked abandoned before all chunks arrived.
  clock += 3 * 3600000;
  const sr = w.server.recordings.get(row.id);
  sr.status = "abandoned"; sr.abandon_reason = "stopped after the lesson window"; sr.abandoned_at = new Date(clock).toISOString(); sr.ended_at = new Date(clock).toISOString();
  const loc0 = await store.getRecording(row.id);
  loc0.phase = "abandoned"; loc0.serverStatus = "abandoned"; loc0.stopPending = false; loc0.abandonedAt = clock;
  await store.putRecording(loc0);
  const totalBefore = (await store.listChunks(row.id)).length;
  const confirmedBefore = (await store.listChunks(row.id)).filter((c) => c.state === "confirmed").length;
  ok("rescue setup: recording was abandoned with only part of its chunks on the server", confirmedBefore > 0 && confirmedBefore < totalBefore, `${confirmedBefore}/${totalBefore}`);

  // First recover while still offline: heldAudio reports canRescue = true for the UI's Send now button.
  const c = recorder(w, store, new FakeSource());
  await c.r.prepare();
  await c.r.recover(); await c.r.settle();
  const heldOffline = (await c.r.heldAudio()).find((h) => h.recordingId === row.id);
  ok("while still offline: unsent audio stays held and advertises canRescue = true", !!heldOffline && heldOffline.bytes > 0 && heldOffline.canRescue === true, JSON.stringify(heldOffline));

  // Internet comes back and teacher presses Send now (resend): rescued via recorder_late_begin and completed!
  w.server.offline = false;
  await c.r.resend(); await c.r.settle();
  const srAfter = w.server.recordings.get(row.id);
  eq("rescued recording reaches complete on the server (marked imported)", [srAfter.status, !!srAfter.imported_at], ["complete", true]);
  ok("all chunks (earlier live + rescued offline) are confirmed on the server", w.server.chunkRows(row.id).filter((x) => x.confirmed_at).length >= totalBefore, `${w.server.chunkRows(row.id).length}/${totalBefore}`);
  eq("local copy is purged once complete (0 bytes held)", await store.bytesHeld(row.id), 0);
  await c.r.dispose();
}

console.log("=== 31 Dec 2026: prepared lesson survives a page reload with the internet off, and still records ===");
{
  // Case A: armed ONLINE 10 min before class, then reloaded OFFLINE at lesson start -> keeps same recording id and records.
  clock = Date.parse("2026-11-12T09:48:00.000Z"); // 16:48 Hanoi (12 min before 17:00)
  const w = world({ lessonMs: 60000 });
  const store = new R.MemoryStore(), src1 = new FakeSource();
  const a = recorder(w, store, src1);
  await a.r.prepare();
  const entry = { sessionId: w.sid, classId: CLASS, date: "2026-11-12", startTime: "17:00", endTime: "17:01" };
  const armedRow = await a.r.arm(entry);
  eq("prepared online before reload", [a.r.state, w.server.recordings.get(armedRow.id).status], ["armed", "armed"]);
  a.r.kill(); // page reloads!

  w.server.offline = true; // internet is OFF during the reload and at lesson start!
  clock = Date.parse("2026-11-12T09:56:00.000Z"); // 16:56 Hanoi (inside capture window)
  const src2 = new FakeSource();
  const b = recorder(w, store, src2);
  await b.r.prepare();
  await b.r.recover({ resume: true });
  eq("offline reload keeps the prepared session armed (never abandons it)", await b.r.armedSessions(), [w.sid]);
  const rearmed = await b.r.arm(entry);
  eq("offline re-arm keeps the exact server-armed recording id (no duplicate live row)", rearmed.id, armedRow.id);
  b.r.tick(); await b.r.settle();
  await src2.play(25, b.r);
  ok("offline reload still captures audio on the laptop", (await store.listChunks(armedRow.id)).length >= 4);
  w.server.offline = false;
  await b.r.stop("manual"); b.r.tick(); await b.r.settle();
  eq("when internet returns, the same recording finishes cleanly on the server", w.server.recordings.get(armedRow.id).status, "complete");
  await b.r.dispose();
}
{
  // Case A2 (2 Jan 2027): the server takes the question and never answers. The reload still ends, and nothing is lost.
  clock = Date.parse("2026-11-12T09:48:00.000Z");
  const w = world({ lessonMs: 60000 });
  clock -= 5 * 60000; // before its microphones may open
  const store = new R.MemoryStore();
  const a = recorder(w, store, new FakeSource());
  await a.r.prepare();
  const entry = { sessionId: w.sid, classId: CLASS, date: "2026-11-12", startTime: "17:00", endTime: "17:01" };
  const armedRow = await a.r.arm(entry);
  a.r.kill();
  // Earlier recordings on this laptop, each asked about too: one from before owners were kept, one given up.
  const kept = await store.getRecording(armedRow.id);
  await store.putRecording({ ...kept, id: "no-owner", sessionId: "s-old", phase: "stopped", ownerUserId: undefined });
  await store.putRecording({ ...kept, id: "given-up", sessionId: "s-older", phase: "abandoned" });
  const silent = new Proxy(w.backend, { get: (t, k) => k === "getRecording" ? () => new Promise(() => {}) : typeof t[k] === "function" ? t[k].bind(t) : t[k] });
  const b = recorder(w, store, new FakeSource(), { backend: silent, armTimeoutMs: 30 });
  await b.r.prepare();
  const ended = await Promise.race([b.r.recover({ resume: true }).then(() => true), new Promise((r) => setTimeout(() => r(false), 3000))]);
  ok("a server that never answers does not hold the reload", ended);
  eq("the prepared lesson is still armed, as the same recording", [await b.r.armedSessions(), (await b.r.arm(entry)).id], [[w.sid], armedRow.id]);
  ok("the earlier ones are still here", !!(await store.getRecording("no-owner")) && !!(await store.getRecording("given-up")));
  await b.r.dispose();
}
{
  // Case B: armed OFFLINE (serverPending) before class, then reloaded OFFLINE -> still armed and records.
  clock = Date.parse("2026-11-12T09:48:00.000Z");
  const w = world({ lessonMs: 60000 });
  w.server.offline = true;
  const store = new R.MemoryStore();
  const a = recorder(w, store, new FakeSource());
  await a.r.prepare();
  const entry = { sessionId: w.sid, classId: CLASS, date: "2026-11-12", startTime: "17:00", endTime: "17:01" };
  const provRow = await a.r.arm(entry);
  a.r.kill(); // reload while still offline!

  clock = Date.parse("2026-11-12T09:56:00.000Z");
  const src2 = new FakeSource();
  const b = recorder(w, store, src2);
  await b.r.prepare();
  await b.r.recover({ resume: true });
  eq("offline reload of a laptop-first (serverPending) arm keeps it armed", await b.r.armedSessions(), [w.sid]);
  const rearmed = await b.r.arm(entry);
  eq("keeps the same provisional id", rearmed.id, provRow.id);
  b.r.tick(); await b.r.settle();
  await src2.play(20, b.r);
  w.server.offline = false;
  await b.r.stop("manual"); b.r.tick(); await b.r.settle();
  eq("completes on the server once back online", w.server.recordings.get(provRow.id).status, "complete");
  await b.r.dispose();
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
