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
eq("a good setup reads back", R.readSetup({ teacherChannel: 1, studentMic: 6, larkToo: true, checkedAt: "x" }), { teacherChannel: 1, studentMic: 6, larkToo: true, checkedAt: "x" });
// 10 Dec 2026: the kit was set up in one browser window and lessons were recorded in another, so the students' mic
// reached the server in 1 of 4 lessons. The set-up saved for the same receiver in another browser is taken up.
{
  const BOYA = "Microphone (BOYALINK) (2f05:1394)";
  const kit = { larkToo: false, checkedAt: "2026-12-08T13:36:49.417Z", studentMic: 4, teacherChannel: 0 };
  const rows = [
    { install_id: "mine", teacher_label: BOYA, checks: { browser: "Google Chrome" }, updated_at: "2026-12-08T10:35:00Z" },
    { install_id: "other", teacher_label: BOYA, checks: { two_channel: kit }, updated_at: "2026-12-08T13:36:00Z" },
    { install_id: "old", teacher_label: BOYA, checks: { two_channel: { ...kit, teacherChannel: 1 } }, updated_at: "2026-12-07T09:00:00Z" },
    { install_id: "lapel", teacher_label: "Microphone (GCK)", checks: { two_channel: { ...kit, teacherChannel: 1 } }, updated_at: "2026-12-09T09:00:00Z" },
  ];
  const mine = { installId: "mine", teacherLabel: BOYA, hasSetup: false };
  eq("this browser has none: the newest set-up for the same receiver is taken (mic 4 reads as 5)", R.setupFromOtherBrowsers(mine, rows),
    { teacherChannel: 0, studentMic: 5, larkToo: false, checkedAt: "2026-12-08T13:36:49.417Z" });
  eq("this browser has its own: left alone", R.setupFromOtherBrowsers({ ...mine, hasSetup: true }, rows), null);
  eq("the teacher's mic is the phone: nothing", R.setupFromOtherBrowsers({ ...mine, teacherOnPhone: true }, rows), null);
  eq("another receiver's set-up is never taken", R.setupFromOtherBrowsers({ ...mine, teacherLabel: "Microphone (Other)" }, rows), null);
  eq("its own row does not count", R.setupFromOtherBrowsers({ ...mine, installId: "other" }, rows.slice(0, 2)), null);
  eq("no rows, or rows without a usable set-up: nothing", [R.setupFromOtherBrowsers(mine, []), R.setupFromOtherBrowsers(mine, [{ install_id: "x", teacher_label: BOYA, checks: { two_channel: { teacherChannel: 7 } }, updated_at: "z" }, { install_id: "y", teacher_label: BOYA, checks: null, updated_at: null }])], [null, null]);
}
{
  const src = readFileSync(resolve(repo, "src/lib/studentChannel.ts"), "utf8").replace(/^\s*(\/\/|\*|\/\*\*).*$/gm, "");
  ok("the students' mic never says 'transcribe now' by itself (the server ends the hold once the mics are in)", !/lesson_monitor_start_now/.test(src));
}
// 8 Dec 2026, Jupiter: the students' mic was saved as mic 4 and took Lark transmitter 4's place. It is 5 now.
eq("the default is mic 5", R.DEFAULT_STUDENT_MIC, 5);
eq("a setup saved as mic 4 reads as mic 5", R.readSetup({ teacherChannel: 0, studentMic: 4 }).studentMic, 5);
eq("a bad mic number falls back to the default", R.readSetup({ teacherChannel: 0, studentMic: 9 }).studentMic, R.DEFAULT_STUDENT_MIC);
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
  eq("off: channel 0 is the teacher, no students' side (as before)", [m.teacher[0], m.room[0], "student" in m], [0.5, 0.125, false]);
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
