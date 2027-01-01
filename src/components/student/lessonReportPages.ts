/**
 * One child's approved lesson reports, newest first, in pages of ten. Shared by LessonReports (parents, /r/<token>) and
 * the student's Lessons and reports page (same query key, so moving between them asks for nothing twice).
 */
import { useMemo } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toLessonReportViews, type LessonReportView } from "@/lib/lessonReportView";

const PAGE = 10;
type Rpc = (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>;

/** YYYY-MM-DD of the day after, or null for a date it cannot read. */
export function dayAfter(date: string | undefined): string | null {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** One page of a child's reports: those of lessons before `before` (a day), newest first. */
export async function readLessonReports(studentId: string | undefined, before: string | null, limit = PAGE, parentLinkToken?: string): Promise<LessonReportView[]> {
  const rpc = (supabase as unknown as { rpc: Rpc }).rpc.bind(supabase);
  const { data, error } = parentLinkToken
    ? await rpc("lesson_reports_by_parent_link", { p_token: parentLinkToken, p_limit: limit, p_before: before })
    : await rpc("get_lesson_reports_for_student", { p_student: studentId, p_limit: limit, p_before: before });
  if (error) throw error;
  return toLessonReportViews(data);
}

export function useLessonReportPages(studentId: string | undefined, parentLinkToken?: string) {
  const q = useInfiniteQuery({
    queryKey: ["lesson-reports-for-student", studentId, parentLinkToken ?? null],
    enabled: !!studentId,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => readLessonReports(studentId, pageParam, PAGE, parentLinkToken),
    getNextPageParam: (last, all) => {
      if (last.length < PAGE) return undefined;
      const earlier = new Set(all.slice(0, -1).flat().map((v) => v.reportId));
      if (!last.some((v) => !earlier.has(v.reportId))) return undefined;
      return dayAfter(last[last.length - 1]?.date) ?? undefined;
    },
  });
  const reports = useMemo(() => {
    const seen = new Set<string>();
    return (q.data?.pages ?? []).flat().filter((v) => (seen.has(v.reportId) ? false : (seen.add(v.reportId), true)));
  }, [q.data]);
  return { q, reports };
}
