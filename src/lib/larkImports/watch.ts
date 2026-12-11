/**
 * After the teacher presses Upload (or the clearing button) on the classroom laptop, the Lark mics panel keeps reading
 * the same plan now and then for 12 hours: that is the after summary, and it clears each transmitter once the server
 * has checked it. Kept on the device so that a reload in the middle carries on. It never uploads anything.
 */
const WATCH_KEY = "hec-lark-watch-until";
export const WATCH_FOR_MS = 12 * 3600_000;

export function watchUntil(): number {
  try { const t = Number(localStorage.getItem(WATCH_KEY)); return Number.isFinite(t) ? t : 0; } catch { return 0; }
}

/** Was a button pressed on this laptop in the last 12 hours? Then the after summary stays up. */
export const larkWatchOn = (nowMs = Date.now()) => watchUntil() > nowMs;

/** Note a press, and say when it was. */
export function startWatch(nowMs = Date.now()): number {
  try { localStorage.setItem(WATCH_KEY, String(nowMs + WATCH_FOR_MS)); } catch { /* private mode: the watch lasts until a reload */ }
  return nowMs;
}
