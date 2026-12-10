/**
 * Admin > Fix it, the database server's memory line: what the last days looked like (owner, 10 Dec 2026).
 * Rows of public.ops_db_memory_samples (20261210140000; the timer adds one every half hour, kept 30 days) in, one
 * sentence out. Supabase's own charts keep a single day on the free plan, so this is the only way to see whether the
 * borrowed disk creeps up over days (it was near 900 MB when the server froze on 8 Dec 2026, and nobody can say
 * how it got there).
 */
import { clockWords } from "./dbMemoryCheck";

export interface MemorySample { at: string; swapTotal: number; swapFree: number }

const MB = 1048576;
export const HISTORY_DAYS = 7;
/** Fewer readings than this (3 hours) say too little. */
const MIN_SAMPLES = 6;

/** "Wed 9 Dec", in the school's time (Hanoi). Built from parts: browsers disagree on the commas. */
function dayWords(t: number): string {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Ho_Chi_Minh", weekday: "short", day: "numeric", month: "short" }).formatToParts(new Date(t));
  const get = (k: string) => parts.find((p) => p.type === k)?.value ?? "";
  return `${get("weekday")} ${get("day")} ${get("month")}`;
}

/** Null when there is too little to say. */
export function historyWords(samples: MemorySample[], now: number): string | null {
  const rows = samples
    .map((s) => ({ t: Date.parse(s.at), used: Math.round(Math.max(0, s.swapTotal - s.swapFree) / MB) }))
    .filter((r) => Number.isFinite(r.t) && r.t <= now && r.t >= now - HISTORY_DAYS * 86400_000)
    .sort((a, b) => a.t - b.t);
  if (rows.length < MIN_SAMPLES) return null;
  let low = rows[0], high = rows[0];
  for (const r of rows) {
    if (r.used < low.used) low = r;
    if (r.used > high.used) high = r;
  }
  const hours = (now - rows[0].t) / 3.6e6;
  const span = hours >= 36 ? `Last ${Math.min(HISTORY_DAYS, Math.round(hours / 24))} days` : `Last ${Math.max(1, Math.round(hours))} hours`;
  return `${span}: between ${low.used} and ${high.used} MB borrowed; the most was on ${dayWords(high.t)} at ${clockWords(high.t)}.`;
}
