import { useQuery } from "@tanstack/react-query";
import { TriangleAlert } from "lucide-react";
import { StatusBadge, TextLink } from "@/components/aurelia";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { dailyReadingHref, readingProgressWords, rollCallReminderWords } from "@/lib/voiceRollCall";
import { useVoiceReadingToday } from "./useVoiceReadingToday";

export interface LessonStateLike {
  kind: string;
}

export function RollCallLessonAction({
  sessionId,
  state,
  emphasis = "secondary",
}: {
  sessionId: string;
  state: LessonStateLike;
  emphasis?: "primary" | "secondary";
}): JSX.Element | null {
  const kind = state?.kind ?? "";
  const live = kind === "in_progress";
  const active = live || kind === "upcoming";
  const staff = useLeadsLessons();
  const q = useVoiceReadingToday(active && staff ? sessionId : null, { poll: live });
  // Only the data decides: a failed 30 s poll keeps the last answer (react-query keeps data on a failed refetch), so
  // the action does not blink off and on with the classroom Wi-Fi. A first call that fails leaves no data: nothing.
  if (!active || !staff || !q.data || !q.data.applies) return null;
  const reminder = rollCallReminderWords(q.data, kind);
  if (reminder) {
    if (emphasis === "secondary") {
      return (
        <TextLink to={dailyReadingHref(sessionId)} className="whitespace-nowrap tabular-nums text-hec-warn">
          <span aria-hidden="true">{reminder.badge}</span>
          <span className="sr-only">{reminder.label}</span>
        </TextLink>
      );
    }
    return (
      <div role="status" data-roll-call-reminder=""
        className="mt-1 flex max-w-md flex-col gap-1 rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint px-3 py-2 text-left text-hec-caption text-hec-ink 2xl:items-end 2xl:text-right">
        <span className="flex flex-wrap items-center gap-1.5">
          <StatusBadge tone="warn" icon={TriangleAlert}>{reminder.badge}</StatusBadge>
        </span>
        <p className="text-hec-ink-soft">{reminder.reminder}</p>
        <TextLink to={dailyReadingHref(sessionId)} className="whitespace-nowrap tabular-nums">
          <span aria-hidden="true">{reminder.action}</span>
          <span className="sr-only">{reminder.label}</span>
        </TextLink>
      </div>
    );
  }
  if (!live) return null;
  const w = readingProgressWords(q.data, emphasis);
  return (
    <TextLink to={dailyReadingHref(sessionId)} className="whitespace-nowrap tabular-nums">
      <span aria-hidden="true">{w.text}</span>
      <span className="sr-only">{w.label}</span>
    </TextLink>
  );
}

/**
 * An admin, or someone with a teachers row: a teaching assistant only has a teaching_assistants row. null while
 * unknown, so nothing flashes before the answer; false when the read fails (precision over showing it).
 */
function useLeadsLessons(): boolean | null {
  const { user, role } = useAuth();
  const uid = user?.id ?? null;
  const q = useQuery({
    queryKey: ["voice-reading-leads-lessons", uid],
    enabled: !!uid && role !== "admin",
    staleTime: 10 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("teachers").select("id").eq("user_id", uid as string).maybeSingle();
      if (error) throw error;
      return !!data;
    },
  });
  if (!uid) return false;
  if (role === "admin") return true;
  if (q.isError) return false;
  return q.data ?? null;
}
