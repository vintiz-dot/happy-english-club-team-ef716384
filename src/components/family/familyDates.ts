/**
 * Calendar dates on the parent's screens, in English and for the Vietnamese line beneath (Aurelia FAM-HOME round 2).
 *
 * A Vietnamese line never carries an English month name: it gets the date in numbers, day first ("29/11/2026",
 * "CN 29/11"), the way dates are written in Vietnam. Every date here is a calendar date ("2026-11-29", or the date
 * part of a timestamp), read at local midnight so it never shifts by time zone.
 */

function calendar(d: string): Date | null {
  const t = new Date(`${String(d).slice(0, 10)}T00:00:00`);
  return Number.isNaN(t.getTime()) ? null : t;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Vietnamese short weekday: CN (Sunday), T2 (Monday) .. T7 (Saturday). */
const VI_WEEKDAY = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

/** "2026-11-20" -> "Fri 20 Nov" */
export function dayEn(d: string): string {
  const t = calendar(d);
  return t ? t.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }) : d;
}

/** "2026-11-20" -> "T6 20/11" */
export function dayVi(d: string): string {
  const t = calendar(d);
  return t ? `${VI_WEEKDAY[t.getDay()]} ${pad(t.getDate())}/${pad(t.getMonth() + 1)}` : d;
}

/** "2026-11-20" -> "20 November 2026" */
export function longEn(d: string): string {
  const t = calendar(d);
  return t ? t.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : d;
}

/** "2026-11-20" -> "20/11/2026" */
export function longVi(d: string): string {
  const t = calendar(d);
  return t ? `${pad(t.getDate())}/${pad(t.getMonth() + 1)}/${t.getFullYear()}` : d;
}

/** "2026-11-20" -> "20 Nov" */
export function shortEn(d: string): string {
  const t = calendar(d);
  return t ? t.toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : d;
}

/** "2026-11-20" -> "20/11" */
export function shortVi(d: string): string {
  const t = calendar(d);
  return t ? `${pad(t.getDate())}/${pad(t.getMonth() + 1)}` : d;
}

/** "2026-11-20" -> "Friday 20 November", for a screen reader. */
export function spokenEn(d: string): string {
  const t = calendar(d);
  return t ? t.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }) : d;
}
