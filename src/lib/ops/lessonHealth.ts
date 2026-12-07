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
 * None of them deletes audio or touches a transmitter.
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
export interface HealthRaw { id: string; transmitter: number; state: string; error: string | null; updatedAt: string | null }

export interface HealthInput {
  recordings: HealthRecording[];
  monitor: Record<string, HealthMonitor | undefined>;
  runs: Record<string, HealthRun | undefined>;
  tracks: Record<string, HealthTrack[] | undefined>;
  raws: Record<string, HealthRaw[] | undefined>;
  /** Epoch ms. */
  now: number;
}

export type IssueLevel = "act" | "wait" | "info";
export type IssueActionKind = "start_now" | "remake" | "retry_run" | "consent" | "retry_refused";
export interface IssueAction { kind: IssueActionKind; label: string }

export interface Issue {
  /** Stable per lesson and problem, for React keys and the page's "done" notes. */
  key: string;
  recordingId: string;
  /** "Venus, 7 Dec". */
  lesson: string;
  /** act: a button or a step fixes it now; wait: it needs the laptop, the server or time; info: nothing to fix. */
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

/** What a whole-file upload's error means, and what to do. Unknown errors are shown as they are. */
export function rawErrorWords(error: string | null | undefined): { why: string; fix: string } {
  const e = String(error ?? "");
  if (/someone else is (adding|sending) transmitter/i.test(e)) return {
    why: "The server had started this mic under another account, so the laptop's upload was refused.",
    fix: "Plug the transmitter into the laptop again. If it fails the same way, the mic has to be handed back to the teacher's account.",
  };
  if (/no such file|HTTP 404/i.test(e)) return {
    why: "A file counted as sent never fully arrived in storage.",
    fix: "That file has to be sent again from the transmitter: plug it into the laptop with HEC Classroom open.",
  };
  if (/recording consent/i.test(e)) return {
    why: "A child in this lesson has no recording consent on record, so the server refused the mic.",
    fix: "Record the child's consent under Record & transcripts, then plug the transmitter in again.",
  };
  if (/not this lesson|not the whole lesson/i.test(e)) return {
    why: "The transmitter's files do not match this lesson's length.",
    fix: "Check that the transmitter holds this lesson's recording, then plug it in again.",
  };
  if (/not all on the server/i.test(e)) return {
    why: "Some of the transmitter's files had not finished uploading.",
    fix: "Plug the transmitter into the laptop with HEC Classroom open; it sends the rest.",
  };
  return { why: e ? `The upload stopped with: "${e.slice(0, 200)}".` : "The upload stopped without a reason.", fix: "Plug the transmitter into the laptop with HEC Classroom open to send it again." };
}

const LEVEL_ORDER: Record<IssueLevel, number> = { act: 0, wait: 1, info: 2 };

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
      if (complete.has(`mic${tx}`) || u.state === "done") continue; // a leftover row; the mic is fine
      rawMics.add(tx);
      if (u.state !== "failed") rawComing = true;
      if (gone) continue;
      const a = age(u.updatedAt, now);
      if (u.state === "failed") {
        const w = rawErrorWords(u.error);
        add(`raw${tx}`, { level: "act", action: null, mic: tx, title: `Mic ${tx} upload failed`, ...w });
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
        why: `The server stopped with "${run.reason ?? "no reason given"}"${run.at ? ` at ${hanoiWhen(run.at, now)}` : ""}.`,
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
        add("held", {
          level: "act", action: { kind: "start_now", label: "Start now" },
          title: `Waiting for Lark mics until ${hanoiWhen(m.holdUntil, now)}`,
          why: "The lesson is held so the report includes the Lark mics, and no mic is uploading now.",
          fix: "If every mic is in, press Start now so the report does not wait for the hold to run out.",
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

/** What lesson_monitor_start_now / ops_retry_refused answered, for the toast. */
export function actionResultWords(kind: IssueActionKind, j: { ok?: boolean; reason?: string; replaced?: boolean; missing?: number } | null | undefined): { ok: boolean; text: string } {
  if (!j) return { ok: false, text: "No answer from the server. Try again in a minute." };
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
