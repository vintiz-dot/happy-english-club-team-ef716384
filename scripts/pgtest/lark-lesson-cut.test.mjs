// Lark audio cut 15 minutes after the lesson ends (owner, 8 Dec 2026: "CUT 15 mins after lesson ends";
// src/lib/larkImports/lessonCut.ts).
//
// Why: a transmitter left on after class sent all of its extra audio over the school line, and one more than
// 90 minutes over the lesson was refused outright, losing that mic. This holds, with the REAL WAV header reader,
// layout, raw layout and server description:
//   - a file running past scheduled end + 15 min keeps exactly its audio up to the cut; only those bytes are sent;
//   - a file that began after the cut is left out; files inside the lesson are untouched;
//   - nothing is cut without trustworthy times (a file with no time, a transmitter whose clock is not the lesson's);
//   - the cut file still counts as recorded in the lesson (no "another lesson's files" loop);
//   - the transmitter's own name, size and time stay in the description, so clearing the transmitter still works;
//   - a transmitter left on for 3 hours now passes the length check instead of being refused.
import { build } from "esbuild";
import { mkdtempSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const tmp = mkdtempSync(join(tmpdir(), "lark-lesson-cut-"));
const load = async (rel, name) => {
  const out = await build({ entryPoints: [resolve(repo, rel)], bundle: true, write: false, format: "esm", platform: "neutral", logLevel: "silent" });
  const f = join(tmp, name);
  writeFileSync(f, out.outputFiles[0].text);
  return import(pathToFileURL(f).href);
};
const { cutAfterLesson, cutNote, lessonCutAt, AFTER_LESSON_MS } = await load("src/lib/larkImports/lessonCut.ts", "cut.mjs");
const { parseWavHeader, layoutTransmitter, checkLength, sourceForServer } = await load("src/lib/recorder/larkImport.ts", "import.mjs");
const { rawLayout } = await load("src/lib/recorder/larkRaw.ts", "raw.mjs");
const { recordedInLesson, fileSpanMs, clearSig } = await load("src/lib/larkImports/drives.ts", "drives.mjs");

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => { const a = JSON.stringify(got), b = JSON.stringify(want); ok(n, a === b, a === b ? "" : `got ${a}, want ${b}`); };

const SR = 48000; // only headers are built: no audio bytes are needed
/** A 32-bit float mono WAV header for `frames` samples (the audio bytes are not needed by the header reader). */
function wavHead(frames) {
  const dataBytes = frames * 4;
  const b = new Uint8Array(44);
  const v = new DataView(b.buffer);
  const s = (o, t) => { for (let i = 0; i < t.length; i++) b[o + i] = t.charCodeAt(i); };
  s(0, "RIFF"); v.setUint32(4, 36 + dataBytes, true); s(8, "WAVE");
  s(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 3, true); v.setUint16(22, 1, true);
  v.setUint32(24, SR, true); v.setUint32(28, SR * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 32, true);
  s(36, "data"); v.setUint32(40, dataBytes, true);
  return { head: b, size: 44 + dataBytes };
}
const min = 60_000;
const end = Date.parse("2026-12-08T13:00:00Z");          // 20:00 Hanoi
const start = end - 90 * min;
const cutAt = lessonCutAt(new Date(end).toISOString());
/** A transmitter file recorded from..to (ms since 1970). */
function file(name, from, to) {
  const frames = Math.round(((to - from) / 1000) * SR);
  const { head, size } = wavHead(frames);
  const info = parseWavHeader(head, size);
  return { key: `${name}|${size}|${to}`, name, relativePath: `LARK/${name}`, bytes: size, lastModified: to, info };
}

console.log("\n1. the cut");
eq("cut = scheduled end + 15 min", cutAt, end + 15 * min);
eq("15 minutes", AFTER_LESSON_MS, 15 * min);
eq("no end, no cut", lessonCutAt(null), null);

{
  // Teacher forgot: one file from 5 min before class to 3 hours after it.
  const f = file("A.wav", start - 5 * min, end + 180 * min);
  const c = cutAfterLesson([f], cutAt, start);
  const g = c.files[0];
  eq("one file cut", [c.cutFiles, c.droppedFiles], [1, 0]);
  eq("kept from its start to the cut", g.info.frames, Math.round(((cutAt - (start - 5 * min)) / 1000) * SR));
  eq("only the bytes up to the cut are sent", g.keepBytes, g.info.dataOffset + g.info.frames * 4);
  eq("the file's own size and time stay", [g.bytes, g.lastModified], [f.bytes, f.lastModified]);
  eq("its span is where it really was", fileSpanMs(g), { start: start - 5 * min, end: cutAt });
  ok("still recorded in this lesson (no 'other lesson' loop)", recordedInLesson(g, { start, end }));
  eq("165 min not sent", c.droppedMinutes, 165);
  ok("the teacher is told", /165 min .* not sent/.test(cutNote(c) ?? ""));

  const lay = layoutTransmitter(1, c.files);
  eq("layout length = start to cut", lay.durationMs, cutAt - (start - 5 * min));
  eq("before: refused as too long", !!checkLength(layoutTransmitter(1, [f]).durationMs, end - start), true);
  eq("now: passes the length check", checkLength(lay.durationMs, end - start), null);
  const raw = rawLayout("rec", lay, { sampleRate: SR, timelineFrames: lay.timelineFrames, files: lay.files.map((x) => ({ key: x.key, offsetFrames: x.offsetFrames, frames: x.info.frames, dataOffset: x.info.dataOffset, blockAlign: 4, bytesPerSample: 4, channels: 1, isFloat: true, bitDepth: 32 })) });
  eq("the server checks the sent size", raw.files[0].bytes, g.keepBytes);
  ok("the server reads only inside the sent bytes", raw.files[0].dataOffset + raw.files[0].frames * raw.files[0].blockAlign <= raw.files[0].bytes);
  const src = sourceForServer(lay).files[0];
  eq("description keeps the transmitter's file (clearing it still works)", clearSig({ name: src.name, bytes: src.bytes, lastModified: src.last_modified }), clearSig(f));
  eq("description says it was cut", [src.sent_bytes, src.cut_after_lesson], [g.keepBytes, true]);
  eq("description's length is the cut length", src.duration_ms, g.info.durationMs);
}

{
  // Three files: in class, running past the cut, and a whole one after.
  const a = file("1.wav", start, start + 60 * min);
  const b = file("2.wav", start + 60 * min, end + 40 * min);
  const c3 = file("3.wav", end + 50 * min, end + 100 * min);
  const c = cutAfterLesson([a, b, c3], cutAt, start);
  eq("first untouched, second cut, third left out", c.files.map((x) => [x.name, x.keepBytes != null]), [["1.wav", false], ["2.wav", true]]);
  ok("the untouched file is the same object", c.files[0] === a);
  eq("counts", [c.cutFiles, c.droppedFiles, c.droppedMinutes], [1, 1, 75]);
}

console.log("\n2. nothing is cut when the times cannot be trusted");
{
  const inClass = file("ok.wav", start, end + 5 * min);
  const c = cutAfterLesson([inClass], cutAt, start);
  ok("stopped in time: unchanged", c.files[0] === inClass && !cutNote(c));
  const noTime = { ...file("x.wav", start, end + 120 * min), lastModified: undefined };
  ok("a file with no time: unchanged", cutAfterLesson([noTime], cutAt, start).files[0] === noTime);
  // Device clock a year off: nothing overlaps the lesson.
  const yearOff = file("y.wav", start - 365 * 24 * 60 * min, end - 365 * 24 * 60 * min + 120 * min);
  ok("a clock that is not the lesson's: unchanged", cutAfterLesson([yearOff], cutAt, start).files[0] === yearOff);
  // Every file after the cut (clock ahead by hours): never cut down to nothing.
  const after = file("z.wav", end + 60 * min, end + 120 * min);
  ok("never cut to nothing", cutAfterLesson([after], cutAt, start).files[0] === after);
  ok("no cut time: unchanged", cutAfterLesson([inClass], null, start).files[0] === inClass);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
