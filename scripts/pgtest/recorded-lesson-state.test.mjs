// src/lib/recordedLessonState.ts: what a teacher is told about a recorded lesson.
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { tmpdir } from "node:os";
import { transform } from "esbuild";

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, g, w) => { const a = JSON.stringify(g), b = JSON.stringify(w); ok(n, a === b, a === b ? "" : `got ${a}, want ${b}`); };
const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const src = readFileSync(resolve(repo, "src/lib/recordedLessonState.ts"), "utf8");
ok("imports nothing", !/^\s*import\s/m.test(src));
const out = join(mkdtempSync(join(tmpdir(), "rls-")), "s.mjs");
writeFileSync(out, (await transform(src, { loader: "ts", format: "esm" })).code);
const { recordedLessonState: S, canAddLarkMics: LARK, hanoiClock, startNowMessage, withoutEmptyFailedAttempts: HIDE } = await import(pathToFileURL(out).href);

const base = { status: "complete", audioDeleted: false, hasReport: false, run: null, recordedS: 3000, lessonS: 3600 };
eq("complete, no report: queued", [S(base).key, S(base).tone, S(base).canPaste], ["queued", "wait", true]);
eq("a report: ready, nothing to paste", [S({ ...base, hasReport: true }).key, S({ ...base, hasReport: true }).canPaste], ["ready", false]);
ok("a report with the audio gone says so", /deleted from the server\./.test(S({ ...base, hasReport: true, audioDeleted: true }).text));
// 30 Nov 2026: audio that was saved is transcribed even when the recording was stopped late or never finished.
const late = { ...base, status: "abandoned", abandonReason: "stopped after the lesson window", recordedS: 94 * 60, lessonS: 5400 };
eq("stopped after the window with audio saved: queued, not failed", [S(late).key, S(late).tone, S(late).canPaste], ["queued", "wait", true]);
ok("it says the audio is kept and transcribed", /audio is kept and is transcribed/.test(S(late).text));
eq("stopped late and the report is made: ready", S({ ...late, hasReport: true }).key, "ready");
ok("a late stop holding the lesson says so, the minutes saved, transcription and mics", /stopped after the lesson window; 94 of 90 min were saved.*transcribed, and Lark mics can still be added/.test(S(late).text), S(late).text);
ok("a late stop is never called failed", !/failed/.test(S(late).text));
eq("partial late stop (23 of 90 min): Lark mics offered", LARK({ ...late, recordedS: 23 * 60 }), true);
eq("failed primary recording (0 min / never finished / no chunks): Lark mics still offered as backup",
  [LARK({ ...late, recordedS: 0 }), LARK({ ...late, abandonReason: "never finished", recordedS: 0 }), LARK({ ...late, abandonReason: "no chunks", recordedS: null })],
  [true, true, true]);
eq("late stop with the audio deleted: no mics", LARK({ ...late, audioDeleted: true }), false);
eq("abandoned for switch_off / session_canceled / deletion requested: no mics", ["switch_off", "session_canceled", "deletion requested"].map((r) => LARK({ ...late, abandonReason: r })), [false, false, false]);
eq("complete with audio kept: mics; complete with audio deleted: none; still uploading: none", [LARK(base), LARK({ ...base, audioDeleted: true }), LARK({ ...base, status: "uploading" })], [true, false, false]);
eq("withdrawn on purpose (switch off): still failed", S({ ...late, abandonReason: "switch_off" }).key, "failed");
eq("cancelled lesson: still failed", S({ ...late, abandonReason: "session_canceled" }).key, "failed");
eq("abandoned with no audio saved: failed, paste offered", [S({ ...base, status: "abandoned", abandonReason: "no chunks", recordedS: 0 }).key, S({ ...base, status: "abandoned", recordedS: 0 }).canPaste], ["failed", true]);
eq("abandoned, audio length unknown: failed (never claim more than known)", S({ ...base, status: "abandoned", recordedS: null }).key, "failed");
ok("abandoned with audio deleted is failed and says how much was saved", /50 min were saved/.test(S({ ...base, status: "abandoned", audioDeleted: true }).text));
eq("uploading is not a failure", S({ ...base, status: "uploading" }).tone, "wait");
eq("complete with no audio saved is a failure", S({ ...base, recordedS: 0 }).key, "failed");
eq("a third of the lesson recorded: queued but flagged", [S({ ...base, recordedS: 1200 }).key, S({ ...base, recordedS: 1200 }).tone], ["queued", "bad"]);
ok("the flag says how much", /Only 20 of 60 minutes/.test(S({ ...base, recordedS: 1200 }).text));
eq("audio deleted and no report: gone, paste offered", [S({ ...base, audioDeleted: true }).key, S({ ...base, audioDeleted: true }).canPaste], ["gone", true]);
eq("refused by the laptop (admin sees it)", S({ ...base, run: { outcome: "refused", reason: "audio_gone" } }).key, "refused");
eq("a failed run: retry", S({ ...base, run: { outcome: "failed", reason: "oom" } }).key, "retry");
eq("chunks unreadable: no invented amount", /Only/.test(S({ ...base, recordedS: null }).text), false);
// 30 Nov 2026: the monitor runs on the school's server within minutes, not at night on a laptop; the teacher holds a
// lesson for its Lark mics and starts it (lesson_monitor_recording_states / _start_now, 20261130190000).
ok("no laptop and no tonight anywhere in the wording", !/laptop|tonight/i.test(src.replace(/^\s*(\/\/|\*|\/\*\*).*$/gm, "")));
ok("queued says it starts within a few minutes", /In the queue: transcription starts within a few minutes./.test(S(base).text), S(base).text);
eq("without the monitor's states: no start button (the migration may not be pasted)", S(base).action, null);
const M = { holdUntil: null, running: false, importing: false, micTracks: 0, reportMicTracks: 0, monitorOn: true };
eq("with them: Transcribe now", [S({ ...base, monitor: M }).key, S({ ...base, monitor: M }).action], ["queued", "now"]);
const held = { ...base, monitor: { ...M, holdUntil: "2026-11-30T09:40:00Z" } };
eq("held: waiting for the mics, Done button, no paste", [S(held).key, S(held).tone, S(held).action, S(held).canPaste], ["held", "wait", "done", false]);
ok("held says Waiting for your Lark mics and when it starts by itself (Hanoi time)", /^Waiting for your Lark mics. It starts by itself about 10 minutes after the last transmitter is in, or at 16:40 if none comes. No mics for this lesson\? Press "Done, transcribe now"./.test(S(held).text), S(held).text);
ok("held while an import runs says so", /^Adding your Lark mics now./.test(S({ ...held, monitor: { ...held.monitor, importing: true } }).text));
ok("a late stop that is held keeps its note", /stopped after the lesson window/.test(S({ ...late, monitor: held.monitor }).text));
const running = { ...base, monitor: { ...M, running: true } };
eq("running: Transcribing now, no button, no paste", [S(running).key, S(running).text, S(running).action, S(running).canPaste], ["running", "Transcribing now.", null, false]);
ok("running while held: the mics are not in this one", /not in this transcript: when it is ready, it is transcribed again with them by itself/.test(S({ ...base, monitor: { ...M, running: true, holdUntil: "2026-11-30T09:40:00Z" } }).text));
eq("running beats a failed run an admin sees", S({ ...running, run: { outcome: "failed", reason: "oom" } }).key, "running");
const off = { ...base, monitor: { ...M, monitorOn: false } };
eq("monitor off for the class: said plainly, paste offered", [S(off).key, S(off).tone, S(off).canPaste, S(off).action], ["off", "bad", true, null]);
eq("a teacher-requested rerun reads as queued again (admin)", [S({ ...base, monitor: M, run: { outcome: "failed", reason: "rerun_requested" } }).key, /transcribed again: it starts within a few minutes/.test(S({ ...base, run: { outcome: "failed", reason: "rerun_requested" } }).text)], ["queued", true]);
eq("a failed run offers Transcribe now (with the states)", [S({ ...base, monitor: M, run: { outcome: "failed", reason: "oom" } }).action, S({ ...base, run: { outcome: "failed", reason: "oom" } }).action], ["now", null]);
const rep = { ...base, hasReport: true };
eq("a report, no mics added, not held: no button", S({ ...rep, monitor: M }).action, null);
eq("a report and held: Transcribe again with the mics", [S({ ...rep, monitor: held.monitor }).key, S({ ...rep, monitor: held.monitor }).action], ["ready", "again"]);
ok("…which says the audio is kept until then", /transcribed again by itself about 10 minutes after the last transmitter is in. To start it yourself, press "Transcribe again with the mics". The audio is kept for that until 16:40./.test(S({ ...rep, monitor: held.monitor }).text), S({ ...rep, monitor: held.monitor }).text);
eq("a report made before 2 mics were added: again, and says how many", [S({ ...rep, monitor: { ...M, micTracks: 2 } }).action, /2 Lark mics were added after it was transcribed/.test(S({ ...rep, monitor: { ...M, micTracks: 2 } }).text)], ["again", true]);
eq("a report that used every mic: no button", S({ ...rep, monitor: { ...M, micTracks: 4, reportMicTracks: 4 } }).action, null);
eq("a report, audio deleted: never again", S({ ...rep, audioDeleted: true, monitor: { ...M, micTracks: 2 } }).action, null);
eq("a report while the monitor is switched off: no button", S({ ...rep, monitor: { ...held.monitor, monitorOn: false } }).action, null);
eq("a report of a recording that cannot take mics (uploading): no button", S({ ...rep, status: "uploading", monitor: held.monitor }).action, null);
eq("Hanoi clock", [hanoiClock("2026-11-30T17:05:00Z"), hanoiClock(null), hanoiClock("nope")], ["00:05", "", ""]);
eq("start now answers in words", [startNowMessage({ ok: true, replaced: false }), startNowMessage({ ok: false, reason: "has_report" }), startNowMessage({ ok: false, reason: "running" })?.slice(0, 30), startNowMessage(null)?.slice(0, 20)],
  ["Transcription starts within a few minutes.", null, "It is being transcribed now. W", "Something went wrong"]);
ok("every refusal has its own sentence", ["audio_gone", "class_off", "not_readable", "refused"].every((r) => startNowMessage({ ok: false, reason: r }) !== startNowMessage({ ok: false, reason: "x" })));
// 8 Dec 2026 (SKY 1): an empty failed attempt beside the lesson's real recording is not listed.
{
  const rows = [
    { id: "good", session_id: "sky1", status: "complete", recordedS: 83 * 60 },
    { id: "empty", session_id: "sky1", status: "abandoned", recordedS: 0 },
    { id: "alone", session_id: "mars", status: "abandoned", recordedS: 0 },
    { id: "some", session_id: "sky1", status: "abandoned", recordedS: 120 },
  ];
  eq("an empty failed attempt is hidden only when the lesson has a good recording; one with audio stays", HIDE(rows).map((r) => r.id), ["good", "alone", "some"]);
}
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
