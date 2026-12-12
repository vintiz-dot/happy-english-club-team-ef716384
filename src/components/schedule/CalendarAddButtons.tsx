/**
 * The buttons that put a calendar link into a person's own calendar app (owner, 11 Dec 2026: "can you sync the school
 * calendar with google or other types o calendar like apple calendar?"). Drawn on the page a parent opens from Zalo
 * (/cal/<token>) and on the card inside the app. The device's own button comes first; the written steps stay beneath,
 * because a button is only an address the phone may or may not hand to its calendar app. The Apple button is drawn
 * on an iPhone, iPad or Mac only: its webcal: address opens nothing on an Android phone or a Windows computer, and a
 * button that does nothing is worse than none.
 *
 * `parent` writes each line in Vietnamese with the English beneath (as the parents' report page does); without it
 * the lines are English only (staff screens).
 */
import { useState } from "react";
import { Calendar, CalendarPlus, Check, Copy, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ParentBi } from "@/components/parent/ParentBi";
import { feedUrl, googleAddUrl, outlookAddUrl, webcalUrl, type Device } from "@/lib/calendarFeed/add";

export interface Words { vi: string; en: string }

export const ADD_WORDS = {
  apple: { vi: "Thêm vào Lịch của iPhone", en: "Add to Apple Calendar" },
  google: { vi: "Thêm vào Google Calendar", en: "Add to Google Calendar" },
  outlook: { vi: "Thêm vào Outlook", en: "Add to Outlook" },
  copy: { vi: "Sao chép đường dẫn", en: "Copy the link" },
  copied: { vi: "Đã sao chép", en: "Copied" },
  stepsTitle: { vi: "Các bước, nếu cần", en: "The steps, if you need them" },
  stepApple: {
    vi: "iPhone, iPad hoặc Mac: chạm “Thêm vào Lịch của iPhone”, chọn Đăng ký (Subscribe), rồi Thêm (Add).",
    en: "iPhone, iPad or Mac: tap “Add to Apple Calendar”, then Subscribe, then Add.",
  },
  stepAppleElsewhere: {
    vi: "iPhone, iPad hoặc Mac: mở trang này trên máy đó, rồi chạm “Thêm vào Lịch của iPhone”.",
    en: "iPhone, iPad or Mac: open this page on that device, then tap “Add to Apple Calendar”.",
  },
  stepGoogle: {
    vi: "Google Calendar: chạm “Thêm vào Google Calendar” và chọn Thêm (Add). Nếu trên điện thoại không thêm được, hãy làm một lần trên máy tính: mở calendar.google.com, bấm dấu + cạnh “Lịch khác” (Other calendars), chọn “Từ URL” (From URL) rồi dán đường dẫn đã sao chép. Sau đó lịch hiện trong ứng dụng Google Calendar trên điện thoại.",
    en: "Google Calendar: tap “Add to Google Calendar” and choose Add. If nothing is added on your phone, do it once on a computer: open calendar.google.com, press + beside “Other calendars”, choose “From URL” and paste the copied link. The calendar then shows in the Google Calendar app on your phone.",
  },
  stepOutlook: {
    vi: "Outlook: chạm “Thêm vào Outlook”, đăng nhập rồi chọn Nhập (Import).",
    en: "Outlook: tap “Add to Outlook”, sign in, then choose Import.",
  },
  updates: {
    vi: "Lịch tự cập nhật: buổi học đổi giờ hoặc nghỉ sẽ tự thay đổi trong lịch của ba mẹ. Ứng dụng lịch tự quyết định bao lâu xem lại một lần, nên một thay đổi có thể mất vài giờ mới hiện, với Google Calendar đôi khi đến một ngày.",
    en: "The calendar keeps itself up to date: a lesson that moves or is cancelled changes in your calendar by itself. Your calendar app decides how often it looks, so a change can take a few hours to show, and with Google Calendar sometimes up to a day.",
  },
} satisfies Record<string, Words>;

export function Line({ w, parent, className }: { w: Words; parent: boolean; className?: string }) {
  return parent ? <ParentBi vi={w.vi} en={w.en} className={className} /> : <span className={className}>{w.en}</span>;
}

const both = (w: Words, parent: boolean) => (parent ? `${w.vi} · ${w.en}` : w.en);

/** A button's words: for parents the Vietnamese with the English small beneath (two short lines fit a phone; one long line does not). */
export function ButtonWords({ w, parent }: { w: Words; parent: boolean }) {
  if (!parent) return <>{w.en}</>;
  return (
    <span className="flex min-w-0 flex-col items-start text-left leading-tight">
      <span lang="vi">{w.vi}</span>
      <span className="text-hec-caption font-normal opacity-80">{w.en}</span>
    </span>
  );
}

/** A button tall enough for two lines of words when parents read it. */
export const BUTTON = "min-h-hec-target";
export const BUTTON_PARENT = "h-auto min-h-hec-target justify-start whitespace-normal py-2";

export function CalendarAddButtons({
  token, name, device, parent, site, stepsOpen = false,
}: {
  token: string;
  /** What the calendar is called (the Outlook button passes it on). */
  name: string;
  device: Device;
  parent: boolean;
  /** The site the link is on; left out, the school's own. */
  site?: string | null;
  /** The written steps shown from the start (the page a parent opens), or folded (the card in the app). */
  stepsOpen?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const url = feedUrl(token, site);
  if (!url) return null;
  const size = parent ? BUTTON_PARENT : BUTTON;

  const apple = (
    <Button asChild key="apple" className={size}>
      <a href={webcalUrl(url)} data-calendar-add="apple"><CalendarPlus aria-hidden="true" className="h-4 w-4 shrink-0" /><ButtonWords w={ADD_WORDS.apple} parent={parent} /></a>
    </Button>
  );
  const google = (
    <Button asChild key="google" variant={device === "apple" ? "outline" : "default"} className={size}>
      <a href={googleAddUrl(url)} target="_blank" rel="noopener noreferrer" data-calendar-add="google"><Calendar aria-hidden="true" className="h-4 w-4 shrink-0" /><ButtonWords w={ADD_WORDS.google} parent={parent} /></a>
    </Button>
  );
  const outlook = (
    <Button asChild key="outlook" variant="outline" className={size}>
      <a href={outlookAddUrl(url, name)} target="_blank" rel="noopener noreferrer" data-calendar-add="outlook"><Mail aria-hidden="true" className="h-4 w-4 shrink-0" /><ButtonWords w={ADD_WORDS.outlook} parent={parent} /></a>
    </Button>
  );
  const copy = (
    <Button key="copy" variant="outline" className={size} data-calendar-add="copy" onClick={async () => {
      try { await navigator.clipboard.writeText(url); setCopied(true); window.setTimeout(() => setCopied(false), 2500); } catch { setCopied(false); }
    }}>
      {copied ? <Check aria-hidden="true" className="h-4 w-4" /> : <Copy aria-hidden="true" className="h-4 w-4" />}
      <span aria-live="polite"><ButtonWords w={copied ? ADD_WORDS.copied : ADD_WORDS.copy} parent={parent} /></span>
    </Button>
  );
  const onApple = device === "apple";
  const steps = onApple
    ? [ADD_WORDS.stepApple, ADD_WORDS.stepGoogle, ADD_WORDS.stepOutlook]
    : [ADD_WORDS.stepGoogle, ADD_WORDS.stepOutlook, ADD_WORDS.stepAppleElsewhere];

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        {onApple ? [apple, google, outlook, copy] : [google, outlook, copy]}
      </div>
      <details className="rounded-hec-md border border-hec-line bg-hec-sunken px-4 py-3" open={stepsOpen}>
        <summary className="cursor-pointer text-hec-body font-medium text-hec-ink">{both(ADD_WORDS.stepsTitle, parent)}</summary>
        <ul className="mt-3 space-y-3 text-hec-body text-hec-ink">
          {steps.map((w) => <li key={w.en}><Line w={w} parent={parent} /></li>)}
        </ul>
      </details>
      <p className="text-hec-small text-hec-ink-soft"><Line w={ADD_WORDS.updates} parent={parent} /></p>
    </div>
  );
}
