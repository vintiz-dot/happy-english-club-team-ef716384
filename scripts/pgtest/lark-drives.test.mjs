// Lark transmitters that announce themselves (src/lib/larkImports/drives.ts; owner, 5 Dec 2026).
//
// Why: a LARK MAX 2 file carries no serial and no transmitter number, so the teacher picked every transmitter's files
// and its number by hand after class (Jupiter, 1 Dec: mic 3 never reached the server). The app now writes a number
// file on each transmitter once. Since 10 Dec 2026 the HEC Classroom app reads the drives (classroom-laptop/lib/
// drives.cjs, tested in classroom-laptop/test) and the page decides with selectUpload.ts (lark-select-upload.test.mjs).
// This holds what is left here:
//   - the tag file round-trips, and a foreign or broken file is not a tag;
//   - a file too small to hold a recording is told from a real one that cannot be read;
//   - a recording is recognised on the server by name and size, and deleted from a transmitter only by name, size
//     AND time, as a checked track lists it;
//   - which lesson a recording was made in, by its time;
//   - the page's own drive reading is gone.
import { build } from "esbuild";
import { mkdtempSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const tmp = mkdtempSync(join(tmpdir(), "lark-drives-"));
const out = await build({ entryPoints: [resolve(repo, "src/lib/larkImports/drives.ts")], bundle: true, write: false, format: "esm", platform: "neutral", logLevel: "silent" });
const file = join(tmp, "drives.mjs");
writeFileSync(file, out.outputFiles[0].text);
const D = await import(pathToFileURL(file).href);

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => { const a = JSON.stringify(got), b = JSON.stringify(want); ok(n, a === b, a === b ? "" : `got ${a}, want ${b}`); };

// ---- tag ----
const t = D.makeTag(3, "abc", Date.UTC(2026, 11, 5));
eq("a tag reads back", D.parseTag(t), { id: "abc", transmitter: 3 });
eq("not ours", D.parseTag(JSON.stringify({ id: "x", transmitter: 2 })), null);
eq("broken", D.parseTag("{"), null);
eq("number out of range", D.parseTag(JSON.stringify({ kind: "hec-lark-transmitter", id: "x", transmitter: 9 })), null);
// 8 Dec 2026, Jupiter: a fifth transmitter could only be numbered 1-4. Mics now go to 8.
eq("transmitter 5 is a number", D.parseTag(JSON.stringify({ kind: "hec-lark-transmitter", id: "x", transmitter: 5 })), { id: "x", transmitter: 5 });
eq("transmitter 8 is a number", D.parseTag(D.makeTag(8, "y")), { id: "y", transmitter: 8 });
let threw = false; try { D.makeTag(0, "x"); } catch { threw = true; }
ok("no tag for number 0", threw);

// 10 Dec 2026, transmitter 3: one file too small to hold a WAV header refused the whole transmitter, for two lessons.
ok("a file too small to be a WAV holds no sound", D.holdsNoSound(0, "not_wav") && D.holdsNoSound(11, "not_wav") && D.holdsNoSound(44, "truncated"));
ok("a bigger file that cannot be read is still a problem", !D.holdsNoSound(D.NO_SOUND_BYTES, "not_wav") && !D.holdsNoSound(345630032, "not_wav") && !D.holdsNoSound(345630032, "truncated"));
ok("a small file refused for another reason is still a problem", !D.holdsNoSound(100, "unsupported") && !D.holdsNoSound(100, undefined) && !D.holdsNoSound(NaN, "not_wav"));


// ---- how a recording is recognised on the server ----
{
  const t0 = Date.UTC(2026, 11, 5, 9);
  const source = { files: [
    { name: "A.WAV", bytes: 200, last_modified: new Date(t0).toISOString() },
    { name: "B.WAV", bytes: 300, last_modified: new Date(t0 + 1000).toISOString() },
    { name: "SAME_NAME.WAV", bytes: 400, last_modified: new Date(t0 + 9999).toISOString() },   // another day's file
    { name: "NO_TIME.WAV", bytes: 1 },
  ] };
  const sigs = new Set(D.sourceSigs(source));
  eq("source: name, size and time; a file without its time is left out", sigs.size, 3);
  eq("sourceSigs of nothing", [D.sourceSigs(null), D.sourceSigs({ files: "x" })], [[], []]);
  // What the app lists on the transmitter (classroom-laptop lib/drives.cjs listWavs: lastModified in whole ms).
  const onDrive = [
    { name: "A.WAV", bytes: 200, lastModified: t0 }, { name: "B.WAV", bytes: 300, lastModified: t0 + 1000 },
    { name: "NEW.WAV", bytes: 500, lastModified: t0 + 2000 }, { name: "SAME_NAME.WAV", bytes: 400, lastModified: t0 + 3000 },
  ];
  eq("only the files a checked track lists, by name, size AND time, may be deleted", onDrive.filter((f) => sigs.has(D.clearSig(f))).map((f) => f.name), ["A.WAV", "B.WAV"]);
  eq("a time given as text or as ms is the same recording", D.clearSig({ name: "A.WAV", bytes: 200, lastModified: new Date(t0).toISOString() }), D.clearSig(onDrive[0]));
  eq("name and size: how a recording sent to another lesson is recognised", D.fileSig({ name: "A.WAV", bytes: 200 }), "A.WAV|200");
}

// ---- the page no longer opens drives itself (10 Dec 2026: the app lists them and hands the recordings over) ----
eq("no folder handles, no remembered folders, no plug-and-go decisions left in the page",
  ["readDrive", "writeTag", "probeDrive", "allowDrives", "clearFiles", "decideDrives", "readySignature", "rememberPlace", "listPlaces"].filter((k) => k in D), []);

console.log("\nwhich lesson a file was recorded in (Venus and Mars, 7 Dec 2026)");
{
  // Transmitter 3 tonight: written time (ms) and frames at 48 kHz, as read on the laptop.
  const f = (lastModified, frames) => ({ lastModified, info: { frames, sampleRate: 48000 } });
  const files = {
    "17:46": f(1796641276000, 43855680), "18:01": f(1796643076000, 86407200), "18:31": f(1796644876000, 86407200),
    "19:01": f(1796645094000, 10480800), "19:56": f(1796650002000, 86407200), "20:26": f(1796651802000, 86407200),
    "20:56": f(1796652358000, 26653440),
  };
  const venus = D.lessonWindow({ scheduled_start: "2026-12-07T10:30:00Z", scheduled_end: "2026-12-07T12:00:00Z", started_at: "2026-12-07T10:58:06Z", ended_at: "2026-12-07T12:09:55Z" });
  const mars = D.lessonWindow({ scheduled_start: "2026-12-07T12:30:00Z", scheduled_end: "2026-12-07T14:00:00Z", started_at: "2026-12-07T12:27:16Z", ended_at: "2026-12-07T14:08:35Z" });
  const pick = (win) => Object.entries(files).filter(([, x]) => D.recordedInLesson(x, win)).map(([k]) => k);
  eq("Venus takes the four files from 17:46 to 19:04", pick(venus), ["17:46", "18:01", "18:31", "19:01"]);
  eq("Mars takes the three from 19:56 to 21:06", pick(mars), ["19:56", "20:26", "20:56"]);
  eq("the lesson's time runs from the earlier start to the later end", [new Date(venus.start).toISOString(), new Date(venus.end).toISOString()], ["2026-12-07T10:30:00.000Z", "2026-12-07T12:09:55.000Z"]);
  ok("a file with no written time is kept", D.recordedInLesson({ info: { frames: 1, sampleRate: 48000 } }, venus));
  ok("no lesson time: every file is kept", D.recordedInLesson(files["20:56"], null));
}

console.log(`\nlark drives: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
