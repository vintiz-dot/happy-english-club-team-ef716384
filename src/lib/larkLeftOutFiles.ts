// Mic files the lesson monitor left out, worded for a teacher (30 Nov 2026).
// Pure: imports nothing. Reads the answer of rpc recorder_lark_left_out_files defensively.
// There is no child data in these rows; none is ever added here.

export interface LeftOutFile {
  track: string;
  mic: string; // "Mic 1"
  file: string;
  ok: boolean;
  reason: string | null;
  roomFromS: number | null;
  roomToS: number | null;
  forced: boolean;
  copyOf: { className: string | null; sessionDate: string | null } | null;
  decision: "use" | "delete" | null;
  decidedAt: string | null;
  deleted: boolean;
  deletedChunks: number;
  keptChunks: number;
  needsDecision: boolean;
}

export interface LeftOutRecording {
  recordingId: string;
  audioDeleted: boolean;
  reportMadeAt: string | null;
  files: LeftOutFile[];
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v : null);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

export function micName(track: string): string {
  const m = /^mic(\d)$/.exec(track);
  return m ? `Mic ${m[1]}` : track;
}

/** "2026-11-28" -> "28 Nov"; anything else -> null. */
export function dayAndMonth(d: unknown): string | null {
  const s = str(d);
  const m = s ? /^(\d{4})-(\d{2})-(\d{2})/.exec(s) : null;
  if (!m) return null;
  const mo = Number(m[2]);
  if (mo < 1 || mo > 12) return null;
  return `${Number(m[3])} ${MONTHS[mo - 1]}`;
}

export function readLeftOutFiles(raw: unknown): LeftOutRecording[] {
  if (!isObj(raw) || !Array.isArray(raw.recordings)) return [];
  const out: LeftOutRecording[] = [];
  for (const r of raw.recordings) {
    if (!isObj(r)) continue;
    const recordingId = str(r.recording_id);
    if (!recordingId || !Array.isArray(r.files)) continue;
    const files: LeftOutFile[] = [];
    for (const f of r.files) {
      if (!isObj(f)) continue;
      const track = str(f.track);
      const file = str(f.file);
      if (!track || !file) continue;
      const co = isObj(f.copy_of) ? f.copy_of : null;
      const decision = f.decision === "use" || f.decision === "delete" ? f.decision : null;
      const deletedAt = str(f.deleted_at);
      files.push({
        track, mic: micName(track), file,
        ok: f.ok === true,
        reason: str(f.reason),
        roomFromS: num(f.room_from_s), roomToS: num(f.room_to_s),
        forced: f.forced_by_teacher === true,
        copyOf: co ? { className: str(co.class_name), sessionDate: str(co.session_date) } : null,
        decision,
        decidedAt: str(f.decided_at),
        deleted: !!deletedAt || f.reason === "deleted_by_teacher",
        deletedChunks: num(f.deleted_chunks) ?? 0,
        keptChunks: num(f.kept_chunks) ?? 0,
        needsDecision: f.needs_decision === true,
      });
    }
    if (files.length) out.push({ recordingId, audioDeleted: r.audio_deleted === true, reportMadeAt: str(r.report_made_at), files });
  }
  return out;
}

const NO_MATCH = new Set([
  "windows_disagree", "too_few_shared_windows", "no_first_guess", "no_line", "residual_too_large",
  "drift_implausible", "claps_off_the_line", "no_file_matches", "outside_the_lesson",
]);
// Reasons where "Use it anyway" makes no sense.
const NEVER_FORCE = new Set(["outside_the_room_recording", "track_too_short", "not_in_track"]);

export function reasonText(f: LeftOutFile): string {
  if (f.deleted) return "Deleted";
  if (f.forced || (f.decision === "use" && f.ok)) return "Used, as you chose";
  const r = f.reason ?? "";
  if (r === "copy_of_another_lesson") {
    const day = f.copyOf ? dayAndMonth(f.copyOf.sessionDate) : null;
    const cls = f.copyOf?.className ?? null;
    if (cls && day) return `A copy of a file from ${cls}, ${day}`;
    if (cls) return `A copy of a file from ${cls}`;
    if (day) return `A copy of a file from another lesson, ${day}`;
    return "A copy of a file used for another lesson";
  }
  if (r === "outside_the_room_recording") {
    const before = f.roomToS != null && f.roomToS <= 0;
    return `Recorded ${before ? "before the room recording started" : "after the room recording stopped"}. Deleting it is not needed.`;
  }
  if (r === "mostly_outside_the_room_recording") {
    const before = f.roomFromS != null && f.roomFromS < 0;
    return `Mostly recorded ${before ? "before the room recording started" : "after the room recording stopped"}. Deleting it is not needed.`;
  }
  if (NO_MATCH.has(r)) return "Did not match this lesson";
  if (r === "overlaps_another_file") return "Overlaps another file on this mic";
  if (r === "track_too_short") return "Too short to use";
  if (r === "no_lined_up_file_to_follow") return "Could not be placed: no other file on this mic lined up";
  return "Left out";
}

export interface FileActions { canDelete: boolean; canUse: boolean; quietDelete: boolean; canRemake: boolean; note: string | null }

export const USE_NOTE = "It goes into the report when the report is made again.";

/** A 'use' decided after the report was saved: the report does not have the file yet. */
export function usedAfterReport(f: LeftOutFile, reportMadeAt: string | null | undefined): boolean {
  if (f.decision !== "use" || !f.decidedAt) return false;
  const d = Date.parse(f.decidedAt), r = reportMadeAt ? Date.parse(reportMadeAt) : NaN;
  return Number.isFinite(d) && (!Number.isFinite(r) || d > r);
}

export function actionsFor(f: LeftOutFile, audioDeleted: boolean, reportMadeAt?: string | null): FileActions {
  if (f.deleted || audioDeleted) return { canDelete: false, canUse: false, quietDelete: false, canRemake: false, note: null };
  const r = f.reason ?? "";
  const alreadyUse = f.decision === "use";
  const canUse = !f.ok && !f.forced && !alreadyUse && !NEVER_FORCE.has(r);
  const quietDelete = r === "outside_the_room_recording" || r === "mostly_outside_the_room_recording";
  const canRemake = usedAfterReport(f, reportMadeAt);
  return { canDelete: true, canUse, quietDelete, canRemake, note: alreadyUse && (canRemake || reportMadeAt === undefined) ? USE_NOTE : null };
}

/** What lesson_monitor_start_now answered to "Make the report again", in words. */
export function remakeText(j: unknown): { text: string; bad: boolean } {
  const o = isObj(j) ? j : null;
  if (o && o.ok === true) return { text: "The old report is deleted. The new one, with this file, starts within a few minutes.", bad: false };
  switch (o ? o.reason : null) {
    case "running": return { text: "The lesson is being transcribed right now. Try again when that is done.", bad: true };
    case "audio_gone": return { text: "The lesson's audio has already been deleted, so the report cannot be made again.", bad: true };
    case "class_off": return { text: "The lesson monitor is switched off for this class, so the report was kept.", bad: true };
    case "not_readable": case "refused": case "not_a_lesson":
      return { text: "The lesson monitor will not make a report for this recording, so the report was kept.", bad: true };
    case "not_allowed": return { text: "Only the lesson's teacher or an admin can do this.", bad: true };
    default: return { text: "Could not do that; try again in a minute.", bad: true };
  }
}

export function deleteResultText(deletedChunks: unknown, keptChunks: unknown): string {
  const n = typeof deletedChunks === "number" ? deletedChunks : 0;
  const k = Array.isArray(keptChunks) ? keptChunks.length : typeof keptChunks === "number" ? keptChunks : 0;
  const pieces = `${n} piece${n === 1 ? "" : "s"} removed`;
  const kept = k > 0 ? `; ${k} shared piece${k === 1 ? "" : "s"} kept` : "";
  return `Deleted. ${pieces}${kept}.`;
}

export function errorText(status: number | null | undefined, code?: string | null): string {
  if (status === 403 || code === "not_allowed") return "Only the lesson's teacher or an admin can do this.";
  if (status === 409 || code === "already_deleted" || code === "audio_already_deleted") {
    return code === "audio_already_deleted" ? "The lesson's audio has already been deleted." : "That file is already deleted.";
  }
  return "Could not do that; try again.";
}
