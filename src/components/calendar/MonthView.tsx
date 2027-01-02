import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useDraggable, useDroppable } from "@dnd-kit/core";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { DoorClosed, Plus, Timer } from "lucide-react";
import { cn } from "@/lib/utils";
import { dayjs, nowBangkok } from "@/lib/date";
import { statusTreatment, type ClassColor } from "@/lib/classColors";
import { describeVariance } from "@/lib/sessionDuration";
import { closedName, closedWord, type ClosedDay } from "@/lib/closedDays";
import { eventAccessibleName } from "./lib/eventLabel";
import {
  STATUS_ICON,
  STATUS_META,
  colorKeyFor,
  eventVariance,
  formatTime,
  getStatusKey,
  type CalendarEvent,
} from "./lib/calendarStatus";

/**
 * Chip geometry is FIXED and known, which is the whole point.
 *
 * The previous month grid rendered up to three ~66px cards into an ~84px box
 * with `overflow-y-auto` and `scrollbar-hide`, so roughly 1.3 cards fitted
 * where 3 were drawn. Cards were sliced in half and the hidden scrollbar gave
 * no hint that anything was cut. Here the chip height is a constant, the
 * container is measured, and we render exactly the number that fit. Nothing
 * is ever clipped because nothing is ever overdrawn.
 */
// Round 3 (ruling M3): a chip is two lines high, so a class name wraps instead
// of being cut; a phone's one-line chip shows the time only. A chip whose name
// needs more than two lines grows and reports by how much, and the count of
// chips that fit is worked out from those real heights.
const CHIP_H = 40;
const CHIP_H_COMPACT = 22;
const CHIP_GAP = 3;
const MORE_H = 18;

/** The `FOCUS` ring of docs/DESIGN_SYSTEM.md s.15. */
const FOCUS =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring";

/**
 * How many chips to draw in a box of `available` px, and how many are left.
 *
 * Either every chip fits, or we give up one slot to an honest "+N more". The
 * arithmetic accounts for the gap above that row too, so the result is always
 * a layout that fits rather than one that merely nearly fits.
 */
function planChips(available: number, heights: number[]): { shown: number; hidden: number } {
  const total = heights.length;
  if (total === 0) return { shown: 0, hidden: 0 };

  const allHeight = heights.reduce((sum, h) => sum + h, 0) + (total - 1) * CHIP_GAP;
  if (allHeight <= available) return { shown: total, hidden: 0 };

  // Too small to draw even the "+N more" row legibly. Drawing it anyway would
  // clip the text, which is the exact failure this component exists to avoid —
  // so draw nothing. In practice this is only the first paint, before the
  // ResizeObserver has measured; the cell's min-height keeps it from happening
  // in a settled layout, and the date button still opens the full day.
  if (available < MORE_H) return { shown: 0, hidden: 0 };

  // k chips plus a "+N more" row means k gaps.
  let used = MORE_H;
  let k = 0;
  while (k < total && used + heights[k] + CHIP_GAP <= available) {
    used += heights[k] + CHIP_GAP;
    k += 1;
  }
  return { shown: k, hidden: total - k };
}

/** Measures a node and reports its height, kept current across resizes. */
function useMeasuredHeight<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [height, setHeight] = useState(0);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setHeight(el.clientHeight);
    const ro = new ResizeObserver(([entry]) => {
      setHeight(entry.contentRect.height);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return [ref, height] as const;
}

/* ------------------------------------------------------------------- chip */

type ColorFor = (key: string) => ClassColor;

interface ChipProps {
  event: CalendarEvent;
  onSelect?: (event: CalendarEvent) => void;
  draggable?: boolean;
  compact?: boolean;
  colorFor: ColorFor;
  /** Told how many px taller than its row the chip had to grow to show its whole name (0 when it fits). */
  onExtraHeight?: (id: string, extra: number) => void;
}

function EventChip({ event, onSelect, draggable, compact, colorFor, onExtraHeight }: ChipProps) {
  const statusKey = getStatusKey(event);
  const meta = STATUS_META[statusKey];
  // Colour identifies the CLASS; status is applied on top as treatment.
  const color = colorFor(colorKeyFor(event));
  const treatment = statusTreatment(statusKey);
  const variance = eventVariance(event);
  // A lesson that is over: full-contrast text on a quiet sunken chip, never faded, with its state's icon
  // (the Schedule key's) at the chip's corner; its word is in the accessible name.
  const past = treatment.past;
  // A phone's one-line chip has room for the time only; there the state is in the accessible name.
  const StateIcon = past && !compact ? STATUS_ICON[statusKey] : null;

  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: event.id,
    disabled: !draggable,
    data: { event },
  });

  // Round 3 (ruling M3): a name is never cut. On a phone (compact) a day is
  // about 45 px wide, too narrow for any class name, so the chip shows the
  // time and the class's colour rail only; the name is in the accessible name
  // and in full when the lesson or the day is opened. Elsewhere the chip has
  // room for two lines: "17:30 Starters Stars" wraps at word boundaries. If
  // that does not fit, the time goes first (it stays in the accessible name);
  // if the name alone needs more than two lines, the chip grows to it and
  // tells its day, which then draws fewer chips and an honest "+N more".
  const chipH = compact ? CHIP_H_COMPACT : CHIP_H;
  const [showTime, setShowTime] = useState(true);
  const [grown, setGrown] = useState(false);
  const boxRef = useRef<HTMLButtonElement | null>(null);
  const lastWidth = useRef<number | null>(null);

  useLayoutEffect(() => {
    setShowTime(true);
    setGrown(false);
  }, [event.class_name, event.start_time, compact]);

  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    if (grown) {
      onExtraHeight?.(event.id, Math.max(0, el.offsetHeight - chipH));
      return;
    }
    onExtraHeight?.(event.id, 0);
    if (compact) return;
    if (el.scrollHeight <= el.clientHeight + 1) return;
    if (showTime) setShowTime(false);
    else setGrown(true);
  });

  // Only a change of WIDTH starts the fitting again (a grown chip changes only its height).
  useEffect(() => {
    const el = boxRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const w = Math.round(entries[0]?.contentRect.width ?? 0);
      if (lastWidth.current !== null && lastWidth.current !== w) {
        setShowTime(true);
        setGrown(false);
      }
      lastWidth.current = w;
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // The accessible name starts with exactly what the chip shows, then adds
  // what it does not (the time or the class, the teacher, the status, a note).
  const showCount = !compact && !!event.enrolled_count;
  const timeShown = compact || showTime;
  const visibleText = [timeShown ? formatTime(event.start_time) : "", compact ? "" : event.class_name]
    .filter((p) => p.length > 0)
    .join(" ");
  // The count is the lesson's attendance marks, said as such (C2, as the week and list views: "2 marked").
  const label = eventAccessibleName(
    [visibleText, showCount && `${event.enrolled_count} marked`],
    [
      !timeShown && formatTime(event.start_time),
      compact && event.class_name,
      event.teacher_name,
      meta.label,
      variance ? describeVariance(variance) : null,
    ],
  );

  return (
    <button
      ref={(node) => {
        boxRef.current = node;
        setNodeRef(node);
      }}
      type="button"
      {...(draggable ? attributes : {})}
      {...(draggable ? listeners : {})}
      onClick={() => onSelect?.(event)}
      // A real button, so sessions are reachable by keyboard. The old cards
      // were motion.divs with onClick and could not be tabbed to at all.
      aria-label={label}
      // The whole label (the name first, any variance after it) is also the hover title.
      title={label}
      style={grown ? { minHeight: chipH } : { height: chipH }}
      className={cn(
        "group/chip relative block w-full shrink-0 rounded-hec-sm py-0.5 pl-2 pr-1 text-left text-hec-caption leading-tight",
        !grown && "overflow-hidden",
        "border transition-colors duration-hec-hover ease-hec",
        FOCUS,
        past ? past.fill : color.tint,
        past ? past.border : color.border,
        treatment.wrapper,
        draggable && "cursor-grab active:cursor-grabbing",
        isDragging && "opacity-40",
      )}
    >
      {/* The identifying rail, in the class's own colour. */}
      <span
        aria-hidden
        className={cn("absolute inset-y-0 left-0 w-[3px] rounded-l-hec-sm", color.rail)}
      />
      {variance || treatment.showWarning || showCount || StateIcon ? (
        <span className="float-right ml-1 flex items-center gap-1 pt-px">
          {StateIcon ? (
            <StateIcon
              className={cn("h-3.5 w-3.5", statusKey === "canceled" ? "text-hec-danger" : "text-hec-ink-soft")}
              aria-hidden
            />
          ) : null}
          {/* A wrong length is the "wrong length" filter's own timer (the triangle is the register's). */}
          {variance && (
            <Timer
              className="h-3.5 w-3.5 text-hec-warn"
              aria-hidden
            />
          )}
          {treatment.showWarning && !variance && (
            <span aria-hidden className="h-2 w-2 rounded-full bg-hec-warn" />
          )}
          {showCount ? (
            <span className="whitespace-nowrap tabular-nums text-hec-ink-soft">{event.enrolled_count} marked</span>
          ) : null}
        </span>
      ) : null}
      {timeShown ? (
        // On a phone the time is all the chip shows, so it carries the strike-through of a cancelled lesson.
        <span className={cn("font-semibold tabular-nums text-hec-ink-soft", compact && treatment.label)}>{formatTime(event.start_time)}</span>
      ) : null}
      {/* A space between the pieces, so their text reads "17:30 Starters 1", not
          "17:30Starters 1" (WCAG 2.5.3). */}
      {timeShown && !compact ? " " : null}
      {!compact ? (
        <span className={cn("whitespace-normal break-words font-medium [hyphens:none]", past ? past.text : color.text, treatment.label)}>
          {event.class_name}
        </span>
      ) : null}
    </button>
  );
}

/* --------------------------------------------------------------- day cell */

interface DayCellProps {
  date: dayjs.Dayjs;
  events: CalendarEvent[];
  isCurrentMonth: boolean;
  onSelectEvent?: (event: CalendarEvent) => void;
  onOpenDay?: (dateStr: string) => void;
  onAddSession?: (date: Date) => void;
  isAdmin?: boolean;
  dense?: boolean;
  colorFor: ColorFor;
  closed?: ClosedDay;
  family?: boolean;
}

function DayCell({
  date,
  events,
  isCurrentMonth,
  onSelectEvent,
  onOpenDay,
  onAddSession,
  isAdmin,
  dense,
  colorFor,
  closed,
  family = false,
}: DayCellProps) {
  const dateStr = date.format("YYYY-MM-DD");
  const isToday = date.isSame(nowBangkok(), "day");
  const [listRef, listHeight] = useMeasuredHeight<HTMLDivElement>();
  const [peekOpen, setPeekOpen] = useState(false);

  const { setNodeRef, isOver } = useDroppable({
    id: `day:${dateStr}`,
    disabled: !isAdmin,
    data: { date: dateStr },
  });

  // How much taller than its row each chip grew to show its whole name (ruling M3).
  const [extra, setExtra] = useState<Record<string, number>>({});
  const reportExtra = useCallback((id: string, px: number) => {
    setExtra((prev) => ((prev[id] ?? 0) === px ? prev : { ...prev, [id]: px }));
  }, []);
  const rowH = dense ? CHIP_H_COMPACT : CHIP_H;
  const { shown, hidden } = planChips(
    listHeight,
    events.map((e) => rowH + (extra[e.id] ?? 0)),
  );

  return (
    <div
      ref={setNodeRef}
      className={cn(
        // Ivory: taller cell, so a 44 px date button leaves the list the same
        // room for chips as before (capacity is measured, never assumed).
        "group/cell relative flex min-h-[140px] min-w-0 flex-col rounded-hec-md border p-1 transition-colors duration-hec-1 ease-hec",
        // Weekends are NOT dimmed: this school teaches Saturday and Sunday,
        // and the old grid greyed out two of its busiest days.
        isCurrentMonth
          ? "border-hec-line bg-hec-surface"
          : "border-transparent bg-hec-sunken/50",
        isOver && "border-hec-brass bg-hec-sunken",
      )}
    >
      <div className="mb-1 flex items-start justify-between">
        <button
          type="button"
          onClick={() => onOpenDay?.(dateStr)}
          aria-label={`Open ${date.format("D MMMM")}${closed ? `, ${closedWord(family)}: ${closedName(closed, family)}` : ""}`}
          className={cn(
            "flex min-h-hec-target min-w-hec-target items-start justify-start rounded-hec-sm p-1 text-hec-small font-semibold tabular-nums transition-colors duration-hec-1 ease-hec max-sm:w-full max-sm:min-w-0 max-sm:justify-center max-sm:px-0",
            FOCUS,
            isCurrentMonth ? "text-hec-ink hover:bg-hec-sunken" : "text-hec-ink-faint hover:bg-hec-sunken",
          )}
        >
          <span
              className={cn(
                "flex h-7 min-w-7 items-center justify-center rounded-full px-1",
                isToday && "bg-hec-action text-hec-on-action",
              )}
            >
              {date.format("D")}
            </span>
        </button>

        {isAdmin && onAddSession && isCurrentMonth && (
          <button
            type="button"
            onClick={() => onAddSession(date.toDate())}
            aria-label={`Add a session on ${date.format("D MMMM")}`}
            className={
              cn(
                    "flex min-h-hec-target min-w-hec-target items-center justify-center rounded-hec-sm text-hec-ink-soft opacity-0 transition-opacity duration-hec-1 ease-hec hover:bg-hec-sunken hover:text-hec-ink focus-visible:opacity-100 group-hover/cell:opacity-100 max-sm:sr-only max-sm:focus-visible:not-sr-only",
                    FOCUS,
                  )
            }
          >
            <Plus className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* The closed day, whole-day and above the lessons; a phone's cell holds the sign only (the name is listed above). */}
      {closed ? (
        dense ? (
          <DoorClosed aria-hidden="true" className="mx-auto mb-1 h-4 w-4 shrink-0 text-hec-ink-soft" />
        ) : (
          <p className="mb-1 shrink-0 break-words rounded-hec-sm border border-hec-line bg-hec-sunken px-1.5 py-0.5 text-hec-caption font-medium leading-tight text-hec-ink">
            {closedWord(family)}: {closedName(closed, family)}
          </p>
        )
      ) : null}

      {/* The measured region. No overflow, no scrollbar: capacity is computed
          from this box's real height every time it changes. */}
      <div ref={listRef} className="flex min-h-0 flex-1 flex-col gap-[3px] overflow-hidden">
        {events.slice(0, shown).map((event) => (
          <EventChip
            key={event.id}
            event={event}
            onSelect={onSelectEvent}
            draggable={isAdmin}
            compact={dense}
            colorFor={colorFor}
            onExtraHeight={reportExtra}
          />
        ))}

        {hidden > 0 && (
          <Popover open={peekOpen} onOpenChange={setPeekOpen}>
            <PopoverTrigger asChild>
              <button
                type="button"
                style={{ height: MORE_H }}
                className={
                  cn("w-full rounded-hec-sm text-hec-caption font-medium leading-none tabular-nums text-hec-ink-soft transition-colors duration-hec-1 ease-hec hover:bg-hec-sunken hover:text-hec-ink", FOCUS)
                }
              >
                +{hidden} more
              </button>
            </PopoverTrigger>
            <PopoverContent align="start" aria-label={date.format("dddd D MMMM")} className="w-72 max-w-[calc(100vw-2rem)] p-2">
              <p className="px-1 pb-2 text-hec-small font-semibold text-hec-ink">
                {date.format("dddd D MMMM")}
              </p>
              <div className="flex flex-col gap-[3px]">
                {events.map((event) => (
                  <EventChip
                    key={event.id}
                    event={event}
                    onSelect={(e) => {
                      setPeekOpen(false);
                      onSelectEvent?.(e);
                    }}
                    colorFor={colorFor}
                  />
                ))}
              </div>
            </PopoverContent>
          </Popover>
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------- the month */

interface MonthViewProps {
  cursor: dayjs.Dayjs;
  events: CalendarEvent[];
  onSelectEvent?: (event: CalendarEvent) => void;
  onOpenDay?: (dateStr: string) => void;
  onAddSession?: (date: Date) => void;
  isAdmin?: boolean;
  isMobile?: boolean;
  colorFor: ColorFor;
  /** The closed days by date. */
  closed?: Map<string, ClosedDay>;
  family?: boolean;
}

export default function MonthView({
  cursor,
  events,
  onSelectEvent,
  onOpenDay,
  onAddSession,
  isAdmin,
  isMobile,
  colorFor,
  closed,
  family,
}: MonthViewProps) {
  const cells = useMemo(() => {
    const start = cursor.startOf("month").startOf("isoWeek");
    const end = cursor.endOf("month").endOf("isoWeek");
    const out: dayjs.Dayjs[] = [];
    for (let d = start; d.isBefore(end) || d.isSame(end, "day"); d = d.add(1, "day")) {
      out.push(d);
    }
    return out;
  }, [cursor]);

  const byDate = useMemo(() => {
    const map: Record<string, CalendarEvent[]> = {};
    for (const event of events) (map[event.date] ||= []).push(event);
    for (const key in map) {
      map[key].sort((a, b) => a.start_time.localeCompare(b.start_time));
    }
    return map;
  }, [events]);

  const weekdays = isMobile
    ? ["M", "T", "W", "T", "F", "S", "S"]
    : ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

  return (
    <div>
      <div className="mb-1 grid grid-cols-7 gap-1 sm:gap-2">
        {weekdays.map((day, idx) => (
          <div
            key={`${day}-${idx}`}
            className="py-1 text-center text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft"
          >
            {day}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1 sm:gap-2">
        {cells.map((date) => {
          const dateStr = date.format("YYYY-MM-DD");
          return (
            <DayCell
              key={dateStr}
              date={date}
              events={byDate[dateStr] || []}
              isCurrentMonth={date.isSame(cursor, "month")}
              onSelectEvent={onSelectEvent}
              onOpenDay={onOpenDay}
              onAddSession={onAddSession}
              isAdmin={isAdmin}
              dense={isMobile}
              colorFor={colorFor}
              closed={closed?.get(dateStr)}
              family={family}
            />
          );
        })}
      </div>
    </div>
  );
}
