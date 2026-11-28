// Shared bits of the preview's made-up data: the URL it was asked for, dates relative to today, ids.
// Imports nothing from the other preview files, so every fixture module can use it.

// Read once: the app may rewrite the URL, the preview must not forget what it was asked for.
export const params = new URLSearchParams(window.location.search);
export const param = (name: string): string | null => params.get(name);
export type State = "ok" | "error" | "empty" | "loading";
export const STATE: State = (["ok", "error", "empty", "loading"].includes(params.get("state") ?? "") ? params.get("state") : "ok") as State;
export const EMPTY = STATE === "empty";

const pad = (n: number) => String(n).padStart(2, "0");
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return d; };
/** A date n days from today (the browser's day), YYYY-MM-DD. */
export const day = (n: number) => ymd(addDays(n));
/** A time of day n minutes from now (the browser's clock), clamped inside today, HH:MM:00. */
export const hm = (minutesFromNow: number) => {
  const d = new Date(Date.now() + minutesFromNow * 60_000);
  const m = Math.min(23 * 60 + 59, Math.max(0, d.getHours() * 60 + d.getMinutes()));
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}:00`;
};
export const iso = (daysFromNow = 0, hours = 10) => {
  const d = addDays(daysFromNow);
  d.setHours(hours, 0, 0, 0);
  return d.toISOString();
};
export const nowIso = () => new Date().toISOString();

// ---- the school's clock: the app works in Asia/Bangkok (UTC+7, Hanoi's offset; src/lib/date.ts) ----------
const hanoiParts = (at: Date) => {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });
  const p = Object.fromEntries(f.formatToParts(at).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, h: Number(p.hour) % 24, m: Number(p.minute) };
};
/** Today in Hanoi, YYYY-MM-DD. */
export const hanoiToday = () => hanoiParts(new Date()).date;
/** Hanoi's day n days from today. */
export const hanoiDay = (n: number) => hanoiParts(new Date(Date.now() + n * 86_400_000)).date;
/** Hanoi's time of day n minutes from now, clamped inside today (a lesson never crosses midnight), HH:MM:00. */
export const hanoiHm = (minutesFromNow: number) => {
  const now = hanoiParts(new Date());
  const m = Math.min(23 * 60 + 59, Math.max(0, now.h * 60 + now.m + minutesFromNow));
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}:00`;
};
/** This month in Hanoi, YYYY-MM, and the one before. */
export const hanoiMonth = () => hanoiToday().slice(0, 7);
export const hanoiPrevMonth = () => {
  const [y, m] = hanoiMonth().split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${pad(m - 1)}`;
};

/** A made-up uuid, stable per number and family of ids. */
export const uuid = (n: number, family = 0) => `00000000-${String(family).padStart(4, "0")}-4000-8000-${String(n).padStart(12, "0")}`;
