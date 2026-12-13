/**
 * Staff-only Review Quiz Analytics panel (Phase 3 items 3.2 & 3.5):
 *   - 3.2 Misconceptions by error type (class-wide + A to Z per child, never ranked)
 *   - 3.5 2–4 week spaced-recall retention comparison
 *
 * Reads only staff-accessible review quizzes and submissions for the visible sessions.
 */
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Lock } from "lucide-react";
import { Section, StatusBadge } from "@/components/aurelia";
import { supabase } from "@/integrations/supabase/client";
import {
  ERROR_TYPE_LABEL,
  buildMisconceptionSummary,
  buildQuizSpacedRetention,
  type QuizMetaRecord,
  type QuizSubmissionRecord,
} from "@/lib/quizAnalytics";
import type { QuizQuestionResult } from "@/lib/lessonQuiz";

const db = supabase as any;

export default function QuizAnalyticsCard({ sessionIds }: { sessionIds: string[] }) {
  const key = sessionIds.slice(0, 60).join(",");
  const q = useQuery({
    queryKey: ["quiz-phase3-analytics", key],
    enabled: sessionIds.length > 0,
    staleTime: 60_000,
    queryFn: async () => {
      const { data: reports, error: rErr } = await db
        .from("lesson_reports")
        .select("id, session_id, sessions(date)")
        .in("session_id", sessionIds.slice(0, 60));
      if (rErr || !reports?.length) return null;

      const reportIds = reports.map((r: any) => r.id);
      const dateByReport = new Map<string, string>(
        reports.map((r: any) => [r.id, String(r.sessions?.date ?? "")]),
      );

      const { data: quizzes, error: qErr } = await db
        .from("lesson_review_quizzes")
        .select("homework_id, report_id, questions")
        .in("report_id", reportIds);
      if (qErr || !quizzes?.length) return null;

      const hwIds = quizzes.map((x: any) => x.homework_id).filter(Boolean);
      if (!hwIds.length) return null;

      const { data: subs, error: sErr } = await db
        .from("homework_submissions")
        .select("homework_id, student_id, submitted_at, submission_text, students(full_name)")
        .in("homework_id", hwIds);
      if (sErr) return null;

      const quizRecords: QuizMetaRecord[] = quizzes
        .filter((x: any) => x.homework_id && Array.isArray(x.questions))
        .map((x: any) => ({
          homeworkId: x.homework_id,
          lessonDate: dateByReport.get(x.report_id) ?? "",
          questions: x.questions,
        }));

      const studentMap = new Map<string, string>();
      const subRecords: QuizSubmissionRecord[] = [];
      for (const s of subs ?? []) {
        if (!s.student_id || typeof s.submission_text !== "string") continue;
        studentMap.set(s.student_id, s.students?.full_name ?? "Student");
        try {
          const parsed = JSON.parse(s.submission_text);
          const results: QuizQuestionResult[] = Array.isArray(parsed?.results) ? parsed.results : [];
          if (results.length) {
            subRecords.push({
              homeworkId: s.homework_id,
              studentId: s.student_id,
              submittedAt: s.submitted_at ?? "",
              results,
            });
          }
        } catch {
          // Non-JSON homework submission — skip cleanly
        }
      }

      const students = [...studentMap.entries()].map(([id, name]) => ({ id, name }));
      return {
        students,
        quizzes: quizRecords,
        submissions: subRecords,
      };
    },
  });

  const analytics = useMemo(() => {
    if (!q.data) return null;
    return {
      misconceptions: buildMisconceptionSummary(q.data.students, q.data.quizzes, q.data.submissions),
      retention: buildQuizSpacedRetention(q.data.quizzes, q.data.submissions),
    };
  }, [q.data]);

  if (!analytics || q.data?.quizzes.length === 0) return null;

  return (
    <Section
      title="Review quiz misconceptions & 2–4 week retention"
      as="h2"
      size="md"
      action={<StatusBadge tone="neutral" icon={Lock}>Staff only</StatusBadge>}
    >
      <div className="space-y-4 text-hec-small text-hec-ink">
        <div className="rounded-hec-md border border-hec-line bg-hec-sunken/40 p-3">
          <p className="font-medium text-hec-ink">Delayed recall (2–4 weeks later)</p>
          <p className="mt-1 text-hec-ink-soft">{analytics.retention.summaryLine}</p>
        </div>

        <div className="space-y-2">
          <p className="font-medium text-hec-ink">Error types across marked quiz answers</p>
          {analytics.misconceptions.totalWrong === 0 ? (
            <p className="text-hec-ink-soft">
              No missed online review-quiz answers recorded for these lessons yet. Error patterns appear automatically as children submit quizzes.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap gap-2">
                {analytics.misconceptions.byType.map((b) => (
                  <span
                    key={b.type}
                    className="inline-flex items-center gap-1.5 rounded-full border border-hec-line bg-hec-raised px-3 py-1 text-hec-caption font-medium text-hec-ink"
                    title={ERROR_TYPE_LABEL[b.type].tip}
                  >
                    {ERROR_TYPE_LABEL[b.type].label}: {b.count} ({Math.round(b.share * 100)}%)
                  </span>
                ))}
              </div>
              <ul className="divide-y divide-hec-line border-y border-hec-line">
                {analytics.misconceptions.students
                  .filter((s) => s.wrong > 0)
                  .map((s) => (
                    <li key={s.studentId} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <span className="font-medium text-hec-ink">{s.name}</span>
                      <span className="text-hec-ink-soft">
                        {s.wrong} missed of {s.answered}
                        {s.topType ? ` · main pattern: ${ERROR_TYPE_LABEL[s.topType].label.toLowerCase()}` : ""}
                      </span>
                    </li>
                  ))}
              </ul>
            </>
          )}
        </div>
      </div>
    </Section>
  );
}
