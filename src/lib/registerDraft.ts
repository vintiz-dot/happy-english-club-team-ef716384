/**
 * A register's unsaved marks, kept on this device, and what happened to the last save of each register in
 * this tab (C1 TCH-DAY, R4 Minor 12: Back lost changed marks).
 *
 * The draft: `sessionStorage["hec-register-draft:v2:<userId>:<sessionId>"]` holds ONLY the marks the teacher
 * changed that the server has not taken, each with the mark the server held when it was changed. It survives
 * Back, closing the sheet and a reload of the tab; it never leaves the device and holds ids and mark words, never
 * a name. It is written on every change, cleared once the server answered a save (or when the marks are back to
 * the server's), and put back ONLY onto a read of the register that succeeded, ONLY for a child still in that
 * read whose mark the server has not changed since, and never for a mark the proof lock refuses (`allowed`).
 *
 * Whose draft (C2 TCH, QA-ENGINEERING-2): a classroom tab is shared, so the draft belongs to the person signed in
 * when it was written. The key carries their user id and so does the draft; a draft is read back only for that
 * same user, so the next teacher who signs in on the tab never sees the previous one's unsaved marks. With nobody
 * signed in nothing is kept. Drafts of the first version (`v1`, keyed by the lesson alone) are never read, and
 * `dropLegacyDrafts` removes them.
 *
 * The outcome: memory only (gone on reload, when the register's own read says what is stored), so a row on
 * the home or the attendance page can say "Saving", "Still saving", "Not saved" or "Saved at 14:32" beside
 * its roster action. "Saved" is set only after the server answered.
 *
 * Pure: imports nothing; the storage is passed in, so the suite runs it without a browser. Nothing here
 * reads or writes the database.
 */

export const DRAFT_PREFIX = "hec-register-draft:v2:";
/** The first version's keys (`hec-register-draft:v1:<sessionId>`, no user): never read, removed when seen. */
export const LEGACY_DRAFT_PREFIX = "hec-register-draft:v1:";
/** A register can be marked until 24 hours after its lesson ends; a kept draft older than this is dropped. */
export const DRAFT_MAX_AGE_MS = 36 * 60 * 60 * 1000;
/** A save still waiting for the server after this long says so ("Still saving"). */
export const SLOW_SAVE_MS = 3000;

/** student id -> mark word ("Present", "Absent", ...). */
export type Marks = Record<string, string>;

export interface RegisterDraft {
  v: 2;
  /** The person signed in when the marks were changed: the only one the draft is ever read back for. */
  userId: string;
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
  /** Web Storage has these; `dropLegacyDrafts` needs them to find the old keys (without them it removes nothing). */
  readonly length?: number;
  key?(index: number): string | null;
}

/** A usable user id: present and not blank. Nobody signed in keeps no draft. */
function signedIn(userId: string | null | undefined): userId is string {
  return typeof userId === "string" && userId.trim() !== "";
}

export function draftKey(userId: string, sessionId: string): string {
  return `${DRAFT_PREFIX}${userId}:${sessionId}`;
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
 * the server's read count (the enrolled ones). Null when nothing differs, or nobody is signed in: there is
 * nothing to keep.
 */
export function makeDraft(userId: string | null | undefined, sessionId: string, screen: Marks, server: Marks, at: number): RegisterDraft | null {
  if (!signedIn(userId)) return null;
  const marks: Marks = {};
  const base: Marks = {};
  for (const id of Object.keys(server)) {
    const mark = screen[id];
    if (typeof mark === "string" && mark !== "" && mark !== server[id]) {
      marks[id] = mark;
      base[id] = server[id];
    }
  }
  return Object.keys(marks).length > 0 ? { v: 2, userId, sessionId, at, marks, base } : null;
}

/**
 * A kept draft read back, or null when it is missing, malformed, of the first version, for another register,
 * written by another user, or too old.
 */
export function parseDraft(raw: string | null, userId: string | null | undefined, sessionId: string, now: number): RegisterDraft | null {
  if (!raw || !signedIn(userId)) return null;
  let d: unknown;
  try {
    d = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!d || typeof d !== "object") return null;
  const o = d as Partial<RegisterDraft>;
  // Never another person's marks, even under this person's key.
  if (o.v !== 2 || o.userId !== userId || o.sessionId !== sessionId) return null;
  if (typeof o.at !== "number" || !Number.isFinite(o.at) || now - o.at > DRAFT_MAX_AGE_MS) return null;
  if (!isMarks(o.marks) || !o.base || typeof o.base !== "object" || Array.isArray(o.base)) return null;
  const base = o.base as Record<string, unknown>;
  const ids = Object.keys(o.marks);
  if (ids.length === 0 || !ids.every((id) => typeof base[id] === "string")) return null;
  return { v: 2, userId, sessionId, at: o.at, marks: { ...o.marks }, base: Object.fromEntries(ids.map((id) => [id, base[id] as string])) };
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
  // `fromServer`: the message is the function's own sentence, as sent (R10 N4). Absent reads as the app's words.
  // `refused` (C10 TCH, R13 N2): the server answered with a decision (refusedByServer), so sending the same marks again
  // cannot help. Absent reads as a fault (no answer, a 5xx): Try again is the thing to do. `sent`: the marks that save
  // sent (ids and mark words, memory only), so the register can tell whether the marks on screen are still the refused
  // ones, also when it is opened again in this tab.
  | { kind: "failed"; at: number; message: string; fromServer?: boolean; refused?: boolean; sent?: Marks };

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

/**
 * The outcomes (a save's "Saved at 14:32", "Not saved") belong to the person signed in, as the kept marks do (R6
 * Minor 12): when the signed-in person changes on this tab (sign-out, another teacher), every outcome goes. The first
 * call only records who is here. Memory only.
 */
let outcomeOwner: string | null | undefined;
export function bindOutcomesTo(userId: string | null | undefined): void {
  const who = userId ?? null;
  // A person arriving (null to an id, while the session loads) keeps what is there; a person leaving or replaced clears it.
  if (outcomeOwner && outcomeOwner !== who && outcomes.size > 0) {
    outcomes.clear();
    changed();
  }
  outcomeOwner = who;
}

export function setOutcome(sessionId: string, outcome: SaveOutcome | null): void {
  if (outcome) outcomes.set(sessionId, outcome);
  else outcomes.delete(sessionId);
  changed();
}

/**
 * The kept draft of a register for the person signed in, or null (blocked storage, nobody signed in, or a draft
 * that is not theirs reads as none).
 */
export function readDraft(storage: StorageLike | null, userId: string | null | undefined, sessionId: string, now: number): RegisterDraft | null {
  if (!storage || !signedIn(userId)) return null;
  try {
    return parseDraft(storage.getItem(draftKey(userId, sessionId)), userId, sessionId, now);
  } catch {
    return null;
  }
}

/**
 * Keeps a draft for the person signed in, or removes theirs when `draft` is null. Blocked storage keeps nothing and
 * never throws; nobody signed in, or a draft written for someone else, is never kept.
 *
 * The rows on the home and the attendance page are told only when what they show changes: the number of kept
 * marks of this register (C2 TCH, R5 Minor 6: a tap that only changes WHICH mark a child has re-rendered the whole
 * attendance page).
 */
export function writeDraft(storage: StorageLike | null, userId: string | null | undefined, sessionId: string, draft: RegisterDraft | null): void {
  if (!storage || !signedIn(userId)) return;
  if (draft && (draft.userId !== userId || draft.sessionId !== sessionId)) return;
  const now = Date.now();
  const before = draftCount(readDraft(storage, userId, sessionId, now));
  try {
    if (draft) storage.setItem(draftKey(userId, sessionId), JSON.stringify(draft));
    else storage.removeItem(draftKey(userId, sessionId));
  } catch {
    /* storage full or blocked: the marks stay on screen, only the kept copy is missing */
  }
  if (draftCount(readDraft(storage, userId, sessionId, now)) !== before) changed();
}

/**
 * Removes every draft of the first version (`hec-register-draft:v1:<sessionId>`, kept without a user, so any
 * teacher signing in on the tab could have been shown it). Returns how many were removed. Never throws.
 */
export function dropLegacyDrafts(storage: StorageLike | null): number {
  if (!storage || typeof storage.key !== "function") return 0;
  try {
    const old: string[] = [];
    const n = typeof storage.length === "number" ? storage.length : 0;
    for (let i = 0; i < n; i += 1) {
      const k = storage.key(i);
      if (k && k.startsWith(LEGACY_DRAFT_PREFIX)) old.push(k);
    }
    for (const k of old) storage.removeItem(k);
    return old.length;
  } catch {
    return 0;
  }
}
