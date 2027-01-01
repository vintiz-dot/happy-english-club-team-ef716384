import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { EMPTY_FLOW_STATE, parseReportFlowState, type ReportFlowState } from "@/lib/parentReportFlow";

type Rpc = (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>;
const rpc: Rpc = (fn, args) => (supabase as unknown as { rpc: Rpc }).rpc.call(supabase, fn, args);

/**
 * Shared homework status + last graded score loader for the signed-in pages: a parent's Class reports
 * and a student's lesson.
 * Uses get_student_report_homework_state (20261221050000); degrades quietly to empty state
 * on databases before that migration runs without adding extra get_student_homeworks calls.
 */
export function useReportHomeworkState(studentId: string | undefined): ReportFlowState {
  const q = useQuery({
    queryKey: ["student-report-homework-state", studentId],
    enabled: !!studentId,
    retry: false,
    staleTime: 60_000,
    queryFn: async (): Promise<ReportFlowState> => {
      try {
        const { data, error } = await rpc("get_student_report_homework_state", { p_student: studentId });
        if (error) return EMPTY_FLOW_STATE;
        return parseReportFlowState(data);
      } catch {
        return EMPTY_FLOW_STATE;
      }
    },
  });
  return q.data ?? EMPTY_FLOW_STATE;
}
