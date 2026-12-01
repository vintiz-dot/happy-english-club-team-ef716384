// Phone recordings under Record & transcripts (owner, 1 Dec 2026: "let me be able to upload from my phone").
//   - src/lib/phoneRecording.ts: which way a file goes (Whisper up to 25 MB, the lesson monitor up to 100 MB),
//     the type it is stored with, the queue stage and what the page says;
//   - supabase/functions/_lib/engine-segments.ts: the lesson monitor's segments as transcribe-lesson-audio reads them;
//   - the same queue stage in the page, the edge function's module and the VM job (scripts/lesson-monitor/phone_uploads.py);
//   - the 100 MB in the page, the hec-files Worker and the class-recordings bucket (20261201090000);
//   - transcribe-lesson-audio takes segments only from an admin sign-in and then skips its own download and Whisper.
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

console.log(`phone recording upload: ${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
