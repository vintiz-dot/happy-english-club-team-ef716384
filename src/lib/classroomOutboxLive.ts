/**
 * The classroom outbox (src/lib/classroomOutbox.ts) bound to this browser: localStorage, the Supabase client,
 * a timer for each call, and one sender per person across the tabs of this browser.
 *
 * - `keepOrSendPoints` / `keepOrSendAttendance`: a tap made in class (awardPoints with `allowOffline`, the
 *   student popover's attendance buttons).
 * - `sendWaitingTaps`: sends the kept taps of the person signed in; ClassroomOutbox (mounted once in App)
 *   calls it every RETRY_EVERY_MS while taps wait, when the browser is back online and when the tab is shown.
 * - `OUTBOX_EVENT`: fired on this window whenever the kept taps may have changed (other tabs see the
 *   `storage` event).
 */
import { supabase } from "@/integrations/supabase/client";
import { functionRefusalText } from "@/lib/moneyGuard";
import {
  SEND_WAIT_MS,
  TAP_WAIT_MS,
  drainOutbox,
  sendOrKeep,
  type Answer,
  type AttendanceStatus,
  type AttendanceTap,
  type DrainResult,
  type OutboxDeps,
  type PointsTap,
  type StorageLike,
  type TapResult,
} from "@/lib/classroomOutbox";

export const OUTBOX_EVENT = "hec-classroom-outbox";

export function outboxStorage(): StorageLike | null {
  try {
    return typeof window !== "undefined" && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function notifyOutbox(detail?: DrainResult): void {
  if (typeof window === "undefined") return;
  try {
    window.dispatchEvent(new CustomEvent(OUTBOX_EVENT, { detail }));
  } catch {
    /* nothing listens */
  }
}

/** An id made on this device (crypto.randomUUID where there is one). */
export function newRowId(): string {
  const c = typeof globalThis !== "undefined" ? (globalThis.crypto as Crypto | undefined) : undefined;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  const b = new Uint8Array(16);
  if (c && typeof c.getRandomValues === "function") c.getRandomValues(b);
  else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/**
 * When this page last saw the server give no answer. For QUIET_FOR_MS after that, every wait is cut to
 * QUIET_WAIT_MS: a frozen server answers nothing, so the page moves on to this device's copies sooner (a reload
 * during a freeze opens the class in seconds, not in three 10-second waits one after the other). A tap sent in
 * that time is kept on this device as soon as its short wait ends, and sent again; sending it twice stores it once.
 */
let lastNoAnswerAt = 0;
const QUIET_FOR_MS = 45_000;
const QUIET_WAIT_MS = 4_000;

export function noteNoAnswer(): void {
  lastNoAnswerAt = Date.now();
}

/** `ms`, or QUIET_WAIT_MS when the server gave no answer a moment ago. */
export function waitFor(ms: number): number {
  return Date.now() - lastNoAnswerAt < QUIET_FOR_MS ? Math.min(ms, QUIET_WAIT_MS) : ms;
}

/** A signal that stops a request after `ms` (shorter while the server is not answering: waitFor). */
export function waitSignal(requestedMs: number): AbortSignal {
  return timeoutSignal(waitFor(requestedMs));
}

/** A signal that stops a request after exactly `ms`. */
export function timeoutSignal(ms: number): AbortSignal {
  const timeout = (AbortSignal as unknown as { timeout?: (ms: number) => AbortSignal }).timeout;
  if (typeof timeout === "function") return timeout.call(AbortSignal, ms);
  const ctl = new AbortController();
  setTimeout(() => ctl.abort(), ms);
  return ctl.signal;
}

/**
 * A read or write that got no answer from the database, as supabase-js reports it: PostgREST always answers
 * with a code (a refusal, a missing column...), so an error with no code never came from it (the request
 * failed, was stopped after its wait, or Cloudflare answered 522 with a web page). PGRST000-003 are
 * PostgREST's own "cannot reach the database". A function call that never completed is a FunctionsFetchError.
 */
export function gotNoAnswer(error: unknown): boolean {
  const no = isNoAnswer(error);
  if (no) noteNoAnswer();
  return no;
}

function isNoAnswer(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const e = error as { code?: unknown; name?: unknown; message?: unknown };
  if (e.name === "FunctionsFetchError" || e.name === "AbortError" || e.name === "TimeoutError") return true;
  // postgrest-js words a request that never completed as "<name>: <message>" and copies the browser error's own
  // code, which for a stopped request is a DOMException's small number (20 AbortError, 23 TimeoutError), not a
  // PostgREST code: 9 Dec check, a role read stopped after its wait came back as code "23".
  if (typeof e.message === "string" && /^(AbortError|TimeoutError|TypeError|FetchError)\b/.test(e.message)) return true;
  if (typeof e.code === "string" && /^\d{1,2}$/.test(e.code)) return true;
  if (typeof e.code === "string" && /^PGRST00[0-3]$/.test(e.code)) return true;
  if (typeof e.code === "string" && e.code.trim() !== "") return false;
  return true;
}

const deps: OutboxDeps = {
  async insertIgnoringRepeats(table, rows, waitMs): Promise<Answer> {
    try {
      // Each table named as itself (scripts/pgtest/money-write-paths: no writes through a variable table name).
      const signal = waitSignal(waitMs);
      const { error, status } =
        table === "skill_assessments"
          ? await supabase.from("skill_assessments").upsert(rows as never, { onConflict: "id", ignoreDuplicates: true }).abortSignal(signal)
          : await supabase.from("point_transactions").upsert(rows as never, { onConflict: "id", ignoreDuplicates: true }).abortSignal(signal);
      if (!error) return { ok: true };
      const code = typeof status === "number" ? status : 0;
      if (code === 0 || code >= 500) noteNoAnswer();
      return { ok: false, status: code, message: String(error.message || "") };
    } catch (e) {
      noteNoAnswer();
      return { ok: false, status: 0, message: e instanceof Error ? e.message : "No answer from the server" };
    }
  },
  async markAttendance(body, waitMs): Promise<Answer> {
    try {
      const { data, error } = await supabase.functions.invoke("mark-attendance", { body, signal: waitSignal(waitMs) });
      if (error) {
        const name = (error as { name?: string }).name;
        const status =
          name === "FunctionsFetchError"
            ? 0
            : name === "FunctionsRelayError"
              ? 503
              : Number((error as { context?: { status?: unknown } }).context?.status) || 0;
        if (status === 0 || status >= 500) noteNoAnswer();
        const message = status === 0 ? "No answer from the server" : await functionRefusalText(error, "Attendance was not saved");
        return { ok: false, status, message };
      }
      if (data && typeof data === "object" && typeof (data as { error?: unknown }).error === "string") {
        return { ok: false, status: 200, message: (data as { error: string }).error };
      }
      return { ok: true, data };
    } catch (e) {
      noteNoAnswer();
      return { ok: false, status: 0, message: e instanceof Error ? e.message : "No answer from the server" };
    }
  },
};

async function afterTap(result: TapResult): Promise<TapResult> {
  if (result.kind === "kept") {
    notifyOutbox();
    // The server may be back already (this tap joined older ones without trying): try now rather than at the
    // next round, unless a round has just run.
    if (Date.now() - lastRunAt > 10_000) void sendWaitingTaps();
  }
  return result;
}

export async function keepOrSendPoints(tap: PointsTap): Promise<TapResult> {
  return afterTap(await sendOrKeep(outboxStorage(), tap, deps, waitFor(TAP_WAIT_MS)));
}

export async function keepOrSendAttendance(o: {
  userId: string;
  classId: string;
  sessionId: string;
  studentId: string;
  status: AttendanceStatus;
}): Promise<TapResult> {
  const tap: AttendanceTap = { kind: "attendance", id: newRowId(), at: Date.now(), tries: 0, ...o };
  return afterTap(await sendOrKeep(outboxStorage(), tap, deps, waitFor(TAP_WAIT_MS)));
}

/** The user id of the session kept in this browser, without waiting long for a sign-in renewal. */
async function sessionUserId(waitMs = 10_000): Promise<string | null> {
  try {
    const got = await Promise.race([
      supabase.auth.getSession(),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), waitMs)),
    ]);
    if (!got || got.error) return null;
    return got.data.session?.user?.id ?? null;
  } catch {
    return null;
  }
}

let running: Promise<DrainResult | null> | null = null;
let lastRunAt = 0;

/**
 * Send the kept taps of the person signed in, oldest first (one run at a time in this tab, and one tab at a
 * time where the browser has Web Locks). Only with a live session of that same person: a tap is never sent
 * with no sign-in (the server would refuse it as nobody's and it would be lost).
 *
 * `fresh` ("Send now", back online): when a run is already waiting on a server that went quiet, one more run
 * starts as soon as it ends, so the press is not answered by an attempt made before it.
 * `unlessRecent` (the timer): nothing when a run is going or one ended less than this many ms ago.
 */
export function sendWaitingTaps(o: { fresh?: boolean; unlessRecent?: number } = {}): Promise<DrainResult | null> {
  if (o.unlessRecent && (running || Date.now() - lastRunAt < o.unlessRecent)) return Promise.resolve(null);
  if (running) {
    if (!o.fresh) return running;
    return running.then(() => sendWaitingTaps());
  }
  running = (async () => {
    const userId = await sessionUserId();
    if (!userId) return null;
    const run = () => drainOutbox(outboxStorage(), userId, deps, { waitMs: waitFor(SEND_WAIT_MS) });
    const locks = typeof navigator !== "undefined" ? (navigator as Navigator & { locks?: LockManager }).locks : undefined;
    if (locks && typeof locks.request === "function") {
      return await locks.request(`hec-classroom-outbox:${userId}`, { ifAvailable: true }, async (lock) => (lock ? run() : null));
    }
    return await run();
  })()
    .catch(() => null)
    .then((result) => {
      running = null;
      lastRunAt = Date.now();
      notifyOutbox(result ?? undefined);
      return result;
    });
  return running;
}
