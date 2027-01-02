/**
 * On a child's report page (/r/<token>, no sign-in): the child's lessons and homework dates in the parent's own phone
 * calendar (the class calendar, 2 Jan 2027; docs/agents/calendar-sync.md). The button makes this child's calendar link
 * (parent_link_calendar, migration 20270102063000) and opens its page /cal/<token>, which has the Apple, Google and
 * Outlook buttons and the way out of Zalo's own browser. Nothing is made until the parent asks.
 */
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { CalendarPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Surface } from "@/components/aurelia";
import { ButtonWords } from "@/components/schedule/CalendarAddButtons";
import { supabase } from "@/integrations/supabase/client";
import { FEED_TOKEN } from "@/lib/calendarFeed/ics";
import { ParentBi } from "./ParentBi";

export function ParentCalendar({ token }: { token: string }) {
  const navigate = useNavigate();
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");

  const open = async () => {
    setState("busy");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data, error } = await (supabase as any).rpc("parent_link_calendar", { p_token: token });
    if (error || !FEED_TOKEN.test(String(data ?? ""))) { setState("failed"); return; }
    navigate(`/cal/${data}`);
  };

  return (
    <Surface as="section" tone="plain" padding="md" aria-labelledby="parent-calendar-title" className="space-y-3">
      <h2 id="parent-calendar-title" className="font-display text-hec-h3 font-medium text-hec-ink">
        <ParentBi vi="Lịch học trong điện thoại" en="Lessons in your phone's calendar" />
      </h2>
      <ParentBi
        className="text-hec-small text-hec-ink"
        vi="Buổi học và hạn nộp bài tập của con hiện trong lịch của ba mẹ và tự cập nhật khi lịch thay đổi."
        en="Your child's lessons and homework dates show in your own calendar, and follow when the timetable changes."
      />
      <Button variant="outline" className="h-auto min-h-hec-target gap-3 py-2" disabled={state === "busy"} aria-busy={state === "busy" || undefined} onClick={open}>
        <CalendarPlus aria-hidden="true" className="h-4 w-4 shrink-0" />
        <ButtonWords w={{ vi: "Thêm lịch học", en: "Add the calendar" }} parent />
      </Button>
      {state === "failed" ? (
        <div role="status"><ParentBi className="text-hec-small text-hec-danger" vi="Chưa tạo được lịch. Vui lòng thử lại sau." en="The calendar could not be made. Please try again later." /></div>
      ) : null}
    </Surface>
  );
}
