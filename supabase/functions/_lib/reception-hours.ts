/**
 * When the reception TV is on: from the timetable, not fixed hours
 * (owner, 5 Dec 2026: "the tv needs to turn on 20 mins before any scheduled
 * class ... let any change in schedule or new schedule inform the tv").
 *
 * Each lesson that is not cancelled opens a window from LEAD_MINUTES before it
 * starts to AFTER_MINUTES after it ends (pick-up); windows that touch or
 * overlap become one. A day with no lesson has no window, so the TV stays off.
 *
 * reception-feed answers these as op "hours"; the ESP32 controller
 * (firmware/reception-esp32) and the PC helper (scripts/reception-tv.mjs) ask
 * every few minutes, so a lesson added, moved or cancelled reaches the TV on
 * its own. Pure and imports nothing; reception-hours.test.mjs holds it.
 */

export const LEAD_MINUTES = 20;
export const AFTER_MINUTES = 20;

export type HoursSession = { date: string; start_time: string | null; end_time: string | null; status?: string | null };

const toMin = (t: string | null | undefined): number | null => {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(t ?? ""));
  if (!m) return null;
  const v = Number(m[1]) * 60 + Number(m[2]);
  return v >= 0 && v <= 24 * 60 ? v : null;
};
const hm = (v: number) => `${String(Math.floor(v / 60)).padStart(2, "0")}:${String(v % 60).padStart(2, "0")}`;

/** "HH:MM-HH:MM" windows per date (Hanoi), only for the dates given, in order. */
export function screenHours(
  sessions: HoursSession[],
  dates: string[],
  lead = LEAD_MINUTES,
  after = AFTER_MINUTES,
): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const d of dates) {
    const spans: [number, number][] = [];
    for (const s of sessions) {
      if (s.date !== d || String(s.status ?? "").toLowerCase().startsWith("cancel")) continue;
      const a = toMin(s.start_time);
      if (a === null) continue;
      const b = Math.max(toMin(s.end_time) ?? a + 90, a);
      spans.push([Math.max(0, a - lead), Math.min(24 * 60 - 1, b + after)]);
    }
    spans.sort((x, y) => x[0] - y[0]);
    const merged: [number, number][] = [];
    for (const sp of spans) {
      const last = merged[merged.length - 1];
      if (last && sp[0] <= last[1]) last[1] = Math.max(last[1], sp[1]);
      else merged.push([sp[0], sp[1]]);
    }
    out[d] = merged.map(([a, b]) => `${hm(a)}-${hm(b)}`);
  }
  return out;
}

/** The next `n` dates from `today` (YYYY-MM-DD), today first. */
export function nextDates(today: string, n: number): string[] {
  const base = Date.parse(`${today}T00:00:00Z`);
  return Array.from({ length: n }, (_, i) => new Date(base + i * 86400000).toISOString().slice(0, 10));
}
