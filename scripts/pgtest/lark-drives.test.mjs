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
//     transmitter that also has new ones; a refused layout is refused; the ready signature waits for steady scans.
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
eq("number out of range", D.parseTag(JSON.stringify({ kind: "hec-lark-transmitter", id: "x", transmitter: 5 })), null);
let threw = false; try { D.makeTag(0, "x"); } catch { threw = true; }
ok("no tag for number 0", threw);

// ---- a fake drive ----
class FakeFile { constructor(name, text = "", size = text.length) { this.name = name; this._t = text; this.size = size; this.lastModified = 1; } async text() { return this._t; } }
function fileEntry(name, text, size) {
  const e = { kind: "file", name, _text: text, async getFile() { return new FakeFile(name, e._text, size ?? e._text?.length ?? 0); },
    async createWritable() { let buf = ""; return { async write(d) { buf += d; }, async close() { e._text = buf; } }; } };
  return e;
}
function dirEntry(name, children, opts = {}) {
  const d = {
    kind: "directory", name, children, perm: opts.perm ?? "granted", writePerm: opts.writePerm ?? "granted", gone: false, asked: 0,
    async *values() { if (d.gone) throw Object.assign(new Error("gone"), { name: "NotFoundError" }); for (const c of d.children) yield c; },
    async queryPermission() { return d.perm; },
    async requestPermission(o) { d.asked++; return o.mode === "readwrite" ? d.writePerm : d.perm; },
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

const s1 = D.readySignature(D.decideDrives([seen("a", 1, [f("x")]), seen("b", 2, [f("y")])], new Set(), new Set(), new Set()));
const s2 = D.readySignature(D.decideDrives([seen("b", 2, [f("y")]), seen("a", 1, [f("x")])], new Set(), new Set(), new Set()));
ok("the signature ignores drive order", s1 === s2 && s1 === "1:x;2:y");
eq("nothing ready: empty signature", D.readySignature(v), "");
for (const k of ["ready", "needs_number", "already", "uploading", "old_files", "clash"]) {
  ok(`a line for ${k}`, D.verdictLine({ kind: k, transmitter: 2, keys: [], problems: [] }).length > 10);
}

console.log(`\nlark drives: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
