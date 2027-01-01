import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { cleanTaps, type Tap } from "@/lib/childPart";

/** What the staff tapped for each child of a lesson (lesson_child_taps, staff only), and saving one child's taps whole. */
export function useLessonChildTaps(sessionId: string | undefined) {
  const qc = useQueryClient();
  const key = ["lesson-child-taps", sessionId];
  const taps = useQuery({
    queryKey: key, enabled: !!sessionId,
    queryFn: async (): Promise<Record<string, Tap[]>> => {
      const { data, error } = await supabase.from("lesson_child_taps").select("student_id, position, chip, target").eq("session_id", sessionId!).order("position");
      if (error) throw error;
      const by: Record<string, unknown[]> = {};
      for (const r of data ?? []) (by[r.student_id] ??= []).push(r);
      return Object.fromEntries(Object.entries(by).map(([id, rows]) => [id, cleanTaps(rows)]));
    },
  });
  const save = useMutation({
    // One after the other, so the last tap is the one that stands.
    scope: { id: `lesson-child-taps-${sessionId}` },
    mutationFn: async (a: { studentId: string; taps: Tap[] }) => {
      const { error } = await supabase.rpc("set_lesson_child_taps", { p_session: sessionId!, p_student: a.studentId, p_taps: a.taps as unknown as Json });
      if (error) throw error;
    },
    onMutate: async (a) => {
      await qc.cancelQueries({ queryKey: key });
      const before = qc.getQueryData<Record<string, Tap[]>>(key)?.[a.studentId] ?? [];
      qc.setQueryData<Record<string, Tap[]>>(key, (m) => ({ ...(m ?? {}), [a.studentId]: a.taps }));
      return { before };
    },
    onError: (_e, a, c) => qc.setQueryData<Record<string, Tap[]>>(key, (m) => ({ ...(m ?? {}), [a.studentId]: c?.before ?? [] })),
  });
  return { taps, save };
}
