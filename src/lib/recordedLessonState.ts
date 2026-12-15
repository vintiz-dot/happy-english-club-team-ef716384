/**
 * What happened to a recorded lesson, in words a teacher can act on (owner, 25 Nov 2026: "which
 * lessons are queued to be transcribed", "does the page tell me if a recording failed, and how much
 * was recorded"). Pure and imports nothing; scripts/pgtest/recorded-lesson-state.test.mjs.
 *
 * Inputs are only what the caller could read: `run` is the lesson monitor's refusal or failure, which
 * only an admin can read, so for a teacher a refused lesson reads as queued rather than as failed - the
 * words never claim more than the inputs show. `monitor` is lesson_monitor_recording_states
 * (20261130190000, the caller's own lessons only); without it the words stay as they were.
 *
 * The lesson monitor runs on the school's server and takes a lesson within a few minutes of its
 * recording finishing (owner, 30 Nov 2026: not at night, not on a laptop). A lesson that expects Lark mics
 * is held for them (20261210090000): it starts by itself about 10 minutes after the last transmitter is
 * in, on "Done, transcribe now", or after 6 hours; a report made before its mics is made again by itself.
 */
/** What lesson_monitor_recording_states says about one recording. */
export interface RecordedLessonMonitor {
  /** When the teacher's hold ends by itself (ISO), or null when the lesson is not held. */
  holdUntil: string | null;
  /** The lesson monitor is working on this lesson now. */
  running: boolean;
  /** A Lark import is running now. */
  importing: boolean;
  /** Complete Lark mic tracks on the recording, and how many of them the saved report used. */
  micTracks: number;
  reportMicTracks: number;
  /** The lesson monitor is switched on for the class on the lesson's date. */
  monitorOn: boolean;
}

export interface RecordedLessonInput {
  status: string;
  abandonReason?: string | null;
  audioDeleted: boolean;
  hasReport: boolean;
  run: { outcome: string; reason: string | null } | null;
  /** Seconds of confirmed audio, or null when the chunks could not be read. */
  recordedS: number | null;
  /** The lesson's scheduled length in seconds, when known. */
  lessonS: number | null;
  /** The lesson monitor's view of it; null or absent when it could not be read. */
  monitor?: RecordedLessonMonitor | null;
}
/** The start button: "done" = Done, transcribe now (held); "now" = Transcribe now; "again" = Transcribe again with the mics. */
export type RecordedLessonAction = "done" | "now" | "again";
/** The keys answered without the monitor's view (what readers written before 20261130190000 know, e.g. the lesson
 * workspace's RecordingStateIn); "held", "running" and "off" need `monitor`. */
export type RecordedLessonBaseKey = "recording" | "uploading" | "failed" | "queued" | "retry" | "refused" | "ready" | "gone";
export type RecordedLessonKey = RecordedLessonBaseKey | "held" | "running" | "off";
export interface RecordedLessonState<K extends RecordedLessonKey = RecordedLessonKey> {
  key: K;
  tone: "good" | "wait" | "bad";
  text: string;
  /** The teacher can paste a transcript for this lesson (it has none and the monitor may not make one). */
  canPaste: boolean;
  lessonMin: number | null;
  /** Which start button to offer, if any (it calls lesson_monitor_start_now). */
  action: RecordedLessonAction | null;
}

const REFUSED: Record<string, string> = {
  audio_gone: "the audio was already deleted",
  consent_missing: "a child's recording consent is missing",
  not_enabled: "recording is switched off for the class",
  no_teacher: "the lesson has no teacher on record",
};

/** A time as Hanoi's clock reads it (UTC+7, no daylight saving), "HH:MM"; "" when unreadable. */
export function hanoiClock(iso: string | null | undefined): string {
  const t = iso ? Date.parse(iso) : NaN;
  return Number.isFinite(t) ? new Date(t + 7 * 3600_000).toISOString().slice(11, 16) : "";
}

/** What lesson_monitor_start_now answered, in words for the teacher (null = nothing to say: the page asks first). */
export function startNowMessage(j: { ok?: boolean; reason?: string; replaced?: boolean } | null | undefined): string | null {
  if (!j) return "Something went wrong; try again in a minute.";
  if (j.ok) {
    return j.replaced
      ? "The old report is deleted. The new one, with the mics, starts within a few minutes."
      : "Transcription starts within a few minutes.";
  }
  switch (j.reason) {
    case "has_report": return null;
    case "running": return "It is being transcribed now. When that is done you can transcribe it again with the mics.";
    case "audio_gone": return "The audio is already deleted, so it cannot be transcribed again.";
    case "class_off": return "The lesson monitor is switched off for this class, so the report was kept.";
    case "not_readable": return "This recording cannot be transcribed, so the report was kept.";
    case "refused": return "The lesson monitor will not transcribe this lesson. Paste a transcript if you have one.";
    default: return "It could not be started; try again in a minute.";
  }
}

/** A recording stopped after its lesson window (the server marks it abandoned: never proof the lesson ran) that kept
 * most of the lesson's audio (used for wording only; Lark mics can always be added as a backup even when the primary
 * recording failed or captured little audio). */
export const LATE_STOP_MIN_SHARE = 0.6;

const WITHDRAWN_REASONS = new Set(["switch_off", "session_canceled", "deletion requested"]);

function lateStopHoldsLesson(i: RecordedLessonInput): boolean {
  return i.status === "abandoned" && String(i.abandonReason ?? "").trim().toLowerCase() === "stopped after the lesson window"
    && !i.audioDeleted && i.recordedS != null && i.lessonS != null && i.lessonS > 0 && i.recordedS >= i.lessonS * LATE_STOP_MIN_SHARE;
}

/** "Add Lark mics" is offered for any complete or failed/abandoned recording whose audio is kept, unless withdrawn on
 * purpose (switch_off, session_canceled, deletion requested). Lark transmitters are the backup when primary fails. */
export function canAddLarkMics(i: RecordedLessonInput): boolean {
  if (i.audioDeleted) return false;
  if (i.status === "complete") return true;
  if (i.status === "abandoned") {
    return !WITHDRAWN_REASONS.has(String(i.abandonReason ?? "").trim().toLowerCase());
  }
  return false;
}

export function recordedLessonState(i: RecordedLessonInput & { monitor?: null }): RecordedLessonState<RecordedLessonBaseKey>;
export function recordedLessonState(i: RecordedLessonInput): RecordedLessonState;
export function recordedLessonState(i: RecordedLessonInput): RecordedLessonState {
  const lessonMin = i.lessonS ? Math.round(i.lessonS / 60) : null;
  const mk = (key: RecordedLessonState["key"], tone: RecordedLessonState["tone"], text: string, canPaste = false,
    action: RecordedLessonAction | null = null): RecordedLessonState => ({ key, tone, text, canPaste, lessonMin, action });
  const m = i.monitor ?? null;
  const held = !!m?.holdUntil;
  const saved = i.recordedS != null && i.recordedS >= 60 ? ` ${Math.round(i.recordedS / 60)} min were saved before it stopped.` : "";

  if (i.status === "recording") return mk("recording", "wait", "Recording now.");
  if (i.status === "uploading") return mk("uploading", "wait", "Uploading. Keep the recorder page open until it finishes; a recording that never finishes is marked failed.");
  // A recording stopped late or never finished keeps its audio and is transcribed anyway (owner, 30 Nov 2026:
  // never throw away what was recorded). Only a recording withdrawn on purpose, or with no audio, is a failure.
  const withdrawn = ["switch_off", "session_canceled", "deletion requested"].includes(String(i.abandonReason ?? ""));
  const rescued = i.status === "abandoned" && !withdrawn && !i.audioDeleted && ((i.recordedS != null && i.recordedS > 0) || (m?.micTracks ?? 0) > 0 || !!m?.importing || held);
  if (i.status === "abandoned" && !rescued && !(i.hasReport && !withdrawn)) {
    return mk("failed", "bad", `The recording failed${i.abandonReason ? ` (${String(i.abandonReason).slice(0, 80)})` : ""}.${saved}`, true);
  }
  if (i.hasReport) {
    if (i.audioDeleted) return mk("ready", "good", "Transcribed. The audio has been deleted from the server.");
    const newMics = m ? m.micTracks - m.reportMicTracks : 0;
    const again = !!m && !m.running && m.monitorOn && canAddLarkMics(i) && (held || newMics > 0);
    const note = !again ? ""
      : held ? ` Waiting for your Lark mics: it is transcribed again by itself about 10 minutes after the last transmitter is in. To start it yourself, press "Transcribe again with the mics". The audio is kept for that until ${hanoiClock(m!.holdUntil)}.`
      : ` ${newMics} Lark mic${newMics === 1 ? " was" : "s were"} added after it was transcribed. A late mic is put in by itself within 15 minutes, unless you already answered the voice questions or approved the lesson report; if this note stays, press "Transcribe again with the mics".`;
    return mk("ready", "good", `Transcribed. The audio is deleted from the server a few hours after the transcript was saved.${note}`, false, again ? "again" : null);
  }
  if (i.status === "deleted" || i.audioDeleted) {
    return mk("gone", "bad", "The audio is deleted and no transcript was made. Paste one if you have it.", true);
  }
  if (i.recordedS === 0) return mk("failed", "bad", "The recording finished but no audio was saved.", true);
  const thin = i.recordedS != null && i.lessonS ? i.recordedS < Math.min(i.lessonS * 0.5, i.lessonS - 600) : false;
  const amount = thin ? ` Only ${Math.round(i.recordedS! / 60)} of ${lessonMin} minutes were recorded.` : "";
  if (i.run?.outcome === "refused") {
    return mk("refused", "bad", `The lesson monitor will not transcribe it: ${REFUSED[i.run.reason ?? ""] ?? "it was refused"}.${amount}`, true);
  }
  const late = lateStopHoldsLesson(i)
    ? ` It was stopped after the lesson window; ${Math.round(i.recordedS! / 60)} of ${lessonMin} min were saved. The audio is kept and is transcribed, and Lark mics can still be added.`
    : rescued ? " It was stopped after the lesson window, but the audio is kept and is transcribed." : "";
  if (m?.running) {
    return mk("running", thin ? "bad" : "wait",
      `Transcribing now.${held ? " Your Lark mics are not in this transcript: when it is ready, it is transcribed again with them by itself." : ""}${amount}`);
  }
  if (m && !m.monitorOn) {
    return mk("off", "bad", `Not transcribed: the lesson monitor is not switched on for this class on that date. Paste a transcript if you have one.${amount}`, true);
  }
  if (held) {
    const until = hanoiClock(m!.holdUntil);
    return mk("held", "wait",
      `${m!.importing ? "Adding your Lark mics now." : "Waiting for your Lark mics."} It starts by itself about 10 minutes after the last transmitter is in${until ? `, or at ${until} if none comes` : ""}. No mics for this lesson? Press "Done, transcribe now".${late}${amount}`,
      false, "done");
  }
  if (i.run?.outcome === "failed") {
    if (i.run.reason === "rerun_requested") {
      return mk("queued", thin ? "bad" : "wait", `In the queue to be transcribed again: it starts within a few minutes.${amount}`, true);
    }
    return mk("retry", "wait", `The last try failed${i.run.reason ? ` (${i.run.reason})` : ""}. Press "Transcribe now" to try again.${amount}`, true, m ? "now" : null);
  }
  return mk("queued", thin ? "bad" : "wait", `In the queue: transcription starts within a few minutes.${late}${amount}`, true, m ? "now" : null);
}

/**
 * 8 Dec 2026 (owner: "what's this warning?", SKY 1): a recording attempt that failed before any audio
 * was saved (the tab closed 3 seconds in, then the lesson was recorded again) is noise beside the
 * lesson's real recording. It is left out of the list when the same lesson has another recording
 * that did not fail; alone, it is still shown (then the lesson really was not recorded).
 */
export function withoutEmptyFailedAttempts<T extends { id: string; session_id: string | null; status: string; recordedS: number | null }>(rows: T[]): T[] {
  const good = new Set(rows.filter((r) => r.status !== "abandoned" && r.session_id).map((r) => r.session_id));
  return rows.filter((r) => !(r.status === "abandoned" && (r.recordedS ?? 0) === 0 && r.session_id && good.has(r.session_id)));
}
