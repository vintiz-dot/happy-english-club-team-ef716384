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
  return W.lessonLifecycle({ recording: r, recordingRead: "ok", recordedS: over.recordedS ?? rec.recordedS, abandonReason: over.abandonReason ?? null,
    runReason: over.run?.reason ?? null, lark: null, draft: null, approvedAt: null, runsVisible: false, ...extra });
};
const st = (l, id) => l.steps.find((s) => s.id === id)?.state ?? "absent";
const keysSeen = new Set();
const cases = [
  ["recording", { status: "recording" }, { record: "current", upload: "later", transcribe: "later" }, "record"],
  ["uploading", { status: "uploading" }, { record: "done", upload: "current", transcribe: "later" }, "upload"],
  ["failed", { status: "abandoned", abandonReason: "browser closed" }, { record: "failed", upload: "blocked", transcribe: "blocked" }, "record"],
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
  const f = life({ status: "abandoned", abandonReason: "browser closed" });
  eq("failed: danger tone", f.tone, "danger");
  ok("failed: says how much was saved and what happens next", /50 min of audio were saved/.test(f.current.detail) && /paste a transcript/i.test(f.current.next));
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
  const none = W.lessonLifecycle({ recording: null, recordingRead: "none", recordedS: null, lark: null, draft: null, approvedAt: null, runsVisible: false });
  eq("no recording: record skipped, no upload or transcribe steps", [st(none, "record"), st(none, "upload"), st(none, "transcribe")], ["skipped", "absent", "absent"]);
  const unread = W.lessonLifecycle({ recording: null, recordingRead: "unreadable", recordedS: null, lark: null, draft: null, approvedAt: null, runsVisible: false });
  ok("unreadable recording: says this account cannot read it, never 'no recording'", /cannot read/.test(unread.steps[0].detail) && !/No recording/.test(unread.steps[0].detail));
}
console.log("=== recordingRowState: one line per list row, in the lifecycle's own words ===");
{
  const row = (over, extra = {}) => W.recordingRowState(life(over, extra));
  const none = W.lessonLifecycle({ recording: null, recordingRead: "none", recordedS: null, lark: null, draft: null, approvedAt: null, runsVisible: false });
  const unread = W.lessonLifecycle({ recording: null, recordingRead: "unreadable", recordedS: null, lark: null, draft: null, approvedAt: null, runsVisible: false });
  eq("no recording: nothing to say", W.recordingRowState(none), null);
  eq("unreadable recording: nothing claimed", W.recordingRowState(unread), null);
  eq("recording now: the record step", [row({ status: "recording" }).step, row({ status: "recording" }).tone], ["record", "neutral"]);
  eq("uploading: the upload step", row({ status: "uploading" }).step, "upload");
  eq("failed: the record step, danger", [row({ status: "abandoned" }).step, row({ status: "abandoned" }).tone], ["record", "danger"]);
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
eq("labels: a name only for named and tapped; a guess is a question", mv.lines.map((l) => l.speaker.label),
  ["Teacher", "Bee", "Max", "Zoe?", "Several voices", "A child at mic 2", "Not known", "Teacher", "Not known"]);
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
  eq("children's seconds by id, largest first", s.childrenS, [{ childId: BEE, seconds: 40.2 }, { childId: MAX, seconds: 12 }]);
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
  ok("no panel repeats the flagged audio claims", !/never leaves|school laptop|3 hours|kept only until/i.test(panels));
  ok("no panel draws a waveform", !/waveform\s*=|<path[^>]*wave|peaks/i.test(panels));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
