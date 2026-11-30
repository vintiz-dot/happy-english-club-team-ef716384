/**
 * Today's sessions, with a tap straight into attendance.
 *
 * Two things were quietly wrong here before and are fixed below:
 *
 *  - the present/absent tallies compared against lowercase "present",
 *    while the column stores "Present", so every session reported 0/0 and
 *    the counts were never shown;
 *  - the counts were fetched one query per session, so a teacher with six
 *    sessions paid six round trips to draw six small numbers.
 *
 * Aurelia TCH-DAILY: the day's lessons come from the shared useTodayLessons
 * (same reads), and a failed read of the lessons or the counts now says so
 * instead of "Nothing scheduled" / "Not marked". "Now" is judged on the
 * Bangkok clock, like the register.
 */
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, ClipboardCheck, Clock } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { dayjs } from "@/lib/date";
import { cn } from "@/lib/utils";
import { useIvory } from "@/hooks/useIvory";
import AttendanceDrawer from "@/components/admin/class/AttendanceDrawer";
import { useTodayLessons } from "@/hooks/useTodayLessons";
import { LESSON_WORDS, REGISTER_WORDS, lessonState } from "@/components/teacher/day/lessonState";
import {
  QuietButton,
  Stage,
  ToolCard,
} from "./studio/StudioKit";

interface SessionRow {
  id: string;
  date: string;
  start_time: string;
  end_time: string;
  status: string;
  notes: string | null;
  class_name: string;
  class_id: string;
}

export function AttendanceTool() {
  const [selectedSession, setSelectedSession] = useState<SessionRow | null>(null);
  const [dateOffset, setDateOffset] = useState(0);
  const ivory = useIvory();

  const viewDate = useMemo(
    () => dayjs().add(dateOffset, "day").format("YYYY-MM-DD"),
    [dateOffset],
  );
  const isToday = dateOffset === 0;

  // The day's lessons: the shared read (teacher or TA), which reports a failure instead of an empty day.
  const day = useTodayLessons(viewDate);
  const sessions: SessionRow[] = day.data ?? [];
  const isLoading = day.isPending;

  const sessionIds = sessions.map((s) => s.id);

  const { data: counts = {}, isError: countsFailed } = useQuery<
    Record<string, { present: number; absent: number }>
  >({
    queryKey: ["attendance-tool-counts", sessionIds.join(",")],
    enabled: sessionIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("attendance")
        .select("session_id, status")
        .in("session_id", sessionIds);
      if (error) throw error;

      const out: Record<string, { present: number; absent: number }> = {};
      for (const row of data || []) {
        const bucket = (out[row.session_id] ??= { present: 0, absent: 0 });
        const status = String(row.status).toLowerCase();
        if (status === "present" || status === "late") bucket.present += 1;
        else if (status === "absent" || status === "excused") bucket.absent += 1;
      }
      return out;
    },
  });

  // On the Bangkok clock, like the register (was the browser's own clock).
  const isLive = (session: SessionRow) => lessonState(session, dayjs()).kind === "in_progress";

  return (
    <>
      <ToolCard
        icon={ClipboardCheck}
        tone="sky"
        title="Attendance"
        description="Your sessions for the day — tap one to mark it."
        wide
        action={
          <div className={ivory ? "flex items-center gap-2" : "flex items-center gap-1"}>
            <QuietButton
              onClick={() => setDateOffset((d) => d - 1)}
              aria-label="Previous day"
              className="aspect-square px-0"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden />
            </QuietButton>
            <span className={ivory ? "min-w-32 text-center text-hec-small font-semibold tabular-nums text-hec-ink" : "min-w-[7.5rem] text-center text-xs font-bold text-ink"}>
              {isToday ? "Today" : dayjs(viewDate).format("ddd D MMM")}
            </span>
            <QuietButton
              onClick={() => setDateOffset((d) => d + 1)}
              aria-label="Next day"
              className="aspect-square px-0"
            >
              <ChevronRight className="h-4 w-4" aria-hidden />
            </QuietButton>
          </div>
        }
      >
        {day.isError ? (
          <Stage className="min-h-[120px] p-6 text-center">
            <div role="alert" className="space-y-2">
              <p className={ivory ? "text-hec-small font-medium text-hec-danger" : "text-sm text-ink"}>
                Your lessons for this day could not be loaded. This is not an empty day.
              </p>
              <QuietButton onClick={() => void day.refetch()} disabled={day.isFetching}>
                {day.isFetching ? "Trying again…" : "Try again"}
              </QuietButton>
            </div>
          </Stage>
        ) : isLoading || sessions.length === 0 ? (
          <Stage className="min-h-[120px] p-6 text-center">
            <p className={ivory ? "text-hec-small text-hec-ink-soft" : "text-sm text-ink-faint"} role={isLoading ? "status" : undefined}>
              {isLoading ? "Loading your day…" : "Nothing scheduled on this day."}
            </p>
          </Stage>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {sessions.map((session) => {
              const cancelled = session.status === "Canceled";
              // Counts only for a saved register, and "saved" is the lesson's own status (Held), the one rule
              // the register sheet uses: seeded 'Present' rows and an admin's pause rows on a future lesson
              // carry no proof that anyone marked this register.
              const counted = counts[session.id];
              const tally = counted && !cancelled && session.status === "Held" ? counted : undefined;
              const live = isLive(session);
              return (
                <li key={session.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedSession(session)}
                    className={
                      ivory
                        ? cn(
                            // A list row a teacher taps: raised, 44 px, brass edge on the lesson in progress.
                            "min-h-hec-target w-full rounded-hec-md border border-hec-line bg-hec-raised p-3 text-left text-hec-ink transition-shadow duration-hec-1 ease-hec hover:shadow-hec-2",
                            "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring",
                            // Cancelled: said in words ("Cancelled"), a sunken surface; never faded by opacity.
                            cancelled && "bg-hec-sunken",
                            live && "border-hec-brass shadow-hec-2",
                          )
                        : cn(
                            "studio-focus w-full rounded-2xl border border-studio bg-studio-stage p-3 text-left transition-all",
                            "hover:-translate-y-0.5 hover:shadow-studio",
                            cancelled && "opacity-55",
                            live && "border-transparent ring-2 ring-[hsl(var(--studio-ink))]",
                          )
                    }
                  >
                    <div className={ivory ? "mb-2 flex items-start justify-between gap-2" : "mb-1 flex items-start justify-between gap-2"}>
                      <span className={ivory ? "min-w-0 flex-1 whitespace-normal break-words hyphens-none text-balance text-hec-body font-semibold text-hec-ink" : "truncate font-bold text-ink"}>{session.class_name}</span>
                      {live && (
                        <span className={ivory ? "shrink-0 rounded-full border border-hec-brass/40 px-2 py-1 text-hec-caption font-medium uppercase leading-none tracking-wider text-hec-brass" : "shrink-0 rounded-full bg-[hsl(var(--studio-ink))] px-2 py-0.5 text-[0.625rem] font-bold uppercase tracking-wider text-[hsl(var(--studio-card))]"}>
                          Now
                        </span>
                      )}
                    </div>
                    <div className={ivory ? "flex flex-wrap items-center justify-between gap-2 text-hec-small text-hec-ink-soft" : "flex items-center justify-between gap-2 text-xs text-ink-soft"}>
                      <span className={ivory ? "inline-flex items-center gap-1 whitespace-nowrap tabular-nums" : "inline-flex items-center gap-1 tabular-nums"}>
                        <Clock className={ivory ? "h-4 w-4" : "h-3 w-3"} aria-hidden />
                        {session.start_time.slice(0, 5)}–{session.end_time.slice(0, 5)}
                      </span>
                      {tally && tally.present + tally.absent > 0 ? (
                        <span className="tabular-nums">
                          <span className={ivory ? "font-semibold text-hec-leaf" : "font-bold text-[hsl(var(--studio-sage-ink))]"}>
                            {tally.present}
                          </span>
                          {" in · "}
                          <span className={ivory ? "font-semibold text-hec-danger" : "font-bold text-[hsl(var(--studio-clay-ink))]"}>
                            {tally.absent}
                          </span>
                          {" out"}
                        </span>
                      ) : countsFailed ? (
                        <span className={ivory ? "text-hec-ink-soft" : "text-ink-faint"}>Count unavailable</span>
                      ) : cancelled ? (
                        <span className={ivory ? "text-hec-ink-soft" : "text-ink-faint"}>{LESSON_WORDS.cancelled}</span>
                      ) : (
                        <span className={ivory ? "text-hec-ink-soft" : "text-ink-faint"}>{REGISTER_WORDS.notMarked}</span>
                      )}
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </ToolCard>

      {selectedSession && (
        <AttendanceDrawer
          session={selectedSession}
          onClose={() => setSelectedSession(null)}
        />
      )}
    </>
  );
}
