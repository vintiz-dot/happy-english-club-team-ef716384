import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { CalendarDays, ChevronDown } from "lucide-react";
import Layout from "@/components/Layout";
import GlobalCalendar from "@/components/schedule/GlobalCalendar";
import AttendanceDrawer from "@/components/admin/class/AttendanceDrawer";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, Page, PageHeader, SkeletonRows } from "@/components/aurelia";
import { DaySection } from "@/components/teacher/day/DaySection";
import { dayjs } from "@/lib/date";
import { useTodayLessons, type DayLesson } from "@/hooks/useTodayLessons";
import { TodayRegisterList } from "@/components/teacher/day/TodayRegisterList";
import { useRegisterNotes } from "@/components/teacher/day/RegisterNote";
import { lessonState, registerWaiting } from "@/components/teacher/day/lessonState";

/**
 * Attendance, the same task every day: TODAY'S registers first, as large rows
 * in the order they need the teacher; then, on request, the calendar for every
 * other day, a second region below.
 *
 * "Mark attendance" on the home links here with ?session=<id>. When that lesson
 * is one of today's, THIS page opens it from today's list (one register sheet,
 * and today's list rereads when the save succeeds); otherwise the calendar opens
 * it as before (initialSessionId), for a lesson of another day. Either way the
 * parameter is dropped when the sheet closes. The contract (?session opens that
 * register once) is unchanged.
 *
 * Today is read ONCE on arrival (C1 TCH-DAY, R4 Minor 12): the calendar, whose
 * own ranged read includes today, mounts only when it is asked for ("Show other
 * days", kept in the URL as ?calendar=open so Back and a reload keep it), when
 * ?session names a lesson of another day, or when today's read failed (it can
 * still open a register then). And closing the register no longer rereads today
 * on top of the save's own refresh of the day's lists.
 *
 * Beside each row's roster action, what this device knows about its register
 * (saving, still saving, not saved, changes kept, saved at): useRegisterNotes.
 *
 * Motion: none. No page entrance, nothing between two marks (teacher budget:
 * nothing above 200 ms on this page).
 */
export default function TeacherAttendance() {
  const [searchParams, setSearchParams] = useSearchParams();
  const sessionParam = searchParams.get("session") || undefined;

  const today = useTodayLessons();
  const [open, setOpen] = useState<DayLesson | null>(null);

  // The lesson states (in progress, register opens at ...) follow the clock, every 30 seconds.
  const [now, setNow] = useState(() => dayjs());
  useEffect(() => {
    const id = window.setInterval(() => setNow(dayjs()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const todayLessons = today.data ?? [];
  // A register that has closed (24 hours after its lesson) is not asked to save kept marks.
  const notes = useRegisterNotes(
    todayLessons.map((l) => l.id),
    (id) => {
      const l = todayLessons.find((x) => x.id === id);
      return !!l && lessonState(l, now).registerOpen;
    },
  );

  // ?session=<id> for a lesson of today (not cancelled): opened here, once.
  const linkedToday = sessionParam && today.isSuccess
    ? todayLessons.find((l) => l.id === sessionParam && l.status !== "Canceled")
    : undefined;
  const openedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!linkedToday || openedFor.current === linkedToday.id) return;
    openedFor.current = linkedToday.id;
    setOpen(linkedToday);
  }, [linkedToday]);
  // The calendar takes the link only once today's read has answered and the lesson is not one of today's
  // (or today's read failed): never both opening the same register.
  const calendarSessionId = !sessionParam || today.isPending || linkedToday || openedFor.current === sessionParam
    ? undefined
    : sessionParam;

  // Other days: shown when asked for (in the URL, so Back and a reload keep it), and always when a link names a
  // lesson of another day or today's read failed (the calendar can still open a register then).
  const calendarAsked = searchParams.get("calendar") === "open";
  const calendarForced = !!calendarSessionId || today.isError;
  // Once forced open it stays open until the teacher hides it: a register opened from the calendar must not
  // vanish mid-edit because today's read recovered or the link was dropped.
  const [calendarLatched, setCalendarLatched] = useState(false);
  useEffect(() => {
    if (calendarForced) setCalendarLatched(true);
  }, [calendarForced]);
  const calendarShown = calendarAsked || calendarForced || calendarLatched;
  // The same element while what it takes is the same, so a re-render of this page does not render the calendar
  // again (R5 Minor 6).
  const calendar = useMemo(
    () => (calendarShown ? <GlobalCalendar role="teacher" initialSessionId={calendarSessionId} showRegisterChip={false} /> : null),
    [calendarShown, calendarSessionId],
  );
  const toggleCalendar = () => {
    const next = new URLSearchParams(searchParams);
    if (calendarShown) {
      next.delete("calendar");
      setCalendarLatched(false);
    } else next.set("calendar", "open");
    setSearchParams(next, { replace: true });
  };

  const dropSessionParam = () => {
    if (!searchParams.has("session")) return;
    const next = new URLSearchParams(searchParams);
    next.delete("session");
    setSearchParams(next, { replace: true });
  };

  // C2 TCH (R5 Minor 6): a mark tap in the open register may tell this page that the register's note changed
  // (its count of kept marks). The page then re-renders its own rows only: the register sheet and the calendar
  // are the same elements as before (memoised on what they take), so React does not render them again for it.
  // The sheet still re-renders for its own state, once.
  const closeRef = useRef<() => void>(() => {});
  closeRef.current = () => {
    const closedId = open?.id ?? null;
    setOpen(null);
    dropSessionParam();
    // No reread here: a save that succeeded already refreshed today's lists (the register's
    // invalidation of the day key), and closing without saving changed nothing on the server.
    // Focus goes back to the lesson's own row. A register opened from a row gets that from the sheet (its row was
    // focused); one opened by a link (?session=) had nothing focused, so focus fell to the page's body (R7, carried
    // to R10). Only then, once the sheet's own focus return has run, is the row focused.
    if (closedId) {
      window.setTimeout(() => {
        const active = document.activeElement;
        if (active && active !== document.body) return;
        const row = Array.from(document.querySelectorAll<HTMLElement>("[data-register-row]")).find((el) => el.dataset.registerRow === closedId);
        row?.focus();
      }, 60);
    }
  };
  const onDrawerClose = useCallback(() => closeRef.current(), []);
  const drawer = useMemo(
    () => (open ? <AttendanceDrawer session={open} onClose={onDrawerClose} confirm="row" /> : null),
    [open, onDrawerClose],
  );

  // The answer first: what of today still needs the teacher (from the list itself, no new read).
  // Only when the read succeeded; a failed read says so below and is never "nothing to mark".
  const states = todayLessons.map((l) => lessonState(l, now));
  const late = states.filter((s) => registerWaiting(s) && s.kind === "unmarked").length;
  const openNow = states.filter((s) => registerWaiting(s) && s.kind !== "unmarked").length;
  const saved = states.filter((s) => s.held).length;
  const live = states.filter((s) => s.kind !== "cancelled").length;
  const nextToOpen = states.find((s) => !s.held && (s.kind === "upcoming" || (s.kind === "in_progress" && !s.registerOpen)));
  // When registers are waiting, the queue's own heading says how many, in words, and which; this line
  // then says nothing more (one count on the page, not two).
  const todaySummary = !today.isSuccess || todayLessons.length === 0
    ? undefined
    : late + openNow > 0
      ? undefined
      : live === 0
        ? "Every lesson today was cancelled."
        : saved === live
          ? "No register is waiting: every lesson today is held."
          : nextToOpen
            ? `No register is waiting. The next opens at ${nextToOpen.opensAt}.`
            : "No register is waiting.";

  return (
    <Layout title="Attendance">
      <Page variant="workspace" enter={false}>
        {/* No description: it described the page's layout instead of helping (R4 Minor 4). The eyebrow carries the date. */}
        <PageHeader
          eyebrow={dayjs().tz().format("dddd D MMMM YYYY")}
          title="Attendance"
        />

        {late + openNow > 0 && today.isSuccess ? (
          // Registers are waiting: the queue's own heading ("Two registers need you") is the first thing read,
          // so the visible "Today" heading above it is dropped (R4 Minor 4); it stays for a screen reader, so
          // the headings keep their order.
          <section aria-labelledby="attendance-today" className="min-w-0">
            <h2 id="attendance-today" className="sr-only">Today</h2>
            <TodayRegisterList
              lessons={todayLessons}
              now={now}
              openId={open?.id ?? null}
              notes={notes}
              onOpen={(lesson) => setOpen(todayLessons.find((l) => l.id === lesson.id) ?? null)}
            />
          </section>
        ) : (
        <DaySection title="Today" divided={false} description={todaySummary}>
          {today.isPending ? (
            <SkeletonRows rows={3} label="Loading today's lessons" />
          ) : today.isError ? (
            <ErrorState
              title="Today's lessons could not be loaded"
              body="This is not an empty day: the read failed. The calendar below can still open a register."
              onRetry={() => void today.refetch()}
              retrying={today.isFetching}
            />
          ) : todayLessons.length === 0 ? (
            <EmptyState
              compact
              title="No lessons today"
              body="There is no register to mark today. Registers for other days are under Other days below."
            />
          ) : (
            <TodayRegisterList
              lessons={todayLessons}
              now={now}
              openId={open?.id ?? null}
              notes={notes}
              onOpen={(lesson) => setOpen(todayLessons.find((l) => l.id === lesson.id) ?? null)}
            />
          )}
        </DaySection>
        )}

        {/* A second region, clearly apart and quieter: other days, to look back or catch up. */}
        <DaySection
          title="Other days"
          className="mt-4"
          description="Earlier and later lessons. A register can be marked up to 24 hours after its lesson ends."
          action={
            calendarForced ? undefined : (
              <Button
                type="button"
                variant="outline"
                className="min-h-hec-target"
                aria-expanded={calendarShown}
                aria-controls="attendance-other-days"
                onClick={toggleCalendar}
              >
                <CalendarDays aria-hidden="true" />
                {calendarShown ? "Hide other days" : "Show other days"}
                <ChevronDown aria-hidden="true" className={calendarShown ? "rotate-180" : undefined} />
              </Button>
            )
          }
        >
          <div id="attendance-other-days">
            {/* No "N need attendance" chip here: the queue above already counts today's registers (R4 Minor 5). */}
            {calendar}
          </div>
        </DaySection>
      </Page>

      {drawer}
    </Layout>
  );
}
