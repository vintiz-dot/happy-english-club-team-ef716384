/**
 * The class and lesson a teacher page was opened for (Project Aurelia C1 TCH-PAGES, 30 Nov 2026).
 *
 * The teacher day links a lesson's tools with `?class=<class id>&session=<lesson id>` (the names
 * /teacher/attendance and the Schedule already read for a lesson). A page that takes them preselects the class
 * (and, on the leaderboard, the lesson running now) and says so in one line above its content, with one way
 * to clear it. The rules are pure and tested: src/lib/teacherPageContext.ts.
 *
 * `useLessonContext` is the one read this adds: the lesson named in `?session=`, through the caller's own
 * client (RLS: a teacher reads their own lessons). It runs only when the address names a lesson; a failed or
 * empty answer is said in words and never changes what the page may do.
 */
import { useQuery } from "@tanstack/react-query";
import { CircleAlert, Filter } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { FOCUS } from "@/components/aurelia";
import { contextSentence, type ContextLesson, type ContextNote } from "@/lib/teacherPageContext";

export interface LessonContextRow extends ContextLesson {
  id: string;
  class_id: string | null;
  end_time?: string | null;
  status?: string | null;
}

/** The lesson in `?session=`: undefined when none is named or while it loads, null when not found, "failed". */
export function useLessonContext(sessionId: string | null): {
  lesson: LessonContextRow | null | "failed" | undefined;
  loading: boolean;
} {
  const query = useQuery({
    queryKey: ["teacher-page-lesson", sessionId],
    enabled: !!sessionId,
    staleTime: 5 * 60 * 1000,
    queryFn: async (): Promise<LessonContextRow | null> => {
      const { data, error } = await supabase
        .from("sessions")
        .select("id, class_id, date, start_time, end_time, status")
        .eq("id", sessionId!)
        .maybeSingle();
      // An id that is not a uuid (22P02) names no lesson: "not found", not a failed read.
      if (error && (error as { code?: string }).code === "22P02") return null;
      if (error) throw error;
      return (data as LessonContextRow | null) ?? null;
    },
  });
  if (!sessionId) return { lesson: undefined, loading: false };
  if (query.isPending) return { lesson: undefined, loading: true };
  if (query.isError) return { lesson: "failed", loading: false };
  return { lesson: query.data ?? null, loading: false };
}

/**
 * One quiet line: what the page is showing because of the link, and the way back to every class. Renders
 * nothing when the address names no class or lesson. `what` names the page in the sentence when the link is
 * not usable ("the grading list shows every class").
 */
export function PageContextNote({
  note,
  what,
  instead,
  onClear,
  clearLabel = "Show every class",
  className,
}: {
  note: ContextNote;
  what?: string;
  /** What happens when the link is not usable, said after "so". Default "<what> shows every class". */
  instead?: string;
  onClear?: () => void;
  clearLabel?: string;
  className?: string;
}) {
  if (note.kind === "none") return null;
  const problem = note.kind !== "class";
  const Icon = problem ? CircleAlert : Filter;
  return (
    <div
      role="status"
      className={cn(
        "flex min-w-0 flex-col items-start gap-2 rounded-hec-md border border-hec-line bg-hec-sunken px-4 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-4",
        className,
      )}
    >
      <p className="flex min-w-0 items-start gap-2 text-hec-small text-hec-ink">
        <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", problem ? "text-hec-warn" : "text-hec-ink-soft")} aria-hidden="true" />
        <span className="min-w-0 break-words">{contextSentence(note, what, instead)}</span>
      </p>
      {onClear ? (
        <button
          type="button"
          onClick={onClear}
          className={cn(
            "inline-flex min-h-hec-target items-center rounded-hec-md px-2 text-hec-small font-medium text-hec-ink underline underline-offset-4 transition-colors duration-hec-hover ease-hec hover:bg-hec-raised sm:ml-auto",
            FOCUS,
          )}
        >
          {problem ? "Clear the link" : clearLabel}
        </button>
      ) : null}
    </div>
  );
}
