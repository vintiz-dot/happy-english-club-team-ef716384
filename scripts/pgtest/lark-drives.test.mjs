// Lark transmitters that announce themselves (src/lib/larkImports/drives.ts; owner, 5 Dec 2026).
//
// Why: a LARK MAX 2 file carries no serial and no transmitter number, so the teacher picked every transmitter's files
// and its number by hand after class (Jupiter, 1 Dec: mic 3 never reached the server). The app now writes a number
// file on each transmitter once and finds plugged-in transmitters itself. This holds:
//   - the tag file round-trips, and a foreign or broken file is not a tag;
//   - a drive is read for its tag and its WAVs only (no ._ files, no system folders, the tag not taken for audio);
//   - writing a tag asks for write access and reads it back;
//   - an unplugged place is "absent", one without permission "needs_allow", and probing never prompts;
//   - the decisions: untagged -> ask the number; two drives with one number -> neither goes; already on the server,
//     on its way, or every file sent to another lesson -> nothing goes; a file sent elsewhere is dropped from a
//     transmitter that also has new ones; a refused layout is refused; the ready signature waits for steady scans;
//   - freeing the transmitter (5 Dec 2026): only files a COMPLETE track lists by name, size AND time are deleted; the
//     number file and everything else stay; a file already gone counts as cleared; a refused delete is reported.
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

// ---- a fake drive ----
class FakeFile { constructor(name, text = "", size = text.length, lm = 1) { this.name = name; this._t = text; this.size = size; this.lastModified = lm; } async text() { return this._t; } }
function fileEntry(name, text, size) {
  const e = { kind: "file", name, _text: text, _lm: 1, async getFile() { return new FakeFile(name, e._text, size ?? e._text?.length ?? 0, e._lm); },
    async createWritable() { let buf = ""; return { async write(d) { buf += d; }, async close() { e._text = buf; } }; } };
  return e;
}
function dirEntry(name, children, opts = {}) {
  const d = {
    kind: "directory", name, children, perm: opts.perm ?? "granted", writePerm: opts.writePerm ?? "granted", gone: false, asked: 0,
    async *values() { if (d.gone) throw Object.assign(new Error("gone"), { name: "NotFoundError" }); for (const c of d.children) yield c; },
    async queryPermission() { return d.perm; },
    async requestPermission(o) { d.asked++; return o.mode === "readwrite" ? d.writePerm : d.perm; },
    async removeEntry(n) { const i = d.children.findIndex((c) => c.name === n); if (i < 0) throw Object.assign(new Error("gone"), { name: "NotFoundError" }); if (d.children[i].locked) throw new Error("locked"); d.children.splice(i, 1); },
    async getFileHandle(n, o) { let f = d.children.find((c) => c.name === n); if (!f && o?.create) { f = fileEntry(n, ""); d.children.push(f); } return f; },
  };
  return d;
}

const drive = dirEntry("LARK", [
  fileEntry("._REC_0001.WAV", "x"),
  fileEntry("REC_0001.WAV", "", 1000), fileEntry("notes.txt", "hi"),
  dirEntry("System Volume Information", [fileEntry("x.wav", "", 5)]),
  dirEntry("REC", [fileEntry("REC_0002.WAV", "", 2000), dirEntry("a", [dirEntry("b", [dirEntry("c", [fileEntry("deep.wav", "", 1)])])])]),
]);
let r = await D.readDrive(drive);
eq("WAVs only, hidden and system skipped, three folders deep", r.wavs.map((w) => w.relativePath), ["LARK/REC_0001.WAV", "LARK/REC/REC_0002.WAV"]);
eq("no tag yet", r.tag, null);

const tag = await D.writeTag(drive, 2, "id-2");
eq("tag written and read back", tag, { id: "id-2", transmitter: 2 });
ok("write access was asked for", drive.asked === 1);
r = await D.readDrive(drive);
eq("the tag is found and not taken for audio", [r.tag, r.wavs.length], [{ id: "id-2", transmitter: 2 }, 2]);

const ro = dirEntry("RO", [], { writePerm: "denied" });
threw = false; try { await D.writeTag(ro, 1, "x"); } catch { threw = true; }
ok("refused write access: no tag, an error", threw && !ro.children.length);

// ---- probe ----
eq("found", (await D.probeDrive(drive)).kind, "found");
const locked = dirEntry("L", [], { perm: "prompt" });
eq("needs allow, without asking", [(await D.probeDrive(locked)).kind, locked.asked], ["needs_allow", 0]);
drive.gone = true;
eq("unplugged is absent", (await D.probeDrive(drive)).kind, "absent");
drive.gone = false;
eq("allowDrives asks each", [await D.allowDrives([locked]), locked.asked], [false, 1]);

// ---- decisions ----
const f = (k, name = k, bytes = 10) => ({ key: k, name, bytes });
const seen = (slot, tx, files, problems = []) => ({ slot, name: slot, tag: tx ? { id: `t${tx}${slot}`, transmitter: tx } : null, files, problems });
const kinds = (m) => Object.fromEntries([...m].map(([k, v]) => [k, v.kind]));
let v = D.decideDrives([
  seen("a", 1, [f("a1")]), seen("b", null, [f("b1")]), seen("c", 2, []), seen("d", 3, [f("d1")]), seen("e", 3, [f("e1")]),
  seen("g", 4, [f("g1")]),
], new Set([4]), new Set(), new Set());
eq("each drive's verdict", kinds(v), { a: "ready", b: "needs_number", c: "empty", d: "clash", e: "clash", g: "already" });

v = D.decideDrives([seen("a", 1, [f("old", "REC_0001.WAV", 99), f("new", "REC_0002.WAV", 50)])], new Set(), new Set(), new Set(["REC_0001.WAV|99"]));
eq("a file sent to another lesson is dropped", v.get("a"), { kind: "ready", transmitter: 1, keys: ["new"] });
v = D.decideDrives([seen("a", 1, [f("old", "REC_0001.WAV", 99)])], new Set(), new Set(), new Set(["REC_0001.WAV|99"]));
eq("only old files: wipe it", v.get("a").kind, "old_files");
v = D.decideDrives([seen("a", 1, [f("x")])], new Set(), new Set([1]), new Set());
eq("on its way", v.get("a").kind, "uploading");
v = D.decideDrives([seen("a", 1, [f("x")], ["Only 2 min of a 90 min lesson"])], new Set(), new Set(), new Set());
eq("a refused layout is refused, with why", v.get("a"), { kind: "refused", transmitter: 1, problems: ["Only 2 min of a 90 min lesson"] });

// 10 Dec 2026, transmitter 3: one file too small to hold a WAV header refused the whole transmitter, for two lessons.
ok("a file too small to be a WAV holds no sound", D.holdsNoSound(0, "not_wav") && D.holdsNoSound(11, "not_wav") && D.holdsNoSound(44, "truncated"));
ok("a bigger file that cannot be read is still a problem", !D.holdsNoSound(D.NO_SOUND_BYTES, "not_wav") && !D.holdsNoSound(345630032, "not_wav") && !D.holdsNoSound(345630032, "truncated"));
ok("a small file refused for another reason is still a problem", !D.holdsNoSound(100, "unsupported") && !D.holdsNoSound(100, undefined) && !D.holdsNoSound(NaN, "not_wav"));

const s1 = D.readySignature(D.decideDrives([seen("a", 1, [f("x")]), seen("b", 2, [f("y")])], new Set(), new Set(), new Set()));
const s2 = D.readySignature(D.decideDrives([seen("b", 2, [f("y")]), seen("a", 1, [f("x")])], new Set(), new Set(), new Set()));
ok("the signature ignores drive order", s1 === s2 && s1 === "1:x;2:y");
eq("nothing ready: empty signature", D.readySignature(v), "");
for (const k of ["ready", "needs_number", "already", "uploading", "old_files", "clash"]) {
  ok(`a line for ${k}`, D.verdictLine({ kind: k, transmitter: 2, keys: [], problems: [] }).length > 10);
}

// ---- freeing the transmitter ----
{
  const t0 = Date.UTC(2026, 11, 5, 9);
  const mk = (name, size, lm) => { const e = fileEntry(name, "", size); e._lm = lm; return e; };
  const sub = dirEntry("REC", [mk("B.WAV", 300, t0 + 1000)]);
  const tx = dirEntry("TX", [mk("A.WAV", 200, t0), mk("NEW.WAV", 500, t0 + 2000), mk("SAME_NAME.WAV", 400, t0 + 3000), sub]);
  await D.writeTag(tx, 2, "id-clear");
  const source = { files: [
    { name: "A.WAV", bytes: 200, last_modified: new Date(t0).toISOString() },
    { name: "B.WAV", bytes: 300, last_modified: new Date(t0 + 1000).toISOString() },
    { name: "SAME_NAME.WAV", bytes: 400, last_modified: new Date(t0 + 9999).toISOString() },   // another day's file
    { name: "NO_TIME.WAV", bytes: 1 },
  ] };
  const sigs = D.sourceSigs(source);
  eq("source: name, size and time; a file without its time is left out", sigs.length, 3);
  eq("sourceSigs of nothing", [D.sourceSigs(null), D.sourceSigs({ files: "x" })], [[], []]);
  const read = await D.readDrive(tx);
  const gone = D.filesToClear(read.wavs, new Set(sigs));
  eq("only the uploaded files, by name, size AND time", gone.map((w) => w.relativePath).sort(), ["TX/A.WAV", "TX/REC/B.WAV"]);
  const r = await D.clearFiles(gone);
  eq("both deleted", [r.cleared, r.bytes, r.failed], [2, 500, []]);
  eq("the number file and the other files stay", [...tx.children.map((c) => c.name)].sort(), ["HEC-LARK-MIC.json", "NEW.WAV", "REC", "SAME_NAME.WAV"]);
  eq("from the sub-folder too", sub.children.length, 0);
  const again = await D.clearFiles(gone);
  eq("a file already gone counts as cleared", [again.cleared, again.failed], [2, []]);
  const locked = mk("L.WAV", 5, t0); locked.locked = true;
  const ld = dirEntry("LD", [locked]);
  const lr = await D.clearFiles((await D.readDrive(ld)).wavs);
  eq("a refused delete is reported, the file stays", [lr.cleared, lr.failed, ld.children.length], [0, ["LD/L.WAV"], 1]);
  eq("canWrite never prompts", [await D.canWrite(tx), tx.asked], [true, 1]);
  const roDrive = dirEntry("RO2", [], { writePerm: "prompt" });
  roDrive.queryPermission = async (o) => (o.mode === "readwrite" ? "prompt" : "granted");
  eq("no write permission yet: false", await D.canWrite(roDrive), false);
}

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
