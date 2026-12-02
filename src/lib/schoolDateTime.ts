/**
 * A moment written the school's way, on Hanoi's clock (C9 ADM, R12-ADMIN Minor D1): "2 Dec 2026", "2 Dec 2026, 07:27"
 * and, where seconds tell entries apart (the audit log), "2 Dec 2026, 07:27:34". Day first, the month as three letters,
 * a 24-hour clock, whatever the device's language and time zone.
 *
 * Why: the audit log wrote `new Date(..).toLocaleString()`, the browser's way. On the review machine that was
 * "12/2/2026, 7:27:34 AM" (month first, 12-hour); a Vietnamese machine writes day first, so "12/2" in the forensic
 * record could be read as 12 February. The rest of the portal writes "2 Dec 2026" and "17:30".
 *
 * Asia/Ho_Chi_Minh is UTC+7 all year, as Asia/Bangkok (the zone dayjs is set to in src/lib/date.ts). The month names
 * are this file's own: some engines write "Sept" for en-GB, the portal writes "Sep". Pure: imports nothing, so the
 * suites load it with Node's type stripping (scripts/pgtest/schedule-grid-c9adm.test.mjs).
 */

const ZONE = "Asia/Ho_Chi_Minh";
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

let parts: Intl.DateTimeFormat | null = null;
function formatter(): Intl.DateTimeFormat {
  parts ??= new Intl.DateTimeFormat("en-GB", {
    timeZone: ZONE,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  return parts;
}

/** The moment's fields on Hanoi's clock, or null for a missing or unreadable value. */
function hanoiFields(value: string | number | Date | null | undefined) {
  if (value === null || value === undefined || value === "") return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const got: Record<string, string> = {};
  for (const part of formatter().formatToParts(date)) got[part.type] = part.value;
  const month = Number(got.month);
  // Some engines write midnight as "24" even with h23.
  const hour = got.hour === "24" ? "00" : got.hour;
  return { day: Number(got.day), month: MONTHS[month - 1] ?? got.month, year: got.year, hour, minute: got.minute, second: got.second };
}

/** "2 Dec 2026" on Hanoi's day; "" for a missing or unreadable value. */
export function dateText(value: string | number | Date | null | undefined): string {
  const f = hanoiFields(value);
  return f ? `${f.day} ${f.month} ${f.year}` : "";
}

/** "2 Dec 2026, 07:27" on Hanoi's clock, or "2 Dec 2026, 07:27:34" with `seconds`; "" for a missing value. */
export function dateTimeText(value: string | number | Date | null | undefined, options: { seconds?: boolean } = {}): string {
  const f = hanoiFields(value);
  if (!f) return "";
  return `${f.day} ${f.month} ${f.year}, ${f.hour}:${f.minute}${options.seconds ? `:${f.second}` : ""}`;
}
