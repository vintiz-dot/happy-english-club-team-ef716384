import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import Layout from "@/components/Layout";
import GlobalCalendar from "@/components/schedule/GlobalCalendar";
import AttendanceDrawer from "@/components/admin/class/AttendanceDrawer";
import { EmptyState, ErrorState, Page, PageHeader, Section, SkeletonRows } from "@/components/aurelia";
import { dayjs } from "@/lib/date";
import { useTodayLessons, type DayLesson } from "@/hooks/useTodayLessons";
import { TodayRegisterList } from "@/components/teacher/day/TodayRegisterList";

/**
 * Attendance, the same task every day: TODAY'S registers first, as a list,
 * then every other day in the shared calendar.
 *
 * The calendar part is unchanged: it opens the register sheet itself for any
 * non-student role, and "Mark attendance" on the dashboard still links here
 * with ?session=<id>, which the calendar opens once (initialSessionId). It
 * also pages past the current month, because attendance is sometimes entered
 * late.
 *
 * The list reads today's lessons through useTodayLessons (one read; a failed
 * read says so) and opens the same register sheet.
 *
 * Motion: none. No page entrance, nothing between two marks (teacher budget:
 * nothing above 200 ms on this page).
 */
export default function TeacherAttendance() {
  // "Mark attendance" on the dashboard links here with ?session=<id>.
  const [searchParams] = useSearchParams();
  const sessionId = searchParams.get("session") || undefined;

  const today = useTodayLessons();
  const [open, setOpen] = useState<DayLesson | null>(null);

  // The lesson states (in progress, register opens at ...) follow the clock, every 30 seconds.
  const [now, setNow] = useState(() => dayjs());
  useEffect(() => {
    const id = window.setInterval(() => setNow(dayjs()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <Layout title="Attendance">
      <Page variant="workspace" enter={false}>
        <PageHeader
          eyebrow={dayjs().tz().format("dddd D MMMM YYYY")}
          title="Attendance"
          description="Today's registers first. Tap a lesson to mark it; earlier and later days are in the calendar below."
        />

        <Section title="Today" size="md" divided={false}>
          {today.isPending ? (
            <SkeletonRows rows={3} label="Loading today's lessons" />
          ) : today.isError ? (
            <ErrorState
              title="Today's lessons could not be loaded"
              body="This is not an empty day: the read failed. The calendar below may still open a register."
              onRetry={() => void today.refetch()}
              retrying={today.isFetching}
            />
          ) : (today.data ?? []).length === 0 ? (
            <EmptyState compact title="No lessons today" body="Registers for other days are in the calendar below." />
          ) : (
            <TodayRegisterList lessons={today.data ?? []} now={now} onOpen={(lesson) => setOpen((today.data ?? []).find((l) => l.id === lesson.id) ?? null)} />
          )}
        </Section>

        <Section title="Other days" size="md">
          <GlobalCalendar role="teacher" initialSessionId={sessionId} />
        </Section>
      </Page>

      {open && (
        <AttendanceDrawer
          session={open}
          onClose={() => {
            setOpen(null);
            // The register may have flipped the lesson to Held: reread today's list.
            void today.refetch();
          }}
        />
      )}
    </Layout>
  );
}
