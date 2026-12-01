import { useState, useMemo, useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
// C5 (R8-ADMIN Minor S7): the Schedule's own view icons (List = a list, Month = a grid). The class page drew a grid
// for List and the Schedule a grid for Month, and below sm the icon is the button's whole visible meaning.
import { ChevronLeft, ChevronRight, Plus, List, Grid3X3 } from "lucide-react";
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
} from "date-fns";
import {
  STATUS_ICON,
  STATUS_META_IVORY,
  STATUS_TONE,
  getStatusKey,
  type StatusKey,
} from "@/components/calendar/lib/calendarStatus";
import { patchSearch, readMonthParam, useParamState } from "@/components/calendar/lib/searchState";
import { EmptyState, ErrorState, Money, SkeletonRows, StatusBadge } from "@/components/aurelia";
import { TabIndicator } from "@/components/fx/TabIndicator";

interface EnhancedClassCalendarProps {
  classId: string;
}

type ViewMode = "cards" | "month";

/** The stored statuses the filter offers (the stored "Canceled" is shown as "Cancelled"). */
const STATUS_FILTERS = ["Scheduled", "Held", "Canceled", "Holiday"];

/** The history state of an entry this calendar pushed for an opened lesson. */
interface LessonEntryState {
  hecLessonOpened?: string;
}

/** The month grid's box for each state (the list says the state in a StatusBadge). */
const MONTH_BOX: Record<StatusKey, string> = {
  canceled: "bg-hec-danger-tint border-hec-danger/30",
  holiday: "bg-hec-sunken border-hec-line",
  held: "bg-hec-sunken border-hec-line",
  needsAttention: "bg-hec-warn-tint border-hec-warn/30",
  today: "bg-hec-surface border-hec-brass",
  scheduled: "bg-hec-surface border-hec-line",
};

const ClassCalendarEnhanced = ({ classId }: EnhancedClassCalendarProps) => {
  // Aurelia C1: the month, the view and the status filter live in the address (?month=YYYY-MM,
  // ?view=month, ?status=Held), so opening a lesson, its report or another tab of the class and
  // coming back finds the calendar as it was, and a reload too; an address without them opens this
  // month's list, as before. Written with replace (Back still means the page before). The child
  // search stays on this page only: a child's name is never put in an address.
  const thisMonth = format(new Date(), "yyyy-MM");
  const [monthKey, setMonthKey] = useParamState<string>("month", (raw) => readMonthParam(raw) ?? thisMonth, thisMonth);
  const month = useMemo(() => {
    const [y, m] = monthKey.split("-").map(Number);
    return new Date(y, m - 1, 1);
  }, [monthKey]);
  const setMonth = (next: Date) => setMonthKey(format(next, "yyyy-MM"));
  const [statusFilter, setStatusFilter] = useParamState<string>(
    "status",
    (raw) => (raw && STATUS_FILTERS.includes(raw) ? raw : "all"),
    "all",
  );
  const [studentSearch, setStudentSearch] = useState("");
  const [addSessionDate, setAddSessionDate] = useState<Date | null>(null);
  const [viewMode, setViewMode] = useParamState<ViewMode>("view", (raw) => (raw === "month" ? "month" : "cards"), "cards");

  // The open lesson is in the address too (?session=<id>), pushed as its own history entry: Back
  // closes it and keeps the month, and coming back from the lesson report reopens it.
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const urlSession = params.get("session");
  const queryClient = useQueryClient();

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
  // Aurelia C1 (R2 performance): the function works out the whole school's
  // payroll for the month, so it is asked only when the admin opens the figure
  // ("Show"), then for each month viewed in this visit. Same call, same body,
  // same key, so a figure already worked out is shown at once.
  const [payShown, setPayShown] = useState(false);
  const { data: classPay, isError: payFailed } = useQuery({
    queryKey: ["class-calendar-pay", classId, format(month, "yyyy-MM")],
    enabled: payShown,
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke("calculate-payroll", {
        body: { month: format(month, "yyyy-MM") },
      });
      return error ? null : classPayFrom(data, classId);
    },
  });

  // Round 3 (ruling M1): the calendar no longer prints its own "Children enrolled now" (open-ended rows,
  // a different rule from the header's dated "enrolled today"); the header answers that question once.
  // C2 (R5 Minor): "Lessons this month" counted cancelled and holiday rows. It now counts the lessons that are on
  // (not Canceled, not Holiday), and says how many rows it left out, so the two add up to the calendar.
  const monthStats = useMemo(() => {
    if (!sessions) return { total: 0, off: 0 };
    const off = sessions.filter((s: any) => s.status === "Canceled" || s.status === "Holiday").length;
    return { total: sessions.length - off, off };
  }, [sessions]);

  // Round 3 (ruling M2, review finding 15): the lesson's state is decided by the Schedule's own display
  // rule (`getStatusKey`: Cancelled and Holiday first, then Held, then a started lesson not held yet,
  // then today, then scheduled), in the Schedule's own words (the teacher day's: "Register not marked",
  // "Lesson held") and icons. "Today" is a separate, secondary marker beside the state, never instead
  // of it, so a lesson cancelled today reads Cancelled, struck through.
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
    // A lesson still to come today is "Scheduled", with the separate "Today" word beside it.
    const shown: StatusKey = key === "today" ? "scheduled" : key;
    return {
      key,
      color: MONTH_BOX[key],
      label: STATUS_META_IVORY[shown].label,
      tone: STATUS_TONE[shown],
      icon: STATUS_ICON[shown],
      today,
    };
  };

  // The open lesson, from the address. A lesson that is not in this month's rows (an old or hand-made
  // link: a lesson opened here always carries its month) opens nothing: once the month has answered, its
  // parameter is taken out and the page says so, with no extra read.
  const selectedSession = useMemo(
    () => (urlSession ? (sessions ?? []).find((s: any) => s.id === urlSession) ?? null : null),
    [urlSession, sessions],
  );
  const [lessonNotShown, setLessonNotShown] = useState(false);
  // The lesson this page has shown for the address's id: one that was open and then left the month's
  // rows (deleted from its sheet) closes without the "not opened" note.
  const shownLesson = useRef<string | null>(null);
  if (selectedSession) shownLesson.current = selectedSession.id;
  useEffect(() => {
    if (!urlSession || !sessions || isFetching) return;
    if (sessions.some((s: any) => s.id === urlSession)) return;
    if (shownLesson.current !== urlSession) setLessonNotShown(true);
    patchSearch(navigate, { session: null });
  }, [urlSession, sessions, isFetching, navigate]);

  const openSession = (session: any) => {
    // A second press before the sheet is up (the address already names a lesson) adds no second entry.
    if (new URLSearchParams(window.location.search).get("session")) return;
    const entry: LessonEntryState = { hecLessonOpened: session.id };
    patchSearch(navigate, { session: session.id }, { push: true, state: entry });
  };

  const closeSession = () => {
    void refetch();
    const openedHere = (location.state as LessonEntryState | null)?.hecLessonOpened === urlSession;
    if (openedHere) {
      // Opened here as its own history entry, so closing it is Back (the class page is then one Back
      // from the Classes list, not two). Unless a link in the sheet has already moved on in this click
      // (the lesson report after "close without saving"): the address has changed, nothing is undone.
      const here = window.location.href;
      window.setTimeout(() => {
        if (window.location.href === here) navigate(-1);
      }, 0);
      return;
    }
    patchSearch(navigate, { session: null });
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

  return (
    <div className="space-y-6">
      {lessonNotShown && (
        <div
          role="status"
          className="flex items-start justify-between gap-3 rounded-hec-md border border-hec-line bg-hec-sunken p-4 text-hec-body text-hec-ink"
        >
          <p>That lesson is not in {format(month, "MMMM yyyy")} for this class, so it was not opened. Pick it from the calendar.</p>
          <Button
            type="button"
            variant="ghost"
            className="min-h-hec-target shrink-0 text-hec-ink-soft"
            onClick={() => setLessonNotShown(false)}
          >
            Dismiss
          </Button>
        </div>
      )}

      {/* One header row: the month, the view, the one action (Aurelia ADM r2 craft pass: no boxed card around it).
          C3 (R6 Minor): on a phone it was four rows before the first lesson (arrows, month, view, Add). Now the month
          is the first line, the arrows and the List/Month switch share the second, and "Add a lesson" takes the full
          width of the third. From sm: arrows with the month between them on the left, the switch and Add on the
          right, as before. One flat row whose items reorder, so the reading order stays month, arrows, view, Add. */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-3">
        <h2 className="order-first basis-full whitespace-nowrap font-display text-hec-h2 font-medium text-hec-ink sm:order-none sm:basis-auto sm:min-w-52 sm:text-center">
          {format(month, "MMMM yyyy")}
        </h2>
        <Button
          variant="outline"
          size="icon"
          aria-label="Previous month"
          className="sm:-order-1"
          onClick={() => setMonth(subMonths(month, 1))}
        >
          <ChevronLeft className="h-5 w-5" />
        </Button>
        <Button variant="outline" className="sm:-order-1" onClick={() => setMonth(new Date())}>Today</Button>
        <Button variant="outline" size="icon" aria-label="Next month" onClick={() => setMonth(addMonths(month, 1))}>
          <ChevronRight className="h-5 w-5" />
        </Button>

        <div className="ml-auto flex flex-wrap items-center gap-3 max-sm:contents">
          {/* View toggle; the kit's moving brass line follows the choice (which is aria-pressed and the
              filled button, never the line alone). */}
          {/* C4 (R7-ADMIN Minor): below sm each view button is its icon alone (44 px, the word kept for a screen
              reader and in the hover title), so the switch fits beside ‹ Today › at 375 and the controls are three
              rows (month; arrows and switch; Add), not four with the switch alone on its own row. */}
          <div className="flex overflow-hidden rounded-hec-md border border-hec-line-strong max-sm:ml-auto" role="group" aria-label="View">
            <Button
              variant={viewMode === "cards" ? "secondary" : "ghost"}
              size="sm"
              className="relative rounded-none px-3 max-sm:px-0"
              aria-pressed={viewMode === "cards"}
              title="List"
              onClick={() => setViewMode("cards")}
            >
              <List className="h-4 w-4 sm:mr-1" aria-hidden />
              <span className="max-sm:sr-only">List</span>
              <TabIndicator layoutId={`class-calendar-view-${classId}`} active={viewMode === "cards"} className="bottom-0" />
            </Button>
            <Button
              variant={viewMode === "month" ? "secondary" : "ghost"}
              size="sm"
              className="relative rounded-none px-3 max-sm:px-0"
              aria-pressed={viewMode === "month"}
              title="Month"
              onClick={() => setViewMode("month")}
            >
              <Grid3X3 className="h-4 w-4 sm:mr-1" aria-hidden />
              <span className="max-sm:sr-only">Month</span>
              <TabIndicator layoutId={`class-calendar-view-${classId}`} active={viewMode === "month"} className="bottom-0" />
            </Button>
          </div>
          <Button className="max-sm:basis-full" onClick={() => setAddSessionDate(new Date())}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add a lesson
          </Button>
        </div>
      </div>

      {/* The month in three figures, as facts, not tiles. */}
      {/* Rows centred, not on a baseline: the "Show" button's 44 px target sat its word lower than the figure
          beside it (C2, R5 Minor). C3 (R6 Minor): the lesson count reads as one line, "Lessons this month 2", with
          the parenthesis under it on a phone (it split the label and the value into two narrow columns). */}
      <dl className="flex flex-wrap items-center gap-x-8 gap-y-3 text-hec-small">
        <div className="min-w-0 max-sm:basis-full sm:flex sm:min-h-hec-target sm:items-center sm:gap-2">
          <dt className="inline text-hec-ink-soft">Lessons this month</dt>{" "}
          <dd className="inline font-medium tabular-nums text-hec-ink">
            {isLoading || isError ? "-" : monthStats.total}
            {!isLoading && !isError && monthStats.off > 0 ? (
              <span className="block font-normal text-hec-ink-soft sm:inline"> (not counting {monthStats.off} cancelled or holiday)</span>
            ) : null}
          </dd>
        </div>
        <div className="flex min-h-hec-target items-center gap-2">
          <dt className="text-hec-ink-soft">Staff pay this month</dt>
          <dd className="whitespace-nowrap font-medium tabular-nums text-hec-ink">
            {/* Worked out by payroll for the whole school, so only when asked (see payShown). A failed
                answer is "Figure unavailable", never a believable amount. Money is never animated. */}
            {!payShown ? (
              <Button
                variant="link"
                className="h-auto min-h-hec-target px-0 font-medium"
                onClick={() => setPayShown(true)}
                title="Asks payroll for this class's share of this month's staff pay"
              >
                Show
              </Button>
            ) : payFailed || classPay === null ? (
              "Figure unavailable"
            ) : classPay === undefined ? (
              <span className="font-normal text-hec-ink-soft">Asking payroll…</span>
            ) : (
              <Money amount={classPay} />
            )}
          </dd>
        </div>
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
              {/* The stored value "Held", in the teacher day's words. */}
              <SelectItem value="Held">{STATUS_META_IVORY.held.label}</SelectItem>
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
            // C2 (R5 Major C1): no scroll reveal. The month's lessons are the page's answer, so they are on
            // screen the moment they are read; they used to wait, invisible, until 30 % of the list had
            // scrolled into view (the failure the owner reported on the home on 30 Nov 2026).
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
                      onClick={() => openSession(session)}
                      className="grid min-h-hec-target w-full grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-1 px-4 py-3 text-left text-hec-ink transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-hec-ring sm:grid-cols-[10rem_8rem_minmax(0,1fr)_auto] sm:items-center"
                    >
                      <span className={`text-hec-small font-semibold ${status.key === "canceled" ? "line-through decoration-hec-danger/60" : ""}`}>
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
                        <StatusBadge tone={status.tone} icon={status.icon}>{status.label}</StatusBadge>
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
                            onClick={() => openSession(s)}
                            aria-label={`${format(day, "d MMMM")}${status.today ? " (today)" : ""}, ${s.start_time?.slice(0, 5)}, ${teacherName || "no teacher"}: ${status.label}`}
                            className={`min-h-hec-target w-full whitespace-normal break-words rounded-hec-sm border px-1 py-1 text-left text-hec-caption text-hec-ink [hyphens:none] transition-shadow duration-hec-hover ease-hec hover:shadow-hec-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring ${status.color} ${status.key === "canceled" ? "line-through decoration-hec-danger/60" : ""}`}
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
              <li className="flex items-center gap-2"><span aria-hidden className="h-3 w-5 rounded-hec-sm border border-hec-warn/30 bg-hec-warn-tint" />{STATUS_META_IVORY.needsAttention.label}</li>
              <li className="flex items-center gap-2"><span aria-hidden className="h-3 w-5 rounded-hec-sm border border-hec-line bg-hec-sunken" />{STATUS_META_IVORY.held.label} or holiday</li>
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
          onClose={closeSession}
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
            // C7 (R10-ADMIN Minor H8b): a lesson added here for today is on the admin home's Today at once, as from
            // the Schedule's Add a lesson. A read only.
            void queryClient.invalidateQueries({ queryKey: ["today-agenda"] });
            setAddSessionDate(null);
          }}
        />
      )}
    </div>
  );
};

export default ClassCalendarEnhanced;
