/**
 * The lesson monitor's own transcript of a phone recording (owner, 1 Dec 2026).
 *
 * A phone recording over Whisper's 25 MB cap is uploaded to R2 (class-recordings) under Record & transcripts and
 * waits with processing_stage "queued_for_monitor". The lesson monitor (scripts/lesson-monitor/phone_uploads.py,
 * signed in as its admin login) transcribes it with the lesson engine and sends the segments to
 * transcribe-lesson-audio, which labels the speakers, writes the transcript and chains the analysis exactly as for
 * a Whisper upload. This reads what it sent: times in seconds from the start of the recording, text as heard.
 * Pure: imports nothing.
 */

export interface EngineSegment {
  id: number;
  start: number;
  end: number;
  text: string;
}

export interface EngineTranscript {
  segments: EngineSegment[];
  duration: number;
}

export const ENGINE_QUEUED_STAGE = "queued_for_monitor";
export const ENGINE_MAX_SEGMENTS = 20000;
const MAX_TEXT = 2000;
const MAX_SECONDS = 6 * 3600;

/** The segments the lesson monitor sent, or why they are refused (a sentence). Empty texts are dropped. */
export function readEngineSegments(raw: unknown, durationRaw: unknown): EngineTranscript | string {
  if (!Array.isArray(raw)) return "segments must be a list";
  if (raw.length === 0 || raw.length > ENGINE_MAX_SEGMENTS) return `between 1 and ${ENGINE_MAX_SEGMENTS} segments are taken`;
  const segments: EngineSegment[] = [];
  for (let i = 0; i < raw.length; i++) {
    const s = raw[i] && typeof raw[i] === "object" ? (raw[i] as Record<string, unknown>) : {};
    const start = Number(s.start), end = Number(s.end);
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end < start || end > MAX_SECONDS) {
      return `segment ${i} has no usable start and end`;
    }
    const text = typeof s.text === "string" ? s.text.replace(/\s+/g, " ").trim().slice(0, MAX_TEXT) : "";
    if (text) segments.push({ id: segments.length, start, end, text });
  }
  segments.sort((a, b) => a.start - b.start);
  segments.forEach((s, i) => { s.id = i; });
  const d = Number(durationRaw);
  const last = segments.length ? segments[segments.length - 1].end : 0;
  return { segments, duration: Number.isFinite(d) && d > 0 && d <= MAX_SECONDS ? d : last };
}
