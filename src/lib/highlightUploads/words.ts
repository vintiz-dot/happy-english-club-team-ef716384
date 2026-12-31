/**
 * Class highlights: what to SAY about a queued clip and about the queue. Pure and import-free (the tests hold it).
 *
 * It decides which words (a key of src/lib/copy/classHighlights.ts, with its numbers); the copy file holds the
 * English and the Vietnamese. So a state change here never touches a sentence, and a sentence never touches the
 * logic. The queue's own error codes and the raw messages of the file service and the database are turned into a
 * plain reason here: nothing technical reaches the teacher.
 */
import type { ClipItem } from "./queue";
// With the extension on purpose: node (the tests) resolves a relative import only with it; tsconfig.app.json allows it.
import { ERR_LOST, ERR_STALLED, ERR_TOO_BIG, isPermanentUploadMessage, isTooBigUploadMessage } from "./queue.ts";

type Vars = Record<string, string | number>;
export interface Say { key: string; vars?: Vars }

/** The tones of the Aurelia StatusBadge that a clip uses. */
export type BadgeTone = "neutral" | "success" | "warn" | "danger";

export interface ClipLine {
  badge: Say & { tone: BadgeTone };
  /** The sentence under the badge (not for a stopped clip: its panel says why). */
  line: Say | null;
  /** 0..100 while it is being shrunk. */
  percent: number | null;
  busy: boolean;
  /** The clip stopped and needs the teacher: its failure panel is shown. */
  problem: boolean;
  /** Why it stopped, in the copy file's words. */
  reason: Say | null;
  /** "Try again" applies in the failure panel. */
  canRetry: boolean;
}

/** The plain reason a clip stopped. */
export function failReason(i: ClipItem): Say {
  const e = i.error ?? "";
  if (e === ERR_LOST) return { key: "fail.lost" };
  if (e === ERR_TOO_BIG || isTooBigUploadMessage(e)) return { key: "fail.tooBig" };
  if (i.errorStep === "send") {
    if (/enrolled/i.test(e)) return { key: "fail.notEnrolled" };
    return { key: i.permanent ? "fail.sendRefused" : "fail.sendConnection" };
  }
  if (i.permanent || isPermanentUploadMessage(e)) return { key: "fail.refused" };
  if (e === ERR_STALLED || e) return { key: "fail.connection" };
  return { key: "fail.unknown" };
}

export function describeClip(i: ClipItem): ClipLine {
  const base = { percent: null, busy: false, problem: false, reason: null, canRetry: false, line: null as Say | null };
  if (i.halted) {
    const send = i.errorStep === "send";
    return {
      ...base,
      badge: { tone: "danger", key: send ? "badge.failedSend" : "badge.failedUpload" },
      problem: true,
      reason: failReason(i),
      // a refusal of the upload cannot be fixed by trying again; a send can be (the teacher edits the details first)
      canRetry: send || !i.permanent,
    };
  }
  if (i.busy === "prepare") {
    const percent = Math.round((i.progress ?? 0) * 100);
    return { ...base, badge: { tone: "neutral", key: "badge.shrinking", vars: { n: percent } }, line: { key: "line.shrinking" }, percent, busy: true };
  }
  if (i.busy === "upload") return { ...base, badge: { tone: "neutral", key: "badge.uploading" }, line: { key: "line.uploading" }, busy: true };
  if (i.busy === "send") return { ...base, badge: { tone: "neutral", key: "badge.sending" }, line: { key: "line.sending" }, busy: true };
  if (i.retryAt != null) return { ...base, badge: { tone: "warn", key: "badge.connection" }, line: { key: "line.connection" } };
  if (!i.prepared) return { ...base, badge: { tone: "neutral", key: "badge.waiting" }, line: { key: "line.waitTurn" } };
  if (!i.uploaded) return { ...base, badge: { tone: "neutral", key: "badge.waiting" }, line: { key: "line.waitTurn" } };
  if (i.sendRequested && !i.details.consent) return { ...base, badge: { tone: "success", key: "badge.uploaded" }, line: { key: "line.tick" } };
  if (i.sendRequested) return { ...base, badge: { tone: "neutral", key: "badge.sending" }, line: { key: "line.sending" }, busy: true };
  return { ...base, badge: { tone: "success", key: "badge.uploaded" }, line: { key: "line.uploaded" } };
}

/** Why Send is not available for this clip yet (a sentence of the copy file shown under the button), or null when it is. */
export function sendBlocker(i: ClipItem): string | null {
  if (i.halted || i.busy === "send" || i.sendRequested) return null; // the failure panel or the badge speaks
  if (!i.uploaded) return "card.sendWaitUpload";
  if (!i.details.consent) return "card.sendTick";
  return null;
}

/** A clip "Send all" would send: it is up, the consent box is ticked, and nothing is happening to it. */
export function canSendNow(i: ClipItem): boolean {
  return i.uploaded && i.details.consent && !i.sendRequested && !i.halted && !i.busy;
}

export interface QueueSummary {
  total: number;
  /** Still on its way (being shrunk or uploaded, or waiting for either), not stopped. */
  working: number;
  /** Uploaded and waiting for the teacher to send it. */
  waitingForYou: number;
  /** Stopped: it needs the teacher. */
  stopped: number;
}

export function summarize(items: readonly ClipItem[]): QueueSummary {
  let working = 0, waitingForYou = 0, stopped = 0;
  for (const i of items) {
    if (i.halted) stopped++;
    else if (!i.uploaded) working++;
    else if (!i.sendRequested) waitingForYou++;
    else working++; // being sent
  }
  return { total: items.length, working, waitingForYou, stopped };
}

export type SummaryTone = "working" | "ready" | "problem";

/**
 * The one line for the toast shown on other pages; null when there is nothing to say. A stopped clip comes first,
 * then clips still on their way, then clips waiting for the teacher.
 */
export function summaryLine(s: QueueSummary): (Say & { tone: SummaryTone }) | null {
  const many = (n: number, group: "working" | "ready" | "problem"): Say => (n === 1 ? { key: `toast.${group}.one` } : { key: `toast.${group}.many`, vars: { n } });
  if (s.stopped > 0) return { tone: "problem", ...many(s.stopped, "problem") };
  if (s.working > 0) return { tone: "working", ...many(s.working, "working") };
  if (s.waitingForYou > 0) return { tone: "ready", ...many(s.waitingForYou, "ready") };
  return null;
}

/** The "clips sent" line, for one clip or a run of them. */
export function sentLine(n: number): Say {
  return n === 1 ? { key: "toast.sent.one" } : { key: "toast.sent.many", vars: { n } };
}

/** The Class highlights page itself: the cards say everything there, so nothing is toasted on it. */
export const HIGHLIGHTS_PATH = "/teacher/highlights";

/** How long each kind of summary toast stays: a plain note goes away, a stopped clip stays until it is opened. */
export const SUMMARY_TOAST_MS: Record<SummaryTone, number> = { working: 8_000, ready: 15_000, problem: Infinity };

export type SummaryToast = { show: false } | { show: true; tone: SummaryTone; key: string; vars?: Vars; duration: number };

/** What the toast on other pages should be: nothing on the highlights page or when there is nothing to say. */
export function summaryToast(line: ReturnType<typeof summaryLine>, onPage: boolean): SummaryToast {
  if (!line || onPage) return { show: false };
  return { show: true, tone: line.tone, key: line.key, vars: line.vars, duration: SUMMARY_TOAST_MS[line.tone] };
}

/**
 * Changes only: the toast is shown again when this changes. A run of clips going up is ONE change, so the count rising
 * or falling does not change the key while they are still going up.
 */
export function summaryKey(line: ReturnType<typeof summaryLine>): string {
  if (!line) return "";
  return line.tone === "working" ? "working" : `${line.tone}|${line.key}|${JSON.stringify(line.vars ?? {})}`;
}

/** The "sent" line: none on the highlights page (the clip simply moves to My clips). */
export function sentToast(n: number, onPage: boolean): Say | null {
  return onPage || n < 1 ? null : sentLine(n);
}
