// What a message about a lesson says: cancelled, put back, moved, or "you have class tomorrow" (the class calendar,
// 2 Jan 2027). One source for the phone alert (parent-push) and the Zalo message (zalo-bot). The items are written by
// lesson_notice_tick and lesson_reminder_tick. Vietnamese first, English beneath; the Vietnamese is a DRAFT until the
// owner has read it. Says only what the timetable says: no reason is made up, a closed day's own name is given.

export interface LessonNoticeItem {
  what: "cancelled" | "back" | "moved" | "tomorrow";
  class: string;
  date: string; // YYYY-MM-DD
  start: string; // HH:MM
  end?: string;
  was_date?: string;
  was_start?: string;
  closed_vi?: string;
  closed_en?: string;
}

const SCHOOL = "Happy English Club";
const LISTED = 6;
const clean = (s: unknown, max: number) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const DAYS_VI = ["Chủ nhật", "Thứ hai", "Thứ ba", "Thứ tư", "Thứ năm", "Thứ sáu", "Thứ bảy"];
const DAYS_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function day(iso: string, vi: boolean): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? ""));
  if (!m) return "";
  const dow = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay();
  return vi ? `${DAYS_VI[dow]} ${m[3]}/${m[2]}` : `${DAYS_EN[dow]} ${+m[3]} ${MONTHS_EN[+m[2] - 1]}`;
}
const hours = (i: LessonNoticeItem) => (i.end ? `${i.start}-${i.end}` : i.start);

/** One lesson in one line. */
export function lessonNoticeLine(i: LessonNoticeItem, vi: boolean): string {
  const cls = clean(i.class, 40);
  const on = `${day(i.date, vi)}, ${hours(i)}`;
  const closed = clean(vi ? i.closed_vi : i.closed_en || i.closed_vi, 80);
  if (i.what === "tomorrow") return `${cls}: ${hours(i)}`;
  if (i.what === "cancelled") return vi ? `Nghỉ học: lớp ${cls}, ${on}${closed ? ` (${closed})` : ""}` : `Cancelled: ${cls}, ${on}${closed ? ` (${closed})` : ""}`;
  if (i.what === "back") return vi ? `Lớp vẫn học: ${cls}, ${on}` : `Class is on: ${cls}, ${on}`;
  const was = `${i.was_date && i.was_date !== i.date ? `${day(i.was_date, vi)}, ` : ""}${i.was_start ?? ""}`;
  const timeOnly = i.was_date === i.date && i.was_start === i.start;
  if (timeOnly) return vi ? `Đổi giờ: lớp ${cls}, ${on}` : `New time: ${cls}, ${on}`;
  return vi ? `Đổi lịch: lớp ${cls}, ${on} (trước là ${was})` : `Moved: ${cls}, ${on} (was ${was})`;
}

const lines = (items: LessonNoticeItem[], vi: boolean) => {
  const out = items.slice(0, LISTED).map((i) => lessonNoticeLine(i, vi));
  if (items.length > LISTED) out.push(vi ? `và ${items.length - LISTED} buổi khác` : `and ${items.length - LISTED} more`);
  return out;
};

/** The phone alert. A second alert with the same tag replaces the first. */
export function lessonNoticeAlert(j: { id: string; kind: "change" | "reminder"; studentName: string; items: LessonNoticeItem[]; token: string }) {
  const name = clean(j.studentName, 60) || "con";
  const kinds = new Set(j.items.map((i) => i.what));
  const title = j.kind === "reminder" ? "Lịch học ngày mai"
    : kinds.size > 1 ? "Thay đổi lịch học" : kinds.has("cancelled") ? "Nghỉ học" : kinds.has("back") ? "Lớp vẫn học" : "Đổi lịch học";
  const en = j.kind === "reminder" ? `Class tomorrow: ${lines(j.items, false).join("; ")}` : lines(j.items, false).join("; ");
  return {
    title: `${title} · ${name}`,
    body: `${lines(j.items, true).join("\n")}\n${en}`.slice(0, 900),
    url: `/r/${j.token}`,
    tag: j.kind === "reminder" ? `tomorrow-${j.items[0]?.date ?? ""}-${j.token.slice(0, 8)}` : `lesson-${j.id}`,
  };
}

/** The Zalo message; "" when there is nothing to say. */
export function lessonNoticeMessage(j: { studentName: string; items: LessonNoticeItem[]; link?: string }): string {
  if (!j.items?.length) return "";
  const out = [`${SCHOOL}: lịch học của ${clean(j.studentName, 60) || "con"} có thay đổi.`, ...lines(j.items, true).map((l) => `• ${l}`)];
  if (j.link && /^https:\/\//i.test(j.link)) out.push(`Trang của con: ${j.link}`);
  out.push(`(${lines(j.items, false).join("; ")}.)`);
  return out.join("\n").slice(0, 2000);
}
