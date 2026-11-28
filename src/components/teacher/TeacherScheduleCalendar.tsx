import { memo } from "react";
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
 *
 * Memoised (no props): the dashboard's 30-second clock re-renders the page,
 * and the week grid has no reason to re-render with it (R1 review, Minor 14).
 * The calendar's own queries still refetch it as before.
 */
function TeacherScheduleCalendar() {
  return (
    <div className="min-w-0">
      <GlobalCalendar role="teacher" />
    </div>
  );
}

export default memo(TeacherScheduleCalendar);
