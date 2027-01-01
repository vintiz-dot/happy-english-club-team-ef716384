import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { readHomeworkList } from "@/lib/studentHomework";
import { format, isPast, parse, startOfMonth, endOfMonth } from "date-fns";
import { CheckCircle, Clock, BookOpen, Calendar, Target, ChevronRight, NotebookPen } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import HomeworkDetailDialog from "@/components/student/HomeworkDetailDialog";
import { SkeletonRows, SkeletonText, StatusBadge } from "@/components/aurelia";
import { BiText } from "@/components/student/band/BiText";
import { studentPagesCopy as P } from "@/lib/copy/studentPages";
import { PageError } from "@/components/student/looking/PageError";

interface QuestLogTabProps {
  studentId: string;
  classId: string;
  selectedMonth: string; // YYYY-MM format
  viewerStudentId?: string; // The logged-in student (for read-only mode when viewing classmates)
}

type MissionStatus = "completed" | "pending" | "missing" | "active";

function getMissionStatus(
  submission: { status: string; graded_at: string | null } | null,
  dueDate: string | null
): MissionStatus {
  if (!submission) {
    // No submission
    if (!dueDate) return "active";
    return isPast(new Date(dueDate)) ? "missing" : "active";
  }

  // Check actual status field from database
  if (submission.status === 'graded') {
    return "completed";
  }

  if (submission.status === 'submitted') {
    return "pending";
  }

  // Fallback for any other status
  return "pending";
}

/**
 * The status, in an icon and a word. A homework that was not handed in is a plain fact, never red and never a
 * blame word (owner's ruling): it reads "Not handed in" in neutral ink. The value of `status` is unchanged.
 */
function getStatusBadge(status: MissionStatus) {
  switch (status) {
    case "completed":
      return <StatusBadge tone="success" icon={CheckCircle}>Completed</StatusBadge>;
    case "pending":
      return <StatusBadge tone="neutral" icon={Clock}>Waiting for your teacher</StatusBadge>;
    case "missing":
      return <StatusBadge tone="neutral" icon={NotebookPen}>Not handed in</StatusBadge>;
    case "active":
      return <StatusBadge tone="neutral" icon={Target}>Open</StatusBadge>;
  }
}

export function QuestLogTab({ studentId, classId, selectedMonth, viewerStudentId }: QuestLogTabProps) {
  const [selectedHomework, setSelectedHomework] = useState<any>(null);

  // Calculate month date range
  const monthStart = startOfMonth(parse(selectedMonth, "yyyy-MM", new Date()));
  const monthEnd = endOfMonth(monthStart);
  const monthStartStr = format(monthStart, "yyyy-MM-dd");
  const monthEndStr = format(monthEnd, "yyyy-MM-dd");

  // Determine if viewing own profile or a classmate's
  const isViewingOwn = !viewerStudentId || viewerStudentId === studentId;

  // Fetch homework assignments with submission status and class info (filtered by month)
  const { data: missions, isLoading: loadingMissions, isError: missionsFailed, refetch: refetchMissions, isFetching: fetchingMissions } = useQuery({
    queryKey: ["student-quests", studentId, classId, selectedMonth],
    queryFn: async () => {
      // Use RPC to avoid RLS 500 errors
      const { data, error: rpcError } = await readHomeworkList(supabase, studentId);

      if (rpcError) throw rpcError;

      const result = data as any;
      const allHomeworks: any[] = result?.homeworks || [];
      const submissions: any[] = result?.submissions || [];
      const submissionMap = new Map(submissions.map((s: any) => [s.homework_id, s]));

      // Filter homeworks by class_id and month
      const startMs = monthStart.getTime();
      const endMs = monthEnd.getTime();

      const filtered = allHomeworks.filter(hw => {
        if (hw.class_id !== classId) return false;
        if (!hw.due_date) return false;
        const due = new Date(hw.due_date).getTime();
        return due >= startMs && due <= endMs;
      });

      return filtered.map(hw => ({
        ...hw,
        submission: submissionMap.get(hw.id) || null,
      }));
    },
  });

  // Fetch attendance summary (filtered by month)
  // STU-PAGES-R2 (ruling 3): this read already throws on its error; the figures below now read its state, so a failed
  // read is an ErrorState with Retry and never "0 Absent".
  const {
    data: attendance, isLoading: loadingAttendance, isError: attendanceFailed,
    refetch: refetchAttendance, isFetching: fetchingAttendance,
  } = useQuery({
    queryKey: ["student-attendance-summary", studentId, classId, selectedMonth],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("attendance")
        .select(`
          status,
          sessions!inner(class_id, date)
        `)
        .eq("student_id", studentId)
        .eq("sessions.class_id", classId)
        .gte("sessions.date", monthStartStr)
        .lte("sessions.date", monthEndStr);

      if (error) throw error;

      const summary = { present: 0, absent: 0, excused: 0, total: 0 };
      data?.forEach((entry) => {
        summary.total++;
        const statusLower = (entry.status || '').toLowerCase();
        if (statusLower === "present") summary.present++;
        else if (statusLower === "absent") summary.absent++;
        else if (statusLower === "excused") summary.excused++;
      });

      return summary;
    },
  });

  // Calculate quest completion stats
  const completed = missions?.filter((m) => getMissionStatus(m.submission, m.due_date) === "completed").length ?? 0;
  const total = missions?.length ?? 0;
  const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;

  return (
    <div className="space-y-8">
      {/* Mission progress and attendance, side by side: figures, not cards of cards */}
      <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
        <section aria-labelledby="quest-progress" className="space-y-3">
          <h3 id="quest-progress" className="flex items-center gap-2 font-display text-hec-h2 font-medium text-hec-ink">
            <BookOpen className="h-5 w-5 text-hec-ink-soft" aria-hidden="true" /><BiText entry={P["an.hw.progress"]} />
          </h3>
          {loadingMissions ? (
            <SkeletonText lines={2} label="Loading homework progress" />
          ) : missionsFailed ? (
            // The quest log below carries the error and its Retry; no 0 / 0 is drawn from a failed read.
            <p className="text-hec-small text-hec-ink-soft"><BiText entry={P["an.hw.progressFailed"]} /></p>
          ) : (
            <div className="space-y-2">
              <div className="flex justify-between text-hec-small">
                <span className="text-hec-ink-soft"><BiText entry={P["an.hw.done"]} /></span>
                <span className="font-semibold tabular-nums text-hec-ink">{completed} / {total}</span>
              </div>
              <Progress value={completionRate} className="h-3" />
              <p className="text-right text-hec-caption tabular-nums text-hec-ink-soft"><BiText entry={P["an.hw.rate"]} vars={{ n: completionRate }} /></p>
            </div>
          )}
        </section>

        {/* Attendance keeps its meaning: Absent is the one red, with its word */}
        <section aria-labelledby="quest-attendance" className="space-y-3">
          <h3 id="quest-attendance" className="flex items-center gap-2 font-display text-hec-h2 font-medium text-hec-ink">
            <Calendar className="h-5 w-5 text-hec-ink-soft" aria-hidden="true" /><BiText entry={P["an.hw.attendance"]} />
          </h3>
          {loadingAttendance ? (
            <SkeletonText lines={2} label="Loading attendance" />
          ) : attendanceFailed || !attendance ? (
            <PageError
              title="Attendance could not be loaded."
              body="Nothing was changed. Check the connection and try again."
              onRetry={() => { void refetchAttendance(); }}
              retrying={fetchingAttendance}
            />
          ) : (
            <dl className="grid grid-cols-3 gap-2 text-center">
              <div>
                <dd className="text-hec-h1 font-semibold tabular-nums text-hec-leaf">{attendance.present}</dd>
                <dt className="text-hec-caption text-hec-ink-soft">Present</dt>
              </div>
              <div>
                <dd className="text-hec-h1 font-semibold tabular-nums text-hec-danger">{attendance.absent}</dd>
                <dt className="text-hec-caption text-hec-ink-soft">Absent</dt>
              </div>
              <div>
                <dd className="text-hec-h1 font-semibold tabular-nums text-hec-ink">{attendance.excused}</dd>
                <dt className="text-hec-caption text-hec-ink-soft">Excused</dt>
              </div>
            </dl>
          )}
        </section>
      </div>

      {/* Mission List */}
      <section aria-labelledby="quest-log" className="space-y-3 border-t border-hec-line pt-6">
        <h3 id="quest-log" className="flex items-center gap-2 font-display text-hec-h2 font-medium text-hec-ink">
          <Target className="h-5 w-5 text-hec-ink-soft" aria-hidden="true" /><BiText entry={P["an.hw.list"]} />
        </h3>

        {loadingMissions ? (
          <SkeletonRows rows={3} figure={false} label="Loading the homework list" />
        ) : missionsFailed ? (
          <PageError
            title="The homework list could not be loaded."
            body="Nothing was changed. Check the connection and try again."
            onRetry={() => { void refetchMissions(); }}
            retrying={fetchingMissions}
          />
        ) : missions && missions.length > 0 ? (
          <ul className="divide-y divide-hec-line border-y border-hec-line">
            {missions.map((mission) => {
              const status = getMissionStatus(mission.submission, mission.due_date);
              const isDueSoon = mission.due_date && !isPast(new Date(mission.due_date)) &&
                new Date(mission.due_date).getTime() - Date.now() < 3 * 24 * 60 * 60 * 1000;

              return (
                <li key={mission.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedHomework(mission)}
                    className="flex min-h-hec-target w-full items-start justify-between gap-3 rounded-hec-sm py-3 text-left hover:bg-hec-sunken focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring"
                  >
                    <span className="block min-w-0 flex-1 space-y-1">
                      <span className="block whitespace-normal break-words font-semibold text-hec-ink">{mission.title}</span>
                      <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-hec-caption text-hec-ink-soft">
                        {mission.due_date && (
                          <span className="flex items-center gap-1 tabular-nums">
                            <Clock className="h-3 w-3" aria-hidden="true" />
                            Due: {format(new Date(mission.due_date), "d MMM yyyy")}
                          </span>
                        )}
                        {isDueSoon && status === "active" && <span className="font-medium text-hec-warn">Due soon</span>}
                        {mission.submission?.grade && (
                          <span className="font-semibold text-hec-leaf">Grade: {mission.submission.grade}</span>
                        )}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      {getStatusBadge(status)}
                      <ChevronRight className="h-4 w-4 text-hec-ink-soft" aria-hidden="true" />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="py-8 text-center text-hec-ink-soft">
            <BookOpen className="mx-auto mb-3 h-10 w-10 opacity-40" aria-hidden="true" />
            <p className="font-medium"><BiText entry={P["an.hw.none"]} /></p>
            <p className="text-hec-small"><BiText entry={P["an.hw.noneBody"]} /></p>
          </div>
        )}
      </section>

      {/* Homework Detail Dialog */}
      {selectedHomework && (
        <HomeworkDetailDialog
          homework={selectedHomework}
          studentId={studentId}
          isReadOnly={!isViewingOwn}
          onClose={() => setSelectedHomework(null)}
        />
      )}
    </div>
  );
}
