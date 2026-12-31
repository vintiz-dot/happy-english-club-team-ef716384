/**
 * The lesson workspace (Project Aurelia, package LI-WORKSPACE): one lesson's recording, transcript, who
 * spoke, what the monitor noticed and how processing stands, composed from what the caller could read.
 *
 * Pure: imports nothing (scripts/pgtest/lesson-workspace.test.mjs transforms this file alone). It decides
 * no rule of its own about the recorder: the recording's state is `recordedLessonState`'s output, passed
 * in by the caller; the report body is read with the same rules as `toReportView` (lessonMonitor.ts) and
 * the speaker of a line with the same precedence as `speakerOf` (lessonMonitorVoices.ts). The suite
 * compares this file with both, so a change there shows up here.
 *
 * Truthfulness rules this file keeps:
 * - every speaker KIND stays distinct: the teacher, a child the teacher named (answer), a child the
 *   teacher tapped, the computer's suggestion (a question, never a name), a group the engine placed at a
 *   mic (seated children are a hint, never a name), several voices (unresolved), and unknown;
 * - per-mic "probably one of" seconds are never attributed to any child;
 * - a body carrying a child-pointing key (the database's own "names nobody" list) is refused whole;
 * - no figure is made here that the report does not carry: line time is the length of transcript lines,
 *   labelled as such, never "speaking time".
 */

// ---------------------------------------------------------------- small readers

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const isObj = (v: unknown): boolean => !!v && typeof v === "object" && !Array.isArray(v);
const uuid = (v: unknown): string | null => (typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v) ? v : null);
const groupKey = (v: unknown): string | null => (typeof v === "string" && /^G[0-9]{1,3}$/.test(v) ? v : null);
const micKey = (v: unknown): string | null => (typeof v === "string" && /^mic[1-8]$/.test(v) ? v : null);
const pair = (v: unknown): [number, number] | null => {
  const a = arr(v);
  return a.length === 2 && num(a[0]) !== null && num(a[1]) !== null ? [a[0] as number, a[1] as number] : null;
};
const round1 = (n: number): number => Math.round(n * 10) / 10;

/** "mic2" -> "mic 2"; other track names as stored. */
export function micLabel(track: string): string {
  return /^mic[1-8]$/.test(track) ? `mic ${track.slice(3)}` : track;
}

// ---------------------------------------------------------------- 1. processing lifecycle

/** What `recordedLessonState` (src/lib/recordedLessonState.ts) answered; only these fields are used. */
export interface RecordingStateIn {
  key: "recording" | "uploading" | "failed" | "queued" | "retry" | "refused" | "ready" | "gone";
  canPaste: boolean;
  lessonMin: number | null;
}

/** A yes / no the page may not be able to answer. */
export type Tri = "yes" | "no" | "unknown";

export interface LifecycleInput {
  /** recordedLessonState(...) for the lesson's recording; null when the caller can read no recording. */
  recording: RecordingStateIn | null;
  /** The read of class_recordings: "ok" (a row), "none" (read, no row), "unreadable" (refused or failed). */
  recordingRead: "ok" | "none" | "unreadable";
  /**
   * May the caller read this lesson's recordings at all (class_recordings_read = recorder_can_listen: an
   * admin, a standing teacher of the class, the teacher of this session)? Only "yes" turns an empty read
   * into "no recording was made"; "no" and "unknown" (the default) never do. See canListenFor.
   */
  canListen?: Tri;
  /**
   * Could the caller read the lesson monitor's report if one existed (its own teacher, within the report
   * window)? Only "yes" lets an empty report read mean "no transcript was made". See reportReadableFor.
   * Default "unknown".
   */
  reportReadable?: Tri;
  /**
   * The report window as read (lesson_monitor_settings.report_days), or null / absent when it could not be
   * read. Used only to word who may open a report; no sentence prints a number of days the page did not read.
   */
  reportDays?: number | null;
  /** The read of lesson_report_drafts: "failed" when it errored (then the draft step says so). Default "ok". */
  draftRead?: "ok" | "failed";
  /** The read of lesson_reports (the approval): "failed" when it errored. Default "ok". */
  approvalRead?: "ok" | "failed";
  /** Seconds of confirmed teacher/room audio, or null when the chunks could not be read. */
  recordedS: number | null;
  /** Why the recorder abandoned it, as stored (class_recordings.abandon_reason). */
  abandonReason?: string | null;
  /** The refusal / failure reason code of the processing run, when the caller could read it (admin). */
  runReason?: string | null;
  /** Lark mic tracks of the recording (class_recording_tracks.import_state), when readable; LarkProgress is optional. */
  lark: ({ importing: number; complete: number } & LarkProgress) | null;
  /** lesson_report_drafts.status, or null when there is none or it is unreadable. */
  draft: "building" | "ready" | "failed" | null;
  /** lesson_report_drafts.error when status is "failed" (staff only). */
  draftError?: string | null;
  /** lesson_report_drafts.started_at, so a run stuck in "building" past 10 minutes is shown as timed out. */
  draftStartedAt?: string | null;
  /** Optional clock override for pure unit tests. */
  nowMs?: number;
  /** lesson_reports.approved_at, or null. */
  approvedAt: string | null;
  /** The caller could read the processing runs (only an admin can): without them a refusal reads as waiting. */
  runsVisible: boolean;
  /**
   * Will the lesson monitor take this class's lesson, as read (monitorOnFor over the caller's own pilot classes: switched
   * on now, and the lesson inside its window)? Only "no" changes anything: a recording waiting to be transcribed then says it will not be, instead
   * of "waiting" (Aurelia C5, R8 Minor 1: the privacy line and the step must not disagree). Default "unknown".
   */
  monitorOn?: Tri;
}

/**
 * "hidden": this login cannot see whether the step happened (never shown as "did not happen").
 * "unread": the read that would say failed; the page says so and offers Retry (never "none").
 * "stopped": a recording stopped on purpose (switched off, the lesson cancelled, a deletion asked for). Not a fault: a
 * neutral state with a stop mark, never the red of "failed" (Aurelia C6, R9 Minor 5).
 */
export type StepState = "done" | "current" | "blocked" | "failed" | "stopped" | "later" | "skipped" | "hidden" | "unread";

export interface LifecycleStep {
  id: "record" | "upload" | "lark" | "transcribe" | "draft" | "approve";
  title: string;
  state: StepState;
  /** The state in words, always shown beside the marker. */
  stateWord: string;
  /** One plain sentence: what is true now. */
  detail: string;
  /** What happens next, when something does. */
  next: string | null;
  /** Never a made-up figure: set only when a real percentage exists. Only a running Lark import has one (its parts on the server). */
  percent: number | null;
  /**
   * A "current" step on which nothing is running (Aurelia C7, R10 Minor 3): "queue" waits for the lesson monitor to take
   * it, "retry" failed and waits for the next run. Its word says so ("Waiting", "Will try again"), never "In progress",
   * and it carries no "No progress figure" line: there is nothing under way to measure. Absent: running, or not current.
   */
  waiting?: "queue" | "retry";
  /**
   * A step that will not happen only because the recording was stopped on purpose (C7, R10 Minor 4): a consequence of the
   * stop, said in quiet ink, never the warn of a refusal or of a class switched off.
   */
  quiet?: boolean;
  /** Human-readable failure reason parsed from the stored error (shown directly, never buried behind Details). */
  errorReason?: string | null;
  /** Concrete next step / fix action matching `errorKind`. */
  errorAction?: string | null;
  /** Error class so the UI can show the right direct link (e.g. Admin > LLM models). */
  errorKind?: DraftErrorKind | null;
  /** Raw stored error string for optional developer inspection. */
  errorRaw?: string | null;
}

export type DraftErrorKind =
  | "deprecated_model"
  | "auth"
  | "no_key"
  | "rate_limit"
  | "overloaded"
  | "timeout"
  | "generic";

export interface DraftErrorInfo {
  kind: DraftErrorKind;
  summary: string;
  action: string;
  provider: string | null;
  status: number | null;
  model: string | null;
  raw: string;
}

const PROVIDER_DISPLAY: Record<string, string> = {
  openai: "OpenAI",
  anthropic: "Anthropic",
  google: "Google Gemini",
  gemini: "Google Gemini",
  deepseek: "DeepSeek",
  xai: "xAI",
  openrouter: "OpenRouter",
};

/** Matches lesson_report_claim's 10-minute stale window: after this, a "building" row was killed or timed out. */
export const DRAFT_STALE_MS = 10 * 60_000;

export function isDraftBuildStale(startedAt: string | null | undefined, nowMs = Date.now()): boolean {
  if (!startedAt) return false;
  const t = Date.parse(startedAt);
  return Number.isFinite(t) && nowMs - t > DRAFT_STALE_MS;
}

/**
 * Turns a stored `lesson_report_drafts.error` string (including older raw/truncated JSON blobs like
 * `openai error (404): { "error": { "message": "The model \`gpt-5\` has been deprecated...`) into a
 * plain summary and actionable fix step. Pure: zero imports.
 */
export function parseDraftError(raw: string | null | undefined): DraftErrorInfo | null {
  const input = String(raw ?? "").trim();
  if (!input) return null;

  let provider: string | null = null;
  let status: number | null = null;
  let detail = input;

  const prefixOld = /^([a-z0-9_-]+)\s+error\s*\((\d{3})\)\s*:\s*([\s\S]+)$/i.exec(input);
  const prefixClean = /^([a-z0-9_-]+)\s+(\d{3})(?:\s*\([^)]*\))?\s*:\s*([\s\S]+)$/i.exec(input);
  const matched = prefixOld ?? prefixClean;
  if (matched) {
    provider = matched[1].toLowerCase();
    status = Number(matched[2]);
    detail = matched[3].trim();
  }

  // Extract inner message from full or truncated JSON error bodies
  if (detail.startsWith("{")) {
    try {
      const parsed = JSON.parse(detail);
      const msg = parsed?.error?.message ?? parsed?.message;
      if (typeof msg === "string" && msg.trim()) detail = msg;
    } catch {
      const msgMatch = /"message"\s*:\s*"((?:[^"\\]|\\.)*)/i.exec(detail);
      if (msgMatch?.[1]) {
        detail = msgMatch[1].replace(/\\"/g, '"').replace(/\\n/g, " ");
      }
    }
  }
  detail = detail.replace(/\s+/g, " ").trim();
  const modelMatch = /(?:model\s+['"`]?([a-z0-9._:/-]+)['"`]?)/i.exec(detail);
  const model = modelMatch?.[1] ?? null;
  const provName = provider ? (PROVIDER_DISPLAY[provider] ?? provider) : "the AI provider";
  const statusTag = status ? ` (${provName} ${status})` : provider ? ` (${provName})` : "";
  const low = `${detail} ${input}`.toLowerCase();

  if (
    /has been deprecated|is deprecated|decommissioned|no longer available|model_not_found|model not found|retired model|unknown model|invalid model|not found for api version/.test(low) ||
    (status === 404 && /model/.test(low))
  ) {
    const modelLabel = model ? `“${model}”` : "configured for lesson reports";
    return {
      kind: "deprecated_model",
      summary: `The AI model ${modelLabel} is no longer available${statusTag}.`,
      action: "Switch lesson-report-draft to an available model in Admin → LLM models, then click Build again.",
      provider,
      status,
      model,
      raw: input,
    };
  }
  if (/ai service is not set up|not configured|api_key is not set/.test(low)) {
    return {
      kind: "no_key",
      summary: `The AI API key for ${provName} is missing on the server.`,
      action: "Set the provider key in Supabase secrets or switch to a configured provider in Admin → LLM models.",
      provider,
      status,
      model,
      raw: input,
    };
  }
  if (status === 401 || status === 403 || /invalid api key|unauthorized|authentication|permission/.test(low)) {
    return {
      kind: "auth",
      summary: `${provName} rejected the server's API key${statusTag}.`,
      action: "Check the API key or switch to another active provider in Admin → LLM models, then click Build again.",
      provider,
      status,
      model,
      raw: input,
    };
  }
  if (status === 429 || /rate limit|quota|insufficient_quota|credit balance|billing/.test(low)) {
    return {
      kind: "rate_limit",
      summary: `${provName} hit a rate limit or quota error${statusTag}.`,
      action: "Wait a minute and click Build again, or switch to another provider in Admin → LLM models.",
      provider,
      status,
      model,
      raw: input,
    };
  }
  if (status === 529 || /overloaded|service unavailable|bad gateway|502|503/.test(low)) {
    return {
      kind: "overloaded",
      summary: `${provName} was temporarily overloaded${statusTag}.`,
      action: "Wait a moment and click Build again.",
      provider,
      status,
      model,
      raw: input,
    };
  }
  if (/timed? ?out|abort|deadline/.test(low)) {
    return {
      kind: "timeout",
      summary: `Writing the draft timed out${statusTag}.`,
      action: "Click Build again, or choose a faster model in Admin → LLM models.",
      provider,
      status,
      model,
      raw: input,
    };
  }
  return {
    kind: "generic",
    summary: `${detail}${statusTag && !detail.includes(String(status ?? "")) ? statusTag : ""}`.slice(0, 260),
    action: "Build it again from the lesson report. If it keeps failing, check Admin → LLM models.",
    provider,
    status,
    model,
    raw: input,
  };
}

export interface Lifecycle {
  steps: LifecycleStep[];
  /** The step that needs attention or is under way; null when everything that can happen has happened. */
  current: LifecycleStep | null;
  /** One line for a header chip. */
  headline: string;
  tone: "success" | "warn" | "danger" | "neutral";
  /** The teacher may paste a transcript for this lesson (recordedLessonState.canPaste). */
  canPaste: boolean;
  /** A sentence about what this account cannot see, or null. */
  caveat: string | null;
  /**
   * What the page knows about a recording: "ok" (one was read), "none" (none exists: the caller could have
   * read it), "hidden" (none is visible to this login, and this login may not see recordings), "unknown"
   * (none is visible and the page cannot tell whether this login may see one), "unreadable" (the read failed).
   */
  recordingSeen: "ok" | "none" | "hidden" | "unknown" | "unreadable";
  /** For a current step that has not started ("later"): what comes next, as one sentence. Else null. */
  nextWord: string | null;
}

const STATE_WORD: Record<StepState, string> = {
  done: "Done",
  current: "In progress",
  blocked: "Will not happen",
  failed: "Failed",
  stopped: "Stopped",
  later: "Not yet",
  skipped: "Not used",
  hidden: "Not visible to you",
  unread: "Could not be loaded",
};

/** A current step on which nothing is running, in words (Aurelia C7, R10 Minor 3). */
export const WAITING_WORD: Record<NonNullable<LifecycleStep["waiting"]>, string> = {
  queue: "Waiting",
  retry: "Will try again",
};

/** The step, marked as waiting (its word follows). */
const waitingStep = (waiting: NonNullable<LifecycleStep["waiting"]>, s: LifecycleStep): LifecycleStep =>
  ({ ...s, waiting, stateWord: WAITING_WORD[waiting] });

/**
 * When a recording that did not complete had saved some audio (Aurelia C8, R11 Minor 3), the upload is done: what was
 * saved reached the server while the lesson was recorded. Its word is "Done", as every done step's (C9, R12 Minor 9: a
 * stop drawn with the done mark beside the word "Stopped"); the sentence says when it ended.
 */
export const UPLOAD_ENDED = { stopped: "before the recorder was stopped", failed: "before the recording ended" } as const;

/** The step, marked as a quiet consequence of a stop when `quiet` (C7, R10 Minor 4). */
const quietIf = (quiet: boolean, s: LifecycleStep): LifecycleStep => (quiet ? { ...s, quiet: true } : s);

/**
 * Each step's name, as a noun (Aurelia C6, R9 Minor 6): the header chip and the list rows print "<name>: <state>", so a
 * past participle read as done in every state ("Transcribed: in progress", "Transcribed: will not happen").
 */
export const STEP_TITLE: Record<LifecycleStep["id"], string> = {
  record: "Recording in class",
  upload: "Upload",
  lark: "Lark mics",
  transcribe: "Transcription",
  draft: "Lesson report draft",
  approve: "Approval for families",
};

/**
 * The sentence after "Now:" for the step under way: the step's own words, then its next step (Aurelia C6, R9 Minor 6:
 * "Now: Transcribed. Waiting to be transcribed." said the opposite of the state first). The first letter is lowered,
 * so it reads on from "Now:".
 */
export function nowWords(s: Pick<LifecycleStep, "detail" | "next">): string {
  const d = s.detail.trim();
  const lowered = /^(?:[A-Z][a-z]|A )/.test(d) ? `${d[0].toLowerCase()}${d.slice(1)}` : d;
  return `${lowered}${s.next ? ` ${s.next}` : ""}`;
}

/**
 * Why the lesson monitor's last run failed (lesson_monitor_runs.reason of a failed run: the job keeps a code, never
 * content), in a teacher's words (Aurelia C6, R9 Minor 5: the code was printed). Anything else reads "did not finish".
 */
const RUN_FAILED_WORDS: Record<string, string> = {
  chunk_hash_mismatch: "a piece of the audio did not match what was uploaded",
  error_timeouterror: "it took too long",
  error_connectionerror: "the connection to the server was lost",
  error_memoryerror: "the computer ran out of memory",
};

export function runFailedWords(reason: string | null | undefined): string {
  const why = RUN_FAILED_WORDS[String(reason ?? "").trim().toLowerCase()];
  return why ? `The last attempt did not finish: ${why}.` : "The last attempt did not finish.";
}

/** "Next: ..." for a step that has not started. */
const NEXT_WORD: Record<LifecycleStep["id"], string> = {
  record: "Next: record the lesson in class.",
  upload: "Next: the upload, which starts when the recording stops.",
  lark: "Next: the Lark mic tracks are added.",
  transcribe: "Next: the transcript, which starts after the upload.",
  draft: "Next: build the lesson report draft.",
  approve: "Next: approve the report for families.",
};

/** Who may read a lesson's recordings, in words (class_recordings_read). */
export const RECORDINGS_OPEN_FOR = "Recordings open for the lesson's teacher and administrators.";
/**
 * Who may open a lesson monitor report, in words (lesson_monitor_can_read_report). The window is named in
 * days only when the page read it (lesson_monitor_settings.report_days); otherwise no number is printed.
 */
export function reportsOpenFor(days: number | null | undefined): string {
  return typeof days === "number" && Number.isFinite(days) && days >= 1
    ? `A report opens only for the lesson's own teacher, until ${days} day${days === 1 ? "" : "s"} after the lesson.`
    : "A report opens only for the lesson's own teacher, for a set number of days after the lesson; this page could not read how many.";
}
/** The wording when the window was not read (kept for callers that have no window to pass). */
export const REPORTS_OPEN_FOR = reportsOpenFor(null);

/** Said instead of "waiting to be transcribed" to a login that could not read the report if one existed. */
const PROCESSING_NOT_VISIBLE = "This lesson's processing state is not visible to this login, so this page cannot say whether it has been transcribed.";
/** The header chip for the same case. */
const PROCESSING_NOT_VISIBLE_HEADLINE = "Processing: not visible to this login";

/** Refusal codes of lesson_monitor_runs.reason, in plain words (no claim about where or how long). */
const REFUSED_WORDS: Record<string, string> = {
  audio_gone: "the audio had already been deleted",
  consent_missing: "a child's recording consent is missing",
  not_enabled: "recording is switched off for the class",
  no_teacher: "the lesson has no teacher on record",
};

const minutes = (s: number | null): string | null => (s != null && s >= 60 ? `${Math.round(s / 60)} min` : null);

/**
 * Why the recorder stopped a recording (class_recordings.abandon_reason), in a teacher's words (Aurelia C5, R8 Minor 4: the
 * raw code reached the sentence). The server's own reasons are named; anything else (a page's own text, "unspecified") is
 * said as "it did not finish", never printed. The first three are a recording stopped on purpose, not a fault: their step
 * is "stopped" (neutral, a stop mark), not "failed" (C6, R9 Minor 5: C5 changed only the word, so it stayed red).
 */
const ABANDON_WORDS: Record<string, string> = {
  switch_off: "The recorder was switched off for this class.",
  session_canceled: "The lesson was cancelled.",
  "deletion requested": "A deletion was asked for.",
  "never finished": "The recording never finished.",
  "stopped after the lesson window": "The recording was stopped after the lesson window.",
};
const STOPPED_ON_PURPOSE = new Set(["switch_off", "session_canceled", "deletion requested"]);

/** The record step's sentence for a recording that did not complete. */
export function abandonWords(reason: string | null | undefined): string {
  const key = String(reason ?? "").trim().toLowerCase();
  return ABANDON_WORDS[key] ?? "The recording did not finish.";
}

export function lessonLifecycle(i: LifecycleInput): Lifecycle {
  const step = (
    id: LifecycleStep["id"], title: string, state: StepState, detail: string, next: string | null = null,
  ): LifecycleStep => ({ id, title, state, stateWord: STATE_WORD[state], detail, next, percent: null });

  const r = i.recording;
  const saved = minutes(i.recordedS);
  const steps: LifecycleStep[] = [];
  const canListen: Tri = i.canListen ?? "unknown";
  const reportReadable: Tri = i.reportReadable ?? "unknown";
  const opensFor = reportsOpenFor(i.reportDays);

  // What the page knows about a recording. An empty read means "none" ONLY for a caller the database lets
  // read recordings (class_recordings_read); for anyone else it means "not visible to this login".
  const recordingSeen: Lifecycle["recordingSeen"] = r ? "ok"
    : i.recordingRead === "unreadable" ? "unreadable"
      : canListen === "yes" ? "none"
        : canListen === "no" ? "hidden"
          : "unknown";

  // Nothing readable about a recording: say which case it is, and stop there.
  if (!r) {
    if (recordingSeen === "unreadable") {
      steps.push(step("record", STEP_TITLE.record, "blocked", "This account cannot read the recorder's rows for this lesson."));
    } else if (recordingSeen === "none") {
      steps.push(step("record", STEP_TITLE.record, "skipped", "No recording was made for this lesson.", "A transcript can still be pasted for this lesson."));
    } else if (recordingSeen === "hidden") {
      steps.push(step("record", STEP_TITLE.record, "hidden", `No recording of this lesson is visible to this login. ${RECORDINGS_OPEN_FOR}`));
    } else {
      steps.push(step("record", STEP_TITLE.record, "hidden",
        `This page cannot tell whether this lesson was recorded: no recording is visible to this login, and the page could not check whether this login may see one. ${RECORDINGS_OPEN_FOR}`));
    }
  } else {
    // A recording stopped on purpose (switched off, the lesson cancelled, a deletion asked for) is "stopped", not a fault
    // (C6, R9 Minor 5): a neutral state with a stop mark, and its own words on the steps that follow it.
    const stopped = r.key === "failed" && STOPPED_ON_PURPOSE.has(String(i.abandonReason ?? "").trim().toLowerCase());

    // 1. record
    if (r.key === "recording") steps.push(step("record", STEP_TITLE.record, "current", "The recorder is running.", "It is saved when the teacher stops the recorder."));
    else if (r.key === "failed") {
      // The reason in words, never its code (C5, R8 Minor 4); "failed" is not said twice.
      const why = i.abandonReason ? abandonWords(i.abandonReason) : "The recording failed.";
      steps.push(step("record", STEP_TITLE.record, stopped ? "stopped" : "failed",
        `${why}${saved ? ` ${saved} of audio were saved.` : i.recordedS === 0 ? " No audio was saved." : ""}`,
        "No transcript is made from it. You can paste a transcript for this lesson."));
    } else steps.push(step("record", STEP_TITLE.record, "done", saved ? `${saved} of audio saved.` : "The recording finished."));

    // 2. upload
    if (r.key === "recording") steps.push(step("upload", STEP_TITLE.upload, "later", "Starts when the recording stops."));
    else if (r.key === "uploading") steps.push(step("upload", STEP_TITLE.upload, "current", "Uploading the audio.", "Keep the recorder page open until it finishes."));
    else if (r.key === "failed") {
      // The recorder uploads while it records, so what was saved reached the server: "done", with its own words, never
      // "Will not happen" beside "21 min of audio were saved" (C8, R11 Minor 3). With nothing saved, nothing was
      // uploaded: after a stop, a consequence in quiet ink, not a warning (C7, R10 Minor 4).
      if (saved) {
        steps.push(step("upload", STEP_TITLE.upload, "done",
          `${saved} reached the server ${stopped ? UPLOAD_ENDED.stopped : UPLOAD_ENDED.failed}; nothing more is uploaded.`));
      } else {
        steps.push(quietIf(stopped, step("upload", STEP_TITLE.upload, "blocked",
          stopped ? "Nothing is uploaded after the recorder was stopped." : "Nothing more is uploaded for a failed recording.")));
      }
    } else steps.push(step("upload", STEP_TITLE.upload, "done", "The audio reached the server."));

    // 3. Lark mics: only when the lesson has them
    if (i.lark && i.lark.importing + i.lark.complete > 0) {
      const n = i.lark.importing + i.lark.complete;
      // An import nobody is running any more reads "Stopped", with since when and the way to carry on (owner, 2 Dec 2026:
      // Jupiter's import died with its page at 23:30 and the step said "In progress" for 7 hours). larkProgress, at the end.
      const lk = i.lark.importing > 0 ? larkProgress(i.lark) : null;
      steps.push(i.lark.importing === 0
        ? step("lark", STEP_TITLE.lark, "done", `${n} mic track${n === 1 ? "" : "s"} imported.`)
        : lk?.stalledSince
          ? { ...step("lark", STEP_TITLE.lark, "blocked", `${i.lark.complete} of ${n} mic track${n === 1 ? "" : "s"} imported. No part has reached the server since ${lk.stalledSince}${lk.parts ? `; ${lk.parts} are there` : ""}.`, larkCarryOn(i.lark, r.key === "ready")), stateWord: LARK_STOPPED_WORD }
          : { ...step("lark", STEP_TITLE.lark, "current", `${i.lark.complete} of ${n} mic track${n === 1 ? "" : "s"} imported${lk?.parts ? `; ${lk.parts} are on the server` : ""}.`, lk?.known ? LARK_KEEP_OPEN : "The import finishes on the computer that started it."), percent: lk?.percent ?? null });
    }

    // 4. transcribe
    const before = r.key === "recording" || r.key === "uploading";
    if (before) steps.push(step("transcribe", STEP_TITLE.transcribe, "later", "Starts after the upload."));
    else if (r.key === "failed") {
      steps.push(quietIf(stopped, step("transcribe", STEP_TITLE.transcribe, "blocked", stopped ? "A stopped recording is not transcribed." : "A failed recording is not transcribed.")));
    }
    else if (r.key === "ready") steps.push(step("transcribe", STEP_TITLE.transcribe, "done", "The transcript was saved."));
    else if (r.key === "gone") {
      // "Before a transcript was made" only when the caller could have read the report and none came back;
      // otherwise a transcript may exist for another teacher, or past the report window.
      steps.push(reportReadable === "yes"
        ? step("transcribe", STEP_TITLE.transcribe, "blocked", "The audio was deleted before a transcript was made.", "Paste a transcript if you have one.")
        : step("transcribe", STEP_TITLE.transcribe, "hidden", `The audio has been deleted, and no lesson monitor report is visible to this login. ${opensFor}`, "Paste a transcript if you have one."));
    }
    else if (r.key === "refused") {
      const why = REFUSED_WORDS[i.runReason ?? ""] ?? "the lesson monitor refused it";
      steps.push(step("transcribe", STEP_TITLE.transcribe, "blocked", `It will not be transcribed, because ${why}.`, "Paste a transcript if you have one."));
    } else if (r.key === "retry") {
      // The run's code in words, never printed (C6, R9 Minor 5). Nothing is running until the next run: "Will try again",
      // never "In progress" (C7, R10 Minor 3).
      steps.push(waitingStep("retry", step("transcribe", STEP_TITLE.transcribe, "current", runFailedWords(i.runReason), "It is tried again on the next processing run.")));
    } else if (i.monitorOn === "no") {
      // queued, but the class is not switched on for the monitor that day (as read): nothing will take it (C5).
      // Today's switch (or the class's window, which is per day): "not switched on", never "was not on that day".
      steps.push(step("transcribe", STEP_TITLE.transcribe, "blocked",
        "It will not be transcribed, because the lesson monitor is not switched on for this class.", "Paste a transcript if you have one."));
    } else if (reportReadable === "yes") {
      // queued: "waiting" only where an empty report read means none was made (Aurelia LI r3, ruling 2). Nothing runs yet:
      // its word is "Waiting", not "In progress" (C7, R10 Minor 3).
      steps.push(waitingStep("queue", step("transcribe", STEP_TITLE.transcribe, "current", "Waiting to be transcribed.", "The transcript appears here once it is saved.")));
    } else {
      steps.push(step("transcribe", STEP_TITLE.transcribe, "hidden", `${PROCESSING_NOT_VISIBLE} ${opensFor}`));
    }
  }

  // 5. draft (independent of the recorder: a pasted transcript can feed it too). A failed read is said as
  // such, never "No draft yet" (ruling 4); an approval that was read still implies the draft existed.
  const draftUnread = i.draftRead === "failed";
  const approvalUnread = i.approvalRead === "failed";
  const approvedAt = approvalUnread ? null : i.approvedAt;
  const draftStale = !draftUnread && i.draft === "building" && isDraftBuildStale(i.draftStartedAt, i.nowMs);
  if (!draftUnread && i.draft === "building" && !draftStale) steps.push(step("draft", STEP_TITLE.draft, "current", "The draft is being written.", "It appears on this page when it is ready."));
  else if (draftStale) {
    steps.push({
      ...step(
        "draft",
        STEP_TITLE.draft,
        "failed",
        "Writing the draft timed out (it stayed in progress for more than 10 minutes without finishing).",
        "Click Build again to start a fresh draft. If it keeps timing out, switch lesson-report-draft to Fast mode in Admin → LLM models.",
      ),
      errorReason: "Writing the draft timed out before finishing (over 10 minutes elapsed).",
      errorAction: "Click Build again to start a fresh draft. If it keeps timing out, switch lesson-report-draft to Fast mode in Admin → LLM models.",
      errorKind: "timeout",
      errorRaw: null,
    });
  }
  else if (!draftUnread && i.draft === "ready") steps.push(step("draft", STEP_TITLE.draft, "done", "A draft is ready to review."));
  else if (approvedAt && (draftUnread || i.draft !== "failed")) steps.push(step("draft", STEP_TITLE.draft, "done", "A draft is ready to review."));
  else if (!draftUnread && i.draft === "failed") {
    const parsed = parseDraftError(i.draftError);
    steps.push({
      ...step(
        "draft",
        STEP_TITLE.draft,
        "failed",
        parsed ? `Writing the draft failed: ${parsed.summary}` : "Writing the draft failed.",
        parsed ? parsed.action : "Build it again from the lesson report.",
      ),
      ...(parsed ? {
        errorReason: parsed.summary,
        errorAction: parsed.action,
        errorKind: parsed.kind,
        errorRaw: parsed.raw,
      } : {}),
    });
  }
  else if (draftUnread) steps.push(step("draft", STEP_TITLE.draft, "unread", "This page could not read the lesson report draft, so whether one exists is not known here."));
  else steps.push(step("draft", STEP_TITLE.draft, "later", "No draft yet."));

  // 6. approve
  steps.push(approvalUnread
    // One verb for this read across the page (C8, R11 Minor 4): the header chip reads "Approval for families: could not
    // be checked", as the report's own strip says "Could not check whether this report was approved".
    ? { ...step("approve", STEP_TITLE.approve, "unread", "This page could not check whether the report is approved, so what families can see is not known here."), stateWord: APPROVAL_UNCHECKED_WORD }
    : approvedAt
      ? step("approve", STEP_TITLE.approve, "done", "Approved. Families can see the class part and their own child's part.")
      : step("approve", STEP_TITLE.approve, "later", "Not approved. Families see nothing of this lesson's report yet."));

  // The step that needs attention: a failure first, then a recording stopped on purpose (until a report, from a pasted
  // transcript, is approved), then a read that failed, then work under way, then the first step not reached. After a
  // stop, the upload and the transcript that will not come are its consequences, not a step needing attention.
  const wasStopped = steps.some((s) => s.state === "stopped");
  const current = steps.find((s) => s.state === "failed")
    ?? (approvedAt ? undefined : steps.find((s) => s.state === "stopped"))
    ?? steps.find((s) => s.state === "unread")
    ?? steps.find((s) => s.state === "current")
    ?? steps.find((s) => s.state === "blocked" && s.id === "lark")
    ?? (wasStopped ? undefined : steps.find((s) => s.state === "blocked" && s.id === "transcribe"))
    ?? steps.find((s) => s.state === "hidden" && (s.id === "transcribe" || s.id === "record"))
    ?? steps.find((s) => s.state === "later")
    ?? null;

  // A recording stopped on purpose is neutral, not the warn of a transcript that will not come (C6, R9 Minor 5); an
  // approved report is still a success.
  let tone: Lifecycle["tone"] = "neutral";
  if (steps.some((s) => s.state === "failed")) tone = "danger";
  else if (wasStopped && !approvedAt) tone = "neutral";
  else if (!wasStopped && steps.some((s) => s.state === "blocked" && s.id === "transcribe")) tone = "warn";
  else if (steps.some((s) => s.state === "blocked" && s.id === "lark")) tone = "warn";
  else if (approvedAt) tone = "success";

  const headline = !current
    ? "Every step is done"
    : current.id === "transcribe" && current.state === "hidden" && r?.key === "queued"
      ? PROCESSING_NOT_VISIBLE_HEADLINE
      : `${current.title}: ${current.stateWord.toLowerCase()}`;

  // Only where the step says "waiting" (the report is readable): a refusal the login cannot see reads as waiting.
  const caveat = !i.runsVisible && r?.key === "queued" && reportReadable === "yes" && i.monitorOn !== "no"
    ? "This account cannot see the processing log, so a lesson that will not be transcribed still reads as waiting."
    : null;

  // Paste is offered only where the page knows the state: never when the recording may exist unseen.
  const canPaste = r ? r.canPaste : recordingSeen === "none";
  const nextWord = current && current.state === "later" ? NEXT_WORD[current.id] : null;

  return { steps, current, headline, tone, canPaste, caveat, recordingSeen, nextWord };
}

/** The approval step's word when the page could not read whether the report is approved (one verb: "check"). */
export const APPROVAL_UNCHECKED_WORD = "Could not be checked";

/**
 * The header chip's line (Aurelia C9, R12 Minor 3). The workspace reads the approval on its own; when the lesson report
 * page's own check of it has since failed (`approvalUnchecked`), the chip must not say "Approval for families: not yet"
 * beside the strip's "Could not check whether this report was approved". The approval step is then said as the lifecycle
 * says an approval it could not read, where that step would be the chip's: only a failure, or a recording stopped on
 * purpose, comes before it (lessonLifecycle's order). An approval the workspace did read stays as read (an approval is
 * never taken back; the header's "Approved" badge says when). Null: no chip (every step done).
 */
export function lifecycleChip(
  life: Pick<Lifecycle, "steps" | "current" | "headline" | "tone">, approvalUnchecked = false,
): { headline: string; tone: Lifecycle["tone"] } | null {
  const approve = life.steps.find((s) => s.id === "approve");
  const before = life.current && (life.current.state === "failed" || life.current.state === "stopped");
  if (approvalUnchecked && approve && approve.state !== "done" && approve.state !== "unread" && !before) {
    return { headline: `${STEP_TITLE.approve}: ${APPROVAL_UNCHECKED_WORD.toLowerCase()}`, tone: life.tone };
  }
  return life.current ? { headline: life.headline, tone: life.tone } : null;
}

// ---------------------------------------------------------------- 1b. what the caller may read

/** One of the caller's own teacher rows (teachers where user_id = the caller). */
export interface CallerTeacher { id: string; active: boolean }

export interface AccessFacts {
  isAdmin: boolean;
  /** The caller's own teacher rows, or null when that read failed. */
  callerTeachers: CallerTeacher[] | null;
  /** sessions.teacher_id of the lesson (null when none). */
  sessionTeacherId: string | null;
  /**
   * The class's standing teachers: classes.default_teacher_id and every weekly slot's teacherId, or null
   * when the class row could not be read.
   */
  classTeacherIds: string[] | null;
  /** classes.default_teacher_id alone (the lesson's teacher when the session names none), or null. */
  classDefaultTeacherId: string | null;
  /** sessions.date (YYYY-MM-DD). */
  lessonDate: string | null;
  /** Today in Hanoi (YYYY-MM-DD), as lesson_monitor__today. */
  today: string;
  /**
   * The report window in days as read (lesson_monitor_settings.report_days, which the database holds between
   * 1 and 30), or null / absent when it could not be read: then the window is unknown, never assumed.
   */
  reportDays?: number | null;
}

/** The database's own bounds on report_days (CHECK report_days BETWEEN 1 AND 30). */
const REPORT_DAYS_MIN = 1, REPORT_DAYS_MAX = 30;

/** report_days from a lesson_monitor_settings read: the number, or null when the read failed or holds none. */
export function reportDaysOf(read: { ok: boolean; data: unknown }): number | null {
  if (!read.ok) return null;
  const n = num(obj(read.data).report_days);
  return n !== null && Number.isInteger(n) && n >= REPORT_DAYS_MIN && n <= REPORT_DAYS_MAX ? n : null;
}

const lower = (s: string | null | undefined) => (s ?? "").toLowerCase();

/** The class's standing teacher ids from a classes row, as recorder_is_class_teacher reads them. */
export function classTeacherIdsOf(row: { default_teacher_id?: unknown; schedule_template?: unknown } | null): string[] | null {
  if (!row) return null;
  const ids: string[] = [];
  if (typeof row.default_teacher_id === "string") ids.push(row.default_teacher_id);
  for (const slot of arr(obj(row.schedule_template).weeklySlots)) {
    const t = obj(slot).teacherId;
    if (typeof t === "string" && t) ids.push(t);
  }
  return ids;
}

/**
 * May the caller read this lesson's recordings? The client mirror of recorder_can_listen: an admin, an
 * ACTIVE standing teacher of the class (default teacher or a weekly slot's teacher), or the ACTIVE teacher
 * of this session. "unknown" when a read it needs failed and nothing already says yes.
 */
export function canListenFor(f: AccessFacts): Tri {
  if (f.isAdmin) return "yes";
  if (!f.callerTeachers) return "unknown";
  const mine = new Set(f.callerTeachers.filter((t) => t.active).map((t) => lower(t.id)));
  if (!mine.size) return "no"; // no active teacher row: neither a standing nor a session teacher
  if (f.sessionTeacherId && mine.has(lower(f.sessionTeacherId))) return "yes";
  if (f.classTeacherIds === null) return "unknown";
  return f.classTeacherIds.some((id) => mine.has(lower(id))) ? "yes" : "no";
}

/** Days from `a` to `b` (YYYY-MM-DD), or null. */
function daysBetween(a: string | null, b: string): number | null {
  const x = a ? Date.parse(`${a}T00:00:00Z`) : NaN, y = Date.parse(`${b}T00:00:00Z`);
  return Number.isFinite(x) && Number.isFinite(y) ? Math.round((y - x) / 86400000) : null;
}

/**
 * Could the caller read the lesson monitor's report if one existed? The client mirror of
 * lesson_monitor_can_read_report: the report's teacher is the lesson's teacher (the session's teacher,
 * else the class's default teacher), the caller may listen, and the lesson is inside the report window.
 * An admin is no exception: the office reads no report unless it is the lesson's own teacher.
 *
 * The window is the one read (reportDays). When it was not read, only what holds for every window the
 * database allows is used: a lesson past 30 days is outside, one within a day is inside; anything between is
 * "unknown" (Aurelia LI r3, ruling 3: never an assumed 30).
 */
export function reportReadableFor(f: AccessFacts): Tri {
  const listen = canListenFor(f);
  if (listen === "no") return "no";
  const days = daysBetween(f.lessonDate, f.today);
  const windowDays = typeof f.reportDays === "number" ? f.reportDays : null;
  let inWindow: Tri = "unknown";
  if (days !== null) {
    if (windowDays !== null) inWindow = days > windowDays ? "no" : "yes";
    else inWindow = days > REPORT_DAYS_MAX ? "no" : days <= REPORT_DAYS_MIN ? "yes" : "unknown";
  }
  if (inWindow === "no") return "no";
  if (!f.callerTeachers) return "unknown";
  const mine = new Set(f.callerTeachers.filter((t) => t.active).map((t) => lower(t.id)));
  let lessonTeacher: Tri;
  if (f.sessionTeacherId) {
    if (mine.has(lower(f.sessionTeacherId))) lessonTeacher = "yes";
    // Someone else's lesson (a cover): their report, not the caller's. (The server falls back to the class's
    // default teacher only when the session's teacher is archived; then "no" errs on the side of saying less.)
    else lessonTeacher = "no";
  } else {
    lessonTeacher = f.classDefaultTeacherId === null && f.classTeacherIds === null ? "unknown"
      : f.classDefaultTeacherId && mine.has(lower(f.classDefaultTeacherId)) ? "yes" : "no";
  }
  if (lessonTeacher === "no") return "no";
  if (inWindow === "unknown" || listen === "unknown" || lessonTeacher === "unknown") return "unknown";
  return "yes";
}

/** The recorder's side of a lesson, in the lifecycle's own words, for one row of a list (LI-INTEGRATION). */
export interface RecordingRowState {
  step: LifecycleStep["id"];
  state: StepState;
  title: string;
  stateWord: string;
  /** The step's own sentence (lessonLifecycle's `detail`). */
  detail: string;
  tone: "success" | "warn" | "danger" | "neutral";
}

/**
 * The recording steps (record, upload, Lark, transcribe) of a lifecycle reduced to the one that matters:
 * a failure first, then work under way, then a step that will not happen, then one not reached; when every
 * one is done, the last. Null when the lesson has no recording the caller can read (nothing to say in a
 * list: "no recording" on every unrecorded lesson would be noise, and an unreadable read is not "none").
 * Adds no wording: the title, state word and sentence are lessonLifecycle's.
 */
export function recordingRowState(l: Lifecycle): RecordingRowState | null {
  const rec = l.steps.filter((s) => s.id === "record" || s.id === "upload" || s.id === "lark" || s.id === "transcribe");
  if (!rec.length || rec[0].state === "skipped" || (rec.length === 1 && (rec[0].state === "blocked" || rec[0].state === "hidden"))) return null;
  const s = rec.find((x) => x.state === "failed")
    ?? rec.find((x) => x.state === "stopped")
    ?? rec.find((x) => x.state === "current")
    ?? rec.find((x) => x.state === "blocked")
    ?? rec.find((x) => x.state === "hidden")
    ?? rec.find((x) => x.state === "later")
    ?? rec[rec.length - 1];
  // A stopped recording is neutral (C6, R9 Minor 5), never the red of a failure.
  const tone: RecordingRowState["tone"] = s.state === "failed" ? "danger" : s.state === "blocked" ? "warn" : s.state === "done" ? "success" : "neutral";
  return { step: s.id, state: s.state, title: s.title, stateWord: s.stateWord, detail: s.detail, tone };
}

/**
 * The page holds the transcript: the lesson monitor's report was read by this login and its body has lines
 * (Aurelia LI r3, ruling 1). Only then may anything say "the transcript remains".
 */
export function transcriptInHand(access: string, view: { status: string; lines: unknown[] } | null): boolean {
  return access === "visible" && !!view && view.status !== "refused" && view.lines.length > 0;
}

/**
 * Which audio line Processing may show, from what was read: "none" only when the login could have seen a
 * recording and none exists; "present" when a recording row says its audio is kept; "deleted" (whose words
 * say the transcript remains) only when the transcript is in hand. Otherwise no audio line: the transcribe
 * step already says what is known.
 */
export function processingAudio(
  audio: "present" | "deleted" | "none",
  recordingSeen: Lifecycle["recordingSeen"],
  inHand: boolean,
): "present" | "deleted" | "none" | null {
  if (recordingSeen === "none") return "none";
  if (recordingSeen !== "ok") return null;
  if (audio === "present") return "present";
  if (audio === "deleted") return inHand ? "deleted" : null;
  return null;
}

/**
 * Which of the privacy sentences (MONITOR_PRIVACY, src/lib/lessonMonitor.ts) apply to the lesson on screen (Aurelia C5,
 * R8 Minor 1: the 3-hour deletion was said for every recording, a refused run and deleted audio included).
 * - "where": where the monitor sends audio (said while audio exists or after it was used, never when no report comes);
 * - "afterReport": the 3-hour deletion after a saved report;
 * - "noReport": the general "with no report, the audio stays";
 * - "noReportHere": this lesson gets no report (a stopped or failed recording, a refused run, a class not switched on).
 * Decided only from what the page read: the audio line (processingAudio), the lifecycle's steps, and whether the class is
 * switched on for the monitor on the lesson's day as read (`monitorOn`; "unknown" when not read: then both cases are said).
 * Audio already deleted says only where it went.
 */
export interface AudioPrivacy { where: boolean; afterReport: boolean; noReport: boolean; noReportHere: boolean }

export function audioPrivacyOf(
  audio: "present" | "deleted" | "none" | null,
  lifecycle: Pick<Lifecycle, "steps">,
  monitorOn: Tri,
): AudioPrivacy {
  const none: AudioPrivacy = { where: false, afterReport: false, noReport: false, noReportHere: false };
  if (audio === "deleted") return { ...none, where: true };
  if (audio !== "present") return none;
  const record = lifecycle.steps.find((s) => s.id === "record");
  const transcribe = lifecycle.steps.find((s) => s.id === "transcribe");
  // A report was saved: the early deletion is due (or waits for the hold), as the sentence says.
  if (transcribe?.state === "done") return { ...none, where: true, afterReport: true };
  // No report will come: a recording that did not complete, a refused run, or a class not switched on that day.
  if (record?.state === "failed" || record?.state === "stopped" || transcribe?.state === "blocked" || monitorOn === "no") return { ...none, noReportHere: true };
  // Not known yet (waiting, running, a retry, or a state this login cannot see): both cases, each with its condition.
  return { where: true, afterReport: true, noReport: true, noReportHere: false };
}

/**
 * Why no lesson monitor report is ever made for this lesson, when the lifecycle knows none will come (Aurelia C7, R10
 * Minor 4): the recording was stopped or did not finish, or the transcript will not be made (a refusal, deleted audio, a
 * class switched off). The notices that stand in for a monitor panel say this instead of who may open a report, which is
 * beside the point for a report that will not exist. Null when a report may still come (or exists).
 */
export function noMonitorReportWhy(lifecycle: Pick<Lifecycle, "steps">): string | null {
  const record = lifecycle.steps.find((s) => s.id === "record");
  const transcribe = lifecycle.steps.find((s) => s.id === "transcribe");
  if (record?.state === "stopped") return "the recording was stopped";
  if (record?.state === "failed") return "the recording did not finish";
  // The transcribe step's own sentence, read on from a colon ("it will not be transcribed, because ...").
  if (transcribe?.state === "blocked") return nowWords({ detail: transcribe.detail, next: null }).replace(/\.$/, "");
  return null;
}

/**
 * Will the lesson monitor take this class's lesson? From the caller's own pilot classes as already read
 * (lesson_monitor_my_classes: a class's row, `enabled`, `starts_on` / `ends_on`): "no" when the class is switched off NOW
 * (a waiting lesson is then never taken) or the lesson's day is outside its window. "unknown" when they were not read, or
 * when the class has no row there (that list holds only the classes the caller stands for, so a missing row proves nothing).
 * The words that use it say "not switched on for this class", never "was not on that day".
 */
export function monitorOnFor(
  rows: { class_id: string; enabled: boolean; starts_on: string | null; ends_on: string | null }[] | null | undefined,
  classId: string | null | undefined,
  day: string | null | undefined,
): Tri {
  if (!rows || !classId || !day) return "unknown";
  const row = rows.find((r) => r.class_id === classId);
  if (!row) return "unknown";
  if (row.enabled === false) return "no";
  if (row.enabled !== true) return "unknown"; // a row without the switch says nothing
  const d = String(day).slice(0, 10);
  if (row.starts_on && d < String(row.starts_on).slice(0, 10)) return "no";
  if (row.ends_on && d > String(row.ends_on).slice(0, 10)) return "no";
  return "yes";
}

// ---------------------------------------------------------------- 2. the monitor view

/** The database's "names nobody" list (lesson_monitor_save_report, 20261128180000): no such KEY anywhere. */
const CHILD_KEY = /^(student_id|student_name|child_id|child_name|speaker_name|full_name)$/i;

/** The first child-pointing key in the body, or null. Walks every object and array. */
export function childPointingKey(body: unknown, depth = 0): string | null {
  if (depth > 12) return null;
  if (Array.isArray(body)) {
    for (const x of body) {
      const k = childPointingKey(x, depth + 1);
      if (k) return k;
    }
    return null;
  }
  if (!isObj(body)) return null;
  for (const [k, v] of Object.entries(body as Record<string, unknown>)) {
    if (CHILD_KEY.test(k)) return k;
    const inner = childPointingKey(v, depth + 1);
    if (inner) return inner;
  }
  return null;
}

/** One voice group as lesson_monitor_voice_groups stores it (the same fields as lessonMonitorVoices.GroupRow). */
export interface GroupRowIn {
  group_key: string;
  seconds: number;
  line_count: number;
  suggested_student: string | null;
  suggested_score: number | null;
  answer: "child" | "several" | "teacher" | "unknown" | null;
  student_id: string | null;
}

export type SpeakerKind = "teacher" | "named" | "tapped" | "suggested" | "mic" | "several" | "unknown";

/** The kinds in the order every legend lists them. */
export const SPEAKER_KINDS: SpeakerKind[] = ["teacher", "named", "tapped", "suggested", "mic", "several", "unknown"];

/** The word for each kind, said beside its icon and colour. */
export const KIND_WORD: Record<SpeakerKind, string> = {
  teacher: "Teacher",
  named: "Named by you",
  tapped: "Tapped in class",
  suggested: "Computer's guess",
  mic: "At a mic, not named",
  several: "Several voices",
  unknown: "Not known",
};

/** One sentence per kind, for a legend or a tooltip. */
export const KIND_MEANING: Record<SpeakerKind, string> = {
  teacher: "The teacher: answered as \"Me\", or carried by the teacher's own microphone.",
  named: "A child you named for this voice group.",
  tapped: "The child a teacher or assistant tapped on \"Who's speaking\" at that moment.",
  suggested: "The computer's guess from voiceprints. Not a name until you answer it.",
  mic: "The computer grouped this voice at one mic. The children the mic board seated there are a hint, not a name.",
  several: "More than one voice, or children talking over each other. Not resolved to one child.",
  unknown: "Nobody knows yet whose voice this is.",
};

/**
 * Who decided a line's speaker: a PERSON (a teacher's answer to the voice group, or a tap on "Who's speaking"),
 * the COMPUTER (its voiceprint guess, its mic grouping, the teacher's own microphone), or nobody.
 */
export type SpeakerBasis = "person" | "computer" | "none";

/**
 * The four kinds of speech the workspace keeps visibly and verbally apart (Aurelia C1 LI, brief s.4): what a
 * person confirmed, what the computer only suggests, what nobody knows, and voices over each other. A suggestion
 * is never shown as a child's identity: it stays in "suggested" until a teacher answers.
 */
export type SpeakerClass = "confirmed" | "suggested" | "unknown" | "overlap";

/** The classes in the order every legend and filter lists them. */
export const SPEAKER_CLASSES: SpeakerClass[] = ["confirmed", "suggested", "unknown", "overlap"];

export const CLASS_WORD: Record<SpeakerClass, string> = {
  confirmed: "Confirmed by a person",
  suggested: "The computer's, not confirmed",
  unknown: "Not known",
  overlap: "Overlapping voices",
};

export const CLASS_MEANING: Record<SpeakerClass, string> = {
  confirmed: "A teacher answered this voice group, or a teacher or assistant tapped the child on \"Who's speaking\".",
  suggested: "The computer's guess from voiceprints, its grouping at one mic, or the teacher's own microphone. Not a name until a teacher answers.",
  unknown: "Nobody knows whose voice this is: no answer, no tap, no guess, or a teacher answered \"don't know\".",
  overlap: "More than one voice at once, or children talking over each other. Never counted for one child.",
};

/** The class of a line's speaker, from its kind and who decided it. */
export function speakerClassOf(s: { kind: SpeakerKind; by?: SpeakerBasis }): SpeakerClass {
  if (s.kind === "several") return "overlap";
  if (s.kind === "unknown") return "unknown";
  if (s.kind === "suggested" || s.kind === "mic") return "suggested";
  if (s.kind === "teacher") return s.by === "person" ? "confirmed" : "suggested";
  return "confirmed"; // named, tapped: a person's answer or tap
}

/** Lines per class, for the legend and the filter (every class present, 0 when none). */
export function classCounts(lines: { speaker: { kind: SpeakerKind; by?: SpeakerBasis } }[]): Record<SpeakerClass, number> {
  const out: Record<SpeakerClass, number> = { confirmed: 0, suggested: 0, unknown: 0, overlap: 0 };
  for (const l of lines) out[speakerClassOf(l.speaker)] += 1;
  return out;
}

/** A line whose speaker a teacher can still settle in Who spoke: it has a voice group nobody has answered. */
export function canAnswerLine(s: { kind: SpeakerKind; by?: SpeakerBasis; group: string | null }): boolean {
  return !!s.group && (s.kind === "suggested" || s.kind === "mic" || (s.kind === "unknown" && s.by !== "person"));
}

/**
 * What a speaker chip SHOWS, in visible words (Aurelia C2, R5 Major 2): only what a person confirmed is a bare name
 * or a bare "Teacher"; everything the computer decided says so on the chip itself, not only in a tooltip or to a
 * screen reader. "Maybe Zoe (computer's guess)", never "Zoe?" (which a teacher scanning the transcript reads as Zoe).
 */
export const CHIP_WORDS = {
  teacherByPerson: "Teacher",
  teacherByLapel: "Teacher (lapel, not confirmed)",
  guess: (name: string) => `Maybe ${name} (computer's guess)`,
  mic: (mic: string) => `A child at ${mic} (not named)`,
} as const;

/**
 * The chip's words: `visible` is what every sighted reader sees; `srExtra` is said only to a screen reader, and only
 * where the visible words do not already carry the class (a confirmed name says who confirmed it).
 */
export function chipWords(s: { kind: SpeakerKind; by?: SpeakerBasis; label: string }): { visible: string; srExtra: string | null } {
  const cls = speakerClassOf(s);
  if (cls === "confirmed") {
    const how = s.kind === "named" || s.kind === "tapped" ? `, ${KIND_WORD[s.kind].toLowerCase()}` : "";
    return { visible: s.label, srExtra: `${how} (${CLASS_WORD.confirmed.toLowerCase()})` };
  }
  return { visible: s.label, srExtra: null };
}

export interface LineSpeaker {
  kind: SpeakerKind;
  /** Who decided it: a person, the computer, or nobody (speakerClassOf reads it). */
  by: SpeakerBasis;
  /**
   * What the chip says (CHIP_WORDS): a bare name only for "named" and "tapped", a bare "Teacher" only for the
   * teacher's own answer; a guess, the lapel alone and a mic group say in words that they are the computer's.
   */
  label: string;
  /** Seated children of the line's mic group: a hint for "mic", never shown as the speaker. */
  seated: string[];
  /** The mic of the line's group or track, as "mic 2", when known. */
  mic: string | null;
  /** The line's voice group, when it has one. */
  group: string | null;
}

export interface WorkspaceLine {
  /** Index in the transcript (the same order and filter as toReportView's lines). */
  i: number;
  t: number;
  e: number;
  text: string;
  /** u: words may be wrong or missing. */
  uncertain: boolean;
  /** f: no matching sound; may not be speech. */
  faded: boolean;
  /** The track the line was heard on (src), as stored. */
  src: string | null;
  speaker: LineSpeaker;
}

/**
 * A transcript line the report carries WITHOUT a start time: it is shown, said to have no time, and can never be
 * sought or highlighted (no position is made up for it). Kept apart from `lines`, whose indices follow toReportView.
 */
export interface UntimedLine { text: string; uncertain: boolean; faded: boolean; speaker: LineSpeaker }

export interface WorkspaceBand { t: number; e: number; seconds: number }
export interface WorkspaceFlag { kind: string; text: string; t: number | null; e: number | null }
export interface WorkspaceWord { word: string; heard: boolean; times: number[]; teacherMic: number | null; room: number | null }
export interface WorkspaceStructure { name: string; count: number; times: number[] }
export interface WorkspaceTalk { teacherPct: [number, number]; othersPct: [number, number]; timeline: string; stepS: number }

export interface MicTrackFit {
  track: string;
  ok: boolean | null;
  method: string | null;
  offsetS: number | null;
  driftPpm: number | null;
  residualMs: number | null;
  windows: number | null;
  inliers: number | null;
  reason: string | null;
}
export interface MicSwap { mics: string[]; seconds: Record<string, number> }
/** Why the lesson has no teacher's microphone to go by (the engine's `mics.settings.teacher_ref.reason`, 11 Dec 2026). */
export type TeacherMicReason = "no_track" | "silent" | "not_measured" | "little_speech";
const TEACHER_MIC_REASONS: readonly string[] = ["no_track", "silent", "not_measured", "little_speech"];

/** The sentence under "Mic health" about the teacher's microphone: shown lines and talk time, or why they are left out. */
export function teacherMicLine(m: Pick<MicsPart, "teacherWorn" | "teacherMicReason">): string {
  if (m.teacherWorn) return "The report says the teacher wore the lapel microphone, so teacher lines and talk time are shown.";
  const out = "so teacher lines and talk time are left out.";
  switch (m.teacherMicReason) {
    case "silent":
      return `The teacher's microphone sent no sound for most of this lesson, ${out} Before the next lesson, check that the teacher's transmitter is switched on and linked.`;
    case "no_track":
      return `This lesson has no recording from the teacher's microphone, ${out}`;
    case "not_measured":
    case "little_speech":
      return `The teacher's microphone hardly picked up the teacher in this lesson, ${out} Check that the teacher is wearing it and that it is switched on.`;
    default:
      return "The report does not say the teacher wore the lapel microphone, so teacher lines and talk time are left out.";
  }
}

export interface MicsPart {
  teacherWorn: boolean;
  /** Set only when the engine said why there is no teacher's microphone to go by; absent on older reports. */
  teacherMicReason?: TeacherMicReason | null;
  engine: string | null;
  /** Mic tracks the engine kept (aligned). */
  tracks: string[];
  reference: string | null;
  fits: MicTrackFit[];
  /** Track -> reason it was left out, as stored. */
  rejected: Record<string, string>;
  swapsByVoice: MicSwap[];
  swapsByDevice: MicSwap[];
  /** Segments left unnamed because of a swap, when stored. */
  unnamedSegments: number | null;
  /** "Mic board" seat corrections the engine suggests: child id, mic, seconds, share, the board's mic. */
  mapSuggestions: { childId: string; mic: string; seconds: number; share: number | null; boardMic: string | null; fromS: number | null }[];
  enrolGroups: string[];
}

export interface MicBucket {
  mic: string;
  seconds: number;
  /** The children the mic board seated at that mic. NEVER an attribution: these seconds belong to nobody. */
  seatedHint: string[];
}
export interface SpeakingPart {
  teacherS: number | null;
  /** Child id -> seconds the ENGINE matched by voice (not checked by a person). In id order, never by seconds. */
  childrenS: { childId: string; seconds: number }[];
  namedS: number | null;
  unknownS: number | null;
  overlapS: number | null;
  /** Unnamed seconds per mic: unattributed. */
  byMic: MicBucket[];
  shortS: number | null;
  shortShare: number | null;
}

export interface StripSegment { t: number; e: number; kind: SpeakerKind }

export interface MonitorView {
  /** "ok"; "refused" (a child-pointing key: nothing is shown); "unknown_shape" (another schema: shown with a warning). */
  status: "ok" | "refused" | "unknown_shape";
  refusedKey: string | null;
  durationS: number | null;
  offsetS: number;
  notes: string[];
  lines: WorkspaceLine[];
  /** Lines with text and no start time (missing timestamps): listed apart, never sought. */
  untimed: UntimedLine[];
  /** Timed lines with no end time stored: the highlight can mark only where they start. */
  endsMissing: number;
  bands: WorkspaceBand[];
  unwrittenSeconds: number;
  flags: WorkspaceFlag[];
  talk: WorkspaceTalk | null;
  targetSource: string;
  words: WorkspaceWord[];
  structures: WorkspaceStructure[];
  patterns: { questions: number | null; canCant: number | null; pastEd: number | null };
  coverage: { key: string; value: number | null }[];
  mics: MicsPart | null;
  speaking: SpeakingPart | null;
  /** Contiguous runs of one kind, from line times (gaps are no line, not silence). */
  strip: StripSegment[];
  /** Seconds of LINE TIME per kind. Not speaking time. */
  lineSeconds: Record<SpeakerKind, number>;
  uncertainCount: number;
  fadedCount: number;
}

export const MONITOR_SCHEMA = "hec-lesson-monitor/1";

const emptyKinds = (): Record<SpeakerKind, number> =>
  ({ teacher: 0, named: 0, tapped: 0, suggested: 0, mic: 0, several: 0, unknown: 0 });

/**
 * Who said a line. The same order as lessonMonitorVoices.speakerOf: the teacher's answer, then the
 * teacher (answer or lapel), then a tap, then "several", then the computer's suggestion; after those,
 * which speakerOf does not have: the engine's mic group (a hint), the teacher's "don't know", unknown.
 */
export function lineSpeaker(
  v: { tapped: string | null; group: string | null; src: string | null },
  teacherMic: boolean,
  rows: Map<string, GroupRowIn>,
  hints: Map<string, { mic: string | null; seated: string[] }>,
  nameOf: (id: string) => string,
): LineSpeaker {
  const g = v.group ? rows.get(v.group) : undefined;
  const hint = v.group ? hints.get(v.group) : undefined;
  const trackMic = v.src && micKey(v.src) ? micLabel(v.src) : null;
  const mic = hint?.mic ?? trackMic;
  const base = { seated: [] as string[], mic, group: v.group };
  if (g?.answer === "child" && g.student_id) return { ...base, kind: "named", by: "person", label: nameOf(g.student_id) };
  if (g?.answer === "teacher" || teacherMic) {
    const byPerson = g?.answer === "teacher";
    return { ...base, kind: "teacher", by: byPerson ? "person" : "computer", label: byPerson ? CHIP_WORDS.teacherByPerson : CHIP_WORDS.teacherByLapel };
  }
  if (v.tapped) return { ...base, kind: "tapped", by: "person", label: nameOf(v.tapped) };
  if (g?.answer === "several") return { ...base, kind: "several", by: "person", label: KIND_WORD.several };
  if (g && !g.answer && g.suggested_student) return { ...base, kind: "suggested", by: "computer", label: CHIP_WORDS.guess(nameOf(g.suggested_student)) };
  if (g?.answer !== "unknown" && hint && hint.mic) {
    return { ...base, kind: "mic", by: "computer", label: CHIP_WORDS.mic(hint.mic), seated: hint.seated.map(nameOf) };
  }
  return { ...base, kind: "unknown", by: g?.answer === "unknown" ? "person" : "none", label: KIND_WORD.unknown };
}

function readFit(track: string, v: unknown): MicTrackFit {
  const f = obj(v);
  return {
    track,
    ok: typeof f.ok === "boolean" ? f.ok : null,
    method: str(f.method) || null,
    offsetS: num(f.offset_s),
    driftPpm: num(f.drift_ppm),
    residualMs: num(f.residual_ms),
    windows: num(f.windows),
    inliers: num(f.inliers),
    reason: str(f.reason) || null,
  };
}

function readSwaps(v: unknown): MicSwap[] {
  return arr(v).flatMap((x) => {
    const s = obj(x);
    const mics = arr(s.mics).map(str).filter(Boolean);
    if (!mics.length) return [];
    const seconds: Record<string, number> = {};
    for (const [k, n] of Object.entries(obj(s.seconds))) if (num(n) !== null) seconds[k] = n as number;
    return [{ mics, seconds }];
  });
}

function readMics(m: Record<string, unknown>): MicsPart {
  const al = obj(m.alignment);
  const fits = Object.entries(obj(al.tracks)).map(([k, v]) => readFit(k, v)).sort((a, b) => a.track.localeCompare(b.track));
  const rejected: Record<string, string> = {};
  for (const [k, v] of Object.entries(obj(al.rejected))) rejected[k] = str(v) || "left out";
  const sw = obj(m.swaps);
  const why = str(obj(obj(m.settings).teacher_ref).reason);
  return {
    teacherWorn: m.teacher_worn === true,
    teacherMicReason: m.teacher_worn !== true && TEACHER_MIC_REASONS.includes(why) ? (why as TeacherMicReason) : null,
    engine: str(m.engine) || null,
    tracks: arr(m.tracks).map(str).filter(Boolean),
    reference: str(al.reference) || null,
    fits,
    rejected,
    swapsByVoice: readSwaps(sw.by_voice),
    swapsByDevice: readSwaps(sw.by_device),
    unnamedSegments: num(sw.unnamed_segments) ?? (Array.isArray(sw.unnamed_segments) ? sw.unnamed_segments.length : null),
    mapSuggestions: arr(m.map_suggestions).flatMap((x) => {
      const s = obj(x);
      const id = uuid(s.suggested);
      const mic = str(s.mic);
      const seconds = num(s.seconds);
      return id && mic && seconds !== null
        ? [{ childId: id, mic, seconds, share: num(s.share), boardMic: str(s.board_mic) || null, fromS: num(s.from_s) }]
        : [];
    }),
    enrolGroups: arr(obj(m.enrol).groups).map(str).filter(Boolean),
  };
}

function readSpeaking(s: Record<string, unknown>): SpeakingPart {
  const childrenS = Object.entries(obj(s.children_s)).flatMap(([k, v]) => {
    const id = uuid(k), n = num(v);
    return id && n !== null ? [{ childId: id, seconds: n }] : [];
  }).sort((a, b) => a.childId.localeCompare(b.childId)); // never by seconds: not a ranking (childSpeakingRows orders by name)
  const byMic = Object.entries(obj(s.by_mic)).flatMap(([mic, v]) => {
    const b = obj(v);
    const n = num(b.seconds);
    return n === null ? [] : [{ mic, seconds: n, seatedHint: arr(b.probably).map(uuid).filter((x): x is string => x !== null) }];
  }).sort((a, b) => a.mic.localeCompare(b.mic));
  return {
    teacherS: num(s.teacher_s),
    childrenS,
    namedS: num(s.named_s),
    unknownS: num(s.unknown_s),
    overlapS: num(s.overlap_s),
    byMic,
    shortS: num(s.short_s),
    shortShare: num(s.short_share),
  };
}

/** Join neighbouring lines of one kind into one band; a gap of more than `joinS` keeps them apart. */
export function stripSegments(lines: { t: number; e: number; speaker: { kind: SpeakerKind } }[], joinS = 1.5): StripSegment[] {
  const out: StripSegment[] = [];
  const sorted = [...lines].sort((a, b) => a.t - b.t);
  for (const l of sorted) {
    const e = Math.max(l.e, l.t);
    const last = out[out.length - 1];
    if (last && last.kind === l.speaker.kind && l.t - last.e <= joinS) last.e = Math.max(last.e, e);
    else out.push({ t: l.t, e, kind: l.speaker.kind });
  }
  return out;
}

export interface MonitorViewInput {
  body: unknown;
  groups: GroupRowIn[];
  /** Child id -> display name (lesson_speaker_roster). An unknown id reads "a child". */
  nameOf: (id: string) => string;
}

/** The report body, as the workspace panels render it. */
export function monitorView({ body, groups, nameOf }: MonitorViewInput): MonitorView {
  const b = obj(body);
  const refusedKey = childPointingKey(body);
  const blank: MonitorView = {
    status: "refused", refusedKey, durationS: null, offsetS: 0, notes: [], lines: [], untimed: [], endsMissing: 0, bands: [], unwrittenSeconds: 0,
    flags: [], talk: null, targetSource: "none", words: [], structures: [],
    patterns: { questions: null, canCant: null, pastEd: null }, coverage: [], mics: null, speaking: null,
    strip: [], lineSeconds: emptyKinds(), uncertainCount: 0, fadedCount: 0,
  };
  if (refusedKey) return blank;

  const lesson = obj(b.lesson);
  const micsRaw = obj(b.mics);
  const worn = micsRaw.teacher_worn === true; // lessonMonitor.micRolesKnown
  const rows = new Map(groups.map((g) => [g.group_key, g]));
  const hints = new Map<string, { mic: string | null; seated: string[] }>();
  for (const x of arr(obj(b.voice).groups)) {
    const g = obj(x);
    const k = groupKey(g.key);
    if (!k) continue;
    const mic = micKey(g.mic) ? micLabel(g.mic as string) : null;
    const seated = arr(g.seated).map(uuid).filter((v): v is string => v !== null);
    if (mic || seated.length) hints.set(k, { mic, seated });
  }

  const lines: WorkspaceLine[] = [];
  const untimed: UntimedLine[] = [];
  let endsMissing = 0;
  for (const x of arr(b.lines)) {
    const l = obj(x);
    const t = num(l.t), text = str(l.text);
    if (!text) continue;
    const src = str(l.src) || null;
    const speaker = lineSpeaker(
      { tapped: uuid(l.m), group: groupKey(l.g), src },
      worn && l.who === "T", rows, hints, nameOf,
    );
    // No start time: listed apart and never sought (the timed lines keep toReportView's filter and indices).
    if (t === null) { untimed.push({ text, uncertain: l.u === true, faded: l.f === true, speaker }); continue; }
    const e = num(l.e);
    if (e === null) endsMissing += 1;
    lines.push({ i: lines.length, t, e: e ?? t, text, uncertain: l.u === true, faded: l.f === true, src, speaker });
  }

  const lineSeconds = emptyKinds();
  for (const l of lines) lineSeconds[l.speaker.kind] = round1(lineSeconds[l.speaker.kind] + Math.max(0, l.e - l.t));

  const targets = obj(b.targets);
  const tt = obj(b.talk_time);
  const tp = pair(tt.teacher_pct), op = pair(tt.others_pct);
  const p = obj(b.patterns);
  const times = (v: unknown) => arr(v).map(num).filter((n): n is number => n !== null);

  return {
    status: b.schema === MONITOR_SCHEMA ? "ok" : "unknown_shape",
    refusedKey: null,
    durationS: num(lesson.duration_s),
    offsetS: num(lesson.offset_s) ?? 0,
    notes: arr(b.notes).map(str).filter(Boolean),
    lines,
    untimed,
    endsMissing,
    bands: arr(b.unwritten).flatMap((x) => {
      const u = obj(x);
      const t = num(u.t), e = num(u.e);
      return t === null || e === null ? [] : [{ t, e, seconds: num(u.seconds) ?? e - t }];
    }),
    unwrittenSeconds: num(lesson.unwritten_seconds) ?? 0,
    flags: arr(b.flags).flatMap((x) => {
      const f = obj(x);
      return str(f.text) ? [{ kind: str(f.kind), text: str(f.text), t: num(f.t), e: num(f.e) }] : [];
    }),
    talk: worn && tp && op ? { teacherPct: tp, othersPct: op, timeline: str(tt.timeline), stepS: num(tt.step_s) ?? 10 } : null,
    targetSource: str(targets.source) || "none",
    words: arr(targets.words).flatMap((x) => {
      const w = obj(x);
      if (!str(w.word)) return [];
      return [{ word: str(w.word), heard: w.heard === true, times: times(w.times),
        teacherMic: worn ? num(w.teacher_mic) : null, room: worn ? num(w.room) : null }];
    }),
    structures: arr(targets.structures).flatMap((x) => {
      const s = obj(x);
      return str(s.name) ? [{ name: str(s.name), count: num(s.count) ?? 0, times: times(s.times) }] : [];
    }),
    patterns: { questions: num(p.questions), canCant: num(p.can_cant), pastEd: num(p.past_ed) },
    coverage: Object.entries(obj(b.coverage)).map(([key, v]) => ({ key, value: num(v) })),
    mics: isObj(b.mics) ? readMics(micsRaw) : null,
    speaking: isObj(micsRaw.speaking) ? readSpeaking(obj(micsRaw.speaking)) : null,
    strip: stripSegments(lines),
    lineSeconds,
    uncertainCount: lines.filter((l) => l.uncertain).length,
    fadedCount: lines.filter((l) => l.faded).length,
  };
}

// ---------------------------------------------------------------- 3. playback helpers

/** The line being spoken at lesson time `t`: t <= now < e. -1 when none. Lines must be in time order. */
export function activeLineIndex(lines: { t: number; e: number }[], now: number | null): number {
  if (now === null || !lines.length) return -1;
  let lo = 0, hi = lines.length - 1, at = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].t <= now) { at = mid; lo = mid + 1; } else hi = mid - 1;
  }
  // Lines can overlap a little; walk back to the latest line that still covers `now`.
  for (let k = at; k >= 0 && k > at - 4; k--) if (lines[k].t <= now && now < Math.max(lines[k].e, lines[k].t + 0.5)) return k;
  return -1;
}

/** The longest seek position a link may carry: a school day (a lesson is never longer). */
const SEEK_MAX_S = 86_400;

/**
 * `?t=` of the lesson workspace: a moment of the lesson in seconds, so a reload or a shared link opens there.
 * Accepts whole or decimal seconds ("272", "272.5") and clock forms ("4:32", "1:02:05"). Anything else, a negative,
 * or past a day is null (the link then opens at the start, as before). Decimals are kept to a tenth.
 */
export function parseSeekParam(raw: string | null | undefined): number | null {
  const s = (raw ?? "").trim();
  if (!s) return null;
  let t: number | null = null;
  if (/^\d+(\.\d+)?$/.test(s)) t = Number(s);
  else if (/^\d{1,3}:[0-5]\d(\.\d+)?$/.test(s)) {
    const [m, sec] = s.split(":");
    t = Number(m) * 60 + Number(sec);
  } else if (/^\d{1,2}:[0-5]\d:[0-5]\d(\.\d+)?$/.test(s)) {
    const [h, m, sec] = s.split(":");
    t = Number(h) * 3600 + Number(m) * 60 + Number(sec);
  }
  if (t === null || !Number.isFinite(t) || t < 0 || t > SEEK_MAX_S) return null;
  return Math.round(t * 10) / 10;
}

/** The `?t=` value for a moment: whole seconds, never negative. */
export function seekParamOf(t: number): string {
  return String(Math.max(0, Math.floor(Number.isFinite(t) ? t : 0)));
}

/** `?group=` (a voice group to answer, "G3"), or null. */
export function groupParamOf(raw: string | null | undefined): string | null {
  return groupKey((raw ?? "").trim());
}

/**
 * Where the lesson workspace's Back link goes: the page the teacher came from, when it is one of the two lists
 * that open it (the lesson reports list with its filters, or the lesson monitor with its open report), carried
 * in the router's location state; otherwise the lesson reports list. Never another site or another page.
 */
export function backTargetOf(state: unknown): { to: string; label: string } {
  const from = obj(state).from;
  if (typeof from === "string" && /^\/teacher\/(class-reports|lesson-reports)(\?[^#\s]*)?$/.test(from) && !from.includes("//")) {
    return from.startsWith("/teacher/lesson-reports")
      ? { to: from, label: "Back to the lesson monitor" }
      : { to: from, label: "All lesson reports" };
  }
  return { to: "/teacher/class-reports", label: "All lesson reports" };
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * A lesson's date as people read it, "29 Nov 2026", from the stored "2026-11-29" (Aurelia C2, R5 Minor 17: the same
 * form as Admin > Voices). Read as a calendar date, never through a time zone. Anything else is returned unchanged.
 * Search keeps matching the stored form (lessonMatches).
 */
export function lessonDay(iso: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? "");
  if (!m) return iso ?? "";
  const month = Number(m[2]);
  if (month < 1 || month > 12) return iso ?? "";
  return `${Number(m[3])} ${MONTHS[month - 1]} ${m[1]}`;
}

/** Case and Vietnamese marks folded, for the lesson list's search. */
export function foldText(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();
}

/**
 * The lesson list's search: every word of the query is in the class name or the date, as stored (YYYY-MM-DD) or as
 * shown ("29 Nov 2026", C2).
 */
export function lessonMatches(row: { className: string; date: string }, query: string): boolean {
  const words = foldText(query).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = foldText(`${row.className} ${row.date} ${lessonDay(row.date)}`);
  return words.every((w) => hay.includes(w));
}

export interface RoomChunk { storage_path: string; t_start_ms: number; t_end_ms: number }

/** Where lesson time `t` falls in the room chunks: the chunk's index and seconds into it. null when not kept. */
export function chunkIndexAt(chunks: RoomChunk[], offsetS: number, t: number): { index: number; at: number } | null {
  const ms = Math.round((offsetS + t) * 1000);
  const index = chunks.findIndex((c) => c.t_start_ms <= ms && ms < c.t_end_ms);
  return index < 0 ? null : { index, at: (ms - chunks[index].t_start_ms) / 1000 };
}

/** Lesson time from a position inside chunk `index`. */
export function lessonTimeOf(chunks: RoomChunk[], offsetS: number, index: number, atS: number): number {
  const c = chunks[index];
  return c ? c.t_start_ms / 1000 + atS - offsetS : 0;
}

/** The player's status, as useLessonAudio keeps it. */
export type PlayerStatus = "idle" | "loading" | "playing" | "paused" | "error";

/** The `<audio>` element's events the player listens to, wherever the element is mounted. */
export type MediaEventName = "ended" | "pause" | "playing" | "waiting" | "stalled" | "error";
export const MEDIA_EVENTS: MediaEventName[] = ["ended", "pause", "playing", "waiting", "stalled", "error"];

export interface MediaFacts {
  /** The element's own `paused`, `ended` and `readyState` when the event arrived. */
  paused: boolean;
  ended: boolean;
  readyState: number;
  /** Another part of the recording follows the one loaded. */
  hasNext: boolean;
  /** The player itself is swapping parts (it paused the element to download the next one). */
  switching: boolean;
}

export interface MediaReaction {
  /** The status to show now, or null to keep it. */
  status: PlayerStatus | null;
  /** The frame loop that follows `currentTime`: start it, stop it, or leave it. */
  loop: "start" | "stop" | null;
  /** Load the next part from its start and keep playing. */
  next: boolean;
  /** Say that the recording could not be played. */
  failed: boolean;
}

const KEEP: MediaReaction = { status: null, loop: null, next: false, failed: false };

/**
 * What the player does when its `<audio>` element reports an event (Aurelia C2, R5 Major 1). The status follows the
 * ELEMENT, not the button last pressed: a pause the player did not ask for (a headset, the phone's lock screen, the
 * operating system) shows Play; a part that ends carries on into the next part; buffering shows as loading; an
 * error mid-play says so. The player's own pauses (Pause, a seek to another part, the end of a voice's span) have
 * already set the status, so their `pause` events change nothing.
 */
export function mediaEventReaction(event: MediaEventName, status: PlayerStatus, f: MediaFacts): MediaReaction {
  switch (event) {
    case "ended":
      return f.hasNext ? { ...KEEP, loop: "stop", next: true } : { ...KEEP, status: "paused", loop: "stop" };
    case "pause":
      // At the end of a part the element fires `pause` and then `ended`: `ended` decides.
      if (f.ended || f.switching) return KEEP;
      return status === "playing" || status === "loading" ? { ...KEEP, status: "paused", loop: "stop" } : KEEP;
    case "waiting":
      return !f.paused && status === "playing" ? { ...KEEP, status: "loading" } : KEEP;
    case "stalled":
      // `stalled` fires while data is still buffered too; only an element that cannot go on is loading.
      return !f.paused && status === "playing" && f.readyState < 3 ? { ...KEEP, status: "loading" } : KEEP;
    case "playing":
      if (f.paused || f.switching) return KEEP;
      return status === "playing" ? { ...KEEP, loop: "start" } : { ...KEEP, status: "playing", loop: "start" };
    case "error":
      if (f.switching) return KEEP; // the part being loaded reports its own failure
      return status === "playing" || status === "loading" ? { status: "error", loop: "stop", next: false, failed: true } : KEEP;
    default:
      return KEEP;
  }
}

/**
 * Where Play starts (Aurelia C2, R5 Major 1): the element resumes where it stopped when it holds the part at the
 * head; otherwise the head's moment is loaded and played. After the last part has ended, Play starts the lesson
 * again from 0:00 (an ended element would otherwise replay only its own part).
 */
export function playFrom(s: {
  loaded: number; hasSrc: boolean; needsSeek: boolean; ended: boolean; hasNext: boolean;
  position: number | null; duration: number | null;
}): { resume: true } | { resume: false; at: number } {
  if (s.loaded >= 0 && s.hasSrc && !s.needsSeek && !s.ended) return { resume: true };
  if (s.ended && !s.hasNext && !s.needsSeek) return { resume: false, at: 0 };
  const at = s.position ?? 0;
  return { resume: false, at: s.duration != null && at >= s.duration ? 0 : Math.max(0, at) };
}

// ---------------------------------------------------------------- "What was recorded": a failed read is not "none"

/** The reads behind "What was recorded" (useSessionClassReport), named as that hook names them in `failed`. */
export type RecordSource =
  | "approved" | "draft" | "plan" | "monitor" | "marks" | "enrolments" | "attendance" | "points" | "sessions" | "transcripts" | "twins" | "notes";
export type RecordPart = "talk" | "children" | "transcript";

/**
 * The reads whose failure can leave each part of "What was recorded" EMPTY (the rows of "Each child" come from the
 * class list alone; attendance, points and notes only fill them in). A failed read that leaves a part incomplete
 * rather than empty is named by the alert at the top of the record.
 */
export const RECORD_PART_SOURCES: Record<RecordPart, RecordSource[]> = {
  talk: ["monitor", "marks", "transcripts", "sessions"],
  children: ["enrolments"],
  transcript: ["monitor", "transcripts", "sessions"],
};

/**
 * Each read in the words the record's alert uses. The approved report, the draft and their per-child parts are named
 * by what the record shows from them, the report's notes on each child (Aurelia C3, R6 Minor 3).
 */
export const RECORD_SOURCE_WORD: Record<RecordSource, string> = {
  approved: "the report's notes on each child",
  draft: "the report's notes on each child",
  plan: "the lesson plan",
  monitor: "the lesson monitor's report",
  marks: "who's-speaking taps",
  enrolments: "the class list",
  attendance: "attendance",
  points: "points",
  sessions: "the class's lessons that week",
  transcripts: "saved transcripts",
  twins: "the check for one recording filed under two classes",
  notes: "the report's notes on each child",
};

/**
 * Reads the record renders nothing from (Aurelia C3, R6 Minor 3): their failure is not named by its alert and does not
 * withhold "nothing came from these sources". The lesson plan is shown, and read, by the Report region's own picker.
 */
export const RECORD_UNSHOWN_SOURCES: readonly RecordSource[] = ["plan"];

/**
 * shown: the part has something. empty: every read behind it answered, and with nothing. failed: it is empty and a
 * read behind it failed ("could not be read", never "none"). unknown: it is empty and the reads do not say whether
 * they failed (a hook older than C2): said as "none was found, or this login could not read it".
 */
export type RecordPartState = "shown" | "empty" | "failed" | "unknown";

export interface RecordStates {
  parts: Record<RecordPart, RecordPartState>;
  /** The failed reads in words, in a fixed order (empty when none failed or failures are not reported). */
  failedWords: string[];
  /**
   * Every part empty: "empty" only when every read answered (then "nothing came from these sources" is true);
   * "unknown" when failures are not reported; null when a part shows something or a read failed.
   */
  allEmpty: "empty" | "unknown" | null;
}

/** "a", "a and b", "a, b and c". */
export function listWords(words: string[]): string {
  if (words.length <= 1) return words.join("");
  return `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}

const isRecordSource = (f: string): f is RecordSource => Object.prototype.hasOwnProperty.call(RECORD_SOURCE_WORD, f);

export function recordPartStates(input: { failed: readonly string[] | null; has: Record<RecordPart, boolean> }): RecordStates {
  const known = input.failed !== null;
  const failed = new Set(input.failed ?? []);
  const order = (Object.keys(RECORD_SOURCE_WORD) as RecordSource[]).filter((s) => !RECORD_UNSHOWN_SOURCES.includes(s));
  const failedWords = order.filter((s) => failed.has(s)).map((s) => RECORD_SOURCE_WORD[s]);
  // A name the hook reports that this file does not know still counts as a failed read, and may have emptied any part.
  const unknownFailure = (input.failed ?? []).some((f) => !isRecordSource(f));
  if (unknownFailure) failedWords.push("another source");
  const parts = {} as Record<RecordPart, RecordPartState>;
  for (const p of Object.keys(RECORD_PART_SOURCES) as RecordPart[]) {
    parts[p] = input.has[p] ? "shown"
      : !known ? "unknown"
        : RECORD_PART_SOURCES[p].some((s) => failed.has(s)) || unknownFailure ? "failed" : "empty";
  }
  const states = Object.values(parts);
  // "Nothing came from these sources" only when every read answered: one failed read anywhere withholds it.
  const allEmpty = states.every((s) => s === "empty") && failedWords.length === 0 ? "empty"
    : states.every((s) => s === "unknown") ? "unknown" : null;
  return { parts, failedWords: [...new Set(failedWords)], allEmpty };
}

/** Who may see per-child speaking seconds: staff (the app's role check, useAuth().role). */
export function isStaffRole(role: string | null | undefined): boolean {
  return role === "admin" || role === "teacher";
}

// ---------------------------------------------------------------- the Report region and the player (Aurelia C3)

/**
 * A stored moment (a timestamptz) as people read it in Hanoi: "29 Nov 2026, 17:42" (Aurelia C3, R6 Minor 11: the
 * approval badge used the browser's own locale beside "29 Nov 2026"). Hanoi keeps UTC+7 all year. Unreadable: "".
 */
export function hanoiDateTime(iso: string | null | undefined): string {
  if (!iso) return "";
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "";
  const d = new Date(ms + 7 * 3_600_000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}, ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

/** The workspace's regions, in their tab order (LessonWorkspace's WORKSPACE_VIEWS are the same five). */
export const WORKSPACE_REGIONS = ["report", "recording", "noticed", "speakers", "processing"] as const;
export type WorkspaceRegion = (typeof WORKSPACE_REGIONS)[number];

/**
 * The region an address opens on: `?view=` when it names one; a link that carries a moment (`?t=`) and no view
 * opens on the recording; anything else on the report. One rule for the workspace's tabs and the page's header
 * (C3: Build and Download are the Report region's actions, so they stand only there).
 */
export function workspaceRegionOf(view: string | null, t: string | null): WorkspaceRegion {
  if (view === null && parseSeekParam(t) !== null) return "recording";
  return (WORKSPACE_REGIONS as readonly string[]).includes(view ?? "") ? (view as WorkspaceRegion) : "report";
}

/** The part of the report editor where a problem before approval is fixed; `question` is 1-based. */
export interface ReportFixTarget {
  part: "lesson" | "objectives" | "children" | "quiz";
  question: number | null;
}

/**
 * Where each sentence of approvalProblems (src/lib/lessonReportApproval.ts) is fixed, so the approval bar can take the
 * teacher there (Aurelia C3, R6 Major 1). A sentence this does not know points nowhere (null); it is still listed.
 */
export function problemTarget(problem: string): ReportFixTarget | null {
  const q = /^Question (\d+)\b/.exec(problem);
  if (q) return { part: "quiz", question: Number(q[1]) };
  if (/\bobjectives\b/i.test(problem)) return { part: "objectives", question: null };
  if (/\bsummary\b/i.test(problem)) return { part: "lesson", question: null };
  if (/\bname suggestions?\b/i.test(problem)) return { part: "children", question: null };
  if (/\breview quiz\b/i.test(problem)) return { part: "quiz", question: null };
  return null;
}

/** What an approval sends, counted from buildApproval's own arguments by the page (nothing is decided here). */
export interface ApprovalCounts {
  /** Children whose part goes out (p_students). */
  children: number;
  /** Children in the draft whose part does not go out (left out, or not in the class on the day). */
  leftOut: number;
  /** Photos shared (p_photo_ids). */
  photos: number;
  /** The review quiz set as homework (p_quiz), or null. `due` is the stored date. */
  quiz: { questions: number; due: string | null } | null;
  /** A report of this lesson was approved before. */
  again: boolean;
  /**
   * Approving again would lose the corrections made to the approved version: the page holds the AI's draft (reopened, or
   * rebuilt since), not the version families see (approvalReplaces "lost"; Aurelia C7, R10 Major 2). Default false.
   */
  lostCorrections?: boolean;
  /** When the version families see now was approved, for the "lost" sentence. */
  approvedAt?: string | null;
  /**
   * The approval was made somewhere else while the page was open, in approvedMeanwhileWords' sentence (Aurelia C8, R11
   * Major 1): said first, naming who and when. Null or absent: none.
   */
  meanwhile?: string | null;
}

/**
 * Two stored moments are the same moment (Aurelia C8, R11 Major 1): the guarded approval answers its approved_at from a
 * jsonb and the page reads it from the table, so the same instant may be written two ways. Null is the same only as null.
 */
export function sameMoment(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return !a && !b;
  if (a === b) return true;
  const x = Date.parse(a), y = Date.parse(b);
  return Number.isFinite(x) && x === y;
}

/**
 * Who approved the report while the page was open, and when, in one sentence (Aurelia C8, R11 Major 1). `by` is the
 * approval's approved_by, `me` the signed-in account, `name` the approver's name when it could be read. An approver the
 * page cannot name is said as who may approve: a teacher of the class or an admin.
 */
export function approvedMeanwhileWords(i: { at: string | null; by: string | null; me: string | null; name: string | null }): string {
  const on = hanoiDateTime(i.at);
  if (i.by && i.me && i.by === i.me) {
    return `While this page was open, you approved this report on another page or device${on ? ` (${on})` : ""}.`;
  }
  const who = i.name && i.name.trim() ? i.name.trim() : "another teacher of this class or an admin";
  return `While this page was open, ${who} approved this report${on ? ` on ${on}` : ""}.`;
}

/**
 * The strip's notice of an approval made elsewhere (Aurelia C10, R13 Minor 2): who approved it, and when only where the
 * strip does not already say that time. Every stale state said the same instant twice inside one strip (its title or
 * sub-line, then the notice) and a third time in the header, which buried WHO. `said` is what the strip already says
 * (its title and sub-line); the time is left out when one of them holds it. The dialog keeps its time: there it is the
 * first fact (approvedMeanwhileWords).
 */
export function meanwhileNotice(i: { at: string | null; by: string | null; me: string | null; name: string | null; said: string[] }): string {
  const on = hanoiDateTime(i.at);
  const timeSaid = !!on && i.said.some((s) => s.includes(on));
  return approvedMeanwhileWords({ at: timeSaid ? null : i.at, by: i.by, me: i.me, name: i.name });
}

/**
 * The approval dialog's sentences (Aurelia C3, R6 Major 1): what reaches families when the teacher confirms, in the
 * counts the approval itself carries. Approving again says first that it replaces what families see, and, when the page
 * holds the AI's draft rather than the approved version, that the corrections made to that version go (C7, R10 Major 2).
 */
export function approvalSummary(c: ApprovalCounts): string[] {
  const kids = (n: number) => `${n} ${n === 1 ? "child" : "children"}`;
  const out: string[] = [];
  if (c.again && c.lostCorrections) {
    // Approved elsewhere while the page was open: who and when first (C8, R11 Major 1).
    if (c.meanwhile) {
      out.push(c.meanwhile);
      out.push("Approving replaces that version.");
    } else {
      const on = c.approvedAt ? hanoiDateTime(c.approvedAt) : "";
      out.push(`This replaces the report families see now${on ? `, approved on ${on}` : ""}.`);
    }
    // The loss in its one sentence (C9, R12 Minor 5), as the strip, the bar and Approve and share say it.
    out.push(LOSS_WORDS);
  } else if (c.again) out.push("This replaces the report families see now.");
  // One line in the dialog's measure (C9, R12 Minor 9: "...their own / child's part." wrapped short).
  out.push(FAMILY_PARTS);
  out.push(c.children > 0
    ? `Parts go out for ${kids(c.children)}${c.leftOut > 0 ? `; ${kids(c.leftOut)} ${c.leftOut === 1 ? "is" : "are"} left out` : ""}.`
    : "No child's part goes out.");
  out.push(c.photos > 0 ? `${c.photos} ${c.photos === 1 ? "photo is" : "photos are"} shared.` : "No photo is shared.");
  out.push(c.quiz
    ? `The review quiz (${c.quiz.questions} ${c.quiz.questions === 1 ? "question" : "questions"}) is set as homework${c.quiz.due ? `, due ${lessonDay(c.quiz.due)}` : ""}.`
    : "No review quiz is set.");
  return out;
}

/** What the page knows about the class list Approve needs (the lesson's read, then its enrolments with names). */
export type ClassListState = "ready" | "loading" | "failed" | "lesson_failed" | "no_lesson";

export type ReadinessKind =
  | "fix" | "refused" | "lesson_failed" | "no_lesson" | "list_failed" | "list_loading" | "approved" | "changed" | "ready" | "not_approved"
  // Whether the report was already approved is not known (its read is under way, or failed): Aurelia C7, R10 Major 2.
  | "approval_loading" | "approval_failed"
  // Step 10 (31 Dec 2026): hold report approval until the lesson's attendance register is saved (status = 'Held').
  | "register_unsaved";

export interface ReportReadiness {
  kind: ReadinessKind;
  /** "warn" is what is left to fix: an ordinary draft, never the red of a failure (Aurelia C6, R9 Minor 3). */
  tone: "danger" | "warn" | "success" | "neutral";
  /** The state in one line, said first in the Report region. */
  title: string;
  /** The same, short, for the phone's approval bar. */
  short: string;
  /**
   * The line under the AI label: what families see. It never says "Not approved" again (the title and the header say
   * it; Aurelia C6, R9 Minor 2), and a reopened approved report says the page holds the AI's draft (R9 Minor 1).
   */
  sub: string;
  /**
   * What approving does to the version families see, said where Approve is offered again (the phone bar, Approve and
   * share): that it replaces it and, when the page holds the AI's draft, that the corrections made to it are not in this
   * draft (Aurelia C7, R10 Major 2). Null when nothing is approved yet, and for a state that offers no Approve.
   */
  replaces: string | null;
}

/**
 * What an approval would do to the version families see now (Aurelia C7, R10 Major 2). "none": nothing is approved yet.
 * "kept": it was approved on this page from the draft on it, so the draft holds every correction made then. "lost": the
 * page holds the AI's draft (the approval does not write the teacher's version back), so approving again replaces the
 * approved version and the corrections made to it are not in this draft.
 */
export function approvalReplaces(i: { approvedAt: string | null; approvedHere?: boolean }): "none" | "kept" | "lost" {
  if (!i.approvedAt) return "none";
  return i.approvedHere ? "kept" : "lost";
}

/**
 * What replacing the approved version with the page's draft loses, in ONE sentence wherever it is said: the strip, the
 * phone bar, Approve and share and the dialog (Aurelia C9, R12 Minor 5: the same loss was worded four ways). "Any
 * corrections" (C8, R11 Minor 2): the page cannot know whether the approved version was corrected, only that this draft
 * does not have what was.
 */
export const LOSS_WORDS = "This draft does not have any corrections made to the approved version.";

/** What each family receives, in one line of the dialog's measure (C9, R12 Minor 9). */
export const FAMILY_PARTS = "Each family sees the class part and their child's part.";

/** The sentence for each case, where Approve is offered again: that it replaces, then (from the AI's draft) the loss. */
export const REPLACE_WORDS = {
  lost: `Approving again replaces what families see now. ${LOSS_WORDS}`,
  kept: "Approving again replaces what families see now with this version.",
} as const;

/**
 * The phone bar's replace line (C9, R12 Minor 6; C10, R13 Minor 5): one line, at every height. On a tablet the bar's
 * whole sentence repeated the strip's loss sentence on the same screen, and on a short phone it hid the strip; the
 * strip says the whole loss where the state is read, and the dialog says it before anything is sent. The bar says what
 * Approve again does, before the button (R10 Major 2), and is the same height in every viewport.
 */
export const REPLACE_SHORT = "Approving again replaces what families see";

/**
 * Could not check whether the report was approved (Aurelia C8, R11 Minor 4: one verb, "check"). C10 (R13 Minor 3): with
 * an approval on record what is in doubt is a NEWER one, so the words name the approval the page holds instead of
 * doubting, in the danger tone, the approval the header shows ("Could not check whether this report was approved"
 * beside "Approved 1 Dec 2026, 21:00"). `note` is Approve and share's line.
 */
export function uncheckedWords(approvedAt: string | null | undefined): { title: string; short: string; note: string } {
  const on = hanoiDateTime(approvedAt);
  return on
    ? {
      title: `Could not check whether it was approved again since ${on}`,
      short: "Could not check for a newer approval",
      note: `Approve waits until it can check whether it was approved again since ${on}.`,
    }
    : {
      title: "Could not check whether this report was approved",
      short: "Could not check the approval",
      note: "Approve waits until it can check whether this report was approved.",
    };
}

/**
 * Approve and share's note when the report is approved with nothing new on the page (Aurelia C8, R11 Minor 2: "edit the
 * draft above and approve it again" led into the loss the dialog then warned about). What families see, and that a change
 * starts again from the AI's draft, which lacks the corrections (the one loss sentence, C9).
 */
export function approvedNote(approvedAt: string | null): string {
  const on = hanoiDateTime(approvedAt);
  return `Families see the version approved${on ? ` on ${on}` : ""}. To change it, you start again from the AI's draft. ${LOSS_WORDS}`;
}

/**
 * The phone bar's line while there is something to fix (Aurelia C7, R10 Minor 2: "2 to fix: Accept or delete 1 name
 * suggestion" counted two ways). One problem: the problem itself; more: the count, then the first one, named as the first.
 */
export function fixBarWords(count: number, first: string | null): string {
  const lowered = first ? `${first.trim()[0]?.toLowerCase() ?? ""}${first.trim().slice(1)}`.replace(/\.$/, "") : "";
  if (count <= 0) return "Nothing to fix";
  if (count === 1) return lowered ? `To fix: ${lowered}` : "1 to fix";
  return lowered ? `${count} to fix · first: ${lowered}` : `${count} to fix`;
}

/**
 * Where a drafted report stands, said first in the Report region and in the phone's approval bar from ONE decision
 * (Aurelia C5, R8 Major 1 and Minor 2: the region's first screen said nothing about it, and after a refusal the page said
 * a green "Ready to approve" twice beside the failure). In order:
 * - approved, with nothing new on this page (the draft neither rebuilt since the approval nor edited here, no refusal):
 *   "approved", and nothing to approve (Aurelia C7, R10 Major 2: a reopened report holds the AI's draft, not the approved
 *   version, so an Approve offered there replaced the teacher's corrections with the raw draft). It comes before what is
 *   left to fix, because the AI's draft asks again for the name suggestions decided at the approval;
 * - what is left to fix; the lesson's details, once, as what Approve needs (the failure itself and its Try again are in
 *   the page header); the class list; a refused approval (never "Ready" beside it, and said only once Approve can run
 *   again);
 * - a draft rebuilt after the approval (C6, R9 Minor 1: families have seen none of it) or edited on this page since it
 *   was loaded (edits are saved nowhere until Approve): "changed", saying that approving replaces what families see and,
 *   when the page holds the AI's draft, that the corrections made to the approved version are not in it (`replaces`);
 * - ready.
 * Someone who cannot approve (a TA) is told only whether it is approved, and whether the draft was rebuilt since.
 * Whether it was already approved is a fact read like any other: while that read is under way, or after it failed, the
 * page never says "Ready" or "No family sees any of it", and offers no Approve (C7, R10 Major 2: an approval made then
 * would replace what families see without a word about it).
 */
export function reportReadiness(i: {
  problems: number;
  classList: ClassListState;
  refused: boolean;
  approvedAt: string | null;
  canEdit: boolean;
  /** The draft or the review was changed on this page since it was loaded. Default false. */
  edited?: boolean;
  /** When the draft on the page was written (its run's lesson_report_drafts.finished_at), or null / absent. */
  draftAt?: string | null;
  /** The approval was made on this page from the draft on it, so families see exactly this version. Default false. */
  approvedHere?: boolean;
  /** The read of the approval (lesson_reports): "ok" (default; `approvedAt` is the answer), "loading" or "failed". */
  approvalRead?: "ok" | "loading" | "failed";
  /**
   * The check made just before Approve (the approval read again, Aurelia C8, R11 Major 1) failed: Approve waits until it
   * can check, whatever approval the page read earlier. Default false.
   */
  checkFailed?: boolean;
  /**
   * The lesson's stored status (`"Held"`, `"Scheduled"`, `"Canceled"`), when known. When provided and not `"Held"`,
   * approval is held until the attendance register is saved (`register_unsaved`).
   */
  lessonStatus?: string | null;
}): ReportReadiness {
  const approvedOn = i.approvedAt ? hanoiDateTime(i.approvedAt) : "";
  const when = (s: string | null | undefined) => (s ? Date.parse(s) : Number.NaN);
  // Approved on this page from the draft on it: whatever the cached approval time says until it is read again, families
  // have seen this draft (code review: "Rebuilt ... approve again" beside the success toast).
  const rebuilt = !i.approvedHere && !!i.approvedAt && Number.isFinite(when(i.draftAt)) && Number.isFinite(when(i.approvedAt))
    && when(i.draftAt) > when(i.approvedAt);
  const replacing = approvalReplaces(i);
  const replaces = replacing === "none" ? null : REPLACE_WORDS[replacing];
  // "version" for what families see, "draft" for what is on this page (C8, R11 Minor 4: "this draft" twice in a line).
  const seen = approvedOn ? `Families see the version approved on ${approvedOn}` : "Families see the approved version";
  const again = i.canEdit ? "Changes here reach them only when you approve again." : "Changes reach them only when the class's teacher approves again.";
  const notYet = i.canEdit ? "No family sees any of it until you approve." : "No family sees any of it until the class's teacher approves it.";
  // Not known whether it was approved: nothing is said about what families see (C7, R10 Major 2). Nor after the check
  // before Approve failed (C8, R11 Major 1): the earlier answer may be out of date.
  const checkFailed = i.canEdit && i.checkFailed === true;
  const approvalUnknown = checkFailed || (!i.approvedAt && (i.approvalRead === "loading" || i.approvalRead === "failed"));
  const failedRead = checkFailed || i.approvalRead === "failed";
  // C8 (R11 Minor 4): said once, short, with what is safe; one verb ("check") and one retry ("Check again") everywhere.
  const unknownWords = failedRead
    ? (i.canEdit ? "Approve waits until it can check; nothing was sent." : "This page could not check what families see.")
    : (i.canEdit ? "Approve is ready once that is checked." : "What families see is being checked.");
  // While approved, whatever else the state is: what families see is the approved report, not this page.
  const sub = approvalUnknown ? unknownWords : !i.approvedAt ? notYet : `${seen}. ${again}`;
  // C10 (R13 Minor 3): with an approval on record, what could not be checked is whether it was approved AGAIN since.
  const unchecked = uncheckedWords(i.approvedAt);
  const unknownState: ReportReadiness = failedRead
    ? {
      kind: "approval_failed", tone: "danger",
      title: unchecked.title,
      short: unchecked.short, sub: unknownWords, replaces: null,
    }
    : {
      kind: "approval_loading", tone: "neutral",
      title: "Checking whether this report was already approved",
      short: "Checking the approval…", sub: unknownWords, replaces: null,
    };
  // The page holds the AI's draft (reopened, or rebuilt since): what families see, then the one loss sentence (C9, R12
  // Minor 5: the loss was worded four ways).
  const lostSub = `${seen}. ${LOSS_WORDS}`;

  const approved: ReportReadiness = {
    kind: "approved", tone: "success",
    title: approvedOn ? `Approved for families on ${approvedOn}` : "Approved for families",
    // The bar: no date (C9, R12 Minor 9: the approved phone screen said the date three times; the strip and the header
    // say it).
    short: "Approved for families",
    // Reopened, the page shows the AI's draft (the approval does not write the draft back): say so, once, and that there
    // is nothing here to approve (C7, R10 Major 2). What a change would lose is said where it would happen: Approve and
    // share's note, and the changed state's (C9, R12 Minors 5 and 9: "which has any corrections..." read as a question).
    sub: i.approvedHere
      ? `Families see this version. ${again}`
      : i.canEdit
        ? "This page shows the AI's draft, not the version families see. Nothing here needs approving."
        : `This page shows the AI's draft, not the version families see. ${again}`,
    replaces: null,
  };
  const rebuiltState: ReportReadiness = {
    kind: "changed", tone: "neutral",
    // A rebuilt draft is always the lost case (it needs !approvedHere): the title says what approving does, not "approve
    // again to share it" (C9, R12 Minor 5: the title invited the loss the bar under it warned about).
    title: i.canEdit ? "Rebuilt: approving replaces the approved report" : "Rebuilt since it was approved: not shared with families yet",
    short: "Rebuilt, not shared yet",
    sub: i.canEdit ? lostSub : `${seen}, not this draft.`,
    replaces: i.canEdit ? replaces : null,
  };
  if (!i.canEdit) {
    if (rebuilt) return rebuiltState;
    if (approvalUnknown) return unknownState;
    return i.approvedAt ? approved : { kind: "not_approved", tone: "neutral", title: "Not approved yet", short: "Not approved yet", sub, replaces: null };
  }
  // Nothing new on this page: nothing to approve, whatever the AI's draft would ask again (C7, R10 Major 2).
  if (i.approvedAt && !rebuilt && !i.edited && !i.refused) return approved;
  if (i.problems > 0) {
    return {
      kind: "fix", tone: "warn",
      title: i.problems === 1 ? "1 thing to fix before approving" : `${i.problems} things to fix before approving`,
      short: `${i.problems} to fix`,
      sub,
      replaces: null,
    };
  }
  if (i.classList === "lesson_failed") {
    // Nothing is loading: the page waits for the teacher's Try again in the header (C6, R9 Minor 2), so no hourglass.
    return { kind: "lesson_failed", tone: "neutral", title: "Approve needs the lesson's details: press Try again above", short: "Needs the lesson's details", sub, replaces: null };
  }
  if (i.classList === "no_lesson") {
    return { kind: "no_lesson", tone: "danger", title: "This lesson could not be found, so its report cannot be approved", short: "This lesson could not be found", sub, replaces: null };
  }
  if (i.classList === "failed") {
    return { kind: "list_failed", tone: "danger", title: "The class list could not be loaded, so the report cannot be approved yet", short: "The class list could not be loaded", sub, replaces: null };
  }
  if (i.classList === "loading") return { kind: "list_loading", tone: "neutral", title: "Loading the class list: Approve is ready once it has loaded", short: "Loading the class list…", sub, replaces: null };
  if (approvalUnknown) return unknownState;
  if (i.lessonStatus != null && i.lessonStatus !== "Held") {
    return {
      kind: "register_unsaved",
      tone: "warn",
      title: "Save the attendance register before approving",
      short: "Save the register first",
      sub,
      replaces: null,
    };
  }
  if (i.refused) {
    // Approving AGAIN was refused: families still see the earlier approval, so not "not approved yet". Its Try again
    // replaces what they see, as Approve again does. The bar says it was refused, with a way to why (C7, R10 Minor 2).
    return i.approvedAt
      ? {
        // C11 (R14-LI-AUTH Minor 4): the bar's short line says what happened, not "Not approved again: refused".
        kind: "refused", tone: "neutral", title: "Not approved again: the last try was refused", short: "Approving again was refused",
        // Its Try again replaces what families see: the strip says so too (C7, R10 Major 2), with the one loss sentence (C9).
        sub: replacing === "lost"
          ? `${seen}. Approving again replaces it. ${LOSS_WORDS}`
          : `${seen}. Approving again replaces it with this version.`,
        replaces,
      }
      : { kind: "refused", tone: "neutral", title: "Not approved yet: the last try was refused", short: "Not approved yet: refused", sub, replaces: null };
  }
  if (rebuilt) return rebuiltState;
  if (i.approvedAt && i.edited) {
    // C8 (R11 Minor 2): when the page holds the AI's draft, approving shares far more than "the changes": it replaces
    // the approved version. The title says so; "share the changes" stays for a version approved on this page.
    return {
      kind: "changed", tone: "neutral",
      title: replacing === "lost" ? "Changed: approving replaces the approved report" : "Changed since it was approved: approve again to share the changes",
      short: "Changes not shared yet",
      // The title says it replaces; the sub-line what families see, then the one loss sentence (C9, R12 Minor 5).
      sub: replacing === "lost"
        ? lostSub
        : `${seen}. Approving again replaces it with this version, your new changes included.`,
      replaces,
    };
  }
  if (i.approvedAt) return approved;
  return { kind: "ready", tone: "success", title: "Ready to approve", short: "Ready to approve", sub, replaces: null };
}

/**
 * What a failed call answered, for a "Details" disclosure only (Aurelia C3): its message, else its code, cut to 300
 * characters. Never the sentence a person reads first; that is the house's own wording.
 */
export function serverDetail(e: unknown): string | null {
  const o = obj(e);
  const text = str(o.message).trim() || str(o.code).trim() || (typeof e === "string" ? e.trim() : "");
  if (!text) return null;
  return text.length > 300 ? `${text.slice(0, 299)}…` : text;
}

/**
 * Why `audio.play()` was refused (Aurelia C3, R6 Minor 5). "held": the browser would not start sound without a fresh
 * tap (NotAllowedError; the part stays loaded and the next Play starts it). "aborted": the player's own pause or a new
 * part interrupted it (nothing to say). "failed": anything else, said as a recording that could not be played.
 */
export function playRejection(e: unknown): "held" | "aborted" | "failed" {
  const name = str(obj(e).name);
  if (name === "NotAllowedError") return "held";
  if (name === "AbortError") return "aborted";
  return "failed";
}

// ---------------------------------------------------------------- 4. per-child speaking time, unranked

export interface ChildSpeakingRow {
  childId: string;
  name: string;
  seconds: number;
  /** Seconds as a share of the LESSON's length (one scale for every child), or null when the length is unknown. */
  ofLesson: number | null;
}

/**
 * Per-child seconds in the register's order (by name), never by seconds. The only scale is the lesson's
 * length, the same for every child, so no child is ever "the full bar".
 */
export function childSpeakingRows(
  s: { childrenS: { childId: string; seconds: number }[] } | null,
  nameOf: (id: string) => string,
  lessonS: number | null,
): ChildSpeakingRow[] {
  if (!s) return [];
  const len = lessonS != null && lessonS > 0 ? lessonS : null;
  return s.childrenS
    .map((c) => ({ childId: c.childId, name: nameOf(c.childId), seconds: c.seconds, ofLesson: len ? Math.min(1, Math.max(0, c.seconds / len)) : null }))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }) || a.childId.localeCompare(b.childId));
}

/** One line for a collapsed panel's header: how many children, in all, and what is unattributed. */
export function childSpeakingSummary(s: { childrenS: { seconds: number }[]; unknownS: number | null; byMic: { seconds: number }[] } | null): string {
  if (!s) return "No per-child seconds in this report";
  const total = s.childrenS.reduce((n, c) => n + c.seconds, 0);
  const un = s.unknownS ?? s.byMic.reduce((n, b) => n + b.seconds, 0);
  const n = s.childrenS.length;
  const kids = n ? `${n} child${n === 1 ? "" : "ren"} matched by voice, ${clock(total)} in all` : "No child matched by voice";
  return `${kids}; ${clock(un)} not attributed`;
}

/** Minutes and seconds, "m:ss" (tabular in the view). */
export function clock(s: number): string {
  const n = Math.max(0, Math.round(s));
  return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`;
}

// ---------------------------------------------------------------- 5. microphone alignment, in words

/** align.py's rejection codes, in words. An unknown code reads "another reason" with the code kept aside. */
const ALIGN_REASON: Record<string, string> = {
  track_too_short: "the mic's recording was too short",
  no_first_guess: "no starting point could be found to line it up",
  too_few_shared_windows: "too few moments were heard on both this mic and the room",
  too_few_windows: "too few moments were heard on both this mic and the room",
  no_line: "the moments heard on both did not line up",
  windows_disagree: "the moments heard on both disagreed about the timing",
  residual_too_large: "after lining it up, the timing was still too far off",
  drift_implausible: "its clock seemed to run at an impossible speed",
  claps_off_the_line: "the claps did not match the rest of the timing",
  // multimic.py's own codes, stored with the mic after them ("not_uploaded_mic3"); read without it
  not_uploaded: "its files were never added to this lesson, though the mic board seats a child at it",
  import_unfinished: "its upload started but never finished",
  missing_track: "none of its audio is on the server",
  seq_gap: "some of its parts are missing on the server",
  unconfirmed: "some of its parts were never checked by the server",
  all_deleted: "every file on it was deleted",
};

export function alignReasonWord(code: string | null | undefined): string {
  if (!code) return "no reason was stored";
  return ALIGN_REASON[code] ?? ALIGN_REASON[code.replace(/_mic[1-8]$/, "")] ?? "another reason the report names";
}

/**
 * The one warning a teacher sees about lining up the Lark mics (5 Dec 2026). Teachers no longer clap or start the
 * transmitters at a set moment: the server lines every mic up with the room microphone by itself. So nothing is
 * said while that works, and when a mic could NOT be lined up this says which mic, why in plain words, and what to
 * check. null when every mic lined up (or the report has no mics part).
 */
export interface MicAlignmentWarning {
  title: string;
  mics: { track: string; label: string; why: string; check: string }[];
  after: string;
}

const NOT_ITS_FILES = new Set(["no_first_guess", "too_few_shared_windows", "too_few_windows", "no_line", "windows_disagree",
  "residual_too_large", "drift_implausible", "claps_off_the_line", "no_file_matches", "outside_the_lesson"]);

function alignCheck(code: string | null | undefined): string {
  if (code === "track_too_short") return "Check the transmitter was switched on, and recording, for the whole lesson.";
  if (code && NOT_ITS_FILES.has(code)) {
    return "Check its files are from this lesson and were added under the right mic number (the number sticker on the transmitter).";
  }
  return "Check the transmitter was on during the lesson and its files were added under the right mic number.";
}

export function micAlignmentWarning(m: MicsPart | null | undefined): MicAlignmentWarning | null {
  if (!m) return null;
  const fitted = new Set(m.fits.map((f) => f.track));
  const failed = [
    ...m.fits.filter((f) => f.ok === false).map((f) => ({ track: f.track, code: f.reason ?? m.rejected[f.track] ?? null })),
    ...Object.entries(m.rejected).filter(([k]) => !fitted.has(k)).map(([k, why]) => ({ track: k, code: why })),
  ].sort((a, b) => a.track.localeCompare(b.track));
  if (!failed.length) return null;
  const one = failed.length === 1;
  const label = (t: string) => { const l = micLabel(t); return l.charAt(0).toUpperCase() + l.slice(1); };
  return {
    title: one
      ? `${label(failed[0].track)} could not be lined up with the room microphone, so this report was made without it.`
      : `${failed.length} Lark mics could not be lined up with the room microphone, so this report was made without them.`,
    mics: failed.map((f) => ({ track: f.track, label: label(f.track), why: alignReasonWord(f.code), check: alignCheck(f.code) })),
    after: 'To try again: Record & transcripts > Recorded in class, press "Add Lark mics" on this lesson, add the right files, then press "Transcribe again with the mics".',
  };
}

/**
 * align.py's method, in words a teacher reads (R1 finding 13, R2 finding 10). align.py stores the first guess
 * and the refinement joined by "+" ("claps+gcc", "envelope+gcc-piecewise", "timecode+gcc").
 */
const ALIGN_METHOD_PART: Record<string, string> = {
  timecode: "the timecode",
  claps: "claps",
  clap: "claps",
  envelope: "loudness",
  gcc: "sound pattern",
  "gcc-phat": "sound pattern",
  gcc_phat: "sound pattern",
  "gcc-piecewise": "sound pattern, piece by piece",
};

export function alignMethodWord(method: string | null | undefined): string | null {
  if (!method) return null;
  const parts = method.toLowerCase().split("+").map((p) => p.trim()).filter(Boolean);
  if (!parts.length) return null;
  const words = parts.map((p) => ALIGN_METHOD_PART[p] ?? "another method the report names");
  return `matched by ${words.join(", then by ")}`;
}

/** A fit's figures for a teacher: offset to 0.1 s, drift in whole ppm, residual to 0.1 ms. */
export function fitFigures(f: Pick<MicTrackFit, "method" | "residualMs" | "driftPpm" | "offsetS" | "windows" | "inliers">): string {
  const parts: string[] = [];
  const how = alignMethodWord(f.method);
  if (how) parts.push(how);
  if (f.residualMs !== null) parts.push(`timing within ${round1(f.residualMs)} ms`);
  if (f.driftPpm !== null) parts.push(`clock drift ${Math.round(f.driftPpm)} ppm`);
  if (f.offsetS !== null) parts.push(`offset ${round1(f.offsetS)} s`);
  if (f.windows !== null) parts.push(`${f.inliers ?? "?"} of ${f.windows} moments agreed`);
  return parts.join(", ");
}

// ---------------------------------------------------------------- Lark mic import: running or stopped (2 Dec 2026)

/**
 * What the page read about an unfinished Lark import, beyond each track's import_state. Every field is optional: a reader
 * that sends none gets the step exactly as before (Aurelia continuation's condition, 2 Dec 2026).
 * - lastUpdateAt: the newest class_recording_tracks.import_updated_at among the tracks still importing (the server
 *   moves it on every part registered or confirmed, so it stands still once nobody is uploading);
 * - readAt: when the page read it (ms), so the rule stays pure and testable;
 * - partsDone / partsTotal: confirmed 4-minute parts of those tracks, and how many they need (ceil(expected_ms / 240000));
 * - audioGone: the lesson's audio is deleted, so the import can no longer be carried on (recorder__mic_target_ok).
 */
export interface LarkProgress {
  lastUpdateAt?: string | null;
  readAt?: number | null;
  partsDone?: number | null;
  partsTotal?: number | null;
  audioGone?: boolean;
}

/** An importing track whose last part reached the server longer ago than this is not being uploaded by anyone. */
export const LARK_STALL_MS = 10 * 60_000;
/** The step's word for it: an import no page is running, never "In progress". */
export const LARK_STOPPED_WORD = "Stopped";
/**
 * Said under a running import. Since 2 Dec 2026 the import belongs to the app (src/lib/larkImports), not to the
 * "Add Lark mics" page: other pages and a reload carry on; a sleeping computer or a closed browser pauses it.
 */
export const LARK_KEEP_OPEN = "Keep the app open on the computer doing the upload (any page will do): it pauses if that computer sleeps or the browser is closed, and carries on when it is back.";


/**
 * The unfinished import, as the step says it: `known` when the page read when it last moved; `stalledSince` (Hanoi words)
 * when nothing has moved for LARK_STALL_MS; `parts` ("36 of 78 parts") and `percent` only from figures the page read.
 */
export function larkProgress(p: LarkProgress): { known: boolean; stalledSince: string | null; parts: string | null; percent: number | null } {
  const last = p.lastUpdateAt ? Date.parse(p.lastUpdateAt) : NaN;
  const known = Number.isFinite(last) && typeof p.readAt === "number" && Number.isFinite(p.readAt);
  const stalledSince = known && (p.readAt as number) - last > LARK_STALL_MS ? hanoiDateTime(p.lastUpdateAt) || null : null;
  const done = p.partsDone, total = p.partsTotal;
  const figures = typeof done === "number" && typeof total === "number" && Number.isInteger(done) && Number.isInteger(total) && total > 0 && done >= 0;
  const shown = figures ? Math.min(done as number, total as number) : 0;
  return {
    known,
    stalledSince,
    parts: figures ? `${shown} of ${total} part${total === 1 ? "" : "s"}` : null,
    percent: figures ? Math.floor((100 * shown) / (total as number)) : null,
  };
}

/** How a stopped import is carried on, with the app's own labels; `hasReport`: a report was already made without it. */
export function larkCarryOn(p: LarkProgress, hasReport: boolean): string {
  if (p.audioGone) return "It cannot be carried on: the lesson's audio has been deleted.";
  const how = "The person who started it can carry on: Record & transcripts > Recorded in class, press \"Add Lark mics\" on this lesson and pick the same files again.";
  return hasReport
    ? `${how} The report was made without these mics: it is made again by itself once every transmitter is in; to start it yourself, press "Transcribe again with the mics".`
    : `${how} The report starts by itself about 10 minutes after the last transmitter is in; to start it sooner, press "Done, transcribe now".`;
}
