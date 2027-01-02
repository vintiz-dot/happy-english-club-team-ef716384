// The recorder screens, rendered (C2 review 3, C3-a and R3-M3): the .tsx
// recording bar and "not recorded" notice rendered to HTML with react-dom/server,
// and the session that keeps the engine alive above the router (navigating away
// while recording must neither stop the recording nor leave a microphone open).
// Node only; no browser, no audio.
//
//   node scripts/recorder/screens.test.mjs
import { build } from "esbuild";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import { repo } from "./load-recorder.mjs";

const entry = `
import { createElement } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { RecordingBar, NotRecordedNotice } from "@/components/recorder/RecordingBar";
export { createElement, flushSync, createRoot, RecordingBar };
export * as S from "@/components/recorder/session";
export * as D from "@/components/recorder/data";
export * as G from "@/components/recorder/signOutGuard";
export * as U from "@/lib/recorderUi";
export * as ER from "@/lib/recorder/errors";
import { RecorderHeader } from "@/components/recorder/RecorderHeader";
export const header = (p) => renderToStaticMarkup(createElement(RecorderHeader, { onMicrophones: () => {}, onToggleAdmin: () => {}, ...p }));
export const bar = (p) => renderToStaticMarkup(createElement(RecordingBar, { elapsed: "01:00", className: "Starters 1", startingLong: false, onStop: () => {}, ...p }));
export const notice = (body) => renderToStaticMarkup(createElement(NotRecordedNotice, { body }));
`;
const out = await build({
  stdin: { contents: entry, resolveDir: repo, loader: "jsx" },
  bundle: true, format: "esm", platform: "node", write: false, logLevel: "silent", jsx: "automatic",
  alias: { "@": resolve(repo, "src") }, packages: "external",
});
// Written at the repo root (never into node_modules, a shared install) so react resolves; removed at once.
const file = resolve(repo, `.screens-test.${process.pid}.mjs`);
writeFileSync(file, out.outputFiles[0].text);
let M;
try { M = await import(pathToFileURL(file).href); } finally { (await import("node:fs")).unlinkSync(file); }
const { S, G, U, ER, header, bar, notice } = M;


let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };

console.log("=== the recording bar, rendered ===");
const stop = (h) => />\s*Stop\s*</.test(h.replace(/<svg[\s\S]*?<\/svg>/g, ""));
const redDot = (h) => h.includes("data-red-dot");
for (const st of ["starting", "recording"]) ok(`${st}: starts folded (no Stop covering the page until opened)`, !stop(bar({ state: st })));
ok("stalled: opens by itself with Stop", stop(bar({ state: "stalled" })));
ok("recording: the red dot", redDot(bar({ state: "recording" })));
ok("starting: NO red dot", !redDot(bar({ state: "starting" })) && /Starting/.test(bar({ state: "starting" })));
// 8 Dec 2026 (laptop first): waiting for the server is said calmly - the audio is being kept here and sent later.
ok("starting over 5 s: says it records on this laptop, calmly (not an alert)", /Recording on this laptop/.test(bar({ state: "starting", startingLong: true })) && !/role="alert"/.test(bar({ state: "starting", startingLong: true })));
const st = bar({ state: "stalled" });
ok("stalled: NOT RECORDING, no red dot, an alert", /NOT RECORDING/.test(st) && !redDot(st) && /role="alert"/.test(st));
ok("stalled with both microphones gone: says so", /both microphones are gone/.test(bar({ state: "stalled", bothMicsGone: true })));
console.log("=== the error screen ===");
const n = notice("NOT RECORDED: switched off. The 12 s captured have been DELETED");
ok("error: 'This lesson is not being recorded' with the engine's words", /This lesson is not being recorded/.test(n) && /DELETED/.test(n) && /role="alert"/.test(n));

console.log("=== the floating bar on other pages (pure model) ===");
const m = S.floatingBarModel;
ok("recording, no screen attached: shown, red dot, Stop", (() => { const x = m("recording", "Starters 1", false); return x.show && x.redDot && x.stop && /Starters 1/.test(x.text); })());
ok("stalled: NOT RECORDING, Stop, alert, no red dot", (() => { const x = m("stalled", "", false); return x.show && x.stop && x.alert && !x.redDot && /NOT RECORDING/.test(x.text); })());
// 23 Nov 2026: a reload during the lesson resumes it, and every page says so.
ok("reloaded, resuming: an alert that says RESUMING and to click, with Stop", (() => { const x = m("stalled", "Mars", false, { resume: { status: "resuming" } }); return x.show && x.alert && x.stop && !x.redDot && /RESUMING THE RECORDING/.test(x.text) && /click anywhere/i.test(x.text); })());
ok("resumed: recording, red dot, and the gap said", (() => { const x = m("recording", "Mars", false, { resume: { status: "resumed", gapSec: 14 } }); return x.redDot && x.text.includes("RESUMED after the page reloaded (14 s"); })());
ok("could not resume: an alert while saving", (() => { const x = m("uploading", "", false, { resume: { status: "not_resumed", reason: "the lesson ended" } }); return x.show && x.alert && x.text.includes("could NOT go on (the lesson ended)"); })());
ok("the resumed note goes after a minute", S.resumeView({ status: "resumed", gapSec: 3, at: 0 }, S.RESUMED_SHOW_MS + 1) === null && S.resumeView({ status: "resuming", at: 0 }, 1e9).status === "resuming");
ok("starting: Stop, no red dot", (() => { const x = m("starting", "", false); return x.show && x.stop && !x.redDot; })());
ok("uploading: shown (keep the tab open), no Stop needed", (() => { const x = m("uploading", "", false); return x.show && !x.stop; })());
ok("the recorder screen is showing it: not drawn twice", !m("recording", "", true).show);
ok("idle / complete: nothing", !m("complete", "", false).show && !m("idle", "", false).show);

console.log("=== navigating away while recording (C3-a) ===");
function fakeRec(state) {
  const l = new Map();
  const r = {
    state, disposed: 0, stopped: 0, signedOut: 0,
    on(k, fn) { (l.get(k) ?? l.set(k, new Set()).get(k)).add(fn); return () => l.get(k)?.delete(fn); },
    emit(s) { r.state = s; for (const fn of l.get("state") ?? []) fn({ state: s, recordingId: "r" }); },
    async dispose() { r.disposed++; }, async stop() { r.stopped++; r.emit("uploading"); },
    async heldAudio() { return []; }, async signOut() { r.signedOut++; return { unsentRecordings: 0, unsentBytes: 0 }; },
  };
  return r;
}
{
  const r = fakeRec("recording");
  S.adopt("teacher-a", r); S.attachScreen();
  S.detachScreen();                                     // the teacher clicks "Attendance": the recorder page unmounts
  ok("leaving the page while recording does NOT dispose the engine (the recording goes on)", r.disposed === 0 && S.sessionState()?.state === "recording");
  ok("the same teacher coming back gets the same engine", S.sessionFor("teacher-a") === r);
  S.attachScreen(); S.detachScreen();
  r.emit("stalled");
  ok("the session follows the engine's state while no screen is there", S.sessionState()?.state === "stalled");
  r.emit("uploading"); r.emit("complete");
  ok("once finished and with no screen attached, the engine is disposed (microphones released)", r.disposed === 1 && S.sessionState() === null);
}
{
  const r = fakeRec("ready");
  S.adopt("teacher-a", r); S.attachScreen(); S.detachScreen();
  ok("an idle engine with no screen is disposed at once", r.disposed === 1 && S.sessionState() === null);
}
{
  const a = fakeRec("ready"); S.adopt("teacher-a", a); S.attachScreen();
  const got = S.sessionFor("teacher-b");
  await new Promise((r) => setTimeout(r, 0));
  ok("another teacher signing in never gets the first one's engine (it is ended)", got === null && a.disposed === 1);
}

console.log("=== R4-2: Ready for today is the session's, not the page's ===");
const mem = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), key: (i) => [...m.keys()][i] ?? null, get length() { return m.size; }, m }; };
const store = mem();
S.setStorageForTests(store);
const flush = async () => { for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 0)); };
const H = (hm) => Date.parse(`2026-11-13T${hm}:00+07:00`);     // Hanoi wall clock
const DATE = "2026-11-13";
const L = (id, start, end, classId = "c-" + id) => ({ sessionId: id, classId, className: "Class " + id, date: DATE, startTime: start + ":00", endTime: end + ":00", status: "scheduled" });
function armRec(state = "ready") {
  const r = fakeRec(state);
  r.arms = []; r.prepares = 0; r.recovers = 0; r.armFail = null; r.durable = true; r.contextRunning = true; r.devStatus = "ok";
  r.arm = async (entry, opts) => { r.arms.push({ entry, opts }); if (r.armFail) throw r.armFail; r.emit("armed"); return {}; };
  r.prepare = async () => { r.prepares++; if (r.state === "idle") r.emit("ready"); return { contextRunning: r.contextRunning, devices: { status: r.devStatus }, offsetMs: 0 }; };
  r.recover = async () => { r.recovers++; return []; };
  const up = new Set();
  const on = r.on;
  r.on = (k, fn) => { if (k === "upload") { up.add(fn); return () => up.delete(fn); } return on(k, fn); };
  r.emitUpload = (pending) => { for (const fn of up) fn({ pending }); };
  return r;
}
let T = H("09:00");
const day = (lessons, sw = {}) => ({ lessons: async () => lessons, window: async () => ({ preRoll: 5, grace: 10, armWindow: 20 }), switchOn: async (c) => sw[c] ?? true, now: () => T, timer: false });
const model = () => { const st = S.sessionState(); return st ? S.floatingBarModel(st.state, "", st.attached > 0, S.barExtra()) : null; };
await S.endSession();
{
  // Leave before arming: Ready at 09:00 on the recorder page, then Attendance; the lesson is at 10:00.
  T = H("09:00");
  const r = armRec(); S.adopt("t-a", r); S.attachScreen();
  S.pressReady("t-a", DATE); S.setPrepared({ contextRunning: true, devicesOk: true });
  S.startDay(day([L("s1", "10:00", "11:00")])); await flush();
  S.detachScreen(); await flush();
  ok("R4-2 leave before arming: the session is KEPT (not disposed) while a lesson waits", r.disposed === 0 && S.sessionState()?.userId === "t-a");
  const m1 = model();
  ok("R4-2 leave before arming: the bar says Ready for today and when it starts", !!m1?.show && /Ready for today/.test(m1.text) && /09:55/.test(m1.text), m1?.text);
  T = H("09:39"); await S.armTick(); await flush();
  ok("R4-2: not armed before the arm window (09:40)", r.arms.length === 0);
  T = H("09:40"); await S.armTick(); await flush();
  ok("R4-2: armed at 09:40 with no recorder page open", r.arms.length === 1 && r.arms[0].entry.sessionId === "s1" && r.state === "armed");
  const m2 = model();
  ok("R4-2: the bar says armed, starts at 09:55", !!m2?.show && /Armed/.test(m2.text) && /starts at 09:55/.test(m2.text), m2?.text);
  r.emit("starting"); r.emit("recording");
  ok("R4-2: then the recording state, with Stop and the red dot", (() => { const x = model(); return !!x?.show && x.redDot && x.stop && /Recording/.test(x.text); })());
  T = H("09:41"); await S.armTick(); await flush();
  ok("R4-2: armed once (a later pass does not arm the same lesson again)", r.arms.length === 1);
  ok("R4-2: Ready and what was armed are kept for the day on this device", (() => { const x = S.readyFor("t-a", DATE); return !!x && x.armed.includes("s1") && x.capturing === "s1"; })(), JSON.stringify(S.readyFor("t-a", DATE)));
  r.emit("uploading"); r.emit("complete"); await flush();
  ok("R4-2: after the last lesson of the day, finished and idle: the session ends", r.disposed === 1 && S.sessionState() === null);
}
{
  // Back-to-back: 10:00-11:00 then 11:00-12:00, the teacher on another page throughout.
  store.m.clear(); T = H("09:00");
  const r = armRec(); S.adopt("t-a", r);
  S.pressReady("t-a", DATE); S.setPrepared({ contextRunning: true, devicesOk: true });
  S.startDay(day([L("s1", "10:00", "11:00"), L("s2", "11:00", "12:00")])); await flush();
  T = H("09:45"); await S.armTick(); await flush();
  ok("R4-2 back-to-back: the first lesson stops at the second's start", r.arms.length === 1 && r.arms[0].opts.stopAt === U.lessonTimes(L("s2", "11:00", "12:00")).start, JSON.stringify(r.arms.map((a) => a.opts)));
  r.emit("starting"); r.emit("recording");
  T = H("10:56"); await S.armTick(); await flush();
  ok("R4-2 back-to-back: the second is not armed while the first is capturing", r.arms.length === 1);
  T = H("11:00"); r.emit("stopping"); r.emit("uploading"); await flush(); await S.armTick(); await flush();
  ok("R4-2 back-to-back: the second is armed as soon as the first stops (while it uploads)", r.arms.length === 2 && r.arms[1].entry.sessionId === "s2" && r.arms[1].opts.stopAt === undefined, JSON.stringify(r.arms.map((a) => a.entry.sessionId)));
  await S.endSession();
}
{
  // Reload between them: the module state is gone, localStorage is not.
  store.m.clear(); T = H("09:00");
  const r1 = armRec(); S.adopt("t-a", r1);
  S.pressReady("t-a", DATE); S.setPrepared({ contextRunning: true, devicesOk: true });
  const lessons = [L("s1", "10:00", "11:00"), L("s2", "11:30", "12:30")];
  S.startDay(day(lessons)); await flush(); T = H("09:45"); await S.armTick(); await flush();
  ok("R4-2 (setup): the first lesson armed", r1.arms.length === 1);
  r1.emit("starting"); r1.emit("recording"); T = H("11:05"); r1.emit("stopping"); r1.emit("uploading"); r1.emit("complete"); await flush();
  await S.endSession();                                     // the tab reloads (the engine and the module state go)
  const r2 = armRec("idle"); let made = 0;
  await S.boot({ userId: "t-a", createRecorder: async () => { made++; return r2; }, day: day(lessons) }); await flush();
  ok("R4-2 reload: on any page the engine is brought back (Ready was pressed today)", made === 1 && r2.prepares >= 1 && r2.recovers === 1 && S.sessionState()?.userId === "t-a");
  ok("R4-2 reload: the lesson already recorded is NOT armed again", !r2.arms.some((a) => a.entry.sessionId === "s1"));
  ok("R4-2 reload: the bar says the next lesson", /Class s2/.test(model()?.text ?? "") && /11:25/.test(model()?.text ?? ""), model()?.text);
  T = H("11:10"); await S.armTick(); await flush();
  ok("R4-2 reload: the next lesson arms by itself", r2.arms.length === 1 && r2.arms[0].entry.sessionId === "s2");
  await S.endSession();
}
{
  // Reload DURING a lesson: the rest of that lesson is armed again; a lesson the teacher Stopped is not.
  store.m.clear(); T = H("09:00");
  const r1 = armRec(); S.adopt("t-a", r1);
  S.pressReady("t-a", DATE); S.setPrepared({ contextRunning: true, devicesOk: true });
  const lessons = [L("s1", "10:00", "11:00")];
  S.startDay(day(lessons)); await flush(); T = H("09:45"); await S.armTick(); await flush();
  ok("R4-2 (setup): the first lesson armed", r1.arms.length === 1);
  r1.emit("starting"); r1.emit("recording");
  await S.endSession();                                     // the tab dies mid-lesson
  T = H("10:20");
  const r2 = armRec("idle");
  await S.boot({ userId: "t-a", createRecorder: async () => r2, day: day(lessons) }); await flush();
  ok("R4-2 reload while capturing: the rest of the lesson is armed again", r2.arms.length === 1 && r2.arms[0].entry.sessionId === "s1");
  ok("R4-2 reload while capturing: the bar says the page was reloaded while saving", S.floatingBarModel("uploading", "", false, S.barExtra()).text.includes("reloaded"), JSON.stringify([S.barExtra(), S.sessionState()]));
  r2.emit("starting"); r2.emit("recording"); r2.emit("stopping"); r2.emit("uploading"); r2.emit("complete"); await flush(); await S.endSession();
  const r3 = armRec("idle");
  T = H("10:40");
  await S.boot({ userId: "t-a", createRecorder: async () => r3, day: day(lessons) }); await flush();
  ok("R4-2: a lesson stopped (not interrupted) stays done after a reload", r3.arms.length === 0);
  await S.endSession();
}
{
  // 30 Nov 2026 (Mars): armed, the microphones never opened, then the page reloaded. The engine keeps the armed
  // row (recover) and says which lessons it holds armed; the arming rule takes that lesson up again instead of
  // skipping it as "armed today" and disposing the engine with the lesson left armed on the server.
  store.m.clear(); T = H("09:00");
  const r1 = armRec(); S.adopt("t-a", r1);
  S.pressReady("t-a", DATE); S.setPrepared({ contextRunning: true, devicesOk: true });
  const lessons = [L("s1", "10:00", "11:00")];
  S.startDay(day(lessons)); await flush(); T = H("09:45"); await S.armTick(); await flush();
  ok("Mars (setup): the lesson armed", r1.arms.length === 1 && S.readyFor("t-a", DATE)?.armed.includes("s1"));
  await S.endSession();                                     // the page reloads while armed: nothing was captured
  T = H("10:02");
  const r2 = armRec("idle"); r2.armedSessions = async () => ["s1"];
  await S.boot({ userId: "t-a", createRecorder: async () => r2, day: day(lessons) }); await flush();
  ok("Mars reload while armed, never started: the lesson is armed again (arm() takes the armed row up)", r2.arms.length === 1 && r2.arms[0].entry.sessionId === "s1", JSON.stringify(r2.arms.map((a) => a.entry.sessionId)));
  ok("Mars reload while armed: the engine is kept, not disposed", r2.disposed === 0 && S.sessionState()?.userId === "t-a");
  r2.emit("starting"); r2.emit("recording"); r2.emit("stopping"); r2.emit("uploading"); r2.emit("complete"); await flush(); await S.endSession();
  const r3 = armRec("idle"); r3.armedSessions = async () => [];
  T = H("10:40");
  await S.boot({ userId: "t-a", createRecorder: async () => r3, day: day(lessons) }); await flush();
  ok("Mars: once recorded and stopped, a reload does not arm it again", r3.arms.length === 0);
  await S.endSession();
  const r4 = armRec("idle");                                // an engine without armedSessions (older build): as before
  await S.boot({ userId: "t-a", createRecorder: async () => r4, day: day(lessons) }); await flush();
  ok("Mars: an engine that cannot say keeps the old rule (armed today = done)", r4.arms.length === 0);
  await S.endSession();
}
{
  // 30 Nov 2026 (owner): "Start recording now" - the teacher's click starts the lesson that is on now.
  const m2 = S.floatingBarModel;
  const od = m2("armed", "Mars", false, { startOverdue: true, armedAt: "19:25" });
  ok("bar: armed and overdue offers Start recording now", od.show && od.startNow && /Start recording now/.test(od.text), od.text);
  ok("bar: armed on time does not", !m2("armed", "Mars", false, { armedAt: "19:25" }).startNow);
  ok("bar: not armed while a lesson is on offers it", m2("ready", "", false, { next: { className: "Mars", at: "19:25" }, notArmed: "no connection", lessonNow: true }).startNow);
  ok("bar: not armed before the lesson does not", !m2("ready", "", false, { next: { className: "Mars", at: "19:25" }, notArmed: "no connection", lessonNow: false }).startNow);
  ok("bar: recording never offers it", !m2("recording", "Mars", false, { lessonNow: true }).startNow);
  ok("bar: sound held back while the lesson is on: Start recording now instead of Allow sound", (() => { const x = m2("armed", "Mars", false, { needsClick: true, lessonNow: true }); return x.startNow && /Start recording now/.test(x.text); })());

  // The engine dropped the lesson as "armed today" (an older build after a reload): the click arms and starts it.
  store.m.clear(); T = H("09:00");
  const r1 = armRec(); S.adopt("t-a", r1);
  S.pressReady("t-a", DATE); S.setPrepared({ contextRunning: true, devicesOk: true });
  const lessons = [L("s1", "10:00", "11:00")];
  S.startDay(day(lessons)); await flush(); T = H("09:45"); await S.armTick(); await flush();
  await S.endSession();
  T = H("10:20");
  const r2 = armRec("idle");
  await S.boot({ userId: "t-a", createRecorder: async () => r2, day: day(lessons) }); await flush();
  ok("start now (setup): after the reload nothing armed it", r2.arms.length === 0);
  // The teacher opens the recorder screen (it holds the engine) and presses Start recording now there.
  S.adopt("t-a", r2); S.attachScreen(); S.setPrepared({ contextRunning: true, devicesOk: true }); S.startDay(day(lessons)); await flush();
  let kicked = 0; r2.startNow = () => { kicked++; return true; };
  const why = await S.startRecordingNow(); await flush();
  ok("start now: the lesson on now is armed again and started", why === null && r2.arms.length === 1 && r2.arms[0].entry.sessionId === "s1" && r2.state === "armed" && kicked === 1, `${why} ${r2.arms.length} ${kicked}`);
  ok("start now: the sound was let run inside the click", r2.prepares >= 2);
  const why2 = await S.startRecordingNow();
  ok("start now: already armed: the capture is begun at once", why2 === null && kicked === 2);
  r2.emit("starting"); r2.emit("recording");
  ok("start now: while recording it does nothing", (await S.startRecordingNow()) === null && kicked === 2);
  await S.endSession();
  T = H("12:00");
  const r3 = armRec("idle");
  await S.boot({ userId: "t-a", createRecorder: async () => r3, day: day(lessons) }); await flush();
  S.adopt("t-a", r3); S.attachScreen(); S.startDay(day(lessons)); await flush();
  const why3 = await S.startRecordingNow();
  ok("start now: no lesson on: says so, arms nothing", /No lesson is on now/.test(why3 ?? "") && r3.arms.length === 0, why3);
  await S.endSession();
  ok("start now: no recorder in this tab: says so", /not running in this tab/.test((await S.startRecordingNow()) ?? ""));
}
{
  // A second teacher on the same browser profile.
  store.m.clear(); T = H("09:00");
  S.followUser("t-a");
  const r = armRec(); S.adopt("t-a", r);
  S.pressReady("t-a", DATE); S.startDay(day([L("s1", "10:00", "11:00")])); await flush();
  S.followUser("t-b"); await flush();
  ok("R4-2 second teacher: the first one's Ready is cleared and their session ended", S.readyFor("t-a", DATE) === null && r.disposed === 1 && S.sessionState() === null);
  let made = 0;
  await S.boot({ userId: "t-b", createRecorder: async () => { made++; return armRec("idle"); }, day: day([L("s1", "10:00", "11:00")]) });
  ok("R4-2 second teacher: nothing is armed for them (they never pressed Ready)", made === 0 && S.readyFor("t-b", DATE) === null);
  S.pressReady("t-b", DATE);
  ok("R4-2: Ready is per user (the key carries the user id)", !!S.readyFor("t-b", DATE) && S.readyFor("t-a", DATE) === null && [...store.m.keys()].filter((k) => !k.startsWith(S.LESSONS_PREFIX)).every((k) => k === S.READY_PREFIX + "t-b"));
  ok("R4-2: and per day (tomorrow it is not set)", S.readyFor("t-b", "2026-11-14") === null);
  S.followUser(null);
  ok("R4-2: a sign-out that bypassed the guard clears it too", S.readyFor("t-b", DATE) === null);
}
{
  // 1 Dec 2026: signed out while a lesson was still uploading (the engine is kept), then ANOTHER account signs in:
  // the first teacher's engine must end, or it keeps sending their uploads with the other account's sign-in.
  store.m.clear(); T = H("19:09");
  S.followUser("t-a");
  const r = armRec("uploading"); S.adopt("t-a", r); await flush();
  S.followUser(null); await flush();
  ok("sign-out while uploading: the teacher's engine is kept (the upload goes on)", r.disposed === 0 && S.sessionState() !== null);
  S.followUser("admin-b"); await flush();
  ok("then another account signs in: the teacher's engine is ended, not run under the other sign-in", r.disposed === 1 && S.sessionState() === null);
  S.followUser(null);
}
{
  // The same teacher signing back in after a kept sign-out keeps their own engine.
  store.m.clear(); T = H("19:09");
  S.followUser("t-a");
  const r = armRec("uploading"); S.adopt("t-a", r); await flush();
  S.followUser(null); S.followUser("t-a"); await flush();
  ok("sign-out while uploading, the same teacher back: their engine is kept", r.disposed === 0 && S.sessionState() !== null);
  await S.endSession(); S.followUser(null);
}
{
  // 2 Jan 2027: looking through earlier audio never ends (a server that does not answer): the next lesson is armed.
  store.m.clear(); T = H("09:45");
  S.pressReady("t-a", DATE);
  const r = armRec("idle"); r.recover = () => new Promise(() => {});
  await S.boot({ userId: "t-a", createRecorder: async () => r, day: day([L("s1", "10:00", "11:00")]), recoverWaitMs: 20 }); await flush();
  ok("earlier audio still being looked through: the next lesson is armed all the same", r.arms.length === 1, String(r.arms.length));
  await S.endSession();
  let why = null;
  await S.waitForRecover(Promise.reject(new Error("store")), 20).catch((e) => { why = e.message; });
  ok("a fault in it is still told at once", why === "store");
}
{
  // A second tab: the engine there cannot take the recorder (prepare refuses): nothing is armed from it.
  store.m.clear(); T = H("09:45");
  S.pressReady("t-a", DATE);
  const r = armRec("idle"); r.prepare = async () => { throw { code: "another_tab", message: "The recorder is open in another tab" }; };
  await S.boot({ userId: "t-a", createRecorder: async () => r, day: day([L("s1", "10:00", "11:00")]) }); await flush();
  ok("R4-2 second tab: boot gives up (the other tab arms), nothing armed here", r.arms.length === 0 && r.disposed === 1 && S.sessionState() === null);
}
{
  // Sign-out through the guard clears Ready, with or without an engine.
  store.m.clear();
  S.followUser("t-a");
  const r = armRec(); S.adopt("t-a", r); S.pressReady("t-a", DATE);
  let out = 0; await G.guardedSignOut(() => { out++; });
  ok("R4-2: signing out clears Ready (with an engine)", out === 1 && S.readyFor("t-a", DATE) === null && r.signedOut === 1);
  S.pressReady("t-a", DATE); await G.guardedSignOut(() => { out++; });
  ok("R4-2: signing out clears Ready (no engine on the page)", out === 2 && S.readyFor("t-a", DATE) === null);
  S.followUser(null);
}
{
  // Leaving when Ready was NOT pressed: nothing is kept (the old idle rule).
  store.m.clear(); T = H("09:00");
  const r = armRec(); S.adopt("t-a", r); S.attachScreen(); S.startDay(day([L("s1", "10:00", "11:00")])); await flush();
  S.detachScreen(); await flush();
  ok("R4-2: without Ready, an idle engine is still disposed when the page goes", r.disposed === 1 && S.sessionState() === null);
}
{
  // A switched-off class is skipped; the next lesson is the one shown and armed.
  store.m.clear(); T = H("09:45");
  const r = armRec(); S.adopt("t-a", r); S.pressReady("t-a", DATE); S.setPrepared({ contextRunning: true, devicesOk: true });
  S.startDay(day([L("s1", "10:00", "11:00", "off"), L("s2", "10:00", "11:00", "on")], { off: false })); await flush(); await S.armTick(); await flush();
  ok("R4-2: a switched-off class is skipped, the other lesson armed", r.arms.length === 1 && r.arms[0].entry.sessionId === "s2");
  await S.endSession();
}
{
  // Refusals at arming: a stated one ends that lesson for today; anything else is retried with backoff (round 6, R5-1).
  store.m.clear(); T = H("09:45");
  const r = armRec(); S.adopt("t-a", r); S.pressReady("t-a", DATE); S.setPrepared({ contextRunning: true, devicesOk: true });
  r.armFail = { code: "server_unavailable", retryable: true, message: "503" };
  S.startDay(day([L("s1", "10:00", "11:00")])); await flush();
  const n0 = r.arms.length;
  T = H("09:45") + 10_000; await S.armTick(); await flush();
  ok("R4-2: a failed arm (503) is tried again, not never", n0 === 1 && r.arms.length === 2, `${n0} ${r.arms.length}`);
  r.armFail = { code: "server_refused", retryable: false, refusal: "consent_missing", message: "consent" };
  T = H("09:47"); await S.armTick(); await flush(); const n2 = r.arms.length;
  T = H("09:50"); await S.armTick(); await flush();
  ok("R4-2: a stated refusal ends that lesson for today (not retried)", n2 === 3 && r.arms.length === n2 && S.readyFor("t-a", DATE)?.armed.includes("s1"), `${n2} ${r.arms.length}`);
  await S.endSession();
}
{
  // No sound after a reload (10 Dec 2026; Mars, 9 Dec: reloaded 19:28, armed 19:36 on the first click): the lesson is
  // armed all the same, because the engine can start its audio once the microphones are open. Never silently: the
  // bar asks for the click, as an alert, until the engine's audio runs.
  store.m.clear(); T = H("09:45");
  const r = armRec(); r.contextRunning = false; S.adopt("t-a", r); S.pressReady("t-a", DATE);
  S.setPrepared({ contextRunning: false, devicesOk: true });
  S.startDay(day([L("s1", "10:00", "11:00")])); await flush();
  const m = model();
  ok("sound not allowed: armed all the same (no click)", r.arms.length === 1, String(r.arms.length));
  ok("…and the bar still asks for 'Allow sound' as an alert", !!m?.allowSound && m.alert && /Allow sound/.test(m.text), JSON.stringify(m));
  r.soundRunning = true; await S.armTick(); await flush();
  const m2 = model();
  ok("the engine's audio runs once the microphones are open: the bar stops asking", !!m2 && !m2.allowSound && !m2.alert && /starts at .* by itself/.test(m2.text), JSON.stringify(m2));
  r.soundRunning = false; await S.armTick(); await flush();
  ok("…and asks again if it is held back again", !!model()?.allowSound);
  r.contextRunning = true; await S.allowSound(); await flush();
  ok("R4-2: 'Allow sound' (a click) clears it, and nothing is armed twice", r.arms.length === 1 && !model()?.allowSound, JSON.stringify(model()));
  await S.endSession();
}
{
  // A microphone missing: not armed, said loudly on every page.
  store.m.clear(); T = H("09:45");
  const r = armRec(); r.devStatus = "missing"; S.adopt("t-a", r); S.pressReady("t-a", DATE);
  S.setPrepared({ contextRunning: true, devicesOk: false });
  S.startDay(day([L("s1", "10:00", "11:00")])); await flush();
  const m = model();
  ok("R4-2: a missing microphone: NOT armed, said as an alert", r.arms.length === 0 && !!m?.alert && /NOT armed/.test(m.text) && /microphone/.test(m.text), m?.text);
  await S.endSession();
}
{
  // Uploads of earlier recordings keep the session (review 4, C3-b limit).
  store.m.clear();
  const r = armRec(); S.adopt("t-a", r); S.attachScreen();
  r.emitUpload(3); S.detachScreen(); await flush();
  ok("minor: pending uploads of an earlier recording keep the session when the page goes", r.disposed === 0 && S.sessionState()?.pending === 3);
  r.emitUpload(0); await flush();
  ok("minor: ...and it ends once they are sent", r.disposed === 1);
}
console.log("=== full screen hides everything outside it ===");
{
  // 10 Dec 2026 (SKY 1, 8 Dec: the teacher's microphone gone for 52 minutes, said only on the recorder screen).
  const m = S.floatingBarModel("recording", "SKY 1", false, { micsGone: ["teacher"] });
  ok("a microphone that stopped is said on the bar of every page, as an alert", m.show && m.alert && m.redDot && /THE TEACHER'S MICROPHONE STOPPED/.test(m.text), m.text);
  ok("the room microphone is named too", /THE ROOM MICROPHONE STOPPED/.test(S.floatingBarModel("recording", "", false, { micsGone: ["room"] }).text));
  ok("none gone: plain Recording", S.floatingBarModel("recording", "SKY 1", false, { micsGone: [] }).text === "Recording - SKY 1");
  store.m.clear();
  const r = fakeRec("recording"); const listeners = [];
  const on = r.on; r.on = (k, fn) => { if (k === "health") { listeners.push(fn); return () => {}; } return on(k, fn); };
  S.adopt("t-mic", r);
  for (const fn of listeners) fn({ kind: "device_unplugged", track: "teacher", tMs: 544000 });
  ok("the session hears the engine: the bar says it", /TEACHER'S MICROPHONE STOPPED/.test(model()?.text ?? ""), model()?.text);
  for (const fn of listeners) fn({ kind: "device_lost", track: "teacher", tMs: 604000 });
  ok("still said once it is 'lost' (gone a minute)", S.barExtra().micsGone.length === 1);
  for (const fn of listeners) fn({ kind: "device_restored", track: "teacher", tMs: 3654000 });
  ok("back: the bar is plain again", (model()?.text ?? "").startsWith("Recording") && !model()?.alert, model()?.text);
  for (const fn of listeners) fn({ kind: "device_unplugged", track: "room", tMs: 1 });
  r.emit("uploading");
  ok("the lesson ended: nothing is carried to the next one", S.barExtra().micsGone.length === 0);
  await S.endSession();
}
ok("full screen: drawn even while the recorder screen is attached", S.floatingBarModel("recording", "", true, { fullscreen: true }).show);
ok("full screen: Stop is there while capturing", S.floatingBarModel("stalled", "", true, { fullscreen: true }).stop);
{
  const src = (await import("node:fs")).readFileSync(resolve(repo, "src/components/recorder/session.ts"), "utf8");
  ok("full screen: the bar is moved into document.fullscreenElement and listens for fullscreenchange", /fullscreenEl\(\) \?\? document\.body/.test(src) && /addEventListener\("fullscreenchange"/.test(src));
  ok("the bar's Stop asks again in the bar, not with a browser dialog (which would leave full screen)", !/window\.confirm\("Stop recording/.test(src) && /Yes, stop recording/.test(src));
  ok("the bar sits above dialogs and stays clickable under a modal", /zIndex = "2147483647"/.test(src) && /pointerEvents = "auto"/.test(src));
}

console.log("=== R5-1: a failed or refused arm is never silent ===");
{
  S.setStorageForTests(store);
  const answers = [
    ["429 Too Many Requests", { message: "Too Many Requests", code: "429" }],
    ["PostgREST no rows", { message: "JSON object requested, multiple (or no) rows returned", code: "PGRST116", details: "The result contains 0 rows" }],
    ["a 503", { message: "Service Unavailable", status: 503 }],
  ];
  for (const [label, raw] of answers) {
    store.m.clear(); T = H("09:45");
    const r = armRec(); S.adopt("t-a", r); S.pressReady("t-a", DATE); S.setPrepared({ contextRunning: true, devicesOk: true });
    let fails = 6; const orig = r.arm;
    r.arm = async (entry, opts) => { if (fails-- > 0) { r.arms.push({ entry, opts }); throw ER.toRecorderError(raw); } return orig(entry, opts); };
    S.startDay(day([L("s1", "10:00", "11:00")])); await flush();
    const seen = [];
    for (let i = 0; i < 80 && r.state !== "armed"; i++) {
      T += 5000; await S.armTick(); await flush();
      seen.push(model());
    }
    ok(`R5-1 ${label} x6: not dropped for the day - retried until armed`, r.state === "armed" && r.arms.length >= 6 && !S.readyFor("t-a", DATE).refused, `${r.state} ${r.arms.length}`);
    const pre = seen.slice(0, -1);
    ok(`R5-1 ${label}: the bar is shown on every pass while not armed`, pre.length > 0 && pre.every((m) => m?.show), JSON.stringify(pre.find((m) => !m?.show)));
    ok(`R5-1 ${label}: ...and says plainly "Not armed yet - retrying", as an alert`, pre.every((m) => m.alert && /Not armed yet - retrying/.test(m.text)), pre[0]?.text);
    const m = model();
    ok(`R5-1 ${label}: once armed, the bar says Armed (no retry message)`, /Armed/.test(m.text) && !/retrying/.test(m.text), m.text);
    await S.endSession();
  }
  {
    // Backoff: with every answer a 429 for 10 minutes, far fewer attempts than 5-second passes.
    store.m.clear(); T = H("09:41");
    const r = armRec(); S.adopt("t-a", r); S.pressReady("t-a", DATE); S.setPrepared({ contextRunning: true, devicesOk: true });
    r.arm = async (entry, opts) => { r.arms.push({ entry, opts, at: T }); throw ER.toRecorderError({ message: "Too Many Requests", code: "429" }); };
    S.startDay(day([L("s1", "10:00", "11:00")])); await flush();
    for (let i = 0; i < 120; i++) { T += 5000; await S.armTick(); await flush(); }
    const gaps = r.arms.slice(1).map((a, i) => a.at - r.arms[i].at);
    ok("R5-1: arm retried with backoff (gaps grow to the 60 s cap, never stop)", r.arms.length >= 10 && r.arms.length < 40 && Math.max(...gaps) <= 65000 && gaps[gaps.length - 1] > gaps[0], JSON.stringify(gaps.map((g) => g / 1000)));
    ok("R5-1: still trying in the capture window, bar still saying so", /Not armed yet - retrying/.test(model()?.text ?? ""), model()?.text);
    await S.endSession();
  }
  for (const [label, raw, reason] of [
    ["consent missing", { message: "Recording needs consent from every child in this class", code: "P0001" }, /permission/i],
    ["switched off", { message: "Recording is switched off for this class", code: "P0001" }, /switched off/i],
    ["not your class", { message: "Only a teacher of this class can record it", code: "P0001" }, /not yours/i],
  ]) {
    store.m.clear(); T = H("09:45");
    const r = armRec(); S.adopt("t-a", r); S.pressReady("t-a", DATE); S.setPrepared({ contextRunning: true, devicesOk: true });
    r.arm = async (entry, opts) => { r.arms.push({ entry, opts }); throw ER.toRecorderError(raw); };
    S.startDay(day([L("s1", "10:00", "11:00")])); await flush();
    T += 5000; await S.armTick(); await flush();
    const m = model();
    ok(`R5-1 stated (${label}): final - not asked again`, r.arms.length === 1 && S.readyFor("t-a", DATE).armed.includes("s1"));
    ok(`R5-1 stated (${label}): the bar says "This lesson will NOT be recorded: <reason>" as an alert`, !!m?.show && m.alert && /This lesson will NOT be recorded: /.test(m.text) && reason.test(m.text), m?.text);
    T = H("10:30"); await S.armTick(); await flush();
    ok(`R5-1 stated (${label}): still said during the lesson, on any page`, /NOT be recorded/.test(model()?.text ?? "") && S.sessionState()?.refusal?.className === "Class s1");
    await S.endSession();
    const r2 = armRec("idle");
    await S.boot({ userId: "t-a", createRecorder: async () => r2, day: day([L("s1", "10:00", "11:00")]) }); await flush();
    ok(`R5-1 stated (${label}): after a reload it is still said (not a silent miss)`, /NOT be recorded/.test(model()?.text ?? "") && r2.arms.length === 0, model()?.text);
    T = H("11:11"); await S.armTick(); await flush();
    ok(`R5-1 stated (${label}): once the lesson is over the message goes`, !model()?.show || !/NOT be recorded/.test(model()?.text ?? ""));
    await S.endSession();
  }
}

console.log("=== R5-2: the Armed bar shows the ARMED lesson's time ===");
{
  store.m.clear(); T = H("09:00");
  const r = armRec(); S.adopt("t-a", r); S.pressReady("t-a", DATE); S.setPrepared({ contextRunning: true, devicesOk: true });
  S.startDay(day([L("a", "10:00", "11:00"), L("b", "14:00", "15:00")])); await flush();
  T = H("09:45"); await S.armTick(); await flush();
  ok("R5-2: at the arming pass: starts at 09:55", /starts at 09:55/.test(model()?.text ?? ""), model()?.text);
  for (const dt of [5000, 10000, 60000, 5 * 60000]) {
    T = H("09:45") + dt; await S.armTick(); await flush();
    ok(`R5-2: ${dt / 1000} s later still 09:55 (not the next lesson's 13:55)`, /starts at 09:55/.test(model()?.text ?? "") && !/13:55/.test(model()?.text ?? ""), model()?.text);
  }
  await S.endSession();
  store.m.clear(); T = H("09:45");
  const r2 = armRec(); S.adopt("t-a", r2); S.pressReady("t-a", DATE); S.setPrepared({ contextRunning: true, devicesOk: true });
  S.startDay(day([L("a", "10:00", "11:00")])); await flush(); T += 5000; await S.armTick(); await flush();
  ok("R5-2: the only lesson of the day: still its own time five seconds later", /starts at 09:55/.test(model()?.text ?? ""), model()?.text);
  await S.endSession();
}

console.log("=== review 5 render faults ===");
{
  const b = [{ key: "a", code: "start_failed", count: 1, lastAt: 0, view: {} }, { key: "b", code: "offline", count: 1, lastAt: 0, view: {} }];
  ok("the error screen does not draw the start failure twice (the notice carries it)", U.boardForScreen(b, 0, "error").every((e) => e.code !== "start_failed") && U.boardForScreen(b, 0, "error").length === 1);
  ok("...other screens keep it on the list", U.boardForScreen(b, 0, "ready").some((e) => e.code === "start_failed"));
  const dsrc = (await import("node:fs")).readFileSync(resolve(repo, "src/components/recorder/DailyRecorder.tsx"), "utf8");
  ok("DailyRecorder draws its list through boardForScreen", /boardForScreen\(board, tick, state\)/.test(dsrc) && !/boardShow\(/.test(dsrc));
  ok("starting (calm, also when long: laptop first): no warning sign; stalled: the sign", !bar({ state: "starting" }).includes("data-warning-sign") && bar({ state: "stalled" }).includes("data-warning-sign") && !bar({ state: "starting", startingLong: true }).includes("data-warning-sign"));
  const ssrc = (await import("node:fs")).readFileSync(resolve(repo, "src/components/recorder/session.ts"), "utf8");
  ok("the floating bar: the warning sign only on alerts", /m\.redDot \? "● " : m\.alert \? "⚠ " : ""/.test(ssrc));
  ok("calm floating states are not alerts (Ready, Armed, Saving)", [["ready", { next: { className: "X", at: "09:55" } }], ["armed", { armedAt: "09:55" }], ["uploading", {}]].every(([st, ex]) => { const x = S.floatingBarModel(st, "", false, ex); return x.show && !x.alert; }));
  const h = header({ showMicrophones: true, isAdmin: true, adminView: false });
  ok("phone header: the title block is its own row (flex-col), side by side only from sm", /data-recorder-header="" class="[^"]*flex-col[^"]*sm:flex-row/.test(h) || /class="[^"]*flex-col[^"]*sm:flex-row[^"]*" data-recorder-header/.test(h), h.slice(0, 200));
  ok("phone header: the buttons are in their own wrapping group, both 44 px", /data-header-actions/.test(h) && (h.match(/min-h-11/g) ?? []).length === 2 && /Microphones/.test(h) && /Admin panel/.test(h));
  const asrc = (await import("node:fs")).readFileSync(resolve(repo, "src/components/recorder/RecorderAdminPanel.tsx"), "utf8");
  ok("admin class card: the switch button goes below the name on a phone", /flex flex-col gap-3 sm:flex-row sm:items-start" data-class-card-head/.test(asrc));
}
S.setStorageForTests(undefined);

console.log("=== the screen uses the session, not its own engine lifetime ===");
{
  const src = (await import("node:fs")).readFileSync(resolve(repo, "src/components/recorder/DailyRecorder.tsx"), "utf8");
  ok("DailyRecorder never disposes the engine itself (the session decides)", !/\.dispose\(\)/.test(src));
  ok("it detaches on unmount and re-attaches to an existing engine", /detachScreen\(\)/.test(src) && /sessionFor\(userId\)/.test(src) && /adopt\(userId, r\)/.test(src));
  ok("its capturing states are the session's (stalled keeps the Stop bar)", /CAPTURING: RecorderState\[\] = CAPTURING_STATES/.test(src) && S.CAPTURING_STATES.includes("stalled"));
  ok("it renders the tested RecordingBar and NotRecordedNotice", /<RecordingBar /.test(src) && /<NotRecordedNotice /.test(src));
  ok("C3-b: it prepares and recovers by itself when the page opens", /void ready\(false\)/.test(src));
  ok("R4-2: the page no longer arms (the session does)", !/\.arm\(/.test(src) && /pressReady\(userId, today\)/.test(src) && /startDay\(dayDeps\(/.test(src));
  ok("R4-2: Ready is read back from the session (survives leaving and a reload)", /useState\(\(\) => !!readyFor\(userId/.test(src));
  const eng = (await import("node:fs")).readFileSync(resolve(repo, "src/components/recorder/engine.ts"), "utf8");
  const pick = eng.slice(eng.indexOf("export type RecorderLike"), eng.indexOf(">;", eng.indexOf("export type RecorderLike")));
  ok("minor: the screens' engine type leaves out kill() (the crash simulation)", pick.includes('"dispose"') && !pick.includes('"kill"'));
  const navSrc = (await import("node:fs")).readFileSync(resolve(repo, "src/lib/navSections.ts"), "utf8");
  const entry = /one\("Record & transcripts", "\/teacher\/recorder"/g;
  const adminPart = navSrc.slice(navSrc.indexOf("ADMIN_GROUPS")), teacherPart = navSrc.slice(navSrc.indexOf("TEACHER_GROUPS"), navSrc.indexOf("ADMIN_GROUPS"));
  ok("sidebar: Record & transcripts (the merged recorder page) for teachers and admins, and nobody else", (adminPart.match(entry) ?? []).length === 1 && (teacherPart.match(entry) ?? []).length === 1 && (navSrc.match(entry) ?? []).length === 2 && /role === "admin" \? ADMIN_GROUPS : role === "teacher" \? TEACHER_GROUPS : \[\]/.test(navSrc));
  const app = (await import("node:fs")).readFileSync(resolve(repo, "src/App.tsx"), "utf8");
  ok("R4-2: RecorderBoot is mounted once in App", (app.match(/<RecorderBoot \/>/g) ?? []).length === 1);
}

console.log("=== 19 Nov 2026: a start held back is said loudly ===");
{
  const at = (hm) => U.hanoiMs("2026-11-19", hm);
  ok("armed 30 s after the capture should have begun: overdue", S.isStartOverdue("armed", "2026-11-19", "19:25", at("19:10:12"), at("19:25:30")));
  ok("...not before", !S.isStartOverdue("armed", "2026-11-19", "19:25", at("19:10:12"), at("19:25:29")));
  ok("Ready pressed after the lesson began: counted from the arming, not the lesson", !S.isStartOverdue("armed", "2026-11-19", "17:25", at("17:41:34"), at("17:41:40")) && S.isStartOverdue("armed", "2026-11-19", "17:25", at("17:41:34"), at("17:42:05")));
  ok("only while armed (recording, saving, idle are not)", ["recording", "starting", "uploading", "ready", "idle"].every((st) => !S.isStartOverdue(st, "2026-11-19", "19:25", null, at("20:00"))));
  ok("nothing known about the lesson: never overdue", !S.isStartOverdue("armed", null, null, null, at("20:00")));
  const b = S.floatingBarModel("armed", "Jupiter", false, { armedAt: "19:25", startOverdue: true });
  // 30 Nov 2026: what to do is now a button on the bar (the click is what lets the browser open the microphones).
  ok("the bar: an alert that it is NOT recording, and what to do", b.show && b.alert && /NOT RECORDING YET/.test(b.text) && /press Start recording now/.test(b.text) && b.startNow, b.text);
  ok("an ordinary armed bar stays calm", !S.floatingBarModel("armed", "Jupiter", false, { armedAt: "19:25" }).alert);
  ok("'Allow sound' still comes first", /Allow sound/.test(S.floatingBarModel("armed", "", false, { needsClick: true, startOverdue: true }).text));
  const pre = S.floatingBarModel("armed", "Jupiter", false, { armedAt: "19:25", micsOpen: false });
  ok("armed, microphones not open yet: asks for one click before the start, calmly", pre.show && !pre.alert && /click anywhere on this page once before 19:25/.test(pre.text), pre.text);
  ok("microphones open: the usual 'by itself'", /by itself/.test(S.floatingBarModel("armed", "Jupiter", false, { armedAt: "19:25", micsOpen: true }).text));
  ok("overdue wording does not claim one cause", /if it still does not start, open the recorder/.test(b.text));
  ok("the notification ask is safe where there is no browser", (() => { try { S.askNotifications(); return true; } catch { return false; } })());
}

const eq = (n, g, w) => ok(n, JSON.stringify(g) === JSON.stringify(w), JSON.stringify(g) === JSON.stringify(w) ? "" : `got ${JSON.stringify(g)}, want ${JSON.stringify(w)}`);
console.log("=== 20 Nov 2026: earlier recordings still on this laptop are said, and sent ===");
const U0 = (id, phase, total, confirmed, refused = 0) => ({ recordingId: id, sessionDate: "2026-11-19", phase, total, confirmed, refused });
function sendRec(list) {
  const r = fakeRec("ready");
  r.list = list;
  r.unfinished = async () => r.list;
  r.heldAudio = async () => { throw new Error("heldAudio must not be used for this (it reads the audio)"); };
  r.resends = 0; r.resend = async () => { r.resends++; };
  const up = new Set(); const on0 = r.on;
  r.on = (k, fn) => { if (k === "upload") { up.add(fn); return () => up.delete(fn); } return on0(k, fn); };
  r.upload = (p) => { for (const fn of up) fn({ offline: false, refused: 0, halted: null, ...p }); };
  return r;
}
const settle = async () => { await flush(); await new Promise((res) => setTimeout(res, 20)); await flush(); };
{
  await S.endSession();
  const st = mem(); S.setStorageForTests(st);
  const r = sendRec([U0("rec-j", "stopped", 310, 116)]);
  S.adopt("t-h", r);
  r.upload({ recordingId: "rec-j", total: 310, confirmed: 116, pending: 194 });
  await settle();
  const ss = S.sessionState();
  ok("the held recording is listed, with its progress (from the pieces' records, not the audio)", ss?.held.length === 1 && ss.held[0].onServer === 116 && ss.held[0].total === 310, JSON.stringify(ss?.held));
  ok("this laptop has been checked (so 'not here' can be said)", Array.isArray(ss?.localIds) && ss.localIds.includes("rec-j"));
  ok("a hint is left for the next sign-in (a count, no names)", S.unsentHint("t-h") && st.getItem(S.UNSENT_PREFIX + "t-h") === "1");
  const b = S.floatingBarModel("ready", "", false, S.barExtra());
  ok("any page: the bar says it is being sent, and how far", b.show && /Sending the recording of 19 Nov to the school server/.test(b.text) && /116 of 310 pieces/.test(b.text) && !b.allowSound, b.text);
  ok("the engine is kept while it is being sent", r.disposed === 0);
  S.attachScreen();
  await S.resendHeld(); await flush();
  eq("'Send now' asks the engine to send at once", r.resends, 1);
  r.list = [U0("rec-j", "finalized", 310, 310)];
  r.upload({ recordingId: "rec-j", total: 310, confirmed: 310, pending: 0 });
  await S.resendHeld(); await settle();
  ok("all pieces there, still being finished: said, and kept", S.sessionState()?.held[0]?.finishing === true && r.disposed === 0);
  r.list = [];
  await S.resendHeld(); await settle();
  const after = S.sessionState();
  ok("finished and gone from the laptop: 'Saved' with the date", /Saved: all of the recording of 19 Nov is on the school server/.test(after?.saved ?? ""), after?.saved);
  ok("...the list is empty and the hint gone", after?.held.length === 0 && !S.unsentHint("t-h"));
  ok("...and, sent from here, it is never called 'on another laptop'", after?.localIds?.includes("rec-j"));
  S.detachScreen(); await flush();
  ok("nothing left to send and no screen: the engine is ended", r.disposed === 1);
  ok("the bar still says Saved, to that teacher, once the engine is gone", /Saved/.test(S.floatingBarModel("idle", "", false, { saved: "Saved: x" }).text));
}
{
  // Review: a lesson whose tab died mid-capture leaves the hint (the original incident).
  await S.endSession();
  const st = mem(); S.setStorageForTests(st);
  const r = sendRec([U0("rec-live", "capturing", 40, 10)]);
  r.recordingId = "rec-live";
  S.adopt("t-l", r);
  r.emit("recording");
  r.upload({ recordingId: "rec-live", total: 40, confirmed: 10, pending: 30 });
  await settle();
  ok("the lesson being captured is not listed as 'earlier'", S.sessionState()?.held.length === 0);
  ok("...but it leaves the hint, so the next sign-in sends it if this tab dies", S.unsentHint("t-l"));
}
{
  // Review: pieces the server refused for good - said, but no engine kept for them, no hint.
  await S.endSession();
  const st = mem(); S.setStorageForTests(st);
  const r = sendRec([U0("rec-r", "stopped", 10, 7, 3)]);
  S.adopt("t-r", r); S.attachScreen();
  r.upload({ recordingId: "rec-r", total: 10, confirmed: 7, pending: 0, refused: 3 });
  await settle();
  const ss = S.sessionState();
  ok("refused pieces: said as a problem", /would not take 3 pieces/.test(ss?.held[0]?.problem ?? ""), JSON.stringify(ss?.held));
  ok("...no hint (no engine at every sign-in for it)", !S.unsentHint("t-r"));
  S.detachScreen(); await flush();
  ok("...and the engine is not kept for it once the screen goes", r.disposed === 1);
}
{
  // Review: given up by the server - never 'Saved'.
  await S.endSession();
  const st = mem(); S.setStorageForTests(st);
  const r = sendRec([U0("rec-g", "stopped", 10, 4)]);
  S.adopt("t-g", r); S.attachScreen();
  r.upload({ recordingId: "rec-g", total: 10, confirmed: 4, pending: 6 });
  await settle();
  r.list = [U0("rec-g", "abandoned", 10, 4)];
  await S.resendHeld(); await settle();
  const t = S.sessionState()?.saved ?? "";
  ok("given up with pieces still unsent: said so, never 'Saved'", /gave up the recording of 19 Nov/.test(t) && !/^Saved/.test(t), t);
  S.detachScreen();
}
{
  // 16 Dec 2026: a late-stopped ('abandoned') recording whose EVERY chunk reached the server is kept and transcribed - report Saved, not 'gave up'.
  await S.endSession();
  const st = mem(); S.setStorageForTests(st);
  const r = sendRec([U0("rec-all", "stopped", 10, 8)]);
  S.adopt("t-all", r); S.attachScreen();
  r.upload({ recordingId: "rec-all", total: 10, confirmed: 8, pending: 2 });
  await settle();
  r.list = [U0("rec-all", "abandoned", 10, 10, 0)];
  await S.resendHeld(); await settle();
  const t = S.sessionState()?.saved ?? "";
  ok("late-stopped after 100% of pieces were confirmed: says Saved, never 'gave up'", /^Saved: all of the recording of 19 Nov is on the school server\./.test(t), t);
  S.detachScreen();
}
{
  // Review: gone from the laptop while pieces were still pending (a deleted server row purged it) - not 'Saved'.
  await S.endSession();
  const st = mem(); S.setStorageForTests(st);
  const r = sendRec([U0("rec-p", "stopped", 10, 4)]);
  S.adopt("t-p", r); S.attachScreen();
  r.upload({ recordingId: "rec-p", total: 10, confirmed: 4, pending: 6 });
  await settle();
  r.list = [];
  await S.resendHeld(); await settle();
  eq("purged with pieces pending: no 'Saved'", S.sessionState()?.saved ?? null, null);
  S.detachScreen();
}
{
  const offline = S.sendingText({ count: 1, dates: ["19 Nov"], onServer: 10, total: 310, offline: true, problem: null });
  ok("offline: said loudly, waiting for the internet", offline.alert && /waiting for the internet/.test(offline.text));
  const refused = S.sendingText({ count: 1, dates: ["19 Nov"], onServer: 10, total: 310, offline: false, problem: "the server would not take 3 pieces" });
  ok("a refusal: said loudly, open the recorder", refused.alert && /would not take 3 pieces/.test(refused.text));
  eq("still to send: stopped, finalized, or left mid-capture by a dead tab; never the lesson being captured, never given up",
    S.stillToSend([U0("a", "stopped", 1, 0), U0("b", "finalized", 1, 1), U0("c", "capturing", 1, 0), U0("d", "abandoned", 1, 0), U0("f", "stopped", 1, 0)], "f").map((h) => h.recordingId), ["a", "b", "c"]);
}
{
  // Sign-in on any page: no Ready today, but the hint says this teacher's audio waits here - the engine comes up to send it.
  await S.endSession();
  const st = mem(); S.setStorageForTests(st);
  st.setItem(S.UNSENT_PREFIX + "t-b", "1");
  const r = armRec("idle");
  r.unfinished = async () => [U0("rec-x", "stopped", 20, 3)];
  let made = 0;
  await S.boot({ userId: "t-b", createRecorder: async () => { made++; return r; }, day: day([]) });
  await flush();
  ok("hint, no Ready: the engine is made, prepared and recovers (sends)", made === 1 && r.prepares === 1 && r.recovers === 1 && S.sessionState()?.userId === "t-b");
  ok("...nothing is armed (no day started)", r.arms.length === 0 && !S.sessionState()?.next);
  ok("...and the bar says it is sending", /Sending the recording of 19 Nov/.test(S.floatingBarModel(S.sessionState().state, "", false, S.barExtra()).text));
  // Review: the recorder page already made this teacher's engine: boot's own is dropped, the page's stays.
  let made3 = 0; const other = armRec("idle"); other.unfinished = async () => [];
  await S.boot({ userId: "t-b", createRecorder: async () => { made3++; return other; }, day: day([]) });
  ok("an engine for this teacher already there: it stays", S.sessionState() && r.disposed === 0 && made3 === 0);
  await S.endSession();
  let made2 = 0;
  await S.boot({ userId: "t-c", createRecorder: async () => { made2++; return armRec("idle"); }, day: day([]) });
  eq("no hint and no Ready: nothing is loaded", made2, 0);
  S.setStorageForTests(store);
}

console.log("=== 1 Dec 2026: lesson highlights - the strip on the recording bar ===");
{
  const m3 = S.floatingBarModel;
  ok("speakers: offered while recording with the lesson known", m3("recording", "Mars", false, { captureSessionId: "s9" }).speakers?.sessionId === "s9");
  ok("speakers: offered while stalled with the lesson known", m3("stalled", "Mars", false, { captureSessionId: "s9" }).speakers?.sessionId === "s9");
  ok("speakers: not without the lesson (never read from the label)", m3("recording", "Mars", false).speakers === null && m3("recording", "Mars", false, { captureSessionId: null }).speakers === null);
  ok("speakers: not in any other state, even with a lesson", ["idle", "ready", "armed", "starting", "stopping", "uploading", "finalizing", "complete", "error"].every((st) => m3(st, "Mars", false, { captureSessionId: "s9", next: { className: "Mars", at: "19:25" }, armedAt: "19:25" }).speakers === null));
  ok("speakers: not while the recorder screen shows its own panel", m3("recording", "", true, { captureSessionId: "s9" }).speakers === null);
  ok("speakers: in full screen even with the recorder screen attached", m3("recording", "", true, { fullscreen: true, captureSessionId: "s9" }).speakers?.sessionId === "s9");
  const plain = m3("recording", "Mars", false), withS = m3("recording", "Mars", false, { captureSessionId: "s9" });
  ok("the bar itself is the same with or without the strip (text, Stop, red dot, alert, start-now)", ["show", "text", "redDot", "alert", "stop", "allowSound", "startNow"].every((k) => plain[k] === withS[k]));
}
{
  // The bar in a real DOM (jsdom): the strip's host node, redraw, full screen, Stop, Start recording now.
  const { JSDOM } = await import("jsdom");
  const dom = new JSDOM("<!doctype html><html><body><div id=\"app\"></div></body></html>", { url: "http://localhost/" });
  const g = globalThis, prev = { document: g.document, window: g.window };
  g.window = dom.window; g.document = dom.window.document;
  let fsEl = null;
  Object.defineProperty(g.document, "fullscreenElement", { configurable: true, get: () => fsEl });
  const fsChange = async () => { g.document.dispatchEvent(new dom.window.Event("fullscreenchange")); await flush(); };
  const bar = () => g.document.getElementById("hec-recorder-floating");
  const btn = (label) => Array.from(bar()?.querySelectorAll("button") ?? []).find((b) => b.textContent === label);
  try {
    await S.endSession();
    store.m.clear(); T = H("09:00");
    const r = armRec(); let kicked = 0; r.startNow = () => { kicked++; return true; };
    S.adopt("t-hl", r);
    S.pressReady("t-hl", DATE); S.setPrepared({ contextRunning: true, devicesOk: true });
    S.startDay(day([L("s1", "10:00", "11:00")])); await flush();
    T = H("09:45"); await S.armTick(); await flush();
    ok("armed: the bar is there and NO strip host is in it", !!bar() && !bar().querySelector("[data-speaker-strip-host]") && S.stripSnapshot().host === null && S.stripSnapshot().sessionId === null);
    T = H("09:56"); S.setLessonLabel("Mars"); await flush();
    ok("armed and overdue: Start recording now is on the bar", !!btn("Start recording now"), bar()?.textContent);
    btn("Start recording now").click(); await settle();
    ok("...and it still starts the armed lesson (the engine's startNow is called once)", kicked === 1);

    r.emit("starting"); r.emit("recording"); await flush();
    const v1 = S.stripSnapshot();
    ok("recording: the host node is the first thing in the bar and the snapshot names the lesson", !!v1.host && v1.sessionId === "s1" && bar().firstChild === v1.host && v1.host.parentNode === bar() && v1.fullscreen === false, JSON.stringify([v1.sessionId, v1.fullscreen]));
    ok("...the model of the live bar offers it too", S.floatingBarModel(S.sessionState().state, "", false, S.barExtra()).speakers?.sessionId === "s1");
    const host = v1.host;
    ok("the strip's host is not a live region (the bar's own text is the one announced)", host.getAttribute("aria-live") === "off" && /^(status|alert)$/.test(bar().getAttribute("role") ?? "") && !!bar().getAttribute("aria-live"));
    const inside = g.document.createElement("span"); inside.id = "strip-content"; host.appendChild(inside);   // what the portal renders
    for (let i = 0; i < 5; i++) { r.emitUpload(i); S.setLessonLabel("Mars " + i); }
    r.emit("stalled"); r.emit("recording"); await flush();
    bar()?.querySelector("[data-recorder-fold-toggle]")?.click(); await flush();
    ok("redraw x many (uploads, label, stalled and back): the SAME host node, still first, its content untouched", S.stripSnapshot().host === host && bar().firstChild === host && host.firstChild === inside && g.document.getElementById("strip-content") === inside);
    ok("...and the bar still has Stop", !!btn("Stop"));

    fsEl = g.document.createElement("div"); g.document.body.appendChild(fsEl); await fsChange();
    ok("full screen: the bar moves into the full-screen element and takes the host (and its content) along", bar().parentNode === fsEl && S.stripSnapshot().host === host && host.parentNode === bar() && host.firstChild === inside && S.stripSnapshot().fullscreen === true);
    ok("...Stop is there in full screen", !!btn("Stop") && !btn("Open the recorder"));
    fsEl = null; await fsChange();
    ok("full screen over: back in the body, the same host, fullscreen false", bar().parentNode === g.document.body && S.stripSnapshot().host === host && host.firstChild === inside && S.stripSnapshot().fullscreen === false);

    let heard = 0; const off = S.subscribeStrip(() => { heard++; });
    S.setLessonLabel("same"); await flush();
    ok("a redraw that changes nothing for the strip does not tell React", heard === 0);
    btn("Stop").click(); await flush();
    ok("Stop asks again in the bar (no browser dialog), the host is still in", !!btn("Yes, stop recording") && S.stripSnapshot().host === host);
    btn("Yes, stop recording").click(); await flush();
    ok("...and the second click stops the recording (the engine's stop is called once)", r.stopped === 1);
    ok("after Stop: the strip is released (no host, no lesson) and the stopped lesson is remembered for the Highlights line", S.stripSnapshot().host === null && S.stripSnapshot().sessionId === null && host.parentNode === null
      && S.stripSnapshot().stopped?.sessionId === "s1" && S.stripSnapshot().stopped?.userId === "t-hl" && Date.now() - S.stripSnapshot().stopped.at < 5000 && heard > 0, JSON.stringify(S.stripSnapshot().stopped));
    off();
    r.emit("complete"); await flush();
    ok("finished: the bar and the host are gone (nothing left on the page)", !bar() && !g.document.querySelector("[data-speaker-strip-host]"));
    await S.endSession();
  } finally {
    fsEl = null;
    if (prev.document === undefined) { delete g.document; delete g.window; } else { g.document = prev.document; g.window = prev.window; }
  }
}

console.log("=== 31 Dec 2026: failed reads never become 'no lessons today', and 2-minute unrecorded warning ===");
{
  const { D } = M;
  // 1. Failed Supabase reads throw instead of returning [] ("no lessons today") or false ("switched off").
  const failingClient = {
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: null, error: { message: "Failed to fetch" } }),
          eq: () => ({ order: async () => ({ data: null, error: { message: "Failed to fetch" } }) }),
        }),
      }),
    }),
  };
  let lessonsThrew = false, switchThrew = false, settingsThrew = false;
  try { await D.fetchTodayLessons(failingClient, "u1", DATE); } catch { lessonsThrew = true; }
  try { await D.fetchClassSwitch(failingClient, "c1"); } catch { switchThrew = true; }
  try { await D.fetchRecorderSettings(failingClient); } catch { settingsThrew = true; }
  ok("fetchTodayLessons throws on a failed read (never returns [])", lessonsThrew);
  ok("fetchClassSwitch throws on a failed read (never returns false)", switchThrew);
  ok("fetchRecorderSettings throws on a failed read", settingsThrew);

  // 2. When a read fails with NO cached copy, the session stays alive and warns instead of dying as "no lessons today".
  await S.endSession();
  store.m.clear(); T = H("09:00");
  const rFail = armRec();
  S.adopt("t-fail", rFail);
  S.pressReady("t-fail", DATE); S.setPrepared({ contextRunning: true, devicesOk: true });
  let onlineRead = false;
  S.startDay({
    lessons: async () => { if (!onlineRead) throw new Error("Failed to fetch"); return [L("s1", "10:00", "11:00")]; },
    window: async () => { if (!onlineRead) throw new Error("Failed to fetch"); return { preRoll: 5, grace: 10, armWindow: 20 }; },
    switchOn: async () => { if (!onlineRead) throw new Error("Failed to fetch"); return true; },
    now: () => T, timer: false,
  });
  await flush();
  ok("failed read without cache: engine is KEPT (never disposed as 'no lessons today')", rFail.disposed === 0 && S.sessionState()?.userId === "t-fail");
  const mFail = model();
  ok("failed read without cache: bar shows an alert that lessons could not be loaded", !!mFail?.show && mFail.alert && /could not be loaded/.test(mFail.text), mFail?.text);
  onlineRead = true;
  await S.armTick(); await flush();
  ok("once read succeeds, lessons and class switch are cached and Ready bar shows", /Class s1/.test(model()?.text ?? ""));

  // 3. Reloading OFFLINE after lessons were cached keeps the cached lessons + switch and arms on time!
  T = H("09:45"); await S.armTick(); await flush();
  await S.endSession();
  onlineRead = false;
  T = H("09:56");
  const rOff = armRec("idle"); rOff.armedSessions = async () => ["s1"];
  await S.boot({
    userId: "t-fail",
    createRecorder: async () => rOff,
    day: {
      lessons: async () => { throw new Error("Failed to fetch"); },
      window: async () => { throw new Error("Failed to fetch"); },
      switchOn: async () => { throw new Error("Failed to fetch"); },
      now: () => T, timer: false,
    },
  });
  await flush();
  ok("offline reload with cached timetable: prepared lesson is kept and re-armed offline", rOff.arms.length === 1 && rOff.arms[0].entry.sessionId === "s1");

  // 4. 2-minute unrecorded warning: silent at +1 min, loud alert at +2 min, gone once recording or cleanly finished.
  await S.endSession();
  store.m.clear(); T = H("10:01"); // 1 min into 10:00-11:00 lesson
  ok("unrecordedLessonNow: null at 1 min into lesson", U.unrecordedLessonNow([L("s1", "10:00", "11:00")], H("10:01")) === null);
  ok("unrecordedLessonNow: 2 min in at 10:02", U.unrecordedLessonNow([L("s1", "10:00", "11:00")], H("10:02"))?.minutesIn === 2);
  const rWarn = armRec(); rWarn.devStatus = "missing"; // microphone missing so it could not arm
  S.adopt("t-warn", rWarn); S.pressReady("t-warn", DATE); S.setPrepared({ contextRunning: true, devicesOk: false });
  S.startDay(day([L("s1", "10:00", "11:00")])); await flush();
  T = H("10:02"); await S.armTick(); await flush();
  const mWarn = model();
  ok("2 min into lesson with no recording: bar warns with minutes in and Start recording now", !!mWarn?.show && mWarn.alert && mWarn.startNow && /2 min in/.test(mWarn.text), mWarn?.text);
  await S.endSession();

  // External watcher (when Ready was never pressed yet): bar warns at 2 min in too.
  S.setUnrecordedWatch({ sessionId: "s1", className: "Sun Class", minutesIn: 3 });
  const extBar = S.floatingBarModel("idle", "", false, S.barExtra());
  ok("external 2-min watcher (Ready never pressed): bar warns loudly with Start recording now", extBar.show && extBar.alert && extBar.startNow && /Sun Class is 3 min in with no recording/.test(extBar.text), extBar.text);
  S.setUnrecordedWatch(null);
}

console.log("=== Task 34: the recording label folds away ===");
{
  const fold = typeof S.floatingBarFold === "function" ? S.floatingBarFold : null;
  ok("T34 pure decision function floatingBarFold is exported next to floatingBarModel", !!fold && S.BAR_FOLD_MS === 8_000 && S.BAR_REOPEN_MS === 120_000);

  // Pass mark 1: table test over EVERY state and extra of floatingBarModel: folded or open.
  // No state with alert: true is ever folded the first time it appears.
  const STATES = ["idle", "ready", "armed", "starting", "recording", "stalled", "stopping", "uploading", "finalizing", "complete", "abandoned", "error"];
  const sendingCalm = { count: 1, dates: ["19 Nov"], onServer: 3, total: 10, offline: false, problem: null };
  const sendingOffline = { count: 1, dates: ["19 Nov"], onServer: 3, total: 10, offline: true, problem: null };
  const sendingProblem = { count: 1, dates: ["19 Nov"], onServer: 3, total: 10, offline: false, problem: "the server would not take 1 piece" };
  const TABLE = [
    // [name, state, attached, extra, wantShow, wantAlert, wantFolded, wantIcon]
    ["idle, nothing waiting", "idle", false, {}, false, false, false, "clock"],
    ["complete, nothing waiting", "complete", false, {}, false, false, false, "clock"],
    ["abandoned, nothing waiting", "abandoned", false, {}, false, false, false, "clock"],
    ["error, nothing waiting", "error", false, {}, false, false, false, "clock"],
    ["recording, screen attached (not fullscreen)", "recording", true, {}, false, false, false, "clock"],
    ["recording, calm", "recording", false, { captureSessionId: "s1" }, true, false, true, "dot"],
    ["recording, fullscreen while attached", "recording", true, { fullscreen: true, captureSessionId: "s1" }, true, false, true, "dot"],
    ["recording, resumed after reload", "recording", false, { resume: { status: "resumed", gapSec: 9 } }, true, false, true, "dot"],
    ["recording, teacher mic stopped", "recording", false, { micsGone: ["teacher"] }, true, true, false, "warning"],
    ["recording, room mic stopped", "recording", false, { micsGone: ["room"] }, true, true, false, "warning"],
    ["recording, both mics stopped", "recording", false, { micsGone: ["teacher", "room"] }, true, true, false, "warning"],
    ["starting, calm", "starting", false, {}, true, false, true, "clock"],
    ["stalled, audio stopped", "stalled", false, {}, true, true, false, "warning"],
    ["stalled, resuming after reload", "stalled", false, { resume: { status: "resuming" } }, true, true, false, "warning"],
    ["armed, calm", "armed", false, { armedAt: "19:25", micsOpen: true }, true, false, true, "clock"],
    ["armed, mics not opened yet (calm reminder)", "armed", false, { armedAt: "19:25", micsOpen: false }, true, false, true, "clock"],
    ["armed, needs click before lesson", "armed", false, { needsClick: true, lessonNow: false }, true, true, false, "warning"],
    ["armed, needs click during lesson", "armed", false, { needsClick: true, lessonNow: true }, true, true, false, "warning"],
    ["armed, unrecorded 2 min in", "armed", false, { unrecorded: { className: "Mars", minutesIn: 2 } }, true, true, false, "warning"],
    ["armed, start overdue", "armed", false, { startOverdue: true, armedAt: "19:25" }, true, true, false, "warning"],
    ["stopping, calm saving", "stopping", false, {}, true, false, true, "clock"],
    ["uploading, calm saving", "uploading", false, {}, true, false, true, "clock"],
    ["finalizing, interrupted reload saving", "finalizing", false, { interrupted: true }, true, false, true, "clock"],
    ["uploading, could not resume", "uploading", false, { resume: { status: "not_resumed", reason: "window closed" } }, true, true, false, "warning"],
    ["uploading, next lesson refused", "uploading", false, { refusal: { className: "Mars", reason: "switched off" } }, true, true, false, "warning"],
    ["uploading, next lesson problem", "uploading", false, { next: { className: "Mars", at: "19:25" }, problem: "a microphone is not plugged in" }, true, true, false, "warning"],
    ["uploading, next lesson not armed retrying", "uploading", false, { next: { className: "Mars", at: "19:25" }, notArmed: "no connection" }, true, true, false, "warning"],
    ["ready, Ready for today calm", "ready", false, { next: { className: "Mars", at: "19:25" } }, true, false, true, "clock"],
    ["ready, sending earlier recording calm", "ready", false, { sending: sendingCalm }, true, false, true, "clock"],
    ["ready, saved earlier recording calm", "ready", false, { saved: "Saved: all of the recording of 19 Nov is on the school server." }, true, false, true, "clock"],
    ["ready, sending offline alert", "ready", false, { sending: sendingOffline }, true, true, false, "warning"],
    ["ready, sending problem alert", "ready", false, { sending: sendingProblem }, true, true, false, "warning"],
    ["ready, refusal alert", "ready", false, { refusal: { className: "Mars", reason: "Recording is switched off" } }, true, true, false, "warning"],
    ["ready, lessonsFailed alert", "ready", false, { lessonsFailed: true }, true, true, false, "warning"],
    ["ready, unrecorded 3 min in", "ready", false, { unrecorded: { className: "Mars", minutesIn: 3 } }, true, true, false, "warning"],
    ["ready, unrecorded with problem", "ready", false, { unrecorded: { className: "Mars", minutesIn: 3 }, problem: "a microphone is not plugged in" }, true, true, false, "warning"],
    ["ready, next lesson problem", "ready", false, { next: { className: "Mars", at: "19:25" }, problem: "a microphone is not plugged in" }, true, true, false, "warning"],
    ["ready, next lesson notArmed", "ready", false, { next: { className: "Mars", at: "19:25" }, notArmed: "no connection", lessonNow: true }, true, true, false, "warning"],
    ["ready, next lesson needsClick", "ready", false, { next: { className: "Mars", at: "19:25" }, needsClick: true }, true, true, false, "warning"],
  ];
  for (const [label, st, att, ex, wShow, wAlert, wFolded, wIcon] of TABLE) {
    const bm = S.floatingBarModel(st, "Mars", att, ex);
    const d = fold ? fold(bm) : null;
    ok(`T34 table [${label}]: alert=${wAlert} -> folded=${wFolded} (${wIcon})`,
      !!d && bm.show === wShow && bm.alert === wAlert && d.show === wShow && d.folded === wFolded && (!wShow || d.icon === wIcon),
      JSON.stringify({ bm, d }));
  }

  // Exhaustive sweep across every RecorderState x every BarExtra variant x attached x fullscreen.
  const EXTRAS = [
    {},
    { next: { className: "Mars", at: "19:25" } },
    { next: { className: "Mars", at: "19:25" }, problem: "a microphone is not plugged in" },
    { next: { className: "Mars", at: "19:25" }, notArmed: "no connection", lessonNow: false },
    { next: { className: "Mars", at: "19:25" }, notArmed: "no connection", lessonNow: true },
    { next: { className: "Mars", at: "19:25" }, needsClick: true, lessonNow: false },
    { next: { className: "Mars", at: "19:25" }, needsClick: true, lessonNow: true },
    { needsClick: true },
    { micsGone: ["teacher"] },
    { micsGone: ["room"] },
    { micsGone: ["teacher", "room"] },
    { interrupted: true },
    { armedAt: "19:25", micsOpen: true },
    { armedAt: "19:25", micsOpen: false },
    { armedAt: "19:25", startOverdue: true },
    { refusal: { className: "Mars", reason: "consent missing" } },
    { sending: sendingCalm },
    { sending: sendingOffline },
    { sending: sendingProblem },
    { saved: "Saved: all of the recording of 19 Nov is on the school server." },
    { resume: { status: "resuming" } },
    { resume: { status: "resumed", gapSec: 4 } },
    { resume: { status: "not_resumed", reason: "window closed" } },
    { unrecorded: { className: "Mars", minutesIn: 4 } },
    { unrecorded: { className: "Mars", minutesIn: 4 }, problem: "a microphone is not plugged in" },
    { lessonsFailed: true },
    { captureSessionId: "s1" },
  ];
  let swept = 0, alertFoldedFirst = 0, calmOpenFirst = 0;
  for (const st of STATES) {
    for (const att of [false, true]) {
      for (const fs of [false, true]) {
        for (const base of EXTRAS) {
          const bm = S.floatingBarModel(st, "Mars", att, { ...base, fullscreen: fs });
          const d = fold ? fold(bm) : null;
          swept++;
          if (!d) { alertFoldedFirst++; calmOpenFirst++; continue; }
          if (bm.show && bm.alert && d.folded) alertFoldedFirst++;
          if (bm.show && !bm.alert && (!d.folded || d.icon !== (bm.redDot ? "dot" : "clock"))) calmOpenFirst++;
        }
      }
    }
  }
  ok(`T34 sweep (${swept} state x extra combinations): NO state with alert: true is ever folded on first appearance`, swept > 1000 && alertFoldedFirst === 0, String(alertFoldedFirst));
  ok(`T34 sweep (${swept} combinations): every calm shown state starts folded (dot iff redDot, else clock)`, calmOpenFirst === 0, String(calmOpenFirst));

  // Pure fold transitions: 8 s fold, touch reset, Hide, alert stay-open, Hide -> 2 min reopen, NEW problem immediate open.
  if (fold) {
    const calm = S.floatingBarModel("recording", "Mars", false);
    let d = fold(calm, undefined, 1_000);
    ok("T34 pure: calm recording starts folded", d.folded && d.icon === "dot");
    d = fold(calm, d.memory, 1_000, "open");
    ok("T34 pure: tap opens calm bar and schedules 8 s fold", !d.folded && d.changeAt === 9_000);
    d = fold(calm, d.memory, 5_000, "touch");
    ok("T34 pure: touch at +4 s extends open window by 8 s from the touch", !d.folded && d.changeAt === 13_000);
    d = fold(calm, d.memory, 12_999);
    ok("T34 pure: still open just before 8 s after last touch", !d.folded);
    d = fold(calm, d.memory, 13_000);
    ok("T34 pure: folds again at 8 s without a touch", d.folded && d.changeAt === null);
    d = fold(calm, d.memory, 20_000, "open");
    d = fold(calm, d.memory, 21_000, "hide");
    ok("T34 pure: Hide folds calm bar at once", d.folded && d.changeAt === null);

    const micAlert = S.floatingBarModel("recording", "Mars", false, { micsGone: ["teacher"] });
    d = fold(micAlert, d.memory, 30_000);
    ok("T34 pure: alert opens by itself", !d.folded && d.icon === "warning" && d.changeAt === null);
    d = fold(micAlert, d.memory, 90_000);
    ok("T34 pure: alert stays open until fixed or hidden (never folds at 8 s)", !d.folded);
    d = fold(calm, d.memory, 95_000);
    ok("T34 pure: once problem is over (alert: false), folds away", d.folded && d.icon === "dot");

    d = fold(micAlert, d.memory, 100_000);
    ok("T34 pure: problem returning after being fixed opens at once", !d.folded);
    d = fold(micAlert, d.memory, 105_000, "hide");
    ok("T34 pure: hiding an active problem folds to red warning button with 2-min reopen", d.folded && d.icon === "warning" && d.changeAt === 225_000);
    d = fold(micAlert, d.memory, 224_999);
    ok("T34 pure: still folded as warning button just before 2 minutes", d.folded && d.icon === "warning");
    d = fold(micAlert, d.memory, 225_000);
    ok("T34 pure: reopens after 2 minutes while the problem goes on", !d.folded && d.changeAt === null);
    d = fold(micAlert, d.memory, 260_000);
    ok("T34 pure: stays open after reopening at 2 minutes", !d.folded);

    d = fold(micAlert, d.memory, 270_000, "hide");
    const bothMicsAlert = S.floatingBarModel("recording", "Mars", false, { micsGone: ["teacher", "room"] });
    d = fold(bothMicsAlert, d.memory, 271_000);
    ok("T34 pure: a NEW problem opens at once even while previous warning was hidden", !d.folded);

    const unrec2 = S.floatingBarModel("ready", "Mars", false, { unrecorded: { className: "Mars", minutesIn: 2 } });
    const unrec3 = S.floatingBarModel("ready", "Mars", false, { unrecorded: { className: "Mars", minutesIn: 3 } });
    d = fold(unrec2, undefined, 10_000);
    d = fold(unrec2, d.memory, 11_000, "hide");
    d = fold(unrec3, d.memory, 71_000);
    ok("T34 pure: elapsed minutes ticking on the same unrecorded lesson stays hidden until 2 minutes", d.folded && d.icon === "warning");
  } else {
    ok("T34 pure transitions ran", false, "floatingBarFold missing");
  }

  // Pass marks 2 & 3 + Build 1, 2, 3, 5 in DOM (jsdom): box <= 48x48, Stop in 1 tap after opening in every state,
  // 8 s auto-fold, Hide, keyboard/ARIA, 2-min warning reopen, full screen, and clearing Pinky / slide controls / phone bottom menu.
  const { JSDOM } = await import("jsdom");
  const dom = new JSDOM("<!doctype html><html><body><div id=\"app\"></div><div id=\"rec-bar-mount\"></div></body></html>", { url: "http://localhost/" });
  const g = globalThis, prev = { document: g.document, window: g.window, navigator: g.navigator, HTMLElement: g.HTMLElement };
  const realNow = Date.now, realSetTimeout = g.setTimeout, realClearTimeout = g.clearTimeout;
  let fakeNow = 1_000_000, nextTimerId = 1;
  const timers = new Map();
  const installFakeClock = () => {
    Date.now = () => fakeNow;
    const st = (fn, ms = 0, ...a) => {
      const id = nextTimerId++;
      timers.set(id, { id, due: fakeNow + Math.max(0, Number(ms) || 0), fn: () => fn(...a) });
      return id;
    };
    const ct = (id) => { timers.delete(id); };
    g.setTimeout = st; g.clearTimeout = ct;
    dom.window.setTimeout = st; dom.window.clearTimeout = ct;
  };
  const advance = (ms) => {
    const target = fakeNow + ms;
    for (;;) {
      let earliest = null;
      for (const t of timers.values()) if (t.due <= target && (!earliest || t.due < earliest.due)) earliest = t;
      if (!earliest) break;
      timers.delete(earliest.id);
      fakeNow = earliest.due;
      M.flushSync(() => { earliest.fn(); });
    }
    fakeNow = target;
  };
  g.window = dom.window; g.document = dom.window.document; g.HTMLElement = dom.window.HTMLElement;
  let fsEl = null;
  Object.defineProperty(g.document, "fullscreenElement", { configurable: true, get: () => fsEl });
  Object.defineProperty(dom.window, "innerHeight", { configurable: true, writable: true, value: 812 });
  Object.defineProperty(dom.window, "innerWidth", { configurable: true, writable: true, value: 375 });
  const boxOf = (el) => {
    if (!el) return null;
    const w = Number.parseFloat(el.style?.width || "") || (el.className?.includes("inset-x-0") ? dom.window.innerWidth : 999);
    const h = Number.parseFloat(el.style?.height || "") || 999;
    return { width: w, height: h };
  };
  try {
    await S.endSession();
    installFakeClock();

    // 1. Floating bar (session.ts): every state where Stop exists today (starting, recording, stalled) + calm states + fullscreen + warning hide/reopen.
    const bar = () => g.document.getElementById("hec-recorder-floating");
    const btn = (label) => Array.from(bar()?.querySelectorAll("button") ?? []).find((b) => b.textContent?.trim() === label);
    const toggle = () => bar()?.querySelector("[data-recorder-fold-toggle]");

    const settleMicro = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); advance(0); };
    store.m.clear(); T = H("09:00");
    const r = armRec(); S.adopt("t-fold", r);
    S.pressReady("t-fold", DATE); S.setPrepared({ contextRunning: true, devicesOk: true });
    S.startDay(day([L("s1", "10:00", "11:00")]));
    await settleMicro();

    // Ready for today: folded, quiet clock, box <= 48 x 48.
    let bx = boxOf(bar());
    ok("T34 DOM (Ready for today): folded, <= 48x48, quiet clock, no full bar covering page",
      !!toggle() && !!bx && bx.width <= 48 && bx.height <= 48 && !!bar()?.querySelector("[data-quiet-clock]") && !bar()?.querySelector("[data-red-dot]") && !btn("Open the recorder"),
      JSON.stringify(bx));

    // Armed: folded, quiet clock, <= 48 x 48.
    T = H("09:45"); await S.armTick(); await settleMicro();
    bx = boxOf(bar());
    ok("T34 DOM (armed): folded, <= 48x48, quiet clock", !!toggle() && !!bx && bx.width <= 48 && bx.height <= 48 && !!bar()?.querySelector("[data-quiet-clock]"));

    // Starting: Stop is NOT covering page while folded; reachable in ONE tap after opening.
    r.emit("starting");
    bx = boxOf(bar());
    ok("T34 DOM (starting): folded <= 48x48, quiet clock, Stop reachable in 1 tap after opening", (() => {
      if (!toggle() || !bx || bx.width > 48 || bx.height > 48 || btn("Stop")) return false;
      toggle().click();
      return !toggle() && !!btn("Stop") && !!btn("Hide") && !!btn("Open the recorder");
    })());
    btn("Hide")?.click();
    ok("T34 DOM (starting): Hide folds it back at once", !!toggle() && !btn("Stop"));

    // Recording: folded <= 48 x 48 with red dot; 1 tap opens full bar with Stop (asked twice), Open the recorder & speakers' strip; 8 s without touch folds it.
    r.emit("recording");
    bx = boxOf(bar());
    const tBtn = toggle();
    ok("T34 DOM (recording): folded <= 48x48 with red dot and accessible name/aria-expanded",
      !!tBtn && !!bx && bx.width <= 48 && bx.height <= 48 && !!bar()?.querySelector("[data-red-dot]")
      && tBtn.getAttribute("aria-expanded") === "false" && /Recording/i.test(tBtn.getAttribute("aria-label") ?? "")
      && S.stripSnapshot().host?.hidden === true);
    tBtn?.click();
    ok("T34 DOM (recording): 1 tap opens full bar with Stop, Open the recorder, Hide, and visible speakers' strip",
      !toggle() && !!btn("Stop") && !!btn("Open the recorder") && !!btn("Hide") && S.stripSnapshot().host?.hidden === false);
    advance(5_000);
    bar()?.dispatchEvent(new dom.window.Event("pointerdown", { bubbles: true }));
    advance(7_999);
    ok("T34 DOM (recording): touching the open bar resets the 8 s timer (still open 7.999 s after touch)", !toggle() && !!btn("Stop"));
    advance(1);
    ok("T34 DOM (recording): folds again 8 s after the last touch", !!toggle() && !btn("Stop") && S.stripSnapshot().host?.hidden === true);

    // Keyboard Escape inside open bar folds and returns focus to the round button.
    toggle()?.click();
    btn("Hide")?.focus();
    bar()?.dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    ok("T34 DOM (keyboard): Escape folds the bar and returns focus to the corner button", !!toggle() && g.document.activeElement === toggle());

    // Pass mark 3: In full screen (slides) it behaves the same.
    fsEl = g.document.createElement("div"); g.document.body.appendChild(fsEl);
    g.document.dispatchEvent(new dom.window.Event("fullscreenchange"));
    bx = boxOf(bar());
    ok("T34 DOM (fullscreen slides): folded inside fullscreenElement, <= 48x48, red dot",
      bar()?.parentNode === fsEl && !!toggle() && !!bx && bx.width <= 48 && bx.height <= 48 && !!bar()?.querySelector("[data-red-dot]"));
    toggle()?.click();
    ok("T34 DOM (fullscreen slides): 1 tap opens full bar inside fullscreenElement with Stop (asked twice) and strip",
      bar()?.parentNode === fsEl && !!btn("Stop") && !btn("Open the recorder") && !!btn("Hide") && S.stripSnapshot().host?.hidden === false);
    btn("Stop")?.click();
    ok("T34 DOM (fullscreen slides): Stop still asks twice in the bar", !!btn("Yes, stop recording") && !!btn("Keep recording"));
    btn("Keep recording")?.click();
    advance(8_000);
    ok("T34 DOM (fullscreen slides): folds again after 8 s without a touch", !!toggle() && bar()?.parentNode === fsEl);

    // Build 3 in fullscreen/DOM: alert opens by itself, Hide leaves red warning button, reopens after 2 min, new problem opens at once.
    r.emit("stalled");
    ok("T34 DOM (stalled alert): opens by itself with Stop in 0 taps", !toggle() && !!btn("Stop") && bar()?.getAttribute("role") === "alert");
    advance(30_000);
    ok("T34 DOM (stalled alert): stays open past 8 s until problem ends or hidden", !toggle() && !!btn("Stop"));
    btn("Hide")?.click();
    bx = boxOf(bar());
    ok("T34 DOM (hidden alert): red warning button <= 48x48 remains",
      !!toggle() && !!bx && bx.width <= 48 && bx.height <= 48 && !!bar()?.querySelector("[data-warning-sign]"));
    advance(119_999);
    ok("T34 DOM (hidden alert): stays folded just before 2 minutes", !!toggle());
    advance(1);
    ok("T34 DOM (hidden alert): opens again after 2 minutes", !toggle() && !!btn("Stop"));
    fsEl = null; g.document.dispatchEvent(new dom.window.Event("fullscreenchange"));
    r.emit("recording");
    ok("T34 DOM (problem over): folds back to calm red dot once recording again", !!toggle() && !!bar()?.querySelector("[data-red-dot]"));

    // Build 5: Keep the small button clear of Pinky's card, the slide controls and the phone's bottom menu.
    const mkObstacle = (attr, rect, tag = "div") => {
      const el = g.document.createElement(tag);
      if (attr) el.setAttribute(attr, "");
      el.getBoundingClientRect = () => ({ width: rect.right - rect.left, height: rect.bottom - rect.top, ...rect });
      g.document.body.appendChild(el);
      return el;
    };
    const bottomPx = () => Number.parseFloat(bar()?.style?.bottom || "0") || 0;
    // (a) Slide controls ([data-deck-player] footer at y = 752..812 on 375x812)
    const deck = g.document.createElement("div"); deck.setAttribute("data-deck-player", "");
    const deckBody = g.document.createElement("div");
    const deckControls = g.document.createElement("div");
    deckControls.getBoundingClientRect = () => ({ left: 0, right: 375, top: 752, bottom: 812, width: 375, height: 60 });
    deck.appendChild(deckBody); deck.appendChild(deckControls); g.document.body.appendChild(deck);
    S.setLessonLabel("Mars");
    ok("T34 Build 5 (slide controls): small button lifts clear above slide control bar", bottomPx() >= 812 - 752 + 8, bar()?.style?.bottom);
    deck.remove();

    // (b) Phone's bottom menu (fixed nav at y = 736..812)
    const phoneNav = mkObstacle(null, { left: 0, right: 375, top: 736, bottom: 812 }, "nav");
    phoneNav.style.position = "fixed";
    S.setLessonLabel("Venus");
    ok("T34 Build 5 (phone bottom menu): small button lifts clear above phone bottom menu", bottomPx() >= 812 - 736 + 8, bar()?.style?.bottom);
    phoneNav.remove();

    // (c) Pinky's card on phone (375x812, x = 15..360, y = 620..788) vs desktop (1366x768, centered x = 331..1035)
    const pinky = mkObstacle("data-voice-card", { left: 15, right: 360, top: 620, bottom: 788 });
    S.setLessonLabel("Jupiter");
    ok("T34 Build 5 (Pinky card on phone): small button lifts clear above Pinky's card", bottomPx() >= 812 - 620 + 8, bar()?.style?.bottom);
    dom.window.innerWidth = 1366; dom.window.innerHeight = 768;
    pinky.getBoundingClientRect = () => ({ left: 331, right: 1035, top: 580, bottom: 744, width: 704, height: 164 });
    S.setLessonLabel("SKY 1");
    ok("T34 Build 5 (Pinky card centered on desktop): horizontally clear so button stays in bottom-left corner", bottomPx() === 12, bar()?.style?.bottom);
    pinky.remove();

    await S.endSession();

    // 2. RecordingBar.tsx (recorder screen): folded <= 48x48 in starting & recording, Stop reachable in 1 tap in every state, 8 s fold, Hide, stalled alert + 2-min reopen + new problem.
    const mount = g.document.getElementById("rec-bar-mount");
    const root = M.createRoot(mount);
    let stoppedCount = 0;
    const renderRecBar = (props) => M.flushSync(() => {
      root.render(M.createElement(M.RecordingBar, { elapsed: "02:15", className: "Mars", startingLong: false, onStop: () => { stoppedCount++; }, ...props }));
    });
    const rEl = () => mount.querySelector("[data-recorder-bar]");
    const rToggle = () => mount.querySelector("[data-recorder-fold-toggle]");
    const rBtn = (label) => Array.from(mount.querySelectorAll("button")).find((b) => b.textContent?.trim() === label);

    for (const stName of ["starting", "recording"]) {
      renderRecBar({ state: stName });
      const rBox = boxOf(rEl());
      ok(`T34 RecordingBar (${stName}): starts folded <= 48x48`, !!rToggle() && !!rBox && rBox.width <= 48 && rBox.height <= 48 && !rBtn("Stop"), JSON.stringify(rBox));
      M.flushSync(() => { rToggle()?.click(); });
      const before = stoppedCount;
      M.flushSync(() => { rBtn("Stop")?.click(); });
      ok(`T34 RecordingBar (${stName}): 1 tap opens bar and Stop is reachable in 1 tap`, !!rBtn("Stop") && !!rBtn("Hide") && stoppedCount === before + 1);
      advance(8_000);
      ok(`T34 RecordingBar (${stName}): folds again after 8 s without a touch`, !!rToggle() && !rBtn("Stop"));
    }
    renderRecBar({ state: "stalled", bothMicsGone: false });
    ok("T34 RecordingBar (stalled): opens by itself with Stop", !rToggle() && !!rBtn("Stop") && rEl()?.getAttribute("role") === "alert");
    M.flushSync(() => { rBtn("Hide")?.click(); });
    ok("T34 RecordingBar (stalled hidden): red warning button <= 48x48 remains", !!rToggle() && !!mount.querySelector("[data-warning-sign]") && (boxOf(rEl())?.width ?? 99) <= 48);
    advance(119_999);
    ok("T34 RecordingBar (stalled hidden): stays folded before 2 minutes", !!rToggle());
    advance(1);
    ok("T34 RecordingBar (stalled hidden): reopens after 2 minutes", !rToggle() && !!rBtn("Stop"));
    M.flushSync(() => { rBtn("Hide")?.click(); });
    renderRecBar({ state: "stalled", bothMicsGone: true });
    ok("T34 RecordingBar (new problem): bothMicsGone opens it at once", !rToggle() && !!rBtn("Stop") && /both microphones are gone/.test(mount.textContent ?? ""));
    M.flushSync(() => { root.unmount(); });
  } finally {
    Date.now = realNow; g.setTimeout = realSetTimeout; g.clearTimeout = realClearTimeout;
    fsEl = null;
    if (prev.document === undefined) { delete g.document; delete g.window; delete g.HTMLElement; }
    else { g.document = prev.document; g.window = prev.window; g.HTMLElement = prev.HTMLElement; }
  }
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
