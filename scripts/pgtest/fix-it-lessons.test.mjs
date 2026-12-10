// Admin > Fix it: src/lib/ops/lessonHealth.ts (owner, 8 Dec 2026: "a failed upload needs a reason and a
// solution on the app"). Each case is one of the failures of 5-8 Dec 2026, made up from what the reads show.
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { tmpdir } from "node:os";
import { transform } from "esbuild";

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, g, w) => { const a = JSON.stringify(g), b = JSON.stringify(w); ok(n, a === b, a === b ? "" : `got ${a}, want ${b}`); };
const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const src = readFileSync(resolve(repo, "src/lib/ops/lessonHealth.ts"), "utf8");
ok("imports nothing", !/^\s*import\s/m.test(src));
const out = join(mkdtempSync(join(tmpdir(), "fixit-")), "s.mjs");
writeFileSync(out, (await transform(src, { loader: "ts", format: "esm" })).code);
const H = await import(pathToFileURL(out).href);

const NOW = Date.parse("2026-12-08T00:00:00Z"); // 07:00 in Hanoi, 8 Dec
const ago = (min) => new Date(NOW - min * 60_000).toISOString();
const rec = (id, o = {}) => ({ id, className: "Venus", sessionDate: "2026-12-07", status: "complete", abandonReason: null,
  scheduledEnd: ago(600), endedAt: ago(595), completedAt: ago(590), audioDeletedAt: null, deletionRequestedAt: null, ...o });
const mon = (o = {}) => ({ holdUntil: null, running: false, hasReport: false, reportMicTracks: 0, micTracks: 0, importing: false, monitorOn: true, ...o });
const one = (r, { m = mon(), run, tracks, raws } = {}) => H.lessonHealth({
  recordings: [r], monitor: m ? { [r.id]: m } : {}, runs: run ? { [r.id]: run } : {}, tracks: tracks ? { [r.id]: tracks } : {}, raws: raws ? { [r.id]: raws } : {}, now: NOW });
const keys = (h) => h.issues.map((i) => [i.key.split(":")[1], i.level, i.action?.kind ?? null]);

console.log("=== words ===");
eq("day label", [H.dayLabel("2026-12-07"), H.dayLabel("2026-01-31"), H.dayLabel("x")], ["7 Dec", "31 Jan", "x"]);
eq("Hanoi clock: today without a date, another day with one", [H.hanoiWhen("2026-12-07T23:31:00Z", NOW), H.hanoiWhen("2026-12-07T16:31:00Z", NOW), H.hanoiWhen(null, NOW)], ["06:31", "7 Dec 23:31", ""]);
eq("spans", [H.span(52 * 60_000), H.span(3 * 3600_000), H.span(3 * 86400_000)], ["52 min", "3 h", "3 days"]);

console.log("=== reports ===");
{
  const h = one(rec("venus"), { run: { outcome: "refused", reason: "consent_missing", at: ago(300) } });
  eq("Venus 7 Dec: refused for consent -> act, Record consent", keys(h), [["refused", "act", "consent"]]);
  ok("it says why: children who joined after the class was switched on", /joined after the class was switched on/.test(h.issues[0].why));
  eq("the lesson is named", h.issues[0].lesson, "Venus, 7 Dec");
}
eq("refused for consent with the audio deleted: info, no button", keys(one(rec("v2", { audioDeletedAt: ago(10) }), { run: { outcome: "refused", reason: "consent_missing", at: ago(300) } })), [["refused", "info", null]]);
eq("refused, another teacher: Try again (after the Schedule is fixed)", keys(one(rec("o"), { run: { outcome: "refused", reason: "other_teacher", at: ago(60) } })), [["refused", "act", "retry_refused"]]);
eq("refused, no teacher: Try again", keys(one(rec("n"), { run: { outcome: "refused", reason: "no_teacher", at: ago(60) } })), [["refused", "act", "retry_refused"]]);
eq("refused, room track incomplete: info only", keys(one(rec("rt"), { run: { outcome: "refused", reason: "room_track_incomplete", at: ago(60) } })), [["refused", "info", null]]);
eq("refused, audio gone: info only", keys(one(rec("ag"), { run: { outcome: "refused", reason: "audio_gone", at: ago(60) } })), [["refused", "info", null]]);
eq("refused for an unknown reason: info naming it", one(rec("u"), { run: { outcome: "refused", reason: "weird_code", at: ago(60) } }).issues.map((i) => [i.level, /weird_code/.test(i.why)]), [["info", true]]);
eq("refused but a report exists (made later): nothing", keys(one(rec("rr"), { m: mon({ hasReport: true }), run: { outcome: "refused", reason: "consent_missing", at: ago(60) } })), []);
eq("a failed run: Try again", keys(one(rec("f"), { run: { outcome: "failed", reason: "groq_http_500", at: ago(60) } })), [["failed", "act", "retry_run"]]);
ok("a failed run names the server's reason", /groq_http_500/.test(one(rec("f"), { run: { outcome: "failed", reason: "groq_http_500", at: ago(60) } }).issues[0].why));
{
  const h = one(rec("mars", { className: "Mars" }), { run: { outcome: "failed", reason: "rerun_requested", at: ago(30) } });
  eq("Mars put back in the queue 30 min ago: working, not a problem", [h.issues.length, h.working.length], [0, 1]);
  eq("in the queue for 4 h: waiting on the server", keys(one(rec("mars"), { run: { outcome: "failed", reason: "rerun_requested", at: ago(240) } })), [["queued", "wait", null]]);
}
{
  const held = one(rec("h"), { m: mon({ holdUntil: "2026-12-08T04:30:00Z" }) });
  eq("held for Lark mics (90 minutes so far), nothing uploading: Start now", keys(held), [["held", "wait", "start_now"]]);
  ok("the hold's end is in Hanoi time", /11:30/.test(held.issues[0].title), held.issues[0].title);
  const until = (minHeld) => new Date(NOW - minHeld * 60_000 + 6 * 3600_000).toISOString();
  eq("held for 40 minutes (the transmitters are on their way): waiting, Start now still there", keys(one(rec("hy"), { m: mon({ holdUntil: until(40) }) })), [["held", "wait", "start_now"]]);
  eq("held for 2 hours and 5 minutes with nothing coming: needs a look", keys(one(rec("ho"), { m: mon({ holdUntil: until(125) }) })), [["held", "act", "start_now"]]);
  ok("it says the report starts by itself once the mics are in", /starts by itself about 10 minutes after the last mic is in/.test(held.issues[0].fix), held.issues[0].fix);
  const importing = one(rec("h2"), { m: mon({ holdUntil: "2026-12-08T04:30:00Z", importing: true }) });
  eq("held while mics upload: working", [importing.issues.length, importing.working.length], [0, 1]);
  const rawUp = one(rec("h3"), { m: mon({ holdUntil: "2026-12-08T04:30:00Z" }), raws: [{ id: "a", transmitter: 2, state: "uploading", error: null, updatedAt: ago(20) }] });
  eq("held while a whole-file upload runs (importing counts only old-way tracks): working, no Start now", [rawUp.issues.length, rawUp.working.length], [0, 1]);
  const rawFailed = one(rec("h4"), { m: mon({ holdUntil: "2026-12-08T04:30:00Z" }), raws: [{ id: "a", transmitter: 2, state: "failed", error: "boom", updatedAt: ago(20) }] });
  eq("held with only a failed mic: the mic's failure (Try again) and Start now", keys(rawFailed), [["raw2", "act", "lark_retry"], ["held", "wait", "start_now"]]);
}
{
  const h = one(rec("m"), { m: mon({ hasReport: true, reportMicTracks: 3, micTracks: 4 }), run: { outcome: "report_made", reason: null, at: ago(300) } });
  eq("report made with 3 of 4 mics: Make the report again", keys(h), [["mics", "act", "remake"]]);
  eq("its title", h.issues[0].title, "Report made with 3 of 4 mics");
  eq("report with every mic: nothing", keys(one(rec("m2"), { m: mon({ hasReport: true, reportMicTracks: 4, micTracks: 4 }) })), []);
  eq("report with fewer mics but the audio deleted: nothing to remake", keys(one(rec("m3", { audioDeletedAt: ago(5) }), { m: mon({ hasReport: true, reportMicTracks: 3, micTracks: 4 }) })), []);
}
eq("finished 2 h ago, no run, no report: the server missed it -> Start now", keys(one(rec("x", { completedAt: ago(120) }))), [["missed", "act", "start_now"]]);
eq("finished 10 min ago: working", one(rec("x", { completedAt: ago(10) })).working.length, 1);
eq("being made now: working", one(rec("x"), { m: mon({ running: true }) }).working.map((w) => w.text), ["The report is being made now."]);
eq("Sun Class 6 Dec: audio deleted, no report -> info", keys(one(rec("sun", { status: "deleted", audioDeletedAt: ago(200) }))), [["gone", "info", null]]);
eq("the monitor off for the class: no report problems", keys(one(rec("off", { completedAt: ago(500) }), { m: mon({ monitorOn: false }) })), []);
eq("no monitor state read: no report problems", keys(one(rec("nostate", { completedAt: ago(500) }), { m: null })), []);
eq("still recording or armed: skipped", [keys(one(rec("a", { status: "recording" }))), keys(one(rec("b", { status: "armed" })))], [[], []]);
eq("audio still uploading 45 min after the lesson: wait", keys(one(rec("up", { status: "uploading", endedAt: ago(45) }))), [["uploading", "wait", null]]);
eq("audio uploading 10 min after: nothing yet", keys(one(rec("up", { status: "uploading", endedAt: ago(10) }))), []);

console.log("=== Lark mics ===");
{
  const raws = [{ id: "r3", transmitter: 3, state: "failed", error: "HTTP 400: Someone else is adding transmitter 3 to this lesson", updatedAt: ago(400) }];
  const h = one(rec("mars"), { m: mon({ hasReport: true, reportMicTracks: 4, micTracks: 4 }), raws, tracks: [{ track: "mic3", importState: "importing", importUpdatedAt: ago(400) }] });
  eq("Mars mic 3 'someone else is adding': act, mic 3", h.issues.map((i) => [i.title, i.level, i.mic]), [["Mic 3 upload failed", "act", 3]]);
  ok("said in plain words", /its own account/.test(h.issues[0].why), h.issues[0].why);
  eq("button: Let the server finish it", [h.issues[0].action?.kind, h.issues[0].action?.label, h.issues[0].action?.uploadId], ["lark_hand_to_server", "Let the server finish it", "r3"]);
  eq("no track begun (nothing to hand over): Try again", keys(one(rec("mars"), { m: mon({ hasReport: true, reportMicTracks: 4, micTracks: 4 }), raws })), [["raw3", "act", "lark_retry"]]);
  const left = one(rec("mars"), { m: mon({ hasReport: true, reportMicTracks: 4, micTracks: 4 }), raws, tracks: [{ track: "mic3", importState: "complete", importUpdatedAt: ago(400) }] });
  eq("the same row once mic 3 is complete: tidy only, Close it", left.issues.map((i) => [i.key.split(":")[1], i.level, i.action?.kind, i.action?.label, i.action?.uploadId]), [["tidy3", "tidy", "lark_tidy", "Close it", "r3"]]);
  ok("it says the track is complete and the row was left failed", /track is complete, but its whole-file upload was left marked "failed"\./.test(left.issues[0].why), left.issues[0].why);
}
eq("'No such file' is a file that never arrived", [H.rawErrorWords("HTTP 404: No such file").kind, /never arrived/.test(H.rawErrorWords("HTTP 404: No such file").why)], ["missing_file", true]);
eq("a consent refusal from the server", /no recording consent/.test(H.rawErrorWords("2 child(ren) enrolled that day have no recording consent on record").why), true);
eq("an unknown error is quoted", /"boom"/.test(H.rawErrorWords("boom").why), true);
{
  const r = rec("venus", { completedAt: ago(5) });
  const up = (min) => one(r, { m: mon({ holdUntil: "2026-12-08T04:30:00Z", importing: true }), raws: [{ id: "a", transmitter: 2, state: "uploading", error: null, updatedAt: ago(min) }] });
  eq("Venus mic 2 uploading 1 h: not called stopped (the server sees files, not bytes)", keys(up(60)), []);
  eq("uploading 7 h (the app was closed): wait, mic 2", up(420).issues.map((i) => [i.level, i.mic, /HEC Classroom app was probably closed/.test(i.why)]), [["wait", 2, true]]);
  eq("files on the server for 2 h, no track: the server is slow", keys(one(r, { raws: [{ id: "a", transmitter: 1, state: "uploaded", error: null, updatedAt: ago(120) }] })), [["raw1", "wait", null]]);
  eq("a row marked done: nothing", keys(one(r, { raws: [{ id: "a", transmitter: 1, state: "done", error: null, updatedAt: ago(900) }] })), []);
  eq("an old-way track stuck half-added 1 h: wait", keys(one(r, { tracks: [{ track: "mic4", importState: "importing", importUpdatedAt: ago(60) }] })), [["track4", "wait", null]]);
  eq("not for a track that has a whole-file row (said once, by the row)", keys(one(r, { tracks: [{ track: "mic2", importState: "importing", importUpdatedAt: ago(500) }], raws: [{ id: "a", transmitter: 2, state: "uploading", error: null, updatedAt: ago(500) }] })).length, 1);
  eq("mic problems are said even when the monitor is off for the class", keys(one(r, { m: mon({ monitorOn: false }), raws: [{ id: "a", transmitter: 1, state: "failed", error: "boom", updatedAt: ago(30) }] })), [["raw1", "act", "lark_retry"]]);
  eq("nothing about mics once the audio is deleted", keys(one(rec("g", { audioDeletedAt: ago(5) }), { m: mon({ hasReport: true }), raws: [{ id: "a", transmitter: 1, state: "failed", error: "boom", updatedAt: ago(30) }] })), []);
}

console.log("=== Lark upload buttons ===");
{
  const r = rec("venus", { completedAt: ago(600) });
  const m = mon({ hasReport: true, reportMicTracks: 2, micTracks: 2 });
  // Venus 7 Dec 2026: rows 'uploaded' with "HTTP 404: No such file"; the server kept putting them back.
  const venus = one(r, { m, raws: [{ id: "v2", transmitter: 2, state: "uploaded", error: "HTTP 404: No such file", updatedAt: ago(30) }],
    tracks: [{ track: "mic2", importState: "importing", importUpdatedAt: ago(300) }] });
  eq("Venus mic 2, put back again and again with a missing file: act, Ask the laptop to send it again", venus.issues.map((i) => [i.key.split(":")[1], i.level, i.action?.kind, i.action?.uploadId]), [["raw2", "act", "lark_resend", "v2"]]);
  ok("it says to plug the transmitter in after pressing", /plug the transmitter into the classroom laptop/.test(venus.issues[0].fix), venus.issues[0].fix);
  const held = one(r, { m: mon({ holdUntil: "2026-12-08T04:30:00Z" }), raws: [{ id: "v2", transmitter: 2, state: "uploaded", error: "HTTP 404: No such file", updatedAt: ago(30) }] });
  eq("a held lesson with that mic: not 'being added' (it never arrives by itself)", keys(held), [["raw2", "act", "lark_resend"], ["held", "wait", "start_now"]]);
  eq("the same error while uploading again: the laptop is on it, nothing said", keys(one(r, { m, raws: [{ id: "v2", transmitter: 2, state: "uploading", error: "HTTP 404: No such file", updatedAt: ago(30) }] })), []);
  eq("files not all on the server, failed: send again", keys(one(r, { m, raws: [{ id: "p", transmitter: 1, state: "failed", error: "2 file(s) of transmitter 1 are not all on the server yet", updatedAt: ago(30) }] })), [["raw1", "act", "lark_resend"]]);
  eq("recording switched off: Try again (after switching it on)", [keys(one(r, { m, raws: [{ id: "s", transmitter: 1, state: "failed", error: "Recording is switched off for this class (or its consent is not current): nothing is added", updatedAt: ago(30) }] })), H.rawErrorWords("Recording is switched off for this class").kind], [[["raw1", "act", "lark_retry"]], "recording_off"]);
  eq("a consent refusal: Try again", keys(one(r, { m, raws: [{ id: "c", transmitter: 1, state: "failed", error: "1 child(ren) enrolled that day have no recording consent on record", updatedAt: ago(30) }] })), [["raw1", "act", "lark_retry"]]);
  eq("files of another lesson: no button", keys(one(r, { m, raws: [{ id: "w", transmitter: 1, state: "failed", error: "Transmitter 1 holds 12 min of audio; this lesson is 90 min: these files are not this lesson", updatedAt: ago(30) }] })), [["raw1", "act", null]]);

  // 8 Dec 2026 on the server: complete tracks whose rows were left open, files kept.
  const t = (n) => [{ track: `mic${n}`, importState: "complete", importUpdatedAt: ago(500) }];
  const tidy = (u, n = 2) => one(r, { m, raws: [{ id: "t", transmitter: n, updatedAt: ago(500), error: null, ...u }], tracks: t(n) }).issues;
  const big = tidy({ state: "uploading", filesKept: 4, bytesKept: 908_602_620 });
  eq("left uploading with 4 files: tidy, Delete leftover files, size said", big.map((i) => [i.level, i.title, i.action?.label]), [["tidy", "Mic 2: 4 leftover files (909 MB)", "Delete leftover files"]]);
  ok("the why: track complete, row left uploading, files still kept", /complete, but its whole-file upload was left marked "uploading" and its original files are still kept/.test(big[0].why), big[0].why);
  eq("done, but files still kept (a delete that failed): tidy", tidy({ state: "done", filesKept: 1, bytesKept: 2e9 }).map((i) => [i.title, /complete, but its original files/.test(i.why)]), [["Mic 2: 1 leftover file (2.0 GB)", true]]);
  eq("done, nothing kept: nothing", tidy({ state: "done", filesKept: 0 }), []);
  eq("left uploading, nothing kept: Close it", tidy({ state: "uploading", filesKept: 0 }).map((i) => i.action?.label), ["Close it"]);
  eq("tidy is offered even after the lesson's audio is deleted", one(rec("g", { audioDeletedAt: ago(5) }), { m, raws: [{ id: "t", transmitter: 3, state: "uploading", error: null, updatedAt: ago(500), filesKept: 2, bytesKept: 5e8 }], tracks: t(3) }).issues.map((i) => i.level), ["tidy"]);
  eq("sizes", [H.sizeWords(908_602_620), H.sizeWords(1.4e9), H.sizeWords(2e5), H.sizeWords(0)], ["909 MB", "1.4 GB", "1 MB", "0 MB"]);
}

console.log("=== order ===");
{
  const h = H.lessonHealth({
    recordings: [rec("old", { sessionDate: "2026-12-01", status: "deleted", audioDeletedAt: ago(9000) }), rec("new", { sessionDate: "2026-12-07", completedAt: ago(300) }), rec("mid", { sessionDate: "2026-12-05", status: "uploading", endedAt: ago(4000) }), rec("tidy", { sessionDate: "2026-12-04" })],
    monitor: { old: mon(), new: mon(), mid: mon(), tidy: mon({ hasReport: true, reportMicTracks: 1, micTracks: 1 }) }, runs: {},
    tracks: { tidy: [{ track: "mic1", importState: "complete", importUpdatedAt: ago(900) }] },
    raws: { tidy: [{ id: "x", transmitter: 1, state: "uploading", error: null, updatedAt: ago(900), filesKept: 1, bytesKept: 1e8 }] }, now: NOW,
  });
  eq("act first, then wait, then tidy, then info", h.issues.map((i) => [i.recordingId, i.level]), [["new", "act"], ["mid", "wait"], ["tidy", "tidy"], ["old", "info"]]);
}

console.log("=== what a press answered ===");
eq("start now ok", H.actionResultWords("start_now", { ok: true }).ok, true);
ok("remake ok says the old report is deleted", /old report is deleted/.test(H.actionResultWords("remake", { ok: true, replaced: true }).text));
eq("still missing consent says how many", H.actionResultWords("consent", { ok: false, reason: "consent_missing", missing: 2 }).text, "2 children still have no consent, so the report cannot start yet.");
eq("one child", H.actionResultWords("consent", { ok: false, reason: "consent_missing", missing: 1 }).text, "1 child still has no consent, so the report cannot start yet.");
ok("running", /working on this lesson right now/.test(H.actionResultWords("start_now", { ok: false, reason: "running" }).text));
ok("no answer", H.actionResultWords("start_now", null).ok === false);
ok("an unknown reason is named", /zzz/.test(H.actionResultWords("start_now", { ok: false, reason: "zzz" }).text));
ok("send again ok: plug transmitter 2 in", /plug transmitter 2 into the classroom laptop/.test(H.actionResultWords("lark_resend", { ok: true }, 2).text));
ok("send again while it uploads: names the transmitter", /plug transmitter 3 in/.test(H.actionResultWords("lark_resend", { ok: false, reason: "already_waiting" }, 3).text));
eq("mic try again, consent missing: recording consent, not the report's", H.actionResultWords("lark_retry", { ok: false, reason: "consent_missing", missing: 1 }).text, "1 child has no recording consent for this class. Record it under Record & transcripts, then try again.");
eq("mic try again, one file missing", H.actionResultWords("lark_retry", { ok: false, reason: "files_missing", missing: 1 }).text, "1 file is not fully on the server, so the server cannot make the track. The laptop has to send it again.");
ok("tidy on an unfinished track: nothing deleted", /Nothing was deleted/.test(H.actionResultWords("lark_tidy", { ok: false, reason: "track_not_complete" }).text));
ok("the report's consent words are unchanged", /still have no consent, so the report/.test(H.actionResultWords("consent", { ok: false, reason: "consent_missing", missing: 2 }).text));

ok("hand to server ok", /lesson server has this mic now/.test(H.actionResultWords("lark_hand_to_server", { ok: true }).text));
ok("hand to server, laptop busy: its own words", /added to this mic in the last 30 minutes/.test(H.actionResultWords("lark_hand_to_server", { ok: false, reason: "busy" }).text));
ok("hand to server, no check-in", /has not checked in during the last day/.test(H.actionResultWords("lark_hand_to_server", { ok: false, reason: "no_server" }).text));

console.log("=== the lesson server ===");
{
  const c = (o) => ({ lastSeen: ago(3), state: "idle", version: "abcdef1234 2026-12-08T01:02:00Z", startedAt: ago(600), detail: {}, ...o });
  eq("never checked in: not known yet", H.serverHealth(null, NOW).level, "info");
  eq("idle 3 min ago: running, waiting", [H.serverHealth(c({}), NOW).level, H.serverHealth(c({}), NOW).title], ["ok", "Lesson server: running, waiting for work"]);
  eq("idle 25 min ago: not running, reboot", [H.serverHealth(c({ lastSeen: ago(25) }), NOW).level, /Reboot/.test(H.serverHealth(c({ lastSeen: ago(25) }), NOW).fix)], ["act", true]);
  eq("working on a lesson for 2 h: running", H.serverHealth(c({ lastSeen: ago(120), state: "working", detail: { doing: "lesson" } }), NOW).title, "Lesson server: running, working on a lesson");
  eq("making Lark tracks", H.serverHealth(c({ state: "working", detail: { doing: "lark" } }), NOW).title, "Lesson server: running, making Lark mic tracks");
  eq("working, silent for 5 h: not running", H.serverHealth(c({ lastSeen: ago(300), state: "working" }), NOW).level, "act");
  ok("stopped by the kill switch: said so", /kill switch/.test(H.serverHealth(c({ state: "stopping" }), NOW).why));
  eq("its code in words", [H.versionWords("abcdef1234 2026-12-07T16:31:00Z", NOW), H.versionWords("abcdef1234", NOW), H.versionWords(null, NOW)], ["the version from 7 Dec 23:31", "an older version", "unknown"]); // the owner reads it: no commit numbers (8 Dec)
}

console.log("=== the history of presses ===");
{
  const names = { venus: "Venus, 7 Dec" };
  const w = (row) => H.fixLogWords({ at: ago(30), recordingId: "venus", mic: null, ok: true, detail: {}, ...row }, names, NOW);
  eq("deleted files", w({ action: "lark_tidy_files", mic: 2, ok: true, detail: { deleted: 4, of: 4 } }), { when: "06:30 · Venus, 7 Dec, mic 2", what: "Delete leftover files", ok: true, result: "4 of 4 files deleted" });
  eq("a tidy that answered files", w({ action: "lark_tidy", detail: { paths: ["a", "b"], bytes: 9e8 } }).result, "Closed; 2 files (900 MB) to delete");
  eq("a refused send again says why", w({ action: "lark_resend", ok: false, mic: 3, detail: { reason: "busy" } }).result, "The server is working on this mic right now. Check again in an hour.");
  eq("a lesson no longer on the page", w({ action: "start_now", recordingId: "gone" }).when, "06:30 · An older lesson");
  eq("an older button: done", [w({ action: "retry_refused" }).what, w({ action: "retry_refused" }).result], ["Try again (refused report)", "Done"]);
  eq("an unknown action is shown as it is", w({ action: "zzz", ok: false, detail: { reason: "nope" } }), { when: "06:30 · Venus, 7 Dec", what: "zzz", ok: false, result: "nope" });
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
