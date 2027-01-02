import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { dayjs } from "@/lib/date";
import PremiumCalendar, {
  type CalendarEvent,
  type RescheduleRequest,
  type VisibleRange,
} from "@/components/calendar/PremiumCalendar";
import { getVisibleRange, openingState } from "@/components/calendar/lib/useCalendarView";
import { patchSearch } from "@/components/calendar/lib/searchState";
import {
  configuredLengths,
  expectedLengthFor,
  parseWeeklySlots,
  type WeeklySlot,
} from "@/lib/classSchedule";
import SessionDrawer from "@/components/admin/class/SessionDrawer";
import AttendanceDrawer from "@/components/admin/class/AttendanceDrawer";
import { useStudentProfile } from "@/contexts/StudentProfileContext";
import { toast } from "sonner";
import { ErrorState } from "@/components/aurelia";
import { useClosedDays } from "@/lib/closedDays";
import { STATUS_ICON, STATUS_META_IVORY, type StatusKey } from "@/components/calendar/lib/calendarStatus";
import { GuardDialog, PayGuardDialog } from "@/components/admin/session-guard/GuardDialog";
import type { PayOp } from "@/lib/lessonPayGuard";
import type { MoveChange } from "@/components/admin/session-guard/useGuardedChange";

interface GlobalCalendarProps {
  role: "admin" | "teacher" | "student";
  classId?: string;
  /**
   * Show one specific teacher's sessions rather than the signed-in user's.
   * For an admin looking at someone else's profile; ignored for other roles,
   * since a teacher must not be able to ask for a colleague's schedule.
   */
  teacherId?: string;
  /** Admin-only: show one teaching assistant's sessions (via session_participants). */
  taId?: string;
  onAddSession?: (date: Date) => void;
  onEditSession?: (session: any) => void;
  /**
   * Take over what happens when a session is clicked. Without this the
   * calendar opens its own attendance drawer, which is right nearly
   * everywhere; a caller with its own drawer passes this instead.
   */
  onSelectSession?: (session: CalendarSessionRow) => void;
  /**
   * Open the register for this session once, e.g. from a "Mark attendance"
   * link. It is fetched as the signed-in user, so RLS decides what is found.
   */
  initialSessionId?: string;
  /**
   * The Schedule page (Aurelia C1): keep the view and date in the address, and open a lesson as
   * its own history entry (`?session=<id>`, pushed), so Back closes the lesson and keeps the
   * period, Forward or a reload brings it back, and leaving for the lesson report and coming back
   * reopens it. Closing the sheet is that same Back. Off by default: the teacher pages that embed
   * the calendar (and read `?session` themselves) keep exactly what they had.
   */
  keepInAddress?: boolean;
  /** False where the page already counts the registers waiting (the teacher's attendance page). */
  showRegisterChip?: boolean;
  /**
   * The calendar of the one class in `classId` (a class page; C3, teacher R6 Major 3): no Class or Teacher filter,
   * the length chip for admins only, the other filters folded behind "Filters", so the class's lessons, today's or
   * the next, are on the first screen. Pair it with `showRegisterChip={false}` where the page counts registers.
   */
  singleClass?: boolean;
}

/** The history state of an entry this calendar pushed for an opened lesson. */
interface LessonEntryState {
  hecLessonOpened?: string;
}

const SESSION_SELECT = `
  id,
  date,
  start_time,
  end_time,
  status,
  notes,
  rate_override_vnd,
  class_id,
  teacher_id,
  classes!inner (id, name, default_session_length_minutes, schedule_template),
  teachers (id, full_name),
  attendance (student_id, status)
`;

/** The joined session row this calendar selects, for callers that take it. */
export interface CalendarSessionRow {
  id: string;
  date: string;
  start_time: string;
  end_time: string;
  status: string;
  notes: string | null;
  rate_override_vnd: number | null;
  class_id: string;
  teacher_id: string | null;
  classes?: {
    id: string;
    name: string;
    default_session_length_minutes: number | null;
    schedule_template: unknown;
  } | null;
  teachers?: { id: string; full_name: string } | null;
  attendance?: Array<{ student_id: string; status: string }> | null;
}

/**
 * What each lesson state looks like, in icon + word + the rail colour, never colour alone. The words
 * are the teacher day's (calendarStatus: "Register not marked", "Lesson held"), so the register queue,
 * the register sheet and this key say one thing (R4-TEACHER-DAILY Minor 5); the icons are the ones
 * the lessons themselves carry.
 */
const LEGEND: { key: StatusKey; note: string }[] = [
  { key: "today", note: "still to come today, with a brass edge" },
  { key: "scheduled", note: "still to come" },
  { key: "needsAttention", note: "the lesson has started and nobody has marked it yet, with an amber ring" },
  { key: "held", note: "over, on a plain box" },
  { key: "canceled", note: "struck through, on a plain box" },
  { key: "holiday", note: "no lesson" },
];

const StatusLegend = () => (
  <ul aria-label="What the lesson states mean" className="flex flex-wrap gap-x-5 gap-y-2 text-hec-caption text-hec-ink-soft">
    {LEGEND.map(({ key, note }) => {
      const Icon = STATUS_ICON[key];
      return (
        <li key={key} className="flex min-w-0 items-start gap-2">
          <span aria-hidden="true" className={`mt-0.5 h-4 w-1 shrink-0 rounded-full ${STATUS_META_IVORY[key].rail}`} />
          <Icon aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
          {/* Round 3 (schedule craft): the word and its note are one line of text that wraps as a
              sentence, instead of two flex columns that split the word from its note at 375 px. */}
          <span className="min-w-0">
            <span className="font-medium text-hec-ink">{STATUS_META_IVORY[key].label}</span> {note}
          </span>
        </li>
      );
    })}
  </ul>
);

const GlobalCalendar = ({
  role,
  classId,
  teacherId,
  taId,
  onAddSession,
  onEditSession,
  onSelectSession,
  initialSessionId,
  keepInAddress = false,
  showRegisterChip = true,
  singleClass = false,
}: GlobalCalendarProps) => {
  const [selectedSession, setSelectedSession] = useState<any>(null);
  const selectedRef = useRef<any>(null);
  selectedRef.current = selectedSession;
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const openedFor = useRef<string | null>(null);
  const [openFailed, setOpenFailed] = useState(false);
  const { studentId } = useStudentProfile();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  // C6 (R9-ADMIN Minor H8): a lesson moved here (a drag, its Undo, the pay check) may leave today or arrive in it, so
  // the admin home's Today is read again (["today-agenda", day]). A read only. C7 (R10-ADMIN code quality): the guarded
  // change behind both dialogs already marks every "agenda" key stale (useGuardedChange), so this adds nothing there
  // today; it is kept so Today's refresh does not depend on that hook's key list.
  const refreshToday = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ["today-agenda"] });
  }, [queryClient]);
  // The Schedule: a lesson opened here is its own history entry (see keepInAddress). Not for the
  // student's read-only drawer, and not when a caller takes the click over.
  const sessionInAddress = keepInAddress && role !== "student" && !onSelectSession;
  const urlSession = sessionInAddress ? searchParams.get("session") : null;

  // Fetch by the dates that are ACTUALLY ON SCREEN, not by calendar month.
  //
  // The old version always fetched a month while the week and day views moved
  // their own cursor without telling anyone, so paging the week view past a
  // month boundary rendered an empty calendar. The initial value is what
  // PremiumCalendar opens on (openingState: the address's view and date on the
  // Schedule, else the remembered view and today), so there is no wasted first
  // fetch: it used to assume "week" even when the remembered view was a month.
  const [range, setRange] = useState<VisibleRange>(() => {
    const opening = openingState(keepInAddress, searchParams);
    return getVisibleRange(opening.view, opening.cursor);
  });

  const handleRangeChange = useCallback((next: VisibleRange) => {
    setRange((prev) =>
      prev.start === next.start && prev.end === next.end ? prev : next,
    );
  }, []);

  const closedDays = useClosedDays(range.start, range.end);

  const { data: rawSessions = [], isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ["calendar-sessions", role, classId, teacherId, taId, studentId, range.start, range.end, user?.id],
    queryFn: async () => {
      let query = supabase
        .from("sessions")
        .select(SESSION_SELECT)
        .gte("date", range.start)
        .lte("date", range.end)
        .order("date");

      if (classId) {
        query = query.eq("class_id", classId);
      }

      // An admin inspecting one teacher's schedule. Deliberately admin-only:
      // honouring it for a teacher would let them read a colleague's diary.
      if (taId && role === "admin") {
        const { data: spData } = await supabase
          .from("session_participants")
          .select("session_id")
          .eq("teaching_assistant_id", taId)
          .eq("participant_type", "teaching_assistant");
        const sessionIds = spData?.map((sp) => sp.session_id) || [];
        if (sessionIds.length === 0) return [];
        query = query.in("id", sessionIds);
      } else if (teacherId && role === "admin") {
        query = query.eq("teacher_id", teacherId);
      } else if (!classId && role === "teacher") {
        const { data: teacher } = await supabase
          .from("teachers")
          .select("id")
          .eq("user_id", user?.id)
          .maybeSingle();

        if (teacher) {
          query = query.eq("teacher_id", teacher.id);
        } else {
          const { data: ta } = await supabase
            .from("teaching_assistants")
            .select("id")
            .eq("user_id", user?.id)
            .maybeSingle();

          if (!ta) return [];

          const { data: spData } = await supabase
            .from("session_participants")
            .select("session_id")
            .eq("teaching_assistant_id", ta.id)
            .eq("participant_type", "teaching_assistant");

          const sessionIds = spData?.map((sp) => sp.session_id) || [];
          if (sessionIds.length === 0) return [];
          query = query.in("id", sessionIds);
        }
      } else if (role === "student") {
        let activeStudentId = studentId;

        if (!activeStudentId) {
          const { data: student } = await supabase
            .from("students")
            .select("id")
            .eq("linked_user_id", user?.id)
            .maybeSingle();
          if (student) activeStudentId = student.id;
        }

        if (!activeStudentId) return [];

        const { data: enrollments } = await supabase
          .from("enrollments")
          .select("class_id")
          .eq("student_id", activeStudentId)
          .lte("start_date", range.end)
          .or(`end_date.is.null,end_date.gte.${range.start}`);

        const classIds = enrollments?.map((e) => e.class_id) || [];
        if (classIds.length === 0) return [];
        query = query.in("class_id", classIds);
      }

      const { data, error } = await query;
      if (error) throw error;
      return data || [];
    },
  });

  // Deep link: open the register for one session, once.
  const wantsDeepLink = !!initialSessionId && role !== "student" && !onSelectSession;
  // On the Schedule a lesson already on screen is opened from the rows held (the effect below), so the
  // one-row read below is skipped for it; a lesson of another week is still read, as before. The rows
  // and the read select the same columns (SESSION_SELECT), so the sheet gets the same row either way.
  const linkOnScreen =
    sessionInAddress && !!initialSessionId && rawSessions.some((s: any) => s.id === initialSessionId);
  const { data: linked, isFetched: linkFetched } = useQuery({
    queryKey: ["calendar-session-link", initialSessionId, user?.id],
    enabled: wantsDeepLink && !!user && !linkOnScreen && openedFor.current !== initialSessionId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sessions")
        .select(SESSION_SELECT)
        .eq("id", initialSessionId!)
        .maybeSingle();
      if (error) return null;
      return data;
    },
  });

  useEffect(() => {
    if (!wantsDeepLink || !linkFetched || openedFor.current === initialSessionId) return;
    openedFor.current = initialSessionId!;
    // A lesson the person opened here (its own history entry, reached again by a reload or Forward)
    // reopens whatever its status, as a click on it would; a link from elsewhere keeps its rule.
    const openedHere =
      sessionInAddress && (location.state as LessonEntryState | null)?.hecLessonOpened === initialSessionId;
    if (linked && (linked.status !== "Canceled" || openedHere)) setSelectedSession(linked);
    else setOpenFailed(true);
    // location.state is read from the same render as the answer; it is not a reason to run again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantsDeepLink, linkFetched, linked, initialSessionId]);

  // The Schedule's lesson in the address (keepInAddress). The address is the truth for which lesson is
  // open: Back takes `?session` away and the sheet closes with it; Forward, a reload or coming back
  // from the lesson report brings it back and the lesson opens again from the rows on screen (a lesson
  // of another week is found by the one-row read above). A link from elsewhere (the admin home's
  // "register not taken" rows) keeps its old rule: a cancelled lesson is not opened from a link.
  const prevUrlSession = useRef<string | null>(null);
  useEffect(() => {
    if (!sessionInAddress) return;
    const prev = prevUrlSession.current;
    prevUrlSession.current = urlSession;
    if (prev && !urlSession) {
      openedFor.current = null;
      setOpenFailed(false);
      if (selectedRef.current) {
        setSelectedSession(null);
        void refetch();
      }
      return;
    }
    if (!urlSession || openedFor.current === urlSession) return;
    const raw = rawSessions.find((s: any) => s.id === urlSession);
    if (!raw) return;
    openedFor.current = urlSession;
    const openedHere = (location.state as LessonEntryState | null)?.hecLessonOpened === urlSession;
    if (!openedHere && raw.status === "Canceled") setOpenFailed(true);
    else setSelectedSession(raw);
    // location.state is read from the same render as urlSession; refetch is stable enough to leave out.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionInAddress, urlSession, rawSessions]);

  // Replace, from the address as it is now (patchSearch), keeping every other parameter.
  const dropSessionParam = useCallback(() => {
    patchSearch(navigate, { session: null });
  }, [navigate]);

  const closeDrawer = useCallback(() => {
    const id = selectedRef.current?.id as string | undefined;
    setSelectedSession(null);
    void refetch();
    const openedHere = !!id && (location.state as LessonEntryState | null)?.hecLessonOpened === id;
    if (sessionInAddress && openedHere) {
      // This sheet was opened here as its own history entry, so closing it is Back: the entry goes and
      // Back afterwards leaves the Schedule instead of landing on the same week twice. Unless a link in
      // the sheet has already moved on in this click (the lesson report, after "close without
      // saving"): then the address has changed and nothing is undone.
      const here = window.location.href;
      window.setTimeout(() => {
        if (window.location.href === here) navigate(-1);
      }, 0);
      return;
    }
    dropSessionParam();
  }, [dropSessionParam, refetch, sessionInAddress, location.state, navigate]);

  /* ------------------------------------------------- reschedule, checked */

  // A drag never writes by itself. It opens the "Check before moving" dialog,
  // which asks the server what the evidence says and needs a reason. The undo
  // offered afterwards is another move and goes through the same check.
  const [moveDialog, setMoveDialog] = useState<{
    session: any;
    change: MoveChange;
    previous: MoveChange | null;
  } | null>(null);
  // D4 step 3A (review S-1): a same-day time change of a held lesson, or of one
  // that ended more than a week ago, is lesson pay: the move is refused with the
  // money preview and the lesson-pay check takes over.
  const [payDialog, setPayDialog] = useState<{ session: any; op: PayOp; args: Record<string, unknown> } | null>(null);

  const hm = (t?: string | null) => (t ? t.slice(0, 5) : "");

  const handleReschedule = useCallback(
    (request: RescheduleRequest) => {
      if (role !== "admin") return;
      const session = rawSessions.find((s: any) => s.id === request.eventId);
      if (!session) return;
      const change: MoveChange = {
        date: request.date,
        start_time: hm(request.startTime) || hm(session.start_time),
        end_time: hm(request.endTime) || hm(session.end_time),
      };
      setMoveDialog({
        session,
        change,
        previous: {
          date: session.date,
          start_time: hm(session.start_time),
          end_time: hm(session.end_time),
        },
      });
    },
    [role, rawSessions],
  );

  /* ---------------------------------------------------------------- view */

  const calendarEvents: CalendarEvent[] = useMemo(() => {
    // Parse each class's weekly pattern once, not once per session.
    const patterns = new Map<string, WeeklySlot[]>();
    const slotsFor = (session: any): WeeklySlot[] => {
      const key = session.class_id;
      if (!key) return [];
      let slots = patterns.get(key);
      if (!slots) {
        slots = parseWeeklySlots(session.classes?.schedule_template);
        patterns.set(key, slots);
      }
      return slots;
    };

    return rawSessions.map((session: any) => {
      const slots = slotsFor(session);
      const classDefaultMinutes = session.classes?.default_session_length_minutes ?? null;
      // Expected length comes from the slot for THIS day of week. A class
      // running 2h on Wednesday and 90m on Saturday is correct on both days,
      // which a single per-class number could never express.
      const expected = expectedLengthFor({
        date: session.date,
        startTime: session.start_time,
        slots,
        classDefaultMinutes,
      });

      return {
        id: session.id,
        date: session.date,
        start_time: session.start_time,
        end_time: session.end_time,
        class_name: session.classes?.name || "Unknown",
        status: session.status,
        enrolled_count: session.attendance?.length || 0,
        notes: session.notes,
        teacher_name: session.teachers?.full_name,
        // Colour is keyed on the id so a rename keeps the class's colour.
        class_id: session.class_id,
        expected_duration_minutes: expected.minutes,
        accepted_lengths: configuredLengths(slots, classDefaultMinutes),
      };
    });
  }, [rawSessions]);

  const handleSelectEvent = useCallback(
    (event: CalendarEvent) => {
      const raw = rawSessions.find((s: any) => s.id === event.id);
      if (!raw) return;
      // A caller with its own drawer takes the raw row and renders it itself;
      // otherwise the calendar opens the one that suits the role.
      if (onSelectSession) {
        onSelectSession(raw);
        return;
      }
      setSelectedSession(raw);
      // Its own history entry: Back closes it and keeps the period (see keepInAddress). A second press
      // before the sheet is up (the address already names a lesson) adds no second entry.
      if (sessionInAddress && !new URLSearchParams(window.location.search).get("session")) {
        openedFor.current = raw.id;
        const entry: LessonEntryState = { hecLessonOpened: raw.id };
        patchSearch(navigate, { session: raw.id }, { push: true, state: entry });
      }
    },
    [rawSessions, onSelectSession, sessionInAddress, navigate],
  );

  return (
    <div className="space-y-4">
      {openFailed && (
        <div
          role="status"
          className="flex items-start justify-between gap-3 rounded-hec-md border border-hec-line bg-hec-sunken p-4 text-hec-body text-hec-ink"
        >
          <p>We couldn't open that class register. Pick the class from the calendar.</p>
          <button
            type="button"
            className="min-h-hec-target min-w-hec-target shrink-0 rounded-hec-md px-3 text-hec-small font-medium text-hec-ink-soft hover:text-hec-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring"
            onClick={() => {
              setOpenFailed(false);
              dropSessionParam();
            }}
          >
            Dismiss
          </button>
        </div>
      )}

      {isError && (
        <ErrorState
          title="The schedule could not be loaded"
          body="This is not an empty calendar: the lessons did not arrive. Nothing was changed."
          onRetry={() => {
            void refetch();
          }}
          retrying={isFetching}
        />
      )}

      {/* Kept mounted while a read fails, so the view, week and filters are still there after Retry. */}
      <div hidden={isError}>
      {/* The key is read before the lessons (review R1: it was under a 1,000 px grid), but folded behind "Key" on the
          count line, closed until the viewer opens it (C2, R5 Major S1: drawn open it took three lines at 1280 and
          six on a phone, pushing every lesson off the first screen). The same on the teacher pages that embed it. */}
      <PremiumCalendar
        legend={<StatusLegend />}
        events={calendarEvents}
        closedDays={closedDays}
        family={role === "student"}
        isLoading={isLoading}
        onSelectEvent={handleSelectEvent}
        onAddSession={onAddSession}
        onReschedule={role === "admin" ? handleReschedule : undefined}
        onRangeChange={handleRangeChange}
        isAdmin={role === "admin"}
        initialDate={wantsDeepLink && linked?.date ? linked.date : undefined}
        keepInAddress={keepInAddress}
        showRegisterChip={showRegisterChip}
        // Only with a class to be the one of (a teacher's or admin's diary keeps every filter).
        singleClass={singleClass && !!classId}
      />
      </div>

      {moveDialog && (
        <GuardDialog
          open
          session={{
            id: moveDialog.session.id,
            date: moveDialog.session.date,
            start_time: moveDialog.session.start_time,
            end_time: moveDialog.session.end_time,
            class_name: moveDialog.session.classes?.name,
            teacher_name: moveDialog.session.teachers?.full_name,
          }}
          op="move"
          change={moveDialog.change}
          onClose={() => setMoveDialog(null)}
          onPayCheck={(d) => {
            const { session, change } = moveDialog;
            setMoveDialog(null);
            setPayDialog({ session, op: d.op, args: d.plan.args ?? { session_id: session.id, start_time: change.start_time, end_time: change.end_time } });
          }}
          onDone={() => {
            const { session, change, previous } = moveDialog;
            const when = dayjs(change.date).format("ddd D MMM");
            toast.success(`Moved to ${when} at ${change.start_time}`, {
              action: previous
                ? {
                    label: "Undo",
                    // Undoing is another checked move, not a silent write.
                    onClick: () => setMoveDialog({ session, change: previous, previous: null }),
                  }
                : undefined,
            });
            void refetch();
            refreshToday();
          }}
        />
      )}

      {payDialog && (
        <PayGuardDialog
          open
          session={{
            id: payDialog.session.id,
            date: payDialog.session.date,
            start_time: payDialog.session.start_time,
            end_time: payDialog.session.end_time,
            class_name: payDialog.session.classes?.name,
            teacher_name: payDialog.session.teachers?.full_name,
          }}
          op={payDialog.op}
          args={payDialog.args}
          onClose={() => setPayDialog(null)}
          onDone={() => {
            void refetch();
            refreshToday();
          }}
        />
      )}

      {selectedSession && !onSelectSession && role !== "student" && (
        <AttendanceDrawer
          session={selectedSession}
          onClose={closeDrawer}
        />
      )}

      {selectedSession && !onSelectSession && role === "student" && (
        <SessionDrawer
          session={selectedSession}
          onClose={() => {
            setSelectedSession(null);
            refetch();
          }}
          onEdit={onEditSession}
        />
      )}
    </div>
  );
};

export default GlobalCalendar;
