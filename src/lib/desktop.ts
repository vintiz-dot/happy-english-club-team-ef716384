/**
 * The classroom laptop's desktop app (classroom-laptop/, owner, 5 Dec 2026). The app is a window onto this same
 * website; its preload (classroom-laptop/preload.cjs) puts `window.hecDesktop` here. In any ordinary browser that is
 * absent and everything in this file does nothing, so the website behaves exactly as before.
 *
 * What the page tells the app:
 *   - `setBusy(reason, on)`: work that must not be cut short is going (a lesson recorded or saved, Lark mics
 *     uploading). The app keeps Windows awake, keeps running in the tray when the window is closed, and asks before
 *     it is quit, while any reason is held.
 *   - `reportLark(...)`: what the Lark mics card says, for the tray's words and the app's log.
 * What the app tells the page:
 *   - `onDrives(cb)`: the drives that hold a transmitter's number file (HEC-LARK-MIC.json), read by the app every
 *     few seconds with no window open.
 * What the page asks the app for (owner, 10 Dec 2026: "remove automatic upload. i plug the drives, then select all
 * the drives"), only after the teacher's own press:
 *   - `lark.read(roots)`: the ticked drives' numbers and recordings;
 *   - `lark.files(token, root, rels)`: those recordings as ordinary Files on the page, with no folder dialog;
 *   - `lark.clear(root, files)`: delete from a transmitter the recordings the server has checked.
 *
 * `recordedHere`: which recordings this laptop captured (localStorage, newest first, at most 20), so the Lark mics
 * card offers the lessons recorded HERE, never another room's.
 */

export interface DesktopDrive {
  /** "E:\\" */
  root: string;
  /** The tag's id and number, null when the file is unreadable. */
  tag: { id: string; transmitter: number } | null;
  wavs: number;
  /** No number file, but recordings named the Lark way: the teacher is asked which mic it is (8 Dec 2026). */
  unnumbered?: boolean;
}

export interface LarkReport {
  /** The lessons the Lark mics card is sending transmitters to, or null when there is none. */
  lesson: string | null;
  /** Kept for apps from before 10 Dec 2026; always empty now. */
  seenTags: string[];
  /** One line per transmitter, as the page shows them. */
  lines: string[];
}

/** One recording on a transmitter, as the app read it: where it lies under the drive, its size and its time. */
export interface DesktopLarkFile { rel: string; name: string; bytes: number; lastModified: number }
/** One ticked drive, read now. `gone`: it was unplugged between the list and the read. */
export interface DesktopDriveRead { root: string; gone?: boolean; tag: { id: string; transmitter: number } | null; files: DesktopLarkFile[] }
/** Select and upload in the app (classroom-laptop/main.cjs "hec:lark-*", lib/drives.cjs, lib/pageFiles.cjs). */
export interface DesktopLarkBridge {
  read(roots: string[]): Promise<DesktopDriveRead[]>;
  /** Sets these recordings on the page's `<input type="file" data-hec-lark-files="token">`. */
  files(token: string, root: string, rels: string[]): Promise<{ ok: boolean; error?: string }>;
  clear(root: string, files: { rel: string; bytes: number; lastModified: number }[]): Promise<{ cleared: number; bytes: number; failed: string[] }>;
}

/** Printing a lesson's papers in the app (classroom-laptop/lib/printing.cjs, owner 10 Dec 2026). */
export interface PrintList {
  /** The queues Windows knows on this laptop. */
  printers: { name: string; label: string }[];
  /** The one a teacher chose (kept in the app's settings on this laptop), or null. */
  chosen: string | null;
  /** Where a job would go now: the chosen one, else the club's own queue when Windows has it, else null. */
  ready: string | null;
  why: "chosen" | "club" | null;
  /** The chosen printer when Windows no longer knows it. */
  missing: string | null;
}
export interface PrintRunResult {
  ok: boolean;
  printer?: string;
  printed?: number;
  total?: number;
  /** Documents that sat in the queue and were cancelled, so they do not print later. */
  stuck?: number;
  noPrinter?: boolean;
  error?: string;
}
export interface PrintBridge {
  list(): Promise<PrintList>;
  choose(name: string): Promise<{ ok: boolean; error?: string }>;
  /** One document after another, each its own job, A4 and black and white, on the printer `list().ready` names. */
  run(job: { label?: string; twoSided: boolean; docs: { title: string; html: string }[] }): Promise<PrintRunResult>;
}

/**
 * Voice points: the talk key from any window (classroom-laptop/lib/talkKey.cjs, 11 Dec 2026). The page names the
 * key while voice points listens ("" gives it back); the app answers whether Windows gave it for every window.
 */
export interface TalkKeyBridge {
  set(code: string): Promise<{ ok: boolean; anyWindow: boolean; why?: "key" | "taken" | "window" }>;
  /** A press outside the page: `anywhere` (Windows handed it over) or `window` (another window of the app). */
  onPress(cb: (code: string, where: "anywhere" | "window") => void): () => void;
}

export interface HecDesktop {
  version: string;
  setBusy(reason: string, on: boolean): void;
  onDrives(cb: (drives: DesktopDrive[]) => void): () => void;
  reportLark(r: LarkReport): void;
  /** Bring the window to the front (a transmitter that needs the teacher). */
  show(): void;
  /** rclone in the app (classroom-laptop/lib/rclone.cjs, 7 Dec 2026); null or absent in an older app. */
  rclone?: import("./larkImports/rclone").RcloneBridge | null;
  /** Write a transmitter's number file (classroom-laptop lib/drives.cjs numberDrive); absent in an older app. `replace`: correct a number it already has. */
  numberDrive?(root: string, transmitter: number, replace?: boolean): Promise<{ ok: boolean; error?: string }>;
  /** Absent in an app from before 10 Dec 2026: the Lark mics card then asks for the app's update. */
  lark?: DesktopLarkBridge;
  /** Absent in an app from before 10 Dec 2026: the page then offers its PDF buttons only. */
  print?: PrintBridge;
  /** Absent in an app from before 11 Dec 2026: the talk key then works only while the app's window is in front. */
  talkKey?: TalkKeyBridge;
}

export function desktop(): HecDesktop | null {
  if (typeof window === "undefined") return null;
  const d = (window as unknown as { hecDesktop?: HecDesktop }).hecDesktop;
  return d && typeof d.setBusy === "function" ? d : null;
}

export const isDesktop = () => desktop() != null;

/** The app's printing, or null in a browser and in an older app. */
export function desktopPrint(): PrintBridge | null {
  const p = desktop()?.print;
  return p && typeof p.run === "function" && typeof p.list === "function" ? p : null;
}

/** The app's talk key calls, or null in a browser and in an older app. */
export function desktopTalkKey(): TalkKeyBridge | null {
  const t = desktop()?.talkKey;
  return t && typeof t.set === "function" && typeof t.onPress === "function" ? t : null;
}

/** The app's select-and-upload calls, or null in a browser and in an older app. */
export function desktopLark(): DesktopLarkBridge | null {
  const l = desktop()?.lark;
  return l && typeof l.read === "function" && typeof l.files === "function" && typeof l.clear === "function" ? l : null;
}

/** Forwarded to the app; never throws (an older app may lack a call). */
export function desktopBusy(reason: string, on: boolean): void {
  try { desktop()?.setBusy(reason, on); } catch { /* older app */ }
}

// ---- the recordings this laptop captured ----

export const RECORDED_HERE_KEY = "hec-desktop-recorded-here";
const MAX_RECORDED = 20;
type StoreLike = Pick<Storage, "getItem" | "setItem">;
const store = (): StoreLike | null => { try { return typeof localStorage === "undefined" ? null : localStorage; } catch { return null; } };

export interface RecordedHere { id: string; at: number }

/** Pure: the list with this recording first (moved up when it is there already), at most 20. */
export function addRecorded(list: RecordedHere[], id: string, at: number): RecordedHere[] {
  return [{ id, at }, ...list.filter((r) => r.id !== id)].slice(0, MAX_RECORDED);
}

export function recordedHere(s: StoreLike | null = store()): RecordedHere[] {
  try {
    const v = JSON.parse(s?.getItem(RECORDED_HERE_KEY) || "[]");
    return Array.isArray(v) ? v.filter((r) => r && typeof r.id === "string" && Number.isFinite(r.at)) : [];
  } catch { return []; }
}

let lastNoted: string | null = null;
/** The recorder calls this while it captures a recording (cheap: written once per recording). */
export function noteRecordedHere(id: string, now = Date.now(), s: StoreLike | null = store()): void {
  if (!id || id === lastNoted) return;
  lastNoted = id;
  try { s?.setItem(RECORDED_HERE_KEY, JSON.stringify(addRecorded(recordedHere(s), id, now))); } catch { /* full or blocked */ }
}
