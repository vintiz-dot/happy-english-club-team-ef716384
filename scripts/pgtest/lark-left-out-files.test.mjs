// src/lib/larkLeftOutFiles.ts: how a teacher is told about mic files the monitor left out.
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { tmpdir } from "node:os";
import { transform } from "esbuild";

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, g, w) => { const a = JSON.stringify(g), b = JSON.stringify(w); ok(n, a === b, a === b ? "" : `got ${a}, want ${b}`); };
const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const src = readFileSync(resolve(repo, "src/lib/larkLeftOutFiles.ts"), "utf8");
ok("imports nothing", !/^\s*import\s/m.test(src));
const out = join(mkdtempSync(join(tmpdir(), "llo-")), "s.mjs");
writeFileSync(out, (await transform(src, { loader: "ts", format: "esm" })).code);
const L = await import(pathToFileURL(out).href);

const one = (o) => L.readLeftOutFiles({ recordings: [{ recording_id: "r1", audio_deleted: !!o.audioDeleted, files: [{ track: "mic1", file: "a.wav", ok: false, ...o.f }] }] })[0].files[0];
const words = (f) => L.reasonText(one({ f }));

eq("copy with class and date", words({ reason: "copy_of_another_lesson", copy_of: { class_name: "SKY 1", session_date: "2026-11-28" } }), "A copy of a file from SKY 1, 28 Nov");
eq("copy without copy_of", words({ reason: "copy_of_another_lesson" }), "A copy of a file used for another lesson");
eq("outside after", words({ reason: "outside_the_room_recording", room_from_s: 4000, room_to_s: 5000 }), "Recorded after the room recording stopped. Deleting it is not needed.");
eq("outside before", words({ reason: "outside_the_room_recording", room_from_s: -900, room_to_s: -10 }), "Recorded before the room recording started. Deleting it is not needed.");
eq("mostly outside after", words({ reason: "mostly_outside_the_room_recording", room_from_s: 3000, room_to_s: 6000 }), "Mostly recorded after the room recording stopped. Deleting it is not needed.");
eq("mostly outside before", words({ reason: "mostly_outside_the_room_recording", room_from_s: -600, room_to_s: 900 }), "Mostly recorded before the room recording started. Deleting it is not needed.");
for (const r of ["windows_disagree", "too_few_shared_windows", "no_first_guess", "no_line", "residual_too_large", "drift_implausible", "claps_off_the_line", "no_file_matches", "outside_the_lesson"])
  eq(`${r} -> did not match`, words({ reason: r }), "Did not match this lesson");
eq("overlaps", words({ reason: "overlaps_another_file" }), "Overlaps another file on this mic");
eq("too short", words({ reason: "track_too_short" }), "Too short to use");
eq("no neighbour", words({ reason: "no_lined_up_file_to_follow" }), "Could not be placed: no other file on this mic lined up");
eq("unknown reason", words({ reason: "something_new" }), "Left out");
eq("no reason", words({}), "Left out");
eq("deleted_at set", words({ reason: "copy_of_another_lesson", deleted_at: "2026-11-30T10:00:00Z" }), "Deleted");
eq("deleted_by_teacher", words({ reason: "deleted_by_teacher" }), "Deleted");
eq("forced", words({ ok: true, forced_by_teacher: true }), "Used, as you chose");
eq("mic name", one({ f: {} }).mic, "Mic 1");

const act = (f, ad = false) => { const x = one({ f }); return L.actionsFor(x, ad); };
eq("plain not-ok: delete and use", [act({ reason: "no_line" }).canDelete, act({ reason: "no_line" }).canUse], [true, true]);
eq("outside: no use, delete only quiet", [act({ reason: "outside_the_room_recording" }).canUse, act({ reason: "outside_the_room_recording" }).quietDelete], [false, true]);
eq("mostly outside: use offered, delete quiet", [act({ reason: "mostly_outside_the_room_recording" }).canUse, act({ reason: "mostly_outside_the_room_recording" }).quietDelete], [true, true]);
eq("too short and not_in_track: no use", [act({ reason: "track_too_short" }).canUse, act({ reason: "not_in_track" }).canUse], [false, false]);
eq("plain not-ok is not quiet", act({ reason: "no_line" }).quietDelete, false);
const used = act({ reason: "no_line", decision: "use" });
eq("already use: no use button, note shown", [used.canUse, used.canDelete, used.note], [false, true, "It goes into the report when the report is made again."]);
const rec = (f, made) => L.readLeftOutFiles({ recordings: [{ recording_id: "r1", report_made_at: made, files: [{ track: "mic1", file: "a.wav", ok: false, reason: "no_line", ...f }] }] })[0];
{ const r = rec({ decision: "use", decided_at: "2026-11-30T10:00:00Z" }, "2026-11-30T09:00:00Z"); const a = L.actionsFor(r.files[0], false, r.reportMadeAt);
  eq("use after the report: remake offered, note shown", [a.canRemake, a.note], [true, "It goes into the report when the report is made again."]); }
{ const r = rec({ decision: "use", decided_at: "2026-11-30T08:00:00Z" }, "2026-11-30T09:00:00Z"); const a = L.actionsFor(r.files[0], false, r.reportMadeAt);
  eq("use before the report (remade since): no remake, no note", [a.canRemake, a.note], [false, null]); }
{ const r = rec({ decision: "delete", decided_at: "2026-11-30T10:00:00Z" }, "2026-11-30T09:00:00Z"); eq("delete decision: no remake", L.actionsFor(r.files[0], false, r.reportMadeAt).canRemake, false); }
{ const r = rec({ decision: "use", decided_at: "2026-11-30T10:00:00Z" }, "2026-11-30T09:00:00Z"); eq("audio deleted: no remake", L.actionsFor(r.files[0], true, r.reportMadeAt).canRemake, false); }
eq("remake answers", [L.remakeText({ ok: true, replaced: true }).bad, L.remakeText({ ok: false, reason: "running" }).text, L.remakeText(null).bad],
  [false, "The lesson is being transcribed right now. Try again when that is done.", true]);
eq("remake refusals", [L.remakeText({ ok: false, reason: "not_allowed" }).text, L.remakeText({ ok: false, reason: "refused" }).bad],
  ["Only the lesson's teacher or an admin can do this.", true]);
eq("forced ok line: no use button", act({ ok: true, forced_by_teacher: true }).canUse, false);
eq("deleted: nothing", [act({ reason: "no_line", deleted_at: "2026-11-30T10:00:00Z" }).canDelete, act({ reason: "no_line", deleted_at: "x" }).canUse], [false, false]);
eq("audio already deleted: nothing", [act({ reason: "no_line" }, true).canDelete, act({ reason: "no_line" }, true).canUse], [false, false]);

eq("delete answer, shared kept", L.deleteResultText(7, [7]), "Deleted. 7 pieces removed; 1 shared piece kept.");
eq("delete answer, none kept", L.deleteResultText(1, []), "Deleted. 1 piece removed.");
eq("403", L.errorText(403), "Only the lesson's teacher or an admin can do this.");
eq("409", L.errorText(409, "already_deleted"), "That file is already deleted.");
eq("other", L.errorText(500), "Could not do that; try again.");

for (const bad of [null, undefined, 5, "x", [], {}, { recordings: "no" }, { recordings: [null, 3, { files: [] }, { recording_id: "r", files: "x" }, { recording_id: "r", files: [null, { track: 1 }, {}] }] }])
  eq(`bad input ${JSON.stringify(bad)} -> nothing`, L.readLeftOutFiles(bad), []);
eq("day and month", [L.dayAndMonth("2026-12-03"), L.dayAndMonth("nope"), L.dayAndMonth("2026-13-01")], ["3 Dec", null, null]);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
