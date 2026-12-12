// Calendar sync (owner, 11 Dec 2026): the addresses and words that put a subscription link into a person's own
// calendar app. Pure, so scripts/calendarFeed.test.ts holds every line of it.
//
// Two addresses per link (rules in docs/agents/calendar-sync.md):
//   /cal/<token>       the PAGE a person opens: buttons for Apple Calendar, Google Calendar and Outlook, with steps.
//                      This is the address that is posted in a Zalo group: a tap on the calendar file itself would
//                      copy today's lessons once and never update them.
//   /cal/<token>.ics   the FILE a calendar app reads every few hours.
import { FEED_TOKEN, SITE } from "./ics";

const base = (site?: string | null) => String(site || SITE).replace(/\/+$/, "");

/** The file a calendar app reads. Empty for anything that is not a well-formed token. */
export function feedUrl(token: string | null | undefined, site?: string | null): string {
  const t = String(token ?? "");
  return FEED_TOKEN.test(t) ? `${base(site)}/cal/${t}.ics` : "";
}

/** The page with the buttons. Empty for anything that is not a well-formed token. */
export function pageUrl(token: string | null | undefined, site?: string | null): string {
  const t = String(token ?? "");
  return FEED_TOKEN.test(t) ? `${base(site)}/cal/${t}` : "";
}

/** The same address with "webcal:", which makes an iPhone, iPad or Mac offer "Subscribe" at one tap. */
export function webcalUrl(url: string): string {
  return String(url ?? "").replace(/^https?:/i, "webcal:");
}

// The two addresses below are the ones the open-source "add-to-calendar-button" (v3.7.0, read 11 Dec 2026) uses for
// a subscription, both given the webcal: form of the file's address.

/** Google Calendar's own "add a calendar by its address" page, filled in. */
export function googleAddUrl(url: string): string {
  return url ? `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcalUrl(url))}` : "";
}

/** Outlook on the web's "subscribe from web" page, filled in. */
export function outlookAddUrl(url: string, name: string): string {
  return url ? `https://outlook.live.com/calendar/0/addfromweb/?url=${encodeURIComponent(webcalUrl(url))}&name=${encodeURIComponent(name)}` : "";
}

export type Device = "apple" | "android" | "computer";

/** Which button goes first. An iPad can say it is a Mac; either way the Apple button is the right one. */
export function deviceOf(userAgent: string): Device {
  const ua = String(userAgent ?? "");
  if (/Android/i.test(ua)) return "android";
  if (/iPhone|iPad|iPod|Macintosh/i.test(ua)) return "apple";
  return "computer";
}

/** Inside Zalo's (or Facebook's, Instagram's, Line's) own browser, where a calendar button may do nothing. */
export function inAppBrowser(userAgent: string): boolean {
  return /\bZalo\b|FBAN|FBAV|FB_IAB|Instagram|Line\//i.test(String(userAgent ?? ""));
}

/** The message a teacher pastes into the class's Zalo group. Vietnamese first; no child is named. */
export function classMessage(className: string, token: string, site?: string | null): string {
  const url = pageUrl(token, site);
  if (!url) return "";
  const cls = String(className ?? "").trim();
  return [
    `Lịch học lớp ${cls} (Happy English Club) ngay trong lịch trên điện thoại của ba mẹ:`,
    url,
    "Mở đường dẫn, chạm một nút để thêm vào Lịch của iPhone, Google Calendar hoặc Outlook. Khi buổi học đổi giờ hoặc nghỉ, lịch tự cập nhật.",
    "",
    `${cls}'s lessons in your own phone calendar: open the link and tap one button. It updates by itself when a lesson moves or is cancelled.`,
  ].join("\n");
}

/** "2 hours ago" ("2 giờ trước" for `vi`), for "a calendar app last read this link ...". Empty when it never did. */
export function agoWords(iso: string | null | undefined, nowMs: number, lang: "en" | "vi" = "en"): string {
  const t = iso ? Date.parse(iso) : NaN;
  if (!Number.isFinite(t)) return "";
  const vi = lang === "vi";
  const min = Math.max(0, Math.round((nowMs - t) / 60_000));
  if (min < 2) return vi ? "vừa xong" : "just now";
  if (min < 60) return vi ? `${min} phút trước` : `${min} minutes ago`;
  const h = Math.round(min / 60);
  if (h < 48) return vi ? `${h} giờ trước` : h === 1 ? "1 hour ago" : `${h} hours ago`;
  const d = Math.round(h / 24);
  return vi ? `${d} ngày trước` : `${d} days ago`;
}
