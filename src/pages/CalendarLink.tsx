/**
 * Public: the page behind a calendar link (/cal/<token>), opened from the class's Zalo group or from the app (owner,
 * 11 Dec 2026: "can you sync the school calendar with google or other types o calendar like apple calendar?"). No
 * sign-in: the secret link is the key. One tap adds the calendar to Apple Calendar, Google Calendar or Outlook, which
 * then reads /cal/<token>.ics by itself every few hours. Rules in docs/agents/calendar-sync.md.
 *
 * The page shows the calendar's name and nothing else from it: no lesson, no child. A stopped or replaced link says
 * so. Inside Zalo's own browser a calendar button may do nothing, so the page first offers to open itself in the
 * phone's real browser (the same hand-over the report page uses).
 */
import { useEffect } from "react";
import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { CalendarClock, ExternalLink, Link2Off } from "lucide-react";
import { Page, SkeletonCard, Surface } from "@/components/aurelia";
import { Button } from "@/components/ui/button";
import { CalendarAddButtons } from "@/components/schedule/CalendarAddButtons";
import { ParentBi } from "@/components/parent/ParentBi";
import { deviceOf, inAppBrowser } from "@/lib/calendarFeed/add";
import { FEED_TOKEN, SCHOOL, nameInFile } from "@/lib/calendarFeed/ics";
import { browserHandover } from "@/lib/parentAlerts";
import { syncRouteMeta } from "@/lib/routeMeta";

/** "stopped" for a link that no longer exists; the calendar's name otherwise ("" when the file could not be read now). */
async function look(token: string): Promise<{ stopped: boolean; name: string }> {
  try {
    // Never a kept copy: a link stopped a minute ago must say so.
    const res = await fetch(`/cal/${token}.ics?peek=1`, { headers: { Accept: "text/calendar" }, cache: "no-store" });
    if (res.status === 404) return { stopped: true, name: "" };
    const type = res.headers.get("Content-Type") || "";
    if (!res.ok || !type.includes("text/calendar")) return { stopped: false, name: "" };
    return { stopped: false, name: nameInFile(await res.text()) };
  } catch {
    // No network for a moment: the buttons still work once it is back.
    return { stopped: false, name: "" };
  }
}

export default function CalendarLink() {
  const { token = "" } = useParams();
  const wellFormed = FEED_TOKEN.test(token);
  const file = useQuery({ queryKey: ["calendar-link", token], enabled: wellFormed, retry: false, staleTime: 10 * 60_000, queryFn: () => look(token) });

  const ua = typeof navigator === "undefined" ? "" : navigator.userAgent;
  const device = deviceOf(ua);
  const inApp = inAppBrowser(ua);
  const here = typeof window === "undefined" ? "" : window.location.href;
  const handover = inApp ? browserHandover(ua, here) : null;
  const site = typeof window === "undefined" ? null : window.location.origin;
  const bad = !wellFormed || file.data?.stopped === true;
  const name = file.data?.name || SCHOOL;

  useEffect(() => {
    syncRouteMeta({
      title: `${name} · Thêm lịch học`,
      description: "Thêm lịch học và hạn nộp bài tập vào Lịch trên điện thoại · Add lessons and homework dates to your phone calendar.",
    });
  }, [name]);

  return (
    <div className="min-h-svh overflow-x-clip bg-hec-paper text-hec-ink">
      <Page as="main" variant="reading">
        <header className="space-y-2">
          <p className="text-hec-small font-medium uppercase tracking-wide text-hec-ink-soft">{SCHOOL}</p>
          <h1 className="flex items-start gap-3 font-display text-hec-h1 font-medium text-hec-ink">
            <CalendarClock aria-hidden="true" className="mt-1 h-7 w-7 shrink-0" />
            <ParentBi vi="Thêm lịch học vào lịch trên điện thoại" en="Add the class calendar to your phone" enClassName="text-hec-body" />
          </h1>
        </header>

        {wellFormed && file.isLoading && <SkeletonCard lines={3} label="Loading" />}

        {bad && (
          <Surface tone="plain" padding="lg">
            <div className="flex flex-col items-center gap-3 text-center">
              <span aria-hidden="true" className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-hec-sunken text-hec-ink-soft">
                <Link2Off className="h-5 w-5" />
              </span>
              <h2 className="font-display text-hec-h2 font-medium text-hec-ink">
                <ParentBi vi="Đường dẫn này không còn dùng được" en="This link does not work" />
              </h2>
              <ParentBi
                className="text-hec-body text-hec-ink"
                vi="Phụ huynh vui lòng xin trường đường dẫn mới."
                en="Please ask the school for the new one."
              />
            </div>
          </Surface>
        )}

        {!bad && !file.isLoading && (
          <>
            {inApp && (
              <Surface as="section" tone="plain" padding="lg" aria-labelledby="calendar-open-title" className="space-y-3">
                <h2 id="calendar-open-title" className="font-display text-hec-h3 font-medium text-hec-ink">
                  <ParentBi vi="Trước tiên, mở trang này trong trình duyệt của điện thoại" en="First, open this page in your phone's browser" />
                </h2>
                <ParentBi
                  className="text-hec-body text-hec-ink"
                  vi="Trong Zalo, nút thêm lịch có thể không hoạt động. Chạm nút dưới đây, hoặc chạm ••• ở góc trên rồi chọn “Mở bằng trình duyệt”."
                  en="Inside Zalo the calendar buttons may do nothing. Tap the button below, or tap ••• at the top and choose “Open in browser”."
                />
                {handover ? (
                  <Button asChild className="min-h-hec-target">
                    <a href={handover}><ExternalLink aria-hidden="true" className="h-4 w-4" />{device === "apple" ? "Mở trong Safari · Open in Safari" : "Mở trong Chrome · Open in Chrome"}</a>
                  </Button>
                ) : null}
              </Surface>
            )}

            <Surface as="section" tone="plain" padding="lg" aria-labelledby="calendar-add-title" className="space-y-4">
              <div className="space-y-1">
                <h2 id="calendar-add-title" className="font-display text-hec-h2 font-medium text-hec-ink">{name}</h2>
                <ParentBi
                  className="text-hec-body text-hec-ink"
                  vi="Chạm một nút để các buổi học và hạn nộp bài tập hiện trong lịch của ba mẹ. Chỉ cần làm một lần."
                  en="Tap one button and the lessons and homework dates show in your own calendar. You do it once."
                />
              </div>
              <CalendarAddButtons token={token} name={name} device={device} parent site={site} stepsOpen />
            </Surface>
          </>
        )}
      </Page>
    </div>
  );
}
