/**
 * Calendar dates on the parent's screens, in English and for the Vietnamese line beneath (Aurelia FAM-HOME round 2).
 *
 * A Vietnamese line never carries an English month name: it gets the date in numbers, day first ("29/11/2026",
 * "CN 29/11"), the way dates are written in Vietnam. Every date here is a calendar date ("2026-11-29", or the date
 * part of a timestamp), read at local midnight so it never shifts by time zone.
 *
 * C11 FAM (R14-FAMILY Minor 4): a date is one unit on a line. Every short form joins its parts with a no-break space
 * (U+00A0), so "Wed 2 Dec" never breaks as "on Wed / 2 Dec." (the home's week sentence at 1280) and "T4 02/12" never
 * as "T4 / 02/12". Only the spaces inside the date: the line still breaks before or after it.
 */

/** The no-break space that holds a date's parts together. */
const NBSP = "\u00A0";
/** One date, one unit: every space (and the narrow ones some engines put in a date) becomes a no-break space. */
const whole = (s: string): string => s.replace(/[\s\u202F\u2009]+/g, NBSP);

/** A timestamp with its zone ("2026-11-19T18:30:00+00:00", "...Z"), as PostgREST sends a timestamptz. */
const ZONED = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}(:?\d{2})?)$/;

/**
 * The calendar day a value names. A plain date is that date. A timestamp WITH a zone is first moved to the Hanoi clock
 * (UTC+7, no daylight saving), so an assessment saved at 06:30 Hanoi on the 20th (23:30 UTC on the 19th) reads as the
 * 20th, not the 19th (Aurelia FAM-HOME round 3, R2 Minor 3).
 */
function calendarDay(d: string): string {
  const s = String(d).trim();
  if (ZONED.test(s)) {
    const t = Date.parse(s.replace(" ", "T"));
    if (!Number.isNaN(t)) return new Date(t + 7 * 3_600_000).toISOString().slice(0, 10);
  }
  return s.slice(0, 10);
}

function calendar(d: string): Date | null {
  const t = new Date(`${calendarDay(d)}T00:00:00`);
  return Number.isNaN(t.getTime()) ? null : t;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Vietnamese short weekday: CN (Sunday), T2 (Monday) .. T7 (Saturday). */
const VI_WEEKDAY = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

/** "2026-11-20" -> "Fri 20 Nov" (parts joined by U+00A0) */
export function dayEn(d: string): string {
  const t = calendar(d);
  return t ? whole(t.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })) : d;
}

/** "2026-11-20" -> "T6 20/11" (parts joined by U+00A0) */
export function dayVi(d: string): string {
  const t = calendar(d);
  return t ? `${VI_WEEKDAY[t.getDay()]}${NBSP}${pad(t.getDate())}/${pad(t.getMonth() + 1)}` : d;
}

/** "2026-11-20" -> "20 November 2026" (parts joined by U+00A0) */
export function longEn(d: string): string {
  const t = calendar(d);
  return t ? whole(t.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })) : d;
}

/** "2026-11-20" -> "20/11/2026" */
export function longVi(d: string): string {
  const t = calendar(d);
  return t ? `${pad(t.getDate())}/${pad(t.getMonth() + 1)}/${t.getFullYear()}` : d;
}

/** "2026-11-20" -> "20 Nov" (parts joined by U+00A0) */
export function shortEn(d: string): string {
  const t = calendar(d);
  return t ? whole(t.toLocaleDateString("en-GB", { day: "numeric", month: "short" })) : d;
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
