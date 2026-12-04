import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { format, parseISO } from "date-fns";
import { BookOpen, Zap, Star, Clock, Award, GraduationCap } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { EmptyState, SkeletonRows } from "@/components/aurelia";
import { useCopy } from "@/lib/copy/useCopy";
import { PageError } from "@/components/student/looking/PageError";

interface PointHistoryTabProps {
  studentId: string;
  classId: string;
  selectedMonth: string; // YYYY-MM format
}

// The type is told by icon and word, so one quiet colour; brass only for the reward-like types.
const typeConfig: Record<string, { icon: typeof BookOpen; label: string; color: string }> = {
  homework: { icon: BookOpen, label: "Homework", color: "text-hec-ink-soft" },
  participation: { icon: Zap, label: "Participation", color: "text-hec-brass" },
  reading_theory: { icon: GraduationCap, label: "Reading Theory", color: "text-hec-ink-soft" },
  bonus: { icon: Star, label: "Bonus", color: "text-hec-brass" },
  attendance: { icon: Clock, label: "Attendance", color: "text-hec-leaf" },
  manual: { icon: Award, label: "Manual", color: "text-hec-ink-soft" },
};

export function PointHistoryTab({ studentId, classId, selectedMonth }: PointHistoryTabProps) {
  const { en } = useCopy();
  const { data: transactions, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["point-history", studentId, classId, selectedMonth],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("point_transactions")
        .select("*")
        .eq("student_id", studentId)
        .eq("class_id", classId)
        .eq("month", selectedMonth)
        .order("created_at", { ascending: false });

      if (error) throw error;
      return data;
    },
  });

  if (isLoading) return <SkeletonRows rows={5} figure label="Loading the point history" />;

  if (isError) {
    return (
      <PageError
        title="The point history could not be loaded."
        body="Nothing was changed. Check the connection and try again."
        onRetry={() => { void refetch(); }}
        retrying={isFetching}
      />
    );
  }

  if (!transactions || transactions.length === 0) {
    return <EmptyState kind="none" compact title="No point transactions this month" body={en("lk.analytics.rangeEmpty")} />;
  }

  return (
    <ScrollArea className="h-[300px] pr-4">
      <ul className="divide-y divide-hec-line">
        {transactions.map((tx) => {
          const config = typeConfig[tx.type] || typeConfig.manual;
          const Icon = config.icon;
          const isPositive = tx.points > 0;

          return (
            <li key={tx.id} className="flex items-start gap-3 py-3">
              <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-hec-sunken ${config.color}`}>
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>

              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-x-2 text-hec-small font-medium text-hec-ink">
                  <span>{config.label}</span>
                  {tx.homework_title && (
                    <span className="whitespace-normal break-words font-normal text-hec-ink-soft">{tx.homework_title}</span>
                  )}
                </p>
                {tx.notes && (
                  <p className="mt-1 whitespace-normal break-words text-hec-small text-hec-ink-soft">{tx.notes}</p>
                )}
                <p className="mt-1 text-hec-caption tabular-nums text-hec-ink-soft">
                  {format(parseISO(tx.created_at), "d MMM, h:mm a")}
                </p>
              </div>

              {/* A deduction is a plain minus in ink; only a gain is leaf. */}
              <span className={`shrink-0 text-hec-h3 font-semibold tabular-nums ${isPositive ? "text-hec-leaf" : "text-hec-ink"}`}>
                {isPositive ? "+" : ""}
                {tx.points}
              </span>
            </li>
          );
        })}
      </ul>
    </ScrollArea>
  );
}
