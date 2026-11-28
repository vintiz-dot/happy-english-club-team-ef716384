import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight, Plus, LayoutGrid, CalendarDays } from "lucide-react";
import AttendanceDrawer from "./AttendanceDrawer";
import AddSessionModal from "@/components/admin/AddSessionModal";
import { classPayFrom } from "@/lib/finance/classPayroll";
import {
  format,
  startOfMonth,
  endOfMonth,
  addMonths,
  subMonths,
  isToday,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  isSameMonth,
  isSameDay,
} from "date-fns";
import { formatVND } from "@/lib/money";
import { getStatusKey } from "@/components/calendar/lib/calendarStatus";
import { EmptyState, ErrorState, SkeletonRows, StatusBadge } from "@/components/aurelia";

interface EnhancedClassCalendarProps {
  classId: string;
}

type ViewMode = "cards" | "month";

const ClassCalendarEnhanced = ({ classId }: EnhancedClassCalendarProps) => {
  const [month, setMonth] = useState(new Date());
  const [selectedSession, setSelectedSession] = useState<any>(null);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [studentSearch, setStudentSearch] = useState("");
  const [addSessionDate, setAddSessionDate] = useState<Date | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>("cards");

  const { data: sessions, refetch, isLoading, isError, isFetching } = useQuery({
    queryKey: ["enhanced-class-sessions", classId, format(month, "yyyy-MM")],
    queryFn: async () => {
      const startDate = format(startOfMonth(month), "yyyy-MM-dd");
      const endDate = format(endOfMonth(month), "yyyy-MM-dd");

      const { data, error } = await supabase
        .from("sessions")
        .select(`
          id,
          date,
          start_time,
          end_time,
          status,
          teacher_id,
          rate_override_vnd,
          notes,
          class_id,
          classes (name),
          teachers (id, full_name),
          attendance (student_id, status)
        `)
        .eq("class_id", classId)
        .gte("date", startDate)
        .lte("date", endDate)
        .order("date");

      if (error) throw error;
      return data || [];
    },
  });

  const { data: enrolledStudents } = useQuery({
    queryKey: ["class-enrolled-students", classId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("enrollments")
        .select(`
          student_id,
          start_date,
          students (id, full_name)
        `)
        .eq("class_id", classId)
        .is("end_date", null);

      if (error) throw error;
      return data?.map(e => ({
        id: e.students?.id,
        full_name: e.students?.full_name,
        enrolled_since: e.start_date
      })) || [];
    },
  });

  const filteredSessions = useMemo(() => {
    if (!sessions) return [];
    let filtered = sessions;

    if (statusFilter !== "all") {
      filtered = filtered.filter(s => s.status === statusFilter);
    }

    if (studentSearch && enrolledStudents) {
      const matchingStudentIds = enrolledStudents
        .filter(s => s.full_name.toLowerCase().includes(studentSearch.toLowerCase()))
        .map(s => s.id);

      filtered = filtered.filter(s =>
        s.attendance?.some((a: any) => matchingStudentIds.includes(a.student_id))
      );
    }

    return filtered;
  }, [sessions, statusFilter, studentSearch, enrolledStudents]);

  // What this class's teaching costs this month: calculate-payroll's figure,
  // split by class (projected while open, what was paid once closed). This
  // card used to add up sessions.rate_override_vnd, a column the payroll
  // ignores, so it showed a cost nobody was paid. Null = figure unavailable.
  const { data: classPay } = useQuery({
    queryKey: ["class-calendar-pay", classId, format(month, "yyyy-MM")],
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke("calculate-payroll", {
        body: { month: format(month, "yyyy-MM") },
      });
      return error ? null : classPayFrom(data, classId);
    },
  });

  // Round 3 (ruling M1): the calendar no longer prints its own "Children enrolled now" (open-ended rows,
  // a different rule from the header's dated "enrolled today"); the header answers that question once.
  const monthStats = useMemo(() => {
    if (!sessions) return { total: 0 };
    return { total: sessions.length };
  }, [sessions]);

  // Round 3 (ruling M2, review finding 15): the lesson's state is decided by the Schedule's own display
  // rule (`getStatusKey`: Cancelled and Holiday first, then Held, then a started lesson never marked
  // "Needs attendance", then today, then scheduled). "Today" is a separate, secondary marker beside the
  // state, never instead of it, so a lesson cancelled today reads Cancelled, struck through.
  const getSessionStatus = (session: any) => {
    const key = getStatusKey({
      id: session.id,
      date: session.date,
      start_time: session.start_time || "00:00",
      end_time: session.end_time || session.start_time || "00:00",
      class_name: "",
      status: session.status,
    });
    const today = isToday(new Date(`${session.date}T00:00:00`));
    // The stored value is "Canceled"; a person reads "Cancelled", as on the Schedule (review R1 minor 12).
    if (key === "canceled") return { color: "bg-hec-danger-tint border-hec-danger/30", label: "Cancelled", today };
    if (key === "holiday") return { color: "bg-hec-sunken border-hec-line", label: "Holiday", today };
    if (key === "held") return { color: "bg-hec-sunken border-hec-line", label: "Held", today };
    if (key === "needsAttention") return { color: "bg-hec-warn-tint border-hec-warn/30", label: "Needs attendance", today };
    if (key === "today") return { color: "bg-hec-surface border-hec-brass", label: "Scheduled", today };
    return { color: "bg-hec-surface border-hec-line", label: "Scheduled", today };
  };

  // Month grid days
  const calendarDays = useMemo(() => {
    const monthStart = startOfMonth(month);
    const monthEnd = endOfMonth(month);
    const calStart = startOfWeek(monthStart, { weekStartsOn: 1 });
    const calEnd = endOfWeek(monthEnd, { weekStartsOn: 1 });
    return eachDayOfInterval({ start: calStart, end: calEnd });
  }, [month]);

  const sessionsByDate = useMemo(() => {
    const map: Record<string, any[]> = {};
    filteredSessions.forEach(s => {
      const key = s.date;
      if (!map[key]) map[key] = [];
      map[key].push(s);
    });
    return map;
  }, [filteredSessions]);

  const statusTone = (label: string): "neutral" | "success" | "danger" | "warn" =>
    label === "Cancelled"
      ? "danger"
      : label === "Held"
        ? "success"
        : label === "Needs attendance"
          ? "warn"
          : "neutral";

  return (
    <div className="space-y-6">
      {/* One header row: the month, the view, the one action (Aurelia ADM r2 craft pass: no boxed card around it). */}
      <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon" aria-label="Previous month" onClick={() => setMonth(subMonths(month, 1))}>
            <ChevronLeft className="h-5 w-5" />
          </Button>
          <Button variant="outline" onClick={() => setMonth(new Date())}>Today</Button>
          <h2 className="min-w-0 text-center font-display text-hec-h2 font-medium text-hec-ink sm:min-w-52">
            {format(month, "MMMM yyyy")}
          </h2>
          <Button variant="outline" size="icon" aria-label="Next month" onClick={() => setMonth(addMonths(month, 1))}>
            <ChevronRight className="h-5 w-5" />
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* View toggle */}
          <div className="flex overflow-hidden rounded-hec-md border border-hec-line-strong" role="group" aria-label="View">
            <Button
              variant={viewMode === "cards" ? "secondary" : "ghost"}
              size="sm"
              className="rounded-none px-3"
              aria-pressed={viewMode === "cards"}
              onClick={() => setViewMode("cards")}
            >
              <LayoutGrid className="h-4 w-4 mr-1" />
              List
            </Button>
            <Button
              variant={viewMode === "month" ? "secondary" : "ghost"}
              size="sm"
              className="rounded-none px-3"
              aria-pressed={viewMode === "month"}
              onClick={() => setViewMode("month")}
            >
              <CalendarDays className="h-4 w-4 mr-1" />
              Month
            </Button>
          </div>
          <Button onClick={() => setAddSessionDate(new Date())}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add a lesson
          </Button>
        </div>
      </div>

      {/* The month in three figures, as facts, not tiles. */}
      <dl className="flex flex-wrap gap-x-8 gap-y-3 text-hec-small">
        <div className="flex items-baseline gap-2">
          <dt className="text-hec-ink-soft">Lessons this month</dt>
          <dd className="font-medium tabular-nums text-hec-ink">{isLoading || isError ? "-" : monthStats.total}</dd>
        </div>
        {classPay !== undefined && (classPay === null || classPay > 0) && (
          <div className="flex items-baseline gap-2" title="Staff pay for this class this month (from payroll)">
            <dt className="text-hec-ink-soft">Staff pay this month</dt>
            <dd className="whitespace-nowrap font-medium tabular-nums text-hec-ink">
              {classPay === null ? "Figure unavailable" : `${formatVND(classPay)}`}
            </dd>
          </div>
        )}
      </dl>

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
        <div className="min-w-0 space-y-2 sm:w-48">
          <label htmlFor={`class-cal-status-${classId}`} className="block text-hec-small font-medium text-hec-ink">
            Status
          </label>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger id={`class-cal-status-${classId}`}>
              <SelectValue placeholder="All statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="Scheduled">Scheduled</SelectItem>
              <SelectItem value="Held">Held</SelectItem>
              {/* The stored value stays "Canceled"; a person reads "Cancelled", as on the Schedule. */}
              <SelectItem value="Canceled">Cancelled</SelectItem>
              <SelectItem value="Holiday">Holiday</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="min-w-0 space-y-2 sm:w-72">
          <label htmlFor={`class-cal-child-${classId}`} className="block text-hec-small font-medium text-hec-ink">
            Lessons with this child
          </label>
          <Input
            id={`class-cal-child-${classId}`}
            placeholder="A child's name"
            value={studentSearch}
            onChange={(e) => setStudentSearch(e.target.value)}
          />
        </div>
      </div>

      <section aria-label={viewMode === "cards" ? "Lessons of the month" : format(month, "MMMM yyyy")}>
        {isError ? (
          <ErrorState
            title="This month's lessons could not be loaded"
            body="This is not an empty month: the lessons did not arrive. Nothing was changed."
            onRetry={() => {
              void refetch();
            }}
            retrying={isFetching}
          />
        ) : isLoading ? (
          <SkeletonRows rows={4} figure={false} label="Loading this month's lessons" />
        ) : viewMode === "cards" ? (
          /* ── List view: one hairline row per lesson, the state in words ── */
          filteredSessions.length === 0 ? (
            <EmptyState
              kind={statusFilter !== "all" || studentSearch ? "filtered" : "none"}
              compact
              title={statusFilter !== "all" || studentSearch ? "No lesson matches" : "No lessons this month"}
              body={
                statusFilter !== "all" || studentSearch
                  ? "Try another status or name."
                  : "Add a lesson, or check the weekly slots on the Settings tab."
              }
            />
          ) : (
            <ul className="min-w-0 divide-y divide-hec-line rounded-hec-lg border border-hec-line bg-hec-surface shadow-hec-1">
              {filteredSessions.map((session) => {
                const status = getSessionStatus(session);
                // Round 3 (ruling M1b): no roster count on a lesson row. Who was enrolled on THIS lesson's
                // date is not loaded here (the enrolment read keeps only open-ended rows), so today's roster
                // is not printed beside a September lesson. The lesson's own marks are its own data.
                const markedCount = Array.isArray(session.attendance) ? session.attendance.length : 0;
                const teacherName = (session.teachers as any)?.full_name as string | undefined;
                return (
                  <li key={session.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedSession(session)}
                      className="grid min-h-hec-target w-full grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-1 px-4 py-3 text-left text-hec-ink transition-colors duration-hec-1 ease-hec hover:bg-hec-sunken/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-hec-ring sm:grid-cols-[10rem_8rem_minmax(0,1fr)_auto] sm:items-center"
                    >
                      <span className={`text-hec-small font-semibold ${status.label === "Cancelled" ? "line-through decoration-hec-danger/60" : ""}`}>
                        {format(new Date(session.date), "EEE d MMM")}
                      </span>
                      <span className="col-start-1 text-hec-small tabular-nums text-hec-ink-soft sm:col-start-auto">
                        {session.start_time?.slice(0, 5)}-{session.end_time?.slice(0, 5)}
                      </span>
                      <span className="col-start-1 min-w-0 whitespace-normal break-words text-hec-small text-hec-ink-soft [hyphens:none] sm:col-start-auto">
                        {teacherName || "No teacher"}
                        {markedCount > 0 ? <span className="tabular-nums"> · {markedCount} marked</span> : null}
                      </span>
                      <span className="col-start-2 row-start-1 flex flex-wrap items-center justify-end gap-1.5 justify-self-end sm:col-start-auto sm:row-start-auto">
                        <StatusBadge tone={statusTone(status.label)}>{status.label}</StatusBadge>
                        {/* "Today" is secondary: a plain brass word beside the state, never instead of it. */}
                        {status.today ? (
                          <span className="text-hec-caption font-semibold text-hec-brass">Today</span>
                        ) : null}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )
        ) : (
          /* ── Month Grid View ── At 375 the grid borrows the page gutter so each day is a 44 px target. */
          <div className="-mx-2 sm:mx-0">
            {/* Day headers */}
            <div className="grid grid-cols-7 mb-1">
              {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(d => (
                <div key={d} className="py-2 text-center text-hec-caption font-medium text-hec-ink-soft">
                  {d}
                </div>
              ))}
            </div>

            {/* Day cells */}
            <div className="grid grid-cols-7 border-l border-t border-hec-line">
              {calendarDays.map(day => {
                const dateStr = format(day, "yyyy-MM-dd");
                const daySessions = sessionsByDate[dateStr] || [];
                const inMonth = isSameMonth(day, month);
                const today = isToday(day);

                return (
                  <div
                    key={dateStr}
                    className={`min-h-20 min-w-0 border-b border-r border-hec-line p-0 sm:p-1 ${
                      !inMonth ? "bg-hec-sunken/60" : today ? "bg-hec-raised ring-1 ring-inset ring-hec-brass/40" : "bg-hec-surface"
                    }`}
                  >
                    <div className={`mb-1 px-1 text-hec-caption font-medium tabular-nums sm:px-0 ${
                      today ? "font-semibold text-hec-brass" : !inMonth ? "text-hec-ink-faint" : "text-hec-ink"
                    }`}>
                      {format(day, "d")}
                    </div>

                    <div className="space-y-0.5">
                      {daySessions.map((s: any) => {
                        const status = getSessionStatus(s);
                        const teacherName = (s.teachers as any)?.full_name as string | undefined;
                        return (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => setSelectedSession(s)}
                            aria-label={`${format(day, "d MMMM")}${status.today ? " (today)" : ""}, ${s.start_time?.slice(0, 5)}, ${teacherName || "no teacher"}: ${status.label}`}
                            className={`min-h-hec-target w-full whitespace-normal break-words rounded-hec-sm border px-1 py-1 text-left text-hec-caption text-hec-ink [hyphens:none] transition-shadow duration-hec-1 ease-hec hover:shadow-hec-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring ${status.color} ${status.label === "Cancelled" ? "line-through decoration-hec-danger/60" : ""}`}
                          >
                            <span className="font-medium tabular-nums">{s.start_time?.slice(0, 5)}</span>
                            {" "}
                            {/* The whole name, wrapped: a name is never cut (DESIGN_SYSTEM s.13). */}
                            <span className="hidden text-hec-ink-soft sm:inline">{teacherName || "-"}</span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Click empty day to add session */}
                    {inMonth && daySessions.length === 0 && (
                      <button
                        type="button"
                        onClick={() => setAddSessionDate(day)}
                        aria-label={`Add a lesson on ${format(day, "d MMMM")}`}
                        className="flex min-h-hec-target w-full items-center justify-center rounded-hec-sm opacity-0 transition-opacity duration-hec-1 ease-hec hover:opacity-100 focus-visible:opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring"
                      >
                        <Plus className="h-4 w-4 text-hec-ink-soft" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Legend for the month grid, where a lesson is a tinted box: the word, the box and a note. */}
            <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-hec-caption text-hec-ink" aria-label="What the boxes mean">
              <li className="flex items-center gap-2"><span aria-hidden className="h-3 w-5 rounded-hec-sm border border-hec-line bg-hec-surface" />Scheduled</li>
              <li className="flex items-center gap-2"><span aria-hidden className="h-3 w-5 rounded-hec-sm border border-hec-brass bg-hec-surface" />Today, still to come</li>
              <li className="flex items-center gap-2"><span aria-hidden className="h-3 w-5 rounded-hec-sm border border-hec-warn/30 bg-hec-warn-tint" />Needs attendance</li>
              <li className="flex items-center gap-2"><span aria-hidden className="h-3 w-5 rounded-hec-sm border border-hec-line bg-hec-sunken" />Held or holiday</li>
              <li className="flex items-center gap-2"><span aria-hidden className="h-3 w-5 rounded-hec-sm border border-hec-danger/30 bg-hec-danger-tint" />Cancelled (struck through)</li>
            </ul>
          </div>
        )}
      </section>

      {selectedSession && (
        <AttendanceDrawer
          session={{
            ...selectedSession,
            class_id: classId,
            class_name: (selectedSession as any).classes?.name || "Session",
          }}
          onClose={() => {
            setSelectedSession(null);
            refetch();
          }}
        />
      )}

      {addSessionDate && (
        <AddSessionModal
          classId={classId}
          date={addSessionDate}
          open={!!addSessionDate}
          onClose={() => setAddSessionDate(null)}
          onSuccess={() => {
            refetch();
            setAddSessionDate(null);
          }}
        />
      )}
    </div>
  );
};

export default ClassCalendarEnhanced;
