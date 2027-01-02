// Phone recordings under Record & transcripts (owner, 1 Dec 2026: "let me be able to upload from my phone").
//   - src/lib/phoneRecording.ts: which way a file goes (Whisper up to 25 MB, the lesson monitor up to 100 MB),
//     the type it is stored with, the queue stage and what the page says;
//   - supabase/functions/_lib/engine-segments.ts: the lesson monitor's segments as transcribe-lesson-audio reads them;
//   - the same queue stage in the page, the edge function's module and the VM job (scripts/lesson-monitor/phone_uploads.py);
//   - the 100 MB in the page, the hec-files Worker and the class-recordings bucket (20261201090000);
//   - transcribe-lesson-audio takes segments only from an admin sign-in and then skips its own download and Whisper;
//   - supabase/functions/_lib/lesson-audio-vtt.ts (12 Dec 2026): the time on each transcript line is rounded once, and
//     the lesson monitor's long transcripts are labelled past the 2,400th segment, with what was left said in the text.
import { build } from "esbuild";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const dir = mkdtempSync(join(tmpdir(), "hec-phone-upload-"));
async function load(rel, name) {
  const out = await build({ entryPoints: [resolve(repo, rel)], bundle: true, write: false, format: "esm", platform: "neutral", logLevel: "silent" });
  const f = join(dir, name);
  writeFileSync(f, out.outputFiles[0].text);
  return import(pathToFileURL(f).href);
}
const P = await load("src/lib/phoneRecording.ts", "phone.mjs");
const E = await load("supabase/functions/_lib/engine-segments.ts", "engine.mjs");
const V = await load("supabase/functions/_lib/lesson-audio-vtt.ts", "vtt.mjs");
const text = (rel) => readFileSync(resolve(repo, rel), "utf8");

let failed = 0, passed = 0;
const ok = (name, cond, extra = "") => { if (cond) passed++; else { failed++; console.error(`FAIL ${name} ${extra}`); } };
const eq = (name, got, want) => ok(name, JSON.stringify(got) === JSON.stringify(want), `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);

// ---- 1. which way a file goes
const MB = 1_000_000, MiB = 1024 * 1024;
eq("an empty file is refused", P.audioRoute(0).route, "refused");
eq("a short memo goes to Whisper", P.audioRoute(9 * MB).route, "whisper");
eq("exactly the Whisper cap goes to Whisper", P.audioRoute(P.WHISPER_MAX_BYTES).route, "whisper");
eq("one byte over goes to the lesson monitor", P.audioRoute(P.WHISPER_MAX_BYTES + 1).route, "engine");
eq("Mars 30 Nov (67 min, 65 MB) goes to the lesson monitor", P.audioRoute(65_106_999).route, "engine");
eq("100 MiB is still taken", P.audioRoute(100 * MiB).route, "engine");
const big = P.audioRoute(100 * MiB + 1);
ok("over 100 MiB is refused with what to do", big.route === "refused" && /100 MB/.test(big.reason) && /Voice Memos/.test(big.reason), big.reason);

// ---- 2. the type the store is told (the bucket takes only the audio types it lists)
eq("an iPhone memo keeps its type", P.audioContentType("Mars.m4a", "audio/x-m4a"), "audio/x-m4a");
eq("no type, .m4a", P.audioContentType("Mars.m4a", ""), "audio/x-m4a");
eq("octet-stream, .MP3", P.audioContentType("x.MP3", "application/octet-stream"), "audio/mpeg");
eq("no extension at all", P.audioContentType("recording", ""), "audio/mpeg");
const allowed = ["audio/mpeg", "audio/mp4", "audio/wav", "audio/x-wav", "audio/webm", "audio/m4a", "audio/x-m4a", "audio/mp3", "video/mp4"];
for (const n of ["a.m4a", "a.mp4", "a.mp3", "a.wav", "a.webm", "a"]) ok(`${n} maps to a type the bucket takes`, allowed.includes(P.audioContentType(n, "")));

// ---- 3. the queue
eq("queued fields", P.queuedFields(), { status: "processing", processing_stage: "queued_for_monitor",
  raw_text: "[Audio uploaded - waiting for the lesson monitor to transcribe it]", error_message: null });
ok("queued and working are both the lesson monitor's", P.isQueuedForEngine("queued_for_monitor") && P.isQueuedForEngine("monitor_transcribing"));
ok("Whisper's stages are not", !P.isQueuedForEngine("transcribing") && !P.isQueuedForEngine(null));
ok("the waiting sentence says it may close the page", /close this page/.test(P.stageText("queued_for_monitor", "Mars.m4a")) && /Mars\.m4a/.test(P.stageText("queued_for_monitor", "Mars.m4a")));
ok("the placeholder is too short for the lesson report to read as a transcript (pickPastedTranscript: 200 chars)", P.queuedFields().raw_text.length < 200);
const py = text("scripts/lesson-monitor/phone_uploads.py");
eq("the VM job waits on the same stage", /^QUEUED = "([^"]+)"/m.exec(py)?.[1], P.ENGINE_QUEUED_STAGE);
eq("the VM job works under the same stage", /^WORKING = "([^"]+)"/m.exec(py)?.[1], P.ENGINE_WORKING_STAGE);
eq("the edge module names the same stage", E.ENGINE_QUEUED_STAGE, P.ENGINE_QUEUED_STAGE);
eq("the VM job reads the same bucket", /^BUCKET = "([^"]+)"/m.exec(py)?.[1], P.PHONE_AUDIO_BUCKET);
ok("the page sends big files through the file store (R2)", /R2_BUCKETS[^\n]*"class-recordings"/.test(text("src/lib/files.ts")));

// ---- 4. 100 MB everywhere
const worker = text("hec-files/worker/src/index.ts");
ok("the Worker's cap is the page's", /MAX_UPLOAD_BYTES = 100 \* 1024 \* 1024/.test(worker) && P.ENGINE_MAX_BYTES === 100 * MiB);
ok("the Worker serves class-recordings", /R2_BUCKETS = "[^"]*class-recordings/.test(text("hec-files/worker/wrangler.toml")));
const mig = text("supabase/migrations/20261201090000_class_recordings_phone_uploads.sql");
ok("the bucket takes 100 MiB (file_objects' trigger holds R2 to it)", /file_size_limit = 104857600/.test(mig) && /id = 'class-recordings'/.test(mig) && 104857600 === P.ENGINE_MAX_BYTES);
ok("the migration never lowers a limit", /file_size_limit < 104857600/.test(mig));

// ---- 5. the lesson monitor's segments
const r = E.readEngineSegments([
  { start: 3, end: 5.5, text: "  Open your\n books. " },
  { start: 0.5, end: 2, text: "Good evening." },
  { start: 6, end: 7, text: "   " },
], 90);
eq("segments sorted, spaces tidied, empty dropped, ids renumbered", r, { segments: [
  { id: 0, start: 0.5, end: 2, text: "Good evening." }, { id: 1, start: 3, end: 5.5, text: "Open your books." }], duration: 90 });
eq("no duration: the last segment's end", E.readEngineSegments([{ start: 1, end: 4, text: "a" }], undefined).duration, 4);
for (const [name, bad] of [["not a list", "x"], ["empty", []], ["negative start", [{ start: -1, end: 2, text: "a" }]],
  ["end before start", [{ start: 5, end: 2, text: "a" }]], ["NaN", [{ start: "x", end: 2, text: "a" }]],
  ["past six hours", [{ start: 1, end: 6 * 3600 + 1, text: "a" }]]]) {
  ok(`refused: ${name}`, typeof E.readEngineSegments(bad, 10) === "string");
}
ok("too many segments refused", typeof E.readEngineSegments(Array.from({ length: E.ENGINE_MAX_SEGMENTS + 1 }, (_, i) => ({ start: i, end: i + 1, text: "a" })), 10) === "string");
eq("a long text is cut at 2000", E.readEngineSegments([{ start: 0, end: 1, text: "a".repeat(5000) }], 1).segments[0].text.length, 2000);

// ---- 6. transcribe-lesson-audio
const fn = text("supabase/functions/transcribe-lesson-audio/index.ts");
const adminCheck = fn.indexOf('gate.roles.has("admin")'), readCall = fn.indexOf("readEngineSegments(body.segments");
ok("segments are read only after the admin check", adminCheck > 0 && readCall > adminCheck);
ok("a teacher sending segments gets 403", /Only the lesson monitor sends a transcript here\." \}, 403\)/.test(fn));
ok("with segments, no download and no Whisper", /if \(!given\) \{[^]*?\.from\("class-recordings"\)[^]*?\.download/.test(fn) && /given\s*\?\s*\{ text: given\.segments/.test(fn));
ok("the pipeline gets them", /runAudioPipeline\(sb, tr, key, given\)/.test(fn));

// ---- 7. the time on a transcript line (12 Dec 2026: 754.9997 s was written 00:12:34.1000)
eq("a fraction that rounds up carries into the seconds", V.formatVttTimestamp(754.9997), "00:12:35.000");
eq("and into the minutes", V.formatVttTimestamp(59.9996), "00:01:00.000");
eq("and into the hours", V.formatVttTimestamp(3599.9995), "01:00:00.000");
eq("a plain time", V.formatVttTimestamp(3723.456), "01:02:03.456");
eq("the start", V.formatVttTimestamp(0), "00:00:00.000");
eq("a fraction that rounds down", V.formatVttTimestamp(1.0004), "00:00:01.000");
eq("not a number is the start, never NaN in the file", V.formatVttTimestamp(Number.NaN), "00:00:00.000");
{
  let bad = "";
  for (let i = 0; i < 20000 && !bad; i++) {
    const t = (i * 7919.137) % 21600 + (i % 7 === 0 ? 0.9996 : 0);
    const got = V.formatVttTimestamp(t);
    const m = /^(\d{2}):([0-5]\d):([0-5]\d)\.(\d{3})$/.exec(got);
    if (!m || Math.abs((+m[1] * 3600 + +m[2] * 60 + +m[3]) * 1000 + +m[4] - t * 1000) > 0.5001) bad = `${t} -> ${got}`;
  }
  ok("every time is HH:MM:SS.mmm and within half a millisecond of the real one", !bad, bad);
}

// ---- 8. the speaker labeller reaches the whole of a long recording (12 Dec 2026: it stopped at 2,400 segments)
{
  const segs = (n) => Array.from({ length: n }, (_, i) => ({ id: i, start: i * 2, end: i * 2 + 1, text: `line ${i}` }));
  const everyone = async (batch) => new Map(batch.map((s) => [s.id, "Teacher"]));
  const whisper = { batchSize: 120, maxBatches: 20, concurrency: 8, contextTail: 8, budgetMs: null, waveMs: 40_000 };
  const engine = { ...whisper, maxBatches: null, budgetMs: 110_000 };

  // The lesson monitor's segments: every batch, while the clock allows.
  const calls = [];
  const all = await V.labelInWaves(segs(5000), engine, async (batch, context, leftMs) => { calls.push({ n: batch.length, context, leftMs }); return everyone(batch); }, () => 0);
  eq("5,000 segments from the lesson monitor: every one is labelled", [all.labelById.size, all.skipped, all.firstSkipped], [5000, 0, null]);
  eq("in 42 calls of at most 120", [calls.length, Math.max(...calls.map((c) => c.n)), calls[41].n], [42, 120, 80]);
  ok("the first call has no lines before it, the others the eight just before", calls[0].context === "" && calls[1].context === segs(120).slice(-8).map((s) => s.text).join("\n"));
  ok("each call is told how long it has", calls.every((c) => c.leftMs === 110_000));

  // The clock: each wave takes 30 s here, so waves start at 0, 30, 60 s and not at 90 s (under 40 s left).
  // (The clock is read once at the start and once before each wave.)
  let reads = 0; const lefts = [];
  const slow = await V.labelInWaves(segs(5000), engine, async (batch, _c, leftMs) => { lefts.push(leftMs); return everyone(batch); },
    () => Math.max(0, reads++ - 1) * 30_000);
  eq("a slow day: three waves are labelled and the rest is counted", [slow.labelById.size, slow.skipped, slow.firstSkipped?.id], [2880, 2120, 2880]);
  eq("the calls of each wave are told what is left of the time", [...new Set(lefts)], [110_000, 80_000, 50_000]);
  const note = V.unlabelledNote(slow.skipped, 5000, slow.firstSkipped.start);
  eq("what was left is one NOTE line with where it starts", note, "NOTE The speakers were not worked out for 2120 of 5000 lines, the first at 01:36:00: this recording is too long to do in one go. Those lines say Unknown.");
  ok("a NOTE line never holds an arrow or a line break (WebVTT)", !note.includes("-->") && !note.includes("\n"));
  eq("nothing left, no note", V.unlabelledNote(0, 5000, null), "");
  let once = 0;
  const late = await V.labelInWaves(segs(200), { ...engine, budgetMs: 10 }, everyone, () => (once++ ? 1_000_000 : 0));
  eq("the first wave always runs, however late", [late.labelById.size, late.skipped], [200, 0]);
  // A call the clock cut off answers null: its lines are counted with the ones no call was made for. Here the
  // second wave (calls 9 to 16) starts with 50 s left and calls 10 and 12 do not finish; no third wave starts.
  let n = 0, tick = 0;
  const cut = await V.labelInWaves(segs(5000), engine, async (batch) => { n++; return n === 10 || n === 12 ? null : everyone(batch); },
    () => Math.max(0, tick++ - 1) * 60_000);
  eq("lines of a call that was cut off are counted too, from the first of them", [cut.labelById.size, cut.skipped, cut.firstSkipped?.id], [1680, 3320, 1080]);
  // A call that failed for another reason answers an empty list, as before: Unknown lines, no note.
  const failed = await V.labelInWaves(segs(240), engine, async (batch) => (batch[0].id === 0 ? new Map() : everyone(batch)), () => 0);
  eq("a call that failed is not the clock's doing", [failed.labelById.size, failed.skipped, failed.firstSkipped], [120, 0, null]);

  // A Whisper upload is as it was: 20 calls and no clock; more than 2,400 would now be said.
  const w = await V.labelInWaves(segs(2500), whisper, async (batch, _c, leftMs) => { if (leftMs !== null) throw new Error("a clock on the Whisper path"); return everyone(batch); });
  eq("a Whisper upload: 20 calls, no clock", [w.labelById.size, w.skipped, w.firstSkipped?.id], [2400, 100, 2400]);

  ok("the function labels through it, the lesson monitor's segments without the 20-call cap",
    /await labelInWaves\(/.test(fn) && /maxBatches: fromEngine \? null : SEGMENT_BATCH_LIMIT/.test(fn) && /budgetMs: fromEngine \? ENGINE_LABEL_BUDGET_MS : null/.test(fn)
    && !/\.slice\(0, SEGMENT_BATCH_LIMIT\)/.test(fn));
  ok("the pipeline says which path it is and writes the note into the transcript",
    /diarizeSegments\(key, segments, rosterNames, teacherNames, !!given\)/.test(fn) && /toLabeledVtt\(utterances, note\)/.test(fn));
  ok("the function no longer has its own time formatter", !/function formatVttTimestamp/.test(fn));
  ok("a call the clock cut off answers null, any other failure an empty list as before",
    /const routed = await withinMs\(asked, leftMs\);\s*if \(routed === null\) \{[^}]*return null;/.test(fn));
  eq("no clock: the answer, however late", await V.withinMs(new Promise((r) => setTimeout(() => r("x"), 20)), null), "x");
  eq("a clock that runs out answers null", await V.withinMs(new Promise((r) => setTimeout(() => r("x"), 3000)), 1), null);
  eq("a refusal in time is passed on", await V.withinMs(Promise.reject(new Error("no")), 5000).catch((e) => e.message), "no");
  // The three readers of these transcripts skip a NOTE line.
  for (const rel of ["supabase/functions/analyze-transcript/index.ts", "supabase/functions/_lib/lesson-report-draft.ts", "src/lib/sessionClassReport.ts"]) {
    ok(`${rel} skips a NOTE line`, /\/\^NOTE\\b\//.test(text(rel)));
  }
}

console.log(`phone recording upload: ${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
