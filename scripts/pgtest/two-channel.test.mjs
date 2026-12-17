// Two-channel kit (owner, 7 Dec 2026: a BOYA receiver, one transmitter on the teacher, one passed among the
// children). src/lib/recorder/twoChannel.ts (pure), the capture worklet's split, and the students' side as a WAV
// that the Lark mic path takes as it is. No browser, no database.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { loadRecorder, repo } from "../recorder/load-recorder.mjs";
import { build } from "esbuild";
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want),
  JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

const R = await loadRecorder();
const twoSrc = readFileSync(resolve(repo, "src/lib/recorder/twoChannel.ts"), "utf8");
ok("twoChannel.ts imports nothing (pure)", !/^\s*import\s(?!type)/m.test(twoSrc));

console.log("=== the saved setup ===");
eq("a good setup reads back (always as mic 5)", R.readSetup({ teacherChannel: 1, studentMic: 6, larkToo: true, checkedAt: "x" }), { teacherChannel: 1, studentMic: 5, larkToo: true, checkedAt: "x" });
// 10 Dec 2026: the kit was set up in one browser window and lessons were recorded in another, so the students' mic
// reached the server in 1 of 4 lessons. The set-up saved for the same receiver in another browser is taken up.
{
  const BOYA = "Microphone (BOYALINK) (2f05:1394)";
  const kit = { larkToo: false, checkedAt: "2026-12-08T13:36:49.417Z", studentMic: 4, teacherChannel: 0 };
  // What the mic check keeps since 10 Dec 2026: how the side was found. Only such a set-up is copied.
  const proof = { ticked: true, receiver: "two", verdict: "side", gap_db: 40, how: "speak", saved_as: "two" };
  const rows = [
    { install_id: "mine", teacher_label: BOYA, checks: { browser: "Google Chrome" }, updated_at: "2026-12-08T10:35:00Z" },
    { install_id: "other", teacher_label: BOYA, checks: { two_channel: kit, two_channel_check: proof }, updated_at: "2026-12-08T13:36:00Z" },
    { install_id: "old", teacher_label: BOYA, checks: { two_channel: { ...kit, teacherChannel: 1 }, two_channel_check: proof }, updated_at: "2026-12-07T09:00:00Z" },
    { install_id: "lapel", teacher_label: "Microphone (GCK)", checks: { two_channel: { ...kit, teacherChannel: 1 }, two_channel_check: proof }, updated_at: "2026-12-09T09:00:00Z" },
  ];
  const mine = { installId: "mine", teacherLabel: BOYA, hasSetup: false };
  eq("this browser has none: the newest set-up for the same receiver is taken (mic 4 reads as 5)", R.setupFromOtherBrowsers(mine, rows),
    { teacherChannel: 0, studentMic: 5, larkToo: false, checkedAt: "2026-12-08T13:36:49.417Z" });
  eq("this browser has its own: left alone", R.setupFromOtherBrowsers({ ...mine, hasSetup: true }, rows), null);
  eq("the teacher's mic is the phone: nothing", R.setupFromOtherBrowsers({ ...mine, teacherOnPhone: true }, rows), null);
  eq("another receiver's set-up is never taken", R.setupFromOtherBrowsers({ ...mine, teacherLabel: "Microphone (Other)" }, rows), null);
  eq("its own row does not count", R.setupFromOtherBrowsers({ ...mine, installId: "other" }, rows.slice(0, 2)), null);
  eq("no rows, or rows without a usable set-up: nothing", [R.setupFromOtherBrowsers(mine, []), R.setupFromOtherBrowsers(mine, [{ install_id: "x", teacher_label: BOYA, checks: { two_channel: { teacherChannel: 7 } }, updated_at: "z" }, { install_id: "y", teacher_label: BOYA, checks: null, updated_at: null }])], [null, null]);
  eq("a set-up saved before the mic check kept its result (the school's, 8 Dec: its side was the silent one on 10 Dec) is never copied", R.setupFromOtherBrowsers(mine, rows.map((r) => ({ ...r, checks: { two_channel: r.checks.two_channel } }))), null);
  eq("nor one whose check ended as one mic", R.setupFromOtherBrowsers(mine, rows.map((r) => ({ ...r, checks: { ...r.checks, two_channel_check: { ...proof, saved_as: "one" } } }))), null);
  // 10 Dec 2026 (Venus, live): the owner unticked "two mics" in a mic check at 11:06Z and the set-up of 8 Dec was
  // copied straight back, so the lesson was split with the silent side as the teacher. The newest decision wins.
  eq("a mic check here AFTER that set-up was saved as one mic: the old set-up is not copied back", R.setupFromOtherBrowsers({ ...mine, verifiedAt: "2026-12-10T11:06:32.725Z" }, rows), null);
  eq("a mic check here BEFORE that set-up: taken up, as on 10 Dec's first fix", R.setupFromOtherBrowsers({ ...mine, verifiedAt: "2026-12-08T10:35:15.330Z" }, rows)?.teacherChannel, 0);
  eq("no time for this browser's mic check: taken up (nothing is refused on a guess)", R.setupFromOtherBrowsers({ ...mine, verifiedAt: null }, rows)?.teacherChannel, 0);
  ok("a set-up the mic check itself saved (same moment) is never 'older'", !R.olderThanMicCheck({ checkedAt: "2026-12-10T11:06:32.730Z" }, "2026-12-10T11:06:32.725Z") && !R.olderThanMicCheck({ checkedAt: "2026-12-10T11:06:32.700Z" }, "2026-12-10T11:06:32.725Z"));
  ok("a copied set-up two days older than the mic check is", R.olderThanMicCheck(kit, "2026-12-10T11:06:32.725Z"));
  ok("unknown times are not 'older'", !R.olderThanMicCheck({ checkedAt: "" }, "2026-12-10T11:06:32.725Z") && !R.olderThanMicCheck(kit, null) && !R.olderThanMicCheck(null, "2026-12-10T11:06:32.725Z"));
}
{
  const src = readFileSync(resolve(repo, "src/lib/studentChannel.ts"), "utf8").replace(/^\s*(\/\/|\*|\/\*\*).*$/gm, "");
  ok("the students' mic never says 'transcribe now' by itself (the server ends the hold once the mics are in)", !/lesson_monitor_start_now/.test(src));
  ok("the students' mic sends on non-withdrawn abandoned recordings too, and rescues rows parked as 'recording abandoned' (Mars 16 Dec)",
    /r\.status === "abandoned"/.test(src) && /row\.note === "recording abandoned"/.test(src) && !/status !== "complete"/.test(src));
}
// 8 Dec & 17 Dec 2026: "mic 5 is and will always be the second boya mic".
eq("the students' mic is always mic 5", [R.DEFAULT_STUDENT_MIC, R.STUDENT_MICS], [5, [5]]);
eq("a setup saved as mic 4 or mic 6 reads as mic 5", [R.readSetup({ teacherChannel: 0, studentMic: 4 }).studentMic, R.readSetup({ teacherChannel: 0, studentMic: 6 }).studentMic], [5, 5]);
eq("a bad mic number falls back to mic 5", R.readSetup({ teacherChannel: 0, studentMic: 9 }).studentMic, R.DEFAULT_STUDENT_MIC);
eq("no side, no setup", [R.readSetup({ studentMic: 2 }), R.readSetup(null), R.readSetup({ teacherChannel: 2 })], [null, null, null]);
ok("BOYA receiver names look like a kit", ["BOYAMIC RX", "Microphone (BOYA BY-V20)", "USB Audio (BoyaLink)", "Wireless Mic Rx"].every(R.looksLikeTwoChannelKit));
ok("the S500 and a laptop mic do not", !["Echo Cancelling Speakerphone (Anker PowerConf S500)", "Microphone Array (Realtek(R) Audio)"].some(R.looksLikeTwoChannelKit));

console.log("=== Speak now: which side moved ===");
const w = (l, r, n) => Array.from({ length: n }, () => ({ leftDb: l, rightDb: r }));
eq("teacher on the left", R.decideSide(w(-20, -50, 30)), { kind: "side", teacherChannel: 0, gapDb: 30 });
eq("teacher on the right", R.decideSide(w(-55, -18, 30)), { kind: "side", teacherChannel: 1, gapDb: 37 });
eq("a cough on the other side does not flip it (median)", R.decideSide([...w(-20, -50, 30), ...w(-60, -10, 5)]).teacherChannel, 0);
eq("silence is too quiet", R.decideSide(w(-70, -72, 60)).kind, "too_quiet");
eq("too little speech is too quiet", R.decideSide(w(-20, -50, 5)).kind, "too_quiet");
eq("one sound on both sides (mono mode) is said", R.decideSide(w(-20, -20.1, 30)).kind, "same");
eq("both mics near the teacher is unclear", R.decideSide(w(-20, -23, 30)), { kind: "unclear", gapDb: 3 });
// 10 Dec 2026: the side found with nothing pressed, from the live meters, only when it is beyond doubt.
eq("live: the right side alone moves (the left is digital silence, Venus 10 Dec): the right", R.sideFromLive(w(-120, -28, 30)), 1);
eq("live: the left side far louder: the left", R.sideFromLive(w(-18, -55, 30)), 0);
eq("live: 8 dB apart is enough for Speak now but not for a guess", [R.decideSide(w(-20, -28, 30)).kind, R.sideFromLive(w(-20, -28, 30))], ["side", null]);
eq("live: silence, too little speech, or one sound on both sides: no guess", [R.sideFromLive(w(-120, -120, 40)), R.sideFromLive(w(-120, -28, 10)), R.sideFromLive(w(-20, -20, 30))], [null, null, null]);
const a = Float32Array.from({ length: 256 }, (_, i) => Math.sin(i / 5) * 0.3);
ok("identical blocks found", R.identicalBlocks(a, a.slice()));
ok("different blocks are not", !R.identicalBlocks(a, Float32Array.from(a, (x) => x * 0.5)));
ok("silence on both sides says nothing", !R.identicalBlocks(new Float32Array(256), new Float32Array(256)));

console.log("=== the capture worklet's split ===");
{
  // Run the worklet's source with stand-ins for the audio thread.
  const wk = await build({ entryPoints: [resolve(repo, "src/lib/recorder/worklet.ts")], bundle: true, format: "esm", platform: "neutral", write: false, logLevel: "silent" });
  const wf = resolve(tmpdir(), `two-channel-worklet.${process.pid}.mjs`);
  writeFileSync(wf, wk.outputFiles[0].text);
  const { WORKLET_SOURCE } = await import(pathToFileURL(wf).href);
  let Proc = null; const posted = [];
  const fn = new Function("AudioWorkletProcessor", "registerProcessor", "sampleRate", "currentTime", WORKLET_SOURCE);
  class AWP { constructor() { this.port = { postMessage: (m) => posted.push(m), onmessage: null }; } }
  fn(AWP, (_n, C) => { Proc = C; }, 48000, 0);
  const p = new Proc({ processorOptions: { batch: 256 } });
  const send = (m) => p.port.onmessage({ data: m });
  const block = (v) => new Float32Array(128).fill(v);
  const run = (inputs, times = 2) => { for (let i = 0; i < times; i++) p.process(inputs); };
  const pcm = () => posted.filter((m) => m.type === "pcm");
  send({ type: "forward", on: true });
  run([[block(0.5), block(-0.25)], [block(0.125), block(0.125)]]);
  let m = pcm().at(-1);
  // 10 Dec 2026: with the split off the teacher track is BOTH sides of the receiver added (one mic, two sides).
  eq("off: the teacher is both sides added, the room is its channel 0, no students' side", [m.teacher[0], m.room[0], "student" in m], [0.25, 0.125, false]);
  {
    // A fresh processor per case: the guards decide on about half a second of sound.
    const mk = () => { const q = new Proc({ processorOptions: { batch: 128 } }); const out = []; q.port.postMessage = (x) => out.push(x); q.port.onmessage({ data: { type: "forward", on: true } }); return { q, last: () => out.filter((x) => x.type === "pcm").at(-1) }; };
    const tone = (f, amp, at) => Float32Array.from({ length: 128 }, (_, i) => Math.sin(((at + i) * 2 * Math.PI * f) / 48000) * amp);
    const zero = new Float32Array(128);
    const rms = (x) => Math.sqrt(x.reduce((k, v) => k + v * v, 0) / x.length);
    const feed = (c, left, right, blocks = 400) => { for (let i = 0; i < blocks; i++) c.q.process([[left(i * 128), right(i * 128)], [zero]]); return c.last(); };
    const LAST = 399 * 128;                      // where feed()'s last block starts
    const is = (x, y) => x.length === y.length && x.every((v, i) => Math.abs(v - y[i]) < 1e-6);
    let c = mk();
    let got = feed(c, () => zero, (at) => tone(220, 0.3, at));
    ok("the teacher wears the RIGHT transmitter and the left is silent (SKY 1 8 Dec, Venus 10 Dec): heard in full", is(got.teacher, tone(220, 0.3, LAST)));
    c = mk(); got = feed(c, (at) => tone(220, 0.3, at), () => zero);
    ok("the teacher wears the LEFT transmitter: heard in full, exactly as before", is(got.teacher, tone(220, 0.3, LAST)));
    c = mk(); got = feed(c, (at) => tone(220, 0.3, at), (at) => tone(220, 0.3, at));
    ok("one sound on both sides (a mono mic, or the receiver in mono mode): once, not twice as loud", is(got.teacher, tone(220, 0.3, LAST)));
    c = mk(); c.q.process([[tone(220, 0.3, 0), tone(220, 0.3, 0)], [zero]]);
    ok("... from the very first block", is(c.last().teacher, tone(220, 0.3, 0)));
    c = mk(); got = feed(c, (at) => tone(220, 0.3, at), (at) => tone(220, -0.3, at));
    ok("the two sides cancel when added (one upside down): one side is kept, not silence", is(got.teacher, tone(220, 0.3, LAST)));
    c = mk(); got = feed(c, (at) => tone(220, 0.3, at), (at) => tone(220, 0.15, at));
    ok("a quieter copy on the other side (a safety track): added, a little louder, never wrapped", is(got.teacher, tone(220, 0.45, LAST)));
    c = mk(); got = feed(c, (at) => tone(220, 0.3, at), (at) => tone(700, 0.2, at));
    const want = Math.sqrt((0.3 * 0.3 + 0.2 * 0.2) / 2);
    ok("two different voices, one on each transmitter: both are in the teacher track", Math.abs(rms(got.teacher) - want) < 0.03, `rms ${rms(got.teacher)}, want about ${want}`);
    // The guards never flutter between blocks while two voices go on: every block is the plain sum.
    c = mk(); let plain = true;
    for (let i = 0; i < 600; i++) {
      const l = tone(180 + (i % 7) * 30, 0.25, i * 128), r = tone(410 + (i % 5) * 45, 0.2, i * 128);
      c.q.process([[l, r], [zero]]);
      const t = c.last().teacher;
      for (let k = 0; k < 128; k += 17) if (Math.abs(t[k] - (l[k] + r[k])) > 1e-6) plain = false;
    }
    ok("two voices: never chopped between 'added' and 'one side'", plain);
    c = mk(); got = feed(c, (at) => tone(220, 0.9, at), (at) => tone(700, 0.9, at));
    ok("a loud moment on both sides is held at full scale, never wrapped", got.teacher.every((v) => v <= 1 && v >= -1));
    c = mk(); for (let i = 0; i < 50; i++) c.q.process([[tone(220, 0.3, i * 128)], [zero]]);
    ok("a one-channel microphone is untouched", is(c.last().teacher, tone(220, 0.3, 49 * 128)));
    c = mk(); for (let i = 0; i < 50; i++) c.q.process([[], [tone(220, 0.3, i * 128)]]);
    eq("no teacher microphone: zeros and the missing flag, as before", [c.last().teacher.every((v) => v === 0), c.last().missing], [true, [true, false]]);
  }
  send({ type: "split", on: true, teacherChannel: 1 });
  run([[block(0.5), block(-0.25)], [block(0.125)]]);
  m = pcm().at(-1);
  eq("split, teacher on the right: right is the teacher, left the students", [m.teacher[0], m.student[0], m.room[0], m.teacher.length, m.student.length], [-0.25, 0.5, 0.125, 256, 256]);
  send({ type: "split", on: true, teacherChannel: 0 });
  run([[block(0.5), block(-0.25)], [block(0.125)]]);
  m = pcm().at(-1);
  eq("split, teacher on the left", [m.teacher[0], m.student[0]], [0.5, -0.25]);
  run([[block(0.75)], [block(0.125)]]);
  m = pcm().at(-1);
  eq("a one-channel input while split: students' side is silence, teacher kept", [m.teacher[0], m.student[0]], [0.75, 0]);
  send({ type: "split", on: false });
  run([[block(0.5), block(-0.25)], [block(0.125)]]);
  ok("split off again: no students' side", !("student" in pcm().at(-1)));
}

console.log("=== the mic check never holds the teacher up (owner, 10 Dec 2026, a lesson already running) ===");
{
  const wiz = readFileSync(resolve(repo, "src/components/recorder/SetupWizard.tsx"), "utf8");
  const chk = readFileSync(resolve(repo, "src/components/recorder/TwoChannelCheck.tsx"), "utf8");
  const canNext = wiz.match(/const canNext = ([^;]+);/)?.[1] ?? "";
  ok("Next waits only for two different microphones (step 1) that open (step 2)", canNext === "step === 0 ? false : step === 1 ? problems.length === 0 && !phoneTeacher : step === 2 ? !!levels && !probeErr : true", canNext);
  ok("Next does not know about the two-mic check or the test recording", !/two|draft|result/i.test(canNext));
  ok("Next's button is held by canNext alone", /disabled=\{!canNext\}>Next/.test(wiz));
  ok("a set-up whose side is not known is saved as one mic, and the save says so", /\.\.\.\(twoReady \? \{ twoChannel:/.test(wiz) && /saved_as: twoReady \? "two" : "one"/.test(wiz) && /data-one-mic/.test(wiz));
  ok("the test recording can be skipped, and says so", /data-skip-test/.test(wiz));
  ok("the check says in words that the teacher can go on, in the open state and in the one-channel state", /data-go-on/.test(chk) && /You can press Next/.test(chk) && !/role="alert"/.test(chk));
  ok("before the side is known the meters and the test clip hear both sides together", /setTeacherSide\?\.\(draft\.confirmed \? draft\.teacherChannel : null\)/.test(chk));
  const eng = readFileSync(resolve(repo, "src/components/recorder/engine.ts"), "utf8");
  ok("the kit is copied from another browser only when it is newer than this browser's mic check", /setupFromOtherBrowsers\(\{[^}]*verifiedAt: p\.verifiedAt/.test(eng));
  const dev = readFileSync(resolve(repo, "src/lib/recorder/devices.ts"), "utf8");
  ok("a kit already copied over a later mic check is dropped when the set-up is read", /olderThanMicCheck\(p\.twoChannel, p\.verifiedAt\)/.test(dev) && /delete p\.twoChannel/.test(dev));
}

console.log("=== the students' side as one WAV the Lark path takes ===");
{
  const rate = 16000;
  // Two pieces, a 2 s gap (a reload), then an overlapping piece (should not happen; cut).
  const spans = [{ seq: 0, tMs: 0, frames: rate * 30 }, { seq: 1, tMs: 32000, frames: rate * 30 }, { seq: 2, tMs: 61000, frames: rate * 10 }];
  const plan = R.wavPlan(spans, rate);
  eq("silence fills the gap; the overlap is cut from the later piece", plan.parts.map((p) => [p.kind, p.frames]), [["piece", 480000], ["silence", 32000], ["piece", 480000], ["piece", 144000]]);
  eq("frame n of the file is the recording's frame n", plan.frames, rate * 71);
  eq("cut recorded", [...plan.skip], [[2, 16000]]);
  eq("a late first piece starts with silence", R.wavPlan([{ seq: 0, tMs: 1500, frames: 100 }], rate).parts[0], { kind: "silence", frames: 24000 });

  const lark = await build({ entryPoints: [resolve(repo, "src/lib/recorder/larkImport.ts")], bundle: true, format: "esm", platform: "neutral", write: false, logLevel: "silent" });
  const f = resolve(tmpdir(), `two-channel-lark.${process.pid}.mjs`);
  writeFileSync(f, lark.outputFiles[0].text);
  const L = await import(pathToFileURL(f).href);
  const frames = rate * 120;
  const head = R.wavHeader(frames, rate);
  const size = head.length + frames * 2;
  const info = L.parseWavHeader(head, size);
  eq("the header reads back as 16 kHz 16-bit mono PCM", [info.sampleRate, info.bitDepth, info.channels, info.isFloat, info.frames, info.dataOffset], [16000, 16, 1, false, frames, 44]);
  const name = R.studentWavName("abcdef12-3456-7890-abcd-ef1234567890");
  eq("file name", name, "students-mic-abcdef12.wav");
  const layout = L.layoutTransmitter(4, [{ key: "k", name, relativePath: name, bytes: size, lastModified: 1, info }]);
  eq("one file, no problems, two minutes on mic 4", [layout.problems, layout.transmitter, layout.durationMs, layout.placedBy], [[], 4, 120000, "single"]);
  eq("the server's length rule holds for a whole lesson", L.checkLength(90 * 60000, 90 * 60000), null);
  ok("under a minute is never sent", R.MIN_STUDENT_MS === 60000 && !!L.checkLength(59000, 90 * 60000));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
