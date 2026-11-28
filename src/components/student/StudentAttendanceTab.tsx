import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { format, startOfMonth, endOfMonth, eachDayOfInterval } from "date-fns";
import { cn } from "@/lib/utils";
import { AttendanceHeatmap } from "./AttendanceHeatmap";
import { ErrorState, Section, SkeletonCard, UnderlineTabs, UnderlineTabsContent } from "@/components/aurelia";

// Dot fills per state (tokens carry both themes).
const DOT = {
  ivory: { present: "bg-hec-leaf", absent: "bg-hec-danger-fill", excused: "bg-hec-ink-soft", canceled: "bg-hec-warn", holiday: "bg-hec-ink-faint", none: "bg-hec-sunken", onFill: "text-hec-paper" },
};

const getAttendanceColor = (sessionDate: string, sessionStatus: string, attendanceStatus: string | undefined, c: typeof DOT.ivory) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const sessDate = new Date(sessionDate);
  sessDate.setHours(0, 0, 0, 0);
  
  // Future dates always show as Scheduled (muted)
  if (sessDate > today) {
    return c.none;
  }
  
  // Past/today dates: check status
  if (sessionStatus === 'Canceled') return c.canceled;
  if (sessionStatus === 'Holiday') return c.holiday;
  
  // For Held or Scheduled sessions in the past, show attendance colors
  if (attendanceStatus === 'Present') return c.present;
  if (attendanceStatus === 'Absent') return c.absent;
  if (attendanceStatus === 'Excused') return c.excused;
  
  return c.none;
};

export function StudentAttendanceTab({ studentId }: { studentId: string }) {
  const dot = DOT.ivory;
  const [selectedMonth, setSelectedMonth] = useState(format(new Date(), "yyyy-MM"));

  const { data: sessions, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["student-attendance", studentId, selectedMonth],
    queryFn: async () => {
      const monthStart = `${selectedMonth}-01`;
      const monthEnd = new Date(selectedMonth + "-01");
      monthEnd.setMonth(monthEnd.getMonth() + 1);
      monthEnd.setDate(0);

      // Get sessions with LEFT JOIN to attendance so future sessions show up
      const { data, error } = await supabase
        .from("sessions")
        .select(`
          id,
          date,
          start_time,
          end_time,
          status,
          class_id,
          class:classes(name),
          attendance!left(status, student_id)
        `)
        .gte("date", monthStart)
        .lte("date", monthEnd.toISOString().split('T')[0])
        .order("date");

      if (error) throw error;

      // Filter to only sessions where student is enrolled
      const { data: enrollments } = await supabase
        .from("enrollments")
        .select("class_id, start_date, end_date")
        .eq("student_id", studentId);

      if (!enrollments) return [];

      // Filter sessions based on enrollment dates
      return data?.filter(session => {
        const enrollment = enrollments.find(e => e.class_id === session.class_id);
        if (!enrollment) return false;
        
        const sessionDate = new Date(session.date);
        const startDate = new Date(enrollment.start_date);
        const endDate = enrollment.end_date ? new Date(enrollment.end_date) : null;
        
        return sessionDate >= startDate && (!endDate || sessionDate <= endDate);
      }).map(session => ({
        ...session,
        attendance: Array.isArray(session.attendance) 
          ? session.attendance.find((a: any) => a.student_id === studentId) 
          : session.attendance
      })) || [];
    },
  });

  const days = eachDayOfInterval({
    start: startOfMonth(new Date(selectedMonth + "-01")),
    end: endOfMonth(new Date(selectedMonth + "-01")),
  });

  const sessionsByDate = sessions?.reduce((acc: any, session: any) => {
    if (!acc[session.date]) acc[session.date] = [];
    acc[session.date].push(session);
    return acc;
  }, {});

  const LEGEND: { key: keyof typeof DOT.ivory; label: string }[] = [
    { key: "present", label: "Present" },
    { key: "absent", label: "Absent" },
    { key: "excused", label: "Excused" },
    { key: "canceled", label: "Canceled" },
    { key: "holiday", label: "Holiday" },
    { key: "none", label: "Scheduled (future)" },
  ];

  return (
    <UnderlineTabs
      label="Attendance views"
      defaultValue="heatmap"
      items={[
        { value: "heatmap", label: "Activity heatmap" },
        { value: "calendar", label: "Calendar" },
      ]}
    >
      <UnderlineTabsContent value="heatmap" className="space-y-4">
        <Section title="Attendance activity" size="md" divided={false}>
          <AttendanceHeatmap studentId={studentId} />
        </Section>
      </UnderlineTabsContent>

      <UnderlineTabsContent value="calendar" className="space-y-8">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <Label htmlFor="attendance-month">Month</Label>
          <Input
            id="attendance-month"
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="w-full tabular-nums sm:w-48"
          />
        </div>

        <Section title="Legend" size="md" divided={false}>
          <ul className="flex flex-wrap gap-x-6 gap-y-2 text-hec-small text-hec-ink">
            {LEGEND.map((item) => (
              <li key={item.key} className="flex items-center gap-2">
                <span aria-hidden="true" className={cn("h-4 w-4 rounded-full border border-hec-line", dot[item.key])} />
                <span>{item.label}</span>
              </li>
            ))}
          </ul>
        </Section>

        <Section title="Attendance calendar" size="md">
          {isLoading ? (
            <SkeletonCard lines={5} label="Loading attendance" />
          ) : isError ? (
            <ErrorState
              title="The attendance could not be loaded"
              body="Nothing was changed."
              onRetry={() => void refetch()}
              retrying={isFetching}
            />
          ) : (
            <div className="grid grid-cols-7 gap-1 sm:gap-2">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
                <div key={day} className="text-center text-hec-caption font-medium text-hec-ink-soft">
                  {day}
                </div>
              ))}

              {Array.from({ length: startOfMonth(new Date(selectedMonth + "-01")).getDay() }).map((_, i) => (
                <div key={`empty-${i}`} />
              ))}

              {days.map((day) => {
                const dateStr = format(day, "yyyy-MM-dd");
                const daySessions = sessionsByDate?.[dateStr] || [];

                return (
                  <div
                    key={dateStr}
                    className="min-h-[72px] min-w-0 rounded-hec-md border border-hec-line p-1 sm:min-h-[80px] sm:p-2"
                  >
                    <div className="mb-1 text-hec-small font-medium tabular-nums text-hec-ink">{format(day, "d")}</div>
                    <div className="space-y-1">
                      {daySessions.map((session: any) => {
                        const state = session.attendance?.status || "Scheduled";
                        const fill = getAttendanceColor(
                          session.date,
                          session.status,
                          session.attendance?.status,
                          dot
                        );
                        return (
                          <span
                            key={session.id}
                            className={cn(
                              "flex h-8 w-8 items-center justify-center rounded-full border border-hec-line text-hec-caption font-medium tabular-nums",
                              fill === dot.none ? "text-hec-ink" : dot.onFill,
                              fill
                            )}
                            title={`${session.class?.name} - ${state}`}
                          >
                            <span className="sr-only">{`${session.class?.name ?? "Class"}, ${state}, starts at `}</span>
                            {format(new Date(`2000-01-01T${session.start_time}`), "HH")}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Section>
      </UnderlineTabsContent>
    </UnderlineTabs>
  );
}
