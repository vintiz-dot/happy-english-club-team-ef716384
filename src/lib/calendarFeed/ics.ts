// Calendar sync (owner, 11 Dec 2026): the calendar file a subscription link answers with (RFC 5545).
//
// SAME FILE ON BOTH SIDES: supabase/functions/_lib/calendar-ics.ts is a byte-for-byte copy (the edge function
// calendar-feed writes the file with it; the page reads a calendar's name with it). scripts/calendarFeed.test.ts fails when
// the two differ. No imports, so both sides can load it.
//
// Rules (docs/agents/calendar-sync.md):
//   - Lesson times are Hanoi time in the database. Hanoi is UTC+7 all year, so each time is written in UTC ("...Z"):
//     every calendar app then shows the right hour wherever the phone is, with no time zone table in the file.
//   - Each entry's UID is the lesson's, the homework's or the closed day's own id, so a moved lesson MOVES in the person's calendar
//     instead of appearing twice.
//   - A cancelled lesson stays in the file with "Cancelled" in its title and is marked free time. It is NOT sent as
//     STATUS:CANCELLED: some apps then silently drop the entry and the parent cannot tell it was cancelled.
//   - No alarms: calendar apps ignore or strip a subscription's alarms, so a promise of a reminder would be false.
//   - The file is the same, byte for byte, until a lesson or a homework date changes (nothing in it comes from the
//     clock when every row has its change time), so the edge function can answer "you have it already".

export type FeedLang = "vi" | "en";

export interface FeedLesson {
  k: "lesson";
  id: string;
  class: string;
  /** YYYY-MM-DD, Hanoi. */
  date: string;
  /** HH:MM, Hanoi. */
  start: string;
  end: string;
  off?: boolean | null;
  teacher?: string | null;
  /** The family's own children in this lesson; only in a family's own link, only when it has more than one child. */
  kids?: string[] | null;
  /** Seconds since 1970 when the row last changed. */
  changed?: number | null;
}

export interface FeedHomework {
  k: "homework";
  id: string;
  class: string;
  date: string;
  title: string;
  kids?: string[] | null;
  changed?: number | null;
}

/** A day the school is shut (20270102060000_closed_days.sql). It carries no class and no child. */
export interface FeedClosed {
  k: "closed";
  id: string;
  date: string;
  name_vi?: string | null;
  name_en?: string | null;
  changed?: number | null;
}

export type FeedEvent = FeedLesson | FeedHomework | FeedClosed;

export interface Feed {
  kind?: "user" | "class";
  lang?: FeedLang | null;
  /** The class's name for a class link; empty for a person's link. */
  name?: string | null;
  events: FeedEvent[];
}

export const SCHOOL = "Happy English Club";
export const SITE = "https://user.hanoienglish.com";
/** Hanoi is UTC+7 with no summer time. */
const HANOI_MINUTES = 7 * 60;

const WORDS: Record<FeedLang, {
  cancelled: string; cancelledLine: string; teacher: string; homework: string; homeworkLine: string; forKids: string;
  open: string; calendar: string; closed: string; closedLine: string;
}> = {
  en: {
    cancelled: "Cancelled", cancelledLine: "This lesson is cancelled.", teacher: "Teacher", homework: "Homework due",
    homeworkLine: "Homework for", forKids: "For", open: "Open the app", calendar: "class calendar",
    closed: "School closed", closedLine: "The school is closed on this day.",
  },
  vi: {
    cancelled: "Nghỉ học", cancelledLine: "Buổi học này được nghỉ.", teacher: "Giáo viên", homework: "Hạn nộp bài tập",
    homeworkLine: "Bài tập của lớp", forKids: "Dành cho", open: "Mở ứng dụng", calendar: "lịch học",
    closed: "Trung tâm nghỉ", closedLine: "Trung tâm nghỉ vào ngày này.",
  },
};

const two = (n: number) => String(n).padStart(2, "0");

/** A text value: backslash, semicolon, comma and line breaks escaped (RFC 5545, 3.3.11). */
export function escapeText(value: unknown): string {
  return String(value ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n|\r|\n/g, "\\n")
    // Control characters have no place in a calendar line.
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "");
}

function utf8Length(ch: string): number {
  const c = ch.codePointAt(0) ?? 0;
  return c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4;
}

/** One content line folded at 75 bytes (not characters: Vietnamese letters take 2 or 3), never inside a letter. */
export function fold(line: string): string {
  const out: string[] = [];
  let cur = "";
  let bytes = 0;
  let limit = 75;
  for (const ch of line) {
    const n = utf8Length(ch);
    if (bytes + n > limit) {
      out.push(cur);
      cur = " ";
      bytes = 1;
      limit = 75;
    }
    cur += ch;
    bytes += n;
  }
  out.push(cur);
  return out.join("\r\n");
}

/** "2026-12-12" + "17:30" in Hanoi -> "20261212T103000Z". Empty when either part is not a real date or time. */
export function hanoiToUtc(date: string, time: string, addMinutes = 0): string {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(date ?? ""));
  const t = /^(\d{1,2}):(\d{2})/.exec(String(time ?? ""));
  if (!d || !t) return "";
  const ms = Date.UTC(Number(d[1]), Number(d[2]) - 1, Number(d[3]), Number(t[1]), Number(t[2]) - HANOI_MINUTES + addMinutes);
  if (!Number.isFinite(ms)) return "";
  return stamp(ms);
}

/** Milliseconds -> "YYYYMMDDTHHMMSSZ". */
export function stamp(ms: number): string {
  const x = new Date(ms);
  return `${x.getUTCFullYear()}${two(x.getUTCMonth() + 1)}${two(x.getUTCDate())}T${two(x.getUTCHours())}${two(x.getUTCMinutes())}${two(x.getUTCSeconds())}Z`;
}

/** "2026-12-12" (+ days) -> "20261212", for an all-day entry. */
export function dayValue(date: string, addDays = 0): string {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(date ?? ""));
  if (!d) return "";
  const x = new Date(Date.UTC(Number(d[1]), Number(d[2]) - 1, Number(d[3]) + addDays));
  return `${x.getUTCFullYear()}${two(x.getUTCMonth() + 1)}${two(x.getUTCDate())}`;
}

/**
 * A number that only grows when the row changes (minutes since 2020), so an app that compares versions of an entry
 * takes the moved lesson over the one it holds. 0 for a time before 2020.
 */
export function sequenceOf(changedMs: number): number {
  const minutes = Math.floor((changedMs - Date.UTC(2020, 0, 1)) / 60_000);
  return Number.isFinite(minutes) && minutes > 0 ? minutes : 0;
}

const minutesOf = (hhmm: string) => {
  const t = /^(\d{1,2}):(\d{2})/.exec(String(hhmm ?? ""));
  return t ? Number(t[1]) * 60 + Number(t[2]) : NaN;
};

const kidsOf = (e: FeedEvent) => (e.k !== "closed" && Array.isArray(e.kids) ? e.kids.map((k) => String(k ?? "").trim()).filter(Boolean) : []);

/** What the calendar is called in the person's app. */
export function calendarName(feed: Pick<Feed, "kind" | "name" | "lang">): string {
  const w = WORDS[feed.lang === "en" ? "en" : "vi"];
  const cls = String(feed.name ?? "").trim();
  return feed.kind === "class" && cls ? `HEC ${cls}` : `${SCHOOL} (${w.calendar})`;
}

/** The title of one entry. A person's own children are named only when the database sent their names. */
export function eventTitle(e: FeedEvent, lang: FeedLang): string {
  const w = WORDS[lang];
  if (e.k === "closed") {
    const name = String((lang === "vi" ? e.name_vi : e.name_en) ?? "").trim();
    return name ? `${w.closed}: ${name}` : w.closed;
  }
  const kids = kidsOf(e);
  const who = kids.length ? ` (${kids.join(", ")})` : "";
  if (e.k === "homework") return `${w.homework}: ${String(e.title ?? "").trim() || e.class}${who}`;
  const base = `HEC ${String(e.class ?? "").trim()}${who}`;
  return e.off ? `${w.cancelled}: ${base}` : base;
}

function eventLines(e: FeedEvent, lang: FeedLang, nowMs: number): string[] {
  const w = WORDS[lang];
  const changed = Number.isFinite(Number(e.changed)) && Number(e.changed) > 0 ? Number(e.changed) * 1000 : nowMs;
  const lines = [
    "BEGIN:VEVENT", `UID:${e.k}-${e.id}@hanoienglish.com`, `DTSTAMP:${stamp(changed)}`, `LAST-MODIFIED:${stamp(changed)}`,
    `SEQUENCE:${sequenceOf(changed)}`,
  ];
  const notes: string[] = [];
  if (e.k === "lesson") {
    const start = hanoiToUtc(e.date, e.start);
    if (!start) return [];
    const from = minutesOf(e.start);
    const to = minutesOf(e.end);
    // A lesson with no end, or an end at or before its start, is shown as 90 minutes rather than left out.
    const length = Number.isFinite(to) && to > from ? to - from : 90;
    lines.push(`DTSTART:${start}`, `DTEND:${hanoiToUtc(e.date, e.start, length)}`);
    if (e.off) notes.push(w.cancelledLine);
    if (e.teacher) notes.push(`${w.teacher}: ${String(e.teacher).trim()}`);
    lines.push(`LOCATION:${escapeText(SCHOOL)}`);
    // A cancelled lesson does not block the hour.
    lines.push(e.off ? "TRANSP:TRANSPARENT" : "TRANSP:OPAQUE");
  } else {
    const day = dayValue(e.date);
    if (!day) return [];
    lines.push(`DTSTART;VALUE=DATE:${day}`, `DTEND;VALUE=DATE:${dayValue(e.date, 1)}`, "TRANSP:TRANSPARENT");
    if (e.k === "closed") {
      notes.push(w.closedLine);
    } else {
      notes.push(`${w.homeworkLine} ${String(e.class ?? "").trim()}`);
      notes.push(`${w.open}: ${SITE}`);
    }
  }
  const kids = kidsOf(e);
  if (kids.length) notes.push(`${w.forKids}: ${kids.join(", ")}`);
  lines.push(`SUMMARY:${escapeText(eventTitle(e, lang))}`);
  if (notes.length) lines.push(`DESCRIPTION:${escapeText(notes.join("\n"))}`);
  lines.push("STATUS:CONFIRMED", "END:VEVENT");
  return lines;
}

/** The whole file. Lines end CRLF and are folded at 75 bytes, as the standard asks. */
export function buildCalendar(feed: Feed, nowMs: number): string {
  const lang: FeedLang = feed.lang === "en" ? "en" : "vi";
  const name = calendarName({ kind: feed.kind, name: feed.name, lang });
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Happy English Club//Class calendar//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `NAME:${escapeText(name)}`,
    `X-WR-CALNAME:${escapeText(name)}`,
    "X-WR-TIMEZONE:Asia/Ho_Chi_Minh",
    // A hint only: each calendar app decides how often it looks (Google's can take most of a day).
    "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
    "X-PUBLISHED-TTL:PT1H",
  ];
  const seen = new Set<string>();
  for (const e of Array.isArray(feed.events) ? feed.events : []) {
    if (!e || (e.k !== "lesson" && e.k !== "homework" && e.k !== "closed") || !e.id) continue;
    const key = `${e.k}-${e.id}`;
    if (seen.has(key)) continue;
    const one = eventLines(e, lang, nowMs);
    if (!one.length) continue;
    seen.add(key);
    lines.push(...one);
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}

/** A link's secret: 32 hex characters. */
export const FEED_TOKEN = /^[0-9a-f]{32}$/;

/** The calendar's name out of a file this module wrote (the page a parent opens shows it). Empty when there is none. */
export function nameInFile(file: string): string {
  const unfolded = String(file ?? "").replace(/\r?\n[ \t]/g, "");
  const m = /^X-WR-CALNAME:(.*)$/m.exec(unfolded);
  if (!m) return "";
  return m[1].replace(/\\n/gi, " ").replace(/\\([\\;,])/g, "$1").trim();
}

/**
 * Does the calendar app already hold this version? `ifNoneMatch` is the request's If-None-Match header (one tag or a
 * list, weak or strong), `tag` the file's own. A match is answered 304 with no body, which costs almost no data.
 */
export function sameTag(ifNoneMatch: string | null | undefined, tag: string): boolean {
  const bare = (t: string) => t.trim().replace(/^W\//i, "");
  const mine = bare(String(tag ?? ""));
  if (!mine) return false;
  return String(ifNoneMatch ?? "").split(",").some((t) => t.trim() === "*" || bare(t) === mine);
}

/**
 * Does the caller take the file packed with gzip? `acceptEncoding` is the request's Accept-Encoding header; "gzip;q=0"
 * is a no. A packed file is about a tenth of the size.
 */
export function takesGzip(acceptEncoding: string | null | undefined): boolean {
  return String(acceptEncoding ?? "").split(",").some((part) => {
    const [name, ...rest] = part.trim().toLowerCase().split(";");
    if (name.trim() !== "gzip" && name.trim() !== "x-gzip") return false;
    const q = rest.map((r) => /^\s*q\s*=\s*([0-9.]+)\s*$/.exec(r)).find(Boolean);
    return !q || Number(q[1]) > 0;
  });
}
