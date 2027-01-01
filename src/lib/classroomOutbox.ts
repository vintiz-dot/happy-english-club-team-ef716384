/**
 * Classroom taps kept on this device while the server does not answer (9 Dec 2026, the owner's choice
 * "Classroom works offline", after the 6-8 Dec lesson-time freezes of the free database server).
 *
 * A point or an attendance mark given in class is sent as before. When no answer comes back (a dropped
 * connection, a frozen server: 522 or any 5xx, nothing within TAP_WAIT_MS, a sign-in that could not be
 * renewed), the same tap is kept here and sent again by itself, oldest first, until the server takes it or
 * refuses it. While anything is waiting, a new tap joins the queue without trying first, so taps reach the
 * server in the order they were made (a Late given after a Present stays a Late).
 *
 * Sending twice never gives twice. Each point row carries an id made on this device and is sent as
 * "insert, and ignore a row whose id is already there" (on conflict (id) do nothing), so a tap whose answer
 * was lost, but which the server did save, is not saved again. An attendance mark sets a status, so sending
 * it again sets the same status.
 *
 * A mark somebody else saved after the tap was made stands (2 Jan 2027): the tap says how long ago it was made.
 *
 * Whose taps: the key carries the user id (`hec-classroom-outbox:v1:<userId>`) and so does every tap; only
 * that person's session sends them, so a teacher who signs in after another on the same laptop never sends
 * the previous one's taps. A tap holds ids, the points and the award's words, never a child's name.
 *
 * Pure: imports nothing. The storage and the two server calls are passed in, so
 * scripts/classroomOutbox.test.ts runs all of it without a browser or a server.
 */

export const OUTBOX_PREFIX = "hec-classroom-outbox:v1:";
/** A tap in class waits this long for the server before it is kept on the device. */
export const TAP_WAIT_MS = 8_000;
/** A kept tap, sent again in the background, waits this long. */
export const SEND_WAIT_MS = 15_000;
/** How often kept taps are tried again while any are waiting. */
export const RETRY_EVERY_MS = 15_000;

/** An attendance tap older than this is not sent any more; the teacher is told (2 Jan 2027). */
export const ATTENDANCE_MAX_AGE_MS = 36 * 60 * 60 * 1000;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** One row as it is inserted. `id` is made on this device. */
export type Row = { id: string } & Record<string, unknown>;

export type AttendanceStatus = "Present" | "Late" | "Absent";

interface TapBase {
  /** The tap's own id (for points: the first point row's id). */
  id: string;
  /** The person signed in when the tap was made: the only one it is ever sent for. */
  userId: string;
  classId: string;
  /** When the tap was made (epoch ms). */
  at: number;
  /** How many times it was sent without an answer. */
  tries: number;
  lastTryAt?: number;
  /** The server answered and did not take it: kept to be read, never sent again. */
  refused?: { at: number; message: string };
}

export interface PointsTap extends TapBase {
  kind: "points";
  /** The award in words ("Quick award +5", "Speaking"), for the note on screen. */
  label: string;
  points: number;
  studentIds: string[];
  /** skill_assessments rows (sent first, as awardPoints always did); may be empty. */
  skillRows: Row[];
  /** point_transactions rows. */
  pointRows: Row[];
}

export interface AttendanceTap extends TapBase {
  kind: "attendance";
  sessionId: string;
  studentId: string;
  status: AttendanceStatus;
}

export type Tap = PointsTap | AttendanceTap;

/**
 * What a server call came back with. `status` 0 means no answer at all (the request failed or was stopped
 * after its wait); `data` is the answer's body where there is one (mark-attendance's).
 */
export type Answer = { ok: true; data?: unknown } | { ok: false; status: number; message: string };

export type Outcome =
  | { kind: "saved"; data?: unknown }
  /** No answer, or an answer that says "try later": keep it and send it again. */
  | { kind: "later"; why: string }
  /** The server answered and did not take it: sending the same again gets the same answer. */
  | { kind: "refused"; message: string };

export interface OutboxDeps {
  /** Insert rows, ignoring any whose id is already stored. */
  insertIgnoringRepeats(table: "skill_assessments" | "point_transactions", rows: Row[], waitMs: number): Promise<Answer>;
  /** mark-attendance for one child. `madeAgoMs`: how long ago it was tapped; a mark saved since then stands. */
  markAttendance(body: { sessionId: string; studentId: string; status: AttendanceStatus; madeAgoMs: number }, waitMs: number): Promise<Answer>;
}

export function outboxKey(userId: string): string {
  return `${OUTBOX_PREFIX}${userId}`;
}

function signedIn(userId: string | null | undefined): userId is string {
  return typeof userId === "string" && userId.trim() !== "";
}

function isRow(v: unknown): v is Row {
  return !!v && typeof v === "object" && typeof (v as { id?: unknown }).id === "string" && (v as Row).id !== "";
}

function isTap(v: unknown, userId: string): v is Tap {
  if (!v || typeof v !== "object") return false;
  const t = v as Record<string, unknown>;
  if (typeof t.id !== "string" || t.id === "" || t.userId !== userId) return false;
  if (typeof t.classId !== "string" || typeof t.at !== "number" || typeof t.tries !== "number") return false;
  if (t.kind === "points") {
    return (
      typeof t.label === "string" &&
      typeof t.points === "number" &&
      Array.isArray(t.studentIds) &&
      Array.isArray(t.skillRows) &&
      t.skillRows.every(isRow) &&
      Array.isArray(t.pointRows) &&
      t.pointRows.length > 0 &&
      t.pointRows.every(isRow)
    );
  }
  if (t.kind === "attendance") {
    return (
      typeof t.sessionId === "string" &&
      t.sessionId !== "" &&
      typeof t.studentId === "string" &&
      t.studentId !== "" &&
      (t.status === "Present" || t.status === "Late" || t.status === "Absent")
    );
  }
  return false;
}

/** This person's kept taps, oldest first. Anything malformed, or someone else's, is left out. Never throws. */
export function readOutbox(storage: StorageLike | null | undefined, userId: string | null | undefined): Tap[] {
  if (!storage || !signedIn(userId)) return [];
  try {
    const raw = storage.getItem(outboxKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((t) => isTap(t, userId)).sort((a, b) => a.at - b.at);
  } catch {
    return [];
  }
}

function writeOutbox(storage: StorageLike, userId: string, taps: Tap[]): boolean {
  try {
    if (taps.length === 0) storage.removeItem(outboxKey(userId));
    else storage.setItem(outboxKey(userId), JSON.stringify(taps));
    return true;
  } catch {
    return false;
  }
}

/** Taps still to send (not refused), oldest first. */
export function waitingTaps(taps: Tap[]): Tap[] {
  return taps.filter((t) => !t.refused);
}

export function refusedTaps(taps: Tap[]): Tap[] {
  return taps.filter((t) => !!t.refused);
}

/**
 * Keep a tap. An attendance mark replaces a waiting mark for the same child in the same lesson (only the last
 * one counts, and it stays in its own place in the order). False when it could not be kept (no storage, storage
 * full or blocked): the caller then says the tap was not saved.
 */
export function keepTap(storage: StorageLike | null | undefined, tap: Tap): boolean {
  if (!storage || !signedIn(tap.userId) || !isTap(tap, tap.userId)) return false;
  let taps = readOutbox(storage, tap.userId).filter((t) => t.id !== tap.id);
  if (tap.kind === "attendance") {
    taps = taps.filter(
      (t) => !(t.kind === "attendance" && !t.refused && t.sessionId === tap.sessionId && t.studentId === tap.studentId),
    );
  }
  taps.push(tap);
  taps.sort((a, b) => a.at - b.at);
  return writeOutbox(storage, tap.userId, taps);
}

function update(storage: StorageLike, userId: string, id: string, change: (t: Tap) => Tap | null): boolean {
  const taps = readOutbox(storage, userId);
  const next: Tap[] = [];
  let found = false;
  for (const t of taps) {
    if (t.id !== id) { next.push(t); continue; }
    found = true;
    const c = change(t);
    if (c) next.push(c);
  }
  return found ? writeOutbox(storage, userId, next) : true;
}

export function dropTap(storage: StorageLike, userId: string, id: string): boolean {
  return update(storage, userId, id, () => null);
}

/** Remove every refused tap (the teacher read them and dismissed them). */
export function dropRefused(storage: StorageLike, userId: string): boolean {
  return writeOutbox(storage, userId, waitingTaps(readOutbox(storage, userId)));
}

/**
 * What an answer means for a kept tap. No answer (status 0), a server fault (5xx, Cloudflare's 52x), "timed out"
 * (408), "too many" (429) and "sign in again" (401: the sign-in could not be renewed while the server was down)
 * all mean: send it again later. Any other 4xx, or a 2xx whose body says it failed, is the server's decision.
 */
export function outcomeOf(a: Answer): Outcome {
  if (a.ok) return { kind: "saved", data: (a as { data?: unknown }).data };
  const f = a as { ok: false; status: number; message: string };
  const s = f.status;
  const later = !Number.isFinite(s) || s === 0 || s >= 500 || s === 401 || s === 408 || s === 429;
  const message = (f.message || "").trim() || (later ? "No answer from the server" : "The server did not take it");
  return later ? { kind: "later", why: message } : { kind: "refused", message };
}

/** Send one tap: points (skill row first, then the point rows) or one attendance mark. Never throws. */
export async function sendTap(tap: Tap, deps: OutboxDeps, waitMs: number, now: number = Date.now()): Promise<Outcome> {
  try {
    if (tap.kind === "points") {
      if (tap.skillRows.length > 0) {
        const skill = outcomeOf(await deps.insertIgnoringRepeats("skill_assessments", tap.skillRows, waitMs));
        if (skill.kind !== "saved") return skill;
      }
      return outcomeOf(await deps.insertIgnoringRepeats("point_transactions", tap.pointRows, waitMs));
    }
    return outcomeOf(
      await deps.markAttendance({ sessionId: tap.sessionId, studentId: tap.studentId, status: tap.status, madeAgoMs: Math.max(0, now - tap.at) }, waitMs),
    );
  } catch (e) {
    return { kind: "later", why: e instanceof Error ? e.message : "No answer from the server" };
  }
}

export type TapResult =
  | { kind: "saved"; data?: unknown }
  /** Kept on this device; it will be sent by itself. */
  | { kind: "kept" }
  | { kind: "refused"; message: string }
  /** No answer AND it could not be kept (storage blocked): the server may or may not have it. */
  | { kind: "unknown"; why: string };

/**
 * A tap made in class. While other taps wait, it joins them without trying (the order stays the order they were
 * made). Otherwise it is sent; with no answer it is kept, with the same ids, and sent again later.
 */
export async function sendOrKeep(
  storage: StorageLike | null | undefined,
  tap: Tap,
  deps: OutboxDeps,
  waitMs: number = TAP_WAIT_MS,
): Promise<TapResult> {
  if (waitingTaps(readOutbox(storage, tap.userId)).length > 0 && keepTap(storage, tap)) return { kind: "kept" };
  const outcome = await sendTap(tap, deps, waitMs);
  if (outcome.kind === "saved") return { kind: "saved", data: outcome.data };
  if (outcome.kind === "refused") return { kind: "refused", message: outcome.message };
  if (keepTap(storage, tap)) return { kind: "kept" };
  return { kind: "unknown", why: outcome.why };
}

export interface DrainResult {
  sent: Tap[];
  refused: Tap[];
  /** Stopped on a tap that got no answer (still waiting). */
  stopped: boolean;
  /** Taps still waiting after this run. */
  waiting: number;
}

/**
 * Send this person's waiting taps, oldest first, one at a time. Stops at the first tap with no answer (the
 * server is still away; the rest would wait too, and sending later ones first would change the order). A
 * refused tap is marked and the next one goes.
 */
export async function drainOutbox(
  storage: StorageLike | null | undefined,
  userId: string | null | undefined,
  deps: OutboxDeps,
  o: { waitMs?: number; now?: () => number } = {},
): Promise<DrainResult> {
  const result: DrainResult = { sent: [], refused: [], stopped: false, waiting: 0 };
  if (!storage || !signedIn(userId)) return result;
  const now = o.now ?? (() => Date.now());
  const waitMs = o.waitMs ?? SEND_WAIT_MS;
  const tried = new Set<string>();
  for (;;) {
    const next = waitingTaps(readOutbox(storage, userId)).find((t) => !tried.has(t.id));
    if (!next) break;
    tried.add(next.id);
    const outcome: Outcome =
      next.kind === "attendance" && now() - next.at > ATTENDANCE_MAX_AGE_MS
        ? { kind: "refused", message: "More than 36 hours old, so it was not sent. Check the register" }
        : await sendTap(next, deps, waitMs, now());
    if (outcome.kind === "saved") {
      dropTap(storage, userId, next.id);
      result.sent.push(next);
    } else if (outcome.kind === "refused") {
      const at = now();
      update(storage, userId, next.id, (t) => ({ ...t, refused: { at, message: outcome.message } }));
      result.refused.push({ ...next, refused: { at, message: outcome.message } });
    } else {
      const at = now();
      update(storage, userId, next.id, (t) => ({ ...t, tries: t.tries + 1, lastTryAt: at }));
      result.stopped = true;
      break;
    }
  }
  result.waiting = waitingTaps(readOutbox(storage, userId)).length;
  return result;
}

/** "3 taps" / "1 tap". */
export function tapsWord(n: number): string {
  return n === 1 ? "1 tap" : `${n}\u00a0taps`;
}

/** The note on screen while taps wait. */
export function waitingWords(n: number, o: { sending?: boolean } = {}): { title: string; body: string } {
  return {
    title: `${tapsWord(n)} saved on this device`,
    body: o.sending
      ? "Sending them now."
      : "The server is not answering. They will be sent by themselves as soon as it does. You can keep teaching.",
  };
}

/** What one refused tap was, in words (no names are kept). */
export function refusedWords(t: Tap): string {
  const message = (t.refused?.message ?? "").replace(/[.\s]+$/, "");
  const what =
    t.kind === "points"
      ? `${t.label} (${t.points > 0 ? `+${t.points}` : t.points}) for ${t.studentIds.length === 1 ? "1 child" : `${t.studentIds.length} children`}`
      : `Attendance mark ${t.status}`;
  return `${what}: ${message}.`;
}

/** The toast after kept taps were sent. */
export function sentWords(n: number): string {
  return n === 1 ? "The tap saved on this device was sent." : `The ${n} taps saved on this device were sent.`;
}

/** The toast for a tap kept instead of sent. */
export const KEPT_TITLE = "Saved on this device";
export const KEPT_BODY = "The server is not answering. It will be sent by itself as soon as it does.";
