import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { readReadingToday, type ReadingToday } from "@/lib/voiceRollCall";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

/** The one query key for a lesson's daily reading, shared by the lesson action and the roll-call page. */
export const readingTodayKey = (sessionId: string | null | undefined) => ["voice-reading-today", sessionId ?? null] as const;

/**
 * lesson_voice_reading_today(p_session) (20261201170000): whether the daily voice reading applies to this lesson
 * (the lesson monitor is on for the class and Lark mics are in use), which script it reads, and how many children
 * have read. Staff of the lesson only (lesson_report_staff_can). Before the migration is pasted the call fails and
 * the query errors: every caller then shows nothing (or "not switched on yet"), never breaks.
 */
export function useVoiceReadingToday(sessionId: string | null | undefined, opts: { poll?: boolean } = {}) {
  return useQuery({
    queryKey: readingTodayKey(sessionId),
    enabled: !!sessionId,
    retry: false,
    staleTime: 15_000,
    refetchOnWindowFocus: true,
    refetchInterval: opts.poll ? 30_000 : false,
    queryFn: async (): Promise<ReadingToday> => {
      const { data, error } = await db.rpc("lesson_voice_reading_today", { p_session: sessionId });
      if (error) throw new Error(error.message);
      const t = readReadingToday(data);
      if (!t) throw new Error("The daily reading's answer was not understood.");
      return t;
    },
  });
}
