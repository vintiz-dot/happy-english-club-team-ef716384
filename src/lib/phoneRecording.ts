/**
 * A lesson recording uploaded from a phone under Record & transcripts (owner, 1 Dec 2026: "let me be able to
 * upload from my phone").
 *
 * Up to Whisper's cap (25 MB) a file goes the old way: Supabase Storage, then transcribe-lesson-audio (Whisper).
 * Over it - an iPhone voice memo is about 1 MB a minute, so most lessons - the file goes to R2 (the hec-files
 * Worker, up to 100 MB) and its class_transcripts row waits with processing_stage ENGINE_QUEUED_STAGE. The lesson
 * monitor on the server takes it within minutes (after any lesson it is transcribing), transcribes it with the
 * same engine as the class recorder and hands the text to the same speaker labelling and analysis
 * (scripts/lesson-monitor/phone_uploads.py, supabase/functions/_lib/engine-segments.ts). Any audio row can also be
 * sent to the lesson monitor again ("Transcribe with the lesson monitor"), for example after Whisper looped.
 *
 * Pure: imports nothing.
 */

export const WHISPER_MAX_BYTES = 24_500_000;
/** The hec-files Worker's upload cap (hec-files/worker MAX_UPLOAD_BYTES); class-recordings allows it since 20261201090000. */
export const ENGINE_MAX_BYTES = 100 * 1024 * 1024;
export const ENGINE_QUEUED_STAGE = "queued_for_monitor";
/** Set by the lesson monitor when it takes the row; transcribe-lesson-audio then moves it on as for Whisper. */
export const ENGINE_WORKING_STAGE = "monitor_transcribing";
export const PHONE_AUDIO_BUCKET = "class-recordings";

export type AudioRoute = { route: "whisper" } | { route: "engine" } | { route: "refused"; reason: string };

const mb = (n: number) => (n / 1_000_000).toFixed(1);

/** Where an uploaded audio file goes. */
export function audioRoute(size: number): AudioRoute {
  if (!Number.isFinite(size) || size <= 0) return { route: "refused", reason: "This file is empty." };
  if (size <= WHISPER_MAX_BYTES) return { route: "whisper" };
  if (size > ENGINE_MAX_BYTES) {
    return {
      route: "refused",
      reason: `This file is ${mb(size)} MB; the app takes up to 100 MB (about 100 minutes of an iPhone voice memo). ` +
        "Split it into two recordings, or set the phone to record smaller files (iPhone: Settings > Apps > Voice Memos > " +
        "Audio Quality: Compressed, and Stereo Recording off).",
    };
  }
  return { route: "engine" };
}

/** The type the file store is told. Phones often give an empty type; the bucket takes only the audio types it lists. */
export function audioContentType(name: string, type: string): string {
  if (type && type !== "application/octet-stream") return type;
  const ext = (name.split(".").pop() || "").toLowerCase();
  return ({ m4a: "audio/x-m4a", mp4: "audio/mp4", mp3: "audio/mpeg", wav: "audio/wav", webm: "audio/webm" } as Record<string, string>)[ext]
    ?? "audio/mpeg";
}

/** The row's fields while it waits for the lesson monitor (the uploader's lesson choice goes in `analysis`). */
export function queuedFields(): { status: "processing"; processing_stage: string; raw_text: string; error_message: null } {
  return {
    status: "processing",
    processing_stage: ENGINE_QUEUED_STAGE,
    raw_text: "[Audio uploaded - waiting for the lesson monitor to transcribe it]",
    error_message: null,
  };
}

/** Waiting for, or being transcribed by, the lesson monitor: this can take an hour behind a lesson. */
export function isQueuedForEngine(stage: string | null | undefined): boolean {
  return stage === ENGINE_QUEUED_STAGE || stage === ENGINE_WORKING_STAGE;
}

/** What the page says while a row is being processed. */
export function stageText(stage: string | null | undefined, fileName = "the recording"): string {
  switch (stage) {
    case ENGINE_QUEUED_STAGE:
      return `"${fileName}" is waiting for the lesson monitor. It takes it within a few minutes (after any lesson it is ` +
        "transcribing) and uses the same engine as the class recorder. You can close this page.";
    case ENGINE_WORKING_STAGE:
      return `The lesson monitor is transcribing "${fileName}" (a long recording takes up to an hour). You can close this page.`;
    case "uploading":
      return `Uploading ${fileName}...`;
    case "transcribing":
      return `Transcribing "${fileName}" - a full lesson can take several minutes. You can leave this page; processing continues on the server.`;
    case "diarizing":
      return "Identifying who said what - matching voices to your roster...";
    default:
      return "Analyzing the lesson - engagement, feedback and point awards...";
  }
}
