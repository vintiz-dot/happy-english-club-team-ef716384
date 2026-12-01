import { useQuery } from "@tanstack/react-query";
import { TextLink } from "@/components/aurelia";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { dailyReadingHref, readingProgressWords } from "@/lib/voiceRollCall";
import { useVoiceReadingToday } from "./useVoiceReadingToday";

/**
 * The daily voice reading on a lesson of the teacher's day (owner, 1 Dec 2026, O1 and O6): while the lesson is on,
 * "Daily voice reading · 3 of 7 done", opening the roll-call page in daily mode, where each child reads today's
 * short text at their own Lark mic.
 *
 * Shown only while the lesson is in progress and lesson_voice_reading_today says it applies (the lesson monitor is on
 * for the class and Lark mics are in use). "Done" counts the children who had their turn: a reading, or the full roll
 * call that the page offers first to a child with no or a weak voiceprint. Nothing at all otherwise, and nothing when
 * the first call fails (before 20261201170000 is pasted, or for someone who is not staff of the lesson), so a client
 * ahead of the migration degrades rather than breaks.
 *
 * Not for a teaching assistant (the day's rule, TeacherDashboard's lesson links: a TA sees no new action). Always a
 * quiet link (R9 review, Minor N9): the NOW card shows it among its own quiet links (NowNext), never as a third
 * button beside the card's one filled and one outline button; a row of the day shows it beside its report link.
 * `emphasis` only chooses the wording ("Daily voice reading · 3 of 7 done" or "Voice reading 3/7").
 *
 * `state` is the day's LessonState (src/components/teacher/day/lessonState.ts); only its `kind` is read, so a
 * structural type keeps this file free of that module.
 */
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
  const live = state?.kind === "in_progress";
  const staff = useLeadsLessons();
  const q = useVoiceReadingToday(live && staff ? sessionId : null, { poll: live });
  // Only the data decides: a failed 30 s poll keeps the last answer (react-query keeps data on a failed refetch), so
  // the action does not blink off and on with the classroom Wi-Fi. A first call that fails leaves no data: nothing.
  if (!live || !staff || !q.data || !q.data.applies) return null;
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
