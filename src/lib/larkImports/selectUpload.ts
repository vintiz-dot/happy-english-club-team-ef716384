/**
 * Lark mics: select the drives, read them, upload what belongs (owner, 10 Dec 2026: "remove automatic upload. i plug
 * the drives, then select all the drives the app reads the drives finds the transmitter numbers by the json file
 * ignores the files that dont belong to that class and then uploads all valid files").
 *
 * Why: the plug-and-go upload (5 Dec 2026) started by itself from drives the page had to be shown once per drive
 * letter in Windows' folder dialog. On 10 Dec one empty file refused a whole transmitter for both lessons, a
 * transmitter at a new letter was "a drive this computer has not been shown yet", and nothing on screen said what
 * would go where before it went.
 *
 * Now nothing happens until the teacher presses a button:
 *   1. the HEC Classroom app lists the plugged-in transmitters (its own look at the drive letters) with a tick box each;
 *   2. "Read" asks the app for the ticked drives' recordings and this file decides, per recording, which lesson it
 *      belongs to BY WHEN IT WAS RECORDED, and what is left out and why (`planUpload`): the before summary;
 *   3. "Upload" hands the ready ones to the app's one upload queue (src/lib/larkImports, rclone in the app), exactly
 *      as a picked folder would be;
 *   4. the same plan, read again while the upload runs, is the after summary: sent, on the server, checked, cleared.
 *
 * Rules that make it hard to break:
 *   - a recording too small to hold any sound is skipped, and one that cannot be read is left out and NAMED; neither
 *     stops the transmitter's other recordings (10 Dec 2026, transmitter 3);
 *   - a recording goes to exactly one lesson: the one it overlaps most among those it was recorded during (two
 *     lessons back to back on one transmitter, 7 Dec 2026); recorded during no lesson, it is left out and named;
 *   - the transmitter's number comes only from its number file, never from its drive letter, so a letter that
 *     changes between two plug-ins changes nothing;
 *   - what the server already holds is said, not sent again; a mic the server failed on is sent again;
 *   - a recording is deleted from a transmitter only when a track the server CHECKED COMPLETE lists it by name, size
 *     and time (`clear`).
 *
 * Pure: no browser, no server (scripts/pgtest/lark-select-upload.test.mjs). The panel is
 * src/components/recorder/LarkDrivesUpload.tsx.
 */
import { checkLength, layoutTransmitter, type LarkFile, type TransmitterLayout, type WavInfo } from "../recorder/larkImport";
import { clearSig, fileSig, fileSpanMs, holdsNoSound, lessonWindow, recordedInLesson } from "./drives";
import { cutAfterLesson, cutNote, lessonCutAt } from "./lessonCut";

// ---- what goes in ----

/** One recording as the app listed it, with its header once the page has read it. */
export interface ReadFile {
  /** Where it lies under the drive: "REC/20261210_1736_0066_32Float_5T79.wav". */
  rel: string;
  name: string;
  bytes: number;
  lastModified: number;
  info?: WavInfo;
  /** Why its header could not be read (LarkFileError's code and words). */
  error?: { code?: string | null; message: string };
}

export interface ReadDrive {
  /** "E:\\": for the teacher and for asking the app; never the transmitter's identity. */
  root: string;
  tag: { id: string; transmitter: number } | null;
  files: ReadFile[];
}

export interface PlanLesson {
  /** The recording's id. */
  id: string;
  /** "Venus, 2026-12-10". */
  label: string;
  scheduled_start: string | null;
  scheduled_end: string | null;
  started_at?: string | null;
  ended_at?: string | null;
  /** False while the lesson is still being recorded or its recording is still being sent: its mics wait. */
  ready: boolean;
}

/** What the server holds of one lesson's mics. */
export interface ServerMics {
  /** Mic number -> the clearSigs of a track the server checked complete. */
  complete: Map<number, Set<string>>;
  /** Mic number -> the whole-file upload's row (lark_raw_uploads): its state, error, and its files' fileSigs. */
  raw: Map<number, { state: string; error: string | null; sigs: Set<string> }>;
}

export interface PlanInput {
  drives: ReadDrive[];
  lessons: PlanLesson[];
  server: Map<string, ServerMics>;
  /** Lesson -> the mics the upload running on this laptop is sending now. */
  inFlight: Map<string, Set<number>>;
  /** Lesson -> the mics of an upload on this laptop that is not running now: in line behind another lesson, or stopped. */
  queued?: Map<string, Set<number>>;
  /** fileSigs the server holds for a lesson that is NOT one of `lessons`. */
  sentElsewhere: Set<string>;
  /** clearSigs a track of a lesson that is NOT one of `lessons` lists, checked complete. */
  checkedElsewhere: Set<string>;
}

// ---- which lessons (the rule of the old autopilot.ts, 5 Dec 2026, kept) ----
//
// The Lark mics card offers only lessons recorded ON THIS LAPTOP (src/lib/desktop.ts `recordedHere`): an admin signed
// in here can read every room's lessons, and a transmitter must never go to another room's. A lesson chosen by hand
// in Recorded in class > Add Lark mics is the other way in.

/** A lesson row as the card reads it from class_recordings. */
export interface LessonRow {
  id: string;
  status: string;
  audio_deleted_at: string | null;
  scheduled_start: string | null;
  scheduled_end: string | null;
  started_at?: string | null;
  ended_at?: string | null;
  label: string;
}

/** How far back a lesson may have ended and still be offered: the same evening, or the next morning. */
export const LOOK_BACK_MS = 36 * 3600_000;

/**
 * May this lesson take its mics now?
 *   - its recording is saved (complete), or was stopped late and kept (abandoned: the server decides): yes;
 *   - the lesson is over but its recording is still being recorded out or sent (the recorder runs 10 minutes past the
 *     end, then sends what is left): yes when the server waits for the recording itself (`early`, migration
 *     20261211010000), so the teacher can upload and leave (owner, 10 Dec 2026: "uploading is more important than
 *     transcribing"); otherwise not yet;
 *   - the lesson is still going on: never. A transmitter plugged in between two lessons must not give the lesson
 *     under way a mic made of its first minutes, which would keep its real recordings out later.
 */
export function lessonReady(r: Pick<LessonRow, "status" | "scheduled_end">, nowMs: number, early: boolean): { ready: boolean; why: string | null } {
  if (r.status === "complete" || r.status === "abandoned") return { ready: true, why: null };
  const end = r.scheduled_end ? Date.parse(r.scheduled_end) : NaN;
  if (!Number.isFinite(end) || nowMs < end) return { ready: false, why: "the lesson is still going on" };
  if (early && (r.status === "recording" || r.status === "uploading")) return { ready: true, why: null };
  return { ready: false, why: r.status === "recording" ? "the lesson is still being recorded" : "the recording's last pieces are still being sent" };
}

/**
 * EVERY lesson recorded here that has begun and ended within the last 36 hours (or is going on), newest first, with
 * whether it may take mics now. Venus and Mars, 7 Dec 2026: two lessons back to back on the same transmitters; each
 * recording goes to the lesson it was recorded in (`lessonOf`).
 */
export function pickLessons(rows: LessonRow[], recordedHere: { id: string }[], nowMs: number, early: boolean): (PlanLesson & { why: string | null })[] {
  const here = new Set(recordedHere.map((r) => r.id));
  return rows
    .filter((r) => here.has(r.id) && r.scheduled_start && r.scheduled_end && !r.audio_deleted_at)
    .filter((r) => r.status === "recording" || r.status === "uploading" || r.status === "complete" || r.status === "abandoned")
    .filter((r) => Date.parse(r.scheduled_start!) <= nowMs && Date.parse(r.scheduled_end!) >= nowMs - LOOK_BACK_MS)
    .sort((a, b) => Date.parse(b.scheduled_start!) - Date.parse(a.scheduled_start!))
    .map((r) => ({
      id: r.id, label: r.label, scheduled_start: r.scheduled_start, scheduled_end: r.scheduled_end,
      started_at: r.started_at ?? null, ended_at: r.ended_at ?? null, ...lessonReady(r, nowMs, early),
    }));
}

// ---- what comes out ----

export type MicStatus =
  | "ready"        // goes up when the teacher presses Upload
  | "waits"        // its lesson is still going on, or its recording is not saved yet: read again later
  | "queued"       // in this laptop's upload for the lesson, which is in line or stopped
  | "uploading"    // in the upload running now
  | "on_server"    // every file is on the server, which is making the mic track
  | "added"        // the server checked the mic track complete
  | "other_mic"    // the lesson already has a mic with this number, made from OTHER recordings
  | "old_files"    // every recording was already sent to another lesson
  | "clash"        // two plugged-in transmitters say the same number
  | "refused";     // these recordings cannot be this lesson's (`problems`)

/** A recording that goes up: plain data only (never a File: this is saved on the device with the upload). */
export interface PlanFile extends LarkFile {
  relativePath: string;
  rel: string;
  lastModified: number;
}

export interface PlanMic {
  lessonId: string;
  transmitter: number;
  root: string;
  tagId: string;
  status: MicStatus;
  files: PlanFile[];
  layout: TransmitterLayout | null;
  minutes: number;
  megabytes: number;
  /** Clock times of the first recording's start and the last one's end (ms since 1970), when known. */
  from: number | null;
  to: number | null;
  notes: string[];
  problems: string[];
}

export type LeftOutWhy = "empty" | "unreadable" | "outside" | "no_time" | "no_number" | "clash";
export interface LeftOut {
  root: string;
  transmitter: number | null;
  name: string;
  rel: string;
  bytes: number;
  why: LeftOutWhy;
  lastModified: number;
  detail: string | null;
  span: { start: number; end: number } | null;
}

export interface ClearList { root: string; transmitter: number; files: { rel: string; name: string; bytes: number; lastModified: number }[] }

/**
 * A lesson's mics that the server holds and that no ticked transmitter shows any more (its recordings were checked
 * and deleted from it, or it is not plugged in): the after summary once a transmitter is cleared.
 */
export interface HeldMics { added: number[]; onServer: number[] }

export interface UploadPlan {
  lessons: { lesson: PlanLesson; mics: PlanMic[]; held: HeldMics }[];
  leftOut: LeftOut[];
  /** Per transmitter, the recordings a checked track lists: safe to delete from it. */
  clear: ClearList[];
}

// ---- the plan ----

const win = (l: PlanLesson) => lessonWindow(l);
const lessonMs = (l: PlanLesson) => (l.scheduled_start && l.scheduled_end ? Date.parse(l.scheduled_end) - Date.parse(l.scheduled_start) : NaN);

/** How the upload names a recording: by its transmitter's NUMBER and its place on it, never by a drive letter. */
export const planPath = (transmitter: number, rel: string) => `lark-mic-${transmitter}/${rel}`;
export const planKey = (transmitter: number, f: { rel: string; bytes: number; lastModified: number }) => `${planPath(transmitter, f.rel)}|${f.bytes}|${f.lastModified}`;

/**
 * The lesson a recording belongs to: among the lessons it was recorded during (drives.ts recordedInLesson: its middle
 * inside the lesson's time, give or take 15 min), the one it overlaps most; then the nearer one. "none": recorded
 * during no lesson. "no_time": it has no usable time and more than one lesson could be its own.
 */
export function lessonOf(f: { lastModified?: number; info: { frames: number; sampleRate: number } }, lessons: PlanLesson[]): PlanLesson | "none" | "no_time" {
  const span = fileSpanMs(f);
  const timed = lessons.filter((l) => win(l));
  if (!span) return timed.length === 1 ? timed[0] : timed.length ? "no_time" : "none";
  const mid = (span.start + span.end) / 2;
  let best: PlanLesson | null = null, bestOverlap = -1, bestGap = Infinity;
  for (const l of timed) {
    const w = win(l)!;
    if (!recordedInLesson(f, w)) continue;
    const overlap = Math.max(0, Math.min(span.end, w.end) - Math.max(span.start, w.start));
    const gap = Math.abs(mid - (w.start + w.end) / 2);
    if (overlap > bestOverlap || (overlap === bestOverlap && gap < bestGap)) { best = l; bestOverlap = overlap; bestGap = gap; }
  }
  return best ?? "none";
}

export function planUpload(input: PlanInput): UploadPlan {
  const leftOut: LeftOut[] = [];
  const byLesson = new Map<string, PlanMic[]>(input.lessons.map((l) => [l.id, []]));
  const clear: ClearList[] = [];

  const numbered = input.drives.filter((d) => d.tag && d.files.length);
  const count = new Map<number, number>();
  for (const d of numbered) count.set(d.tag!.transmitter, (count.get(d.tag!.transmitter) ?? 0) + 1);

  // Everything a checked track lists, of these lessons or of any other: what may be deleted from a transmitter.
  const checked = new Set<string>(input.checkedElsewhere);
  for (const s of input.server.values()) for (const sigs of s.complete.values()) for (const x of sigs) checked.add(x);

  for (const d of input.drives) {
    const out = (f: ReadFile, why: LeftOutWhy, detail: string | null = null, span: LeftOut["span"] = null) =>
      leftOut.push({ root: d.root, transmitter: d.tag?.transmitter ?? null, name: f.name, rel: f.rel, bytes: f.bytes, lastModified: f.lastModified, why, detail, span });
    if (!d.tag) { for (const f of d.files) out(f, "no_number"); continue; }
    const tx = d.tag.transmitter;
    if ((count.get(tx) ?? 0) > 1) { for (const f of d.files) out(f, "clash"); continue; }

    const gone = d.files.filter((f) => checked.has(clearSig(f)));
    if (gone.length) clear.push({ root: d.root, transmitter: tx, files: gone.map((f) => ({ rel: f.rel, name: f.name, bytes: f.bytes, lastModified: f.lastModified })) });

    const groups = new Map<string, (ReadFile & { info: WavInfo })[]>();
    for (const f of d.files) {
      if (!f.info) {
        // A file the transmitter began and never wrote holds no recording; any other unreadable one is named.
        if (holdsNoSound(f.bytes, f.error?.code)) out(f, "empty");
        else out(f, "unreadable", f.error?.message ?? "its header could not be read");
        continue;
      }
      const l = lessonOf({ lastModified: f.lastModified, info: f.info }, input.lessons);
      if (l === "none" || l === "no_time") { out(f, l === "none" ? "outside" : "no_time", null, fileSpanMs({ lastModified: f.lastModified, info: f.info })); continue; }
      groups.set(l.id, [...(groups.get(l.id) ?? []), f as ReadFile & { info: WavInfo }]);
    }

    for (const lesson of input.lessons) {
      const mine = groups.get(lesson.id);
      if (!mine?.length) continue;
      const server = input.server.get(lesson.id);
      const all: PlanFile[] = mine.map((f) => ({
        key: planKey(tx, f), name: f.name, relativePath: planPath(tx, f.rel), rel: f.rel, bytes: f.bytes, lastModified: f.lastModified, info: f.info,
      }));
      const mic = (status: MicStatus, files: PlanFile[], layout: TransmitterLayout | null, notes: string[] = [], problems: string[] = []): PlanMic => {
        const spans = files.map((f) => fileSpanMs(f)).filter((s): s is { start: number; end: number } => !!s);
        return {
          lessonId: lesson.id, transmitter: tx, root: d.root, tagId: d.tag!.id, status, files, layout,
          minutes: Math.round((layout?.durationMs ?? files.reduce((n, f) => n + f.info.durationMs, 0)) / 60000),
          megabytes: Math.round(files.reduce((n, f) => n + (f.keepBytes ?? f.bytes), 0) / 1048576),
          from: spans.length ? Math.min(...spans.map((s) => s.start)) : null,
          to: spans.length ? Math.max(...spans.map((s) => s.end)) : null,
          notes, problems,
        };
      };
      const push = (m: PlanMic) => byLesson.get(lesson.id)!.push(m);

      // What the server already has for this lesson and number.
      const done = server?.complete.get(tx);
      if (done) { push(mic(all.some((f) => done.has(clearSig(f))) ? "added" : "other_mic", all, null)); continue; }
      if (input.inFlight.get(lesson.id)?.has(tx)) { push(mic("uploading", all, null)); continue; }
      const raw = server?.raw.get(tx);
      if (raw && (raw.state === "uploaded" || raw.state === "processing" || raw.state === "done")) {
        push(mic(all.some((f) => raw.sigs.has(fileSig(f))) ? "on_server" : "other_mic", all, null));
        continue;
      }

      // A recording the server holds for another lesson is not this lesson's (a second recording of the same class).
      const fresh = all.filter((f) => !input.sentElsewhere.has(fileSig(f)));
      if (!fresh.length) { push(mic("old_files", all, null)); continue; }

      // A transmitter left on after class: everything after the lesson's end + 15 min stays off the upload.
      const cut = cutAfterLesson(fresh, lessonCutAt(lesson.scheduled_end), win(lesson)?.start ?? null);
      const layout = layoutTransmitter(tx, cut.files);
      // The layout's own notes (how the files were joined) go with the upload, not on the screen.
      const notes: string[] = [];
      const note = cutNote(cut);
      if (note) { notes.push(note); layout.notes.push(note); }
      if (raw?.state === "failed") notes.push(`The server could not add it last time${raw.error ? ` (${raw.error})` : ""}: it is sent again`);
      const len = Number.isFinite(lessonMs(lesson)) ? checkLength(layout.durationMs, lessonMs(lesson)) : null;
      const problems = [...layout.problems, ...(len ? [len] : [])];
      if (problems.length) { push(mic("refused", cut.files as PlanFile[], layout, notes, problems)); continue; }
      const status: MicStatus = input.queued?.get(lesson.id)?.has(tx) ? "queued" : lesson.ready ? "ready" : "waits";
      push(mic(status, cut.files as PlanFile[], layout, notes));
    }
  }

  return {
    lessons: input.lessons.map((lesson) => {
      const mics = (byLesson.get(lesson.id) ?? []).sort((a, b) => a.transmitter - b.transmitter);
      const shown = new Set(mics.map((m) => m.transmitter));
      const server = input.server.get(lesson.id);
      const added = [...(server?.complete.keys() ?? [])].filter((n) => !shown.has(n)).sort((a, b) => a - b);
      const onServer = [...(server?.raw ?? [])].filter(([n, r]) => !shown.has(n) && !server!.complete.has(n) && (r.state === "uploaded" || r.state === "processing" || r.state === "done"))
        .map(([n]) => n).sort((a, b) => a - b);
      return { lesson, mics, held: { added, onServer } };
    }),
    leftOut,
    clear,
  };
}

/**
 * The mics the teacher's Upload sends now, per lesson: the ready ones, and with them the ones of that lesson's
 * upload that is in line or stopped (the queue replaces such an upload by the new one, so they must be in it again).
 */
export function readyOf(plan: UploadPlan): { lesson: PlanLesson; mics: PlanMic[] }[] {
  return plan.lessons
    .filter((x) => x.mics.some((m) => m.status === "ready"))
    .map((x) => ({ lesson: x.lesson, mics: x.mics.filter((m) => m.status === "ready" || m.status === "queued") }));
}

/** How many transmitters the button sends. */
export const readyCount = (plan: UploadPlan) => plan.lessons.reduce((n, x) => n + x.mics.filter((m) => m.status === "ready").length, 0);

// ---- the words ----

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

/** "17:46": a clock time on this computer. */
export function clock(ms: number | null, timeZone?: string): string {
  if (ms == null || !Number.isFinite(ms)) return "";
  return new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, ...(timeZone ? { timeZone } : {}) }).format(new Date(ms));
}

export type Tone = "go" | "wait" | "done" | "warn" | "stop";
export const micTone = (s: MicStatus): Tone =>
  s === "ready" ? "go" : s === "waits" || s === "queued" || s === "uploading" || s === "on_server" ? "wait" : s === "added" ? "done" : s === "old_files" || s === "other_mic" ? "warn" : "stop";

/** One line for a transmitter under its lesson, before and after the upload. */
export function micLine(m: PlanMic, timeZone?: string): string {
  const what = `${plural(m.files.length, "recording")}, ${m.minutes} min${m.from != null && m.to != null ? ` (${clock(m.from, timeZone)} to ${clock(m.to, timeZone)})` : ""}`;
  const head = `Transmitter ${m.transmitter}: ${what}`;
  switch (m.status) {
    case "ready": return `${head}. Ready to upload (${m.megabytes} MB).`;
    case "waits": return `${head}. Not yet: press Read again when this lesson is over and saved.`;
    case "queued": return `${head}. In this lesson's upload, which is waiting its turn or stopped (see the line above).`;
    case "uploading": return `${head}. Uploading now; keep it plugged in.`;
    case "on_server": return `${head}. On the server; the server is adding it to the lesson. Nothing to send.`;
    case "added": return `${head}. Added to the lesson and checked by the server.`;
    case "other_mic": return `${head}. Not sent: this lesson already has a mic ${m.transmitter} made from other recordings. If this transmitter's sticker shows another number, press "Wrong number?" on its drive.`;
    case "old_files": return `${head}. Not sent: the server already holds these recordings for another recording of this time.`;
    case "clash": return `${head}. Not sent: two plugged-in transmitters both say they are number ${m.transmitter}.`;
    case "refused": return `${head}. Not sent: ${m.problems.join("; ")}.`;
  }
}

const list = (ns: number[]) => (ns.length < 2 ? ns.join("") : `${ns.slice(0, -1).join(", ")} and ${ns[ns.length - 1]}`);

/** The lines for a lesson's mics the server holds with nothing of them left on a ticked transmitter. */
export function heldLines(h: HeldMics): string[] {
  return [
    ...(h.added.length ? [`Mic${h.added.length === 1 ? "" : "s"} ${list(h.added)}: added to the lesson and checked by the server. Nothing left to send.`] : []),
    ...(h.onServer.length ? [`Mic${h.onServer.length === 1 ? "" : "s"} ${list(h.onServer)}: on the server; the server is adding ${h.onServer.length === 1 ? "it" : "them"} to the lesson. Nothing left to send.`] : []),
  ];
}

/** The left-out recordings as a few lines, grouped by transmitter and reason. */
export function leftOutLines(leftOut: LeftOut[], timeZone?: string): string[] {
  const lines: string[] = [];
  const groups = new Map<string, LeftOut[]>();
  for (const x of leftOut) { const k = `${x.root}|${x.why}`; groups.set(k, [...(groups.get(k) ?? []), x]); }
  for (const g of groups.values()) {
    const who = g[0].transmitter ? `Transmitter ${g[0].transmitter}` : `Drive ${g[0].root}`;
    const n = g.length;
    const names = g.slice(0, 3).map((x) => x.name).join(", ") + (n > 3 ? ", ..." : "");
    switch (g[0].why) {
      case "empty": lines.push(`${who}: ${plural(n, "empty file")} skipped (${names}). The transmitter began ${n === 1 ? "it" : "them"} and recorded nothing.`); break;
      case "unreadable": lines.push(`${who}: ${plural(n, "recording")} could not be read and ${n === 1 ? "is" : "are"} left out: ${g.slice(0, 3).map((x) => `${x.name} (${x.detail})`).join("; ")}${n > 3 ? "; ..." : ""}. The other recordings still go.`); break;
      case "outside": {
        const spans = g.map((x) => x.span).filter((s): s is { start: number; end: number } => !!s);
        const when = spans.length ? `, recorded ${clock(Math.min(...spans.map((s) => s.start)), timeZone)} to ${clock(Math.max(...spans.map((s) => s.end)), timeZone)}` : "";
        lines.push(`${who}: ${plural(n, "recording")} not made during a lesson${when}: left on the transmitter, not sent.`);
        break;
      }
      case "no_time": lines.push(`${who}: ${plural(n, "recording")} carry no time, so the app cannot tell which lesson they are: add them by hand in Recorded in class > Add Lark mics.`); break;
      case "no_number": lines.push(`Drive ${g[0].root}: ${plural(n, "recording")} on a transmitter with no number yet. Choose its sticker number, then press Read again.`); break;
      case "clash": lines.push(`Drive ${g[0].root}: says it is transmitter ${g[0].transmitter}, and so does another drive. Unplug one, or press "Wrong number?" and give it its sticker's number.`); break;
    }
  }
  return lines;
}

/** The button under the summary, or null when nothing is ready. A transmitter with two lessons on it counts twice. */
export function uploadButton(plan: UploadPlan): string | null {
  const n = readyCount(plan);
  if (!n) return null;
  const lessons = plan.lessons.filter((x) => x.mics.some((m) => m.status === "ready")).length;
  return lessons > 1 ? `Upload ${plural(n, "mic")} for ${lessons} lessons` : `Upload ${plural(n, "mic")}`;
}

/** How much a press of the clearing button frees: recordings and MB. */
export function clearTotal(plan: UploadPlan): { files: number; megabytes: number } {
  const files = plan.clear.flatMap((c) => c.files);
  return { files: files.length, megabytes: Math.round(files.reduce((n, f) => n + f.bytes, 0) / 1048576) };
}

/** One sentence on what the plan says overall, for the tray and the log. */
export function planLine(plan: UploadPlan): string {
  const c = (s: MicStatus) => plan.lessons.reduce((n, x) => n + x.mics.filter((m) => m.status === s).length, 0);
  const parts = [
    c("ready") ? `${c("ready")} ready to upload` : "", c("waits") ? `${c("waits")} waiting for the lesson to be over and saved` : "",
    c("uploading") + c("queued") ? `${c("uploading") + c("queued")} uploading or in line` : "", c("on_server") ? `${c("on_server")} on the server` : "", c("added") ? `${c("added")} added and checked` : "",
    c("refused") + c("clash") + c("other_mic") + c("old_files") ? `${c("refused") + c("clash") + c("other_mic") + c("old_files")} not sent` : "",
  ].filter(Boolean);
  if (parts.length) return `Lark mics: ${parts.join(", ")}.`;
  const added = plan.lessons.reduce((n, x) => n + x.held.added.length, 0);
  const onServer = plan.lessons.reduce((n, x) => n + x.held.onServer.length, 0);
  if (added + onServer) {
    return `Lark mics: nothing left to send. The server has ${[added ? `${added} added and checked` : "", onServer ? `${onServer} being added` : ""].filter(Boolean).join(", ")}.`;
  }
  return "Lark mics: no recording on the ticked transmitters belongs to a lesson recorded on this laptop.";
}
