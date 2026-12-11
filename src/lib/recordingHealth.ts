/**
 * Recording check: was everything the voice work needs recorded in this lesson? (owner, 11 Dec 2026, the outside
 * review of the voice work: "recording health first ... never quietly accept a lesson with a missing mic file").
 *
 * One verdict per lesson, from stated rules over what the lesson monitor's report and the recording's own rows say:
 *   ready      nothing below is missing;
 *   warning    the lesson is usable, and something should be looked at before the next one;
 *   not_ready  something the naming of children depends on is missing: do not rely on this lesson's names.
 *
 * Pure: no reads, no clock. It judges only what it is given and says "could not be checked" for the rest; a check
 * that could not be made never counts as passed and never as failed. Nothing here names a child: roll-call rows are
 * counted, never listed. The engine's own figures and "Microphones" (MicHealth) stay as they are; this is the
 * verdict that panel deliberately does not give.
 *
 * The limits (minutes late, share of the lesson, ...) are in LIMITS, so a test and the screen read the same numbers.
 */
import { alignReasonWord, micLabel } from "@/lib/lessonWorkspace";
import { rollCallResults } from "@/lib/voiceRollCall";

export type HealthLevel = "ready" | "warning" | "not_ready";
/** "unknown": this check could not be made from what was read. Shown, and never counted either way. */
export type CheckLevel = HealthLevel | "unknown";

export type HealthCheckId = "whole_lesson" | "teacher_mic" | "mics_sent" | "mics_lined_up" | "mics_from_start" | "roll_call" | "voice_step";

export interface HealthCheck {
  id: HealthCheckId;
  level: CheckLevel;
  /** What is checked, as a short noun phrase: "The whole lesson". */
  title: string;
  /** What was found, in one or two full sentences. */
  found: string;
  /** What to do before the next lesson, when there is something to do. */
  todo: string | null;
}

export interface RecordingHealth {
  level: HealthLevel;
  /** One sentence for the top of the panel and for lists. */
  headline: string;
  checks: HealthCheck[];
}

export interface HealthRecording {
  scheduledStart: string | null;
  scheduledEnd: string | null;
  startedAt: string | null;
}

export interface HealthInput {
  /**
   * The lesson monitor's report body, or only the parts this reads: lesson, coverage, settings.lark.voices_skipped,
   * mics.{teacher_worn, tracks, alignment, settings.teacher_ref, enrol.roll_call}. null = no report could be read.
   */
  body: unknown;
  /** The recording's row; null when it could not be read. */
  recording: HealthRecording | null;
  /** class_recording_tracks of the recording (track, import_state); null when they could not be read. */
  tracks: { track: string; importState: string | null }[] | null;
  /** The mics a child was put at on the mic board for this lesson (lesson_mic_seats), when read. */
  seatedMics?: string[] | null;
}

export const LIMITS = {
  /** A start this many seconds after the lesson began is on time. */
  onTimeS: 120,
  /** Share of the lesson's scheduled length that was recorded: below `warn` a warning, below `bad` not ready. */
  share: { warn: 0.95, bad: 0.8 },
  /** The teacher's microphone stopped this many seconds before the room microphone. */
  teacherShortS: 300,
  /** A student mic whose first sound is this many seconds into the lesson started late. */
  micLateS: 300,
} as const;

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const ms = (iso: string | null | undefined): number | null => {
  if (!iso) return null;
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t : null;
};
const isMic = (t: string) => /^mic[1-8]$/.test(t);
const byMic = (a: string, b: string) => a.localeCompare(b);

/** "38 minutes", "1 minute", "less than a minute". */
export function minutesWord(seconds: number): string {
  const m = Math.round(Math.abs(seconds) / 60);
  return m === 0 ? "less than a minute" : m === 1 ? "1 minute" : `${m} minutes`;
}

const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/** "mic 1", "mic 1 and mic 3", "mic 1, mic 2 and mic 3". */
export function micList(tracks: string[]): string {
  const w = [...tracks].sort(byMic).map(micLabel);
  return w.length <= 1 ? w.join("") : `${w.slice(0, -1).join(", ")} and ${w[w.length - 1]}`;
}

const WORST: Record<CheckLevel, number> = { unknown: 0, ready: 0, warning: 1, not_ready: 2 };

function wholeLesson(body: Record<string, unknown>, rec: HealthRecording | null): HealthCheck {
  const title = "The whole lesson";
  const lesson = obj(body.lesson), cov = obj(body.coverage);
  const recorded = num(cov.room_until_s) ?? num(lesson.duration_s);
  const a = ms(rec?.scheduledStart), e = ms(rec?.scheduledEnd), s = ms(rec?.startedAt);
  if (recorded === null || a === null || e === null || e <= a) {
    return { id: "whole_lesson", level: "unknown", title, found: "The lesson's times or the length of its recording could not be read, so this could not be checked.", todo: null };
  }
  const planned = (e - a) / 1000;
  const share = Math.min(1, recorded / planned);
  const late = s === null ? null : (s - a) / 1000;
  const lateLine = late !== null && late > LIMITS.onTimeS ? ` The recording started ${minutesWord(late)} after the lesson began.` : "";
  const found = `The room microphone recorded ${minutesWord(recorded)} of the lesson's ${minutesWord(planned)}.${lateLine}`;
  if (share >= LIMITS.share.warn) return { id: "whole_lesson", level: "ready", title, found, todo: null };
  const todo = lateLine
    ? "Open the class recorder before the lesson begins and check that it says Recording."
    : "Check that the recorder ran until the end of the lesson and that the laptop stayed awake.";
  return { id: "whole_lesson", level: share >= LIMITS.share.bad ? "warning" : "not_ready", title, found, todo };
}

function teacherMic(body: Record<string, unknown>, tracks: HealthInput["tracks"]): HealthCheck {
  const title = "The teacher's microphone";
  const id = "teacher_mic" as const;
  const mics = obj(body.mics), cov = obj(body.coverage);
  const todo = "Before the next lesson, check that the teacher's transmitter is switched on, linked and worn.";
  const without = "Without it the teacher's voice cannot be told from the children's.";
  if (tracks !== null && !tracks.some((t) => t.track === "teacher")) {
    return { id, level: "not_ready", title, found: `The lesson has no recording from the teacher's microphone. ${without}`, todo };
  }
  if (typeof body.mics !== "object" || body.mics === null) {
    return { id, level: "unknown", title, found: "This report has no microphone part, so this could not be checked.", todo: null };
  }
  const ref = obj(obj(mics.settings).teacher_ref);
  const why = str(ref.reason);
  if (mics.teacher_worn !== true) {
    if (why === "silent") return { id, level: "not_ready", title, found: `The teacher's microphone sent no sound for most of the lesson. ${without}`, todo };
    if (why === "no_track") return { id, level: "not_ready", title, found: `The lesson has no recording from the teacher's microphone. ${without}`, todo };
    if (why === "little_speech" || why === "not_measured") return { id, level: "warning", title, found: "The teacher's microphone hardly picked up the teacher in this lesson.", todo };
    return { id, level: "warning", title, found: "The report does not say that the teacher wore the microphone.", todo };
  }
  const room = num(cov.room_until_s), teacher = num(cov.teacher_until_s);
  if (room !== null && teacher !== null && room - teacher > LIMITS.teacherShortS) {
    return { id, level: "warning", title, found: `The teacher's microphone stopped ${minutesWord(room - teacher)} before the end of the recording.`, todo: "Check the transmitter's battery before the next lesson." };
  }
  if (ref.ok !== true) {
    // A report from before 11 Dec 2026 says "worn" whenever a teacher track exists; it never checked for sound.
    return { id, level: "unknown", title, found: "The report says the teacher's microphone was worn, but it was made before the lesson server checked that the microphone carried sound, so this could not be checked.", todo: null };
  }
  return { id, level: "ready", title, found: "The teacher's microphone was worn and heard through the lesson.", todo: null };
}

interface MicFacts { sent: string[]; importing: string[]; kept: string[]; rejected: Record<string, string>; hasMicsPart: boolean; fromS: Record<string, number> }

function micFacts(body: Record<string, unknown>, tracks: HealthInput["tracks"]): MicFacts {
  const mics = obj(body.mics), al = obj(mics.alignment);
  const rows = (tracks ?? []).filter((t) => isMic(t.track));
  const kept = arr(mics.tracks).map(str).filter(isMic);
  const rejected: Record<string, string> = {};
  for (const [k, v] of Object.entries(obj(al.rejected))) if (isMic(k)) rejected[k] = str(v);
  const fromS: Record<string, number> = {};
  for (const [k, v] of Object.entries(obj(al.tracks))) {
    if (!isMic(k)) continue;
    const t = obj(v);
    if (t.ok === false && !(k in rejected)) rejected[k] = str(t.reason);
    const starts = arr(t.files).map(obj).filter((f) => f.ok === true).map((f) => num(f.room_from_s)).filter((n): n is number => n !== null);
    if (starts.length) fromS[k] = Math.min(...starts);
  }
  return {
    sent: rows.filter((t) => t.importState === "complete").map((t) => t.track).sort(byMic),
    importing: rows.filter((t) => t.importState !== "complete").map((t) => t.track).sort(byMic),
    kept: kept.filter((k) => !(k in rejected)).sort(byMic),
    rejected,
    hasMicsPart: typeof body.mics === "object" && body.mics !== null,
    fromS,
  };
}

function micsSent(f: MicFacts, tracks: HealthInput["tracks"], seated: string[] | null): HealthCheck {
  const title = "The children's microphones: files sent";
  const id = "mics_sent" as const;
  if (tracks === null) return { id, level: "unknown", title, found: "The recording's microphone tracks could not be read, so this could not be checked.", todo: null };
  const have = new Set([...f.sent, ...f.importing]);
  const missing = (seated ?? []).filter((m) => isMic(m) && !have.has(m)).sort(byMic);
  const todo = "After the lesson, plug every transmitter into the laptop, tick it in HEC Classroom and press Upload.";
  if (missing.length) {
    return { id, level: "not_ready", title, found: `${cap(micList(missing))} had a child on the mic board, but no file from ${missing.length === 1 ? "it" : "them"} was sent. ${f.sent.length ? `${cap(micList(f.sent))} ${f.sent.length === 1 ? "was" : "were"} sent.` : "No microphone was sent."}`, todo };
  }
  if (!have.size) {
    return { id, level: "not_ready", title, found: "No file from a child's microphone was sent for this lesson, so no child can be named in it.", todo };
  }
  if (f.importing.length) {
    return { id, level: "warning", title, found: `${cap(micList(f.importing))} ${f.importing.length === 1 ? "is" : "are"} still being added. ${f.sent.length ? `${cap(micList(f.sent))} ${f.sent.length === 1 ? "is" : "are"} in.` : ""}`.trim(), todo: "If this still says so an hour after the upload, open Fix it." };
  }
  const board = seated === null || seated === undefined ? " The mic board could not be read, so it is not known whether another microphone was in use." : "";
  return { id, level: "ready", title, found: `${f.sent.length} ${f.sent.length === 1 ? "microphone was" : "microphones were"} sent: ${micList(f.sent)}.${board}`, todo: null };
}

function micsLinedUp(f: MicFacts, seated: string[] | null): HealthCheck {
  const title = "The children's microphones: placed in the lesson";
  const id = "mics_lined_up" as const;
  if (!f.hasMicsPart && f.sent.length) {
    return { id, level: "not_ready", title, found: `The report was made without the children's microphones, although ${micList(f.sent)} ${f.sent.length === 1 ? "was" : "were"} sent. Nobody is named in it.`, todo: "Press Transcribe again on this lesson, so the report is made with the microphones." };
  }
  if (!f.hasMicsPart) return { id, level: "unknown", title, found: "This report has no microphone part, so this could not be checked.", todo: null };
  const out = Object.keys(f.rejected).sort(byMic);
  if (!out.length && !f.kept.length) return { id, level: "unknown", title, found: "The report used no child's microphone.", todo: null };
  if (!out.length) return { id, level: "ready", title, found: `Every microphone in the report was lined up with the room recording: ${micList(f.kept)}.`, todo: null };
  const whys = out.length === 1 ? alignReasonWord(f.rejected[out[0]]) : out.map((m) => `${micLabel(m)}: ${alignReasonWord(f.rejected[m])}`).join("; ");
  const seatedOut = out.filter((m) => (seated ?? []).includes(m));
  const none = !f.kept.length;
  const found = `${cap(micList(out))} could not be lined up with the room recording and ${out.length === 1 ? "was" : "were"} left out (${whys}).`
    + (none ? " No child's microphone was used." : seatedOut.length ? ` ${seatedOut.length === 1 ? "A child was" : "Children were"} at ${micList(seatedOut)} on the mic board.` : "");
  return { id, level: none || seatedOut.length ? "not_ready" : "warning", title, found, todo: "Check that the transmitter was switched on and recording for the whole lesson, and that its file belongs to this lesson." };
}

function micsFromStart(f: MicFacts): HealthCheck {
  const title = "The children's microphones: on from the start";
  const id = "mics_from_start" as const;
  const known = f.kept.filter((m) => m in f.fromS);
  if (!known.length) return { id, level: "unknown", title, found: "The report does not say when each microphone's sound begins, so this could not be checked.", todo: null };
  const late = known.filter((m) => f.fromS[m] > LIMITS.micLateS);
  if (!late.length) return { id, level: "ready", title, found: "Every microphone has sound from the first minutes of the lesson.", todo: null };
  const worst = Math.max(...late.map((m) => f.fromS[m]));
  const all = late.length === known.length;
  return {
    id, level: "warning", title,
    found: `${all ? "The children's microphones have" : `${cap(micList(late))} ${late.length === 1 ? "has" : "have"}`} no sound for the first ${minutesWord(worst)} of the lesson. Anything said before that, a roll call too, was heard by the room microphone only.`,
    todo: "Switch every transmitter on and press its record button before the lesson begins, and do the roll call after that.",
  };
}

function rollCall(body: Record<string, unknown>, f: MicFacts): HealthCheck {
  const title = "The voice roll call";
  const id = "roll_call" as const;
  if (!f.hasMicsPart) return { id, level: "unknown", title, found: "This report has no microphone part, so this could not be checked.", todo: null };
  const rows = rollCallResults(body);
  if (!rows.length) {
    return { id, level: "warning", title, found: "No roll call was done in this lesson, so no child's voice could be learned from it.", todo: "Do the roll call once every microphone is on. It takes about a minute per child." };
  }
  // One reason per child: of the child's parts, the one that came nearest to being used.
  const NEAREST = ["not_one_voice", "too_little_speech", "mic_unclear", "no_mic_heard", "no_audio"];
  const children = new Map<string, { used: boolean; reasons: Set<string> }>();
  for (const r of rows) {
    const c = children.get(r.childId) ?? { used: false, reasons: new Set<string>() };
    if (r.outcome === "group") c.used = true;
    else if (r.reason) c.reasons.add(r.reason);
    children.set(r.childId, c);
  }
  const all = children.size;
  const used = [...children.values()].filter((c) => c.used).length;
  const lost = [...children.values()].filter((c) => !c.used).map((c) => NEAREST.find((code) => c.reasons.has(code)) ?? "other");
  const count = (code: string) => lost.filter((x) => x === code).length;
  const noMic = count("no_mic_heard") + count("no_audio"), mixed = count("not_one_voice"), little = count("too_little_speech"), unclear = count("mic_unclear");
  const why = [
    noMic ? `${noMic} not heard on any child's microphone` : "",
    mixed ? `${mixed} with another voice in the turn` : "",
    little ? `${little} with too little speech` : "",
    unclear ? `${unclear} where no one microphone was clearly the nearest` : "",
  ].filter(Boolean).join(", ");
  const head = `${used} of ${all} ${all === 1 ? "child's turn" : "children's turns"} could be used.`;
  if (used === all) return { id, level: "ready", title, found: head, todo: null };
  return {
    id, level: used === 0 ? "not_ready" : "warning", title,
    found: `${head}${why ? ` The others: ${why}.` : ""}`,
    todo: "Each child speaks into a microphone that is switched on, one voice at a time, for the whole turn.",
  };
}

function voiceStep(body: Record<string, unknown>): HealthCheck | null {
  const skipped = obj(obj(obj(body.settings).lark).voices_skipped);
  if (!Object.keys(skipped).length) return null;
  return {
    id: "voice_step", level: "not_ready", title: "The voice step on the lesson server",
    found: "The lesson server could not finish the voice step for this lesson, so the report has no speakers and no microphone part.",
    todo: "Press Transcribe again on this lesson. If it happens twice, open Fix it.",
  };
}

const HEADLINE: Record<HealthLevel, (n: number) => string> = {
  ready: () => "Ready. Everything the voice work needs was recorded in this lesson.",
  warning: (n) => `Warning. The lesson is usable, with ${n === 1 ? "1 thing" : `${n} things`} to look at before the next one.`,
  not_ready: (n) => `Not ready. ${n === 1 ? "1 thing" : `${n} things`} the naming of children depends on ${n === 1 ? "is" : "are"} missing, so do not rely on this lesson's names.`,
};

/** The verdict and its checks; null when there is no report to judge (the lesson's steps say why not). */
export function recordingHealth(input: HealthInput): RecordingHealth | null {
  if (!input.body || typeof input.body !== "object" || Array.isArray(input.body)) return null;
  const body = input.body as Record<string, unknown>;
  const seated = input.seatedMics ?? null;
  const f = micFacts(body, input.tracks);
  const failed = voiceStep(body);
  const checks: HealthCheck[] = failed
    // With the voice step failed the report has no microphone part: the checks that read it would all say
    // "could not be checked", which hides the one thing that matters.
    ? [wholeLesson(body, input.recording), micsSent(f, input.tracks, seated), failed]
    : [wholeLesson(body, input.recording), teacherMic(body, input.tracks), micsSent(f, input.tracks, seated), micsLinedUp(f, seated), micsFromStart(f), rollCall(body, f)];
  const worst = Math.max(...checks.map((c) => WORST[c.level]));
  const unknown = checks.filter((c) => c.level === "unknown").length;
  if (worst === 0 && unknown) {
    // Nothing found wrong, but not everything could be looked at: that is not "Ready".
    return { level: "warning", headline: `Warning. Nothing was found missing, but ${unknown === 1 ? "1 check" : `${unknown} checks`} could not be made.`, checks };
  }
  const level: HealthLevel = worst === 2 ? "not_ready" : worst === 1 ? "warning" : "ready";
  const n = checks.filter((c) => c.level === level).length;
  return { level, headline: HEADLINE[level](n), checks };
}

export const LEVEL_WORD: Record<CheckLevel, string> = { ready: "Ready", warning: "Warning", not_ready: "Not ready", unknown: "Not checked" };

/**
 * The parts of a report body the check reads, as a list reads them (one JSON path each, so a list of lessons does
 * not download whole reports): body->lesson, body->coverage, body->settings->lark->voices_skipped,
 * body->mics->{teacher_worn, tracks, alignment, settings->teacher_ref, enrol->roll_call}.
 */
export interface HealthParts {
  lesson: unknown; coverage: unknown; skipped: unknown;
  worn: unknown; tracks: unknown; alignment: unknown; tref: unknown; roll: unknown;
}

/** A body with only those parts, for recordingHealth. The mics part is there only when the report had one. */
export function bodyFromParts(p: HealthParts): Record<string, unknown> {
  const hasMics = p.worn !== null && p.worn !== undefined || Array.isArray(p.tracks) || (!!p.alignment && typeof p.alignment === "object");
  return {
    lesson: p.lesson ?? {}, coverage: p.coverage ?? {},
    settings: { lark: p.skipped ? { voices_skipped: p.skipped } : {} },
    ...(hasMics ? { mics: { teacher_worn: p.worn === true, tracks: p.tracks ?? [], alignment: p.alignment ?? {}, settings: { teacher_ref: p.tref ?? {} }, enrol: { roll_call: p.roll ?? [] } } } : {}),
  };
}

/** The PostgREST select that reads them. */
export const HEALTH_PARTS_SELECT = "lesson:body->lesson, coverage:body->coverage, skipped:body->settings->lark->voices_skipped, "
  + "worn:body->mics->teacher_worn, tracks:body->mics->tracks, alignment:body->mics->alignment, tref:body->mics->settings->teacher_ref, roll:body->mics->enrol->roll_call";

/** One line over several lessons, newest first: how many were Ready, and whether the newest was. */
export function healthSummary(levels: HealthLevel[]): { level: HealthLevel | null; title: string } {
  if (!levels.length) return { level: null, title: "No lesson with a report to check yet." };
  const ready = levels.filter((l) => l === "ready").length, bad = levels.filter((l) => l === "not_ready").length;
  const n = levels.length;
  if (n === 1) return { level: levels[0], title: `The last lesson: ${LEVEL_WORD[levels[0]]}.` };
  const of = `${ready} of the last ${n} lessons ${ready === 1 ? "was" : "were"} Ready`;
  const level: HealthLevel = levels[0] === "ready" ? (bad ? "warning" : ready === n ? "ready" : "warning") : levels[0];
  return { level, title: `${of}${bad ? `, ${bad} Not ready` : ""}. The newest one: ${LEVEL_WORD[levels[0]]}.` };
}
