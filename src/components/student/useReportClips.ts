/**
 * The class clips of the lesson reports on screen (ReportClips draws them). One read for all the reports shown; a
 * database that does not have the clips yet (20261210170000) answers with an error, read as "no clips".
 */
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { clipsByReport, toReportClips, type ReportClip } from "@/lib/reportClips";

type Rpc = (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>;

/** The clips of the reports on screen, by report. Empty while loading, on an older database, or when there are none. */
export function useReportClips(studentId: string | undefined, reportIds: string[], linkToken: string | null): Map<string, ReportClip[]> {
  const ids = useMemo(() => [...reportIds].sort(), [reportIds]);
  const q = useQuery({
    queryKey: ["lesson-report-clips", linkToken ?? studentId, ids],
    enabled: ids.length > 0 && (!!linkToken || !!studentId),
    staleTime: 10 * 60_000,
    retry: false,
    queryFn: async () => {
      const rpc = (supabase as unknown as { rpc: Rpc }).rpc.bind(supabase);
      const { data, error } = linkToken
        ? await rpc("lesson_report_clips_by_link", { p_token: linkToken, p_reports: ids })
        : await rpc("lesson_report_clips", { p_student: studentId, p_reports: ids });
      if (error) return [];
      return toReportClips(data);
    },
  });
  return useMemo(() => clipsByReport(q.data ?? []), [q.data]);
}
