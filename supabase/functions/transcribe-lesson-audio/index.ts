/**
 * transcribe-lesson-audio Edge Function
 * =======================================
 * Upgrades transcript ingestion to accept the raw class recording itself.
 * The frontend uploads the audio file to the `class-recordings` bucket,
 * inserts a `class_transcripts` row (raw_text placeholder, source_format
 * 'audio', audio_storage_path set, status 'processing'), then invokes this
 * function with the row id. Pipeline:
 *
 *   1. Download the audio and send it to OpenAI Whisper
 *      (audio/transcriptions, response_format=verbose_json) — returns the
 *      full text PLUS segment-level timestamps (start/end per utterance).
 *   2. Batch the timestamped segments and ask an LLM to attribute each one
 *      to a speaker (roster name / "Teacher" / "Unknown") using the same
 *      call-out cues as the text-transcript diarizer. Speaker labeling is
 *      the LLM's only job — every timestamp on the final utterances is
 *      Whisper's own, never fabricated, because labels are mapped back
 *      onto the original segments by index.
 *   3. Merge consecutive same-speaker segments into utterances and render
 *      a labeled, timestamped WebVTT (`<v Speaker>text</v>` cues with real
 *      HH:MM:SS.mmm timestamps) into class_transcripts.raw_text.
 *   4. Chain analyze-transcript (background:true) for everything downstream:
 *      stats, error logging, CEFR, point-award mining, profile refresh.
 *
 * The pipeline runs ENTIRELY in the background (EdgeRuntime.waitUntil): the
 * handler validates, stamps processing_stage='transcribing', and responds
 * `{queued:true}` in milliseconds. Long recordings used to outlive the
 * synchronous request window and get killed mid-Whisper. The client polls
 * class_transcripts (status / processing_stage / error_message) for progress.
 *
 * Input:  { transcript_id: string }
 * Output: { success: true, queued: true, transcript_id }
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.75.0";
import { callerHoldsClass } from "../_lib/auth.ts";
import { requireSpender, STAFF_ROLES, type SpendGate } from "../_lib/ai-gate.ts";
import { readEngineSegments, type EngineTranscript } from "../_lib/engine-segments.ts";
import { formatVttTimestamp, labelInWaves, unlabelledNote, withinMs } from "../_lib/lesson-audio-vtt.ts";

// One run is a whole lesson through Whisper plus the speaker labeler, then
// the analysis hand-off. Staff only; nothing calls this with the service-role
// key, so that key is refused like any other non-session (requireSpender).
const GATE: SpendGate = { name: "transcribe-lesson-audio", roles: STAFF_ROLES, limit: 10, windowMs: 10 * 60_000 };

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

// OpenAI's whisper-1 endpoint hard-caps uploads at 25 MB. Checked here
// (not just at the storage-bucket level) so an oversized file gets a
// specific, actionable error instead of a generic upstream 400.
const WHISPER_MAX_BYTES = 25_000_000;

interface WhisperSegment {
  id: number;
  start: number;
  end: number;
  text: string;
}

interface LabeledUtterance {
  speaker: string;
  text: string;
  start: number;
  end: number;
}

// formatVttTimestamp lives in _lib/lesson-audio-vtt.ts since 12 Dec 2026 (it wrote 754.9997 s as 00:12:34.1000).

import {
  getProviderApiKey,
  isGeminiStandinEnabled,
  providerSecretName,
  recordLlmUsage,
  resolveTaskConfig,
  runLlmJson,
  transcribeAudioWithGeminiStandin,
} from "../_lib/llm-router.ts";

async function transcribeWithWhisper(
  key: string,
  audioBytes: Uint8Array,
  mimeType: string,
  fileName: string,
  recognitionPrompt: string,
): Promise<{ text: string; duration: number; segments: WhisperSegment[] }> {
  if (isGeminiStandinEnabled()) {
    const gem = await transcribeAudioWithGeminiStandin({
      taskKey: "transcribe-lesson-audio:stt",
      functionName: "transcribe-lesson-audio",
      audioBytes,
      mimeType: mimeType || "audio/mpeg",
      prompt: recognitionPrompt,
    });
    return { text: gem.text, duration: gem.duration, segments: gem.segments };
  }
  const sttCfg = await resolveTaskConfig("transcribe-lesson-audio:stt", {
    provider: "openai",
    modelId: "whisper-1",
    mode: "balanced",
  });
  const sttModel = sttCfg.hasOverride && sttCfg.provider === "openai" ? sttCfg.modelId : "whisper-1";
  const form = new FormData();
  // .buffer, not the view: BlobPart wants ArrayBufferView<ArrayBuffer>, and a
  // Uint8Array<ArrayBufferLike> no longer satisfies it.
  form.append("file", new Blob([audioBytes.buffer as ArrayBuffer], { type: mimeType || "audio/mpeg" }), fileName);
  form.append("model", sttModel);
  if (sttModel === "whisper-1") {
    form.append("response_format", "verbose_json");
    form.append("timestamp_granularities[]", "segment");
  } else {
    form.append("response_format", "json");
  }
  // Whisper's prompt biases recognition toward the vocabulary it lists —
  // priming it with the roster, lesson title and the teacher's own lesson
  // notes makes names and domain terms ("Oxford Discover", target
  // vocabulary) transcribe correctly instead of as near-homophones, which
  // is what downstream diarization and analysis key on.
  if (recognitionPrompt) form.append("prompt", recognitionPrompt);

  const t0 = Date.now();
  const res = await fetch("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}` }, // no Content-Type — fetch sets the multipart boundary
    body: form,
  });
  if (!res.ok) throw new Error(`Whisper transcription error (${res.status}): ${await res.text()}`);
  const data = await res.json();
  recordLlmUsage({
    taskKey: "transcribe-lesson-audio:stt",
    functionName: "transcribe-lesson-audio",
    provider: "openai",
    modelId: sttModel,
    mode: "balanced",
    audioSeconds: Number(data.duration) || 0,
    latencyMs: Date.now() - t0,
    status: "ok",
  });
  const segments: WhisperSegment[] = Array.isArray(data.segments)
    ? data.segments.map((s: any) => ({
        id: Number(s.id),
        start: Number(s.start) || 0,
        end: Number(s.end) || 0,
        text: String(s.text || "").trim(),
      })).filter((s: WhisperSegment) => s.text)
    : [];
  return { text: String(data.text || ""), duration: Number(data.duration) || 0, segments };
}

// Batch segments for speaker labeling so the JSON response can never be
// truncated regardless of recording length.
//
// Batches run in BOUNDED-PARALLEL waves. An earlier version chained them
// sequentially (each batch seeing the previous batch's *labels*), which was
// more precise in principle but multiplied wall clock by the batch count —
// a 45-min lesson blew past the edge function's time limit and the run was
// killed mid-flight, stranding the transcript in "processing" forever.
//
// Continuity is preserved a cheaper way: each batch is given the RAW text of
// the segments immediately preceding it. That context is known upfront, so
// batches stay independent and parallelisable, while the labeler still sees
// the name call-out that precedes an answer — the signal that actually
// matters on a mono room recorder (e.g. Anker S500).
//
// The labeler runs on gpt-4o (not mini): diarization precision is what the
// whole engagement dashboard stands on, and with parallel waves the wall
// clock is roughly one batch regardless of lesson length.
const SEGMENT_BATCH_SIZE = 120;
const SEGMENT_BATCH_LIMIT = 20; // ~2400 segments — far above what a 25MB
                                 // (Whisper's own cap) recording can hold
const CONTEXT_TAIL = 8;          // raw preceding lines given to each batch
const DIARIZE_CONCURRENCY = 8;   // parallel labeling calls per wave
// 12 Dec 2026, the lesson monitor's own transcript only (a phone recording over 25 MB, up to 20,000 segments):
// 20 batches no longer bound it, the clock does. The function has about 150 s in all and this path has no
// download and no Whisper, so labelling may take 110 s; a new wave starts only while 40 s of that is left, and
// every call is cut off when the 110 s are up, so the transcript is still saved and the analysis still starts.
// The lines no call was made for, and the lines of a call that was cut off, are counted at the top of the
// transcript (unlabelledNote) and in the log.
const ENGINE_LABEL_BUDGET_MS = 110_000;
const ENGINE_LABEL_WAVE_MS = 40_000;

async function labelSegmentBatch(
  key: string,
  batch: WhisperSegment[],
  rosterNames: string[],
  teacherNames: string[],
  prevContext: string,
  leftMs: number | null = null,
): Promise<Map<number, string> | null> {
  const listing = batch
    .map((s) => `[${s.id}] (${formatVttTimestamp(s.start).slice(3, 8)}) ${s.text}`)
    .join("\n");

  const result = new Map<number, string>();
  const systemContent =
    "You attribute timestamped segments from a MONO classroom recording (one room " +
    "microphone, no channel separation) to speakers. It is an English lesson for " +
    "Vietnamese school students.\n\n" +
    "STRUCTURE OF SUCH RECORDINGS — use this as your prior:\n" +
    "- The TEACHER typically produces 50-80% of all segments: giving instructions " +
    "(\"open your books\", \"repeat after me\", \"listen\"), asking the class questions, " +
    "praising (\"good job!\", \"five stars!\"), correcting, managing behaviour, and " +
    "calling students BY NAME. When in doubt between Teacher and Unknown for " +
    "instruction-giving or praising speech, choose Teacher.\n" +
    "- STUDENTS give shorter responses, usually right after their name is called " +
    "(\"Anna, can you read?\" → the next segment is Anna's) or as choral/individual " +
    "answers to a question. A student keeps the floor until the teacher speaks again.\n" +
    "- Segments are CONSECUTIVE in time; speaker changes are far rarer than segments. " +
    "Prefer continuing the current speaker unless the content clearly switches voice " +
    "(question→answer, name call, register change from instruction to response).\n\n" +
    `Known students: ${rosterNames.join(", ") || "(unknown)"}.\n` +
    `Teacher(s): ${teacherNames.join(", ") || "Teacher"}.\n\n` +
    (prevContext
      ? `For context, the moments immediately BEFORE this excerpt were:\n${prevContext}\n` +
        "(context only — do not label those lines)\n\n"
      : "") +
    "For EVERY segment index below return the most likely speaker: a student name " +
    'exactly as listed, "Teacher", or "Unknown" (reserve Unknown for genuinely ' +
    "unattributable audio like overlapping chatter — NOT for teacher speech).\n\n" +
    'Return JSON: {"labels": [{"index": number, "speaker": string}]}';

  try {
    const asked = runLlmJson<any>({
      task: "transcribe-lesson-audio:label",
      defaults: {
        functionName: "transcribe-lesson-audio",
        provider: "openai",
        modelId: "gpt-4o",
        mode: "fast",
        temperature: 0.1,
        maxTokens: 4000,
      },
      system: systemContent,
      userContent: listing,
      temperature: 0.1,
      maxTokens: 4000,
    });
    // Only the lesson monitor's long transcripts carry a clock (leftMs): a call still open when the labelling time is
    // up is left behind (its lines stay Unknown and are counted) instead of the whole function being killed.
    const routed = await withinMs(asked, leftMs);
    if (routed === null) {
      console.warn("segment batch labeling ran out of time, defaulting to Unknown");
      return null;
    }
    const parsed = routed.data ?? {};
    const labels: any[] = Array.isArray(parsed.labels) ? parsed.labels : [];
    for (const l of labels) {
      const idx = Number(l.index);
      if (Number.isFinite(idx)) result.set(idx, String(l.speaker || "Unknown").trim());
    }
  } catch (e) {
    console.warn("segment batch labeling error, defaulting to Unknown:", (e as Error)?.message);
  }
  return result;
}

async function diarizeSegments(
  key: string,
  segments: WhisperSegment[],
  rosterNames: string[],
  teacherNames: string[],
  fromEngine = false,
): Promise<{ utterances: LabeledUtterance[]; note: string }> {
  // Bounded-parallel waves (_lib/lesson-audio-vtt.ts): fast enough to stay inside the function's time
  // budget, without firing dozens of gpt-4o calls at once into a rate limit. Raw lookback context is
  // known upfront, so batches are independent. A Whisper upload is labelled as before (20 batches, no
  // clock); the lesson monitor's segments get every batch the clock allows.
  const { labelById, skipped, firstSkipped } = await labelInWaves(
    segments,
    {
      batchSize: SEGMENT_BATCH_SIZE,
      maxBatches: fromEngine ? null : SEGMENT_BATCH_LIMIT,
      concurrency: DIARIZE_CONCURRENCY,
      contextTail: CONTEXT_TAIL,
      budgetMs: fromEngine ? ENGINE_LABEL_BUDGET_MS : null,
      waveMs: ENGINE_LABEL_WAVE_MS,
    },
    (batch, context, leftMs) => labelSegmentBatch(key, batch, rosterNames, teacherNames, context, leftMs),
  );
  const note = unlabelledNote(skipped, segments.length, firstSkipped ? firstSkipped.start : null);
  if (note) console.warn(`speaker labelling stopped early: ${skipped} of ${segments.length} segments left Unknown`);

  // Merge consecutive same-speaker segments into natural utterances,
  // keeping Whisper's own start (first segment) / end (last segment).
  const merged: LabeledUtterance[] = [];
  for (const seg of segments) {
    const speaker = labelById.get(seg.id) || "Unknown";
    const last = merged[merged.length - 1];
    if (last && last.speaker === speaker) {
      last.text += " " + seg.text;
      last.end = seg.end;
    } else {
      merged.push({ speaker, text: seg.text, start: seg.start, end: seg.end });
    }
  }
  return { utterances: merged, note };
}

function toLabeledVtt(utterances: LabeledUtterance[], note = ""): string {
  const cues = utterances.map(
    (u) =>
      `${formatVttTimestamp(u.start)} --> ${formatVttTimestamp(u.end)}\n<v ${u.speaker}>${u.text.trim()}</v>`,
  );
  // `note` is one NOTE line (or nothing): the part of a very long recording whose speakers were not worked out.
  return `WEBVTT\n\n${note ? `${note}\n\n` : ""}${cues.join("\n\n")}\n`;
}

/**
 * The whole audio pipeline, run AFTER the HTTP response has been returned.
 *
 * Whisper on a 60-90 minute recording plus gpt-4o diarization takes several
 * minutes — longer than a synchronous edge-function request is allowed to
 * live. Runs stalled and transcripts stranded in "processing" whenever a
 * teacher uploaded a real lesson instead of a short clip. The handler now
 * validates, stamps processing_stage, responds immediately, and this runs
 * under EdgeRuntime.waitUntil with the full background wall-clock budget.
 * Progress + errors land on the class_transcripts row, which the client
 * polls.
 */
async function runAudioPipeline(sb: any, tr: any, key: string, given?: EngineTranscript): Promise<void> {
  const transcriptId = tr.id as string;
  const setStage = (stage: string) =>
    sb.from("class_transcripts").update({ processing_stage: stage }).eq("id", transcriptId);
  const fail = async (message: string) => {
    console.error("audio pipeline failed:", message);
    await sb
      .from("class_transcripts")
      .update({
        status: "failed",
        processing_stage: "failed",
        error_message: message.slice(0, 500),
      })
      .eq("id", transcriptId);
  };

  try {
    // ── 1. Download + size guard (not for the lesson monitor's segments: it
    //       already transcribed the recording, which is in R2) ─────────────
    let audioBytes = new Uint8Array(0);
    if (!given) {
      const { data: file, error: dlErr } = await sb.storage
        .from("class-recordings")
        .download(tr.audio_storage_path);
      if (dlErr || !file) return fail(`Could not download the audio file: ${dlErr?.message}`);

      audioBytes = new Uint8Array(await file.arrayBuffer());
      if (audioBytes.byteLength > WHISPER_MAX_BYTES) {
        return fail(
          `This recording is ${(audioBytes.byteLength / 1_000_000).toFixed(1)}MB, over Whisper's 25MB limit. ` +
            `Trim it or split the lesson into two shorter recordings and upload each separately.`,
        );
      }
      if (audioBytes.byteLength === 0) return fail("The uploaded audio file is empty");
    }

    // ── 2. Roster + teachers (fetched BEFORE Whisper so the roster can
    //       prime name recognition in the transcription itself) ───────────
    const today = new Date().toISOString().slice(0, 10);
    const { data: enrollRows } = await sb
      .from("enrollments")
      .select("students(full_name)")
      .eq("class_id", tr.class_id)
      .or(`end_date.is.null,end_date.gte.${today}`);
    const rosterNames = [
      ...new Set((enrollRows || []).map((r: any) => r.students?.full_name).filter(Boolean) as string[]),
    ];

    const { data: teacherRows } = await sb
      .from("sessions")
      .select("teachers(full_name)")
      .eq("class_id", tr.class_id)
      .limit(20);
    const teacherNames = [
      ...new Set((teacherRows || []).map((r: any) => r.teachers?.full_name).filter(Boolean) as string[]),
    ];

    // ── 3. Build the recognition prompt from everything we know about
    //       this lesson, then transcribe ────────────────────────────────
    // Whisper's prompt is capped around 224 tokens, so this is assembled
    // most-valuable-first and truncated: names (what diarization keys on),
    // then the lesson topic, the teacher's own notes, the resources they
    // attached, and finally the textbooks this class habitually uses.
    const [{ data: resourceRows }, { data: recentOverviews }] = await Promise.all([
      sb.from("lesson_resources").select("caption").eq("transcript_id", transcriptId).limit(10),
      sb.from("lesson_overviews")
        .select("materials")
        .eq("class_id", tr.class_id)
        .order("lesson_date", { ascending: false })
        .limit(5),
    ]);
    const recentMaterials = [
      ...new Set(
        (recentOverviews || [])
          .flatMap((o: any) => (Array.isArray(o.materials) ? o.materials : []))
          .map((m: any) => String(m?.name || "").trim())
          .filter(Boolean),
      ),
    ];
    const promptParts = [
      "An English lesson at a Vietnamese English club.",
      rosterNames.length ? `Students: ${rosterNames.slice(0, 30).join(", ")}.` : "",
      tr.title ? `Topic: ${tr.title}.` : "",
      tr.lesson_context ? `Lesson notes: ${String(tr.lesson_context).slice(0, 400)}` : "",
      (resourceRows || []).length
        ? `Materials: ${(resourceRows || []).map((r: any) => r.caption).filter(Boolean).join(", ")}.`
        : "",
      recentMaterials.length ? `Books used: ${recentMaterials.slice(0, 6).join(", ")}.` : "",
    ].filter(Boolean);
    // ~4 chars/token; stay under Whisper's prompt ceiling.
    const recognitionPrompt = promptParts.join(" ").slice(0, 850);

    const fileName = tr.audio_storage_path.split("/").pop() || "recording.mp3";
    const { text, duration, segments } = given
      ? { text: given.segments.map((s) => s.text).join(" "), duration: given.duration, segments: given.segments }
      : await transcribeWithWhisper(
        key,
        audioBytes,
        tr.audio_mime_type || "audio/mpeg",
        fileName,
        recognitionPrompt,
      );
    if (!segments.length || !text.trim()) {
      return fail(given ? "The lesson monitor heard no speech in this recording" : "Whisper detected no speech in this recording");
    }

    // ── 4. Diarize: label each timestamped segment against the roster ─────
    await setStage("diarizing");
    const { utterances, note } = await diarizeSegments(key, segments, rosterNames, teacherNames, !!given);

    // ── 5. Persist the labeled, timestamped transcript ─────────────────────
    const vtt = toLabeledVtt(utterances, note);
    const { error: updErr } = await sb
      .from("class_transcripts")
      .update({ raw_text: vtt, audio_duration_seconds: duration, processing_stage: "analyzing" })
      .eq("id", transcriptId);
    if (updErr) return fail(`Failed to save the transcribed text: ${updErr.message}`);

    // ── 6. Chain analysis in ITS OWN background instance ─────────────────
    // analyze-transcript is invoked with background:true — it validates,
    // responds in milliseconds, and does its work on its own wall-clock
    // budget. Awaiting only that handshake keeps this instance's remaining
    // budget out of the equation. Final status (analyzed/failed) is set by
    // analyze-transcript itself.
    const url = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const res = await fetch(`${url}/functions/v1/analyze-transcript`, {
      method: "POST",
      headers: { Authorization: `Bearer ${serviceKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ transcript_id: transcriptId, background: true }),
    });
    if (!res.ok) {
      return fail(
        `Transcribed OK, but handing off to analysis failed (${res.status}). ` +
          `Use "Re-analyze" on this transcript to run the analysis.`,
      );
    }
    console.log(
      `audio pipeline: transcribed ${segments.length} segments (${Math.round(duration)}s), analysis queued`,
    );
  } catch (error) {
    await fail((error as Error).message || "Transcription failed");
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const respond = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  // The spend gate comes first: a real staff session (teacher, TA or admin),
  // and a per-account limit, before the body or any row is read. This runs
  // on the service role: it downloads a class's lesson audio (children's
  // voices), sends it to OpenAI and writes the transcript into the row, all
  // off a transcript_id in the body. verify_jwt alone let any token through,
  // the public anon key included.
  const spender = await requireSpender(req, corsHeaders, GATE);
  if (spender instanceof Response) return spender;
  const gate = spender;

  const sb = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  try {
    const body = await req.json().catch(() => ({}));
    const transcriptId = String(body.transcript_id ?? "").trim() || null;
    if (!transcriptId) return respond({ success: false, error: "transcript_id is required" }, 400);

    const { data: tr, error: trErr } = await sb
      .from("class_transcripts")
      .select("id, class_id, audio_storage_path, audio_mime_type, title, lesson_context")
      .eq("id", transcriptId)
      .single();
    if (trErr || !tr) return respond({ success: false, error: "transcript not found" }, 404);

    // The class comes from the row, never from the body.
    if (!(await callerHoldsClass(sb, gate, tr.class_id))) {
      console.warn(`transcribe-lesson-audio refused: caller ${gate.userId} transcript ${tr.id} class ${tr.class_id}`);
      return respond({ success: false, error: "That transcript belongs to a class you do not hold." }, 403);
    }
    // An approved lesson is shared with families: re-transcribing it would
    // replace the text under the approval and re-run the analysis (which
    // refuses an approved lesson anyway, after Whisper has been paid for).
    // Withdraw the approval first. Fail closed: if the approval cannot be
    // read, nothing is downloaded, sent or written.
    const { data: approval, error: apErr } = await sb
      .from("transcript_approvals")
      .select("transcript_id, withdrawn_at")
      .eq("transcript_id", transcriptId)
      .maybeSingle();
    if (apErr) {
      return respond({ success: false, error: "Could not check whether this lesson is approved. Try again." }, 503);
    }
    if (approval && !approval.withdrawn_at) {
      return respond({
        success: false,
        error: "This lesson's analysis is approved and shared with families. Withdraw the approval before transcribing it again.",
      }, 409);
    }
    // A path in the body (the app sends none) must name this row's recording.
    if (body.audio_storage_path !== undefined && body.audio_storage_path !== tr.audio_storage_path) {
      return respond({ success: false, error: "audio_storage_path does not match this transcript" }, 400);
    }
    // The recording must be filed under the row's own class (`<class_id>/...`,
    // the only path the app writes), so a row cannot point at another
    // class's audio (T2 finding F1; also a CHECK on class_transcripts).
    // Exactly `<class_id>/<file>`: two parts, no dot segments, backslash or
    // percent-escape, so `<A>/../<B>/x.mp3` cannot reach another class's file
    // when the storage client collapses the path (T2 review R1).
    const audioParts = tr.audio_storage_path ? String(tr.audio_storage_path).split("/") : [];
    if (
      tr.audio_storage_path &&
      (audioParts.length !== 2 ||
        audioParts[0].toLowerCase() !== String(tr.class_id).toLowerCase() ||
        audioParts.some((part) =>
          !part || part === "." || part === ".." || part.includes("%") || part.includes(String.fromCharCode(92))
        ))
    ) {
      console.warn(`transcribe-lesson-audio refused: transcript ${tr.id} audio path is not under class ${tr.class_id}`);
      return respond({ success: false, error: "That recording is not filed under this transcript's class." }, 403);
    }
    if (!tr.audio_storage_path) {
      await sb
        .from("class_transcripts")
        .update({ status: "failed", processing_stage: "failed", error_message: "No audio file attached" })
        .eq("id", transcriptId);
      return respond({ success: false, error: "No audio file was attached to this transcript" }, 400);
    }

    // The lesson monitor's segments for a phone recording it transcribed (owner, 1 Dec 2026;
    // _lib/engine-segments.ts). Only its admin sign-in sends them: a teacher's screen never does.
    let given: EngineTranscript | undefined;
    if (body.segments !== undefined) {
      if (!gate.roles.has("admin")) {
        return respond({ success: false, error: "Only the lesson monitor sends a transcript here." }, 403);
      }
      const read = readEngineSegments(body.segments, body.duration);
      if (typeof read === "string") return respond({ success: false, error: read }, 400);
      given = read;
    }

    const standin = isGeminiStandinEnabled();
    const key = standin ? getProviderApiKey("google") : Deno.env.get("OPENAI_API_KEY");
    if (!key) {
      return respond(
        { success: false, error: `${standin ? providerSecretName("google") : "OPENAI_API_KEY"} is not configured` },
        500,
      );
    }

    // Stamp the run and answer immediately — the client polls the row.
    await sb
      .from("class_transcripts")
      .update({
        status: "processing",
        processing_stage: "transcribing",
        processing_started_at: new Date().toISOString(),
        error_message: null,
      })
      .eq("id", transcriptId);

    const work = runAudioPipeline(sb, tr, key, given);
    const er = (globalThis as any).EdgeRuntime;
    if (er?.waitUntil) er.waitUntil(work);
    else work.catch((e) => console.error("audio pipeline (no waitUntil):", e));

    return respond({ success: true, queued: true, transcript_id: transcriptId });
  } catch (error) {
    console.error("transcribe-lesson-audio error:", error);
    return respond({ success: false, error: (error as Error).message }, 500);
  }
});
