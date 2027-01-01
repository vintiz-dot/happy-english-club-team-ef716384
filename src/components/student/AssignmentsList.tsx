/**
 * The selected child's homework on the family hub (`/`): what is set, when it is due, and the hand-in.
 *
 * Aurelia FAM-HOME: presentation only. The same shared read (fetchStudentHomework, one query key with the homework
 * page and Home); a failed read is now an ErrorState with Retry instead of a bare "Loading" or "No assignments yet";
 * loading is a shaped skeleton; every chip carries its word (the due chip says "Past due" where it was red alone,
 * and keeps its meaning: red whenever the due date has passed, as before).
 */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { fetchStudentHomework } from "@/lib/studentHomework";
import { RichText } from "@/components/homework/RichText";
import { Button } from "@/components/ui/button";
import { Calendar, ChevronDown, ChevronUp } from "lucide-react";
import { format } from "date-fns";
import HomeworkSubmission from "./HomeworkSubmission";
import { getHomeworkStatus, ivoryStatusConfig } from "@/lib/homeworkStatus";
import { cn } from "@/lib/utils";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { EmptyState, ErrorState, SkeletonRows, StatusBadge } from "@/components/aurelia";
import { NAME } from "@/components/aurelia/shared";

interface AssignmentsListProps {
  studentId: string;
}

export default function AssignmentsList({ studentId }: AssignmentsListProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const { data: assignments, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["student-assignments", studentId],
    // Shared with the homework page and Home: a failed read throws, so it is never cached as "no homework".
    queryFn: () => fetchStudentHomework(supabase, studentId),
    staleTime: 2 * 60 * 1000,
  });

  if (isLoading) {
    return <SkeletonRows rows={3} label="Loading homework" />;
  }

  if (isError) {
    return (
      <ErrorState
        title="Homework could not be loaded"
        body="This is a connection problem, not an empty list. Nothing was changed."
        onRetry={() => refetch()}
        retrying={isFetching}
      />
    );
  }

  if (!assignments || assignments.length === 0) {
    return <EmptyState kind="none" title="No assignments yet" body="Homework the teacher sets appears here." />;
  }

  return (
    <div className="space-y-4">
      {assignments.map((assignment) => {
        const panel = ivoryStatusConfig[getHomeworkStatus(assignment)].panelClass;
        const pastDue = !!assignment.due_date && new Date(assignment.due_date) < new Date();

        return (
          <Collapsible
            key={assignment.id}
            open={expandedId === assignment.id}
            onOpenChange={() => setExpandedId(expandedId === assignment.id ? null : assignment.id)}
          >
            <article className={cn("min-w-0 space-y-4 rounded-hec-lg border p-4 shadow-hec-1 sm:p-6", panel)}>
              <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 flex-1 space-y-1">
                  <h3 className={cn(NAME, "font-display text-hec-h2 font-medium text-hec-ink")}>{assignment.title}</h3>
                  <p className={cn(NAME, "text-hec-small text-hec-ink-soft")}>{(assignment.classes as any)?.name}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                  {assignment.submission?.status === "graded" && assignment.submission.grade && (
                    <StatusBadge tone="brass">Grade: {assignment.submission.grade}</StatusBadge>
                  )}
                  {assignment.submission && (
                    <StatusBadge tone={assignment.submission.status === "graded" ? "success" : "neutral"}>
                      {assignment.submission.status}
                    </StatusBadge>
                  )}
                  {assignment.due_date ? (
                    <StatusBadge tone={pastDue ? "danger" : "neutral"} icon={Calendar}>
                      {pastDue ? "Past due · " : "Due "}
                      {format(new Date(assignment.due_date), "d MMM yyyy")}
                    </StatusBadge>
                  ) : (
                    <StatusBadge tone="neutral">No due date</StatusBadge>
                  )}
                </div>
              </div>

              {assignment.body ? <RichText html={assignment.body} size="sm" /> : assignment.body_preview ? <p className="text-hec-small text-hec-ink-soft">{assignment.body_preview}</p> : null}

              <CollapsibleTrigger asChild>
                <Button variant="outline" size="sm" className="min-h-hec-target w-full">
                  {expandedId === assignment.id ? (
                    <>
                      <ChevronUp className="mr-2 h-4 w-4" aria-hidden />
                      Hide Submission
                    </>
                  ) : (
                    <>
                      <ChevronDown className="mr-2 h-4 w-4" aria-hidden />
                      {assignment.submission ? "View Submission" : "Submit Homework"}
                    </>
                  )}
                </Button>
              </CollapsibleTrigger>

              <CollapsibleContent>
                <HomeworkSubmission
                  homeworkId={assignment.id}
                  studentId={studentId}
                  existingSubmission={assignment.submission}
                  // The task is printed above, so a video hand-in's cue card does not print it a second time (R9-STUDENT W2).
                  taskShown={assignment.body === undefined ? undefined : assignment.body}
                />
              </CollapsibleContent>
            </article>
          </Collapsible>
        );
      })}
    </div>
  );
}
