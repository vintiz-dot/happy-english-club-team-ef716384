import GlobalCalendar from "@/components/schedule/GlobalCalendar";

/**
 * The teacher's own schedule.
 *
 * Was a month grid with hand-rolled prev/next buttons and a month-at-a-time
 * query that resolved teacher-or-TA itself. The shared calendar does all of
 * that - including the TA branch - and adds week, day and list views,
 * per-class colours and the duration-mismatch flag.
 *
 * No card around it (Aurelia, TCH-DAILY): it sits in a titled section of the
 * dashboard, and a card there was a box inside a box.
 */
export default function TeacherScheduleCalendar() {
  return (
    <div className="min-w-0">
      <GlobalCalendar role="teacher" />
    </div>
  );
}
