import { useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { DoorClosed, Users, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";
import { closedName, closedWord, type ClosedDay } from "@/lib/closedDays";
import { dayjs, nowBangkok } from "@/lib/date";
import type { SessionStatus } from "@/lib/sessionStatus";
import { Button } from "@/components/ui/button";
import { EmptyState, StatusBadge } from "@/components/aurelia";
import { motionDur, useMotionLevel } from "@/components/fx/motion";
import {
  STATUS_ICON,
  STATUS_META_IVORY,
  STATUS_TONE,
  getStatusKey,
  type StatusKey,
} from "./lib/calendarStatus";

/** The `FOCUS` ring of docs/DESIGN_SYSTEM.md s.15. */
const FOCUS =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring";

export interface AgendaEvent {
  id: string;
  date: string;
  start_time: string;
  end_time: string;
  class_name: string;
  status: SessionStatus;
  enrolled_count?: number;
  notes?: string;
  teacher_name?: string;
}

interface AgendaViewProps {
  events: AgendaEvent[];
  currentMonth: dayjs.Dayjs;
  onSelectEvent: (event: AgendaEvent) => void;
  className?: string;
  /** The month has lessons, but none passes the filters: say so, and offer to clear them. */
  filtered?: boolean;
  onClearFilters?: () => void;
  /** The days the school is shut. */
  closedDays?: ClosedDay[];
  family?: boolean;
}

/**
 * How each state reads (DESIGN_SYSTEM s.14): the card's edge and surface. The state itself is said by a
 * StatusBadge (the Schedule key's icon and word, never an emoji or a colour alone). One loud state:
 * a register not marked is amber, cancelled is red, today carries the brass edge; a lesson that is over
 * sits on the quiet sunken surface with its text at full ink-soft contrast (never faded).
 */
const LOOK: Record<StatusKey, { surface: string; edge: string; text: string }> = {
  scheduled: { surface: "border-hec-line bg-hec-surface hover:bg-hec-sunken/60", edge: "border-l-hec-line-strong", text: "text-hec-ink" },
  today: { surface: "border-hec-brass/40 bg-hec-surface hover:bg-hec-sunken/60", edge: "border-l-hec-brass", text: "text-hec-ink" },
  needsAttention: { surface: "border-hec-warn/30 bg-hec-warn-tint hover:bg-hec-warn-tint/80", edge: "border-l-hec-warn", text: "text-hec-ink" },
  held: { surface: "border-hec-line bg-hec-sunken hover:bg-hec-sunken/80", edge: "border-l-hec-ink-faint", text: "text-hec-ink-soft" },
  canceled: { surface: "border-hec-line bg-hec-sunken hover:bg-hec-sunken/80", edge: "border-l-hec-danger", text: "text-hec-ink-soft line-through decoration-hec-danger decoration-2" },
  holiday: { surface: "border-hec-line bg-hec-sunken hover:bg-hec-sunken/80", edge: "border-l-hec-ink-soft", text: "text-hec-ink-soft italic" },
};

/** An entrance for new content only (keys are stable, so nothing replays on a re-render); admin: quiet. */
function useEntrance() {
  const level = useMotionLevel();
  if (level === "off") return { initial: false as const, step: 0 };
  return { initial: level === "calm" ? { opacity: 0 } : { opacity: 0, y: 4 }, step: level === "full" ? 0.03 : 0 };
}

function AgendaEventCard({
  event,
  onSelect,
  index,
}: {
  event: AgendaEvent;
  onSelect: (event: AgendaEvent) => void;
  index: number;
}) {
  // The same rule as the week, the day and the month (calendarStatus.getStatusKey): a lesson that started
  // today and is not held reads "Register not marked" here too, not "Today".
  const statusKey = getStatusKey(event);
  const look = LOOK[statusKey];
  const meta = STATUS_META_IVORY[statusKey];
  const entrance = useEntrance();

  return (
    <motion.button
      type="button"
      initial={entrance.initial}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index * entrance.step, 0.12), duration: motionDur.hover }}
      onClick={() => onSelect(event)}
      className={cn(
        "group flex min-h-hec-target w-full cursor-pointer items-start gap-4 rounded-hec-md border border-l-4 p-4 text-left transition-colors duration-hec-hover ease-hec",
        FOCUS,
        look.surface,
        look.edge,
      )}
    >
      {/* Time column */}
      <div className="flex min-w-14 shrink-0 flex-col items-center">
        <span className="text-hec-small font-semibold tabular-nums text-hec-ink">
          {event.start_time.slice(0, 5)}
        </span>
        <span className="text-hec-caption text-hec-ink-soft">to</span>
        <span className="text-hec-caption tabular-nums text-hec-ink-soft">
          {event.end_time.slice(0, 5)}
        </span>
      </div>

      {/* Content */}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h4
              className={cn(
                "whitespace-normal break-words text-balance text-hec-body font-semibold [hyphens:none]",
                look.text,
              )}
            >
              {event.class_name}
            </h4>
            {event.teacher_name && (
              <p className="mt-1 flex items-start gap-2 text-hec-small text-hec-ink-soft">
                <UserRound aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
                <span className="min-w-0 whitespace-normal break-words [hyphens:none]">{event.teacher_name}</span>
              </p>
            )}
          </div>
          <StatusBadge tone={STATUS_TONE[statusKey]} icon={STATUS_ICON[statusKey]}>
            {meta.label}
          </StatusBadge>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
          {event.enrolled_count !== undefined && event.enrolled_count > 0 && (
            <span className="flex items-center gap-1 text-hec-small tabular-nums text-hec-ink-soft">
              <Users aria-hidden className="h-4 w-4" />
              {/* Round 3: the Schedule fills enrolled_count with the lesson's attendance marks, not a roster. */}
              {event.enrolled_count} marked
            </span>
          )}
          {event.notes && (
            <span className="max-w-prose whitespace-normal break-words text-hec-small text-hec-ink-soft">
              {event.notes}
            </span>
          )}
        </div>
      </div>
    </motion.button>
  );
}

export default function AgendaView({
  events,
  currentMonth,
  onSelectEvent,
  className,
  filtered = false,
  onClearFilters,
  closedDays,
  family = false,
}: AgendaViewProps) {
  const entrance = useEntrance();
  // Group events by date
  const groupedEvents = useMemo(() => {
    const monthStart = currentMonth.startOf("month").format("YYYY-MM-DD");
    const monthEnd = currentMonth.endOf("month").format("YYYY-MM-DD");

    const inMonth = events
      .filter((e) => e.date >= monthStart && e.date <= monthEnd)
      .sort((a, b) => {
        if (a.date !== b.date) return a.date.localeCompare(b.date);
        return a.start_time.localeCompare(b.start_time);
      });

    const groups: { date: string; events: AgendaEvent[]; closed?: ClosedDay }[] = [];
    for (const event of inMonth) {
      const last = groups[groups.length - 1];
      if (last && last.date === event.date) {
        last.events.push(event);
      } else {
        groups.push({ date: event.date, events: [event] });
      }
    }

    // A closed day is an entry of its own, with or without lessons.
    for (const day of closedDays ?? []) {
      if (day.date < monthStart || day.date > monthEnd) continue;
      const group = groups.find((g) => g.date === day.date);
      if (group) group.closed = day;
      else groups.push({ date: day.date, events: [], closed: day });
    }

    return groups.sort((a, b) => a.date.localeCompare(b.date));
  }, [events, currentMonth, closedDays]);

  if (groupedEvents.length === 0 || (filtered && events.length === 0)) {
    return filtered ? (
      <EmptyState
        kind="filtered"
        compact
        className={className}
        title="No lesson this month matches the filters"
        body="The month has lessons; the filters above hide every one of them."
        action={
          onClearFilters ? (
            <Button variant="outline" onClick={onClearFilters}>
              Clear filters
            </Button>
          ) : undefined
        }
      />
    ) : (
      <EmptyState
        kind="none"
        compact
        className={className}
        title="No lessons this month"
        body="Lessons appear here once they are scheduled."
      />
    );
  }

  const today = nowBangkok();

  return (
    <div className={cn("space-y-8 p-2 sm:p-4", className)}>
      <AnimatePresence mode="popLayout" initial={entrance.initial !== false}>
        {groupedEvents.map((group, groupIdx) => {
          const date = dayjs(group.date);
          const isToday = date.isSame(today, "day");

          return (
            <motion.section
              key={group.date}
              aria-label={date.format("dddd D MMMM")}
              initial={entrance.initial}
              animate={{ opacity: 1, y: 0 }}
              exit={entrance.initial === false ? undefined : { opacity: 0 }}
              transition={{ delay: Math.min(groupIdx * entrance.step, 0.12), duration: motionDur.hover }}
              className="space-y-3"
            >
              {/* Date header. It sticks to the window, so it sticks BELOW the shell's sticky top bar (C7, R10-ADMIN
                  Minor N8: since the staff <main> stopped being a scroll container it pinned at the window's top,
                  behind the bar, its last 3 px showing under it). --hec-sticky-top is the bar's height, set by the
                  shell; 0 where no shell sets it. */}
              <div className="sticky top-[var(--hec-sticky-top,0px)] z-10 flex items-center gap-3 bg-hec-surface py-2">
                <div
                  className={cn(
                    "flex h-12 w-12 shrink-0 items-center justify-center rounded-hec-md text-hec-h3 tabular-nums",
                    isToday
                      ? "bg-hec-action text-hec-on-action"
                      : "bg-hec-sunken text-hec-ink-soft"
                  )}
                >
                  {date.format("D")}
                </div>
                <div className="min-w-0">
                  <h3 className="text-hec-h3 text-hec-ink">
                    {date.format("dddd")}
                    {isToday && (
                      <span className="ml-2 text-hec-caption font-medium text-hec-brass">
                        Today
                      </span>
                    )}
                  </h3>
                  <p className="text-hec-small tabular-nums text-hec-ink-soft">
                    {date.format("MMMM YYYY")} · {group.events.length === 0 ? "No lessons" : group.events.length === 1 ? "1 lesson" : `${group.events.length} lessons`}
                  </p>
                </div>
              </div>

              {/* Events */}
              <div className="space-y-2 sm:pl-4">
                {group.closed ? (
                  <p className="flex items-start gap-2 rounded-hec-md border border-hec-line bg-hec-sunken p-4 text-hec-body font-semibold text-hec-ink">
                    <DoorClosed aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-hec-ink-soft" />
                    <span className="min-w-0 break-words">{closedWord(family)}: {closedName(group.closed, family)}</span>
                  </p>
                ) : null}
                {group.events.map((event, idx) => (
                  <AgendaEventCard
                    key={event.id}
                    event={event}
                    onSelect={onSelectEvent}
                    index={idx}
                  />
                ))}
              </div>
            </motion.section>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
