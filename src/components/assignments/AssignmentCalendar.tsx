import { useMemo, useState, useContext, useRef, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { readHomeworkList } from "@/lib/studentHomework";
import { buildMonthGrid, todayKey, dayjs } from "@/lib/date";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon, Clock, Info } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { StudentProfileContext } from "@/contexts/StudentProfileContext";
import { EmptyState, ErrorState, SkeletonRows, StatusBadge, Surface, FOCUS, NAME } from "@/components/aurelia";
import { cn } from "@/lib/utils";
import { studentCopy, type CopyEntry } from "@/lib/copy/student";
import { studentPagesCopy as P } from "@/lib/copy/studentPages";
import { BiText } from "@/components/student/walls/BiText";
import { LkText } from "@/components/student/looking/LkText";
import { useChildAudience } from "@/components/student/familyAudience";

type Assignment = {
  id: string;
  title: string;
  due_date: string;
  class_id: string;
  classes: { name: string; id: string };
  homework_submissions?: Array<{
    id: string;
    status: string;
    student_id: string;
    submitted_at: string | null;
    graded_at: string | null;
  }>;
};

interface AssignmentCalendarProps {
  onSelectAssignment?: (assignment: Assignment) => void;
  role: "student" | "teacher" | "admin";
  classId?: string;
}

/** STU-PAGES-R3: the child's calendar sits on the one card recipe (`Surface`); staff keep the shadcn Card exactly. */
function CalFrame({ kid, children }: { kid: boolean; children: ReactNode }) {
  return kid ? <Surface padding="md">{children}</Surface> : <Card className="p-4 md:p-6">{children}</Card>;
}

// A function, not a comparison: inside the staff-or-student branches TypeScript has already narrowed `role`.
const isStudentRole = (r: string) => r === "student";

export function AssignmentCalendar({ onSelectAssignment, role, classId }: AssignmentCalendarProps) {
  const [currentMonth, setCurrentMonth] = useState(dayjs().format("YYYY-MM"));
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const lastDateRef = useRef<string | null>(null);
  const context = useContext(StudentProfileContext);
  const studentId = context?.studentId;
  const isHydrated = context?.isHydrated;
  // STU-PAGES-R3 (m8): the child's calendar speaks the child's words, with the Vietnamese beneath for the bands that
  // ask (always for a family sign-in). The staff branch below is unchanged, word for word.
  const kid = role === "student";
  const { family } = useChildAudience();
  const say = (entry: CopyEntry) => <BiText entry={entry} always={family} viClassName="text-hec-caption" />;

  // Use the same logic as AssignmentsList - fetch enrollments, then homeworks with submissions
  const { data: assignmentsData, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["assignment-calendar", currentMonth, studentId, classId, role],
    queryFn: async () => {
      if (role === "student" && studentId) {
        // Use RPC to bypass RLS
        const { data, error } = await readHomeworkList(supabase, studentId);

        // A failed read is an error on screen, never an empty month.
        if (error) throw error;

        const result = data as any;
        const homeworks: any[] = result?.homeworks || [];
        const submissions: any[] = result?.submissions || [];
        const submissionMap = new Map(submissions.map((s: any) => [s.homework_id, s]));

        return homeworks.map((hw: any) => ({
          ...hw,
          homework_submissions: submissionMap.has(hw.id) ? [submissionMap.get(hw.id)] : [],
        }));
      }
      
      return [];
    },
    enabled: (role !== "student" || (!!studentId && isHydrated)),
    staleTime: 0,
  });
  const assignments: any[] = assignmentsData ?? [];

  const cells = useMemo(() => buildMonthGrid(currentMonth), [currentMonth]);
  
  const assignmentsByDate = useMemo(() => {
    const map: Record<string, Assignment[]> = {};
    if (!assignments) return map;
    
    for (const assignment of assignments) {
      if (assignment.due_date) {
        (map[assignment.due_date] ||= []).push(assignment);
      }
    }
    return map;
  }, [assignments]);

  if (isError) {
    return kid ? (
      <ErrorState
        title={<BiText entry={P["hwcal.errorTitle"]} always={family} />}
        body={<LkText k="lk.loadFailedBody" always={family} />}
        onRetry={() => void refetch()}
        retrying={isFetching}
      />
    ) : (
      <ErrorState
        title="The homework calendar could not be loaded"
        body="Nothing was changed."
        onRetry={() => void refetch()}
        retrying={isFetching}
      />
    );
  }

  // Early return for empty state. STU-PAGES-R3 (m8): the child's words, no card (the read is the child's whole list,
  // not one month, so the old "for this month" was not true either).
  if (!isLoading && assignments.length === 0 && studentId && role === "student") {
    return (
      <EmptyState
        kind="none"
        title={<BiText entry={P["hwcal.emptyTitle"]} always={family} />}
        body={<BiText entry={P["hwcal.emptyBody"]} always={family} />}
      />
    );
  }

  const getAssignmentStatus = (assignment: Assignment) => {
    const submissions = assignment.homework_submissions || [];
    const now = new Date();
    const dueDate = assignment.due_date ? new Date(assignment.due_date) : null;
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (role === "student") {
      const submission = submissions[0];
      
      if (submission?.status === "graded") return "graded";
      if (submission?.status === "submitted") return "submitted";
      
      if (!submission && dueDate) {
        const dueDay = new Date(dueDate);
        dueDay.setHours(0, 0, 0, 0);
        const daysDiff = Math.ceil((dueDay.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
        
        // Aurelia STU-PAGES-R2 (ruling 2): a child never meets a red "Late". Work past its date is simply still to do,
        // the wording of the homework list (homeworkLook.ts calmState: neutral "To do"). Staff keep "late" below.
        if (daysDiff === 0) return "due-today";
      }
      
      return "pending";
    }

    // For teacher/admin
    const gradedCount = submissions.filter(s => s.status === "graded").length;
    const submittedCount = submissions.filter(s => s.status === "submitted").length;
    const totalCount = submissions.length;

    if (gradedCount === totalCount && totalCount > 0) return "all-graded";
    if (submittedCount > 0) return "has-submissions";
    if (dueDate && dueDate < now) return "late";
    
    return "pending";
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "graded":
      case "all-graded":
        return "bg-hec-leaf";
      case "late":
        return "bg-hec-danger";
      case "due-today":
        return "bg-hec-warn";
      case "submitted":
      case "has-submissions":
        return "bg-hec-ink";
      default:
        return "bg-hec-ink-faint";
    }
  };

  const isToday = (d: string) => d === todayKey();
  const weekdayHeaders = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

  const navigateMonth = (direction: "prev" | "next") => {
    const newMonth = dayjs(currentMonth)
      .add(direction === "next" ? 1 : -1, "month")
      .format("YYYY-MM");
    setCurrentMonth(newMonth);
  };

  const goToToday = () => {
    setCurrentMonth(dayjs().format("YYYY-MM"));
  };

  // Keep showing the last day while the list animates closed, so it does not blank out mid-fade.
  if (selectedDate) lastDateRef.current = selectedDate;
  const shownDate = selectedDate ?? lastDateRef.current;
  const selectedDateAssignments = shownDate ? assignmentsByDate[shownDate] || [] : [];

  return (
    <CalFrame kid={kid}>
      <div className="space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <CalendarIcon className="h-5 w-5 shrink-0 text-hec-ink-soft" aria-hidden="true" />
            <h2 className="whitespace-nowrap text-hec-h3 font-semibold text-hec-ink">
              <span className="sm:hidden">{dayjs(currentMonth).format("MMM YYYY")}</span>
              <span className="hidden sm:inline">{dayjs(currentMonth).format("MMMM YYYY")}</span>
            </h2>
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigateMonth("prev")}
              aria-label={kid ? P["hwcal.prev"].en : "Previous month"}
              className="min-h-hec-target min-w-hec-target p-0"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={goToToday}
              className="min-h-hec-target px-3"
            >
              {kid ? P["sched.today"].en : "Today"}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigateMonth("next")}
              aria-label={kid ? P["hwcal.next"].en : "Next month"}
              className="min-h-hec-target min-w-hec-target p-0"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {role !== "student" ? (
          // The teacher read is not built: the query above returns nothing for staff (see the status file
          // docs/project-aurelia/status/TCH-GRADING.md, "Needs the lead"). Say so instead of an empty month.
          <p className="flex items-start gap-2 rounded-hec-md bg-hec-sunken p-3 text-hec-small text-hec-ink-soft">
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="min-w-0">
              Your homework's due dates are not drawn on this calendar yet. Each homework and its due date is listed
              under Create.
            </span>
          </p>
        ) : null}

        {/* Legend. STU-PAGES-R3 (m8): the child's legend in the child's words, Vietnamese beneath. */}
        {kid ? (
          <ul className="flex flex-wrap gap-x-4 gap-y-2 text-hec-caption text-hec-ink-soft">
            <li className="flex items-start gap-1.5"><span aria-hidden="true" className="mt-1 h-2 w-2 shrink-0 rounded-full bg-hec-leaf" />{say(P["sched.hw.graded"])}</li>
            <li className="flex items-start gap-1.5"><span aria-hidden="true" className="mt-1 h-2 w-2 shrink-0 rounded-full bg-hec-ink" />{say(P["sched.hw.handed"])}</li>
            <li className="flex items-start gap-1.5"><span aria-hidden="true" className="mt-1 h-2 w-2 shrink-0 rounded-full bg-hec-warn" />{say(P["hwcal.dueToday"])}</li>
            <li className="flex items-start gap-1.5"><span aria-hidden="true" className="mt-1 h-2 w-2 shrink-0 rounded-full bg-hec-ink-faint" />{say(P["sched.hw.todo"])}</li>
          </ul>
        ) : (
        <div className="flex flex-wrap gap-x-3 gap-y-2 text-hec-caption text-hec-ink-soft">
          <div className="flex items-center gap-1">
            <div className="h-2 w-2 rounded-full bg-hec-leaf" />
            <span>{isStudentRole(role) ? "Graded" : "All Graded"}</span>
          </div>
          <div className="flex items-center gap-1">
            <div className="h-2 w-2 rounded-full bg-hec-ink" />
            <span>{isStudentRole(role) ? "Submitted" : "Has Submissions"}</span>
          </div>
          <div className="flex items-center gap-1">
            <div className="h-2 w-2 rounded-full bg-hec-warn" />
            <span>Due Today</span>
          </div>
          {isStudentRole(role) ? (
            <div className="flex items-center gap-1">
              <div className="h-2 w-2 rounded-full bg-hec-ink-faint" />
              <span>{studentCopy["hwl.badge.todo"].en}</span>
            </div>
          ) : (
            <div className="flex items-center gap-1">
              <div className="h-2 w-2 rounded-full bg-hec-danger" />
              <span>Late</span>
            </div>
          )}
        </div>
        )}

        {/* Calendar Grid */}
        {isLoading ? (
          <SkeletonRows rows={5} figure={false} label={kid ? P["hwcal.loading"].en : "Loading the calendar"} />
        ) : (
          <>
            <div className="-mx-2 grid grid-cols-7 gap-0.5 text-hec-caption font-medium text-hec-ink-soft sm:mx-0 sm:gap-1">
              {weekdayHeaders.map((h) => (
                <div key={h} className="px-2 py-1 text-center">
                  {h}
                </div>
              ))}
            </div>
            {/* Ivory at 375: the grid borrows the card padding and a 2 px gap so seven columns keep 44 px targets (R08). */}
            <div className="-mx-2 grid grid-cols-7 gap-0.5 sm:mx-0 sm:gap-2">
              {cells.map((d) => {
                const dayAssignments = assignmentsByDate[d] || [];
                const isCurrentMonth = d.startsWith(currentMonth);
                
                return (
                  <button
                    key={d}
                    onClick={() => dayAssignments.length > 0 && setSelectedDate(d)}
                    className={
                      `relative min-h-16 rounded-hec-md border p-1 sm:min-h-[80px] sm:p-2 transition-colors duration-hec-1 ease-hec focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring ${
                            isToday(d) ? "border-hec-ink bg-hec-surface ring-1 ring-hec-ink" : isCurrentMonth ? "border-hec-line bg-hec-surface" : "border-hec-line bg-hec-paper"
                          } ${dayAssignments.length > 0 ? "cursor-pointer hover:bg-hec-sunken" : "cursor-default"}`
                    }
                  >
                    <div className="text-right mb-1">
                      <div className="text-hec-small font-medium tabular-nums text-hec-ink">
                        {dayjs(d).format("D")}
                      </div>
                    </div>
                    <div className="flex flex-col gap-1 mt-2">
                      {dayAssignments.slice(0, 3).map((assignment) => (
                        <div
                          key={assignment.id}
                          className={`h-2.5 rounded-full ${getStatusColor(
                            getAssignmentStatus(assignment)
                          )} ${""}`}
                          title={assignment.title}
                        />
                      ))}
                      {dayAssignments.length > 3 && (
                        <div className="text-center text-hec-caption font-medium text-hec-ink mt-0.5">
                          +{dayAssignments.length - 3}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Assignment Details Dialog */}
      <Dialog open={!!selectedDate} onOpenChange={(open) => !open && setSelectedDate(null)}>
        <DialogContent className="w-[calc(100%-2rem)] max-w-2xl">
          <DialogHeader>
            <DialogTitle className="pr-8 text-left leading-snug">
              {kid ? (
                <BiText entry={P["hwcal.dayTitle"]} vars={{ date: shownDate ? dayjs(shownDate).format("D MMMM YYYY") : "" }} always={family} />
              ) : (
                <>Assignments for {shownDate && dayjs(shownDate).format("MMMM D, YYYY")}</>
              )}
            </DialogTitle>
          </DialogHeader>
          <ScrollArea className="max-h-[60vh]">
            <div className="space-y-3">
              {selectedDateAssignments.map((assignment) => {
                const status = getAssignmentStatus(assignment);
                const submissions = assignment.homework_submissions || [];
                
                return (
                  <button
                    type="button"
                    key={assignment.id}
                    className={cn(
                      "block w-full rounded-hec-lg border border-hec-line bg-hec-surface p-4 text-left transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken",
                      FOCUS,
                    )}
                    onClick={() => {
                      // Close this list first, or the homework opens underneath it.
                      setSelectedDate(null);
                      onSelectAssignment?.(assignment);
                    }}
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <h3 className="break-words font-semibold text-hec-ink">{assignment.title}</h3>
                          <p className={cn(NAME, "text-hec-small text-hec-ink-soft")}>
                            {assignment.classes?.name || "No class"}
                          </p>
                        </div>
                        <StatusBadge
                          tone={
                            status === "graded" || status === "all-graded"
                              ? "success"
                              : status === "late"
                              ? "danger"
                              : status === "due-today"
                              ? "warn"
                              : "neutral"
                          }
                          icon={kid && status === "due-today" ? Clock : undefined}
                        >
                          {kid
                            ? say(
                                status === "graded"
                                  ? P["sched.hw.graded"]
                                  : status === "due-today"
                                  ? P["hwcal.dueToday"]
                                  : status === "submitted"
                                  ? P["sched.hw.handed"]
                                  : P["sched.hw.todo"],
                              )
                            : status === "graded"
                            ? "Graded"
                            : status === "all-graded"
                            ? "All Graded"
                            : status === "late"
                            ? "Late"
                            : status === "due-today"
                            ? "Due Today"
                            : status === "submitted"
                            ? "Submitted"
                            : status === "has-submissions"
                            ? `${submissions.filter(s => s.status === "submitted").length} Submissions`
                            : isStudentRole(role)
                            ? studentCopy["hwl.badge.todo"].en
                            : "Pending"}
                        </StatusBadge>
                      </div>
                      {role !== "student" && submissions.length > 0 && (
                        <div className="text-hec-caption text-hec-ink-soft">
                          {submissions.filter(s => s.status === "graded").length} graded ·{" "}
                          {submissions.filter(s => s.status === "submitted").length} submitted
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </ScrollArea>
        </DialogContent>
      </Dialog>
    </CalFrame>
  );
}
