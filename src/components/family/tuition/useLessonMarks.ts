/**
 * The teacher's marks behind the month's held "Present" lessons on the family's tuition statement (Aurelia C3 FAM,
 * R6 Major 1). calculate-tuition calls a lesson "Present" when its row is the untouched seed too; the page reads the
 * child's OWN attendance rows for exactly those lessons, as the caller (RLS: a family reads its children's register),
 * and tuitionLessonMarks.lineWord decides the word. Nothing is written; no figure comes from here.
 *
 * Two reads of `attendance`, both limited to this child and those lessons, neither naming `notes` in its select (no
 * note text reaches the browser; the family home's rule, FamilyDashboard.isUnmarkedSeed):
 *  - `session_id, marked_by`: every row the family can see (who marked it; a lesson it cannot see stays unchecked);
 *  - `session_id`, filtered `status = Present`, `marked_by is null`, `notes is null`: the untouched seeds.
 * Either one failing: `failed` (the page says the marks could not be checked; never a guess).
 */
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { MarkRead } from "@/components/family/tuitionLessonMarks";

export function useLessonMarks(
  studentId: string | undefined,
  sessionIds: readonly string[],
): { marks: MarkRead; retry: () => void; retrying: boolean } {
  const signature = [...new Set(sessionIds)].sort().join(",");
  const ids = useMemo(() => (signature ? signature.split(",") : []), [signature]);
  const enabled = !!studentId && ids.length > 0;
  const q = useQuery({
    queryKey: ["family-tuition-marks", studentId ?? "", ids],
    enabled,
    staleTime: 30_000,
    queryFn: async () => {
      const [all, seed] = await Promise.all([
        supabase.from("attendance").select("session_id, marked_by").eq("student_id", studentId!).in("session_id", ids),
        supabase
          .from("attendance")
          .select("session_id")
          .eq("student_id", studentId!)
          .in("session_id", ids)
          .eq("status", "Present")
          .is("marked_by", null)
          .is("notes", null),
      ]);
      if (all.error) throw all.error;
      if (seed.error) throw seed.error;
      return {
        rows: (all.data ?? []).map((r) => ({ session_id: r.session_id, marked_by: r.marked_by ?? null })),
        seeds: (seed.data ?? []).map((r) => r.session_id).filter((id): id is string => typeof id === "string"),
      };
    },
  });

  let marks: MarkRead;
  if (!enabled) marks = { status: "none" };
  else if (q.data) marks = { status: "ready", rows: q.data.rows, seeds: q.data.seeds };
  else if (q.isError) marks = { status: "failed" };
  else marks = { status: "pending" };

  return {
    marks,
    retry: () => {
      void q.refetch();
    },
    retrying: q.isFetching,
  };
}
