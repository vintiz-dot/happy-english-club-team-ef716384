// The classroom laptop's background Lark import (src/lib/larkImports/autopilot.ts, src/lib/desktop.ts; owner, 5 Dec 2026).
//
// Why: on the classroom laptop's desktop app, a transmitter plugged in after class uploads with no page open. It must
// go to the lesson recorded on THIS laptop (an admin signed in there can read every room's lessons), never to another
// room's, and the lesson must be released to the monitor only when every mic is on the server. This holds:
//   - only lessons recorded here count, newest first, ended within 12 hours, not one that has not begun;
//   - a lesson still recording or sending waits; deleted audio is no target;
//   - the release needs all four mics complete, no import running, and happens once;
//   - a drive the app sees whose tag the page cannot read is named (the teacher shows that drive letter once);
//   - the "recorded here" list keeps the newest first, no duplicates, at most 20, and survives a broken store.
import { build } from "esbuild";
import { mkdtempSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const tmp = mkdtempSync(join(tmpdir(), "lark-autopilot-"));
const load = async (rel, name) => {
  const out = await build({ entryPoints: [resolve(repo, rel)], bundle: true, write: false, format: "esm", platform: "neutral", logLevel: "silent" });
  const f = join(tmp, name);
  writeFileSync(f, out.outputFiles[0].text);
  return import(pathToFileURL(f).href);
};
const A = await load("src/lib/larkImports/autopilot.ts", "autopilot.mjs");
const D = await load("src/lib/desktop.ts", "desktop.mjs");

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => { const a = JSON.stringify(got), b = JSON.stringify(want); ok(n, a === b, a === b ? "" : `got ${a}, want ${b}`); };

const now = Date.parse("2026-12-05T13:30:00Z");
const row = (id, start, end, status = "complete", extra = {}) => ({ id, status, audio_deleted_at: null, scheduled_start: start, scheduled_end: end, label: id, ...extra });
const early = row("early", "2026-12-05T10:15:00Z", "2026-12-05T11:45:00Z");
const late = row("late", "2026-12-05T12:00:00Z", "2026-12-05T13:15:00Z");
const otherRoom = row("other", "2026-12-05T12:30:00Z", "2026-12-05T13:20:00Z");
const yesterday = row("old", "2026-12-04T10:00:00Z", "2026-12-04T11:00:00Z");
const tomorrow = row("next", "2026-12-06T10:00:00Z", "2026-12-06T11:00:00Z");

console.log("\n1. which lesson");
{
  const here = [{ id: "early" }, { id: "late" }, { id: "old" }, { id: "next" }];
  const t = A.pickTarget([early, late, otherRoom, yesterday, tomorrow], here, now);
  eq("the newest lesson recorded here", [t.kind, t.lesson?.id], ["go", "late"]);
  eq("another room's lesson is never chosen", A.pickTarget([otherRoom], here, now).kind, "none");
  eq("nothing recorded here", A.pickTarget([early, late], [], now).kind, "none");
  eq("older than 12 hours: none", A.pickTarget([yesterday], here, now).kind, "none");
  eq("not begun: none", A.pickTarget([tomorrow], here, now).kind, "none");
  const rec = A.pickTarget([row("late", late.scheduled_start, late.scheduled_end, "recording")], here, now);
  eq("still recording: wait", [rec.kind, rec.why], ["wait", "the lesson is still being recorded"]);
  eq("still sending: wait", A.pickTarget([row("late", late.scheduled_start, late.scheduled_end, "uploading")], here, now).kind, "wait");
  eq("late stop: the server decides", A.pickTarget([row("late", late.scheduled_start, late.scheduled_end, "abandoned")], here, now).kind, "go");
  eq("audio deleted: none", A.pickTarget([row("late", late.scheduled_start, late.scheduled_end, "complete", { audio_deleted_at: "x" })], here, now).kind, "none");
  eq("no times: none", A.pickTarget([row("late", null, null)], here, now).kind, "none");
  // Venus and Mars, 7 Dec 2026: two lessons recorded here back to back; both take mics, each its own files.
  const both = A.pickTargets([early, late, otherRoom, yesterday, tomorrow], here, now);
  eq("every lesson recorded here lately takes mics, newest first", both.go.map((r) => r.id), ["late", "early"]);
  eq("nothing to wait for", both.wait, null);
  const w = A.pickTargets([early, row("late", late.scheduled_start, late.scheduled_end, "recording")], here, now);
  eq("the earlier lesson goes while the newest is still recording", [w.go.map((r) => r.id), w.wait?.lesson.id], [["early"], "late"]);
}

console.log("\n2. releasing the lesson to the monitor");
eq("four complete, idle: yes", A.shouldStartNow([4, 2, 1, 3], false, false), true);
eq("three complete: no (a fourth may come)", A.shouldStartNow([1, 2, 3], false, false), false);
eq("import running: no", A.shouldStartNow([1, 2, 3, 4], true, false), false);
eq("asked already: no", A.shouldStartNow([1, 2, 3, 4], false, true), false);

console.log("\n3. drives the page cannot read");
{
  const drives = [
    { root: "E:\\", tag: { id: "a", transmitter: 1 }, wavs: 3 },
    { root: "F:\\", tag: { id: "b", transmitter: 2 }, wavs: 2 },
    { root: "G:\\", tag: { id: "c", transmitter: 3 }, wavs: 0 },
    { root: "H:\\", tag: null, wavs: 5 },
  ];
  eq("only a tagged drive with recordings the page did not read", A.unknownDrives(drives, ["a"]).map((d) => d.root), ["F:\\"]);
}

console.log("\n4. recorded here");
{
  const mem = new Map();
  const s = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  D.noteRecordedHere("r1", 1, s);
  D.noteRecordedHere("r1", 2, s);                 // the same one again: written once
  D.noteRecordedHere("r2", 3, s);
  eq("newest first, once each", D.recordedHere(s).map((r) => r.id), ["r2", "r1"]);
  let list = [];
  for (let i = 0; i < 25; i++) list = D.addRecorded(list, `x${i}`, i);
  eq("at most 20", [list.length, list[0].id], [20, "x24"]);
  eq("moved to the top when seen again", D.addRecorded([{ id: "a", at: 1 }, { id: "b", at: 2 }], "b", 9).map((r) => r.id), ["b", "a"]);
  mem.set(D.RECORDED_HERE_KEY, "not json");
  eq("a broken store reads as empty", D.recordedHere(s), []);
  eq("no desktop app in node: off", [D.isDesktop(), D.desktop()], [false, null]);
}

console.log(`\nlark autopilot: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
