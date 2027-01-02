/**
 * Admin > Fix it: what went wrong with each recent lesson, in words, and the one button that fixes it
 * (owner, 8 Dec 2026: "i need every fix available through the app. a failed upload needs a reason and a
 * solution on the app").
 *
 * Pure and imports nothing (scripts/pgtest/fix-it-lessons.test.mjs). The page reads, as the admin, the recordings
 * of the last 14 days, lesson_monitor_recording_states, lesson_monitor_runs, the mic tracks and lark_raw_uploads,
 * and hands them here. Every rule below names only what those reads show: the server cannot see inside a file
 * being uploaded, so a slow upload is never called stopped until STALL_MS has passed.
 *
 * The buttons (`IssueAction`) map to server functions that re-check everything themselves:
 *   start_now     lesson_monitor_start_now(rec, false)  - ends the Lark hold, or starts a lesson the server missed
 *   remake        lesson_monitor_start_now(rec, true)   - deletes the old report and makes it again with every mic
 *   retry_run     lesson_monitor_start_now(rec, false)  - a failed run goes back in the queue
 *   consent       ops_consent_gaps + lesson_monitor_record_child_consent('granted') per child the admin ticks,
 *                 then ops_retry_refused (20261208140000)
 *   retry_refused ops_retry_refused(rec)                - a refusal whose cause is now fixed goes back in the queue
 * and for one Lark mic's whole-file upload (20261208150000):
 *   lark_tidy     ops_lark_tidy(upload)  - the mic's track is complete: close the row; the page deletes its files
 *   lark_resend   ops_lark_resend(upload) - files counted as sent are missing: the laptop sends the row again
 *   lark_retry    ops_lark_retry(upload)  - the server refused the mic for a reason that is fixed: back in its queue
 *   lark_hand_to_server ops_lark_hand_to_server(upload) (20261208160000) - the laptop began the mic in parts under
 *                 its own account, so the server was refused ("Someone else is adding"): the track goes to the
 *                 account the server checked in with, which carries on from the parts already there
 * None of them deletes audio, a mic track or a report, or touches a transmitter.
 */

export interface HealthRecording {
  id: string;
  className: string;
  /** YYYY-MM-DD, the lesson's date in Hanoi. */
  sessionDate: string;
  status: string;
  abandonReason: string | null;
  scheduledEnd: string | null;
  endedAt: string | null;
  completedAt: string | null;
  audioDeletedAt: string | null;
  deletionRequestedAt: string | null;
}

/** lesson_monitor_recording_states for one recording. */
export interface HealthMonitor {
  holdUntil: string | null;
  running: boolean;
  hasReport: boolean;
  reportMicTracks: number;
  micTracks: number;
  importing: boolean;
  monitorOn: boolean;
}

export interface HealthRun { outcome: string; reason: string | null; at: string | null }
export interface HealthTrack { track: string; importState: string | null; importUpdatedAt: string | null }
export interface HealthRaw {
  id: string;
  transmitter: number;
  state: string;
  error: string | null;
  updatedAt: string | null;
  /** Of the row's files, how many the files Worker still records (file_objects, bucket lark-raw), and their bytes. */
  filesKept?: number;
  bytesKept?: number;
}

export interface HealthInput {
  recordings: HealthRecording[];
  monitor: Record<string, HealthMonitor | undefined>;
  runs: Record<string, HealthRun | undefined>;
  tracks: Record<string, HealthTrack[] | undefined>;
  raws: Record<string, HealthRaw[] | undefined>;
  /** Epoch ms. */
  now: number;
}

/** act: fix it now; wait: the laptop or the server carries on; tidy: nothing wrong, files to clear away; info: told only. */
export type IssueLevel = "act" | "wait" | "tidy" | "info";
export type IssueActionKind = "start_now" | "remake" | "retry_run" | "consent" | "retry_refused" | "lark_tidy" | "lark_resend" | "lark_retry" | "lark_hand_to_server";
export interface IssueAction {
  kind: IssueActionKind;
  label: string;
  /** lark_*: the lark_raw_uploads row. */
  uploadId?: string;
}

export interface Issue {
  /** Stable per lesson and problem, for React keys and the page's "done" notes. */
  key: string;
  recordingId: string;
  /** "Venus, 7 Dec". */
  lesson: string;
  level: IssueLevel;
  title: string;
  why: string;
  fix: string;
  action: IssueAction | null;
  /** The Lark transmitter (1-4) when the problem is one mic's. */
  mic?: number;
}

/** A lesson that is fine but busy: shown so nobody presses a button on it. */
export interface Working { recordingId: string; lesson: string; text: string }

export interface LessonHealth { issues: Issue[]; working: Working[] }

/** A whole-file upload with no news for this long may have stopped (the server sees files, not bytes). */
export const STALL_MS = 2 * 3600_000;
/** The server picks a lesson up within minutes; one waiting longer than this is said. */
export const SERVER_SLOW_MS = 60 * 60_000;
/** A lesson put back in the queue waits behind others (one at a time, 1-2 h each); said after this. */
export const QUEUE_SLOW_MS = 3 * 3600_000;
/** A recording still sending its pieces this long after the lesson is said. */
export const UPLOAD_SLOW_MS = 30 * 60_000;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const HANOI_MS = 7 * 3600_000;

/** "7 Dec" from YYYY-MM-DD; the input itself when unreadable. */
export function dayLabel(ymd: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd ?? "");
  return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1] ?? ""}`.trim() : String(ymd ?? "");
}

/** A moment as Hanoi's clock reads it: "23:31" today, "7 Dec 23:31" on another day; "" when unreadable. */
export function hanoiWhen(iso: string | null | undefined, now: number): string {
  const t = iso ? Date.parse(iso) : NaN;
  if (!Number.isFinite(t)) return "";
  const d = new Date(t + HANOI_MS), today = new Date(now + HANOI_MS);
  const hm = d.toISOString().slice(11, 16);
  return d.toISOString().slice(0, 10) === today.toISOString().slice(0, 10) ? hm : `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${hm}`;
}

/** "52 min", "3 h", "2 days". */
export function span(ms: number): string {
  const m = Math.max(0, Math.round(ms / 60_000));
  if (m < 90) return `${m} min`;
  const h = Math.round(m / 60);
  return h < 36 ? `${h} h` : `${Math.round(h / 24)} days`;
}

const age = (iso: string | null | undefined, now: number) => {
  const t = iso ? Date.parse(iso) : NaN;
  return Number.isFinite(t) ? now - t : null;
};

/** Why the lesson monitor refused a lesson, and what fixes it. `retry` = ops_retry_refused can put it back. */
export const REFUSALS: Record<string, { title: string; why: string; fix: string; retry: boolean; consent?: boolean; level: IssueLevel }> = {
  consent_missing: {
    title: "Report refused: a child has no recording consent",
    why: "The lesson monitor refuses the whole lesson when any child in it has no consent on record. Children who joined after the class was switched on have none.",
    fix: "Tick the children whose parents agreed and record it. The report is then made again.",
    retry: true, consent: true, level: "act",
  },
  other_teacher: {
    title: "Report refused: another teacher taught this lesson",
    why: "The lesson monitor only makes reports for lessons taught by the class's pilot teacher.",
    fix: "If the Schedule names the wrong teacher, correct it there, then press Try again.",
    retry: true, level: "act",
  },
  no_teacher: {
    title: "Report refused: the lesson has no teacher on record",
    why: "A report is sent to the lesson's teacher, and this lesson has none on the Schedule or the class.",
    fix: "Set the teacher on the Schedule, then press Try again.",
    retry: true, level: "act",
  },
  room_track_incomplete: {
    title: "Report refused: the room microphone's recording is incomplete",
    why: "The lesson monitor needs the whole room track to make a report.",
    fix: "This lesson cannot be made again. Check the room microphone before the next lesson.",
    retry: false, level: "info",
  },
  audio_gone: {
    title: "No report: the audio was deleted first",
    why: "The lesson's audio was deleted before the lesson monitor made its report.",
    fix: "Nothing can be recovered for this lesson.",
    retry: false, level: "info",
  },
};

/** Codes of a failed run that need more than the code itself (nightly.py _say_why_no_report). */
const FAILED_WHY: Record<string, string> = {
  stopped_before_saving: "The report was made, but at the last check the server could not confirm that the class is switched on and every child has consent, so nothing was kept.",
  report_refused: "The report was made, but the app refused to save it. A consent or the class's switch may have changed while it was being made.",
};

export type RawErrorKind = "someone_else" | "missing_file" | "consent" | "recording_off" | "wrong_files" | "partial" | "other";

/** What a whole-file upload's error means, what to do, and which button fits. Unknown errors are shown as they are. */
export function rawErrorWords(error: string | null | undefined): { kind: RawErrorKind; why: string; fix: string } {
  const e = String(error ?? "");
  if (/someone else is (adding|sending) transmitter/i.test(e)) return {
    kind: "someone_else",
    why: "The laptop had started this mic in 4-minute parts under its own account, so the server, making it from the whole files, was refused.",
    fix: "Press the button: the mic goes to the lesson server, which carries on from the parts the laptop already sent. (Since 8 Dec the laptop app no longer starts a mic both ways.)",
  };
  if (/no such file|HTTP 404/i.test(e)) return {
    kind: "missing_file",
    why: "A file counted as sent never arrived in storage, so the server cannot read it.",
    fix: "Press the button, then plug the transmitter into the classroom laptop with HEC Classroom open. It sends the missing files again and skips the ones already there.",
  };
  if (/not all on the server/i.test(e)) return {
    kind: "partial",
    why: "Some of the transmitter's files had not finished uploading.",
    fix: "Press the button, then plug the transmitter into the classroom laptop with HEC Classroom open. It sends the rest.",
  };
  if (/^\s*stopped\s*$/i.test(e)) return {
    kind: "other",
    why: "The lesson server could not finish this mic within a day: it was stopped, or its file store or database did not answer.",
    fix: "Press Try again. If it happens again, check the lesson server at the top of this page.",
  };
  if (/switched off/i.test(e)) return {
    kind: "recording_off",
    why: "Recording was switched off for this class when the server tried (a child without consent joined, or the consent wording changed).",
    fix: "Record the consent and switch recording back on under Record & transcripts, then press Try again.",
  };
  if (/recording consent/i.test(e)) return {
    kind: "consent",
    why: "A child in this lesson had no recording consent on record, so the server refused the mic.",
    fix: "Record the child's consent under Record & transcripts, then press Try again.",
  };
  if (/not this lesson|not the whole lesson/i.test(e)) return {
    kind: "wrong_files",
    why: "The transmitter's files do not match this lesson's length, so they are probably from another lesson.",
    fix: "Check which lesson the transmitter recorded. Nothing on this page can fix this one.",
  };
  return {
    kind: "other",
    why: e ? `The server stopped with: "${e.slice(0, 200)}".` : "The server stopped without a reason.",
    fix: "Press Try again to put it back in the server's queue. If it fails the same way, press nothing more and ask for help.",
  };
}

/** "1.4 GB", "350 MB". */
export function sizeWords(bytes: number): string {
  const b = Math.max(0, Number(bytes) || 0);
  return b >= 1e9 ? `${(b / 1e9).toFixed(1)} GB` : `${b > 0 ? Math.max(1, Math.round(b / 1e6)) : 0} MB`;
}

/** A hold's length (lesson_monitor__hold_until: set_at + 6 h), and how long a held lesson is only "waiting". */
const HOLD_MS = 6 * 3600_000;
const HOLD_QUIET_MS = 2 * 3600_000;
const LEVEL_ORDER: Record<IssueLevel, number> = { act: 0, wait: 1, tidy: 2, info: 3 };

/** Every problem of the given lessons, worst first, newest lesson first within a level. */
export function lessonHealth(input: HealthInput): LessonHealth {
  const { now } = input;
  const issues: Issue[] = [];
  const working: Working[] = [];
  const recs = [...input.recordings].sort((a, b) => (a.sessionDate < b.sessionDate ? 1 : a.sessionDate > b.sessionDate ? -1 : 0));

  for (const r of recs) {
    if (["armed", "recording"].includes(r.status)) continue;
    const lesson = `${r.className || "A class"}, ${dayLabel(r.sessionDate)}`;
    const add = (key: string, i: Omit<Issue, "key" | "recordingId" | "lesson">) => issues.push({ key: `${r.id}:${key}`, recordingId: r.id, lesson, ...i });
    const m = input.monitor[r.id];
    const run = input.runs[r.id];
    const gone = r.status === "deleted" || !!r.audioDeletedAt || !!r.deletionRequestedAt;
    const reported = !!m?.hasReport || run?.outcome === "report_made";

    if (r.status === "uploading") {
      const since = r.endedAt ?? r.scheduledEnd;
      const a = age(since, now);
      if (a !== null && a > UPLOAD_SLOW_MS) {
        add("uploading", {
          level: "wait", action: null,
          title: "Lesson audio is still coming from the laptop",
          why: `The class recorder sends the lesson in 30-second pieces, and some have not arrived ${span(a)} after the lesson.`,
          fix: "Open the HEC app on the laptop that recorded the lesson, online. It sends the rest by itself.",
        });
      }
      continue;
    }

    // Each Lark mic: whole-file uploads, then tracks begun the old way.
    const tracks = input.tracks[r.id] ?? [];
    const complete = new Set(tracks.filter((t) => t.importState === "complete").map((t) => t.track));
    const rawMics = new Set<number>();
    // A whole-file upload on its way (laptop sending, or files waiting for the server): lesson_monitor_recording_states'
    // `importing` counts only tracks begun the old way, so this is what tells a held lesson's mics are still coming.
    let rawComing = false;
    for (const u of input.raws[r.id] ?? []) {
      const tx = u.transmitter;
      const kept = u.filesKept ?? 0;
      if (complete.has(`mic${tx}`)) {
        // The mic is fine; its upload row was left open, or its original files are still kept (the server deletes
        // them after making a track, unless the track was made another way).
        if (u.state !== "done" || kept > 0) {
          const open = u.state !== "done";
          add(`tidy${tx}`, {
            level: "tidy", mic: tx,
            action: { kind: "lark_tidy", label: kept ? "Delete leftover files" : "Close it", uploadId: u.id },
            title: kept ? `Mic ${tx}: ${kept} leftover file${kept === 1 ? "" : "s"} (${sizeWords(u.bytesKept ?? 0)})` : `Mic ${tx}: upload left open`,
            why: `The mic's track is complete${open ? `, but its whole-file upload was left marked "${u.state}"` : ""}${kept ? `${open ? " and" : ", but"} its original files are still kept on the server` : ""}.`,
            fix: kept ? "Press the button to delete those files and free the space. The mic's track stays as it is." : "Press the button to close it. Nothing else changes.",
          });
        }
        continue;
      }
      if (u.state === "done") continue;
      rawMics.add(tx);
      const a = age(u.updatedAt, now);
      const w = u.error ? rawErrorWords(u.error) : null;
      // The server puts a row back after an error it thinks will pass; a missing file never does (Venus, 7 Dec 2026).
      const stuckMissing = !!w && (w.kind === "missing_file" || w.kind === "partial") && u.state !== "uploading";
      if (u.state !== "failed" && !stuckMissing) rawComing = true;
      if (gone) continue;
      if (u.state === "failed" || stuckMissing) {
        const words = w ?? rawErrorWords(u.error);
        const begun = tracks.some((t) => t.track === `mic${tx}` && t.importState === "importing");
        const action: IssueAction | null = words.kind === "missing_file" || words.kind === "partial"
          ? { kind: "lark_resend", label: "Ask the laptop to send it again", uploadId: u.id }
          : words.kind === "someone_else" && begun && u.state === "failed" ? { kind: "lark_hand_to_server", label: "Let the server finish it", uploadId: u.id }
            : words.kind === "wrong_files" ? null
              : { kind: "lark_retry", label: "Try again", uploadId: u.id };
        add(`raw${tx}`, { level: "act", action, mic: tx, title: `Mic ${tx} upload failed`, why: words.why, fix: words.fix });
      } else if (u.state === "uploading" && a !== null && a > STALL_MS) {
        add(`raw${tx}`, {
          level: "wait", action: null, mic: tx,
          title: `Mic ${tx} has been uploading for ${span(a)}`,
          why: "The server sees whole files only, and none has finished this upload for a long time. The HEC Classroom app was probably closed, or the laptop slept or went offline.",
          fix: "Open HEC Classroom on the laptop with this transmitter plugged in. It carries on from where it stopped.",
        });
      } else if ((u.state === "uploaded" || u.state === "processing") && a !== null && a > SERVER_SLOW_MS) {
        add(`raw${tx}`, {
          level: "wait", action: null, mic: tx,
          title: `Mic ${tx} is waiting on the server`,
          why: `Its files arrived ${span(a)} ago, but the server has not made them into a track yet. It normally takes minutes.`,
          fix: "The server may be stopped or busy with a long lesson. If this stays, the server needs a restart.",
        });
      }
    }
    for (const t of tracks) {
      const tx = Number(/^mic([1-4])$/.exec(t.track)?.[1]);
      if (!tx || t.importState === "complete" || rawMics.has(tx) || gone) continue;
      const a = age(t.importUpdatedAt, now);
      if (a !== null && a > UPLOAD_SLOW_MS) {
        add(`track${tx}`, {
          level: "wait", action: null, mic: tx,
          title: `Mic ${tx} is only partly added`,
          why: `Its upload stopped part-way ${span(a)} ago.`,
          fix: "Plug the transmitter into the laptop with HEC Classroom open. It finishes the rest.",
        });
      }
    }

    if (!m || !m.monitorOn) continue; // the lesson monitor is off for this class: no report is expected

    if (m.running) { working.push({ recordingId: r.id, lesson, text: "The report is being made now." }); continue; }

    if (run?.outcome === "refused") {
      if (reported) continue;
      const known = REFUSALS[run.reason ?? ""];
      if (known) {
        const action: IssueAction | null = gone || !known.retry ? null
          : known.consent ? { kind: "consent", label: "Record consent" } : { kind: "retry_refused", label: "Try again" };
        add("refused", { level: gone ? "info" : known.level, action, title: known.title, why: known.why, fix: gone && known.retry ? "The audio is deleted now, so this lesson cannot be made again." : known.fix });
      } else {
        add("refused", { level: "info", action: null, title: "Report refused", why: `The lesson monitor refused this lesson (${run.reason ?? "no reason given"}).`, fix: "Nothing on this page fixes this one." });
      }
      continue;
    }

    if (gone) {
      if (!reported) {
        add("gone", { level: "info", action: null, title: "No report: the audio was deleted first", why: "The lesson's audio was deleted before a report was made.", fix: "Nothing can be recovered for this lesson." });
      }
      continue;
    }

    if (run?.outcome === "failed" && run.reason !== "rerun_requested") {
      add("failed", {
        level: "act", action: { kind: "retry_run", label: "Try again" },
        title: "Making the report failed",
        why: FAILED_WHY[run.reason ?? ""] ?? `The server stopped with "${run.reason ?? "no reason given"}"${run.at ? ` at ${hanoiWhen(run.at, now)}` : ""}.`,
        fix: "Press Try again to put the lesson back in the queue.",
      });
      continue;
    }

    if (run?.outcome === "failed" && run.reason === "rerun_requested" && !reported) {
      const a = age(run.at, now);
      if (a !== null && a > QUEUE_SLOW_MS) {
        add("queued", {
          level: "wait", action: null,
          title: `In the queue for ${span(a)}`,
          why: "The server makes one report at a time, usually within two hours each, and has not started this one.",
          fix: "The server may be stopped. If this stays, the server needs a restart.",
        });
      } else {
        working.push({ recordingId: r.id, lesson, text: "In the queue to be made again; the server takes one lesson at a time." });
      }
      continue;
    }

    if (m.holdUntil && !reported) {
      if (m.importing || rawComing) {
        working.push({ recordingId: r.id, lesson, text: "Lark mics are being added; the report waits for them." });
      } else {
        // A hold lasts 6 hours; in its first 2 the transmitters are usually still on their way to the laptop
        // (10 Dec 2026: a class that used Lark mics last time is held from the moment its recording finishes).
        const heldFor = now - (Date.parse(m.holdUntil) - HOLD_MS);
        add("held", {
          level: Number.isFinite(heldFor) && heldFor < HOLD_QUIET_MS ? "wait" : "act", action: { kind: "start_now", label: "Start now" },
          title: `Waiting for Lark mics until ${hanoiWhen(m.holdUntil, now)}`,
          why: "The lesson is held so the report includes the Lark mics, and no mic is uploading now.",
          fix: "It starts by itself about 10 minutes after the last mic is in. No mics for this lesson? Press Start now so the report does not wait for the hold to run out.",
        });
      }
      continue;
    }

    if (reported) {
      if (m.micTracks > m.reportMicTracks) {
        const more = m.micTracks - m.reportMicTracks;
        add("mics", {
          level: "act", action: { kind: "remake", label: "Make the report again" },
          title: `Report made with ${m.reportMicTracks} of ${m.micTracks} mics`,
          why: `${more} more mic${more === 1 ? "" : "s"} finished uploading after the report was made.`,
          fix: "Press Make the report again. The old report is replaced, usually within two hours.",
        });
      }
      continue;
    }

    if (r.status === "complete" && !run) {
      const a = age(r.completedAt, now);
      if (a !== null && a > SERVER_SLOW_MS) {
        add("missed", {
          level: "act", action: { kind: "start_now", label: "Start now" },
          title: "The report has not started",
          why: `The recording finished ${span(a)} ago, and the server normally starts within a few minutes.`,
          fix: "Press Start now. If it still does not start, the server may be stopped.",
        });
      } else {
        working.push({ recordingId: r.id, lesson, text: "Finished recording; the report starts within a few minutes." });
      }
    }
  }

  issues.sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level]);
  return { issues, working };
}

/** What a button's server function answered, in words for the card. `mic` names the transmitter. */
export function actionResultWords(kind: IssueActionKind, j: { ok?: boolean; reason?: string; replaced?: boolean; missing?: number } | null | undefined, mic?: number): { ok: boolean; text: string } {
  if (!j) return { ok: false, text: "No answer from the server. Try again in a minute." };
  const tx = mic ? `transmitter ${mic}` : "the transmitter";
  if (kind === "lark_tidy" || kind === "lark_resend" || kind === "lark_retry" || kind === "lark_hand_to_server") {
    if (j.ok) {
      if (kind === "lark_tidy") return { ok: true, text: "Closed." };
      if (kind === "lark_hand_to_server") return { ok: true, text: "Done. The lesson server has this mic now and carries on from the parts already sent, usually within the hour." };
      if (kind === "lark_resend") return { ok: true, text: `Done. Now plug ${tx} into the classroom laptop with HEC Classroom open: it sends the missing files, then the server makes the track.` };
      return { ok: true, text: "Done. It is back in the server's queue; the track is usually made within the hour." };
    }
    switch (j.reason) {
      case "not_found": return { ok: false, text: "This upload is gone. Press Check again." };
      case "track_not_complete": return { ok: false, text: "This mic's track is not finished, so its files are still needed. Nothing was deleted." };
      case "track_complete": return { ok: false, text: "This mic's track is complete now. Nothing more to send." };
      case "busy": return kind === "lark_hand_to_server"
        ? { ok: false, text: "The laptop added to this mic in the last 30 minutes. Let it finish or stop, then try again." }
        : { ok: false, text: "The server is working on this mic right now. Check again in an hour." };
      case "already_waiting": return { ok: false, text: `It is already waiting for the laptop: plug ${tx} in with HEC Classroom open.` };
      case "waiting_for_server": return { ok: false, text: "Its files are in, and the server has not looked at them yet. Check again in a few minutes." };
      case "done": return { ok: false, text: "This upload is finished. Press Check again." };
      case "not_failed": return { ok: false, text: "This upload is no longer failed. Press Check again." };
      case "audio_gone": return { ok: false, text: "The lesson's audio is deleted, so nothing more is added to it." };
      case "files_missing": return { ok: false, text: `${j.missing ?? "Some"} file${j.missing === 1 ? " is" : "s are"} not fully on the server, so the server cannot make the track. The laptop has to send ${j.missing === 1 ? "it" : "them"} again.` };
      case "no_server": return { ok: false, text: "The lesson server has not checked in during the last day, so this page does not know its account. Get it running first (see Lesson server at the top), then try again." };
      case "already_server": return { ok: false, text: "The lesson server already has this mic. Press Try again instead." };
      case "no_track": return { ok: false, text: "Nobody has begun this mic's track, so there is nothing to hand over. Press Check again." };
      case "recording_off": return { ok: false, text: "Recording is switched off for this class. Record the missing consent and switch it back on under Record & transcripts, then try again." };
      case "consent_missing": return { ok: false, text: `${j.missing ?? "Some"} child${j.missing === 1 ? " has" : "ren have"} no recording consent for this class. Record it under Record & transcripts, then try again.` };
      default: return { ok: false, text: `The server said no (${j.reason ?? "no reason given"}).` };
    }
  }
  if (j.ok) {
    if (kind === "remake" || j.replaced) return { ok: true, text: "The old report is deleted. The new one, with every mic, starts within a few minutes." };
    return { ok: true, text: "Done. The server starts this lesson within a few minutes." };
  }
  switch (j.reason) {
    case "running": return { ok: false, text: "The server is working on this lesson right now. Nothing to do." };
    case "audio_gone": return { ok: false, text: "The audio is deleted, so the report cannot be made again." };
    case "has_report": return { ok: false, text: "This lesson already has a report." };
    case "class_off": return { ok: false, text: "The lesson monitor is switched off for this class on that date." };
    case "not_readable": return { ok: false, text: "The lesson's audio is not ready to be read yet." };
    case "refused": return { ok: false, text: "The server refused this lesson. Fix the reason shown, then press Try again." };
    case "consent_missing": return { ok: false, text: `${j.missing ?? "Some"} child${j.missing === 1 ? " still has" : "ren still have"} no consent, so the report cannot start yet.` };
    case "still_refused": return { ok: false, text: "The reason it was refused is still there. Fix it first, then try again." };
    case "cannot_retry": return { ok: false, text: "This kind of refusal cannot be retried." };
    case "not_refused": return { ok: false, text: "This lesson is no longer refused. Refresh the page." };
    default: return { ok: false, text: `The server said no (${j.reason ?? "no reason given"}).` };
  }
}

/** One row of ops_fix_log (20261208150000): every press on this page, with the server's answer. */
export interface FixLogRow {
  at: string;
  action: string;
  recordingId: string | null;
  mic: number | null;
  ok: boolean;
  detail: Record<string, unknown>;
}

const LOG_NAMES: Record<string, string> = {
  start_now: "Start now",
  remake: "Make the report again",
  retry_run: "Try again (report)",
  consent: "Record consent",
  retry_refused: "Try again (refused report)",
  lark_tidy: "Close a leftover upload",
  lark_tidy_files: "Delete leftover files",
  lark_resend: "Ask the laptop to send again",
  lark_retry: "Try again (mic)",
  lark_hand_to_server: "Let the server finish a mic",
  server_update: "Update the server",
  server_update_done: "The server's update",
  gdrive_config_save: "Google Drive backup settings",
};

/** "8 Dec 10:31 · Venus, 7 Dec · mic 3", "Delete leftover files", "2 of 2 files deleted" for the page's history. */
export function fixLogWords(row: FixLogRow, lessons: Record<string, string>, now: number): { when: string; what: string; result: string; ok: boolean } {
  const where = [row.recordingId ? lessons[row.recordingId] ?? "An older lesson" : null, row.mic ? `mic ${row.mic}` : null].filter(Boolean).join(", ");
  const when = [hanoiWhen(row.at, now), where].filter(Boolean).join(" · ");
  const what = LOG_NAMES[row.action] ?? row.action;
  const d = row.detail ?? {};
  if (row.action === "lark_tidy_files") {
    const n = Number(d.deleted) || 0, of = Number(d.of) || 0;
    return { when, what, ok: row.ok, result: `${n} of ${of} file${of === 1 ? "" : "s"} deleted` };
  }
  if (row.action === "server_update" || row.action === "server_update_done") {
    return { when, what, ok: row.ok, result: updateLogWords(row.action, row.ok, typeof d.reason === "string" ? d.reason : undefined, typeof d.doing === "string" ? d.doing : undefined) };
  }
  if (row.action === "lark_tidy" && row.ok) {
    const paths = Array.isArray(d.paths) ? d.paths.length : 0;
    return { when, what, ok: true, result: paths ? `Closed; ${paths} file${paths === 1 ? "" : "s"} (${sizeWords(Number(d.bytes) || 0)}) to delete` : "Closed" };
  }
  const kind = (["start_now", "remake", "retry_run", "consent", "retry_refused", "lark_tidy", "lark_resend", "lark_retry", "lark_hand_to_server"] as const)
    .find((k) => k === row.action);
  if (!kind) return { when, what, ok: row.ok, result: row.ok ? "Done" : String(d.reason ?? "Refused") };
  const words = actionResultWords(kind, { ok: row.ok, reason: typeof d.reason === "string" ? d.reason : undefined, missing: typeof d.missing === "number" ? d.missing : undefined }, row.mic ?? undefined);
  return { when, what, ok: row.ok, result: row.ok ? "Done" : words.text };
}

/** ops_server_checkins' row for the lesson server (20261208160000); null when it never checked in. */
export interface ServerCheckin {
  lastSeen: string;
  state: string;
  version: string | null;
  startedAt: string | null;
  detail: Record<string, unknown>;
  /** The address it last checked in from (20261208210000); null before that or when not known. */
  addr?: string | null;
}

/** The lesson server checks in every few minutes between lessons; one lesson can take up to this long. */
export const SERVER_IDLE_STALE_MS = 20 * 60_000;
export const SERVER_WORK_STALE_MS = 4 * 3600_000;

/** "8 Dec 09:12" from "<commit> <ISO time>" (the code's own date); "" when it has no time. */
export function versionWhen(version: string | null | undefined, now: number): string {
  const at = String(version ?? "").trim().split(/\s+/)[1];
  return at && Number.isFinite(Date.parse(at)) ? hanoiWhen(at, now) : "";
}

/** "the version from 8 Dec 09:12" from "<commit> <ISO time>", for the owner (no commit numbers). */
export function versionWords(version: string | null | undefined, now: number): string {
  const when = versionWhen(version, now);
  return String(version ?? "").trim() ? (when ? `the version from ${when}` : "an older version") : "unknown";
}

/** Is the lesson server running? In words, with what to do when it is not. */
export function serverHealth(c: ServerCheckin | null, now: number): { level: "ok" | "act" | "info"; title: string; why: string; fix: string } {
  if (!c) return {
    level: "info", title: "The lesson server has not checked in yet",
    why: "It checks in once it runs the code from 8 Dec 2026 or later. Until then this page cannot tell whether it is running.",
    fix: "Nothing to do now; once the server is updated, this line shows whether it is running.",
  };
  const a = age(c.lastSeen, now) ?? Infinity;
  const doing = String(c.detail?.doing ?? "");
  if (c.state === "stopping") return {
    level: "act", title: `The lesson server stopped itself ${span(a)} ago`,
    why: "Its kill switch was turned on, which stops all transcripts and reports on purpose.",
    fix: "It stays stopped until the kill switch is turned off on the server. If nobody meant to stop it, ask for help.",
  };
  const stale = c.state === "working" ? SERVER_WORK_STALE_MS : SERVER_IDLE_STALE_MS;
  if (a > stale) return {
    level: "act", title: `The lesson server has not checked in for ${span(a)}`,
    why: c.state === "working"
      ? "It said it was working on a lesson and has said nothing since, which is longer than any lesson takes. It has probably stopped."
      : "It checks in every few minutes while it runs. It has probably stopped, or its machine is off.",
    fix: "Restart its machine: Oracle Cloud console, Compute, Instances, the lesson server's instance, Reboot. It starts by itself and checks in within 5 minutes.",
  };
  const what = c.state === "working"
    ? doing === "lark" ? "making Lark mic tracks" : doing === "phone" ? "transcribing phone recordings" : doing === "update" ? "updating itself" : "working on a lesson"
    : "waiting for work";
  return { level: "ok", title: `Lesson server: running, ${what}`, why: `Last checked in ${span(a)} ago.`, fix: "" };
}

/*
 * Admin > Fix it, "Update the server" (owner, 8 Dec 2026): the words for the button's answers and for how an update
 * went. The flow is in supabase/migrations/20261208220000_ops_server_update.sql (the page asks, the server takes the
 * ask between lessons) and scripts/lesson-monitor/self_update.py (the server's side). Here, because this file
 * imports nothing (fix-it-lessons.test.mjs runs it alone) and its history lines use them.
 */

/** The newest ask (ops_server_updates). */
export interface ServerUpdate {
  id: string;
  state: "waiting" | "taken" | "done" | "failed" | "expired" | string;
  askedAt: string;
  takenAt: string | null;
  finishedAt: string | null;
  note: string | null;
}

/** What ops_server_update_request answered. */
export interface ServerUpdateAnswer {
  ok: boolean;
  already?: boolean;
  id?: string;
  state?: string;
  reason?: string;
  doing?: string;
}

const DOING: Record<string, string> = {
  lesson: "making a lesson's report",
  lark: "making Lark mic tracks",
  phone: "transcribing phone recordings",
  update: "updating itself",
};

/** The button's answer, for the line under it. */
export function updateAnswerWords(a: ServerUpdateAnswer): { ok: boolean; text: string } {
  if (a.ok) {
    return a.already
      ? { ok: true, text: a.state === "taken" ? "It is updating now. This line changes when it is back." : "It is already asked. It starts when the server is between lessons." }
      : { ok: true, text: "Asked. The server updates itself between lessons, usually within 5 minutes, and lessons are not interrupted. This line changes when it is done." };
  }
  switch (a.reason) {
    case "busy": return { ok: false, text: `Not now: the server is ${DOING[a.doing ?? ""] ?? "working"}. Press again when it is done (a lesson takes up to 2 hours).` };
    case "stopped": return { ok: false, text: "Not now: the server's kill switch is on, so it is stopped on purpose." };
    case "not_reporting": return { ok: false, text: "Not now: the server has not reported for a while. See the Lesson server line at the top of this page." };
    case "no_updater":
    case "never_checked_in": return { ok: false, text: "This server can't update itself yet. Update it once from Victor; after that, this button works." };
    default: return { ok: false, text: `Not done (${a.reason ?? "no reason given"}).` };
  }
}

/** Why an update did not work, from its note. */
export function updateNoteWords(note: string | null | undefined): string {
  switch (note) {
    case "download_failed": return "it could not download the newest version from GitHub, so it kept the one it had";
    case "bad_download": return "the download did not check out, so it kept the version it had";
    case "install_failed": return "installing the new version failed, so it went back to the one it had";
    case "updater_missing": return "its updater did not start";
    case "no_answer": return "it did not say how the update went";
    case "not_taken": return "the server did not pick it up within 4 hours";
    default: return "something went wrong";
  }
}

/** The history line's result for a press ("server_update") or an outcome ("server_update_done"). */
export function updateLogWords(action: string, ok: boolean, reason: string | undefined, doing: string | undefined): string {
  if (action === "server_update") return ok ? "Asked" : updateAnswerWords({ ok, reason, doing }).text;
  if (ok) return reason === "already" ? "It already had the newest version" : "Updated";
  const w = updateNoteWords(reason);
  return w.charAt(0).toUpperCase() + w.slice(1);
}
