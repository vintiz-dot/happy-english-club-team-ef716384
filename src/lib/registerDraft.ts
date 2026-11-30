/**
 * A register's unsaved marks, kept on this device, and what happened to the last save of each register in
 * this tab (C1 TCH-DAY, R4 Minor 12: Back lost changed marks).
 *
 * The draft: `sessionStorage["hec-register-draft:v1:<sessionId>"]` holds ONLY the marks the teacher changed
 * that the server has not taken, each with the mark the server held when it was changed. It survives Back,
 * closing the sheet and a reload of the tab; it never leaves the device and holds ids and mark words, never a
 * name. It is written on every change, cleared once the server answered a save (or when the marks are back to
 * the server's), and put back ONLY onto a read of the register that succeeded, ONLY for a child still in that
 * read whose mark the server has not changed since, and never for a mark the proof lock refuses (`allowed`).
 *
 * The outcome: memory only (gone on reload, when the register's own read says what is stored), so a row on
 * the home or the attendance page can say "Saving", "Still saving", "Not saved" or "Saved at 14:32" beside
 * its roster action. "Saved" is set only after the server answered.
 *
 * Pure: imports nothing; the storage is passed in, so the suite runs it without a browser. Nothing here
 * reads or writes the database.
 */

export const DRAFT_PREFIX = "hec-register-draft:v1:";
/** A register can be marked until 24 hours after its lesson ends; a kept draft older than this is dropped. */
export const DRAFT_MAX_AGE_MS = 36 * 60 * 60 * 1000;
/** A save still waiting for the server after this long says so ("Still saving"). */
export const SLOW_SAVE_MS = 3000;

/** student id -> mark word ("Present", "Absent", ...). */
export type Marks = Record<string, string>;

export interface RegisterDraft {
  v: 1;
  sessionId: string;
  /** When the kept marks were last changed (epoch ms). */
  at: number;
  /** The marks changed on this device and not saved. */
  marks: Marks;
  /** For each of them, the mark the server held when it was changed. */
  base: Marks;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function draftKey(sessionId: string): string {
  return `${DRAFT_PREFIX}${sessionId}`;
}

/** This tab's sessionStorage, or null where it is blocked (a private window, a preview, no window). */
export function sessionStore(): StorageLike | null {
  try {
    if (typeof window === "undefined") return null;
    return window.sessionStorage;
  } catch {
    return null;
  }
}

const isMarks = (v: unknown): v is Marks =>
  !!v && typeof v === "object" && !Array.isArray(v) && Object.values(v as object).every((m) => typeof m === "string" && m !== "");

/**
 * The marks on screen that differ from the server's, with what the server held for each. Only children in
 * the server's read count (the enrolled ones). Null when nothing differs: there is nothing to keep.
 */
export function makeDraft(sessionId: string, screen: Marks, server: Marks, at: number): RegisterDraft | null {
  const marks: Marks = {};
  const base: Marks = {};
  for (const id of Object.keys(server)) {
    const mark = screen[id];
    if (typeof mark === "string" && mark !== "" && mark !== server[id]) {
      marks[id] = mark;
      base[id] = server[id];
    }
  }
  return Object.keys(marks).length > 0 ? { v: 1, sessionId, at, marks, base } : null;
}

/** A kept draft read back, or null when it is missing, malformed, for another register, or too old. */
export function parseDraft(raw: string | null, sessionId: string, now: number): RegisterDraft | null {
  if (!raw) return null;
  let d: unknown;
  try {
    d = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!d || typeof d !== "object") return null;
  const o = d as Partial<RegisterDraft>;
  if (o.v !== 1 || o.sessionId !== sessionId) return null;
  if (typeof o.at !== "number" || !Number.isFinite(o.at) || now - o.at > DRAFT_MAX_AGE_MS) return null;
  if (!isMarks(o.marks) || !o.base || typeof o.base !== "object" || Array.isArray(o.base)) return null;
  const base = o.base as Record<string, unknown>;
  const ids = Object.keys(o.marks);
  if (ids.length === 0 || !ids.every((id) => typeof base[id] === "string")) return null;
  return { v: 1, sessionId, at: o.at, marks: { ...o.marks }, base: Object.fromEntries(ids.map((id) => [id, base[id] as string])) };
}

export interface Restored {
  /** The marks to show: the server's, with every kept mark that could be put back. */
  marks: Marks;
  /** Children whose kept mark was put back (shown as not saved). */
  restored: string[];
  /** Children whose kept mark was not put back: no longer in the read, changed on the server since, or refused. */
  dropped: string[];
}

/**
 * Puts a kept draft back onto a register read that SUCCEEDED (`server` is that read). A kept mark comes back
 * only when the child is still in the read, the server still holds the mark it held when the change was made
 * (otherwise someone saved since and the server wins), it differs from the server's, and `allowed` accepts it
 * (the proof lock: a child with proof of being in class is never set Absent or Excused by any path).
 */
export function restoreDraft(
  draft: RegisterDraft | null,
  server: Marks,
  allowed: (studentId: string, mark: string) => boolean,
): Restored {
  const marks: Marks = { ...server };
  const restored: string[] = [];
  const dropped: string[] = [];
  if (!draft) return { marks, restored, dropped };
  for (const [id, mark] of Object.entries(draft.marks)) {
    if (!Object.prototype.hasOwnProperty.call(server, id)) {
      dropped.push(id);
      continue;
    }
    if (server[id] !== draft.base[id]) {
      dropped.push(id);
      continue;
    }
    if (mark === server[id]) continue;
    if (!allowed(id, mark)) {
      dropped.push(id);
      continue;
    }
    marks[id] = mark;
    restored.push(id);
  }
  return { marks, restored, dropped };
}

/** The number of kept, unsaved marks in a draft. */
export function draftCount(draft: RegisterDraft | null): number {
  return draft ? Object.keys(draft.marks).length : 0;
}

// ---------------------------------------------------------------- this tab's register state (memory)

/** What happened to the last save of a register from this tab. */
export type SaveOutcome =
  | { kind: "saving"; since: number }
  | { kind: "saved"; at: number; heldRefused: boolean }
  | { kind: "failed"; at: number; message: string };

const outcomes = new Map<string, SaveOutcome>();
const listeners = new Set<() => void>();
let version = 0;

function changed() {
  version += 1;
  for (const l of [...listeners]) {
    try {
      l();
    } catch {
      /* a listener's own failure never stops the others */
    }
  }
}

/** For useSyncExternalStore: a number that moves whenever an outcome or a kept draft changes in this tab. */
export function registerVersion(): number {
  return version;
}

export function subscribeRegister(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getOutcome(sessionId: string): SaveOutcome | null {
  return outcomes.get(sessionId) ?? null;
}

export function setOutcome(sessionId: string, outcome: SaveOutcome | null): void {
  if (outcome) outcomes.set(sessionId, outcome);
  else outcomes.delete(sessionId);
  changed();
}

/** The kept draft of a register, or null (blocked storage reads as none). */
export function readDraft(storage: StorageLike | null, sessionId: string, now: number): RegisterDraft | null {
  if (!storage) return null;
  try {
    return parseDraft(storage.getItem(draftKey(sessionId)), sessionId, now);
  } catch {
    return null;
  }
}

/** Keeps a draft, or removes the kept one when `draft` is null. Blocked storage keeps nothing and never throws. */
export function writeDraft(storage: StorageLike | null, sessionId: string, draft: RegisterDraft | null): void {
  if (storage) {
    try {
      if (draft) storage.setItem(draftKey(sessionId), JSON.stringify(draft));
      else storage.removeItem(draftKey(sessionId));
    } catch {
      /* storage full or blocked: the marks stay on screen, only the kept copy is missing */
    }
  }
  changed();
}
