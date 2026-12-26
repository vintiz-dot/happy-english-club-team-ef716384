/**
 * Teaching Assistant 48-hour lesson material expiry rules (owner, 26 Dec 2026):
 *   - A TA only sees the current lesson pack, lesson deck/book, and lesson resources for an assigned lesson starting
 *     at 00:00 (Asia/Ho_Chi_Minh) on the lesson's own day, and expiring 48 hours after the lesson ends.
 *   - Future lessons (tomorrow and beyond) are never open; lessons more than 48 hours past end_time are wiped from
 *     both server access and browser/device cache.
 *
 * Pure module (imports nothing) so unit suites and pgtest harnesses run the exact same arithmetic as the browser.
 */

export const TA_WINDOW_HOURS = 48;
export const TA_WINDOW_MS = TA_WINDOW_HOURS * 3_600_000;
/** Asia/Ho_Chi_Minh is UTC+7 year-round (no daylight saving). */
export const HANOI_OFFSET_MS = 7 * 3_600_000;

export const TA_CACHE_PREFIX = "hec-ta-material-window:v1:";
export const MATERIALS_LAST_CLASS_KEY = "hec-materials-last-class";

export interface TaLessonTimingInput {
  id?: string;
  class_id?: string;
  date: string;
  start_time?: string | null;
  end_time?: string | null;
  status?: string | null;
}

export interface TaLessonBounds {
  /** 00:00:00 Asia/Ho_Chi_Minh on `lesson.date`, as real UTC epoch ms. */
  opensAtUtcMs: number;
  /** `lesson.date + end_time` Asia/Ho_Chi_Minh, as real UTC epoch ms. */
  endsAtUtcMs: number;
  /** 48 hours after `endsAtUtcMs`, as real UTC epoch ms. */
  expiresAtUtcMs: number;
}

export type TaWindowState = "canceled" | "upcoming" | "active" | "expired";

export interface TaWindowStatus extends TaLessonBounds {
  open: boolean;
  state: TaWindowState;
  remainingMs: number;
}

function parseIsoDate(iso: string): { y: number; m: number; d: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((iso ?? "").trim());
  if (!m) return null;
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return { y, m: mo, d };
}

function parseClockHms(clock?: string | null): { h: number; m: number; s: number } {
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec((clock ?? "").trim());
  if (!m) return { h: 23, m: 59, s: 59 };
  const h = Number(m[1]), mi = Number(m[2]), s = Number(m[3] ?? 0);
  if (h < 0 || h > 23 || mi < 0 || mi > 59 || s < 0 || s > 59) return { h: 23, m: 59, s: 59 };
  return { h, m: mi, s };
}

/** Current YYYY-MM-DD on the Hanoi clock from a real UTC epoch timestamp. */
export function nowHanoiDateKey(nowUtcMs = Date.now()): string {
  const d = new Date(nowUtcMs + HANOI_OFFSET_MS);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Shift an ISO YYYY-MM-DD date by `deltaDays` days without host-timezone drift. */
export function shiftIsoDays(isoDate: string, deltaDays: number): string {
  const p = parseIsoDate(isoDate);
  if (!p) return isoDate;
  const d = new Date(Date.UTC(p.y, p.m - 1, p.d + deltaDays));
  return d.toISOString().slice(0, 10);
}

/** Convert a Hanoi wall-clock stamp ("YYYY-MM-DDTHH:MM:SS") returned by SQL into real UTC epoch ms. */
export function hanoiStampToUtcMs(stamp?: string | null): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec((stamp ?? "").trim());
  if (!m) return null;
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] ?? 0)) - HANOI_OFFSET_MS;
}

/** Exact UTC epoch boundaries for a lesson's 48-hour TA window (matches SQL `ta_session_expires_at`). */
export function taLessonBoundsUtcMs(lesson: Pick<TaLessonTimingInput, "date" | "end_time">): TaLessonBounds | null {
  const d = parseIsoDate(lesson.date);
  if (!d) return null;
  const end = parseClockHms(lesson.end_time);
  const opensAtUtcMs = Date.UTC(d.y, d.m - 1, d.d, 0, 0, 0) - HANOI_OFFSET_MS;
  const endsAtUtcMs = Date.UTC(d.y, d.m - 1, d.d, end.h, end.m, end.s) - HANOI_OFFSET_MS;
  const expiresAtUtcMs = endsAtUtcMs + TA_WINDOW_MS;
  return { opensAtUtcMs, endsAtUtcMs, expiresAtUtcMs };
}

/** Evaluate whether a lesson is currently open to an assigned TA at `nowUtcMs`. */
export function taLessonWindow(lesson: TaLessonTimingInput, nowUtcMs = Date.now()): TaWindowStatus | null {
  const bounds = taLessonBoundsUtcMs(lesson);
  if (!bounds) return null;
  if ((lesson.status ?? "").toLowerCase() === "canceled" || (lesson.status ?? "").toLowerCase() === "cancelled") {
    return { ...bounds, open: false, state: "canceled", remainingMs: 0 };
  }
  if (nowUtcMs < bounds.opensAtUtcMs) {
    return { ...bounds, open: false, state: "upcoming", remainingMs: 0 };
  }
  if (nowUtcMs > bounds.expiresAtUtcMs) {
    return { ...bounds, open: false, state: "expired", remainingMs: 0 };
  }
  return {
    ...bounds,
    open: true,
    state: "active",
    remainingMs: bounds.expiresAtUtcMs - nowUtcMs,
  };
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Human-readable Hanoi expiry badge copy for a TA's active lesson pack or resource. */
export function taExpiryLabel(expiresAtUtcMs: number, nowUtcMs = Date.now()): string {
  const rem = expiresAtUtcMs - nowUtcMs;
  if (!Number.isFinite(rem) || rem <= 0) return "Expired · wiped after 48h";
  const hanoiExp = new Date(expiresAtUtcMs + HANOI_OFFSET_MS);
  const expDateKey = hanoiExp.toISOString().slice(0, 10);
  const todayKey = nowHanoiDateKey(nowUtcMs);
  const tomorrowKey = shiftIsoDays(todayKey, 1);
  const hh = String(hanoiExp.getUTCHours()).padStart(2, "0");
  const mm = String(hanoiExp.getUTCMinutes()).padStart(2, "0");
  const when =
    expDateKey === todayKey
      ? `today ${hh}:${mm}`
      : expDateKey === tomorrowKey
        ? `tomorrow ${hh}:${mm}`
        : `${DAYS[hanoiExp.getUTCDay()]} ${hanoiExp.getUTCDate()} ${MONTHS[hanoiExp.getUTCMonth()]} ${hh}:${mm}`;

  const totalMins = Math.max(1, Math.ceil(rem / 60_000));
  if (totalMins < 60) {
    return `Available ${totalMins} min · wiped ${when}`;
  }
  const hours = Math.ceil(rem / 3_600_000);
  return `Available ${hours}h · wiped ${when}`;
}

export interface TaResourceCandidate {
  id: string;
  session_id?: string | null;
  class_ids?: string[];
  created_at: string;
  updated_at?: string | null;
}

/**
 * Client-side mirror of SQL `ta_may_read_resource`:
 *   - If `resource.session_id` is set, that session must be one of the TA's currently active 48h lessons.
 *   - Otherwise, the resource must belong to a class with an active 48h TA lesson AND have been added/updated
 *     within the last 48 hours (or within 24 hours before that active lesson's date while preparing it).
 */
export function taMayReadResource(
  resource: TaResourceCandidate,
  lessons: Array<TaLessonTimingInput & { id: string; class_id: string }>,
  nowUtcMs = Date.now(),
): { allowed: boolean; expiresAtUtcMs: number | null; sessionId: string | null } {
  const active = lessons
    .map((l) => ({ lesson: l, win: taLessonWindow(l, nowUtcMs) }))
    .filter((x): x is { lesson: TaLessonTimingInput & { id: string; class_id: string }; win: TaWindowStatus } => !!x.win?.open);

  if (active.length === 0) return { allowed: false, expiresAtUtcMs: null, sessionId: null };

  if (resource.session_id) {
    const hit = active.find((x) => x.lesson.id === resource.session_id);
    if (!hit) return { allowed: false, expiresAtUtcMs: null, sessionId: null };
    return { allowed: true, expiresAtUtcMs: hit.win.expiresAtUtcMs, sessionId: hit.lesson.id };
  }

  const classSet = new Set(resource.class_ids ?? []);
  if (classSet.size === 0) return { allowed: false, expiresAtUtcMs: null, sessionId: null };

  const createdMs = Date.parse(resource.created_at);
  const updatedMs = resource.updated_at ? Date.parse(resource.updated_at) : NaN;
  const resMs = Math.max(Number.isFinite(createdMs) ? createdMs : 0, Number.isFinite(updatedMs) ? updatedMs : 0);
  if (resMs <= 0) return { allowed: false, expiresAtUtcMs: null, sessionId: null };

  let bestExpiry: number | null = null;
  let bestSessionId: string | null = null;
  for (const { lesson, win } of active) {
    if (!classSet.has(lesson.class_id)) continue;
    const inRecency = resMs >= nowUtcMs - TA_WINDOW_MS || resMs >= win.opensAtUtcMs - 24 * 3_600_000;
    if (!inRecency) continue;
    if (bestExpiry === null || win.expiresAtUtcMs > bestExpiry) {
      bestExpiry = win.expiresAtUtcMs;
      bestSessionId = lesson.id;
    }
  }
  return bestExpiry !== null
    ? { allowed: true, expiresAtUtcMs: bestExpiry, sessionId: bestSessionId }
    : { allowed: false, expiresAtUtcMs: null, sessionId: null };
}

/** Cap signed storage download URLs for TAs so a link never outlives the 48-hour expiry window. */
export function taSignedUrlTtlSeconds(expiresAtUtcMs: number | null, nowUtcMs = Date.now()): number {
  if (expiresAtUtcMs === null) return 0;
  const remSec = Math.floor((expiresAtUtcMs - nowUtcMs) / 1000);
  if (remSec <= 0) return 0;
  return Math.max(15, Math.min(300, remSec));
}

export interface StorageLike {
  readonly length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

interface TrackedTaWindowStore {
  sessions: Record<string, { classId: string; expiresAtUtcMs: number }>;
}

/**
 * Tracks active 48h TA sessions in browser storage and wipes expired footprints (`hec-materials-last-class` and
 * expired session entries) as soon as a lesson's 48-hour window closes.
 */
export function wipeExpiredTaMaterialCache(
  storage: StorageLike | null | undefined,
  userId: string | null | undefined,
  lessons: Array<TaLessonTimingInput & { id: string; class_id: string }>,
  nowUtcMs = Date.now(),
): { wipedSessionIds: string[]; wipedClassIds: string[] } {
  if (!storage || !userId) return { wipedSessionIds: [], wipedClassIds: [] };

  const storeKey = `${TA_CACHE_PREFIX}${userId}`;
  let prev: TrackedTaWindowStore = { sessions: {} };
  try {
    const raw = storage.getItem(storeKey);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<TrackedTaWindowStore> | null;
      if (parsed && parsed.sessions && typeof parsed.sessions === "object") {
        prev = { sessions: parsed.sessions };
      }
    }
  } catch {
    prev = { sessions: {} };
  }

  const nextSessions: Record<string, { classId: string; expiresAtUtcMs: number }> = {};
  const activeClassIds = new Set<string>();

  for (const l of lessons) {
    const win = taLessonWindow(l, nowUtcMs);
    if (win?.open) {
      nextSessions[l.id] = { classId: l.class_id, expiresAtUtcMs: win.expiresAtUtcMs };
      activeClassIds.add(l.class_id);
    }
  }

  const wipedSessionIds: string[] = [];
  const wipedClassSet = new Set<string>();
  for (const [sid, meta] of Object.entries(prev.sessions)) {
    if (!nextSessions[sid]) {
      wipedSessionIds.push(sid);
      if (meta?.classId && !activeClassIds.has(meta.classId)) {
        wipedClassSet.add(meta.classId);
      }
    }
  }

  try {
    const rememberedClass = storage.getItem(MATERIALS_LAST_CLASS_KEY);
    if (rememberedClass && !activeClassIds.has(rememberedClass)) {
      storage.removeItem(MATERIALS_LAST_CLASS_KEY);
      wipedClassSet.add(rememberedClass);
    }
  } catch {
    /* storage blocked */
  }

  try {
    if (Object.keys(nextSessions).length > 0) {
      storage.setItem(storeKey, JSON.stringify({ sessions: nextSessions }));
    } else {
      storage.removeItem(storeKey);
    }
  } catch {
    /* storage blocked */
  }

  return { wipedSessionIds, wipedClassIds: [...wipedClassSet] };
}
