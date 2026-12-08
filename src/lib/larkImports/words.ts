/**
 * Lark mic imports: the sentences the panel and the cross-page toast say (pure; lark-imports.test.mjs).
 *
 * True words: the upload carries on while the app stays open on this computer, on any page. It pauses when the
 * computer sleeps, the browser is closed or (on an iPhone or iPad) the app goes to the background, and carries on
 * when the teacher is back. Never "in the background" alone.
 */
import type { LarkJobItem } from "./queue";

/** The page with "Recorded in class" and its "Add Lark mics" panel. */
export const LARK_PAGE = "/teacher/recorder";

export const LARK_KEEP_APP_OPEN =
  "You can move to other pages, or go home: the upload carries on while the app stays open on this computer, and the app keeps the computer from sleeping. Leave the laptop open, on power, with the transmitters plugged in. It pauses if the lid is closed, the computer sleeps or the browser is closed, and carries on when it is opened again.";

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

/** Parts on the server of the transmitters still being worked on, and of all of them. */
export function partsOf(j: Pick<LarkJobItem, "states" | "layouts">): { done: number; total: number } {
  let done = 0, total = 0;
  for (const l of j.layouts) {
    const s = j.states[l.transmitter];
    if (s && (s.kind === "working" || s.kind === "paused")) { done += s.done; total += s.total; }
    else if (s?.kind === "done") { done += s.chunks; total += s.chunks; }
  }
  return { done, total };
}

/** One line for an import, as it is now. */
export function jobLine(j: LarkJobItem): string {
  const p = partsOf(j);
  const of = p.total ? ` (${p.done} of ${p.total} parts on the server)` : "";
  switch (j.phase) {
    case "running": return j.pausing ? `Pausing the Lark mics for ${j.label}: the parts on their way finish first${of}.` : `Uploading the Lark mics for ${j.label}${of}.`;
    case "queued": return `The Lark mics for ${j.label} are next${of}.`;
    case "checking_files": return `Reading the Lark files for ${j.label} again${of}.`;
    case "needs_permission": return `The Lark mics for ${j.label} stopped when the page reloaded${of}. Press Allow so the browser lets the app read the files again.`;
    case "needs_files": return `The Lark mics for ${j.label} stopped${of}. This browser could not keep the files: choose ${plural(j.missing.length, "file")} again in "Add Lark mics" (${j.missing.map(shownPath).join(", ")}).`;
    case "paused": return j.error ? `The Lark mics for ${j.label} stopped${of}: ${j.error}. Press Continue; nothing is lost.` : `The Lark mics for ${j.label} are paused${of}. Press Continue; nothing is lost.`;
    case "elsewhere": return `The Lark mics for ${j.label} are being added in another tab of this browser: carry on there.`;
    case "done": {
      const done = j.layouts.filter((l) => j.states[l.transmitter]?.kind === "done").map((l) => l.transmitter);
      const refused = j.layouts.length - done.length;
      if (done.length && done.every((t) => (j.states[t] as { raw?: boolean }).raw)) {
        return `Lark mics for ${j.label}: transmitter${done.length === 1 ? "" : "s"} ${done.join(", ")} sent whole to the server, which makes the mic tracks. You can go home${refused ? `; ${plural(refused, "transmitter")} refused (see "Add Lark mics")` : ""}.`;
      }
      return `Lark mics for ${j.label}: ${done.length ? `transmitter${done.length === 1 ? "" : "s"} ${done.join(", ")} uploaded and checked, you can wipe ${done.length === 1 ? "it" : "them"}` : "nothing was added"}${refused ? `; ${plural(refused, "transmitter")} refused (see "Add Lark mics")` : ""}.`;
    }
  }
}

export type ToastTone = "info" | "success" | "problem";
export interface ToastPlan { id: string; tone: ToastTone; text: string; sticky: boolean; action: "open" | "allow" | null }

/** What changed is worth a toast: started, done, stopped (and "allow" after a reload). Nothing for the same state twice. */
export function toastFor(j: LarkJobItem, onPage: boolean): ToastPlan | null {
  const id = `lark-import-${j.id}`;
  switch (j.phase) {
    case "running": return onPage || j.pausing ? null : { id, tone: "info", text: `${jobLine(j)} ${LARK_KEEP_APP_OPEN}`, sticky: false, action: "open" };
    case "done": return { id, tone: "success", text: jobLine(j), sticky: false, action: onPage ? null : "open" };
    case "needs_permission": return { id, tone: "problem", text: jobLine(j), sticky: true, action: "allow" };
    case "needs_files": return { id, tone: "problem", text: jobLine(j), sticky: true, action: onPage ? null : "open" };
    case "paused": return j.error ? { id, tone: "problem", text: jobLine(j), sticky: true, action: onPage ? null : "open" } : null;
    default: return null;
  }
}

/** The key a toast is shown once for: a new phase (or a new error) is a change; parts landing are not. */
export const toastKey = (j: LarkJobItem) => `${j.id}:${j.phase}:${j.error ?? ""}:${j.missing.length}`;

/**
 * A file's place as people read it. A transmitter picked as a whole Windows drive is named "\\" by the browser, so
 * its files read "\\/20261208_1746.wav" (SKY 1, 8 Dec 2026): the drive-root prefix is dropped.
 */
export const shownPath = (p: string) => p.replace(/^(?:[A-Za-z]:)?[\\/]+/, "").replace(/^[\\/]+/, "");

/** A drive's name as people read it: a bare drive root ("\\", "E:\\") says nothing, so it is left out. */
export const shownDrive = (name: string) => (/^(?:[A-Za-z]:)?[\\/]*$/.test(name) ? "" : name);
