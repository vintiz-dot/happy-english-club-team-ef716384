// src/lib/lessonWorkspace.ts (Project Aurelia, LI-WORKSPACE): the lesson workspace's lifecycle and monitor view.
// Every lifecycle state, every speaker kind kept apart, a child-pointing key refusing the body, and per-mic
// "probably one of" seconds never attributed to a child. Cross-checked against recordedLessonState,
// toReportView and speakerOf so a change there shows up here. Made-up data only.
import { build, transform } from "esbuild";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { tmpdir } from "node:os";

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, g, w) => { const a = JSON.stringify(g), b = JSON.stringify(w); ok(n, a === b, a === b ? "" : `got ${a}, want ${b}`); };
const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const dir = mkdtempSync(join(tmpdir(), "lesson-workspace-"));

const src = readFileSync(resolve(repo, "src/lib/lessonWorkspace.ts"), "utf8");
ok("the workspace module imports nothing", !/^\s*import\s/m.test(src));
const wsFile = join(dir, "ws.mjs");
writeFileSync(wsFile, (await transform(src, { loader: "ts", format: "esm" })).code);
const W = await import(pathToFileURL(wsFile).href);
const load = async (f, name) => {
  const out = await build({ entryPoints: [resolve(repo, f)], bundle: true, write: false, format: "esm", platform: "neutral", logLevel: "silent" });
  const file = join(dir, `${name}.mjs`);
  writeFileSync(file, out.outputFiles[0].text);
  return import(pathToFileURL(file).href);
};
const R = await load("src/lib/recordedLessonState.ts", "rls");
const M = await load("src/lib/lessonMonitor.ts", "lm");
const V = await load("src/lib/lessonMonitorVoices.ts", "lmv");

// ------------------------------------------------------------------ 1. lifecycle
console.log("=== lifecycle: every recorder state ===");
const rec = { status: "complete", audioDeleted: false, hasReport: false, run: null, recordedS: 3000, lessonS: 3600 };
const life = (over, extra = {}) => {
  const r = R.recordedLessonState({ ...rec, ...over });
  // Default: the lesson's own teacher, who may listen and could read the report (round 2 inputs).
  return W.lessonLifecycle({ recording: r, recordingRead: "ok", recordedS: over.recordedS ?? rec.recordedS, abandonReason: over.abandonReason ?? null,
    runReason: over.run?.reason ?? null, lark: null, draft: null, approvedAt: null, runsVisible: false, canListen: "yes", reportReadable: "yes", ...extra });
};
const st = (l, id) => l.steps.find((s) => s.id === id)?.state ?? "absent";
const keysSeen = new Set();
const cases = [
  ["recording", { status: "recording" }, { record: "current", upload: "later", transcribe: "later" }, "record"],
  ["uploading", { status: "uploading" }, { record: "done", upload: "current", transcribe: "later" }, "upload"],
  // C6 (R9 Minor 5), an intended change: a recording switched off is "stopped", its own state, not "failed".
  // C8 (R11 Minor 3), an intended change: its 50 saved minutes reached the server, so the upload is done, not "Will not happen".
  ["failed", { status: "abandoned", abandonReason: "switch_off" }, { record: "stopped", upload: "done", transcribe: "blocked" }, "record"],
  ["queued", {}, { record: "done", upload: "done", transcribe: "current" }, "transcribe"],
  ["retry", { run: { outcome: "failed", reason: "oom" } }, { transcribe: "current" }, "transcribe"],
  ["refused", { run: { outcome: "refused", reason: "consent_missing" } }, { transcribe: "blocked" }, "transcribe"],
  ["ready", { hasReport: true }, { transcribe: "done", draft: "later" }, "draft"],
  ["gone", { audioDeleted: true }, { transcribe: "blocked" }, "transcribe"],
];
for (const [key, over, want, cur] of cases) {
  const r = R.recordedLessonState({ ...rec, ...over });
  keysSeen.add(r.key);
  eq(`${key}: recordedLessonState gives ${key}`, r.key, key);
  const l = life(over);
  for (const [id, s] of Object.entries(want)) eq(`${key}: step ${id} is ${s}`, st(l, id), s);
  eq(`${key}: the current step is ${cur}`, l.current?.id ?? null, cur);
  ok(`${key}: every step says its state in words`, l.steps.every((s) => typeof s.stateWord === "string" && s.stateWord.length > 0));
  ok(`${key}: no step invents a percentage`, l.steps.every((s) => s.percent === null));
  ok(`${key}: no step claims where audio goes or how long it is kept`, l.steps.every((s) => !/laptop|never leaves|hours|overnight|tonight/i.test(`${s.detail} ${s.next ?? ""}`)));
}
eq("every key recordedLessonState can return is covered", [...keysSeen].sort(), ["failed", "gone", "queued", "ready", "recording", "refused", "retry", "uploading"]);
{
  const f = life({ status: "abandoned", abandonReason: "switch_off" });
  // C6 (R9 Minor 5): stopped on purpose is neutral; a recording that truly failed stays danger.
  eq("stopped on purpose: neutral tone, never danger", f.tone, "neutral");
  eq("a recording that failed (no audio, never finished): danger", life({ status: "abandoned", abandonReason: "never finished", recordedS: 0 }).tone, "danger");
  ok("stopped: says how much was saved and what happens next", /50 min of audio were saved/.test(f.current.detail) && /paste a transcript/i.test(f.current.next));
  const z = life({ recordedS: 0 });
  eq("complete with no audio: failed", st(z, "record"), "failed");
  ok("complete with no audio: says no audio was saved", /No audio was saved/.test(z.current.detail));
  const rf = life({ run: { outcome: "refused", reason: "consent_missing" } }, { runsVisible: true });
  ok("refused: the reason in plain words", /a child's recording consent is missing/.test(st(rf, "transcribe") === "blocked" ? rf.steps.find((s) => s.id === "transcribe").detail : ""));
  eq("refused: warn tone", rf.tone, "warn");
  ok("refused: what happens next", /Paste a transcript/.test(rf.steps.find((s) => s.id === "transcribe").next));
  const q = life({});
  ok("queued for a teacher: the caveat says refusals are not visible", /cannot see the processing log/.test(q.caveat ?? ""));
  eq("queued for an admin: no caveat", life({}, { runsVisible: true }).caveat, null);
  const g = life({ audioDeleted: true });
  ok("gone: paste offered", g.canPaste === true);
}
console.log("=== lifecycle: draft, approval, Lark, nothing readable ===");
{
  const ready = { hasReport: true };
  eq("draft building is the current step", life(ready, { draft: "building" }).current.id, "draft");
  eq("draft failed: failed and danger", [st(life(ready, { draft: "failed" }), "draft"), life(ready, { draft: "failed" }).tone], ["failed", "danger"]);
  const ap = life(ready, { draft: "ready", approvedAt: "2026-11-20T10:00:00Z" });
  eq("approved: every step done, no current step", [ap.current, ap.tone, ap.headline], [null, "success", "Every step is done"]);
  eq("approved with no draft row still counts the draft as done", st(life(ready, { approvedAt: "2026-11-20T10:00:00Z" }), "draft"), "done");
  eq("no Lark tracks: no Lark step", st(life(ready), "lark"), "absent");
  eq("Lark importing: current", st(life(ready, { lark: { importing: 1, complete: 2 } }), "lark"), "current");
  ok("Lark importing: says how many", /2 of 3 mic tracks/.test(life(ready, { lark: { importing: 1, complete: 2 } }).steps.find((s) => s.id === "lark").detail));
  eq("Lark complete: done", st(life(ready, { lark: { importing: 0, complete: 4 } }), "lark"), "done");
  const none = W.lessonLifecycle({ recording: null, recordingRead: "none", canListen: "yes", recordedS: null, lark: null, draft: null, approvedAt: null, runsVisible: false });
  eq("no recording: record skipped, no upload or transcribe steps", [st(none, "record"), st(none, "upload"), st(none, "transcribe")], ["skipped", "absent", "absent"]);
  const unread = W.lessonLifecycle({ recording: null, recordingRead: "unreadable", recordedS: null, lark: null, draft: null, approvedAt: null, runsVisible: false });
  ok("unreadable recording: says this account cannot read it, never 'no recording'", /cannot read/.test(unread.steps[0].detail) && !/No recording/.test(unread.steps[0].detail));
}
console.log("=== recordingRowState: one line per list row, in the lifecycle's own words ===");
{
  const row = (over, extra = {}) => W.recordingRowState(life(over, extra));
  const none = W.lessonLifecycle({ recording: null, recordingRead: "none", canListen: "yes", recordedS: null, lark: null, draft: null, approvedAt: null, runsVisible: false });
  const unread = W.lessonLifecycle({ recording: null, recordingRead: "unreadable", recordedS: null, lark: null, draft: null, approvedAt: null, runsVisible: false });
  eq("no recording: nothing to say", W.recordingRowState(none), null);
  eq("unreadable recording: nothing claimed", W.recordingRowState(unread), null);
  eq("recording now: the record step", [row({ status: "recording" }).step, row({ status: "recording" }).tone], ["record", "neutral"]);
  eq("uploading: the upload step", row({ status: "uploading" }).step, "upload");
  eq("stopped: the record step, neutral (C6, R9 Minor 5)", [row({ status: "abandoned", abandonReason: "switch_off" }).step, row({ status: "abandoned", abandonReason: "switch_off" }).tone, row({ status: "abandoned", abandonReason: "switch_off" }).stateWord], ["record", "neutral", "Stopped"]);
  eq("failed: the record step, danger", [row({ status: "abandoned", abandonReason: "never finished", recordedS: 0 }).step, row({ status: "abandoned", abandonReason: "never finished", recordedS: 0 }).tone], ["record", "danger"]);
  eq("stopped after the window with audio: queued for transcription, not failed (30 Nov 2026)", [row({ status: "abandoned", abandonReason: "stopped after the lesson window" }).step, row({ status: "abandoned", abandonReason: "stopped after the lesson window" }).detail], ["transcribe", "Waiting to be transcribed."]);
  eq("queued: the transcribe step, waiting", [row({}).step, row({}).detail], ["transcribe", "Waiting to be transcribed."]);
  eq("gone: transcribe will not happen, warn", [row({ audioDeleted: true }).step, row({ audioDeleted: true }).tone], ["transcribe", "warn"]);
  eq("transcribed: done, success, the lifecycle's sentence", [row({ hasReport: true }).step, row({ hasReport: true }).tone, row({ hasReport: true }).detail], ["transcribe", "success", "The transcript was saved."]);
  eq("a draft state never leaks into the recording line", row({ hasReport: true }, { draft: "failed" }).step, "transcribe");
  eq("Lark import under way wins over a done transcript", row({ hasReport: true }, { lark: { importing: 1, complete: 1 } }).step, "lark");
  const l = life({});
  const s = W.recordingRowState(l);
  const step = l.steps.find((x) => x.id === s.step);
  eq("every word is the lifecycle's own", [s.title, s.stateWord, s.detail], [step.title, step.stateWord, step.detail]);
}

// ------------------------------------------------------------------ 2. monitor view
console.log("=== monitor view: speaker kinds stay distinct ===");
const BEE = "aaaaaaaa-0000-4000-8000-00000000000a", MAX = "bbbbbbbb-0000-4000-8000-00000000000b";
const ZOE = "cccccccc-0000-4000-8000-00000000000c", ANN = "dddddddd-0000-4000-8000-00000000000d";
const names = { [BEE]: "Bee", [MAX]: "Max", [ZOE]: "Zoe", [ANN]: "Ann" };
const nameOf = (id) => names[id] ?? "a child";
const BODY = {
  schema: "hec-lesson-monitor/1",
  lesson: { duration_s: 600, offset_s: 12, unwritten_seconds: 20 },
  notes: ["Made by the computer."],
  lines: [
    { t: 1, e: 3, text: "Good morning.", who: "T", src: "teacher" },           // teacher (lapel)
    { t: 4, e: 6, text: "I like football.", g: "G1" },                        // named (answer child)
    { t: 7, e: 9, text: "Me too!", m: MAX },                                   // tapped
    { t: 10, e: 12, text: "Red is best.", g: "G2" },                           // suggested
    { t: 13, e: 15, text: "Yes yes yes.", g: "G3", u: true },                  // several
    { t: 16, e: 18, text: "Blue.", g: "G4", src: "mic2" },                     // mic group (hint)
    { t: 19, e: 21, text: "Hmm.", f: true },                                   // unknown, faded
    { t: 22, e: 22.5, text: "" },                                              // dropped
    { t: 23, e: 25, text: "Okay class.", g: "G5" },                            // teacher by answer
    { t: 26, e: 28, text: "Not sure.", g: "G6", src: "mic3" },                 // answered unknown
  ],
  voice: { groups: [{ key: "G1" }, { key: "G2" }, { key: "G3" }, { key: "G4", mic: "mic2", seated: [ZOE, ANN] }, { key: "G5" }, { key: "G6", mic: "mic3", seated: [BEE] }] },
  unwritten: [{ t: 30, e: 50, seconds: 20 }],
  flags: [{ kind: "recorder_gap", t: 40, text: "The recorder marked a gap at 0:40." }, { kind: "room_missing", text: "Room microphone missing for this lesson." }],
  targets: { source: "teacher", words: [{ word: "football", heard: true, times: [4], teacher_mic: 0, room: 1 }, { word: "zebra", heard: false, times: [] }], structures: [{ name: "I like", count: 1, times: [4] }] },
  patterns: { questions: 3, can_cant: 0, past_ed: 1 },
  talk_time: { teacher_pct: [55, 65], others_pct: [35, 45], timeline: "TTO-", step_s: 10 },
  coverage: { room_until_s: 600, teacher_until_s: null },
  mics: {
    teacher_worn: true, engine: "lark-1", tracks: ["mic1", "mic2"],
    alignment: { reference: "room", tracks: { mic1: { track: "mic1", ok: true, method: "gcc", offset_s: 1.2345, drift_ppm: 3.1, residual_ms: 4.2, windows: 30, inliers: 28 }, mic3: { track: "mic3", ok: false, reason: "too_few_windows" } }, rejected: { mic3: "too_few_windows" } },
    speaking: { teacher_s: 300.5, children_s: { [BEE]: 40.2, [MAX]: 12 }, unknown_s: 50, overlap_s: 6.5, named_s: 52.2,
      by_mic: { mic2: { seconds: 33.3, probably: [ZOE, ANN], not_a_name: true }, mic4: { seconds: 5, probably: [], not_a_name: true } }, short_s: 1.2, short_share: 0.18 },
    map_suggestions: [{ suggested: BEE, mic: "mic1", seconds: 20, share: 0.6, board_mic: "mic3", from_s: 100 }],
    swaps: { by_voice: [{ mics: ["mic1", "mic2"], seconds: { mic1: 10, mic2: 8 } }], by_device: [], unnamed_segments: 2 },
    enrol: { turns: 2, groups: ["G9"], refused: [] },
  },
};
const GROUPS = [
  { group_key: "G1", seconds: 2, line_count: 1, suggested_student: MAX, suggested_score: 0.7, answer: "child", student_id: BEE },
  { group_key: "G2", seconds: 2, line_count: 1, suggested_student: ZOE, suggested_score: 0.6, answer: null, student_id: null },
  { group_key: "G3", seconds: 2, line_count: 1, suggested_student: null, suggested_score: null, answer: "several", student_id: null },
  { group_key: "G4", seconds: 2, line_count: 1, suggested_student: null, suggested_score: null, answer: null, student_id: null },
  { group_key: "G5", seconds: 2, line_count: 1, suggested_student: null, suggested_score: null, answer: "teacher", student_id: null },
  { group_key: "G6", seconds: 2, line_count: 1, suggested_student: null, suggested_score: null, answer: "unknown", student_id: null },
];
const mv = W.monitorView({ body: BODY, groups: GROUPS, nameOf });
eq("status ok for the known schema", mv.status, "ok");
eq("kinds per line", mv.lines.map((l) => l.speaker.kind), ["teacher", "named", "tapped", "suggested", "several", "mic", "unknown", "teacher", "unknown"]);
eq("labels: a bare name only for named and tapped; the computer's say so in words (C2)", mv.lines.map((l) => l.speaker.label),
  ["Teacher (lapel, not confirmed)", "Bee", "Max", "Maybe Zoe (computer's guess)", "Several voices", "A child at mic 2 (not named)", "Not known", "Teacher", "Not known"]);
ok("the computer's guess for a named group never shows (Max suggested, Bee named)", mv.lines[1].speaker.label === "Bee");
eq("a mic group carries its seated children as a hint only", [mv.lines[5].speaker.seated, mv.lines[5].speaker.label.includes("Zoe")], [["Zoe", "Ann"], false]);
eq("an answered 'don't know' stays unknown even with a seat hint", [mv.lines[8].speaker.kind, mv.lines[8].speaker.seated], ["unknown", []]);
eq("uncertain and faded lines as the data marks them", [mv.lines[4].uncertain, mv.lines[6].faded, mv.uncertainCount, mv.fadedCount], [true, true, 1, 1]);
eq("line time per kind is line time, by kind", mv.lineSeconds, { teacher: 4, named: 2, tapped: 2, suggested: 2, mic: 2, several: 2, unknown: 4 });
ok("strip segments come from line times and keep the kind", mv.strip.every((s) => W.SPEAKER_KINDS.includes(s.kind) && s.e >= s.t) && mv.strip[0].t === 1);
eq("every kind has a word and a meaning", W.SPEAKER_KINDS.every((k) => W.KIND_WORD[k] && W.KIND_MEANING[k]), true);

console.log("=== monitor view: the same reading as toReportView and speakerOf ===");
{
  const rv = M.toReportView(BODY);
  eq("same lines, in the same order", mv.lines.map((l) => [l.t, l.e, l.text, l.uncertain, l.faded]), rv.lines.map((l) => [l.t, l.e, l.text, l.uncertain, l.faded]));
  eq("same flags", mv.flags.map((f) => [f.kind, f.text, f.t]), rv.flags.map((f) => [f.kind, f.text, f.t]));
  eq("same target words", mv.words, rv.words);
  eq("same structures and patterns", [mv.structures, mv.patterns], [rv.structures, rv.patterns]);
  eq("same talk time", mv.talk, rv.talk);
  eq("same duration, offset, notes, bands", [mv.durationS, mv.offsetS, mv.notes, mv.bands, mv.unwrittenSeconds], [rv.durationS, rv.offsetS, rv.notes, rv.unwritten, rv.unwrittenSeconds]);
  const voices = V.lineVoices(BODY);
  const rows = new Map(GROUPS.map((g) => [g.group_key, g]));
  const map = { named: "named", teacher: "teacher", tapped: "tapped", several: "several", suggested: "suggested" };
  const theirs = voices.map((v, i) => V.speakerOf(v, rv.lines[i].teacher, rows, nameOf).kind);
  const ours = mv.lines.map((l) => l.speaker.kind);
  ok("every kind speakerOf decides, this module decides the same",
    theirs.every((k, i) => (k === null ? ["mic", "unknown"].includes(ours[i]) : map[k] === ours[i])), `${JSON.stringify(theirs)} vs ${JSON.stringify(ours)}`);
  const unworn = W.monitorView({ body: { ...BODY, mics: { ...BODY.mics, teacher_worn: false } }, groups: GROUPS, nameOf });
  const rvu = M.toReportView({ ...BODY, mics: { ...BODY.mics, teacher_worn: false } });
  eq("without teacher_worn the lapel line is not the teacher's, and talk time is absent", [unworn.lines[0].speaker.kind, unworn.talk, rvu.talk], ["unknown", null, null]);
  eq("without teacher_worn a group answered 'teacher' is still the teacher", unworn.lines[7].speaker.kind, "teacher");
  eq("unknown schema: shown with a warning, not refused", W.monitorView({ body: { ...BODY, schema: "x/2" }, groups: [], nameOf }).status, "unknown_shape");
}

console.log("=== monitor view: a child-pointing key refuses the whole body ===");
for (const key of ["student_id", "student_name", "child_id", "child_name", "speaker_name", "full_name", "Student_ID"]) {
  const deep = { ...BODY, lines: [...BODY.lines, { t: 40, e: 41, text: "x", extra: { [key]: "x" } }] };
  const v = W.monitorView({ body: deep, groups: GROUPS, nameOf });
  eq(`a "${key}" key three levels down: refused, nothing shown`, [v.status, v.refusedKey, v.lines.length, v.speaking, v.mics], ["refused", key, 0, null, null]);
}
eq("child ids as VALUES (children_s keys, suggested) are not refused", W.childPointingKey(BODY), null);
eq("a key that only contains the word is not refused", W.childPointingKey({ students_count: 3, child_ids_note: "n" }), null);

console.log("=== monitor view: seconds, mics and 'probably one of' ===");
{
  const s = mv.speaking;
  eq("children's seconds by id (never ranked by seconds)", s.childrenS, [{ childId: BEE, seconds: 40.2 }, { childId: MAX, seconds: 12 }]);
  const flipped = W.monitorView({ body: { ...BODY, mics: { ...BODY.mics, speaking: { ...BODY.mics.speaking, children_s: { [MAX]: 50, [BEE]: 3 } } } }, groups: [], nameOf });
  eq("a child with more seconds is not moved first", flipped.speaking.childrenS.map((c) => c.childId), [BEE, MAX]);
  eq("per-mic buckets are unattributed, with the board's seats as a hint", s.byMic, [{ mic: "mic2", seconds: 33.3, seatedHint: [ZOE, ANN] }, { mic: "mic4", seconds: 5, seatedHint: [] }]);
  const named = s.childrenS.map((c) => c.childId);
  ok("no seat-hint child gains seconds from a 'probably one of' bucket", !named.includes(ZOE) && !named.includes(ANN));
  const total = s.childrenS.reduce((n, c) => n + c.seconds, 0);
  eq("children's seconds add up to named_s only, never named_s + by_mic", Math.round(total * 10) / 10, s.namedS);
  // A child who is BOTH named by voice and seated at a mic bucket: the bucket's seconds stay unattributed.
  const both = W.monitorView({ body: { ...BODY, mics: { ...BODY.mics, speaking: { ...BODY.mics.speaking, by_mic: { mic1: { seconds: 99, probably: [BEE], not_a_name: true } } } } }, groups: [], nameOf });
  eq("a seated child who is also named keeps only the named seconds", both.speaking.childrenS.find((c) => c.childId === BEE).seconds, 40.2);
  eq("teacher, unknown, overlap, short share read as stored", [s.teacherS, s.unknownS, s.overlapS, s.shortS, s.shortShare], [300.5, 50, 6.5, 1.2, 0.18]);
  eq("junk ids in children_s are dropped", W.monitorView({ body: { ...BODY, mics: { speaking: { children_s: { "not-an-id": 9 } } } }, groups: [], nameOf }).speaking.childrenS, []);
  const m = mv.mics;
  eq("mic part: engine, tracks, reference", [m.engine, m.tracks, m.reference, m.teacherWorn], ["lark-1", ["mic1", "mic2"], "room", true]);
  eq("alignment fits as stored, a rejected track with its reason", m.fits.map((f) => [f.track, f.ok, f.residualMs, f.reason]), [["mic1", true, 4.2, null], ["mic3", false, null, "too_few_windows"]]);
  eq("rejected map", m.rejected, { mic3: "too_few_windows" });
  eq("swaps and unnamed segments", [m.swapsByVoice, m.swapsByDevice, m.unnamedSegments], [[{ mics: ["mic1", "mic2"], seconds: { mic1: 10, mic2: 8 } }], [], 2]);
  eq("map suggestions keep the child id as a value", m.mapSuggestions, [{ childId: BEE, mic: "mic1", seconds: 20, share: 0.6, boardMic: "mic3", fromS: 100 }]);
  // 11 Dec 2026: the engine says when the teacher's microphone cannot be gone by, and why; the page says it in words.
  eq("a worn teacher's mic has no reason, and the line says lines are shown", [m.teacherMicReason, /are shown\.$/.test(W.teacherMicLine(m))], [null, true]);
  const micsOf = (mics) => W.monitorView({ body: { ...BODY, mics: { ...BODY.mics, ...mics } }, groups: [], nameOf }).mics;
  const silent = micsOf({ teacher_worn: false, settings: { teacher_ref: { ok: false, reason: "silent", sound_share: 0, teacher_s: 0 } } });
  eq("a silent teacher's mic: the reason is read", [silent.teacherWorn, silent.teacherMicReason], [false, "silent"]);
  ok("... and the line says it sent no sound and what to check", /sent no sound for most of this lesson, so teacher lines and talk time are left out\. Before the next lesson, check/.test(W.teacherMicLine(silent)));
  ok("no recording from the teacher's mic is said", /has no recording from the teacher's microphone/.test(W.teacherMicLine(micsOf({ teacher_worn: false, settings: { teacher_ref: { ok: false, reason: "no_track" } } }))));
  for (const reason of ["not_measured", "little_speech"])
    ok(`${reason}: the mic hardly picked up the teacher`, /hardly picked up the teacher in this lesson/.test(W.teacherMicLine(micsOf({ teacher_worn: false, settings: { teacher_ref: { ok: false, reason } } }))));
  const older = micsOf({ teacher_worn: false });
  eq("an older report (no reason stored) keeps the old sentence", [older.teacherMicReason, W.teacherMicLine(older)], [null, "The report does not say the teacher wore the lapel microphone, so teacher lines and talk time are left out."]);
  eq("a reason the page does not know, or one beside teacher_worn true, is not shown", [micsOf({ teacher_worn: false, settings: { teacher_ref: { reason: "<b>x</b>" } } }).teacherMicReason, micsOf({ teacher_worn: true, settings: { teacher_ref: { reason: "silent" } } }).teacherMicReason], [null, null]);
  eq("no mics part: null, never an empty 'healthy' part", W.monitorView({ body: { schema: "hec-lesson-monitor/1", lines: [] }, groups: [], nameOf }).mics, null);
  eq("coverage as stored, null kept null", mv.coverage, [{ key: "room_until_s", value: 600 }, { key: "teacher_until_s", value: null }]);
}

console.log("=== playback helpers ===");
{
  const lines = mv.lines;
  eq("active line inside a line", W.activeLineIndex(lines, 5), 1);
  eq("between lines: none", W.activeLineIndex(lines, 3.5), -1);
  eq("before the first and with no time: none", [W.activeLineIndex(lines, 0), W.activeLineIndex(lines, null)], [-1, -1]);
  const chunks = [{ storage_path: "a", t_start_ms: 0, t_end_ms: 60000 }, { storage_path: "b", t_start_ms: 60000, t_end_ms: 120000 }];
  eq("a moment in the second chunk, through the offset", W.chunkIndexAt(chunks, 12, 50), { index: 1, at: 2 });
  eq("a moment past the kept audio: null", W.chunkIndexAt(chunks, 12, 500), null);
  eq("lesson time back from a chunk position", W.lessonTimeOf(chunks, 12, 1, 2), 50);
  const mc = M.chunkAt(chunks, 12, 50);
  eq("the same chunk and position as lessonMonitor.chunkAt", [chunks[W.chunkIndexAt(chunks, 12, 50).index].storage_path, W.chunkIndexAt(chunks, 12, 50).at], [mc.path, mc.at]);
  eq("staff roles", [W.isStaffRole("admin"), W.isStaffRole("teacher"), W.isStaffRole("family"), W.isStaffRole("student"), W.isStaffRole(null)], [true, true, false, false, false]);
}

// ------------------------------------------------------------------ round 2 (R1 review, lead's rulings 1-5)
console.log("=== round 2: who may see recordings (class_recordings_read = recorder_can_listen) ===");
const T_ME = "11111111-0000-4000-8000-000000000001", T_COVER = "22222222-0000-4000-8000-000000000002", T_OTHER = "33333333-0000-4000-8000-000000000003";
const facts = (over = {}) => ({
  isAdmin: false, callerTeachers: [{ id: T_ME, active: true }], sessionTeacherId: T_ME,
  classTeacherIds: [T_ME], classDefaultTeacherId: T_ME, lessonDate: "2026-11-20", today: "2026-11-29", reportDays: 30, ...over,
});
{
  eq("admin: may listen", W.canListenFor(facts({ isAdmin: true, callerTeachers: [] })), "yes");
  eq("the session's own teacher: may listen", W.canListenFor(facts()), "yes");
  eq("a standing teacher (default teacher) of a covered lesson: may listen",
    W.canListenFor(facts({ sessionTeacherId: T_COVER, classTeacherIds: [T_ME], classDefaultTeacherId: T_ME })), "yes");
  eq("a weekly-slot teacher, ids compared without case", W.canListenFor(facts({ sessionTeacherId: T_COVER, classTeacherIds: [T_OTHER, T_ME.toUpperCase()], classDefaultTeacherId: T_OTHER })), "yes");
  eq("a teaching assistant (no teacher row): may not listen", W.canListenFor(facts({ callerTeachers: [], sessionTeacherId: T_COVER, classTeacherIds: [T_COVER] })), "no");
  eq("another class's teacher: may not listen", W.canListenFor(facts({ sessionTeacherId: T_COVER, classTeacherIds: [T_OTHER], classDefaultTeacherId: T_OTHER })), "no");
  eq("an archived teacher row does not count", W.canListenFor(facts({ callerTeachers: [{ id: T_ME, active: false }] })), "no");
  eq("own teacher rows unreadable: cannot tell", W.canListenFor(facts({ callerTeachers: null })), "unknown");
  eq("not the session's teacher, class row unreadable: cannot tell", W.canListenFor(facts({ sessionTeacherId: T_COVER, classTeacherIds: null })), "unknown");
  eq("classTeacherIdsOf reads default and weekly slots", W.classTeacherIdsOf({ default_teacher_id: T_ME, schedule_template: { weeklySlots: [{ teacherId: T_COVER }, { day: 2 }] } }), [T_ME, T_COVER]);
  eq("classTeacherIdsOf: no row is unknown, not empty", W.classTeacherIdsOf(null), null);

  const empty = (canListen) => W.lessonLifecycle({ recording: null, recordingRead: "none", canListen, recordedS: null, lark: null, draft: null, approvedAt: null, runsVisible: false });
  const ta = empty("no"), unsure = empty("unknown"), dflt = W.lessonLifecycle({ recording: null, recordingRead: "none", recordedS: null, lark: null, draft: null, approvedAt: null, runsVisible: false });
  for (const [name, l] of [["a login that may not listen", ta], ["a login the page cannot place", unsure], ["no canListen given", dflt]]) {
    ok(`${name}: never "nothing was recorded"`, l.steps.every((s) => !/No recording was made|Nothing was recorded|no recording for this lesson/i.test(`${s.detail} ${s.next ?? ""}`)));
    eq(`${name}: the record step is "not visible", nothing more`, [l.steps.length > 0 && l.steps[0].state, st(l, "upload"), st(l, "transcribe")], ["hidden", "absent", "absent"]);
    eq(`${name}: no paste offered, no list line`, [l.canPaste, W.recordingRowState(l)], [false, null]);
    ok(`${name}: says who recordings open for`, l.steps[0].detail.includes(W.RECORDINGS_OPEN_FOR));
  }
  eq("recordingSeen: hidden for a login that may not listen, unknown when the page cannot tell, none when it could", [ta.recordingSeen, unsure.recordingSeen, empty("yes").recordingSeen], ["hidden", "unknown", "none"]);
  ok("cannot tell: says so", /cannot tell whether this lesson was recorded/.test(unsure.steps[0].detail));
  eq("only a login that may listen hears 'No recording was made'", empty("yes").steps[0].detail, "No recording was made for this lesson.");
  eq("an unreadable read stays unreadable whatever canListen says", W.lessonLifecycle({ recording: null, recordingRead: "unreadable", canListen: "yes", recordedS: null, lark: null, draft: null, approvedAt: null, runsVisible: false }).recordingSeen, "unreadable");
}

console.log("=== round 2: could this login read the report (lesson_monitor_can_read_report) ===");
{
  eq("own teacher inside 30 days: could read", W.reportReadableFor(facts()), "yes");
  eq("own teacher after 30 days: could not", W.reportReadableFor(facts({ lessonDate: "2026-10-20" })), "no");
  eq("own teacher on day 30 exactly: could read", W.reportReadableFor(facts({ lessonDate: "2026-10-30" })), "yes");
  eq("standing teacher, a cover teacher's lesson (the cover's report): could not",
    W.reportReadableFor(facts({ sessionTeacherId: T_COVER, classTeacherIds: [T_ME], classDefaultTeacherId: T_ME })), "no");
  eq("admin, not the lesson's teacher: could not", W.reportReadableFor(facts({ isAdmin: true, callerTeachers: [], sessionTeacherId: T_COVER })), "no");
  eq("admin who teaches the lesson: could read", W.reportReadableFor(facts({ isAdmin: true })), "yes");
  eq("no session teacher, caller is the class's default teacher: could read", W.reportReadableFor(facts({ sessionTeacherId: null })), "yes");
  eq("a teaching assistant: could not", W.reportReadableFor(facts({ callerTeachers: [], sessionTeacherId: T_COVER, classTeacherIds: [T_COVER] })), "no");
  eq("own teacher rows unreadable: cannot tell", W.reportReadableFor(facts({ callerTeachers: null })), "unknown");

  const gone = (reportReadable, extra = {}) => life({ audioDeleted: true }, { reportReadable, ...extra });
  const tr = (l) => l.steps.find((s) => s.id === "transcribe");
  eq("gone, the report readable and none: 'deleted before a transcript was made'", tr(gone("yes")).detail, "The audio was deleted before a transcript was made.");
  for (const [who, rr] of [["standing teacher with a cover teacher's report", "no"], ["own teacher after 30 days", "no"], ["admin", "no"], ["cannot tell", "unknown"]]) {
    const g = gone(rr);
    ok(`gone, ${who}: never "before a transcript was made"`, !/before a transcript was made/.test(tr(g).detail));
    ok(`gone, ${who}: says the audio is deleted and no report is visible, and who can open one`,
      /audio has been deleted/.test(tr(g).detail) && /no lesson monitor report is visible to this login/.test(tr(g).detail) && tr(g).detail.includes(W.REPORTS_OPEN_FOR));
    eq(`gone, ${who}: "not visible", not "will not happen"; neutral, not warn`, [tr(g).state, g.tone], ["hidden", "neutral"]);
    eq(`gone, ${who}: the list line is the same sentence, neutral`, [W.recordingRowState(g).detail, W.recordingRowState(g).tone], [tr(g).detail, "neutral"]);
  }
  ok("the window not read: no number of days is printed (round 3)", !/\d/.test(W.REPORTS_OPEN_FOR) && /could not read how many/.test(W.REPORTS_OPEN_FOR));
  const q = life({}, { reportReadable: "no" });
  eq("queued, report not readable: no caveat (the step itself says it is not visible; round 3)", q.caveat, null);
  ok("queued, report readable: the original caveat", /cannot see the processing log, so a lesson that will not be transcribed/.test(life({}).caveat ?? ""));
  ok("round-2 sentences claim nothing about where audio goes or how long it is kept",
    [gone("no"), q, W.lessonLifecycle({ recording: null, recordingRead: "none", canListen: "no", recordedS: null, lark: null, draft: null, approvedAt: null, runsVisible: false })]
      .every((l) => l.steps.every((s) => !/laptop|never leaves|hours|overnight|tonight/i.test(`${s.detail} ${s.next ?? ""}`)) && !/laptop|hours/i.test(l.caveat ?? "")));
}

console.log("=== round 2: Next, not Now, for a step not started ===");
{
  const ready = { hasReport: true };
  eq("transcribed, no draft: Next: build the draft", life(ready).nextWord, "Next: build the lesson report draft.");
  eq("draft ready, not approved: Next: approve", life(ready, { draft: "ready" }).nextWord, "Next: approve the report for families.");
  eq("work under way: no Next line", life({}).nextWord, null);
  eq("every step done: no Next line", life(ready, { draft: "ready", approvedAt: "2026-11-20T10:00:00Z" }).nextWord, null);
}

console.log("=== round 2: speaking time is not a ranking ===");
{
  const s = { childrenS: [{ childId: MAX, seconds: 50 }, { childId: BEE, seconds: 3 }, { childId: ZOE, seconds: 21 }], unknownS: 40, byMic: [{ seconds: 30 }] };
  const rows = W.childSpeakingRows(s, nameOf, 600);
  eq("ordered by name, not by seconds", rows.map((r) => r.name), ["Bee", "Max", "Zoe"]);
  eq("one scale for every child: the lesson's length", rows.map((r) => r.ofLesson), [3 / 600, 50 / 600, 21 / 600]);
  ok("no child is the full bar", rows.every((r) => r.ofLesson < 1));
  eq("no lesson length: no scale at all", W.childSpeakingRows(s, nameOf, null).map((r) => r.ofLesson), [null, null, null]);
  eq("minutes and seconds", [W.clock(0), W.clock(21), W.clock(65.4), W.clock(3600)], ["0:00", "0:21", "1:05", "60:00"]);
  eq("the closed panel's summary", W.childSpeakingSummary(s), "3 children matched by voice, 1:14 in all; 0:40 not attributed");
  eq("summary with nobody matched", W.childSpeakingSummary({ childrenS: [], unknownS: null, byMic: [{ seconds: 5 }] }), "No child matched by voice; 0:05 not attributed");
  eq("a tap is 'in class', never 'by you'", [W.KIND_WORD.tapped, /you/i.test(W.KIND_MEANING.tapped)], ["Tapped in class", false]);
}

console.log("=== round 2: microphones in words ===");
{
  eq("a known reason code in words", W.alignReasonWord("too_few_windows"), "too few moments were heard on both this mic and the room");
  ok("every align.py code has words", ["track_too_short", "no_first_guess", "too_few_shared_windows", "no_line", "windows_disagree", "residual_too_large", "drift_implausible", "claps_off_the_line"]
    .every((c) => !/_/.test(W.alignReasonWord(c)) && W.alignReasonWord(c) !== "another reason the report names"));
  eq("an unknown code is never shown raw", W.alignReasonWord("weird_code_9"), "another reason the report names");
  ok("multimic.py's codes with their mic read in words (Jupiter, 1 Dec: mic 3 never uploaded)",
    ["not_uploaded_mic3", "import_unfinished_mic2", "missing_track_mic4", "seq_gap_mic1", "unconfirmed_mic3", "all_deleted_mic2"]
      .every((c) => !/_/.test(W.alignReasonWord(c)) && W.alignReasonWord(c) !== "another reason the report names"));
  eq("a mic suffix on an unknown code is still never shown raw", W.alignReasonWord("weird_mic3"), "another reason the report names");
  eq("figures rounded: offset to 0.1 s, drift whole ppm, residual 0.1 ms",
    W.fitFigures({ method: "gcc", residualMs: 4.236, driftPpm: 3.1, offsetS: 2.4113, windows: 30, inliers: 28 }),
    "matched by sound pattern, timing within 4.2 ms, clock drift 3 ppm, offset 2.4 s, 28 of 30 moments agreed");
}

console.log("=== round 2: the components keep the rulings ===");
{
  const read = (f) => { try { return readFileSync(resolve(repo, f), "utf8"); } catch { return ""; } };
  const wsx = read("src/components/lessonWorkspace/LessonWorkspace.tsx");
  const rec = read("src/components/lessonReports/LessonRecord.tsx");
  const lm = read("src/hooks/useLessonMonitor.ts");
  const cs = read("src/components/lessonWorkspace/ChildSpeaking.tsx");
  const pl = read("src/components/lessonWorkspace/ProcessingLifecycle.tsx");
  const tp = read("src/components/lessonWorkspace/TranscriptPlayer.tsx");
  const list = read("src/pages/TeacherClassReports.tsx");
  ok("LessonRecord: quietWhenEmpty is optional and off by default", /quietWhenEmpty = false/.test(rec) && /quietWhenEmpty\?: boolean/.test(rec));
  ok("the workspace passes quietWhenEmpty", /<LessonRecord[^>]*quietWhenEmpty/.test(wsx));
  ok("'No recording for this lesson' only behind recordingSeen === \"none\"", /seen === "none"\) \{\s*return <EmptyState compact kind="none" title="No recording for this lesson"/.test(wsx));
  ok("a failed voice-group read is an error with Retry", /voiceGroupsReadFailed\(groupsQ\.data\)/.test(wsx) && /groupsQ\.refetch\(\)/.test(wsx));
  // C3: VoiceGroups is mounted as its memo (StableVoiceGroups), unchanged inside.
  ok("voice groups come before speaking time on Who spoke", wsx.indexOf("<StableVoiceGroups") > 0 && wsx.indexOf("<StableVoiceGroups") < wsx.indexOf("<ChildSpeaking"));
  ok("speaking time is closed by default in the workspace", /<ChildSpeaking[^>]*collapsible=\{visible\}/.test(wsx) && /useState\(!collapsible\)/.test(cs));
  ok("useVoiceGroups reads the same table and columns", /from\("lesson_monitor_voice_groups"\)\s*\.select\("group_key, seconds, line_count, suggested_student, suggested_score, answer, student_id"\)/.test(lm));
  ok("ChildSpeaking never scales to the top child", !/Math\.max\(1, \.\.\.s\.childrenS/.test(cs) && !/bg-hec-chart-3/.test(cs));
  ok("no bar-shaped progress marker", !/w-1\/3|w-1\/6/.test(pl));
  ok("the transcript does not say it can be deleted here", !/WORDING\.readOnly/.test(tp) && /cannot be edited here/.test(tp));
  // C10 (R13 Minor 7), an intended change: "ready" wears a pen (a draft waiting for the teacher), not brass's rosette.
  ok("list: titled Lesson reports, ready is brass with a pen, a group for what needs the teacher",
    /title="Lesson reports"/.test(list) && /ready: \{ text: "Draft ready to review", tone: "brass", icon: PenLine \}/.test(list) && /Ready for you to review \(/.test(list)
      && (list.match(/<StatusBadge tone=\{LABEL\[r\.state\]\.tone\} icon=\{LABEL\[r\.state\]\.icon\}>/g) ?? []).length === 2);
  ok("the compact player is phone only and sits above the bottom bar and safe area",
    /lg:hidden/.test(read("src/components/lessonWorkspace/RecordingPanel.tsx")) && /var\(--hec-bottom-bar,0px\)\+1rem\+env\(safe-area-inset-bottom\)/.test(read("src/components/lessonWorkspace/RecordingPanel.tsx")));
}

// ------------------------------------------------------------------ round 3 (R2 review, lead's rulings 1-6)
console.log("=== round 3, ruling 1: 'the transcript remains' only with the transcript in hand ===");
{
  const VIEW_LINES = { status: "ok", lines: [{}] }, VIEW_EMPTY = { status: "ok", lines: [] }, VIEW_REFUSED = { status: "refused", lines: [] };
  eq("in hand: the report was read and holds lines", W.transcriptInHand("visible", VIEW_LINES), true);
  eq("not in hand: read but no lines", W.transcriptInHand("visible", VIEW_EMPTY), false);
  eq("not in hand: refused body", W.transcriptInHand("visible", VIEW_REFUSED), false);
  for (const a of ["none_readable", "not_own_teacher", "read_failed"]) eq(`not in hand: access ${a}`, W.transcriptInHand(a, VIEW_LINES), false);
  eq("not in hand: no view", W.transcriptInHand("visible", null), false);

  // Every audio state x what the page knows of a recording x transcript in hand.
  const AUDIO = ["present", "deleted", "none"], SEEN = ["ok", "none", "hidden", "unknown", "unreadable"];
  for (const a of AUDIO) for (const s of SEEN) for (const h of [true, false]) {
    const got = W.processingAudio(a, s, h);
    if (got === "deleted") ok(`audio ${a} / seen ${s} / in hand ${h}: "deleted" (the transcript remains) only in hand with a recording read`, h && s === "ok" && a === "deleted");
    if (got === "none") ok(`audio ${a} / seen ${s} / in hand ${h}: "no recording" only when none exists for a login that could see one`, s === "none");
    if (got === "present") ok(`audio ${a} / seen ${s} / in hand ${h}: "still kept" only from a recording row that says so`, s === "ok" && a === "present");
  }
  eq("seen hidden / unknown / unreadable: no audio line at all", ["hidden", "unknown", "unreadable"].map((s) => W.processingAudio("deleted", s, true)), [null, null, null]);

  // Every recorder state x report readable x who looks (own teacher, cover's standing teacher, admin, cannot tell),
  // as the workspace composes them: the transcribe sentence and the audio line never contradict each other.
  const WHO = [
    ["own teacher", { reportReadable: "yes", runsVisible: false }],
    ["standing teacher, a cover's lesson", { reportReadable: "no", runsVisible: false }],
    ["admin", { reportReadable: "no", runsVisible: true }],
    ["cannot tell", { reportReadable: "unknown", runsVisible: false }],
  ];
  const STATES = [["queued", {}], ["ready", { hasReport: true }], ["ready, audio deleted", { hasReport: true, audioDeleted: true }], ["gone", { audioDeleted: true }],
    ["refused", { run: { outcome: "refused", reason: "consent_missing" } }], ["failed", { status: "abandoned" }], ["uploading", { status: "uploading" }]];
  for (const [sname, over] of STATES) for (const [who, extra] of WHO) {
    const l = life(over, extra);
    const audio = over.audioDeleted ? "deleted" : "present";
    // In hand only for the own teacher whose report was read with lines (hasReport); otherwise not.
    const inHand = who === "own teacher" && !!over.hasReport;
    const line = W.processingAudio(audio, l.recordingSeen, inHand);
    const tr = l.steps.find((x) => x.id === "transcribe");
    const text = l.steps.map((x) => `${x.detail} ${x.next ?? ""}`).join(" ");
    ok(`${sname} / ${who}: never "before a transcript was made" with "the transcript remains"`, !(/before a transcript was made/.test(text) && line === "deleted"));
    ok(`${sname} / ${who}: "the transcript remains" only with the transcript in hand`, line !== "deleted" || inHand);
    ok(`${sname} / ${who}: "before a transcript was made" only where the report was readable`, !/before a transcript was made/.test(text) || extra.reportReadable === "yes");
    if (tr && /Waiting to be transcribed/.test(tr.detail)) ok(`${sname} / ${who}: "waiting" only where the report was readable`, extra.reportReadable === "yes");
  }
}

console.log("=== round 3, ruling 2: 'waiting to be transcribed' only to a login that could read the report ===");
{
  const tr = (l) => l.steps.find((s) => s.id === "transcribe");
  for (const [who, rr, runs] of [["standing teacher, a cover's lesson", "no", false], ["cannot tell", "unknown", false], ["admin", "no", true], ["no reportReadable given", undefined, false]]) {
    const l = life({}, { reportReadable: rr, runsVisible: runs });
    eq(`queued, ${who}: transcribe is "not visible", not "in progress"`, [tr(l).state, tr(l).stateWord], ["hidden", "Not visible to you"]);
    ok(`queued, ${who}: never "Waiting to be transcribed"`, !/Waiting/.test(tr(l).detail));
    ok(`queued, ${who}: says the processing state is not visible to this login`, /processing state is not visible to this login/.test(tr(l).detail));
    eq(`queued, ${who}: the header chip says so too`, l.headline, "Processing: not visible to this login");
    ok(`queued, ${who}: the chip never says "Transcribed: in progress"`, !/in progress/.test(l.headline));
    const row = W.recordingRowState(l);
    eq(`queued, ${who}: the list row is the same sentence, neutral`, [row.detail, row.tone, row.stateWord], [tr(l).detail, "neutral", "Not visible to you"]);
    eq(`queued, ${who}: no caveat repeating it`, l.caveat, null);
  }
  const own = life({});
  // C6 (R9 Minor 6), an intended change: the step is named as a noun, so the chip no longer reads as done.
  // C7 (R10 Minor 3), an intended change: nothing runs while it waits, so its word is "Waiting", never "in progress".
  eq("queued, own teacher: still 'Waiting', current, said as waiting", [tr(own).state, tr(own).detail, own.headline], ["current", "Waiting to be transcribed.", "Transcription: waiting"]);
  eq("queued, own teacher: the row says waiting", W.recordingRowState(own).detail, "Waiting to be transcribed.");
  eq("retry (admin, from the run log) is still said as read", tr(life({ run: { outcome: "failed", reason: "oom" } }, { reportReadable: "no", runsVisible: true })).state, "current");
}

console.log("=== round 3, ruling 3: the report window is read, never assumed ===");
{
  eq("reportDaysOf: a read value", W.reportDaysOf({ ok: true, data: { report_days: 7 } }), 7);
  eq("reportDaysOf: a failed read is unknown", W.reportDaysOf({ ok: false, data: null }), null);
  eq("reportDaysOf: no row is unknown", W.reportDaysOf({ ok: true, data: null }), null);
  eq("reportDaysOf: a value outside the database's 1-30 is unknown", [W.reportDaysOf({ ok: true, data: { report_days: 0 } }), W.reportDaysOf({ ok: true, data: { report_days: 45 } }), W.reportDaysOf({ ok: true, data: { report_days: "7" } })], [null, null, null]);
  eq("window 7, lesson 9 days ago: could not read (the 30-day assumption said yes)", W.reportReadableFor(facts({ reportDays: 7 })), "no");
  eq("window 7, lesson 7 days ago: could read", W.reportReadableFor(facts({ reportDays: 7, lessonDate: "2026-11-22" })), "yes");
  eq("window not read, lesson 9 days ago: cannot tell", W.reportReadableFor(facts({ reportDays: null })), "unknown");
  eq("window not read, lesson 9 days ago, no reportDays field at all: cannot tell", W.reportReadableFor({ ...facts(), reportDays: undefined }), "unknown");
  eq("window not read, lesson 31 days ago: outside every window the database allows", W.reportReadableFor(facts({ reportDays: null, lessonDate: "2026-10-29" })), "no");
  eq("window not read, lesson yesterday: inside every window the database allows", W.reportReadableFor(facts({ reportDays: null, lessonDate: "2026-11-28" })), "yes");
  eq("window not read, lesson today: inside", W.reportReadableFor(facts({ reportDays: null, lessonDate: "2026-11-29" })), "yes");
  // The false sentence the review found: window 7, lesson 9 days old, audio gone, empty report read.
  const g = life({ audioDeleted: true }, { reportReadable: W.reportReadableFor(facts({ reportDays: 7 })), reportDays: 7 });
  const t = g.steps.find((s) => s.id === "transcribe");
  ok("window 7, a 9-day-old lesson whose audio is gone: never 'deleted before a transcript was made'", !/before a transcript was made/.test(t.detail));
  ok("…and the window is named as read: 7 days", /until 7 days after the lesson/.test(t.detail));
  const u = life({ audioDeleted: true }, { reportReadable: W.reportReadableFor(facts({ reportDays: null })), reportDays: null });
  const tu = u.steps.find((s) => s.id === "transcribe");
  ok("window not read: never 'before a transcript was made', and no number of days", !/before a transcript was made/.test(tu.detail) && !/\d/.test(tu.detail));
  eq("reportsOpenFor names a read window, singular and plural", [W.reportsOpenFor(1), W.reportsOpenFor(14)],
    ["A report opens only for the lesson's own teacher, until 1 day after the lesson.", "A report opens only for the lesson's own teacher, until 14 days after the lesson."]);
  ok("reportsOpenFor without a window prints no number", [W.reportsOpenFor(null), W.reportsOpenFor(undefined), W.reportsOpenFor(Number.NaN)].every((s) => !/\d/.test(s)));
  const q = life({}, { reportReadable: "no", reportDays: null });
  ok("every round-3 sentence about the window prints no number it did not read",
    [q, u].every((l) => l.steps.every((s) => !/30 days|up to \d+/.test(`${s.detail} ${s.next ?? ""}`)) && !/30 days/.test(l.caveat ?? "")));
}

console.log("=== round 3, ruling 4: a failed draft or approval read never reads as 'none' ===");
{
  const ready = { hasReport: true };
  const st2 = (l, id) => l.steps.find((s) => s.id === id);
  const dr = life(ready, { draftRead: "failed" });
  eq("draft read failed: the step says it could not be loaded", [st2(dr, "draft").state, st2(dr, "draft").stateWord], ["unread", "Could not be loaded"]);
  ok("draft read failed: never 'No draft yet'", !/No draft yet/.test(st2(dr, "draft").detail));
  eq("draft read failed: it is the step that needs attention", dr.current.id, "draft");
  ok("draft read failed: the chip says so", /could not be loaded/.test(dr.headline));
  const ar = life(ready, { approvalRead: "failed", draft: "ready" });
  eq("approval read failed: the step says it could not be loaded", st2(ar, "approve").state, "unread");
  ok("approval read failed: never 'Not approved. Families see nothing'", !/Not approved|Families see nothing/.test(st2(ar, "approve").detail));
  ok("approval read failed: never 'Approved'", !/^Approved/.test(st2(ar, "approve").detail));
  eq("approval read failed: not the success tone", ar.tone === "success", false);
  const ignored = life(ready, { approvalRead: "failed", approvedAt: "2026-11-20T10:00:00Z", draft: "ready" });
  eq("approval read failed: an approvedAt beside it is not believed", [st2(ignored, "approve").state, ignored.tone], ["unread", "neutral"]);
  const both = life(ready, { draftRead: "failed", approvedAt: "2026-11-20T10:00:00Z" });
  eq("draft read failed but approved: the approval implies the draft", st2(both, "draft").state, "done");
  eq("both reads fine: unchanged", [st2(life(ready), "draft").detail, st2(life(ready), "approve").detail], ["No draft yet.", "Not approved. Families see nothing of this lesson's report yet."]);
}

console.log("=== round 3: microphones and the components ===");
{
  eq("align.py's methods in words", ["claps+gcc", "envelope+gcc-piecewise", "timecode+gcc", "gcc", "weird"].map(W.alignMethodWord),
    ["matched by claps, then by sound pattern", "matched by loudness, then by sound pattern, piece by piece", "matched by the timecode, then by sound pattern",
      "matched by sound pattern", "matched by another method the report names"]);
  ok("no engine word reaches a teacher", ["claps+gcc", "envelope+gcc-piecewise", "gcc-phat"].every((m) => !/gcc|phat|envelope/.test(W.alignMethodWord(m))));
  const read = (f) => { try { return readFileSync(resolve(repo, f), "utf8"); } catch { return ""; } };
  const wsx = read("src/components/lessonWorkspace/LessonWorkspace.tsx");
  const hook = read("src/hooks/useLessonWorkspace.ts");
  const rows = read("src/components/lessonWorkspace/recordingRows.ts");
  const panel = read("src/components/lessonWorkspace/RecordingPanel.tsx");
  const list = read("src/pages/TeacherClassReports.tsx");
  ok("Processing's audio line comes from processingAudio with the transcript in hand", /processingAudio\(d\.audio, d\.lifecycle\.recordingSeen, inHand\)/.test(wsx));
  ok("the player's deleted note says 'the transcript remains' only in hand", /transcriptInHand=\{inHand\}/.test(wsx) && /transcriptInHand \? AUDIO_WORDS\.deleted : null/.test(panel));
  ok("both hooks read report_days as the caller", [hook, rows].every((f) => /from\("lesson_monitor_settings"\)\.select\("report_days"\)\.eq\("id", 1\)\.maybeSingle\(\)/.test(f) && /reportDaysOf\(settings\)/.test(f)));
  ok("the workspace hook carries the draft and approval reads' failure", /draftRead: draft\.ok \? "ok" : "failed"/.test(hook) && /approvalRead: approved\.ok \? "ok" : "failed"/.test(hook));
  ok("an admin who teaches the lesson is not told 'the office cannot'", /isAdmin && reportReadable !== "yes" \? "not_own_teacher"/.test(hook));
  ok("the list throws on a failed teacher, TA, participant, draft or report read", (list.match(/must<any\[\]>\(/g) ?? []).length >= 5);
  ok("the list says when the recorder's lines could not all be loaded, with a retry", /recording\.data\?\.incomplete/.test(list) && /recording\.refetch\(\)/.test(list));
  ok("the tabs stay one row (no flex-wrap)", !/flex-wrap gap-x-4 overflow-x-visible/.test(wsx));
  ok("a recording's state is a line, not a centred EmptyState", !/<EmptyState compact kind=\{waiting \?/.test(wsx));
  ok("'Others' is not the same solid slate as 'Several voices'", !/c === "O" \? "bg-hec-ink-faint"/.test(read("src/components/lessonWorkspace/SpeakerStrip.tsx")));
}

console.log("=== the hook and the panels ===");
{
  const read = (f) => { try { return readFileSync(resolve(repo, f), "utf8"); } catch { return ""; } };
  const hook = read("src/hooks/useLessonWorkspace.ts");
  const audio = read("src/hooks/useLessonAudio.ts");
  ok("the workspace hook writes nothing", hook !== "" && !/\.(insert|update|upsert|delete)\(/.test(hook) && !/lesson_monitor_report_feedback|service_role|SERVICE_ROLE/.test(hook));
  ok("the audio hook writes nothing", audio !== "" && !/\.(insert|update|upsert|delete)\(|\.rpc\(/.test(audio));
  const child = read("src/components/lessonWorkspace/ChildSpeaking.tsx");
  ok("per-child seconds are gated on the staff role check", /isStaffRole/.test(child) && /useAuth/.test(child));
  ok("per-child seconds say they are not a measure of ability or effort", /not a measure of ability or effort/.test(child));
  const panels = ["RecordingPanel", "TranscriptPlayer", "SpeakerStrip", "ProcessingLifecycle", "MonitorFlags", "TargetWordsPanel", "MicHealth", "ChildSpeaking"]
    .map((n) => read(`src/components/lessonWorkspace/${n}.tsx`)).join("\n");
  // C4 (R7 Major 1), an intended change: the audio's journey and its deletion are now said, in the owner's facts, from ONE
  // place (MONITOR_PRIVACY in lessonMonitor.ts). No panel writes its own sentence about it.
  ok("no panel restates where audio goes or how long it is kept on its own", !/never leaves|school laptop|3 hours|kept only until|overnight|Oracle|Groq/i.test(panels));
  ok("no panel draws a waveform", !/waveform\s*=|<path[^>]*wave|peaks/i.test(panels));
}

console.log("=== C4 LI (R7 Major 1): one privacy wording, the owner's facts, on both pages ===");
{
  const read = (f) => { try { return readFileSync(resolve(repo, f), "utf8"); } catch { return ""; } };
  const P = M.MONITOR_PRIVACY;
  ok("the wording names the cloud server, the transcription services and the 3-hour deletion",
    /cloud server \(an Oracle virtual machine\)/.test(P.where) && /within a few minutes of the recording finishing/.test(P.where)
      && /Groq and Cloudflare/.test(P.where) && /due for deletion 3 hours after its report is saved/.test(P.audio)
      && /holding the lesson to add Lark mics/.test(P.audio) && /left-out mic file waits for a decision/.test(P.audio));
  const all = `${P.who} ${P.where} ${P.audio}`;
  ok("it says nothing the owner's record does not: no laptop, no night, no fixed days, no encryption, no 'never leaves'",
    !/laptop|overnight|tonight|night|30 days|\bdays\b|encrypt|never leaves/i.test(all));
  eq("a report's window only as read; none read is said as nothing",
    [M.reportsDeletedAfter(14), M.reportsDeletedAfter(1), M.reportsDeletedAfter(null), M.reportsDeletedAfter(undefined), M.reportsDeletedAfter(0), M.reportsDeletedAfter(2.5)],
    ["Reports are deleted 14 days after the lesson.", "Reports are deleted 1 day after the lesson.", null, null, null, null]);
  ok("the old wording is gone", !("forYouOnly" in M.WORDING) && !("deleted30" in M.WORDING));
  const pilot = read("src/pages/TeacherLessonReports.tsx");
  ok("the pilot reader says the three sentences and the window as read, and no fixed 30 days",
    /MONITOR_PRIVACY\.who/.test(pilot) && /MONITOR_PRIVACY\.where/.test(pilot) && /MONITOR_PRIVACY\.audio/.test(pilot)
      && /reportsDeletedAfter\(reportDays\)/.test(pilot) && /useMonitorReportDays\(\)/.test(pilot)
      && !/30 days|overnight|school laptop|the morning after/i.test(pilot));
  // C5 LI (R8 Minor 1), an intended change: the region says the same sentences, but only those that apply to the lesson
  // (audioPrivacyOf, run below), not the 3-hour deletion for every recording.
  const pl = read("src/components/lessonWorkspace/ProcessingLifecycle.tsx");
  ok("the workspace's Processing region says the same sentences, only those audioPrivacyOf says apply",
    /const privacy = audioPrivacyOf\(audio \?\? null, lifecycle, monitorOn\);/.test(pl)
      && ["where", "audio", "noReport", "noReportHere"].every((k) => new RegExp(`MONITOR_PRIVACY\\.${k} : null`).test(pl))
      && !/\{MONITOR_PRIVACY\.where\} \{MONITOR_PRIVACY\.audio\}/.test(pl));
  // C5 LI (R8 Minor 1): AGENTS' other half, and which sentences a lesson is told.
  ok("no report: the audio stays, with no number of days and no claim the owner did not make",
    /3-hour deletion does not apply/.test(P.noReport) && /not switched on for the monitor/.test(P.noReport) && /refused or failed/.test(P.noReport)
      && /No lesson monitor report is made for this lesson/.test(P.noReportHere)
      && ![P.noReport, P.noReportHere].some((s) => /laptop|overnight|\bdays?\b|encrypt|never leaves/i.test(s)));
  const steps = (record, transcribe) => ({ steps: [{ id: "record", state: record }, ...(transcribe ? [{ id: "transcribe", state: transcribe }] : [])] });
  const AP = (audio, l, on = "unknown") => W.audioPrivacyOf(audio, l, on);
  eq("deleted audio: only where it went", AP("deleted", steps("done", "done")), { where: true, afterReport: false, noReport: false, noReportHere: false });
  eq("no recording or not known: nothing", [AP("none", steps("skipped")), AP(null, steps("done", "done"))].map((x) => Object.values(x).some(Boolean)), [false, false]);
  eq("a saved report: where + the 3-hour deletion", AP("present", steps("done", "done")), { where: true, afterReport: true, noReport: false, noReportHere: false });
  eq("a stopped or failed recording: this lesson's audio stays, nothing about the monitor",
    AP("present", steps("failed", "blocked")), { where: false, afterReport: false, noReport: false, noReportHere: true });
  eq("a refused run: this lesson's audio stays", AP("present", steps("done", "blocked")), { where: false, afterReport: false, noReport: false, noReportHere: true });
  eq("a class not switched on (as read): this lesson's audio stays", AP("present", steps("done", "current"), "no"), { where: false, afterReport: false, noReport: false, noReportHere: true });
  eq("waiting, or not visible to this login: both cases with their conditions",
    [AP("present", steps("done", "current")), AP("present", steps("done", "hidden"), "yes")],
    [{ where: true, afterReport: true, noReport: true, noReportHere: false }, { where: true, afterReport: true, noReport: true, noReportHere: false }]);
  const pc = [{ class_id: "c1", enabled: true, starts_on: "2026-11-01", ends_on: null }, { class_id: "c2", enabled: false, starts_on: null, ends_on: null },
    { class_id: "c3", enabled: true, starts_on: "2026-11-10", ends_on: "2026-11-20" }];
  eq("monitorOnFor: on in its window, off when disabled or outside, unknown with no row or no read",
    [W.monitorOnFor(pc, "c1", "2026-11-29"), W.monitorOnFor(pc, "c1", "2026-10-31"), W.monitorOnFor(pc, "c2", "2026-11-29"), W.monitorOnFor(pc, "c3", "2026-11-21"),
      W.monitorOnFor(pc, "c3", "2026-11-15"), W.monitorOnFor(pc, "c9", "2026-11-15"), W.monitorOnFor(undefined, "c1", "2026-11-29"), W.monitorOnFor(pc, null, "2026-11-29")],
    ["yes", "no", "no", "no", "yes", "unknown", "unknown", "unknown"]);
  // The step agrees with the privacy line: a waiting recording of a class not switched on says it will not be transcribed.
  const off = life({}, { monitorOn: "no" });
  const offStep = off.steps.find((s) => s.id === "transcribe");
  eq("a class not switched on: 'will not be transcribed', warn, no 'reads as waiting' caveat",
    [offStep.state, /not switched on for this class/.test(offStep.detail), off.tone, off.caveat], ["blocked", true, "warn", null]);
  eq("switch unknown or on: unchanged", [st(life({}, { monitorOn: "unknown" }), "transcribe"), st(life({}, { monitorOn: "yes" }), "transcribe"), st(life({ hasReport: true }, { monitorOn: "no" }), "transcribe")],
    ["current", "current", "done"]);
  const hk = read("src/hooks/useLessonWorkspace.ts");
  ok("the hook applies the switch from the pilot classes' cached read, through select (no new query)",
    /const pilotRows = useMyPilotClasses\(role === "teacher"\)\.data;/.test(hk) && /select: pilotRows \? withSwitch : undefined/.test(hk)
      && /lessonLifecycle\(\{ \.\.\.d\.lifecycleInput, monitorOn \}\)/.test(hk));
  const ws = read("src/components/lessonWorkspace/LessonWorkspace.tsx");
  ok("the workspace passes monitorOn from the pilot classes it already reads (no new read)",
    /monitorOn=\{monitorOnFor\(pilot\.data, d\.lesson\?\.classId, d\.lesson\?\.date\)\}/.test(ws) && /const pilot = useMyPilotClasses\(role === "teacher"\);/.test(ws));
  const hook = read("src/hooks/useLessonWorkspace.ts");
  ok("the pilot's window is the workspace's own soft read of the settings (a read, as the caller)",
    /export function useMonitorReportDays/.test(hook) && (hook.match(/from\("lesson_monitor_settings"\)\.select\("report_days"\)\.eq\("id", 1\)\.maybeSingle\(\)/g) ?? []).length === 2);
}

// ------------------------------------------------------------------ Aurelia C1 LI
console.log("=== C1 LI: ?t= seek positions ===");
{
  eq("whole and decimal seconds", [W.parseSeekParam("272"), W.parseSeekParam("272.46"), W.parseSeekParam(" 12 "), W.parseSeekParam("0")], [272, 272.5, 12, 0]);
  eq("clock forms", [W.parseSeekParam("4:32"), W.parseSeekParam("72:05"), W.parseSeekParam("1:02:05")], [272, 4325, 3725]);
  eq("nothing usable is null (the link opens at the start, as before)",
    [W.parseSeekParam(""), W.parseSeekParam(null), W.parseSeekParam(undefined), W.parseSeekParam("-5"), W.parseSeekParam("abc"),
      W.parseSeekParam("4:75"), W.parseSeekParam("1e3"), W.parseSeekParam("90000"), W.parseSeekParam("4:32:10:1")],
    [null, null, null, null, null, null, null, null, null]);
  eq("written back as whole seconds, never negative", [W.seekParamOf(272.9), W.seekParamOf(-3), W.seekParamOf(Number.NaN), W.seekParamOf(0)], ["272", "0", "0", "0"]);
  eq("a written moment reads back as itself", W.parseSeekParam(W.seekParamOf(4325.7)), 4325);
  eq("?group= takes only a voice group key", [W.groupParamOf("G3"), W.groupParamOf("G123"), W.groupParamOf("g3"), W.groupParamOf("G3\"]"), W.groupParamOf(null)],
    ["G3", "G123", null, null, null]);
}

console.log("=== C1 LI: four kinds of speech, never a suggestion as a name ===");
{
  const cls = mv.lines.map((l) => W.speakerClassOf(l.speaker));
  eq("each line's class", cls, ["suggested", "confirmed", "confirmed", "suggested", "overlap", "suggested", "unknown", "confirmed", "unknown"]);
  eq("who decided each line", mv.lines.map((l) => l.speaker.by), ["computer", "person", "person", "computer", "person", "computer", "none", "person", "person"]);
  ok("the computer's guess is never confirmed", mv.lines.every((l) => l.speaker.kind !== "suggested" || W.speakerClassOf(l.speaker) === "suggested"));
  ok("a mic group (seated children are a hint) is never confirmed", mv.lines.every((l) => l.speaker.kind !== "mic" || W.speakerClassOf(l.speaker) === "suggested"));
  ok("the teacher's lapel alone is the computer's; the teacher's own answer is confirmed",
    W.speakerClassOf(mv.lines[0].speaker) === "suggested" && W.speakerClassOf(mv.lines[7].speaker) === "confirmed");
  eq("several voices are overlapping, whoever answered", W.speakerClassOf({ kind: "several", by: "person" }), "overlap");
  eq("counts per class add up to the lines", Object.values(W.classCounts(mv.lines)).reduce((a, b) => a + b, 0), mv.lines.length);
  eq("counts per class", W.classCounts(mv.lines), { confirmed: 3, suggested: 3, unknown: 2, overlap: 1 });
  eq("every class has a word and a meaning, all distinct", new Set(W.SPEAKER_CLASSES.map((c) => W.CLASS_WORD[c])).size === 4 && W.SPEAKER_CLASSES.every((c) => W.CLASS_MEANING[c].length > 20), true);
  eq("'Answer this voice' only on a group nobody answered", mv.lines.map((l) => W.canAnswerLine(l.speaker)),
    [false, false, false, true, false, true, false, false, false]);
}

console.log("=== C1 LI: missing timestamps are said, never invented ===");
{
  const v = W.monitorView({ body: { schema: "hec-lesson-monitor/1", lines: [
    { t: 1, e: 2, text: "Timed." }, { text: "No time here.", g: "G2" }, { t: 5, text: "No end." }, { t: null, text: "" },
  ] }, groups: GROUPS, nameOf });
  eq("timed lines keep toReportView's filter and order", v.lines.map((l) => [l.i, l.text]), [[0, "Timed."], [1, "No end."]]);
  eq("a line with no start time is listed apart", v.untimed.map((l) => l.text), ["No time here."]);
  eq("…with its speaker still read (a guess stays a guess)", [v.untimed[0].speaker.kind, W.speakerClassOf(v.untimed[0].speaker)], ["suggested", "suggested"]);
  eq("lines with no end time are counted", v.endsMissing, 1);
  const rv = M.toReportView({ schema: "hec-lesson-monitor/1", lines: [{ t: 1, e: 2, text: "Timed." }, { text: "No time here." }, { t: 5, text: "No end." }] });
  eq("toReportView sees the same timed lines", rv.lines.length, v.lines.length);
  eq("a refused body lists nothing untimed either", W.monitorView({ body: { lines: [{ text: "x", student_id: BEE }] }, groups: [], nameOf }).untimed, []);
}

console.log("=== C1 LI: Back goes where the teacher came from, and nowhere else ===");
{
  eq("from the list with its search", W.backTargetOf({ from: "/teacher/class-reports?q=sea&class=Flyers%20Comets" }),
    { to: "/teacher/class-reports?q=sea&class=Flyers%20Comets", label: "All lesson reports" });
  eq("from the lesson monitor at a report", W.backTargetOf({ from: "/teacher/lesson-reports?report=lmr-1" }),
    { to: "/teacher/lesson-reports?report=lmr-1", label: "Back to the lesson monitor" });
  const dflt = { to: "/teacher/class-reports", label: "All lesson reports" };
  eq("anything else: the list",
    [null, undefined, "x", {}, { from: "https://example.com" }, { from: "//example.com/teacher/class-reports" }, { from: "/admin" },
      { from: "/teacher/class-reports//x" }, { from: "/teacher/class-reports#x" }, { from: 42 }].map(W.backTargetOf),
    Array(10).fill(dflt));
}

console.log("=== C1 LI: the list's search ===");
{
  const r = { className: "Flyers Comets", date: "2026-11-28" };
  ok("by class, any case", W.lessonMatches(r, "flyers") && W.lessonMatches(r, "COMETS"));
  ok("by class and date together", W.lessonMatches(r, "comets 11-28"));
  ok("a word that is not there", !W.lessonMatches(r, "kindy"));
  ok("an empty search matches", W.lessonMatches(r, "  "));
  ok("Vietnamese marks folded", W.lessonMatches({ className: "Lớp Sơn Ca Đỏ", date: "2026-11-01" }, "lop son ca do"));
}

console.log("=== C1 LI: the code keeps its promises ===");
{
  const read = (f) => { try { return readFileSync(resolve(repo, f), "utf8"); } catch { return ""; } };
  const wsx = read("src/components/lessonWorkspace/LessonWorkspace.tsx");
  const hook = read("src/hooks/useLessonWorkspace.ts");
  const audio = read("src/hooks/useLessonAudio.ts");
  const panel = read("src/components/lessonWorkspace/RecordingPanel.tsx");
  const tp = read("src/components/lessonWorkspace/TranscriptPlayer.tsx");
  const record = read("src/components/lessonReports/LessonRecord.tsx");
  ok("the body is read once: the workspace takes it from its own read", /body: unknown = seen && visible \? d\?\.report\?\.body/.test(wsx) && !/opened\.data\?\.body/.test(wsx));
  ok("the hook hands the body and first_opened_at on", /body: reportRow\.body \?\? null, firstOpenedAt: reportRow\.first_opened_at \?\? null/.test(hook));
  ok("the opened mark still goes through useReport, only for a report never opened", /useReport\(needsMark \? reportId : null\)/.test(wsx) && /d\.report\.firstOpenedAt === null/.test(wsx));
  ok("the workspace itself reaches no table or function (only the URL changes)", !/supabase|\.rpc\(|\.from\("/.test(wsx));
  ok("?t= is cued without playing or downloading", /cue\(t\)/.test(wsx) && /const cue = useCallback/.test(audio) && !/downloadChunk/.test(audio.slice(audio.indexOf("const cue = useCallback"), audio.indexOf("const play = useCallback"))));
  ok("the playhead is the element's own currentTime", /lessonTimeOf\(cs, off, loaded\.current, a\.currentTime\)/.test(audio));
  ok("the scrubber's arrows move 5 s, Page keys 30 s", /onKeyDown=\{onScrubKey\}/.test(panel) && /STEP_S = 5, PAGE_S = 30/.test(panel));
  ok("no seekable time without playable audio (plain text with the reason)", /canSeek \? \(/.test(tp) && /noSeekReason \?\? "Times cannot be played"/.test(tp));
  ok("a link's moment without audio is marked, not a playhead", /position === null && canSeek === false/.test(tp));
  ok("the parts list loading or unreadable is never 'no audio'", /: chunksQ\.isError\s*\? "unreadable"\s*: "loading"/.test(audio));
  ok("a list already read keeps playing when a later refetch fails", /: chunksQ\.data\s*\? \(chunks\.length === 0 \? "none" : "audio"\)/.test(audio));
  ok("a ?t= link waits for a Retry when the parts could not be read", /audio\.mode === "unreadable"\) \{ setReveal/.test(wsx));
  ok("'Answer this voice' only for groups Who spoke has a row for, unanswered", /answerable=\{openGroups\}/.test(wsx) && /rows\.filter\(\(g\) => !g\.answer\)/.test(wsx) && /open\.has\(line\.speaker\.group\)/.test(tp));
  ok("the legend and the filter count the lines with no time too", /classCounts\(\[\.\.\.\(view\?\.lines \?\? \[\]\), \.\.\.\(view\?\.untimed \?\? \[\]\)\]\)/.test(tp));
  ok("VoiceGroups gets the pilot's spans and plays a span to its end", /spans=\{spans\}/.test(wsx) && /audioSeek\(t, true, until\)/.test(wsx) && /play=\{playSpan\}/.test(wsx));
  ok("What was recorded never stands over nothing (said only when every read answered, C2)",
    /quietWhenEmpty && states\.allEmpty === "empty" && \(/.test(record) && /Nothing from these sources for this lesson yet/.test(record));
  ok("a failed record read offers Retry", /onRetry=\{\(\) => void q\.refetch\(\)\}/.test(record));
  ok("names are never cut in the record", !/\btruncate\b/.test(record));
}

// ------------------------------------------------------------------ Aurelia C2 (R5 review)
// Line endings as Git stores them (C8 LI): a Windows checkout with autocrlf writes CRLF, and the patterns below say "\n".
const read2 = (f) => { try { return readFileSync(resolve(repo, f), "utf8").replace(/\r\n/g, "\n"); } catch { return ""; } };
console.log("=== C2 Major 2: the four kinds apart in VISIBLE words on the chip ===");
{
  const vis = mv.lines.map((l) => W.chipWords(l.speaker).visible);
  const guess = mv.lines[3].speaker, lapel = mv.lines[0].speaker, teacher = mv.lines[7].speaker;
  ok("a guess's visible words say it is the computer's guess", /computer's guess/.test(W.chipWords(guess).visible));
  ok("a guess never shows as the bare name, nor as 'Name?'", W.chipWords(guess).visible !== "Zoe" && !/^Zoe\?$/.test(W.chipWords(guess).visible));
  eq("a guess carries no screen-reader-only class words (the visible words already say it)", W.chipWords(guess).srExtra, null);
  ok("the lapel alone reads 'lapel, not confirmed' in visible words", /lapel, not confirmed/.test(W.chipWords(lapel).visible));
  ok("a lapel-only teacher chip differs from a teacher-confirmed one", W.chipWords(lapel).visible !== W.chipWords(teacher).visible && W.chipWords(teacher).visible === "Teacher");
  // Every chip of the computer's class carries a qualifier a sighted teacher can read.
  ok("every chip the computer decided says so visibly", mv.lines.filter((l) => W.speakerClassOf(l.speaker) === "suggested")
    .every((l) => /computer's guess|not confirmed|not named/.test(W.chipWords(l.speaker).visible)));
  ok("every unknown chip reads 'Not known'; every overlap chip 'Several voices'",
    mv.lines.filter((l) => W.speakerClassOf(l.speaker) === "unknown").every((l) => W.chipWords(l.speaker).visible === "Not known")
    && mv.lines.filter((l) => W.speakerClassOf(l.speaker) === "overlap").every((l) => W.chipWords(l.speaker).visible === "Several voices"));
  ok("a confirmed chip never carries a computer qualifier", mv.lines.filter((l) => W.speakerClassOf(l.speaker) === "confirmed")
    .every((l) => !/guess|not confirmed|not named|Not known|Several voices/.test(W.chipWords(l.speaker).visible)));
  ok("a confirmed name tells a screen reader who confirmed it", /confirmed by a person/.test(W.chipWords(mv.lines[1].speaker).srExtra ?? ""));
  eq("the chips of the four classes never share visible words across classes",
    (() => { const by = {}; mv.lines.forEach((l, i) => { (by[vis[i]] ??= new Set()).add(W.speakerClassOf(l.speaker)); }); return Object.values(by).every((s) => s.size === 1); })(), true);
  const kinds = read2("src/components/lessonWorkspace/speakerKinds.tsx");
  ok("SpeakerChip renders chipWords' visible words, not a bare label or kind word", /const words = chipWords\(speaker\)/.test(kinds) && /\{words\.visible\}/.test(kinds) && !/showsName/.test(kinds));
  ok("the strip's legend says the lapel alone is the computer's too", /teacher's lapel microphone carried/.test(read2("src/components/lessonWorkspace/SpeakerStrip.tsx")));
  ok("untimed lines say '(may not be speech)' as timed rows do", (read2("src/components/lessonWorkspace/TranscriptPlayer.tsx").match(/\(may not be speech\)<span className="sr-only">/g) ?? []).length >= 2);
}

// C11 (the owner's independent review of checkpoint 13, Medium): a low-confidence line measured 4.39:1 (light) and its
// "(may not be speech)" caption 2.97:1 light, 3.98:1 dark: opacity-60 on text. Every transcript (the Recording region,
// What was recorded, the lesson monitor's reader) now draws low-confidence words in an ink token, never with opacity,
// and each token reaches 4.5:1 on every surface a transcript sits on, in the light and the dark theme (the values read
// from src/index.css, so a token change is measured here).
console.log("=== C11: low-confidence transcript lines reach 4.5:1, light and dark ===");
{
  const css = read2("src/index.css");
  const block = (start) => { const at = css.indexOf(start); return at < 0 ? "" : css.slice(at, css.indexOf("}", at)); };
  const light = block('[data-hec-theme="ivory"],\n[data-hec-theme="ivory"] [data-hec-document]');
  const dark = block('.dark[data-hec-theme="ivory"],\n.dark [data-hec-theme="ivory"] {');
  const tok = (b, name) => { const m = new RegExp(`--hec-${name}:\\s*([\\d.]+)\\s+([\\d.]+)%\\s+([\\d.]+)%`).exec(b); return m ? m.slice(1).map(Number) : null; };
  const rgb = ([h, s0, l0]) => { const s1 = s0 / 100, l1 = l0 / 100, a = s1 * Math.min(l1, 1 - l1); const f = (n) => { const k = (n + h / 30) % 12; return l1 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); }; return [f(0), f(8), f(4)]; };
  const lum = (c) => { const [r, g, b2] = c.map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b2; };
  const ratio = (fg, bg) => { const x = lum(rgb(fg)), y = lum(rgb(bg)); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const inks = ["ink-soft", "ink-faint"], grounds = ["surface", "sunken", "paper", "raised"];
  const worst = [];
  let read = 0;
  for (const [theme, b] of [["light", light], ["dark", dark]]) {
    for (const ink of inks) for (const ground of grounds) {
      const fg = tok(b, ink), bg = tok(b, ground);
      if (fg && bg) { read++; const r = ratio(fg, bg); if (r < 4.5) worst.push(`${theme} ${ink} on ${ground} ${r.toFixed(2)}`); }
    }
  }
  ok("the secondary and faint inks reach 4.5:1 on surface, sunken, paper and raised, light and dark (16 pairs read)", read === 16 && worst.length === 0, `${read} read; ${worst.join("; ")}`);
  const monitor = read2("src/lib/lessonMonitor.ts");
  ok("a line that may not be speech is drawn one way: italics in the secondary ink (FADED_LINE_CLASS)", /export const FADED_LINE_CLASS = "italic text-hec-ink-soft";/.test(monitor));
  const files = ["src/components/lessonWorkspace/TranscriptPlayer.tsx", "src/components/lessonReports/LessonRecord.tsx", "src/pages/TeacherLessonReports.tsx"];
  for (const f of files) {
    const t = read2(f).replace(/\{\/\*[\s\S]*?\*\/\}|\/\/[^\n]*/g, "");
    ok(`${f.split("/").pop()}: no opacity on a low-confidence line; FADED_LINE_CLASS for a line that may not be speech`,
      !/(faded|uncertain)[^\n]{0,80}opacity-/.test(t) && /faded (?:&&|\?) FADED_LINE_CLASS/.test(t));
    const captions = [...t.matchAll(/<span className="([^"]*)">\(may not be speech\)/g)].map((m) => m[1]);
    ok(`${f.split("/").pop()}: its "(may not be speech)" caption is in the secondary ink, with the words for a screen reader`,
      captions.length >= 1 && captions.every((c) => /\btext-hec-ink-soft\b/.test(c) && !/opacity/.test(c))
        && (t.match(/\(may not be speech\)<span className="sr-only"> \{WORDING\.fadedLine\}<\/span>/g) ?? []).length === captions.length, JSON.stringify(captions));
  }
  ok("the transcript's legend names the new cue (italics), not a fade", /In italics and "\(may not be speech\)": \{WORDING\.fadedLine\}/.test(read2(files[0])));
}

console.log("=== C2 Major 1: the player follows its element across parts ===");
{
  const F = (o = {}) => ({ paused: false, ended: false, readyState: 4, hasNext: true, switching: false, ...o });
  const R = (event, status, facts) => W.mediaEventReaction(event, status, F(facts));
  eq("the end of a part with another after it: load the next and keep playing", R("ended", "playing", { ended: true, paused: true }), { status: null, loop: "stop", next: true, failed: false });
  eq("the end of the last part: paused, the loop stops", R("ended", "playing", { ended: true, paused: true, hasNext: false }), { status: "paused", loop: "stop", next: false, failed: false });
  eq("the pause the element fires at a part's end changes nothing (ended decides)", R("pause", "playing", { ended: true, paused: true }), { status: null, loop: null, next: false, failed: false });
  eq("a pause the player did not ask for (headset, OS): paused, loop stops", R("pause", "playing", { paused: true }), { status: "paused", loop: "stop", next: false, failed: false });
  eq("the player's own pause while swapping parts changes nothing", R("pause", "loading", { paused: true, switching: true }), { status: null, loop: null, next: false, failed: false });
  eq("a pause after Pause was pressed changes nothing", R("pause", "paused", { paused: true }), { status: null, loop: null, next: false, failed: false });
  eq("an outside pause while buffering: paused", R("pause", "loading", { paused: true }).status, "paused");
  eq("buffering: loading", R("waiting", "playing").status, "loading");
  eq("stalled with data buffered: nothing changes", R("stalled", "playing", { readyState: 4 }).status, null);
  eq("stalled and starved: loading", R("stalled", "playing", { readyState: 2 }).status, "loading");
  eq("playing again after buffering: playing, the loop starts", R("playing", "loading"), { status: "playing", loop: "start", next: false, failed: false });
  eq("a play from outside (headset) after a pause: playing", R("playing", "paused").status, "playing");
  eq("'playing' while the player swaps parts waits for the player", R("playing", "loading", { switching: true }), { status: null, loop: null, next: false, failed: false });
  eq("an error mid-play: said, the loop stops", R("error", "playing", { paused: true }), { status: "error", loop: "stop", next: false, failed: true });
  eq("an error while the player loads a part is that load's to report", R("error", "loading", { switching: true }).status, null);
  eq("every element event the hook binds has a rule", W.MEDIA_EVENTS.slice().sort(), ["ended", "error", "pause", "playing", "stalled", "waiting"]);

  const P = (o) => W.playFrom({ loaded: 0, hasSrc: true, needsSeek: false, ended: false, hasNext: true, position: 42, duration: 300, ...o });
  eq("Play resumes the element where it stopped", P({}), { resume: true });
  eq("after a cue (?t= or a seek that could not load) Play loads the head's moment", P({ needsSeek: true }), { resume: false, at: 42 });
  eq("with no part loaded yet (a cold load or a reload) Play loads the head's moment", P({ loaded: -1, hasSrc: false }), { resume: false, at: 42 });
  eq("after the last part ended Play starts the lesson again", P({ ended: true, hasNext: false, position: 300 }), { resume: false, at: 0 });
  eq("an ended part with more after it (the next did not load) Play loads the head's moment", P({ ended: true, hasNext: true }), { resume: false, at: 42 });
  eq("a head at the very end starts again from 0:00", P({ loaded: -1, hasSrc: false, position: 300 }), { resume: false, at: 0 });
  eq("no head yet: from the start", P({ loaded: -1, hasSrc: false, position: null }), { resume: false, at: 0 });

  const audio = read2("src/hooks/useLessonAudio.ts");
  const panel = read2("src/components/lessonWorkspace/RecordingPanel.tsx");
  ok("the element is held by a callback ref that keeps it in state", /const ref = useCallback\(\(node: HTMLAudioElement \| null\) => \{\s*elRef\.current = node;\s*setEl\(node\);/.test(audio));
  ok("the element's events are bound in an effect keyed on the element", /el\.addEventListener\(name, handler\)/.test(audio) && /\}, \[el, loadChunk, setStatus, startAudioLoop\]\);/.test(audio));
  ok("no listener is bound by an effect that runs only on mount", !/\}, \[loadChunk\]\);/.test(audio) && !/ref\.current/.test(audio));
  ok("the bound events are the rule's own list", /MEDIA_EVENTS\.map/.test(audio) && /mediaEventReaction\(name, statusRef\.current/.test(audio));
  ok("Play asks playFrom where to start", /const from = playFrom\(/.test(audio));
  ok("the panel mounts the one <audio> with the hook's ref", /<audio ref=\{audio\.ref\}/.test(panel));
  ok("Pause during a part's download stops it starting afterwards", /if \(statusRef\.current === "loading"\) \{ token\.current\+\+; needsSeek\.current = true; \}/.test(audio));
  ok("a part that broke mid-play is reloaded by the next Play, not resumed", /if \(r\.failed\) \{ setError\(AUDIO_WORDS\.failed\); loaded\.current = -1; \}/.test(audio));
  eq("…which playFrom then reads as 'load the head's moment'", P({ loaded: -1, hasSrc: true }), { resume: false, at: 42 });
}

console.log("=== C2 Major 3: a failed read in What was recorded is not 'none' ===");
{
  const has0 = { talk: false, children: false, transcript: false };
  const ok0 = W.recordPartStates({ failed: [], has: has0 });
  eq("every read answered, nothing found: each part empty, and the record may say nothing came", [ok0.parts, ok0.allEmpty, ok0.failedWords],
    [{ talk: "empty", children: "empty", transcript: "empty" }, "empty", []]);
  const att = W.recordPartStates({ failed: ["attendance", "points"], has: { talk: false, children: true, transcript: false } });
  eq("attendance and points failed: named in words", att.failedWords, ["attendance", "points"]);
  eq("…children still shown (their rows come from the class list), other parts empty, no 'nothing came'", [att.parts, att.allEmpty],
    [{ talk: "empty", children: "shown", transcript: "empty" }, null]);
  const enr = W.recordPartStates({ failed: ["enrolments"], has: has0 });
  eq("the class list failed: Each child could not be read, never 'none'", enr.parts.children, "failed");
  eq("…and the all-empty sentence is withheld", enr.allEmpty, null);
  const mon = W.recordPartStates({ failed: ["monitor"], has: has0 });
  eq("the monitor's report failed: talk and transcript could not be read", [mon.parts.talk, mon.parts.transcript, mon.parts.children], ["failed", "failed", "empty"]);
  const legacy = W.recordPartStates({ failed: null, has: has0 });
  eq("a hook that does not report failures: unknown, never 'empty'", [legacy.parts, legacy.allEmpty],
    [{ talk: "unknown", children: "unknown", transcript: "unknown" }, "unknown"]);
  const odd = W.recordPartStates({ failed: ["something_new", "toString"], has: has0 });
  ok("a failed read this file does not know still counts, in every empty part", Object.values(odd.parts).every((s) => s === "failed") && odd.failedWords.includes("another source"));
  eq("a part with content is shown whatever failed", W.recordPartStates({ failed: ["monitor", "transcripts"], has: { talk: true, children: true, transcript: true } }).parts,
    { talk: "shown", children: "shown", transcript: "shown" });
  eq("listWords", [W.listWords([]), W.listWords(["a"]), W.listWords(["a", "b"]), W.listWords(["a", "b", "c"])], ["", "a", "a and b", "a, b and c"]);
  const record = read2("src/components/lessonReports/LessonRecord.tsx");
  ok("the record reads the hook's failed list and decides with recordPartStates", /failedReads\(d\)/.test(record) && /recordPartStates\(\{ failed, has:/.test(record));
  ok("a failed part is shown even in the workspace's quiet mode", /states\.parts\[p\] === "failed" \|\| !quietWhenEmpty/.test(record));
  ok("the failed reads are said with Retry", /Some of what was recorded could not be read/.test(record) && /onRetry=\{\(\) => void q\.refetch\(\)\}/.test(record));
  ok("without the hook's failures the all-empty line does not claim absence", /none was found, or this login could not read it/.test(record));
  ok("the record is on Aurelia parts (no shadcn Badge or Button)", !/@\/components\/ui\/(badge|button)/.test(record) && !/\bEMPTY\b/.test(record));
  ok("with failures not reported, parts left out are not claimed empty", /Parts not shown here had nothing found, or could not be read by this login/.test(record));
  // C3 (R6 Minor 4): "none", never a bare "no"; the lesson monitor's says who can open it.
  ok("the admin's source line never says 'no' for a read that failed or was not reported", /failedSet\.has\(source\) \? "could not be read" : failed === null \? "none found" : "none"/.test(record)
    && !/: "no"\)/.test(record));
  ok("the admin's lesson monitor source says only the lesson's teacher can open it", /lesson monitor: \{d\.sources\.monitor \? "yes" : failedSet\.has\("monitor"\) \? "could not be read" : "only the lesson's teacher can open it"\}/.test(record));
}

console.log("=== C2 Minors 16-17: readable dates, the pilot reader's rows and history ===");
{
  eq("lessonDay", [W.lessonDay("2026-11-29"), W.lessonDay("2026-01-05"), W.lessonDay("2026-11-29T10:00:00Z"), W.lessonDay("29/11/2026"), W.lessonDay("2026-13-01"), W.lessonDay(null)],
    ["29 Nov 2026", "5 Jan 2026", "29 Nov 2026", "29/11/2026", "2026-13-01", ""]);
  ok("the list's search finds the shown form and the stored form", W.lessonMatches({ className: "Flyers Comets", date: "2026-11-28" }, "28 nov")
    && W.lessonMatches({ className: "Flyers Comets", date: "2026-11-28" }, "2026-11-28"));
  const mon = read2("src/pages/TeacherLessonReports.tsx");
  ok("monitor rows name the class from the pilot classes already read (no new read)", /classNames\.get\(r\.class_id\)/.test(mon) && /new Map\(pilot\.map\(\(c\) => \[c\.class_id, c\.class_name\]\)\)/.test(mon));
  ok("'Not linked to a lesson' is inside the row's button, not grey text that looks pressable", /Not linked to a lesson: opens here/.test(mon) && !/Not linked to a lesson: read here/.test(mon));
  ok("'All monitor reports' goes back over the entry the list opened (marked in history state)", /\{ state: \{ \[FROM_LIST\]: true \} \}/.test(mon) && /navigate\(-1\)/.test(mon));
  ok("opening a report shows a shaped skeleton, not a spinner", !/Loader2/.test(mon) && /label="Opening the monitor report"/.test(mon));
  ok("dates are readable on the list, the monitor and the review page",
    /lessonDay\(r\.date\)/.test(read2("src/pages/TeacherClassReports.tsx")) && /lessonDay\(r\.session_date\)/.test(mon) && /lessonDay\(L\.date\)/.test(read2("src/pages/TeacherLessonReportReview.tsx")));
  ok("Rebuild is an outline action; Build report stays the primary", /variant=\{row \? "outline" : "default"\}/.test(read2("src/pages/TeacherLessonReportReview.tsx")));
}

// ------------------------------------------------------------------ Aurelia C3 (R6 review)
console.log("=== C3 Minor 3: the record's alert names only what the record shows ===");
{
  const has0 = { talk: false, children: false, transcript: false };
  const plan = W.recordPartStates({ failed: ["plan"], has: has0 });
  eq("the lesson plan failing names nothing and withholds nothing (the record shows no plan)", [plan.failedWords, plan.allEmpty, plan.parts],
    [[], "empty", { talk: "empty", children: "empty", transcript: "empty" }]);
  eq("the approved report and the draft are named as what the record shows from them, once",
    W.recordPartStates({ failed: ["approved", "draft", "notes"], has: { talk: false, children: true, transcript: false } }).failedWords,
    ["the report's notes on each child"]);
  ok("every source the record names is in words the page shows", W.RECORD_UNSHOWN_SOURCES.includes("plan") && !Object.values(W.RECORD_SOURCE_WORD).some((w) => /approved report|draft report/.test(w)));
}

console.log("=== C3 Major 1: the Report region's rules ===");
{
  eq("hanoiDateTime reads a stored moment in Hanoi (UTC+7)",
    [W.hanoiDateTime("2026-11-29T10:42:00Z"), W.hanoiDateTime("2026-12-31T17:30:00+00:00"), W.hanoiDateTime("2026-11-29T08:05:00+07:00"), W.hanoiDateTime(null), W.hanoiDateTime("not a date")],
    ["29 Nov 2026, 17:42", "1 Jan 2027, 00:30", "29 Nov 2026, 08:05", "", ""]);
  const A = await load("src/lib/lessonReportApproval.ts", "lra");
  const body = {
    lesson: { title: "Sea animals", summary: "" },
    objectives: [{ text: "Name six sea animals", met: "yes" }],
    students: [{ student_id: "kid-1", attendance: "Present", points: 3, name_moments: [{ t: 12, quote: "Zoe said dolphin" }] }],
    quiz: { title: "Quiz", questions: [{ kind: "choice", prompt: "", options: ["a", "b"], answer: "a" }] },
  };
  const d = A.readDraft(body);
  const review = { comments: {}, excluded: [], quiz: { include: true, due_date: null, points: 10, body: null } };
  const probs = A.approvalProblems(d, review);
  ok("the crafted draft has a problem of every kind", probs.length >= 4, JSON.stringify(probs));
  ok("every sentence approvalProblems says points at where it is fixed", probs.every((p) => W.problemTarget(p) !== null), JSON.stringify(probs.map((p) => [p, W.problemTarget(p)])));
  eq("problemTarget: each kind to its part, a question to its number",
    ["Keep 2 to 4 objectives.", "The lesson needs a summary.", "Accept or delete 2 name suggestions.", "A review quiz has 1 to 15 questions.", "Question 3 has no answer.", "Something new."].map((p) => W.problemTarget(p)),
    [{ part: "objectives", question: null }, { part: "lesson", question: null }, { part: "children", question: null }, { part: "quiz", question: null }, { part: "quiz", question: 3 }, null]);
  const ready = A.readDraft({ ...body, lesson: { title: "Sea animals", summary: "We named sea animals." },
    objectives: [{ text: "Name six sea animals", met: "yes" }, { text: "Use can / can't", met: "partly" }],
    students: [{ student_id: "kid-1", attendance: "Present", points: 3, name_moments: [] }, { student_id: "kid-2", attendance: "Absent", points: 0, name_moments: [] }],
    photos: [{ photo_id: "p1", share: true }, { photo_id: "p2", share: false }],
    quiz: { title: "Quiz", questions: [{ kind: "choice", prompt: "A dolphin can ___", options: ["swim", "fly"], answer: "swim" }] } });
  const r2 = { comments: {}, excluded: ["kid-2"], quiz: { include: true, due_date: "2026-12-04", points: 10, body: null } };
  eq("a ready draft has no problem", A.approvalProblems(ready, r2), []);
  const args = A.buildApproval(ready, r2, { sessionId: "ses-1", enrolled: ["kid-1", "kid-2"], workOwner: {}, lessonPhotoIds: ["p1", "p2"], model: null });
  const lines = W.approvalSummary({ children: args.p_students.length, leftOut: 2 - args.p_students.length, photos: args.p_photo_ids.length,
    quiz: args.p_quiz ? { questions: args.p_quiz.questions.length, due: r2.quiz.due_date } : null, again: false });
  // C9 (R12 Minor 9), an intended change: "their child's part", one line in the dialog's measure.
  eq("the approval dialog says what goes out, from buildApproval's own counts", lines, [
    "Each family sees the class part and their child's part.",
    "Parts go out for 1 child; 1 child is left out.",
    "1 photo is shared.",
    "The review quiz (1 question) is set as homework, due 4 Dec 2026.",
  ]);
  eq("approving again says it replaces what families see; nothing set is said as nothing",
    W.approvalSummary({ children: 0, leftOut: 0, photos: 0, quiz: null, again: true }),
    ["This replaces the report families see now.", "Each family sees the class part and their child's part.", "No child's part goes out.", "No photo is shared.", "No review quiz is set."]);
  eq("serverDetail: the message, else the code, cut; nothing gives null",
    [W.serverDetail(new Error("permission denied for table lesson_reports")), W.serverDetail({ code: "42501" }), W.serverDetail({}), W.serverDetail(null), W.serverDetail("x".repeat(400)).length],
    ["permission denied for table lesson_reports", "42501", null, null, 300]);
  eq("workspaceRegionOf: ?view= wins; a moment with no view opens the recording; else the report",
    [W.workspaceRegionOf("speakers", null), W.workspaceRegionOf(null, "4:32"), W.workspaceRegionOf("report", "4:32"), W.workspaceRegionOf(null, null), W.workspaceRegionOf("nonsense", null), W.workspaceRegionOf(null, "soon")],
    ["speakers", "recording", "report", "report", "report", "report"]);

  const page = read2("src/pages/TeacherLessonReportReview.tsx");
  // 11 Dec 2026, an intended change: "Write the children's parts again" replaces the page's edits too, so it asks the same way (a third dialog).
  ok("Build again, Write the children's parts again and Approve ask through named dialogs, never window.confirm", !/window\.confirm/.test(page) && (page.match(/<ConfirmDestructiveDialog/g) ?? []).length === 3
    && /onConfirm=\{runBuild\}/.test(page) && /onConfirm=\{runChildren\}/.test(page) && /onConfirm=\{confirmApprove\}/.test(page));
  ok("a refusal is said in the house's words; the server's own only behind Details", /throw new Error\(WORDS\.buildRefused\)/.test(page) && /throw new Error\(WORDS\.approveRefused\)/.test(page)
    && !/\$\{row\.error\}/.test(page) && !/e\?\.message/.test(page) && /<ServerDetails detail=\{row\.error\} \/>/.test(page));
  ok("the build call and its argument are unchanged", /const redo = !!approved\.data;/.test(page) && (page.match(/buildDraft\.mutateAsync\(/g) ?? []).length === 1 && /await buildDraft\.mutateAsync\(redo\);/.test(page));
  // C8 (R11 Major 1, the lead's addition), an intended change: the same arguments go with the approval time just read
  // (sendApproval: the guarded function only; C11, R14-LI-AUTH Minor 1, an intended change: the fallback to
  // approve_lesson_report on PGRST202 is gone, and the page names no other approval).
  ok("C11 Minor 1: no fallback: the page and its hook name only the guarded approval",
    !/["']approve_lesson_report["']/.test(page) && !/PGRST202|isMissingFunction/.test(page)
      && !/["']approve_lesson_report["']/.test(read2("src/hooks/useLessonReport.ts")) && !/useApproverName/.test(read2("src/hooks/useLessonReport.ts")));
  ok("the approval's arguments are built as before and sent once",
    /const args = buildApproval\(draft, review, \{\s*sessionId, enrolled: records\.data\.enrolled, workOwner: records\.data\.workOwner,\s*lessonPhotoIds: \(photos\.data \?\? \[\]\)\.map\(\(p\) => p\.id\), model: row\?\.model \?\? null,\s*\}\);\s*(?:\/\/[^\n]*\n\s*)*setApproving\(true\);\s*let sent: ApprovalSent;\s*try \{\s*sent = await approve\.mutateAsync\(\{ args, expectedApprovedAt: latest\?\.approved_at \?\? null \}\);/.test(page)
    && (page.match(/approve\.mutateAsync\(/g) ?? []).length === 1);
  ok("Absent reads red with its word", /tone=\{absent \? "danger" : "neutral"\}/.test(page) && /\/\^absent\$\/i\.test\(s\.attendance/.test(page));
  // C4 (R7 Minor 12): "no spinner" is no longer claimed from the page's source text (its dialogs spun while this passed);
  // the dialog's busy state is RENDERED below ("C4 LI: the confirm dialog's busy state, rendered").
  ok("no raw palette, no shadcn Badge, no font-mono, no card recipe, no browser-locale date",
    !/\b(text|bg|border)-(amber|red|green|blue|yellow|gray|slate|zinc|emerald|orange)-\d/.test(page)
    && !/@\/components\/ui\/badge/.test(page) && !/font-mono/.test(page) && !/const card = /.test(page) && !/toLocaleString\(\)/.test(page));
  // C6: the strip and the bar moved to components/lessonReports/ReportReadiness.tsx; the sub-line's words are reportReadiness's.
  const readinessUi = read2("src/components/lessonReports/ReportReadiness.tsx");
  // C8 (R11 Major 1), an intended change: the strip also takes the line about an approval made meanwhile. C9 (R12 Minor
  // 2), an intended change: with "Nothing was sent." after it when the page's own approval stopped for it.
  ok("the AI's text is labelled a draft until approved", /Draft written by the AI/.test(readinessUi) && /No family sees any of it until you approve\./.test(src)
    && /<ReadinessStrip readiness=\{readiness\} action=\{readinessAction\} notice=\{stripNotice\}( noticeDetail=\{stoppedForApproval \? stopDetail : null\})? \/>/.test(page));
  ok("loading is shaped, building is said in words", /<SkeletonText heading lines=\{3\} label="Loading this lesson's draft"/.test(page) && /Building the draft from the lesson's transcript/.test(page));
  ok("on a phone the approval bar takes the teacher to the first problem", /sticky bottom-0[^"]*lg:hidden/.test(readinessUi) && /onShowMe=\{\(\) => jumpTo\(problems\[0\]\)\}/.test(page));
  ok("Build and Download stand only on the Report region", /const onReport = workspaceRegionOf\(params\.get\("view"\), params\.get\("t"\)\) === "report";/.test(page) && /actions=\{onReport && /.test(page));
  ok("the inputs the navigation suite types into keep their names", /aria-label="Title"/.test(page) && /aria-label="Points"/.test(page));
  const parts = [read2("src/components/lessonReports/LessonPhotoCapture.tsx"), read2("src/components/lessonReports/LessonPlanPicker.tsx")];
  ok("the photo and plan pickers: no spinner, no window.confirm, no old tokens", parts.every((s) => !/animate-spin|Loader2|window\.confirm|muted-foreground|text-sm|text-xs/.test(s)));
  ok("the photo and plan writes are unchanged", /add\.mutateAsync\(\{ files, kind, caption \}\)/.test(parts[0]) && /remove\.mutateAsync\(p\)/.test(parts[0])
    && /add\.mutate\(pick\)/.test(parts[1]) && /remove\.mutate\(p\.id\)/.test(parts[1]));
}

console.log("=== C3 Minor 5: a Play the browser refuses is not deleted audio ===");
{
  const dom = (name) => Object.assign(new Error("x"), { name });
  eq("playRejection", [W.playRejection(dom("NotAllowedError")), W.playRejection(dom("AbortError")), W.playRejection(dom("NotSupportedError")), W.playRejection(new Error("load")), W.playRejection(null)],
    ["held", "aborted", "failed", "failed", "failed"]);
  const audio = read2("src/hooks/useLessonAudio.ts");
  ok("the held words are an instruction, not a deletion", /held: "The browser held the sound back\. Press Play again\."/.test(audio));
  ok("both play() calls tell a held Play apart, keep the part, and say it", (audio.match(/playRejection\(refused\)/g) ?? []).length === 2 && (audio.match(/setError\(AUDIO_WORDS\.held\)/g) ?? []).length === 2);
  ok("only a real failure clears the loaded part", /if \(why === "failed"\) throw refused;/.test(audio));
  ok("play reads the head from a ref and no longer changes every frame", /const head = positionRef\.current;/.test(audio) && /\}, \[seek, setStatus, startAudioLoop\]\);/.test(audio));
  ok("the panel says a held Play in ink, a failure as an alert", /audio\.error === AUDIO_WORDS\.held \?/.test(read2("src/components/lessonWorkspace/RecordingPanel.tsx")));
  ok("a voice's span end survives a held start (the next Play still stops there), and nothing else keeps it",
    (audio.match(/heldStop\.current = stopAt\.current;/g) ?? []).length === 2 && /stopAt\.current = heldStop\.current;\s*heldStop\.current = null;/.test(audio)
    && (audio.match(/heldStop\.current = null;/g) ?? []).length >= 5);
  const pilot = read2("src/pages/TeacherLessonReports.tsx");
  ok("the pilot player judges only play()'s refusal; a failed download is said as a failure",
    /const why = playRejection\(e\);/.test(pilot) && /\} catch \{\s*\/\/ The download[^\n]*\n\s*loadedPath\.current = null;\s*setError\(failed\);\s*return;/.test(pilot));
}

console.log("=== C3 review fixes: the jump lands on a field, each photo's tick has its own name ===");
{
  const page = read2("src/pages/TeacherLessonReportReview.tsx");
  ok("the jump prefers a field and never the section's own switch", /textarea:not\(\[disabled\]\)'\)\s*\?\? scope\.querySelector<HTMLElement>\("\[data-add-item\]:not\(\[disabled\]\)"\)/.test(page)
    && (page.match(/data-add-item onClick/g) ?? []).length === 2);
  ok("each photo's share tick is named by its place and caption", /srLabel=\{`Share photo \$\{i \+ 1\} of \$\{draft\.photos\.length\}/.test(page));
}

console.log("=== C5 LI (R8 Major 1, Minors 2 and 4): the report's one state; a stopped recording in words ===");
{
  const f = life({ status: "abandoned", abandonReason: "switch_off" });
  const r0 = f.steps.find((s) => s.id === "record");
  // C6 (R9 Minors 5 and 6), an intended change: its own state ("stopped"), neutral; the step named as a noun.
  eq("switched off: in words, never the code; 'Stopped', not 'Failed'; neutral; next unchanged",
    [r0.state, r0.stateWord, f.tone, r0.detail, f.headline],
    ["stopped", "Stopped", "neutral", "The recorder was switched off for this class. 50 min of audio were saved.", "Recording in class: stopped"]);
  const u = life({ status: "abandoned", abandonReason: "unspecified", recordedS: 0 });
  eq("a reason the server did not name: 'did not finish', said as failed, never printed",
    [u.steps[0].stateWord, u.steps[0].detail], ["Failed", "The recording did not finish. No audio was saved."]);
  eq("abandonWords", ["switch_off", "session_canceled", "deletion requested", "never finished", "  Switch_Off ", "<b>my words</b>", null].map((x) => W.abandonWords(x)),
    ["The recorder was switched off for this class.", "The lesson was cancelled.", "A deletion was asked for.", "The recording never finished.",
      "The recorder was switched off for this class.", "The recording did not finish.", "The recording did not finish."]);

  const R0 = { problems: 0, classList: "ready", refused: false, approvedAt: null, canEdit: true };
  const rr = (over) => W.reportReadiness({ ...R0, ...over });
  eq("readiness: what is left to fix comes first, counted", [rr({ problems: 2 }).title, rr({ problems: 1 }).title, rr({ problems: 2, refused: true, classList: "failed" }).kind, rr({ problems: 2 }).short],
    ["2 things to fix before approving", "1 thing to fix before approving", "fix", "2 to fix"]);
  // C7 (R10 Minor 2), an intended change: the bar's short form says it was refused (with "See why" beside it).
  eq("readiness: a refusal is never 'Ready'", [rr({ refused: true }).kind, rr({ refused: true }).tone, rr({ refused: true }).short], ["refused", "neutral", "Not approved yet: refused"]);
  eq("readiness: a refusal is said only once Approve can run again (the class list first)",
    [rr({ refused: true, classList: "loading" }).kind, rr({ refused: true, classList: "failed" }).kind, rr({ refused: true, classList: "lesson_failed" }).kind],
    ["list_loading", "list_failed", "lesson_failed"]);
  eq("readiness: approved, then edited here: never the green 'Approved' over changes families have not seen",
    [rr({ approvedAt: "2026-11-29T10:42:00Z", edited: true }).kind, rr({ approvedAt: "2026-11-29T10:42:00Z", edited: true }).tone, rr({ edited: true }).kind],
    ["changed", "neutral", "ready"]);
  // C6 (R9 Minor 2), an intended change: nothing is loading, so it says what Approve needs and where Try again is.
  eq("readiness: the lesson's details are needed (the header says the failure, with Try again)", [rr({ classList: "lesson_failed" }).title, rr({ classList: "lesson_failed" }).tone],
    ["Approve needs the lesson's details: press Try again above", "neutral"]);
  eq("readiness: the class list's states", ["loading", "failed", "no_lesson"].map((c) => rr({ classList: c }).kind), ["list_loading", "list_failed", "no_lesson"]);
  eq("readiness: approved says when; ready says so", [rr({ approvedAt: "2026-11-29T10:42:00Z" }).title, rr({}).title, rr({}).tone],
    ["Approved for families on 29 Nov 2026, 17:42", "Ready to approve", "success"]);
  eq("readiness: someone who cannot approve is told only whether it is approved",
    [rr({ canEdit: false, problems: 3 }).kind, rr({ canEdit: false, approvedAt: "2026-11-29T10:42:00Z" }).kind], ["not_approved", "approved"]);
  ok("readiness: 'Ready' only with nothing to fix, no refusal and the class list in hand",
    ["loading", "failed", "lesson_failed", "no_lesson"].every((c) => rr({ classList: c }).title !== "Ready to approve") && rr({ refused: true }).title !== "Ready to approve");

  const page = read2("src/pages/TeacherLessonReportReview.tsx");
  const editorAt = page.indexOf("const editor = (");
  const strip = page.indexOf("<ReadinessStrip", editorAt), fieldset = page.indexOf("<fieldset", editorAt), setupAfter = page.indexOf("{draft ? setup : null}", editorAt);
  // C8 (R11 Major 1), an intended change: the strip also says an approval made elsewhere while the page was open (C9: and
  // that nothing was sent, when the page's approval stopped for it).
  ok("with a draft the region opens with its state, then the draft, then the lesson's set-up",
    editorAt > 0 && strip > editorAt && fieldset > strip && setupAfter > fieldset
      && /\{draft \? <ReadinessStrip readiness=\{readiness\} action=\{readinessAction\} notice=\{stripNotice\}( noticeDetail=\{stoppedForApproval \? stopDetail : null\})? \/> : setup\}/.test(page));
  const ui = read2("src/components/lessonReports/ReportReadiness.tsx");
  // C8 (R11 Minor 4), an intended change: the bar's short form goes through Dated (a date never breaks).
  ok("the strip and the phone bar say one decision (reportReadiness)", /const readiness = reportReadiness\(\{/.test(page)
    && /<Dated text=\{readiness\.short\} \/>/.test(ui) && /<ReadinessStrip readiness=\{readiness\}/.test(page) && /<ApprovalBar readiness=\{readiness\}/.test(page));
  ok("after a refusal the page's error keeps no retry of its own, and the one way on says 'Try again'",
    /<ErrorState title=\{WORDS\.approveFailedTitle\}\s*body=\{<><p>\{WORDS\.approveFailedBody\}<\/p><ServerDetails detail=\{approveFailure\.detail\} \/><\/>\} \/>/.test(page)
      && /retry \? "Try again"/.test(ui));
  ok("on a phone Rebuild keeps its own width; Build report keeps the full width", /<HeaderActions compact=\{!\(canEdit && !row\)\}>/.test(page)
    && /size=\{row \? "sm" : "default"\}/.test(page));
  ok("the phone bar bleeds to both edges (the shell's and the page's gutters)", /sticky bottom-0 z-10 -mx-8 [^"]*px-8 [^"]*sm:-mx-12 sm:px-12 lg:hidden/.test(ui));
  ok("the AI label and who sees it stay in words", /Draft written by the AI/.test(ui) && /No family sees any of it until you approve\./.test(src) && /\{readiness\.sub\}/.test(ui));
  // C7 (R10 Major 2): it also waits until it is known whether the report was already approved.
  ok("the strip's Approve is an outline that waits for the class list (one filled button per region)",
    /<ApproveButton outline again=\{!!approved\.data\}[^>]*\n?\s*disabled=\{classList !== "ready" \|\| !approvalKnown\}/.test(page));
  ok("an edit sets 'changed'; loading a run and approving clear it",
    /const edit = \(fn: \(d: Draft\) => void\) => \{\s*setTouched\(true\);/.test(page) && /setReview=\{changeReview\}/.test(page)
      && (page.match(/setTouched\(false\)/g) ?? []).length === 2 && /edited: touched/.test(page));
}

console.log("=== C6 LI (R9-LI-AUTH): the phone's approval, rebuilt after approval, one sub-line, a stopped recording, Now: ===");
{
  const R0 = { problems: 0, classList: "ready", refused: false, approvedAt: null, canEdit: true };
  const rr = (over) => W.reportReadiness({ ...R0, ...over });
  const AT = "2026-11-29T10:42:00Z", LATER = "2026-11-30T02:00:00Z";
  // Minor 3
  eq("readiness: what is left to fix is warn, never danger; the failures stay danger",
    [rr({ problems: 2 }).tone, rr({ classList: "failed" }).tone, rr({ classList: "no_lesson" }).tone], ["warn", "danger", "danger"]);
  // Minor 1
  const reb = rr({ approvedAt: AT, draftAt: LATER });
  // C9 (R12 Minor 5), an intended change: a rebuilt draft is always the lost case, so the title says what approving does
  // ("approve again to share it" invited the loss the bar under it warned about).
  eq("readiness: a draft rebuilt after the approval is 'changed', worded as rebuilt, never the green Approved",
    [reb.kind, reb.tone, reb.title, reb.short], ["changed", "neutral", "Rebuilt: approving replaces the approved report", "Rebuilt, not shared yet"]);
  // C7 (R10 Major 2), an intended change: and what approving again would do to it. C8 (R11 Minors 2 and 4), an intended
  // change: "this draft" once, "version" for what families see, and "any corrections" (the page cannot know there were).
  // C9 (R12 Minor 5), an intended change: the loss in its one sentence (LOSS_WORDS), the title saying it replaces.
  eq("…and says what families see instead", reb.sub,
    `Families see the version approved on 29 Nov 2026, 17:42. ${W.LOSS_WORDS}`);
  eq("readiness: a draft written before (or at) the approval, or of unknown time, is approved",
    [rr({ approvedAt: AT, draftAt: AT }).kind, rr({ approvedAt: AT, draftAt: "2026-11-28T10:00:00Z" }).kind, rr({ approvedAt: AT, draftAt: null }).kind, rr({ approvedAt: AT, draftAt: "soon" }).kind],
    ["approved", "approved", "approved", "approved"]);
  eq("readiness: edits on a rebuilt draft are still 'rebuilt' (families have seen none of it)", rr({ approvedAt: AT, draftAt: LATER, edited: true }).title,
    "Rebuilt: approving replaces the approved report");
  eq("readiness: approved on this page from the rebuilt draft: approved, before the approval time is read again (code review)",
    [rr({ approvedAt: AT, draftAt: LATER, approvedHere: true }).kind, rr({ approvedAt: AT, draftAt: LATER, approvedHere: true }).sub.startsWith("Families see this version.")], ["approved", true]);
  eq("readiness: a TA is told a rebuilt draft is not shared", [rr({ canEdit: false, approvedAt: AT, draftAt: LATER }).kind, rr({ canEdit: false, approvedAt: AT, draftAt: LATER }).title],
    ["changed", "Rebuilt since it was approved: not shared with families yet"]);
  // C7 (R10 Major 2), an intended change: "not the approved version", and that nothing here needs approving.
  // C8 (R11 Minor 2), an intended change: "any corrections", never a claim that there were some.
  // C9 (R12 Minors 5 and 9), an intended change: the corrections clause (which read as a question) is gone from here: what a
  // change would lose is said where it would happen, in the one loss sentence (Approve and share's note, the changed state).
  ok("readiness: a reopened approved report says the page holds the AI's draft; approved on this page, that families see this version",
    /^This page shows the AI's draft, not the version families see\. Nothing here needs approving\.$/.test(rr({ approvedAt: AT }).sub)
      && /^Families see this version\./.test(rr({ approvedAt: AT, approvedHere: true }).sub)
      && /^This page shows the AI's draft/.test(rr({ approvedAt: AT, canEdit: false }).sub));
  // Minor 2
  const subs = [rr({}), rr({ problems: 1 }), rr({ refused: true }), rr({ classList: "failed" }), rr({ classList: "lesson_failed" }), rr({ canEdit: false })].map((x) => x.sub);
  ok("readiness: the sub-line never says 'Not approved' again", subs.every((s) => !/not approved/i.test(s)), JSON.stringify(subs));
  eq("readiness: approving AGAIN refused is not 'not approved yet'", [rr({ refused: true, approvedAt: AT }).title, rr({ refused: true }).title],
    ["Not approved again: the last try was refused", "Not approved yet: the last try was refused"]);
  // Minors 5 and 6
  eq("steps are named as nouns", Object.values(W.STEP_TITLE), ["Recording in class", "Upload", "Lark mics", "Transcription", "Lesson report draft", "Approval for families"]);
  ok("no lifecycle headline uses a past participle as a step's name", [life({}), life({ status: "recording" }), life({ status: "uploading" }), life({ audioDeleted: true })]
    .every((l) => !/^(Recorded in class|Uploaded|Transcribed|Approved for families):/.test(l.headline)));
  const sw = life({ status: "abandoned", abandonReason: "switch_off" });
  // C8 (R11 Minor 3), an intended change: the 50 minutes saved reached the server; "nothing is uploaded" is said only
  // when nothing was saved (the case below with recordedS 0). C9 (R12 Minor 9), an intended change: the sentence says when.
  eq("a stopped recording: its own words after the stop, never 'a failed recording'",
    [sw.steps.find((s) => s.id === "upload").detail, sw.steps.find((s) => s.id === "transcribe").detail],
    ["50 min reached the server before the recorder was stopped; nothing more is uploaded.", "A stopped recording is not transcribed."]);
  eq("a stopped recording with nothing saved: nothing was uploaded",
    life({ status: "abandoned", abandonReason: "switch_off", recordedS: 0 }).steps.find((s) => s.id === "upload").detail, "Nothing is uploaded after the recorder was stopped.");
  ok("a stopped recording: no step says 'failed'", sw.steps.every((s) => !/fail/i.test(`${s.stateWord} ${s.detail}`)));
  eq("a stopped recording: only this lesson's no-report line", W.audioPrivacyOf("present", sw, "unknown"), { where: false, afterReport: false, noReport: false, noReportHere: true });
  const swOk = life({ status: "abandoned", abandonReason: "switch_off" }, { draft: "ready", approvedAt: "2026-11-20T10:00:00Z" });
  eq("a stopped recording whose report (from a pasted transcript) is approved: a success, every step done (code review)",
    [swOk.tone, swOk.current, swOk.headline], ["success", null, "Every step is done"]);
  eq("a stopped recording, not approved: the stop is the step to see, neutral, never the warn of the transcript after it",
    [sw.current.id, sw.tone], ["record", "neutral"]);
  const nf = life({ status: "abandoned", abandonReason: "never finished", recordedS: 0 });
  eq("a recording that failed keeps its words and its X", [st(nf, "record"), nf.steps.find((s) => s.id === "upload").detail], ["failed", "Nothing more is uploaded for a failed recording."]);
  eq("runFailedWords: known codes in words, anything else 'did not finish', never printed",
    ["error_timeouterror", "chunk_hash_mismatch", "ERROR_MEMORYERROR", "oom", "<b>x</b>", null].map((x) => W.runFailedWords(x)),
    ["The last attempt did not finish: it took too long.", "The last attempt did not finish: a piece of the audio did not match what was uploaded.",
      "The last attempt did not finish: the computer ran out of memory.", "The last attempt did not finish.", "The last attempt did not finish.", "The last attempt did not finish."]);
  const rt = life({ run: { outcome: "failed", reason: "error_keyerror" } }, { runsVisible: true });
  ok("a failed run: the step never prints the run's code", !/error_keyerror|\(/.test(rt.steps.find((s) => s.id === "transcribe").detail));
  eq("nowWords: the step's own words, read on from 'Now:'",
    [W.nowWords({ detail: "Waiting to be transcribed.", next: "The transcript appears here once it is saved." }), W.nowWords({ detail: "A draft is ready.", next: null }), W.nowWords({ detail: "2 of 3 mic tracks imported.", next: null })],
    ["waiting to be transcribed. The transcript appears here once it is saved.", "a draft is ready.", "2 of 3 mic tracks imported."]);
  const pl = read2("src/components/lessonWorkspace/ProcessingLifecycle.tsx");
  ok("Processing: 'Now:' is followed by the step's own words, never its name", /<span className="font-semibold">Now:<\/span> \{nowWords\(cur\)\}/.test(pl) && !/Now: \{cur\.title\}/.test(pl));
  ok("Processing: a stopped step has a stop mark in quiet ink", /stopped: \{ icon: CircleStop, cls: "text-hec-ink-soft" \}/.test(pl));
  ok("refusal and switch sentences read on from 'Now:' (no second colon)", /It will not be transcribed, because/.test(src) && !/It will not be transcribed: /.test(src));

  // Major 1
  const page = read2("src/pages/TeacherLessonReportReview.tsx");
  const ui = read2("src/components/lessonReports/ReportReadiness.tsx");
  // C7 (R10 Minor 8), an intended change: the bar pins from the first phone screen, so "Go to Approve" offered Approve a
  // second way; it is gone. "See why" keeps the jump (goToApprove), from the strip and from the bar.
  ok("Major 1 / C7 Minor 8: no 'Go to Approve'; 'See why' (strip and bar) keeps the jump to the Approve section",
    !/Go to Approve<\/QuietAction>/.test(page) && /readiness\.kind === "ready" \|\| readiness\.kind === "changed"/.test(page)
      && /const goToApprove = \(\) => \{ goToSection\(APPROVE_SECTION_ID, smoothJump\); \};/.test(page) && /onSeeWhy=\{goToApprove\}/.test(page));
  ok("Major 1: the bar is sticky to the bottom below lg, above the safe area, and the classroom-tools tab rises above it",
    /data-tools-clear=""/.test(ui) && /sticky bottom-0 [^"]*pb-\[calc\(0\.75rem\+env\(safe-area-inset-bottom\)\)\][^"]*lg:hidden/.test(ui));
  ok("Major 1: the links go to the Approve section by its one id", /<EditorSection id=\{APPROVE_SECTION_ID\} title="Approve and share"/.test(page) && /export const APPROVE_SECTION_ID = "lr-approve";/.test(ui));
  // The root of Major 1 is the lead's (Layout.tsx): an overflow on <main> makes it the bar's scrollport, so it never pins.
  // This case fails until that change is in the code it runs on.
  const layout = read2("src/components/Layout.tsx");
  // The lead's change writes it "min-w-0 flex-1 overflow-x-clip ..." (81ca7578): read the ivory <main>'s classes whatever comes first.
  const ivoryMain = /className=\{ivory \? "([^"]*\bflex-1\b[^"]*)"/.exec(layout)?.[1] ?? "";
  ok("Major 1 (Layout, the lead's change): the shell's <main> is not a scroll container, so the phone bar pins to the screen",
    !!ivoryMain && !/\boverflow-(?:auto|scroll|hidden|y-auto|y-scroll|y-hidden|x-auto|x-scroll|x-hidden)\b/.test(ivoryMain), ivoryMain);
  // Minors 4, 7, 2, 1
  ok("Minor 4: the strip's state changes at once (no colour cross-fade)", /"space-y-2 rounded-hec-md border p-4 transition-none"/.test(ui)
    // C7: the bar's "replaces" line is said at once too (the definition, the strip's title, the bar's status, that line).
    // C8 (R11 Major 1), an intended change: and the strip's line about an approval made meanwhile (five uses).
    && /const AT_ONCE = "transition-none \[&_\*\]:transition-none";/.test(ui) && (ui.match(/AT_ONCE/g) ?? []).length === 5);
  // C9 (R12 Minors 4 and 8), intended changes: the strip's "See why" is desktop-only (the bar's is the one below lg), and
  // the dialog says "Try again" only while the refusal stands over the approval read now (refusedNow).
  ok("Minor 7: after a refusal the strip has 'See why', and the dialog's own button says 'Try again'",
    /<span className="hidden flex-wrap items-center gap-x-3 gap-y-1 lg:flex">\s*\{stripApprove\}\s*<QuietAction onClick=\{goToApprove\}>See why<\/QuietAction>/.test(page)
      && /actionLabel=\{refusedNow \? "Try again"/.test(page)
      && /Try again now, or press Not yet to read the details on the page\./.test(page));
  ok("Minor 2: a failed lesson read leaves the header's description empty; nothing says 'Waiting for the lesson's details'",
    /lesson\.isError \? undefined : "Lesson not found"/.test(page) && !/Waiting for the lesson's details/.test(page + ui + src));
  // C8 (R11 Major 1), an intended change: "approved here" holds only while the approval read is this page's own.
  ok("Minor 1: the page passes when its draft was written and whether it was approved here", /edited: touched, draftAt,/.test(page)
    && /approvedHere: approvedHereNow \}\);/.test(page)
    && /setDraftAt\(row\.finished_at \?\? null\);/.test(page) && /setApprovedHere\(true\);/.test(page));
  ok("Minor 3: the Approve section's list of fixes is warn too", /text-hec-small font-medium text-hec-warn/.test(page) && !/font-medium text-hec-danger/.test(page));
}

// C4 LI (R7 Minors 1 and 12): the real ConfirmDestructiveDialog, rendered in jsdom with a handler that has not answered.
// Its busy button must SAY the busy label (not a spinner over hidden words), be named by it, and stay open on a refusal.
console.log("=== C4 LI: the confirm dialog's busy state, rendered ===");
{
  const { JSDOM } = await import("jsdom");
  const out = await build({
    absWorkingDir: repo, bundle: true, write: false, format: "iife", jsx: "automatic", logLevel: "silent",
    alias: { "@": "./src" },
    define: { "process.env.NODE_ENV": '"production"', "import.meta.env": "{}" },
    loader: { ".css": "empty", ".png": "empty", ".jpg": "empty", ".svg": "empty" },
    stdin: {
      resolveDir: repo, loader: "tsx", contents: `
        import { useState } from "react";
        import { createRoot } from "react-dom/client";
        import { ConfirmDestructiveDialog } from "@/components/ConfirmDestructiveDialog";
        import { IvoryContext } from "@/hooks/useIvory";
        function App() {
          const [open, setOpen] = useState(true);
          return (
            <IvoryContext.Provider value={true}>
              <ConfirmDestructiveDialog open={open} onOpenChange={setOpen} tone="confirm"
                title="Approve and share this report with families?" description="Each family sees the class part and their own child's part."
                keepLabel="Not yet" actionLabel="Approve and share" busyLabel="Approving…"
                onConfirm={() => new Promise((ok, no) => { window.__settle = (good) => (good ? ok(undefined) : no(new Error("The report was not approved."))); })} />
              <p id="state">{open ? "open" : "closed"}</p>
            </IvoryContext.Provider>
          );
        }
        createRoot(document.getElementById("app")).render(<App />);
      `,
    },
  });
  const dom = new JSDOM('<div id="app"></div>', { url: "https://hec.test/", runScripts: "outside-only", pretendToBeVisual: true });
  const w = dom.window;
  w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
  w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  w.HTMLElement.prototype.scrollIntoView = () => {};
  w.HTMLElement.prototype.hasPointerCapture = () => false;
  const logged = console.log;
  console.log = () => {}; // the click sound's "no Web Audio" line
  try {
    w.eval(out.outputFiles[0].text);
    const doc = w.document;
    const until = async (read) => { const end = Date.now() + 5000; do { const v = read(); if (v) return v; await new Promise((r) => setTimeout(r, 15)); } while (Date.now() < end); return null; };
    const action = await until(() => [...doc.querySelectorAll('[role="alertdialog"] button')].find((b) => b.textContent.trim() === "Approve and share"));
    console.log = logged;
    ok("the dialog renders its action", !!action);
    if (action) {
      // A pressed button takes focus, and a browser drops focus from a button that becomes disabled; jsdom does neither,
      // so both are done here as the browser would (C5 LI, R8 Minor 3: the refusal then found focus on nothing).
      action.focus();
      action.click();
      const busy = await until(() => action.getAttribute("aria-busy") === "true");
      if (doc.activeElement && doc.activeElement.disabled) doc.activeElement.blur();
      const dialog = doc.querySelector('[role="alertdialog"]');
      ok("busy: the button is marked busy and blocked", !!busy && action.disabled);
      eq("busy: the button's own words are the busy label (its accessible name)", action.textContent.trim(), "Approving…");
      ok("busy: nothing spins and nothing is hidden behind a spinner",
        !dialog.querySelector('.animate-spin, [class*="animate-spin"]') && !action.querySelector(".invisible, svg.lucide-loader-circle, svg.lucide-loader2"));
      ok("busy: a polite status line says it once", [...dialog.querySelectorAll('[role="status"]')].some((s) => s.textContent === "Approving…"));
      w.__settle(false);
      const refused = await until(() => doc.body.textContent.includes("It did not work."));
      ok("refused: the dialog stays open and says so, and the action is back", !!refused && !!doc.querySelector('[role="alertdialog"]')
        && action.textContent.trim() === "Approve and share" && !action.disabled && action.getAttribute("aria-busy") === null);
      // C5 LI (R8 Minor 3): focus is on the safe button after a refusal, not on the dialog itself.
      const keep = [...doc.querySelectorAll('[role="alertdialog"] button')].find((b) => b.textContent.trim() === "Not yet");
      const focused = await until(() => doc.activeElement === keep);
      ok("refused: focus is on the safe button ('Not yet'), never left on the dialog", !!keep && !!focused && !keep.disabled,
        `active: ${doc.activeElement?.tagName} ${doc.activeElement?.getAttribute("role") ?? ""} "${doc.activeElement?.textContent?.trim().slice(0, 30)}"`);
      action.click();
      await until(() => action.getAttribute("aria-busy") === "true");
      w.__settle(true);
      const closed = await until(() => doc.getElementById("state")?.textContent === "closed");
      ok("answered: the dialog closes only after the handler has finished", !!closed);
    }
  } finally {
    console.log = logged;
    w.close();
  }
}

// C6 LI (R9 Major 1) and C7 LI (R10 Major 2, Minors 2 and 8): the strip's quiet jump and the phone bar, rendered from
// reportReadiness's own states. On a phone the bar pins from the first screen (the Layout case above holds its cause), so
// "Go to Approve" is gone (C7 Minor 8); "See why" keeps the jump, with focus on the Approve heading and the house's ring.
// The bar offers Approve only where there is something new to approve, and says what Approve again replaces.
console.log("=== C6/C7 LI: the strip's jump and the phone bar per state, rendered ===");
{
  const { JSDOM } = await import("jsdom");
  const out = await build({
    absWorkingDir: repo, bundle: true, write: false, format: "iife", jsx: "automatic", logLevel: "silent",
    alias: { "@": "./src" },
    define: { "process.env.NODE_ENV": '"production"', "import.meta.env": "{}" },
    loader: { ".css": "empty", ".png": "empty", ".jpg": "empty", ".svg": "empty" },
    stdin: {
      resolveDir: repo, loader: "tsx", contents: `
        import { createRoot } from "react-dom/client";
        import { ApprovalBar, APPROVE_SECTION_ID, QuietAction, ReadinessStrip, goToSection } from "@/components/lessonReports/ReportReadiness";
        import { reportReadiness } from "@/lib/lessonWorkspace";
        const AT = "2026-11-29T10:42:00Z", LATER = "2026-11-30T02:00:00Z";
        const base = { problems: 0, classList: "ready", refused: false, approvedAt: null, canEdit: true };
        const STATES = {
          ready: reportReadiness(base),
          reopened: reportReadiness({ ...base, approvedAt: AT, draftAt: AT }),
          reopenedWithProblems: reportReadiness({ ...base, approvedAt: AT, draftAt: AT, problems: 2 }),
          approvedHere: reportReadiness({ ...base, approvedAt: AT, draftAt: AT, approvedHere: true }),
          rebuilt: reportReadiness({ ...base, approvedAt: AT, draftAt: LATER }),
          editedReopened: reportReadiness({ ...base, approvedAt: AT, edited: true }),
          editedHere: reportReadiness({ ...base, approvedAt: AT, edited: true, approvedHere: true }),
          refusedAgain: reportReadiness({ ...base, approvedAt: AT, edited: true, refused: true }),
          refused: reportReadiness({ ...base, refused: true }),
          fix2: reportReadiness({ ...base, problems: 2 }),
          fix1: reportReadiness({ ...base, problems: 1 }),
          approvalLoading: reportReadiness({ ...base, approvalRead: "loading" }),
          approvalFailed: reportReadiness({ ...base, approvalRead: "failed" }),
        };
        const FIRST = { fix2: "Accept or delete 1 name suggestion.", fix1: "Accept or delete 2 name suggestions.", reopenedWithProblems: "Accept or delete 1 name suggestion." };
        const COUNT = { fix2: 2, fix1: 1, reopenedWithProblems: 2 };
        function App() {
          return (
            <div>
              <ReadinessStrip readiness={STATES.refused}
                action={<QuietAction onClick={() => { window.__went = goToSection(APPROVE_SECTION_ID, false); }}>See why</QuietAction>} />
              <section id={APPROVE_SECTION_ID}><h2>Approve and share</h2><p>Nothing is left to fix.</p></section>
              {Object.entries(STATES).map(([k, r]) => (
                <div key={k} data-case={k}>
                  <ApprovalBar readiness={r} problems={COUNT[k] ?? 0} firstProblem={FIRST[k] ?? null} onShowMe={() => {}}
                    onSeeWhy={() => { window.__seeWhy = k; }} onRetryList={() => {}} listRetrying={false}
                    onRetryApproval={() => { window.__retriedApproval = k; }} approvalRetrying={false}
                    approve={<button type="button" data-approve="">Approve</button>} />
                </div>
              ))}
            </div>
          );
        }
        createRoot(document.getElementById("app")).render(<App />);
      `,
    },
  });
  const dom = new JSDOM('<div id="app"></div>', { url: "https://hec.test/", runScripts: "outside-only", pretendToBeVisual: true });
  const w = dom.window;
  w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
  w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  w.HTMLElement.prototype.scrollIntoView = function () { w.__scrolled = this.id || this.tagName; };
  const logged = console.log;
  console.log = () => {}; // the click sound's "no Web Audio" line
  try {
    w.eval(out.outputFiles[0].text);
    const doc = w.document;
    const until = async (read) => { const end = Date.now() + 5000; do { const v = read(); if (v) return v; await new Promise((r) => setTimeout(r, 15)); } while (Date.now() < end); return null; };
    const link = await until(() => doc.querySelector('[aria-label="Where this report stands"] button'));
    console.log = logged;
    ok("the strip's 'See why' renders as a 44 px quiet action", !!link && link.textContent.trim() === "See why" && /min-h-hec-target/.test(link.className));
    if (link) {
      link.click();
      ok("pressing it brings the Approve section into view", w.__scrolled === "lr-approve" && w.__went === true, `scrolled: ${w.__scrolled}`);
      const h2 = doc.querySelector("#lr-approve h2");
      ok("…and puts focus on its heading, so a keyboard or screen-reader user lands there too", doc.activeElement === h2 && h2.getAttribute("tabindex") === "-1",
        `active: ${doc.activeElement?.tagName}`);
      ok("C7 Minor 8: the heading it lands on draws the house's focus ring, not the browser's default",
        /focus-visible:outline-hec-ring/.test(h2.className) && /focus-visible:outline-offset-2/.test(h2.className) && /rounded-hec-sm/.test(h2.className), h2.className);
    }
    const bar = (k) => doc.querySelector(`[data-case="${k}"] [data-approval-bar]`);
    // The bar's row, item by item, with a space between (JSX puts none between elements).
    const items = (k) => [...(bar(k)?.firstElementChild?.children ?? [])];
    const text = (k) => items(k).map((c) => c.textContent.replace(/\s+/g, " ").trim()).filter(Boolean).join(" ");
    const hasApprove = (k) => !!bar(k)?.querySelector("[data-approve]");
    const live = (k) => bar(k)?.querySelector('[aria-live="polite"]');
    ok("the bar is marked for the classroom-tools tab and is sticky at the bottom below lg", !!bar("ready") && bar("ready").hasAttribute("data-tools-clear")
      && /(^| )sticky( |$)/.test(bar("ready").className) && /(^| )bottom-0( |$)/.test(bar("ready").className) && /(^| )lg:hidden( |$)/.test(bar("ready").className));
    // Major 2
    // C9 (R12 Minor 9), an intended change: the bar's approved state has no date (the strip and the header say it; the
    // approved phone screen said it three times).
    ok("C7 Major 2: a reopened approved report with nothing new: the approved state only, NO Approve in the bar",
      !hasApprove("reopened") && /^Approved for families$/.test(text("reopened")) && !bar("reopened").querySelector("button"), text("reopened"));
    ok("C7 Major 2: …even when the AI's draft asks again for decisions made at the approval (no 'to fix', no Show me)",
      !hasApprove("reopenedWithProblems") && !/to fix/i.test(text("reopenedWithProblems")) && !bar("reopenedWithProblems").querySelector("button"), text("reopenedWithProblems"));
    ok("C7 Major 2: approved on this page, nothing new since: no Approve either", !hasApprove("approvedHere") && !bar("approvedHere").querySelector("button"));
    // C8 (R11 Minor 2), an intended change: "any corrections", the page cannot know there were some. C9 (R12 Minor 5), an
    // intended change: the loss in its one sentence.
    const LOST = "Approving again replaces what families see now. This draft does not have any corrections made to the approved version.";
    const KEPT = "Approving again replaces what families see now with this version.";
    // C9 (R12 Minor 6) under 740 px tall; C10 (R13 Minor 5), an intended change: the bar's replace line is the one short
    // line at EVERY height (on a tablet the whole sentence repeated the strip's loss sentence on the same screen). The
    // strip says the loss where the state is read, the dialog before anything is sent.
    const replaceSpans = (k) => [...(bar(k)?.querySelectorAll("[data-replaces] span") ?? [])];
    const rebSpans = replaceSpans("rebuilt");
    ok("C10 Minor 5: the bar's replace line is one short line, shown at every height (no height query, no second sentence)",
      rebSpans.length === 1 && rebSpans[0].textContent === W.REPLACE_SHORT && rebSpans[0].hasAttribute("data-replaces-short")
        && !/max-height|(^| )hidden( |$)/.test(rebSpans[0].className) && !/corrections/.test(bar("rebuilt")?.textContent ?? ""),
      rebSpans.map((s) => `${s.textContent} [${s.className}]`).join(" | "));
    ok("C10 Minor 5: the bar's source has no 740 px query left", !/max-height:740px/.test(read2("src/components/lessonReports/ReportReadiness.tsx")));
    ok("C9 Minor 6: the bar has no top margin of its own (its sticky box rises to the strip's top)", /(^| )!mt-0( |$)/.test(bar("ready").className), bar("ready").className);
    ok("C7 Major 2: a rebuilt draft offers Approve again, and says first that it replaces what families see",
      hasApprove("rebuilt") && text("rebuilt").includes(W.REPLACE_SHORT)
        && items("rebuilt").findIndex((c) => c.hasAttribute("data-replaces")) < items("rebuilt").findIndex((c) => c.hasAttribute("data-approve")), text("rebuilt"));
    ok("C7 Major 2: the teacher's edits on a reopened report: Approve again, the same warning", hasApprove("editedReopened") && text("editedReopened").includes(W.REPLACE_SHORT), text("editedReopened"));
    ok("C7 Major 2: edits after approving on this page: Approve again, and that it replaces (nothing about corrections)",
      hasApprove("editedHere") && text("editedHere").includes(W.REPLACE_SHORT) && !/corrections/.test(text("editedHere")), text("editedHere"));
    ok("C7 Major 2: a refused Approve again keeps the warning beside Try again", hasApprove("refusedAgain") && text("refusedAgain").includes(W.REPLACE_SHORT), text("refusedAgain"));
    // The whole loss is still said on the same page: the strip (rebuilt, edited, refused again) and Approve and share.
    ok("C10 Minor 5: …the whole sentences stay where the state is read (the strip's sub-line, Approve and share's note)",
      W.REPLACE_WORDS.lost === LOST && W.REPLACE_WORDS.kept === KEPT
        && /replacing === "lost" \? REPLACE_WORDS\.lost : REPLACE_WORDS\.kept/.test(read2("src/pages/TeacherLessonReportReview.tsx")));
    ok("C7 Major 2: a first approval says nothing about replacing", hasApprove("ready") && !/replaces/.test(text("ready")) && !/replaces/.test(text("refused")));
    // C8 (R11 Minor 4), an intended change: one verb ("check") and one name for the retry ("Check again") everywhere.
    ok("C7 Major 2: while it is not known whether the report was approved, no Approve: the state only, or Check again for that read",
      !hasApprove("approvalLoading") && !bar("approvalLoading").querySelector("button") && /^Checking the approval…$/.test(text("approvalLoading"))
        && !hasApprove("approvalFailed") && /^Could not check the approval Check again$/.test(text("approvalFailed")), `${text("approvalLoading")} | ${text("approvalFailed")}`);
    const retryApproval = [...(bar("approvalFailed")?.querySelectorAll("button") ?? [])].find((b) => b.textContent.trim() === "Check again");
    if (retryApproval) { retryApproval.click(); ok("…and its Try again reads the approval again", w.__retriedApproval === "approvalFailed"); }
    // Minor 2
    const seeWhy = [...(bar("refused")?.querySelectorAll("button") ?? [])].find((b) => b.textContent.trim() === "See why");
    ok("C7 Minor 2: after a refusal the bar says it was refused, with 'See why' beside the way on",
      /^Not approved yet: refused See why Approve$/.test(text("refused")) && !!seeWhy && hasApprove("refused"), text("refused"));
    if (seeWhy) { seeWhy.click(); ok("…and 'See why' is the page's jump to the Approve section", w.__seeWhy === "refused"); }
    eq("C7 Minor 2: '2 to fix' names the first problem as the first; one problem is the problem itself",
      [bar("fix2")?.querySelector("p")?.textContent, bar("fix1")?.querySelector("p")?.textContent],
      ["2 to fix · first: accept or delete 1 name suggestion", "To fix: accept or delete 2 name suggestions"]);
    // Minor 8
    ok("C7 Minor 8: ready: the bar's one line is Approve; 'Ready to approve' is there only for a screen reader's live region",
      hasApprove("ready") && live("ready")?.textContent === "Ready to approve" && /(^| )sr-only( |$)/.test(live("ready").className), live("ready")?.className);
    const strip = doc.querySelector('[aria-label="Where this report stands"]');
    ok("the strip's state changes at once (no colour transition on it or its title)", !!strip && /(^| )transition-none( |$)/.test(strip.className)
      && /\[&_\*\]:transition-none/.test(strip.querySelector("p")?.className ?? "") && strip.getAttribute("data-readiness") === "refused");
    // C9 (R12 Minor 7): the notice's polite live region is there before any notice (a region inserted with its words is
    // often not spoken), empty and without a margin of its own.
    const live0 = strip?.querySelector("[data-meanwhile-live]");
    ok("C9 Minor 7: the strip holds an empty polite live region for the notice, at every width", !!live0 && live0.getAttribute("role") === "status"
      && live0.getAttribute("aria-live") === "polite" && live0.textContent === "" && /(^| )!mt-0( |$)/.test(live0.className) && !/(^| )(sr-only|hidden|lg:hidden)( |$)/.test(live0.className));
  } finally {
    console.log = logged;
    w.close();
  }
}

// C7 LI (R10 Minor 7): ONE disclosure build, rendered: the button names it, toggles aria-expanded, and controls the region;
// nothing is drawn with nothing to show.
console.log("=== C7 LI: the one DetailsDisclosure, rendered ===");
{
  const { JSDOM } = await import("jsdom");
  const out = await build({
    absWorkingDir: repo, bundle: true, write: false, format: "iife", jsx: "automatic", logLevel: "silent",
    alias: { "@": "./src" },
    define: { "process.env.NODE_ENV": '"production"', "import.meta.env": "{}" },
    loader: { ".css": "empty", ".png": "empty", ".jpg": "empty", ".svg": "empty" },
    stdin: {
      resolveDir: repo, loader: "tsx", contents: `
        import { createRoot } from "react-dom/client";
        import { DetailsDisclosure } from "@/components/shared/DetailsDisclosure";
        import { ServerDetails } from "@/components/lessonWorkspace/ServerDetails";
        createRoot(document.getElementById("app")).render(
          <div>
            <div id="a"><ServerDetails detail="permission denied for table lesson_reports" /></div>
            <div id="b"><ServerDetails detail={null} /></div>
            <div id="c"><DetailsDisclosure label="Where the audio goes"><p>Three sentences.</p></DetailsDisclosure></div>
            <div id="d"><DetailsDisclosure label="Nothing" text="" /></div>
          </div>
        );
      `,
    },
  });
  const dom = new JSDOM('<div id="app"></div>', { url: "https://hec.test/", runScripts: "outside-only", pretendToBeVisual: true });
  const w = dom.window;
  w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
  const logged = console.log;
  console.log = () => {};
  try {
    w.eval(out.outputFiles[0].text);
    const doc = w.document;
    const until = async (read) => { const end = Date.now() + 5000; do { const v = read(); if (v) return v; await new Promise((r) => setTimeout(r, 15)); } while (Date.now() < end); return null; };
    const a = await until(() => doc.querySelector("#a button"));
    console.log = logged;
    ok("ServerDetails is the shared disclosure: 'Details', closed, controlling its region, 44 px with the house's ring",
      !!a && a.textContent.trim() === "Details" && a.getAttribute("aria-expanded") === "false" && !!doc.getElementById(a.getAttribute("aria-controls"))
        && /min-h-hec-target/.test(a.className) && /focus-visible:outline-hec-ring/.test(a.className));
    if (a) {
      a.click();
      const opened = await until(() => a.getAttribute("aria-expanded") === "true");
      ok("pressing it opens it, and the server's words are there", !!opened && doc.getElementById(a.getAttribute("aria-controls")).textContent.includes("permission denied"));
    }
    ok("nothing is drawn with nothing to show", doc.querySelector("#b").children.length === 0 && doc.querySelector("#d").children.length === 0);
    const c = doc.querySelector("#c button");
    ok("any content can sit behind it ('Where the audio goes')", !!c && c.textContent.trim() === "Where the audio goes" && doc.getElementById(c.getAttribute("aria-controls"))?.textContent === "Three sentences.");
  } finally {
    console.log = logged;
    w.close();
  }
}

console.log("=== C7 LI (R10-LI-AUTH): nothing new to approve, what Approve again replaces, waiting, a stop's quiet consequences ===");
{
  const R0 = { problems: 0, classList: "ready", refused: false, approvedAt: null, canEdit: true };
  const rr = (over) => W.reportReadiness({ ...R0, ...over });
  const AT = "2026-11-29T10:42:00Z", LATER = "2026-11-30T02:00:00Z";
  // Major 2
  eq("approvalReplaces: none before an approval; kept when approved on this page; lost when the page holds the AI's draft",
    [W.approvalReplaces({ approvedAt: null }), W.approvalReplaces({ approvedAt: AT, approvedHere: true }), W.approvalReplaces({ approvedAt: AT })], ["none", "kept", "lost"]);
  eq("Major 2: approved with nothing new is 'approved' whatever the AI's draft asks again, and whatever the class list is doing",
    [rr({ approvedAt: AT, problems: 3 }).kind, rr({ approvedAt: AT, classList: "loading" }).kind, rr({ approvedAt: AT, classList: "failed" }).kind, rr({ approvedAt: AT, draftAt: AT }).kind],
    ["approved", "approved", "approved", "approved"]);
  eq("Major 2: the approved state offers no replace line", [rr({ approvedAt: AT }).replaces, rr({ approvedAt: AT, approvedHere: true }).replaces], [null, null]);
  eq("Major 2: something new brings Approve again back, with what it replaces",
    [rr({ approvedAt: AT, draftAt: LATER }).replaces, rr({ approvedAt: AT, edited: true }).replaces, rr({ approvedAt: AT, edited: true, approvedHere: true }).replaces],
    [W.REPLACE_WORDS.lost, W.REPLACE_WORDS.lost, W.REPLACE_WORDS.kept]);
  // C8 (R11 Minors 2 and 4), intended changes below: "any corrections" (the page cannot know there were some), "version"
  // for what families see and "draft" for what is on the page, once each.
  // C9 (R12 Minor 5), intended changes below: the loss is ONE sentence (LOSS_WORDS), said after "replaces" wherever it is.
  ok("Major 2: the words say it plainly", W.REPLACE_WORDS.lost === `Approving again replaces what families see now. ${W.LOSS_WORDS}`
    && W.LOSS_WORDS === "This draft does not have any corrections made to the approved version."
    && /replaces what families see now with this version/.test(W.REPLACE_WORDS.kept));
  eq("Major 2: edits on a reopened report: the strip's sub-line says what families see and the corrections go (the title says it replaces)",
    [rr({ approvedAt: AT, edited: true }).title, rr({ approvedAt: AT, edited: true }).sub],
    ["Changed: approving replaces the approved report", `Families see the version approved on 29 Nov 2026, 17:42. ${W.LOSS_WORDS}`]);
  eq("Major 2: edits after approving here: the sub-line says it replaces with this version",
    rr({ approvedAt: AT, edited: true, approvedHere: true }).sub,
    "Families see the version approved on 29 Nov 2026, 17:42. Approving again replaces it with this version, your new changes included.");
  eq("Major 2: a refused Approve again keeps the replace line; a refused first approval has none",
    [rr({ approvedAt: AT, edited: true, refused: true }).replaces, rr({ refused: true }).replaces, rr({ approvedAt: AT, edited: true, refused: true }).short],
    // C11 (R14-LI-AUTH Minor 4), an intended change: the short line was "Not approved again: refused".
    [W.REPLACE_WORDS.lost, null, "Approving again was refused"]);
  eq("Major 2: …and the strip's sub-line says it too, lost or kept",
    [rr({ approvedAt: AT, edited: true, refused: true }).sub, rr({ approvedAt: AT, edited: true, refused: true, approvedHere: true }).sub],
    [`Families see the version approved on 29 Nov 2026, 17:42. Approving again replaces it. ${W.LOSS_WORDS}`,
      "Families see the version approved on 29 Nov 2026, 17:42. Approving again replaces it with this version."]);
  eq("Major 2: a first approval, a fix and the class list's states have no replace line",
    [rr({}).replaces, rr({ problems: 1 }).replaces, rr({ classList: "loading" }).replaces, rr({ approvedAt: AT, edited: true, problems: 1 }).replaces], [null, null, null, null]);
  eq("Major 2: a TA is told, and offered nothing", [rr({ canEdit: false, approvedAt: AT, draftAt: LATER }).replaces, rr({ canEdit: false, approvedAt: AT }).replaces], [null, null]);
  eq("Major 2: the dialog, approving again from the AI's draft: replaces, when, and that the corrections go",
    W.approvalSummary({ children: 1, leftOut: 0, photos: 0, quiz: null, again: true, lostCorrections: true, approvedAt: AT }).slice(0, 2),
    ["This replaces the report families see now, approved on 29 Nov 2026, 17:42.", W.LOSS_WORDS]);
  // C9 (R12 Minor 5): one wording for the loss across the strip, the bar, Approve and share and the dialog, and no other.
  {
    const lossTexts = [
      rr({ approvedAt: AT, draftAt: LATER }).sub, rr({ approvedAt: AT, edited: true }).sub, rr({ approvedAt: AT, edited: true, refused: true }).sub,
      W.REPLACE_WORDS.lost, W.approvedNote(AT),
      ...W.approvalSummary({ children: 1, leftOut: 0, photos: 0, quiz: null, again: true, lostCorrections: true, approvedAt: AT }),
      ...W.approvalSummary({ children: 1, leftOut: 0, photos: 0, quiz: null, again: true, lostCorrections: true, approvedAt: AT, meanwhile: "While this page was open, Cô Lan approved this report." }),
    ];
    const lossLines = lossTexts.filter((t) => /corrections/.test(t));
    ok("C9 Minor 5: every line that speaks of the corrections says it in LOSS_WORDS, word for word",
      lossLines.length === lossTexts.filter((t) => /corrections/.test(t)).length && lossLines.every((t) => t.includes(W.LOSS_WORDS))
        && lossLines.every((t) => t.split("corrections").length === 2), JSON.stringify(lossLines));
    const ws = read2("src/lib/lessonWorkspace.ts");
    // The code only, comments out (they may name the loss in passing).
    const readinessSrc = ws.slice(ws.indexOf("export function approvalSummary"), ws.indexOf("export function serverDetail"))
      .replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
    ok("C9 Minor 5: no other wording of the loss is left in the readiness code (corrections are said only through LOSS_WORDS)",
      (readinessSrc.match(/corrections made/g) ?? []).length === 1 && !/made then|made to their version|Any corrections made to that report|which has any corrections/.test(readinessSrc));
  }
  eq("Major 2: the dialog, approving again what was approved here: replaces only",
    W.approvalSummary({ children: 1, leftOut: 0, photos: 0, quiz: null, again: true, lostCorrections: false, approvedAt: AT })[0], "This replaces the report families see now.");
  ok("Major 2: a first approval's dialog says nothing about replacing", !W.approvalSummary({ children: 1, leftOut: 0, photos: 0, quiz: null, again: false, lostCorrections: true, approvedAt: AT })
    .some((l) => /replaces|corrections/.test(l)));
  // Major 2, the same loss by another road: an approval read under way, or failed, read as "not approved".
  const al = rr({ approvalRead: "loading" }), af = rr({ approvalRead: "failed" });
  // C8 (R11 Minor 4), intended changes: a short title, a sub-line saying what is safe, one verb ("check").
  eq("Major 2: while the approval is being read: never 'Ready', never 'No family sees any of it'",
    [al.kind, al.tone, al.title, al.sub], ["approval_loading", "neutral", "Checking whether this report was already approved", "Approve is ready once that is checked."]);
  eq("Major 2: when the approval could not be read: said as a failure, Approve held",
    [af.kind, af.tone, af.title, af.short, af.sub],
    ["approval_failed", "danger", "Could not check whether this report was approved", "Could not check the approval", "Approve waits until it can check; nothing was sent."]);
  eq("Major 2: what is left to fix still comes first, without a claim about families; a TA is told it is not known",
    [rr({ approvalRead: "failed", problems: 2 }).kind, rr({ approvalRead: "failed", problems: 2 }).sub, rr({ approvalRead: "loading", canEdit: false }).kind],
    ["fix", "Approve waits until it can check; nothing was sent.", "approval_loading"]);
  eq("Major 2: an approval in hand wins over a failed refetch", rr({ approvalRead: "failed", approvedAt: AT }).kind, "approved");

  const page = read2("src/pages/TeacherLessonReportReview.tsx");
  // C8 (R11 Major 1), an intended change: onApprove also refuses while the approval is being checked.
  ok("Major 2: onApprove refuses with nothing new (and while the approval is not known), before anything else",
    /if \(!draft \|\| !sessionId \|\| !records\.data\) return;\s*(?:\/\/[^\n]*\n\s*)*if \(nothingNew \|\| !approvalKnown \|\| checking\) return;/.test(page)
    && /const nothingNew = readiness\.kind === "approved";/.test(page));
  // C8 (R11 Major 1), intended changes: "loading" is isPending (a read paused offline is pending, not loading); a failed
  // check before Approve makes the approval unknown; the readiness inputs are shared with that check.
  ok("Major 2: the page reads the approval's own state; every Approve waits for it",
    /const approvalRead: "ok" \| "loading" \| "failed" = approved\.data \? "ok" : approved\.isError \? "failed" : approved\.isPending \? "loading" : "ok";/.test(page)
      && /const approvalKnown = approvalRead === "ok" && !checkFailed;/.test(page)
      && /canEdit, edited: touched, draftAt, approvalRead, checkFailed,/.test(page) && (page.match(/!approvalKnown\}/g) ?? []).length === 3);
  // C8 (R11 Major 1), an intended change: decided from the approval read just before it opens (the cases further down).
  // C9 (R12 Minor 2), an intended change: a new dialog also ends the strip's "Nothing was sent." of the one before.
  ok("Major 2: the dialog's words are fixed when it opens (a successful approval does not rewrite them as it closes)",
    /setDialogFor\(\{\s*again,\s*lost: again && approvalReplaces\(\{ approvedAt: freshAt, approvedHere: here \}\) === "lost",\s*approvedAt: freshAt,\s*meanwhile: [^\n]+\n\s*\}\);\s*setStoppedForApproval\(false\);\s*setApproveOpen\(true\);/.test(page));
  // C8 (R11 Minor 2), an intended change: never "edit the draft above and approve it again" (it led into the loss).
  ok("Major 2: Approve and share offers no button and no list of fixes with nothing new",
    /\{nothingNew \|\| readiness\.kind === "approval_failed" \? null : \(\s*<div className="hidden lg:block">\s*<ApproveButton again/.test(page) && /\{nothingNew \? \(/.test(page)
      && /<span>Nothing here needs approving\.<\/span>/.test(page) && !/edit the draft above and approve it again/.test(page));
  ok("Major 2: the dialog names the loss: danger tone, 'Replace the report families see?', 'Replace what families see'",
    /tone=\{dialogFor\.lost \? "danger" : "confirm"\}/.test(page) && /title=\{dialogFor\.lost \? "Replace the report families see\?"/.test(page)
      && /dialogFor\.lost \? "Replace what families see"/.test(page) && /lostCorrections: dialogFor\.lost,/.test(page));
  ok("Major 2: the approve call and its arguments are unchanged (one call)", (page.match(/approve\.mutateAsync\(/g) ?? []).length === 1);
  ok("craft: the header's Approved chip is green only while approved with nothing new",
    /<StatusBadge tone=\{readiness\.kind === "approved" \? "success" : "neutral"\} icon=\{CheckCircle2\}>Approved/.test(page));
  // Minor 1
  ok("Minor 1: below lg an objective's fields take the whole row (Met and Remove under them), two-line fields",
    /grid min-w-0 flex-1 basis-full items-start gap-3 sm:grid-cols-2 lg:basis-64/.test(page)
      && /<Labelled label="Objective"><Textarea rows=\{2\} value=\{o\.text\}/.test(page) && /<Labelled label="Objective in Vietnamese"><Textarea rows=\{2\} value=\{o\.text_vi\}/.test(page));
  // Minor 2
  eq("Minor 2: fixBarWords", [W.fixBarWords(2, "Accept or delete 1 name suggestion."), W.fixBarWords(1, "Question 3 has no answer."), W.fixBarWords(3, null), W.fixBarWords(1, null)],
    ["2 to fix · first: accept or delete 1 name suggestion", "To fix: question 3 has no answer", "3 to fix", "1 to fix"]);
  // Minor 3
  const retry = life({ run: { outcome: "failed", reason: "error_timeouterror" } }, { runsVisible: true });
  const rt = retry.steps.find((s) => s.id === "transcribe");
  eq("Minor 3: a failed attempt waiting for the next run says 'Will try again', never 'In progress'",
    [rt.state, rt.waiting, rt.stateWord, retry.headline], ["current", "retry", "Will try again", "Transcription: will try again"]);
  const q = life({}).steps.find((s) => s.id === "transcribe");
  eq("Minor 3: a queued step says 'Waiting'", [q.waiting, q.stateWord], ["queue", "Waiting"]);
  eq("Minor 3: running steps keep 'In progress'", [life({ status: "recording" }).steps[0].stateWord, life({ status: "uploading" }).steps[1].stateWord, life({ status: "uploading" }).steps[1].waiting],
    ["In progress", "In progress", undefined]);
  const pl = read2("src/components/lessonWorkspace/ProcessingLifecycle.tsx");
  ok("Minor 3: no 'No progress figure' line on a step that only waits; a retry turns", /s\.state === "current" && !s\.waiting && s\.percent === null/.test(pl)
    && /if \(s\.waiting === "retry"\) return \{ icon: RotateCw, cls: "text-hec-brass" \};/.test(pl));
  // Minor 4
  const sw = life({ status: "abandoned", abandonReason: "switch_off" });
  // C8 (R11 Minor 3), an intended change: with audio saved, the upload is not a step that will not happen (below).
  eq("Minor 4: after a stop, the steps that will not happen are quiet consequences", sw.steps.filter((s) => s.state === "blocked").map((s) => [s.id, !!s.quiet]),
    [["transcribe", true]]);
  eq("Minor 4: …the upload too, when nothing was saved",
    life({ status: "abandoned", abandonReason: "switch_off", recordedS: 0 }).steps.filter((s) => s.state === "blocked").map((s) => [s.id, !!s.quiet]),
    [["upload", true], ["transcribe", true]]);
  const nf = life({ status: "abandoned", abandonReason: "never finished", recordedS: 0 });
  const refusedRun = life({ run: { outcome: "refused", reason: "consent_missing" } });
  ok("Minor 4: a failed recording and a refusal keep the warn of a step that will not happen", nf.steps.filter((s) => s.state === "blocked").every((s) => !s.quiet)
    && refusedRun.steps.filter((s) => s.state === "blocked").every((s) => !s.quiet));
  ok("Minor 4: Processing draws a quiet consequence in quiet ink", /if \(s\.quiet\) return \{ icon: Ban, cls: "text-hec-ink-soft" \};/.test(pl) && /const M = markOf\(s\);/.test(pl));
  eq("Minor 4: noMonitorReportWhy: why no report is ever made, else null",
    [W.noMonitorReportWhy(sw), W.noMonitorReportWhy(nf), W.noMonitorReportWhy(refusedRun), W.noMonitorReportWhy(life({})), W.noMonitorReportWhy(life({ hasReport: true }))],
    ["the recording was stopped", "the recording did not finish", "it will not be transcribed, because a child's recording consent is missing", null, null]);
  const kinds = read2("src/components/lessonWorkspace/speakerKinds.tsx");
  const ws = read2("src/components/lessonWorkspace/LessonWorkspace.tsx");
  ok("Minor 4: the notices say no report is made when the lifecycle knows (Microphones, Who spoke, the regions' notice)",
    /`No lesson monitor report is made for this lesson: \$\{noReportWhy\}\.`/.test(kinds)
      && /<MicHealth [^>]*\n?\s*noReportWhy=\{noMonitorReportWhy\(d\.lifecycle\)\} \/>/.test(ws)
      && /noReportWhy=\{noMonitorReportWhy\(d\.lifecycle\)\} \/>/.test(ws) && (ws.match(/noReportWhy=\{noReportWhy\}/g) ?? []).length === 3);
  // Minor 5
  const pilot = read2("src/pages/TeacherLessonReports.tsx");
  ok("Minor 5: the pilot row reads 'Read it here'; the link to the page titled 'Lesson report' says so",
    /Read it here<ChevronRight/.test(pilot) && /Open lesson report<span className="sr-only"> for/.test(pilot) && !/Open report<ChevronRight/.test(pilot) && !/Open lesson workspace/.test(pilot));
  // Minor 7
  const sd = read2("src/components/lessonWorkspace/ServerDetails.tsx");
  const obs = read2("src/components/admin/voice/VoiceObservatory.tsx");
  const kit = read2("src/components/admin/voice/voiceKit.tsx");
  ok("Minor 7: one disclosure build: ServerDetails, Voices and the pilot use DetailsDisclosure; no copy is left",
    /return <DetailsDisclosure label=\{label\} text=\{detail\} className=\{className\} \/>;/.test(sd) && !/<Disclosure /.test(sd)
      && /<DetailsDisclosure label="Where the audio goes" triggerClassName="-ml-1">/.test(pilot) && !/<Disclosure /.test(pilot)
      && /<DetailsDisclosure className="mt-2" label="Details for the developer"/.test(obs) && !/export function VoiceDisclosure/.test(kit)
      && !/lessonWorkspace\//.test(obs));
}

// C8 LI (R11-LI-AUTH): Major 1, a page opened before someone else approved. The approval is read again when the page comes
// back into view and, above all, BEFORE any approve dialog; the dialog is decided from that answer, names who approved
// meanwhile and when, and its own button reads once more before anything is sent. A failed check opens nothing and says so.
console.log("=== C8 LI (R11-LI-AUTH): the approval read again before Approve, who approved meanwhile, the Minors ===");
{
  const R0 = { problems: 0, classList: "ready", refused: false, approvedAt: null, canEdit: true };
  const rr = (over) => W.reportReadiness({ ...R0, ...over });
  const AT = "2026-11-29T10:42:00Z";
  // Major 1, the words
  eq("Major 1: who approved meanwhile: you (another page or device), a name, or who could have",
    [W.approvedMeanwhileWords({ at: AT, by: "u-1", me: "u-1", name: null }), W.approvedMeanwhileWords({ at: AT, by: "u-2", me: "u-1", name: " Cô Lan " }),
      W.approvedMeanwhileWords({ at: AT, by: "u-2", me: "u-1", name: null }), W.approvedMeanwhileWords({ at: null, by: null, me: null, name: null })],
    ["While this page was open, you approved this report on another page or device (29 Nov 2026, 17:42).",
      "While this page was open, Cô Lan approved this report on 29 Nov 2026, 17:42.",
      "While this page was open, another teacher of this class or an admin approved this report on 29 Nov 2026, 17:42.",
      "While this page was open, another teacher of this class or an admin approved this report."]);
  const mw = W.approvedMeanwhileWords({ at: AT, by: "u-2", me: "u-1", name: "Cô Lan" });
  // C9 (R12 Minor 5), an intended change: the loss in its one sentence ("this draft" once).
  eq("Major 1: the replace dialog names who and when first, then the loss",
    W.approvalSummary({ children: 1, leftOut: 0, photos: 0, quiz: null, again: true, lostCorrections: true, approvedAt: AT, meanwhile: mw }).slice(0, 3),
    [mw, "Approving replaces that version.", W.LOSS_WORDS]);
  const cf = rr({ approvedAt: AT, edited: true, checkFailed: true });
  // C10 (R13 Minor 3), an intended change: with an approval on record, what could not be checked is a NEWER approval;
  // the strip no longer doubts, in red, the approval the header shows.
  eq("Major 1: a failed check before Approve is the failed state whatever was read before: no Approve, what is safe said",
    [cf.kind, cf.tone, cf.title, cf.short, cf.sub, cf.replaces],
    ["approval_failed", "danger", "Could not check whether it was approved again since 29 Nov 2026, 17:42", "Could not check for a newer approval",
      "Approve waits until it can check; nothing was sent.", null]);
  // C10 (R13 Minor 3): approved and rebuilt, approved and edited, approved and refused: each names the approval on record.
  const cfStates = [rr({ approvedAt: AT, draftAt: "2026-11-30T02:00:00Z", checkFailed: true }), cf, rr({ approvedAt: AT, edited: true, refused: true, checkFailed: true })];
  ok("C10 Minor 3: an approval on record and a failed check: the title names its time, never 'whether this report was approved'",
    cfStates.every((s) => s.kind === "approval_failed" && s.title.includes("29 Nov 2026, 17:42") && !/whether this report was approved/.test(`${s.title} ${s.short} ${s.sub}`)),
    JSON.stringify(cfStates.map((s) => s.title)));
  const noneCf = rr({ checkFailed: true });
  eq("C10 Minor 3: …with nothing on record, the words are as before",
    [noneCf.title, noneCf.short], ["Could not check whether this report was approved", "Could not check the approval"]);
  eq("C10 Minor 3: Approve and share's note says the same thing (uncheckedWords)",
    [W.uncheckedWords(AT).note, W.uncheckedWords(null).note],
    ["Approve waits until it can check whether it was approved again since 29 Nov 2026, 17:42.", "Approve waits until it can check whether this report was approved."]);
  ok("C10 Minor 3: …and the page uses it for that note", /<Dated text=\{uncheckedWords\(approvedAtNow\)\.note\} \/>/.test(read2("src/pages/TeacherLessonReportReview.tsx"))
    && !/"Approve waits until it can check whether this report was approved\."/.test(read2("src/pages/TeacherLessonReportReview.tsx")));
  // C10 (R13 Minor 2): the strip's notice leaves out a time the strip already says (its title or sub-line).
  const approvedState = rr({ approvedAt: AT, draftAt: AT });
  const changedState = rr({ approvedAt: AT, edited: true });
  eq("C10 Minor 2: the notice drops the time when the strip's title or sub-line holds it; keeps it otherwise",
    [W.meanwhileNotice({ at: AT, by: "u-2", me: "u-1", name: "Cô Lan", said: [approvedState.title, approvedState.sub] }),
      W.meanwhileNotice({ at: AT, by: "u-2", me: "u-1", name: "Cô Lan", said: [changedState.title, changedState.sub] }),
      W.meanwhileNotice({ at: AT, by: "u-1", me: "u-1", name: null, said: [approvedState.title, approvedState.sub] }),
      W.meanwhileNotice({ at: AT, by: "u-2", me: "u-1", name: "Cô Lan", said: ["Ready to approve", "No family sees any of it until you approve."] })],
    ["While this page was open, Cô Lan approved this report.",
      "While this page was open, Cô Lan approved this report.",
      "While this page was open, you approved this report on another page or device.",
      "While this page was open, Cô Lan approved this report on 29 Nov 2026, 17:42."]);
  eq("C10 Minor 2: …the failed check with an approval on record says the time too, so the notice leaves it out",
    W.meanwhileNotice({ at: AT, by: "u-2", me: "u-1", name: null, said: [cf.title, cf.sub] }),
    "While this page was open, another teacher of this class or an admin approved this report.");
  eq("Major 1: …a TA is never in it (only Approve checks); nothing new is still 'approved'",
    [rr({ approvedAt: AT, canEdit: false, checkFailed: true }).kind, rr({ approvedAt: AT, checkFailed: true }).kind], ["approved", "approved"]);
  // Minor 2
  // C9 (R12 Minor 5), an intended change: the loss in its one sentence.
  eq("Minor 2: approved, nothing new: what families see, and that a change starts again from the AI's draft",
    W.approvedNote(AT), `Families see the version approved on 29 Nov 2026, 17:42. To change it, you start again from the AI's draft. ${W.LOSS_WORDS}`);
  eq("Minor 2: changed on a reopened report: the title says it replaces the approved report; approved here, 'share the changes'",
    [rr({ approvedAt: AT, edited: true }).title, rr({ approvedAt: AT, edited: true, approvedHere: true }).title],
    ["Changed: approving replaces the approved report", "Changed since it was approved: approve again to share the changes"]);
  ok("Minor 2: no sentence claims there were corrections (every one says 'any')",
    [rr({ approvedAt: AT }).sub, rr({ approvedAt: AT, draftAt: "2026-11-30T02:00:00Z" }).sub, rr({ approvedAt: AT, edited: true }).sub, W.REPLACE_WORDS.lost, W.approvedNote(AT),
      ...W.approvalSummary({ children: 1, leftOut: 0, photos: 0, quiz: null, again: true, lostCorrections: true, approvedAt: AT })]
      .every((s) => !/\bthe corrections made\b|\bThe corrections\b/.test(s)));
  // Minor 3
  const sw = life({ status: "abandoned", abandonReason: "switch_off", recordedS: 1260 });
  const up = sw.steps.find((s) => s.id === "upload");
  // C9 (R12 Minor 9), an intended change: the done step's word is "Done" (the done mark beside "Stopped" read as a stop
  // drawn in the done tone); the sentence says when the upload ended.
  eq("Minor 3: a stopped recording that saved 21 min: the upload ended with it, never 'Will not happen'",
    [up.state, up.stateWord, up.detail, sw.steps[0].detail],
    ["done", "Done", "21 min reached the server before the recorder was stopped; nothing more is uploaded.", "The recorder was switched off for this class. 21 min of audio were saved."]);
  // A recording that did not finish keeps its audio and is transcribed (recordedLessonState "rescues" it); one that is
  // still "failed" with minutes saved is one whose audio was deleted since: they reached the server all the same.
  const nfs = life({ status: "abandoned", abandonReason: "never finished", recordedS: 600, audioDeleted: true }).steps.find((s) => s.id === "upload");
  eq("Minor 3: a failed recording that saved audio: done, 'before the recording ended'", [nfs.state, nfs.stateWord, nfs.detail],
    ["done", "Done", "10 min reached the server before the recording ended; nothing more is uploaded."]);
  eq("Major 1: sameMoment: one instant written two ways is the same; null only matches null",
    [W.sameMoment("2026-12-01T14:00:00+00:00", "2026-12-01T14:00:00Z"), W.sameMoment("2026-12-01T14:00:00Z", "2026-12-01T14:20:00Z"), W.sameMoment(null, null), W.sameMoment(null, AT), W.sameMoment("soon", "soon")],
    [true, false, true, false, true]);
  // Minor 4: one verb for the approval's read in the header chip too.
  const un = life({}, { draft: "ready", approvalRead: "failed" });
  eq("Minor 4: the header chip says the approval 'could not be checked' (one verb with the strip)",
    [un.steps.find((s) => s.id === "approve").stateWord, un.headline], ["Could not be checked", "Approval for families: could not be checked"]);
  // C9 (R12 Minor 3): the workspace read "not yet", then the page's own check failed: the chip says it could not check,
  // as the strip does. A failure, or a stop, still comes first (the lifecycle's own order); an approval read stays.
  const notYet = life({}, { draft: "ready" });
  eq("C9 Minor 3: lifecycleChip: 'not yet' becomes 'could not be checked' when the page's check failed; nothing else changes",
    [W.lifecycleChip(notYet), W.lifecycleChip(notYet, true)],
    [{ headline: notYet.headline, tone: notYet.tone }, { headline: "Approval for families: could not be checked", tone: notYet.tone }]);
  const failedRun = life({ status: "abandoned", abandonReason: "never finished", recordedS: 0 }, { draft: "ready" });
  const stopped = life({ status: "abandoned", abandonReason: "switch_off" }, { draft: "ready" });
  const approvedLife = life({ hasReport: true }, { draft: "ready", approvedAt: "2026-11-20T10:00:00Z" });
  eq("C9 Minor 3: …a stop keeps its place before it; an approval the workspace read stays; no current step, no chip",
    [W.lifecycleChip(stopped, true)?.headline, W.lifecycleChip(approvedLife, true), W.lifecycleChip(approvedLife)],
    [stopped.headline, approvedLife.current ? { headline: approvedLife.headline, tone: approvedLife.tone } : null, approvedLife.current ? { headline: approvedLife.headline, tone: approvedLife.tone } : null]);
  ok("C9 Minor 3: …a failed step keeps its place before it", failedRun.current?.state === "failed" && W.lifecycleChip(failedRun, true)?.headline === failedRun.headline,
    `${failedRun.current?.state} ${W.lifecycleChip(failedRun, true)?.headline}`);
  const chipPage = read2("src/pages/TeacherLessonReportReview.tsx");
  const chipWs = read2("src/components/lessonWorkspace/LessonWorkspace.tsx");
  ok("C9 Minor 3: the page tells the chip when its check failed; the chip draws lifecycleChip",
    /<LessonLifecycleChip\b[\s\S]*?sessionId=\{sessionId\}[\s\S]*?approvalUnchecked=\{approvalUnchecked\}/.test(chipPage)
      && /const approvalUnchecked = \(canEdit && checkFailed\) \|\| \(approvalRead === "failed" && !approvedAtNow\);/.test(chipPage)
      && /const chip = lifecycleChip\(life, approvalUnchecked\);/.test(chipWs));

  // Major 1, the reads
  const hook = read2("src/hooks/useLessonReport.ts");
  ok("Major 1: the approval read refetches on focus and visibility, on this query only (stale at once)",
    /queryKey: key\(sessionId, "report"\),\s*enabled: !!sessionId,\s*staleTime: 0,\s*refetchOnWindowFocus: true,/.test(hook)
      && /window\.addEventListener\("focus", again\)/.test(hook) && /window\.removeEventListener\("focus", again\)/.test(hook)
      && /\{ cancelRefetch: false \}/.test(hook));
  const app = read2("src/App.tsx");
  ok("Major 1: the app's own default is unchanged (no refetch on focus elsewhere)", /refetchOnWindowFocus: false,/.test(app));
  ok("Major 1: the read before Approve cancels an older read, reads now, puts the answer in the cache, and gives up after a while",
    /await qc\.cancelQueries\(\{ queryKey: k, exact: true \}\);/.test(hook) && /Promise\.race\(\[readApprovedReport\(sessionId\), late\]\)/.test(hook)
      && /qc\.setQueryData\(k, fresh\);/.test(hook) && /const CHECK_TIMEOUT_MS = 15_000;/.test(hook));
  ok("Major 1: the approval read names who approved (approved_by), in the one read both use",
    /\.select\("id, approved_at, approved_by, review_homework_id, photo_ids"\)/.test(hook) && (hook.match(/from\("lesson_reports"\)/g) ?? []).length === 1);
  const page = read2("src/pages/TeacherLessonReportReview.tsx");
  const onApproveSrc = page.slice(page.indexOf("const onApprove = async () => {"), page.indexOf("const confirmApprove = async () => {"));
  // C9 (R12 Minor 8), an intended change: the refusal is judged against the approval just read (refusedFor(freshAt)).
  ok("Major 1: onApprove reads the approval BEFORE it opens any dialog, and decides the dialog from that answer",
    onApproveSrc.indexOf("await readApprovalNow()") > 0 && onApproveSrc.indexOf("await readApprovalNow()") < onApproveSrc.indexOf("setApproveOpen(true)")
      && /reportReadiness\(\{ \.\.\.readinessIn, refused: refusedFor\(freshAt\), checkFailed: false, approvedAt: freshAt, approvedHere: here \}\)/.test(onApproveSrc)
      && (onApproveSrc.match(/setApproveOpen\(true\)/g) ?? []).length === 1 && !/approved\.data/.test(onApproveSrc.slice(onApproveSrc.indexOf("await readApprovalNow()"))));
  ok("Major 1: a failed check opens no dialog and says so (the failed state)",
    /\} catch \{\s*checkFailedAt\.current = Date\.now\(\);\s*setCheckFailed\(true\);\s*setChecking\(false\);\s*return;\s*\}/.test(onApproveSrc));
  const confirmSrc = page.slice(page.indexOf("const confirmApprove = async () => {"), page.indexOf("// What the approval would send"));
  // C9 (R12 Minor 2), an intended change: it stops by closing (stopForApproval, nothing sent), not by staying open with
  // its first-time title and a button that could only stop again; the strip then names who approved it.
  ok("Major 1: the dialog's button reads once more and stops, before anything is sent, if the approval changed",
    confirmSrc.indexOf("await readApprovalNow()") > 0 && confirmSrc.indexOf("await readApprovalNow()") < confirmSrc.indexOf("approve.mutateAsync(")
      && /const latestAt = latest\?\.approved_at \?\? null;\s*if \(!sameMoment\(latestAt, dialogFor\.approvedAt\)\) \{[^}]*?if \(!latestAt\) throw new Error\(WORDS\.approvalGoneInDialog\);\s*(await )?stopForApproval\(\{ at: latestAt, by: latest\?\.approved_by \?\? null \}\);\s*return;\s*\}/.test(confirmSrc)
      && confirmSrc.indexOf("stopForApproval({ at: latestAt") < confirmSrc.indexOf("approve.mutateAsync(")
      && /sent = await approve\.mutateAsync\(\{ args, expectedApprovedAt: latest\?\.approved_at \?\? null \}\);/.test(confirmSrc));
  ok("C9 Minor 2: the database's APPROVAL_CHANGED closes the dialog too, after reading the approval again; never sent again",
    /if \(isApprovalChanged\(e\)\) \{[\s\S]*?again = await readApprovalNow\(\);[\s\S]*?stopForApproval\(reread && againAt && !sameMoment\(againAt, latestAt\) \? \{ at: againAt, by: again\?\.approved_by \?\? null \} : null, serverDetail\(e\)\);\s*return;\s*\}/.test(confirmSrc)
      && (confirmSrc.match(/approve\.mutateAsync\(/g) ?? []).length === 1);
  // A stop always says something: who approved meanwhile, or (nothing newer to be seen) that the page could not check.
  // C10 (R13 Minor 4), an intended change: the notice is held while the dialog leaves (`stopping`) and appears once, whole,
  // with the approver's name read and "Nothing was sent." in the same change; the strip still takes focus once it has gone.
  const stopSrc = page.slice(page.indexOf("const stopForApproval = "), page.indexOf("const confirmApprove = async () => {"));
  // C11 (R14-LI-AUTH Minor 5), an intended change: the approver's name is read while the dialog is still open (awaited by
  // confirmApprove, so the dialog stays busy), and once it has gone the notice, "Nothing was sent." and the strip's state
  // are one change, with focus after it (the rendered case I below holds the order).
  ok("C9 Minor 2: the strip is shown, and 'Nothing was sent.' said, only once the dialog has left the page",
    /nextIsOwn\.current = false;\s*(\/\/[^\n]*\n\s*)*setStopping\(true\);/.test(stopSrc)
      && /if \(newer\) \{\s*(\/\/[^\n]*\n\s*)*learnMeanwhile\(newer, await nameOf\(newer\.by\)\);\s*\} else \{ checkFailedAt\.current = Date\.now\(\); setCheckFailed\(true\); \}/.test(stopSrc)
      && /afterDialogClosed\(\(\) => \{\s*(\/\/[^\n]*\n\s*)*flushSync\(\(\) => \{\s*setStoppedForApproval\(true\);\s*setStopDetail\(detail\);\s*setStopping\(false\);\s*\}\);\s*showStrip\(\);\s*\}\);/.test(stopSrc)
      && (page.match(/await stopForApproval\(/g) ?? []).length === 2 && !/[^t] stopForApproval\(/.test(page.replace(/const stopForApproval = /, ""))
      && /if \(!document\.querySelector\('\[role="alertdialog"\]'\) \|\| frames\+\+ > 60\) fn\(\);/.test(page)
      && /const stripNotice = meanwhileWords && stoppedForApproval \? `\$\{meanwhileWords\} \$\{WORDS\.nothingSent\}` : meanwhileWords;/.test(page));
  ok("C10 Minor 4: the notice is said only once the approver's name has settled, and not while a stopped dialog leaves",
    /const meanwhileWords = meanwhile && meanwhile\.name !== undefined && !stopping\s*\? meanwhileNotice\(\{ at: meanwhile\.at, by: meanwhile\.by, me, name: meanwhile\.name \?\? null, said: \[readiness\.title, readiness\.sub\] \}\)/.test(page)
      && /void learnMeanwhile\(\{ at: currentAt, by: approved\.data\?\.approved_by \?\? null \}\);/.test(page)
      && !/useApproverName/.test(page));
  ok("C10 Minor 4: the notice's live region is atomic", /<div role="status" aria-live="polite" aria-atomic="true" data-meanwhile-live="" className="!mt-0">/.test(read2("src/components/lessonReports/ReportReadiness.tsx")));
  ok("C9 Minor 8: a refusal keeps the approval it was sent against, and stands only over that one",
    /setApproveFailure\(\{ detail: serverDetail\(e\), approvedAt: latestAt \}\);/.test(confirmSrc)
      && /const refusedFor = \(at: string \| null\) => !!approveFailure && sameMoment\(approveFailure\.approvedAt, at\);/.test(page)
      && /const refusedNow = refusedFor\(approvedAtNow\);/.test(page) && /problems: problems\.length, classList, refused: refusedNow,/.test(page)
      && /\{approveFailure && refusedNow && \(/.test(page));
  ok("Major 1: every Approve on the page goes through onApprove (no call that skips the check)",
    (page.match(/onClick=\{pressApprove\}/g) ?? []).length === 3 && !/onClick=\{onApprove\}/.test(page) && /const pressApprove = \(\) => \{ void onApprove\(\); \};/.test(page)
      && (page.match(/onConfirm=\{confirmApprove\}/g) ?? []).length === 1);
  // Minor 1
  const scopeAt = page.indexOf('data-approval-scope=""'), fsEnd = page.indexOf("</fieldset>"), barAt = page.indexOf("<ApprovalBar readiness={readiness}");
  const scopeEnd = page.indexOf("      </div>\n\n      {/* With a draft, the lesson's set-up follows it");
  ok("Minor 1: the phone bar is outside the fieldset, the last child of the block that starts at the strip",
    scopeAt > 0 && page.indexOf("<ReadinessStrip", scopeAt) > scopeAt && fsEnd > scopeAt && barAt > fsEnd && scopeEnd > barAt
      && /\{draft && canEdit \? \(\s*<ApprovalBar/.test(page));
  // Minor 4
  ok("Minor 4: below lg only the bar's 'Show me' goes to the first problem", /<QuietAction className="hidden lg:inline-flex" onClick=\{\(\) => jumpTo\(problems\[0\]\)\}>Show me the first<\/QuietAction>/.test(page));
  ok("Minor 4: the check's retry is 'Check again' on the strip, Approve and share and the bar; never 'Read it again'",
    (page.match(/<CheckAgainButton /g) ?? []).length === 2 && !/Read it again/.test(page) && /<CheckAgainButton busy=\{approvalRetrying\}/.test(read2("src/components/lessonReports/ReportReadiness.tsx")));
  ok("Minor 4: the dialog's lines share one measure and keep their dates whole",
    /<span className="block max-w-prose space-y-1">\s*\{approvalLines\.map\(\(line\) => <span key=\{line\} className="block text-pretty"><Dated text=\{line\} \/><\/span>\)\}/.test(page));
  // Minor 5
  const pilot = read2("src/pages/TeacherLessonReports.tsx");
  // C10 (R13 Minor 7), an intended change: the row's items sit at its top, so "Read it here" is on the title's line in a
  // one-line row and a two-line (unlinked) row alike.
  ok("Minor 5: the pilot row's button takes the row (Read it here at one right edge); Open lesson report on its own line with an icon arrow",
    /className=\{cn\("flex w-full min-w-0 min-h-hec-target items-start gap-3/.test(pilot) && /<li key=\{r\.id\} className="border-b border-hec-line py-2">/.test(pilot)
      && /className=\{cn\(LINK, "ml-2"\)\}/.test(pilot) && /<ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0" \/>/.test(pilot) && !/>→</.test(pilot));
  // Minor 8
  const obs = read2("src/components/admin/voice/VoiceObservatory.tsx");
  ok("Minor 8: Voices' failed page has one retry (the error's): the header's Refresh is gone while it has failed",
    /const failed = !isLoading && \(isError \|\| !o\);/.test(obs) && /actions=\{failed \? undefined : \(/.test(obs));
  const auth = read2("src/pages/Auth.tsx");
  ok("Minor 8: sign-in's access card leaves no word alone on a line", /<span className="block text-pretty text-hec-caption text-hec-ink-soft">\s*<BiLine k=\{mode === "forgot" \? "card\.bodyForgot" : "card\.bodyLogin"\}/.test(auth));
}

// C8 LI (R11 Major 1), rendered: the real page in jsdom, the reads stubbed with made-up rows. The approval the page opened
// with is "none"; somebody else approves while it is open; the teacher presses Approve.
console.log("=== C8 LI: the stale approval, rendered (the real lesson report page) ===");
{
  const { JSDOM } = await import("jsdom");
  const fixtures = {
    "@/hooks/useLessonReport": `
      import { useSyncExternalStore } from "react";
      const READY = {
        lesson: { title: "Sea animals", summary: "We named sea animals." },
        objectives: [{ text: "Name six sea animals", met: "yes" }, { text: "Use can / can't", met: "partly" }],
        students: [{ student_id: "kid-1", attendance: "Present", points: 3, name_moments: [] }],
        quiz: { title: "Quiz", questions: [{ kind: "choice", prompt: "A dolphin can ___", options: ["swim", "fly"], answer: "swim" }] },
      };
      const store = { data: null, at: 1, subs: new Set() };
      const emit = () => { store.at += 1; store.subs.forEach((f) => f()); };
      const subscribe = (f) => { store.subs.add(f); return () => store.subs.delete(f); };
      // C9: a read in the background (the page coming back into view) answers an approval made elsewhere.
      window.__readInBackground = (d) => { store.data = d; emit(); };
      export const useApprovedReport = () => {
        const data = useSyncExternalStore(subscribe, () => store.data);
        return { data, isSuccess: true, isPending: false, isError: false, isFetching: false, isFetchedAfterMount: true, dataUpdatedAt: store.at, refetch: async () => ({}) };
      };
      // The check before Approve: what the database answers NOW (window.__next), or a failure.
      export const useReadApprovalNow = () => async () => {
        window.__reads = (window.__reads ?? 0) + 1;
        if (window.__next === "fail") throw new Error("Failed to fetch");
        if (window.__next !== undefined) { store.data = window.__next; emit(); }
        return store.data;
      };
      // C10: the name read may take a while (window.__nameDelay ms), as a network read does: the notice must wait for it.
      export const useReadApproverName = () => async (id) => {
        await new Promise((r) => setTimeout(r, window.__nameDelay ?? 0));
        return (window.__names ?? {})[id] ?? null;
      };
      export const useReadWorkspaceAgain = () => () => { window.__workspaceAgain = (window.__workspaceAgain ?? 0) + 1; };
      // The approval (sendApproval's answer): it records the approval time the page sent; window.__refuse makes the
      // database refuse as the guard does (APPROVAL_CHANGED) because that approval was made in between.
      export const useApproveReport = () => ({
        isPending: false,
        mutateAsync: async (v) => {
          window.__rpc = (window.__rpc ?? 0) + 1;
          window.__expected = v.expectedApprovedAt;
          if (window.__refuse) {
            window.__next = window.__refuse;
            window.__refuse = undefined;
            // 40001 as 20261202130000 raises it; PT409 (HTTP 409) once 20261202160000 is pasted (C9).
            throw { code: window.__refuseCode ?? "40001", message: "APPROVAL_CHANGED: the report was approved again", details: null, hint: null };
          }
          // C9: a plain refusal (not the guard's), as RLS or a check in the function would answer.
          if (window.__deny) {
            window.__deny = false;
            throw { code: "42501", message: "Only a teacher of this class or an admin can approve its lesson report", details: null, hint: null };
          }
          store.data = { id: "lr-1", approved_at: "2026-12-01T15:30:00Z", approved_by: "teacher-1", review_homework_id: null, photo_ids: [] };
          window.__next = undefined;
          emit();
          // The guard answers the same instant written the jsonb way.
          return { report_id: "lr-1", homework_id: null, approved_at: "2026-12-01T15:30:00+00:00" };
        },
      });
      export const useBuildDraft = () => ({ isPending: false, mutateAsync: async () => ({}) });
      // Each child's own part (11 Dec 2026): "Write the children's parts again" and what the recording learnt since. Not this case's subject.
      export const useWriteChildParts = () => ({ isPending: false, mutateAsync: async () => ({}) });
      export const useChildPartsFreshness = () => ({ data: null });
      export const useLessonDraft = (id) => ({ data: { status: "ready", session_id: id, run: 1, body: READY, model: null, error: null, finished_at: "2026-12-01T10:00:00Z" } });
      export const useLessonReportTeacherCan = () => ({ data: true });
      export const useLessonPhotos = () => ({ data: [] });
      export const useLessonInfo = () => ({ data: null, isLoading: false, isError: false, isSuccess: true });
      export const useLessonRecords = () => ({ data: { names: { "kid-1": "An" }, enrolled: ["kid-1"], workOwner: {} }, isFetching: false });
    `,
    // The teacher's taps (1 Jan 2027): saved here as the database would, or refused (window.__tapRefused).
    "@/hooks/useLessonChildTaps": `
      import { useSyncExternalStore } from "react";
      let data = window.__savedTaps ?? {};
      const subs = new Set();
      const subscribe = (f) => { subs.add(f); return () => subs.delete(f); };
      const save = { isPending: false, mutate: (a, o) => {
        (window.__tapped ??= []).push(a);
        if (window.__tapRefused) { o?.onError?.(new Error("refused")); return; }
        data = { ...data, [a.studentId]: a.taps };
        subs.forEach((f) => f());
      } };
      export const useLessonChildTaps = () => ({ taps: { data: useSyncExternalStore(subscribe, () => data), isSuccess: true }, save });
    `,
    "@/hooks/useAuth": "export const useAuth = () => ({ user: { id: 'teacher-1' } });",
    "@/components/Layout": "export default ({ children }) => children;",
    "@/components/lessonReports/ClassReportDownload": "export const useClassReportDownload = () => ({ busy: false, run: async () => {}, progress: null, stageRef: null, failure: null }); export const ReportStage = () => null; export const DownloadFailed = () => null; export const downloadBusyLabel = () => 'Downloading…';",
    "@/components/lessonReports/LessonPhotoCapture": "export default () => null;",
    "@/components/lessonReports/LessonPlanPicker": "export default () => null;",
    "@/components/lessonReports/QuizLevelPanel": "export default () => null;",
    // Admin only: how many of the class's families can read the report (UX audit, 12 Dec 2026); not this test's subject.
    "@/components/lessonReports/FamilyReach": "export const FamilyReach = () => null;",
    // C9: the chip shows what the page tells it (approvalUnchecked), as a marker the cases read.
    "@/components/lessonWorkspace/LessonWorkspace": "export const LessonLifecycleChip = ({ approvalUnchecked }) => approvalUnchecked ? <span data-chip-unchecked=\"\" /> : null; export const LessonWorkspace = ({ report }) => report;",
  };
  const out = await build({
    absWorkingDir: repo, bundle: true, write: false, format: "iife", jsx: "automatic", logLevel: "silent",
    define: { "process.env.NODE_ENV": '"production"', "import.meta.env": "{}" },
    loader: { ".css": "empty", ".png": "empty", ".jpg": "empty", ".svg": "empty" },
    plugins: [{ name: "c8li-fixtures", setup(b) {
      b.onResolve({ filter: /^@\// }, ({ path }) => (path in fixtures ? { path, namespace: "c8li" } : undefined));
      b.onLoad({ filter: /.*/, namespace: "c8li" }, ({ path }) => ({ contents: fixtures[path], resolveDir: repo, loader: "tsx" }));
    } }],
    stdin: {
      resolveDir: repo, loader: "tsx", contents: `
        import { createRoot } from "react-dom/client";
        import { MemoryRouter, Route, Routes } from "react-router-dom";
        import Page from "@/pages/TeacherLessonReportReview";
        createRoot(document.getElementById("app")).render(
          <MemoryRouter initialEntries={["/teacher/lesson-report/ses-1?view=report"]}>
            <Routes><Route path="/teacher/lesson-report/:sessionId" element={<Page />} /></Routes>
          </MemoryRouter>
        );
      `,
    },
  });
  const code = out.outputFiles[0].text;
  const until = async (read) => { const end = Date.now() + 5000; do { const v = read(); if (v) return v; await new Promise((r) => setTimeout(r, 15)); } while (Date.now() < end); return null; };
  /** One fresh page per case: a new window, the bundle evaluated in it, made-up answers set first. */
  async function open(setup) {
    const dom = new JSDOM('<div id="app"></div>', { url: "https://hec.test/", runScripts: "outside-only", pretendToBeVisual: true });
    const w = dom.window;
    w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
    w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
    w.HTMLElement.prototype.scrollIntoView = function () { w.__scrolled = this.id || this.tagName; };
    w.HTMLElement.prototype.hasPointerCapture = () => false;
    w.scrollTo = () => {};
    w.structuredClone = (v) => structuredClone(v); // each edit clones the draft; jsdom's window has none
    setup?.(w);
    w.eval(code);
    const doc = w.document;
    await until(() => doc.body.textContent.includes("Ready to approve"));
    const buttons = (label) => [...doc.querySelectorAll("button")].filter((b) => b.textContent.trim() === label);
    const press = async (label, within) => {
      const scope = within ? doc.querySelector(within) : doc;
      const b = [...(scope?.querySelectorAll("button") ?? [])].find((x) => x.textContent.trim() === label && !x.disabled);
      b?.click();
      await new Promise((r) => setTimeout(r, 30));
      return !!b;
    };
    const type = async (label, text) => {
      const input = doc.querySelector(`input[aria-label="${label}"]`);
      Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype, "value").set.call(input, `${input.value}${text}`);
      input.dispatchEvent(new w.Event("input", { bubbles: true }));
      await new Promise((r) => setTimeout(r, 30));
    };
    // C10 (R13 Minor 4): every text the notice's live region held, in order (an empty region is not recorded).
    const live = () => doc.querySelector('[data-meanwhile-live][role="status"]');
    const watchLive = () => {
      const seen = [];
      const record = () => {
        const t = live()?.textContent.replace(/\s+/g, " ").trim() ?? "";
        if (t && seen[seen.length - 1] !== t) seen.push(t);
      };
      if (live()) new w.MutationObserver(record).observe(live(), { childList: true, subtree: true, characterData: true });
      return seen;
    };
    // The strip's own text (title, notice, sub-line), to count how often one time is said in it.
    const strip = () => doc.querySelector('[aria-label="Where this report stands"]')?.textContent.replace(/\s+/g, " ") ?? "";
    return { w, doc, buttons, press, type, live, watchLive, strip, text: () => doc.body.textContent.replace(/\s+/g, " "), dialog: () => doc.querySelector('[role="alertdialog"]') };
  }
  const ELSEWHERE = { id: "lr-1", approved_at: "2026-12-01T14:00:00Z", approved_by: "admin-9", review_homework_id: null, photo_ids: [] };
  const times = (s, t) => s.split(t).length - 1;
  const logged = console.log, errored = console.error;
  console.log = () => {}; // the click sound's "no Web Audio" line
  // A page that throws while rendering is a failure, not a line of noise (jsdom passes the window's errors to this console).
  const renderErrors = [];
  console.error = (...a) => {
    const s = a.map((x) => (x instanceof Error ? `${x.name}: ${x.message}` : String(x))).join(" ");
    if (/ReferenceError|TypeError|Uncaught|The above error occurred/.test(s)) renderErrors.push(s.slice(0, 200));
  };
  const results = [];
  const note = (n, c, x = "") => results.push([n, c, x]);
  try {
    // Taps (owner, 1 Jan 2027): one tap writes the child's highlight in both languages; approving with nothing is asked about, never blocked.
    {
      const box = (p, label) => p.doc.querySelector(`textarea[aria-label="${label}, An"]`)?.value;
      const pressed = (p) => [...(p.doc.querySelector('[role="group"][aria-label="What An did"]')?.querySelectorAll('[aria-pressed="true"]') ?? [])].map((b) => b.textContent.trim());
      const p = await open();
      note("taps: a child with nothing of their own is said so, and still does not stop the approval", p.text().includes("Nothing here says what An did.") && p.text().includes("Ready to approve"));
      await p.press("Approve and share with families");
      const asked = await until(() => p.dialog());
      note("taps: the approval names the child with nothing and can go on", !!asked && /1 child has nothing of their own yet: An\./.test(asked.textContent) && p.buttons("Approve and share").some((b) => !b.disabled), asked?.textContent.slice(0, 300));
      await p.press("Not yet");
      await until(() => !p.dialog());
      await p.press("Read aloud clearly", '[aria-label="What An did"]');
      note("taps: one tap is saved for the child", JSON.stringify(p.w.__tapped) === JSON.stringify([{ studentId: "kid-1", taps: [{ chip: "read_aloud", target: "" }] }]), JSON.stringify(p.w.__tapped));
      note("taps: ... and writes the lines, in both languages", box(p, "Highlight") === "An read aloud clearly today." && box(p, "Highlight in Vietnamese") === "Hôm nay An đọc to và rõ ràng."
        && box(p, "At home") === "Two minutes at home: listen to An read one page aloud." && !p.text().includes("Nothing here says what An did."), JSON.stringify([box(p, "Highlight"), box(p, "At home")]));
      const area = p.doc.querySelector('textarea[aria-label="Highlight, An"]');
      Object.getOwnPropertyDescriptor(p.w.HTMLTextAreaElement.prototype, "value").set.call(area, "An read the whole poem to the class.");
      area.dispatchEvent(new p.w.Event("input", { bubbles: true }));
      await new Promise((r) => setTimeout(r, 30));
      await p.press("Read aloud clearly", '[aria-label="What An did"]');
      note("taps: taken off again, what the teacher typed stays and the app's own lines go", box(p, "Highlight") === "An read the whole poem to the class." && box(p, "At home") === "" && pressed(p).length === 0, JSON.stringify([box(p, "Highlight"), box(p, "At home")]));
      p.w.__next = ELSEWHERE;
      await p.press("Approve and share with families");
      note("taps: a tap is an edit: a report approved elsewhere meanwhile is not replaced without asking", /Replace/.test((await until(() => p.dialog()))?.textContent ?? ""));
      p.w.close();
      const q = await open((w) => { w.__savedTaps = { "kid-1": [{ chip: "asked_question", target: "" }] }; });
      await until(() => box(q, "Highlight"));
      note("taps: made before the draft or on a phone, they are in the draft when it opens", box(q, "Highlight") === "An asked a question in English today." && pressed(q).join() === "Asked a question in English", JSON.stringify(box(q, "Highlight")));
      q.w.__tapRefused = true;
      await q.press("Read aloud clearly", '[aria-label="What An did"]');
      note("taps: one that could not be saved changes nothing", box(q, "Highlight") === "An asked a question in English today." && pressed(q).join() === "Asked a question in English");
      q.w.close();
    }
    // A. Nothing edited here; approved elsewhere meanwhile: no dialog, the page says it is approved and who approved it.
    {
      const p = await open((w) => { w.__names = { "admin-9": "Cô Lan" }; });
      note("the page opens ready to approve (no approval read yet)", p.text().includes("Ready to approve") && p.buttons("Approve and share with families").length > 0);
      const checkLineBefore = p.text().includes("The AI wrote this from the records. Check every line before approving.");
      p.w.__next = ELSEWHERE;
      await p.press("Approve and share with families");
      // C10 (R13 Minor 2), an intended change: the strip's title already says when, so the notice says who, without it.
      const said = await until(() => p.text().includes("While this page was open, Cô Lan approved this report."));
      note("A: Approve read the approval first (once), and opened NO dialog", p.w.__reads === 1 && !p.dialog(), `reads ${p.w.__reads}`);
      note("C10 Minor 2: A: the strip says the approval's time once (its title), the notice who", !!said
        && times(p.strip(), "1 Dec 2026, 21:00") === 1 && /^Approved for families on 1 Dec 2026, 21:00/.test(p.strip().trim()), p.strip());
      note("A: the strip now says approved, who approved it and when; nothing offers Approve", !!said
        && p.doc.querySelector('[data-readiness]')?.getAttribute("data-readiness") === "approved"
        && p.buttons("Approve and share with families").length === 0 && p.buttons("Approve again").length === 0, p.text().slice(0, 400));
      note("A: the strip is brought into view with focus on it (the button pressed has gone)", p.w.__scrolled === "lr-readiness" && p.doc.activeElement?.id === "lr-readiness");
      note("A: nothing was sent; the workspace's own approval read is asked again", (p.w.__rpc ?? 0) === 0 && (p.w.__workspaceAgain ?? 0) >= 1);
      // C11 (R14-LI-AUTH Minor 4): "Check every line before approving." only while the page can lead to an approval.
      note("C11 Minor 4: A: 'Check every line before approving.' while there is something to approve; gone once nothing needs approving",
        checkLineBefore && p.text().includes("The AI wrote this from the records.") && !p.text().includes("Check every line before approving"), p.text().slice(0, 300));
      p.w.close();
    }
    // B. The teacher edited; approved elsewhere meanwhile: the replace dialog, naming who and when, the loss stated.
    {
      const p = await open((w) => { w.__names = { "admin-9": "Cô Lan" }; });
      await p.type("Title", " (edited)");
      p.w.__next = ELSEWHERE;
      await p.press("Approve and share with families");
      const dlg = await until(() => p.dialog());
      const dt = dlg ? dlg.textContent.replace(/\s+/g, " ") : "";
      note("B: the dialog opened only after the read, as the replace dialog", p.w.__reads === 1 && /Replace the report families see\?/.test(dt)
        && !/Approve and share this report with families\?/.test(dt), dt.slice(0, 300));
      // C9 (R12 Minor 5), an intended change: the loss in its one sentence.
      note("B: it names who approved meanwhile and when, first, then what is lost",
        dt.indexOf("While this page was open, Cô Lan approved this report on 1 Dec 2026, 21:00.") >= 0
          && dt.indexOf("While this page was open") < dt.indexOf("This draft does not have any corrections made to the approved version.")
          && /Approving replaces that version\./.test(dt), dt.slice(0, 400));
      note("B: its button says what it does; focus is on Not yet", p.buttons("Replace what families see").length === 1
        && p.doc.activeElement?.textContent.trim() === "Not yet", `active: ${p.doc.activeElement?.textContent}`);
      note("B: the date in it never breaks", !!dlg && [...dlg.querySelectorAll("span.whitespace-nowrap")].some((s) => s.textContent === "1 Dec 2026, 21:00"));
      // Someone approves AGAIN while the dialog stands open: its button reads once more and sends nothing.
      // C9 (R12 Minor 2), an intended change: the dialog then CLOSES (it no longer stays open with a button that could only
      // stop again), and the strip, brought into view with focus, names who approved and says nothing was sent.
      p.w.__next = { ...ELSEWHERE, approved_at: "2026-12-01T14:20:00Z", approved_by: "teacher-2" };
      await p.press("Replace what families see", '[role="alertdialog"]');
      const closed = await until(() => !p.dialog());
      // C10 (R13 Minor 2), an intended change: the strip's sub-line says when ("Families see the version approved on …").
      const named = await until(() => p.text().includes("While this page was open, another teacher of this class or an admin approved this report. Nothing was sent."));
      note("B: approved again while the dialog was open: the button read again, sent nothing, and the dialog closed", !!closed && p.w.__reads === 2 && (p.w.__rpc ?? 0) === 0
        && !p.buttons("Replace what families see").length && !/It did not work\./.test(p.text()));
      await until(() => p.doc.activeElement?.id === "lr-readiness");
      note("B: …the strip names the newer approval, says nothing was sent (in its live region), and has focus",
        !!named && p.doc.activeElement?.id === "lr-readiness"
          && /Nothing was sent\.$/.test(p.doc.querySelector('[data-meanwhile-live][role="status"]')?.textContent.replace(/\s+/g, " ").trim() ?? ""),
        `active: ${p.doc.activeElement?.id} | ${p.text().slice(0, 300)}`);
      // Pressed again: the dialog names the newer approval; confirmed with nothing newer, it is sent once.
      await p.press("Approve again");
      const dlg2 = await until(() => p.dialog());
      const dt2 = dlg2 ? dlg2.textContent.replace(/\s+/g, " ") : "";
      note("B: pressed again, the dialog names the newer approval (who could have, when no name is readable)",
        /While this page was open, another teacher of this class or an admin approved this report on 1 Dec 2026, 21:20\./.test(dt2) && p.w.__reads === 3, dt2.slice(0, 300));
      await p.press("Replace what families see", '[role="alertdialog"]');
      await until(() => !p.dialog());
      note("B: confirmed with nothing newer: one more read, then the approval is sent once, with the approval time just read, exactly",
        p.w.__reads === 4 && p.w.__rpc === 1 && p.w.__expected === "2026-12-01T14:20:00Z", `reads ${p.w.__reads} rpc ${p.w.__rpc} expected ${p.w.__expected}`);
      const after = await until(() => p.doc.querySelector('[data-readiness]')?.getAttribute("data-readiness") === "approved");
      // Its own approval time comes back from the guard written another way ("+00:00" against "Z"): still its own.
      note("B: after its own approval the page is approved, and says no one else (nor 'you, elsewhere') approved it", !!after
        && !p.doc.querySelector("[data-approved-meanwhile]") && !/While this page was open|Nothing was sent/.test(p.text()));
      p.w.close();
    }
    // E. The database refuses (the guard: approved in between the page's last read and the call): nothing is retried; the
    // page reads again and says who approved it, never "refused".
    {
      // C9: the refusal as PT409 (HTTP 409), as 20261202160000 raises it; the page reads it as the same refusal.
      const p = await open((w) => { w.__names = { "admin-9": "Cô Lan" }; w.__refuseCode = "PT409"; });
      await p.type("Title", " (edited)");
      await p.press("Approve and share with families");
      const dlg = await until(() => p.dialog());
      p.w.__refuse = ELSEWHERE;
      await p.press("Approve and share", '[role="alertdialog"]');
      // C9 (R12 Minor 2), an intended change: the dialog closes; the strip says who approved it and that nothing was sent.
      const closed = await until(() => !p.dialog());
      note("E: the first approval goes with 'no approval seen' (null); refused, the dialog closes (no button left that could only fail again)",
        !!dlg && !!closed && p.w.__expected === null && !p.buttons("Approve and share").length);
      // C10 (R13 Minor 2), an intended change: the time is said by the strip's sub-line, not again in the notice.
      const told = await until(() => p.text().includes("While this page was open, Cô Lan approved this report. Nothing was sent."));
      await new Promise((r) => setTimeout(r, 300));
      note("E: the page read it again (once) and says who approved it; the approval was never sent again", !!told && p.w.__reads === 3 && p.w.__rpc === 1,
        `reads ${p.w.__reads} rpc ${p.w.__rpc}`);
      note("E: it is not taken for a refusal of the report (no 'refused' state, no server error on the page)",
        p.doc.querySelector('[data-readiness]')?.getAttribute("data-readiness") === "changed" && !/the last try was refused|The report was not approved/.test(p.text()));
      // C11 (R14-LI-AUTH, process note): the database's refusal keeps its own words behind Details in the strip, outside the
      // live region (so the notice is still spoken whole), and only on this path.
      const stripEl = p.doc.querySelector('[aria-label="Where this report stands"]');
      const details = [...(stripEl?.querySelectorAll("button") ?? [])].find((b) => b.textContent.trim() === "Details");
      details?.click();
      await new Promise((r) => setTimeout(r, 60));
      note("C11: E: the strip keeps the database's own message behind Details, outside the notice's live region",
        !!details && /APPROVAL_CHANGED: the report was approved again/.test(stripEl?.textContent ?? "")
          && !/APPROVAL_CHANGED/.test(p.live()?.textContent ?? ""), (stripEl?.textContent ?? "").slice(0, 400));
      p.w.close();
    }
    // E2. C9 (R12 Minor 2): the database refuses and the newer approval cannot be read: the dialog closes all the same, and
    // the page says it could not check (nothing was sent), with Check again; never a close with nothing said.
    {
      const p = await open();
      await p.type("Title", " (edited)");
      await p.press("Approve and share with families");
      await until(() => p.dialog());
      p.w.__refuse = "fail";
      await p.press("Approve and share", '[role="alertdialog"]');
      const closed = await until(() => !p.dialog());
      const said = await until(() => p.text().includes("Could not check whether this report was approved"));
      note("E2: refused, the newer approval unreadable: the dialog closes; 'could not check', Check again, the chip told; sent once",
        !!closed && !!said && p.buttons("Check again").length >= 1 && p.w.__rpc === 1 && !!p.doc.querySelector("[data-chip-unchecked]"), p.text().slice(0, 300));
      p.w.close();
    }
    // C. The check fails: no dialog, the page says so, and Check again is the one way on.
    {
      const p = await open();
      p.w.__next = "fail";
      await p.press("Approve and share with families");
      const said = await until(() => p.text().includes("Could not check whether this report was approved"));
      note("C: a failed check opens no dialog and says so; nothing offers Approve; Check again does", !!said && !p.dialog() && (p.w.__rpc ?? 0) === 0
        && p.buttons("Approve and share with families").length === 0 && p.buttons("Check again").length >= 1, p.text().slice(0, 300));
      // C9 (R12 Minor 3): the header chip is told, so it says "could not be checked", never "not yet" beside the strip.
      note("C9 Minor 3: the header chip is told the check failed", !!p.doc.querySelector("[data-chip-unchecked]"));
      p.w.__next = undefined;
      await p.press("Check again");
      const back = await until(() => p.text().includes("Ready to approve"));
      note("C: Check again reads it; with no approval the page is ready again", !!back && p.w.__reads === 2);
      note("C9 Minor 3: …and once it could check, the chip is no longer told so", !p.doc.querySelector("[data-chip-unchecked]"));
      p.w.close();
    }
    // F. C9 (R12 Minor 8): a refusal, then an approval made elsewhere after it. The refusal no longer stands: nothing edited
    // is "approved" with nothing to approve (no Try again, no error); edited is the replace dialog naming who, never "Try again".
    {
      const p = await open((w) => { w.__names = { "admin-9": "Cô Lan" }; });
      await p.press("Approve and share with families");
      await until(() => p.dialog());
      p.w.__deny = true;
      await p.press("Approve and share", '[role="alertdialog"]');
      await until(() => p.dialog()?.textContent.includes("It did not work."));
      await p.press("Not yet", '[role="alertdialog"]');
      await until(() => !p.dialog());
      const refused = await until(() => p.doc.querySelector('[data-readiness="refused"]'));
      note("F: refused: the page says so, with Try again and the error", !!refused && p.buttons("Try again").length > 0 && /The report was not approved/.test(p.text()));
      p.w.__readInBackground(ELSEWHERE);
      // C10 (R13 Minor 2), an intended change: the strip's title says when; the notice says who.
      const moved = await until(() => p.doc.querySelector('[data-readiness="approved"]')
        && p.text().includes("While this page was open, Cô Lan approved this report."));
      note("F: an approval made elsewhere after the refusal: approved, who and when; no Try again, no error, nothing to approve",
        !!moved
          && p.buttons("Try again").length === 0 && !/The report was not approved|the last try was refused/.test(p.text())
          && p.buttons("Approve again").length === 0 && (p.w.__rpc ?? 0) === 1, p.text().slice(0, 400));
      note("C9 Minor 7: …said in the strip's polite live region", /While this page was open, Cô Lan approved this report/.test(
        p.doc.querySelector('[data-meanwhile-live][role="status"][aria-live="polite"]')?.textContent ?? ""));
      p.w.close();
    }
    {
      const p = await open((w) => { w.__names = { "admin-9": "Cô Lan" }; });
      await p.type("Title", " (edited)");
      await p.press("Approve and share with families");
      await until(() => p.dialog());
      p.w.__deny = true;
      await p.press("Approve and share", '[role="alertdialog"]');
      await until(() => p.dialog()?.textContent.includes("It did not work."));
      await p.press("Not yet", '[role="alertdialog"]');
      await until(() => !p.dialog());
      // Nothing read in the background: the teacher presses Try again, and Approve's own check finds the newer approval.
      p.w.__next = ELSEWHERE;
      await p.press("Try again");
      const dlg = await until(() => p.dialog());
      const dt = dlg ? dlg.textContent.replace(/\s+/g, " ") : "";
      note("F: edited, Try again after an approval made elsewhere: the replace dialog naming who, not a 'Try again' of the refusal",
        /Replace the report families see\?/.test(dt) && /While this page was open, Cô Lan approved this report on 1 Dec 2026, 21:00\./.test(dt)
          && p.buttons("Replace what families see").length === 1 && !/Try again/.test(dlg?.querySelector("button:last-of-type")?.textContent ?? "")
          && !p.doc.querySelector('[data-readiness="refused"]'), dt.slice(0, 300));
      p.w.close();
    }
    // D. Nothing changed: the first-time dialog, still only after the read.
    {
      const p = await open();
      await p.press("Approve and share with families");
      const dlg = await until(() => p.dialog());
      note("D: no approval anywhere: the plain dialog, opened after the read", !!dlg && p.w.__reads === 1
        && /Approve and share this report with families\?/.test(dlg.textContent) && !/While this page was open|replaces/i.test(dlg.textContent));
      p.w.close();
    }
    // G. C10 (R13 Minor 4): an approval read in the background while the approver's name takes a moment to read. The
    // notice is set ONCE, whole, with the name: never "another teacher of this class or an admin" first and the name later.
    {
      const p = await open((w) => { w.__names = { "admin-9": "Cô Lan" }; w.__nameDelay = 150; });
      const seen = p.watchLive();
      note("C10 Minor 4: G: the notice's live region is atomic and polite", p.live()?.getAttribute("aria-atomic") === "true"
        && p.live()?.getAttribute("aria-live") === "polite");
      p.w.__readInBackground(ELSEWHERE);
      await until(() => p.doc.querySelector('[data-readiness="approved"]'));
      await new Promise((r) => setTimeout(r, 60));
      const early = p.live()?.textContent ?? "";
      await until(() => seen.length > 0);
      await new Promise((r) => setTimeout(r, 250));
      note("C10 Minor 4: G: the region said one sentence, once, with the name in it (nothing before the name was read)",
        early === "" && seen.length === 1 && seen[0] === "While this page was open, Cô Lan approved this report.", JSON.stringify({ early, seen }));
      p.w.close();
    }
    // H. C10 (R13 Minor 4): the dialog's own check stops for an approval made in between, and the name takes a moment: the
    // region says who and "Nothing was sent." together, once, after the dialog has gone; the strip still gets focus.
    {
      const p = await open((w) => { w.__names = { "teacher-2": "Thầy Sơn" }; });
      const seen = p.watchLive();
      await p.type("Title", " (edited)");
      await p.press("Approve and share with families");
      await until(() => p.dialog());
      p.w.__nameDelay = 150;
      p.w.__next = { ...ELSEWHERE, approved_at: "2026-12-01T14:20:00Z", approved_by: "teacher-2" };
      await p.press("Approve and share", '[role="alertdialog"]');
      await until(() => !p.dialog());
      await until(() => seen.length > 0);
      await until(() => p.doc.activeElement?.id === "lr-readiness");
      await new Promise((r) => setTimeout(r, 250));
      note("C10 Minor 4: H: after a stop the region says who and that nothing was sent, in one change; the strip has focus; nothing sent",
        seen.length === 1 && seen[0] === "While this page was open, Thầy Sơn approved this report. Nothing was sent."
          && p.doc.activeElement?.id === "lr-readiness" && (p.w.__rpc ?? 0) === 0, JSON.stringify(seen));
      note("C11: H: the page's own check stopped it (nothing was sent to the database): no Details in the strip",
        ![...(p.doc.querySelector('[aria-label="Where this report stands"]')?.querySelectorAll("button") ?? [])].some((b) => b.textContent.trim() === "Details"));
      p.w.close();
    }
    // I. C11 (R14-LI-AUTH Minor 5): the same stop with a name that takes a second to read. The dialog stays open and busy
    // ("Approving…") while it is read; the strip never has focus before its notice holds the name and "Nothing was sent."
    // (it took focus as soon as the dialog had gone and said why up to 4 s later).
    {
      const p = await open((w) => { w.__names = { "teacher-2": "Thầy Sơn" }; });
      const seen = p.watchLive();
      await p.type("Title", " (edited)");
      await p.press("Approve and share with families");
      await until(() => p.dialog());
      const atFocus = [];
      p.doc.addEventListener("focus", (e) => {
        if (e.target?.id === "lr-readiness") atFocus.push(p.live()?.textContent.replace(/\s+/g, " ").trim() ?? "");
      }, true);
      p.w.__nameDelay = 1000;
      p.w.__next = { ...ELSEWHERE, approved_at: "2026-12-01T14:20:00Z", approved_by: "teacher-2" };
      await p.press("Approve and share", '[role="alertdialog"]');
      await new Promise((r) => setTimeout(r, 500));
      const mid = { open: !!p.dialog(), busy: /Approving…/.test(p.dialog()?.textContent ?? ""), said: seen.slice(), focused: atFocus.length };
      await until(() => !p.dialog());
      await until(() => p.doc.activeElement?.id === "lr-readiness");
      await new Promise((r) => setTimeout(r, 250));
      note("C11 Minor 5: I: while the name is read the dialog stays open and busy, and nothing is said or focused under it",
        mid.open && mid.busy && mid.said.length === 0 && mid.focused === 0, JSON.stringify(mid));
      note("C11 Minor 5: I: the strip takes focus only once its notice holds the name and 'Nothing was sent.', said once; nothing sent",
        atFocus.length >= 1 && atFocus[0] === "While this page was open, Thầy Sơn approved this report. Nothing was sent."
          && seen.length === 1 && seen[0] === atFocus[0] && p.doc.activeElement?.id === "lr-readiness" && (p.w.__rpc ?? 0) === 0,
        JSON.stringify({ atFocus, seen }));
      p.w.close();
    }
  } finally {
    console.log = logged;
    console.error = errored;
  }
  for (const [n, c, x] of results) ok(`rendered: ${n}`, c, c ? "" : x);
  // C10: 27 before, and A's time said once (1), G (2), H (1). C11: A's sources line (1), I (2), E's and H's Details (2).
  ok("rendered: every case ran", results.length === 44, String(results.length));
  ok("rendered: no page threw (no React error logged in any case)", !renderErrors.length, renderErrors.slice(0, 2).join(" | "));
}


// ------------------------------------------------------------------ Lark import: running or stopped (2 Dec 2026)
// Jupiter, 1 Dec: the Lark import died with its page at 23:30 Hanoi (a reload 25 s after a deploy) and the step said
// "In progress" for 7 hours. An importing track whose last part is older than LARK_STALL_MS now reads "Stopped", with
// since when, the parts on the server and the way to carry on; a reader that sends none of the new fields gets the old step.
console.log("=== Lark import: running or stopped ===");
{
  const lk = (l) => l.steps.find((s) => s.id === "lark");
  const at = Date.parse("2026-12-01T23:35:00Z");
  const dead = { importing: 3, complete: 0, lastUpdateAt: "2026-12-01T16:30:39Z", readAt: at, partsDone: 36, partsTotal: 78 };

  // no new fields: exactly the step as it was
  const old = lk(life({ hasReport: true }, { lark: { importing: 1, complete: 1 } }));
  eq("old input: the step as before", [old.state, old.stateWord, old.detail, old.next, old.percent],
    ["current", "In progress", "1 of 2 mic tracks imported.", "The import finishes on the computer that started it.", null]);

  // stopped, with a report already made
  const stopped = life({ hasReport: true }, { lark: dead });
  const s1 = lk(stopped);
  eq("stopped: blocked, its word Stopped", [s1.state, s1.stateWord], ["blocked", "Stopped"]);
  eq("stopped: since when (Hanoi) and the parts there", s1.detail, "0 of 3 mic tracks imported. No part has reached the server since 1 Dec 2026, 23:30; 36 of 78 parts are there.");
  ok("stopped: names the page and buttons as the app labels them",
    /Record & transcripts > Recorded in class/.test(s1.next) && /press "Add Lark mics" on this lesson and pick the same files again/.test(s1.next)
      && /press "Transcribe again with the mics"/.test(s1.next), s1.next);
  eq("stopped: it is the step needing attention, amber", [stopped.current?.id, stopped.headline, stopped.tone], ["lark", "Lark mics: stopped", "warn"]);
  ok("stopped: never 'In progress', so no progress-figure line", s1.stateWord !== "In progress" && s1.state !== "current");
  const row = W.recordingRowState(stopped);
  eq("stopped: the list row says it too", [row.step, row.stateWord, row.tone], ["lark", "Stopped", "warn"]);
  const priv = W.audioPrivacyOf("present", stopped, "unknown");
  ok("stopped: the privacy line still shows (where the audio goes, the deletion after the report)", priv.where && priv.afterReport);

  // stopped, no report yet: the button that releases the hold
  const noReport = life({}, { lark: dead });
  const s2 = lk(noReport);
  ok("stopped, no report: Done, transcribe now", /press "Done, transcribe now"/.test(s2.next) && !/Transcribe again/.test(s2.next), s2.next);
  ok("stopped, no report: the privacy line still shows", W.audioPrivacyOf("present", noReport, "unknown").where);

  // audio gone: no way to carry on
  eq("stopped, audio deleted: says it cannot be carried on", lk(life({ hasReport: true }, { lark: { ...dead, audioGone: true } })).next,
    "It cannot be carried on: the lesson's audio has been deleted.");

  // running: parts and a real percent, and the warning that the page must stay open
  const live = lk(life({ hasReport: true }, { lark: { importing: 1, complete: 1, lastUpdateAt: "2026-12-01T16:28:00Z", readAt: Date.parse("2026-12-01T16:30:00Z"), partsDone: 13, partsTotal: 26 } }));
  eq("running: In progress with its parts", [live.state, live.stateWord, live.detail, live.percent],
    ["current", "In progress", "1 of 2 mic tracks imported; 13 of 26 parts are on the server.", 50]);
  eq("running: keep the page open", live.next, W.LARK_KEEP_OPEN);
  // 2 Dec 2026: the import belongs to the app now (src/lib/larkImports): another page or a reload no longer stops it.
  ok("running: says what pauses it, truly", /any page/.test(W.LARK_KEEP_OPEN) && /sleeps/.test(W.LARK_KEEP_OPEN) && !/leaving or reloading/.test(W.LARK_KEEP_OPEN) && !/background/i.test(W.LARK_KEEP_OPEN));

  // the edge: exactly LARK_STALL_MS is still running; a moment more is stopped
  const edge = (ms) => lk(life({ hasReport: true }, { lark: { importing: 1, complete: 0, lastUpdateAt: "2026-12-01T16:00:00Z", readAt: Date.parse("2026-12-01T16:00:00Z") + ms } })).state;
  eq("edge: 10 min is running, 10 min + 1 s is stopped", [edge(W.LARK_STALL_MS), edge(W.LARK_STALL_MS + 1000)], ["current", "blocked"]);

  // half the facts: no stall judged without both times; parts without times still show
  const half = lk(life({ hasReport: true }, { lark: { importing: 2, complete: 1, lastUpdateAt: "2026-12-01T16:30:39Z", partsDone: 5, partsTotal: 52 } }));
  eq("no read time: not judged stopped, the old next line, the parts shown", [half.state, half.next, half.detail, half.percent],
    ["current", "The import finishes on the computer that started it.", "1 of 3 mic tracks imported; 5 of 52 parts are on the server.", 9]);
  const badParts = lk(life({ hasReport: true }, { lark: { importing: 1, complete: 0, partsDone: 3, partsTotal: 0 } }));
  eq("no total: no figure, no percent", [badParts.detail, badParts.percent], ["0 of 1 mic track imported.", null]);

  // a finished import is unchanged by the new fields
  eq("done: unchanged", lk(life({ hasReport: true }, { lark: { importing: 0, complete: 3, lastUpdateAt: "2026-12-01T16:30:39Z", readAt: at } })).detail, "3 mic tracks imported.");

  // the page's own date format, and the open page rereads while an import is unfinished
  eq("stopped: the date is the page's own format (hanoiDateTime)", W.hanoiDateTime("2026-12-01T16:30:39Z"), "1 Dec 2026, 23:30");
  ok("the workspace read refetches every minute while an import is unfinished", /refetchInterval: \(q\) =>.*lark.{1,3}importing.*60_000 : false/.test(readFileSync(resolve(repo, "src/hooks/useLessonWorkspace.ts"), "utf8")));
  ok("stopped: no instruction to sign in as someone else", !/sign in as/.test(s1.next) && /^The person who started it can carry on:/.test(s1.next), s1.next);

  // the readers send the facts: when it last moved, the expected length, and one read of confirmed mic parts
  const hook = readFileSync(resolve(repo, "src/hooks/useLessonWorkspace.ts"), "utf8");
  const rows = readFileSync(resolve(repo, "src/components/lessonWorkspace/recordingRows.ts"), "utf8");
  for (const [name, text] of [["workspace", hook], ["list rows", rows]]) {
    ok(name + ": reads import_updated_at and expected_ms", /import_state, import_updated_at, expected_ms/.test(text));
    ok(name + ": one read of confirmed mic parts, only for imports still running",
      /from\("class_recording_chunks"\)\.select\("(recording_id, )?track"\)/.test(text) && /\.not\("confirmed_at", "is", null\)\)/.test(text)
        && /Math\.ceil\(Number\((t|x)\.expected_ms\) \/ 240000\)/.test(text));
    ok(name + ": sends lastUpdateAt, readAt, partsDone, partsTotal, audioGone", ["lastUpdateAt", "readAt", "partsDone", "partsTotal", "audioGone"].every((k) => text.includes(k)));
  }
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
