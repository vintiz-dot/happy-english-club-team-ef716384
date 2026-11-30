import { useState } from "react";
import { motion } from "framer-motion";
import { dur, ease, useMotionLevel } from "@/components/fx/motion";
import { Badge } from "@/components/ui/badge";
import { Section } from "@/components/aurelia";
import { format, startOfMonth, endOfMonth, eachDayOfInterval, isSameMonth, isToday } from "date-fns";
import ClassSelector from "@/components/schedule/ClassSelector";
import type { TeacherPayrollSession } from "@/lib/teacherPayrollView";
import { formatVND } from "@/lib/money";

/** The shape ClassSelector reads. */
interface Session {
  id: string;
  date: string;
  start_time: string;
  end_time: string;
  status: string;
  classes: { name: string };
}

interface TeacherPayrollCalendarProps {
  /** calculate-payroll's lessons, mapped by teacherPayrollView. */
  sessions: TeacherPayrollSession[];
  /**
   * YYYY-MM-DD -> what that day's paid lessons come to, as calculate-payroll
   * priced them (teacherPayrollView). Null = figure unavailable. Nothing on
   * this calendar prices a lesson: it used to, at today's rate, and so
   * disagreed with the function after any change of rate.
   */
  earnedByDate: Map<string, number | null>;
  month: Date;
  onMonthChange: (date: Date) => void;
  /** which way the month moved: 1 later, -1 earlier, 0 not changed (first view). Only the container's entrance reads it. */
  travel?: 0 | 1 | -1;
  /**
   * Payroll counted lessons for the month but sent no lesson list (an older
   * deploy can). The calendar then says so instead of reading as empty.
   */
  listMissing?: boolean;
  /**
   * A closed month whose lessons changed after the close: every day's figure
   * is withheld (null, teacherPayrollView). Said once in words above the days,
   * so a dash is never the only signal.
   */
  withheld?: boolean;
}

const toSelectorSession = (s: TeacherPayrollSession): Session => ({
  id: s.id,
  date: s.date,
  start_time: s.startTime,
  end_time: s.endTime,
  status: s.status,
  classes: { name: s.className },
});

export default function TeacherPayrollCalendar({
  sessions: payrollSessions,
  earnedByDate,
  month,
  travel = 0,
  listMissing = false,
  withheld = false,
}: TeacherPayrollCalendarProps) {
  const level = useMotionLevel();
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [showClassSelector, setShowClassSelector] = useState(false);

  const sessions = payrollSessions.map(toSelectorSession);

  const days = eachDayOfInterval({
    start: startOfMonth(month),
    end: endOfMonth(month),
  });

  // Session dates are calendar dates (YYYY-MM-DD); compared as text so no
  // timezone can move a lesson onto the next or previous day.
  const getSessionsForDate = (date: Date) => {
    const key = format(date, "yyyy-MM-dd");
    return sessions.filter((s) => s.date === key);
  };

  // The status the function priced the lesson on. It used to be switched to
  // "Scheduled" for any lesson after the browser's clock, so a Held lesson
  // dated ahead showed Scheduled beside the money calculate-payroll pays
  // for it.
  const getSessionStatus = (session: Session) => session.status;

  const handleDateClick = (date: Date) => {
    const dateSessions = getSessionsForDate(date);
    if (dateSessions.length > 1) {
      setSelectedDate(date);
      setShowClassSelector(true);
    } else if (dateSessions.length === 1) {
      window.location.href = `/teacher/attendance?session=${dateSessions[0].id}`;
    }
  };

  const handleSelectSession = (session: Session) => {
    window.location.href = `/teacher/attendance?session=${session.id}`;
  };

  return (
    <>
      {/* Money is never animated (DESIGN_CONTRACT s.3; C3, R6 Minor 7): under full motion
          the container only slides (transform, 16 px from the side the month came from, no
          fade), so every day's amount is drawn at full ink from the first frame; under Calm
          and off nothing moves at all. */}
      <motion.div
        key={format(month, "yyyy-MM")}
        initial={travel === 0 || level !== "full" ? false : { x: 16 * travel }}
        animate={{ x: 0 }}
        transition={level !== "full" ? { duration: 0 } : { duration: dur.reveal, ease }}
      >
      <Section title="Calendar View" description={`What each day's paid lessons come to in ${format(month, "MMMM yyyy")}. Press a lesson to open its register.`}>
        {listMissing && (
          <p role="status" className="mb-4 rounded-hec-md border border-hec-line bg-hec-sunken p-3 text-hec-small text-hec-ink">
            Payroll sent the month's totals but not the list of lessons, so no day can be shown here. The totals above stand.
          </p>
        )}
        {withheld && !listMissing && (
          <p role="note" className="mb-4 rounded-hec-md border border-hec-line bg-hec-sunken p-3 text-hec-small text-hec-ink">
            Per-day amounts are not shown for this closed month: lessons changed after the close, and today's figures would not add up to what was paid. A dash on a day means the figure is withheld, not zero.
          </p>
        )}
        {/* Below sm: the days that have lessons, as a list built from the
            same rows and the same per-day figures as the grid. */}
        <ul className="space-y-3 sm:hidden" aria-label={`Lessons in ${format(month, "MMMM yyyy")}`}>
          {!listMissing && days.filter((day) => getSessionsForDate(day).length > 0).length === 0 && (
            <li className="text-hec-small text-hec-ink-soft">No lessons this month.</li>
          )}
          {days.map((day) => {
            const dateSessions = getSessionsForDate(day);
            if (dateSessions.length === 0) return null;
            const dayKey = format(day, "yyyy-MM-dd");
            // undefined: no paid lesson that day. null: there is one but
            // its figure is unavailable (see teacherPayrollView).
            const totalEarned = earnedByDate.get(dayKey);
            return (
              <li key={dayKey} className="rounded-hec-lg border border-hec-line bg-hec-surface p-3">
                <div className="flex items-baseline justify-between gap-3">
                  <p className={`text-hec-small font-semibold ${isToday(day) ? "text-hec-brass" : "text-hec-ink"}`}>
                    {format(day, "EEE d MMM")}
                    {isToday(day) && <span className="sr-only"> (today)</span>}
                  </p>
                  {typeof totalEarned === "number" && totalEarned > 0 && (
                    <p className="shrink-0 whitespace-nowrap text-hec-small font-semibold tabular-nums text-hec-ink">
                      {formatVND(totalEarned)}
                    </p>
                  )}
                  {totalEarned === null && (
                    <p className="shrink-0 text-hec-small text-hec-ink-soft" title={withheld ? "Figure withheld for this closed month" : "Figure unavailable"}>
                      <span aria-hidden="true">—</span>
                      <span className="sr-only">{withheld ? "Figure withheld for this closed month" : "Figure unavailable"}</span>
                    </p>
                  )}
                </div>
                <ul className="mt-2 space-y-2">
                  {dateSessions.map((session) => {
                    const displayStatus = getSessionStatus(session);
                    return (
                      <li key={session.id}>
                        <button
                          type="button"
                          onClick={() => handleSelectSession(session)}
                          className="flex min-h-hec-target w-full flex-wrap items-center justify-between gap-2 rounded-hec-md border border-hec-line bg-hec-sunken px-3 py-2 text-left text-hec-small text-hec-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring"
                        >
                          <span className="min-w-0 whitespace-normal break-words font-medium">{session.classes.name}</span>
                          <span className="flex shrink-0 items-center gap-2">
                            <span className="tabular-nums text-hec-ink-soft">{session.start_time.slice(0, 5)}</span>
                            <Badge variant={displayStatus === "Held" ? "default" : "secondary"} className="px-1 py-0">
                              {displayStatus}
                            </Badge>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </li>
            );
          })}
        </ul>

        {/* No grid of empty days when payroll sent no lesson list (R2 m7): the note above says why. */}
        <div className={`hidden rounded-hec-lg border border-hec-line bg-hec-surface p-2 shadow-hec-1 sm:p-4 ${listMissing ? "" : "sm:block"}`}>
          <div className="grid grid-cols-7 gap-0.5 sm:gap-2">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
              <div key={day} className="py-2 text-center text-hec-caption font-medium text-hec-ink-soft">
                {day}
              </div>
            ))}
            
            {Array.from({ length: startOfMonth(month).getDay() }).map((_, idx) => (
              <div key={`pad-${idx}`} className="min-h-[80px]" />
            ))}
            
            {days.map((day, index) => {
              const dateSessions = getSessionsForDate(day);
              const dayKey = format(day, "yyyy-MM-dd");
              // undefined: no paid lesson that day. null: there is one but
              // its figure is unavailable (see teacherPayrollView).
              const totalEarned = earnedByDate.get(dayKey);

              return (
                <button
                  key={index}
                  onClick={() => dateSessions.length > 0 && handleDateClick(day)}
                  className={`
                    flex flex-col justify-start min-h-[80px] min-w-0 p-1 sm:p-2 border border-hec-line rounded-hec-md text-left text-hec-ink transition-shadow duration-hec-1 ease-hec focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring
                    ${!isSameMonth(day, month) ? "opacity-30" : ""}
                    ${isToday(day) ? "border-hec-brass" : ""}
                    ${dateSessions.length > 0 ? "hover:shadow-hec-2 cursor-pointer bg-hec-sunken" : ""}
                  `}
                  disabled={dateSessions.length === 0}
                >
                  <div className={`mb-1 text-hec-small font-medium tabular-nums ${isToday(day) ? "text-hec-brass" : ""}`}>
                    {format(day, "d")}
                  </div>
                  
                  {dateSessions.length > 0 && (
                    <div className="space-y-1">
                      {dateSessions.slice(0, 2).map((session) => {
                        const displayStatus = getSessionStatus(session);
                        return (
                          <div
                            key={session.id}
                            className="rounded-hec-sm border border-hec-line bg-hec-surface p-1 text-hec-caption"
                          >
                            <div className="whitespace-normal break-words hyphens-none font-medium">{session.classes.name}</div>
                            <div className="tabular-nums text-hec-ink-soft">
                              {session.start_time.slice(0, 5)}
                            </div>
                            <Badge
                              variant={displayStatus === "Held" ? "default" : "secondary"}
                              className="mt-1 px-1 py-0"
                            >
                              {displayStatus}
                            </Badge>
                          </div>
                        );
                      })}
                      {dateSessions.length > 2 && (
                        <div className="text-hec-caption text-hec-ink-soft">
                          +{dateSessions.length - 2} more
                        </div>
                      )}
                      {typeof totalEarned === "number" && totalEarned > 0 && (
                        <div className="mt-1 whitespace-nowrap text-hec-caption font-semibold tabular-nums text-hec-ink">
                          {formatVND(totalEarned)}
                        </div>
                      )}
                      {totalEarned === null && (
                        <div className="mt-1 text-hec-caption text-hec-ink-soft" title={withheld ? "Figure withheld for this closed month" : "Figure unavailable"}>
                          <span aria-hidden="true">—</span>
                          <span className="sr-only">{withheld ? "Figure withheld for this closed month" : "Figure unavailable"}</span>
                        </div>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </Section>
      </motion.div>

      {showClassSelector && selectedDate && (
        <ClassSelector
          date={selectedDate}
          sessions={getSessionsForDate(selectedDate)}
          onSelectSession={handleSelectSession}
          onClose={() => {
            setShowClassSelector(false);
            setSelectedDate(null);
          }}
        />
      )}
    </>
  );
}
