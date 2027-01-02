import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  pointerWithin,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { AnimatePresence, motion } from "framer-motion";
import { buildClassColorMap, getClassColor, type ClassColor } from "@/lib/classColors";
import { EmptyState, SkeletonRows } from "@/components/aurelia";
import { TabIndicator } from "@/components/fx/TabIndicator";
import { Disclosure } from "@/components/fx/Disclosure";
import { motionDur, useMotionLevel } from "@/components/fx/motion";
import { patchSearch, readDayParam } from "./lib/searchState";
import { countLessons, periodCountWords } from "./lib/lessonCount";
import {
  CalendarDays,
  CalendarRange,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Grid3X3,
  List,
  SlidersHorizontal,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { dayjs, nowBangkok } from "@/lib/date";
import { useIsMobile } from "@/hooks/use-mobile";
import type { ClosedDay } from "@/lib/closedDays";
import MiniCalendar from "./MiniCalendar";
import { ClosedDayList } from "./ClosedDayNote";
import AgendaView from "./AgendaView";
import MonthView from "./MonthView";
import TimeGridView from "./TimeGridView";
import CalendarFilters, {
  EMPTY_FILTERS,
  filtersHaveContent,
  hasActiveFilters,
  type CalendarFilterValue,
} from "./CalendarFilters";
import {
  STATUS_META,
  colorKeyFor,
  eventVariance,
  formatTime,
  getStatusKey,
  isActionable,
  toMinutes,
  type CalendarEvent,
  type StatusKey,
} from "./lib/calendarStatus";
import {
  cursorLabel,
  openingState,
  readViewParam,
  stepCursor,
  usePersistedView,
  useVisibleRange,
  type CalendarViewType,
  type VisibleRange,
} from "./lib/useCalendarView";

export type { CalendarEvent } from "./lib/calendarStatus";
export type { VisibleRange } from "./lib/useCalendarView";

export interface RescheduleRequest {
  eventId: string;
  date: string;
  /** Present only when the session was dropped onto a time slot. */
  startTime?: string;
  endTime?: string;
}

interface PremiumCalendarProps {
  events: CalendarEvent[];
  /** The days the school is shut, drawn as all-day entries in every view. */
  closedDays?: ClosedDay[];
  /** A family reads the closed day's Vietnamese name first. */
  family?: boolean;
  onSelectEvent?: (event: CalendarEvent) => void;
  onAddSession?: (date: Date) => void;
  onReschedule?: (request: RescheduleRequest) => void;
  /** Fires whenever the dates on screen change, so the parent can refetch. */
  onRangeChange?: (range: VisibleRange) => void;
  isAdmin?: boolean;
  isLoading?: boolean;
  className?: string;
  /** YYYY-MM-DD to show once when it arrives (e.g. a linked session's date). */
  initialDate?: string;
  /**
   * Keep the view (`?view=month|week|day|agenda`) and the date shown (`?date=YYYY-MM-DD`, left out
   * for today) in the address, so a lesson, a class or a reload comes back to the same period
   * (Aurelia C1). Written with replace, never a new history entry. Off by default: pages that
   * embed the calendar beside their own parameters keep exactly what they had. The remembered view
   * (localStorage "hec.calendar.view") is still written; an address's own view wins over it.
   */
  keepInAddress?: boolean;
  /** Passed to CalendarFilters: false where the page already counts the registers waiting. */
  showRegisterChip?: boolean;
  /**
   * What the lesson states look like (GlobalCalendar's key). Shown behind a "Key" button on the count line, closed
   * by default and remembered per viewer, so it never pushes the lessons off the first screen (C2, R5 Major S1).
   */
  legend?: React.ReactNode;
  /**
   * The calendar of ONE class (a class page; C3, teacher R6 Major 3): no Class or Teacher filter, the lesson-length
   * chip for admins only, and the remaining filters folded behind one "Filters" button, so the class's lessons are
   * on the first screen. The caller also passes `showRegisterChip={false}` where the page counts registers itself.
   */
  singleClass?: boolean;
}

const NO_CLOSED_DAYS: ClosedDay[] = [];

/** The viewer's own choice to keep the key open (a per-viewer convenience; storage may be blocked). */
const KEY_OPEN_STORAGE = "hec.calendar.key-open";

function readKeyOpen(): boolean {
  try {
    return window.localStorage.getItem(KEY_OPEN_STORAGE) === "1";
  } catch {
    return false;
  }
}

function writeKeyOpen(open: boolean): void {
  try {
    window.localStorage.setItem(KEY_OPEN_STORAGE, open ? "1" : "0");
  } catch {
    /* storage blocked: the key simply starts closed next time */
  }
}

/**
 * The period's name, with each half of a range kept whole ("30 Nov –" / "6 Dec" may wrap between them, never
 * "6 / Dec"; C2 R5 Minor).
 */
function PeriodLabel({ text }: { text: string }) {
  const parts = text.split(" – ");
  if (parts.length !== 2) return <span className="whitespace-nowrap">{text}</span>;
  return (
    <span className="min-w-0">
      <span className="whitespace-nowrap">{parts[0]} –</span> <span className="whitespace-nowrap">{parts[1]}</span>
    </span>
  );
}

/** What the period is called in an empty state. */
const PERIOD_WORD: Record<CalendarViewType, string> = {
  month: "this month",
  week: "this week",
  day: "on this day",
  agenda: "this month",
};

const VIEWS: { key: CalendarViewType; label: string; icon: React.ReactNode }[] = [
  { key: "month", label: "Month", icon: <Grid3X3 className="h-4 w-4" /> },
  { key: "week", label: "Week", icon: <CalendarRange className="h-4 w-4" /> },
  { key: "day", label: "Day", icon: <CalendarClock className="h-4 w-4" /> },
  { key: "agenda", label: "List", icon: <List className="h-4 w-4" /> },
];

/* ------------------------------------------------------- filters in a URL */

const parseList = (raw: string | null) =>
  raw ? raw.split(",").map(decodeURIComponent).filter(Boolean) : [];

function useUrlFilters(): [CalendarFilterValue, (next: CalendarFilterValue) => void] {
  const [params, setParams] = useSearchParams();

  const value = useMemo<CalendarFilterValue>(
    () => ({
      classes: parseList(params.get("cls")),
      teachers: parseList(params.get("tch")),
      statuses: parseList(params.get("st")) as StatusKey[],
      actionableOnly: params.get("todo") === "1",
      varianceOnly: params.get("len") === "1",
    }),
    [params],
  );

  // In the URL so a filtered schedule survives a refresh and can be sent to
  // someone else. `replace` keeps the back button meaning "previous page".
  const setValue = useCallback(
    (next: CalendarFilterValue) => {
      const p = new URLSearchParams(params);
      const put = (key: string, list: string[]) => {
        if (list.length) p.set(key, list.map(encodeURIComponent).join(","));
        else p.delete(key);
      };
      put("cls", next.classes);
      put("tch", next.teachers);
      put("st", next.statuses);
      if (next.actionableOnly) p.set("todo", "1");
      else p.delete("todo");
      if (next.varianceOnly) p.set("len", "1");
      else p.delete("len");
      setParams(p, { replace: true });
    },
    [params, setParams],
  );

  return [value, setValue];
}

/* ------------------------------------------------------------------- main */

export default function PremiumCalendar({
  events,
  closedDays = NO_CLOSED_DAYS,
  family = false,
  onSelectEvent,
  onAddSession,
  onReschedule,
  onRangeChange,
  isAdmin = false,
  isLoading,
  className,
  initialDate,
  keepInAddress = false,
  showRegisterChip = true,
  legend,
  singleClass = false,
}: PremiumCalendarProps) {
  const isMobile = useIsMobile();
  const level = useMotionLevel();
  const keyId = useId();
  // C3 (R6 Major S1): on a phone, and on a page about one class, the filters fold behind one "Filters (n on)"
  // button beside the view switch (as Students does); the register and lesson-length chips stay in the open, and
  // only when they have something to say. Closed on arrival; the choice is not remembered.
  const foldFilters = isMobile || singleClass;
  const filtersId = useId();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [keyOpen, setKeyOpen] = useState<boolean>(readKeyOpen);
  const toggleKey = () =>
    setKeyOpen((open) => {
      writeKeyOpen(!open);
      return !open;
    });
  const navigate = useNavigate();
  const [addressParams] = useSearchParams();
  const viewRowId = useId();
  // Without keepInAddress, exactly as before: the remembered view and today, held here. With it (the
  // Schedule) the address is the one truth for both: `?view=` (else the remembered view) and `?date=`
  // (else today), so Back, Forward, a reload or the menu's own link to /schedule always show what the
  // address says. A change writes the address (replace) from the address as it is at that moment, so two
  // quick presses of Next both count. GlobalCalendar starts its first read from the same openingState.
  const [opening] = useState(() => openingState(keepInAddress, addressParams));
  const [storedView, storeView] = usePersistedView(opening.view);
  const [localView, setLocalView] = useState<CalendarViewType>(opening.view);
  const [localCursor, setLocalCursor] = useState(opening.cursor);
  const addressView = keepInAddress ? readViewParam(addressParams.get("view")) : null;
  const addressDay = keepInAddress ? readDayParam(addressParams.get("date")) : null;
  const addressCursor = useMemo(() => (addressDay ? dayjs(addressDay) : nowBangkok()), [addressDay]);
  const view: CalendarViewType = keepInAddress ? addressView ?? storedView : localView;
  const cursor = keepInAddress ? addressCursor : localCursor;

  const setView = useCallback(
    (next: CalendarViewType) => {
      storeView(next);
      if (keepInAddress) patchSearch(navigate, { view: next });
      else setLocalView(next);
    },
    [keepInAddress, navigate, storeView],
  );
  const setCursor = useCallback(
    (next: dayjs.Dayjs | ((current: dayjs.Dayjs) => dayjs.Dayjs)) => {
      if (!keepInAddress) {
        setLocalCursor(next);
        return;
      }
      const latestDay = readDayParam(new URLSearchParams(window.location.search).get("date"));
      const value = typeof next === "function" ? next(latestDay ? dayjs(latestDay) : nowBangkok()) : next;
      patchSearch(navigate, { date: value.isSame(nowBangkok(), "day") ? null : value.format("YYYY-MM-DD") });
    },
    [keepInAddress, navigate],
  );
  const focusedDate = useRef<string | null>(null);
  useEffect(() => {
    if (!initialDate || focusedDate.current === initialDate) return;
    focusedDate.current = initialDate;
    const d = dayjs(initialDate);
    if (d.isValid()) setCursor(d);
  }, [initialDate]);
  const [showMiniCalendar, setShowMiniCalendar] = useState(false);
  const [filters, setFilters] = useUrlFilters();
  const [dragging, setDragging] = useState<CalendarEvent | null>(null);

  const range = useVisibleRange(view, cursor, onRangeChange);

  /* -- the events actually on screen ------------------------------------ */

  const inRange = useMemo(
    () => events.filter((e) => e.date >= range.start && e.date <= range.end),
    [events, range.start, range.end],
  );

  // Filter options come from what is visible, so the lists stay short and
  // never offer a class with nothing in this range.
  const { classOptions, teacherOptions, statusOptions } = useMemo(() => {
    const classes = new Map<string, string>();
    const teachers = new Set<string>();
    const statuses = new Set<StatusKey>();
    for (const e of inRange) {
      if (!classes.has(e.class_name)) classes.set(e.class_name, colorKeyFor(e));
      if (e.teacher_name) teachers.add(e.teacher_name);
      statuses.add(getStatusKey(e));
    }
    const order: StatusKey[] = [
      "needsAttention",
      "today",
      "scheduled",
      "held",
      "canceled",
      "holiday",
    ];
    return {
      classOptions: [...classes.entries()]
        .map(([name, colorKey]) => ({ name, colorKey }))
        .sort((a, b) => a.name.localeCompare(b.name)),
      teacherOptions: [...teachers].sort((a, b) => a.localeCompare(b)),
      statusOptions: order.filter((s) => statuses.has(s)),
    };
  }, [inRange]);

  const visible = useMemo(() => {
    return inRange.filter((e) => {
      if (filters.actionableOnly && !isActionable(e)) return false;
      if (filters.varianceOnly && !eventVariance(e)) return false;
      if (filters.classes.length && !filters.classes.includes(e.class_name)) return false;
      if (filters.teachers.length && !filters.teachers.includes(e.teacher_name || "")) return false;
      if (filters.statuses.length && !filters.statuses.includes(getStatusKey(e))) return false;
      return true;
    });
  }, [inRange, filters]);

  const actionableCount = useMemo(() => inRange.filter(isActionable).length, [inRange]);

  // Built across EVERY event, not just the visible range, so a class does not
  // change colour as you page between weeks.
  const colorMap = useMemo(
    () => buildClassColorMap(events.map(colorKeyFor)),
    [events],
  );
  const colorFor = useCallback(
    (key: string): ClassColor => colorMap.get(key) ?? getClassColor(key),
    [colorMap],
  );
  const varianceCount = useMemo(() => inRange.filter((e) => eventVariance(e)).length, [inRange]);

  const days = useMemo(() => {
    if (view === "day") return [cursor];
    const start = cursor.startOf("isoWeek");
    return Array.from({ length: 7 }, (_, i) => start.add(i, "day"));
  }, [view, cursor]);

  const eventDates = useMemo(() => new Set(events.map((e) => e.date)), [events]);

  /* -- navigation -------------------------------------------------------- */

  const go = useCallback(
    (direction: 1 | -1) => setCursor((c) => stepCursor(view, c, direction)),
    [view, setCursor],
  );
  const goToday = useCallback(() => setCursor(nowBangkok()), [setCursor]);

  const openDay = useCallback((dateStr: string) => {
    setCursor(dayjs(dateStr));
    setView("day");
  }, [setCursor, setView]);

  /* -- drag to reschedule ------------------------------------------------ */

  const sensors = useSensors(
    // 6px of travel before a drag begins, so a plain click still selects the
    // session instead of being swallowed by the drag handler.
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor),
  );

  const handleDragStart = (e: DragStartEvent) => {
    setDragging((e.active.data.current as { event?: CalendarEvent })?.event ?? null);
  };

  const handleDragEnd = (e: DragEndEvent) => {
    const event = dragging;
    setDragging(null);
    if (!event || !e.over || !onReschedule) return;

    const overId = String(e.over.id);

    if (overId.startsWith("day:")) {
      const date = overId.slice(4);
      if (date !== event.date) onReschedule({ eventId: event.id, date });
      return;
    }

    if (overId.startsWith("slot:")) {
      const [, date, minutesRaw] = overId.split(":");
      const minutes = Number(minutesRaw);
      const sameDay = date === event.date;
      const sameTime = toMinutes(event.start_time) === minutes;
      if (sameDay && sameTime) return;

      // Keep the session's length; only move where it sits.
      const duration = Math.max(
        30,
        toMinutes(event.end_time || event.start_time) - toMinutes(event.start_time),
      );
      const pad = (n: number) => String(n).padStart(2, "0");
      const fmt = (total: number) => `${pad(Math.floor(total / 60) % 24)}:${pad(total % 60)}:00`;

      onReschedule({
        eventId: event.id,
        date,
        startTime: fmt(minutes),
        endTime: fmt(minutes + duration),
      });
    }
  };

  /* -- render ------------------------------------------------------------ */

  // Admin motion: precise and subtle. A view change cross-fades over the hover duration; nothing on the
  // first paint (AnimatePresence initial={false}) and nothing at motion level "off" (or reduced motion).
  const transition = level === "off" ? { duration: 0 } : { duration: motionDur.hover };
  const closedByDate = useMemo(() => new Map(closedDays.map((d) => [d.date, d])), [closedDays]);
  const closedInView = closedDays.filter((d) => d.date >= range.start && d.date <= range.end);
  const noneInRange = !isLoading && inRange.length === 0;
  const allFiltered = inRange.length > 0 && visible.length === 0;
  const clearFilters = () => setFilters(EMPTY_FILTERS);

  // The filters, once, for every place they are drawn.
  const showVarianceChip = isAdmin || !singleClass;
  const filterProps = {
    classes: classOptions,
    teachers: teacherOptions,
    statuses: statusOptions,
    value: filters,
    onChange: setFilters,
    actionableCount,
    varianceCount,
    colorFor,
    showRegisterChip,
    fixedClass: singleClass,
    showVarianceChip,
  };
  const choicesToFold = foldFilters && filtersHaveContent({ ...filterProps, part: "choices" });
  // "Filters (2 on)": how many kinds of the panel's own filter are on (a class, a teacher, a state). The register
  // and length filters are their chips in the open, pressed, so they are not counted here.
  const filtersOn =
    (filters.classes.length > 0 ? 1 : 0) + (filters.teachers.length > 0 ? 1 : 0) + (filters.statuses.length > 0 ? 1 : 0);

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithin}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setDragging(null)}
    >
      {/* data-calendar-root: the time grid watches this box to fit itself to the room left on the first screen. */}
      <div data-calendar-root="" className={cn("space-y-3", className)}>
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex items-center rounded-hec-md border border-hec-line-strong">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => go(-1)}
                aria-label={`Previous ${view === "day" ? "day" : view === "week" ? "week" : "month"}`}
                className="rounded-r-none"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                onClick={goToday}
                className="rounded-none border-x border-hec-line-strong px-3 text-hec-small font-medium"
              >
                Today
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => go(1)}
                aria-label={`Next ${view === "day" ? "day" : view === "week" ? "week" : "month"}`}
                className="rounded-l-none"
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>

            <div className="relative">
              <button
                type="button"
                onClick={() => setShowMiniCalendar((v) => !v)}
                aria-expanded={showMiniCalendar}
                className={cn(
                  "flex min-h-hec-target items-center gap-1.5 rounded-hec-md px-2 font-display font-medium text-hec-ink transition-colors duration-hec-1 ease-hec hover:bg-hec-sunken focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring",
                  // C5 (R8-ADMIN Major S3): below 1280 px a size smaller, so the dates and the view switch share one
                  // row at 1024 (they were two rows, with the state chips on two more, above the lessons).
                  isMobile ? "text-hec-h2" : "text-hec-h3 xl:text-hec-h2",
                )}
              >
                <PeriodLabel text={cursorLabel(view, cursor, isMobile)} />
                <CalendarDays
                  className="h-4 w-4 shrink-0 text-hec-ink-soft"
                />
              </button>
              {showMiniCalendar && (
                <div className="absolute left-0 top-full z-50 mt-2">
                  <MiniCalendar
                    currentMonth={cursor}
                    selectedDate={cursor.format("YYYY-MM-DD")}
                    eventDates={eventDates}
                    onSelectDate={(dateStr) => {
                      setCursor(dayjs(dateStr));
                      setShowMiniCalendar(false);
                    }}
                    onChangeMonth={setCursor}
                  />
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="View" className="flex items-center gap-1 rounded-hec-md bg-hec-sunken p-1">
            {VIEWS.map(({ key, label, icon }) => (
              <Button
                key={key}
                variant="ghost"
                size="sm"
                onClick={() => setView(key)}
                aria-pressed={view === key}
                // Round 3 (schedule craft): on a phone the word sits under the icon instead of the
                // icon alone, so the view switch can be read, not guessed.
                className={cn(
                  "relative rounded-hec-sm text-hec-ink-soft hover:text-hec-ink",
                  // Below 1280 px each view button is 10 px narrower (C5, S3), so the switch fits beside the dates at
                  // 1024; the words stay (an icon alone means another view on the class page; R8-ADMIN Minor S7).
                  isMobile ? "h-auto min-h-hec-target flex-col gap-0.5 px-2 py-1" : "gap-1.5 px-2 xl:gap-2 xl:px-3",
                  view === key && "bg-hec-raised text-hec-ink shadow-hec-1 hover:bg-hec-raised",
                )}
              >
                {icon}
                <span className={isMobile ? "text-hec-caption leading-tight" : "text-hec-small"}>{label}</span>
                {/* The kit's one moving brass line follows the chosen view (the choice itself is aria-pressed
                    and the raised surface, never the line alone). */}
                <TabIndicator layoutId={`calendar-view-${viewRowId}`} active={view === key} className="inset-x-2 bottom-0.5" />
              </Button>
            ))}
          </div>
          {choicesToFold ? (
            <Button
              variant="outline"
              size="sm"
              aria-expanded={filtersOpen}
              aria-controls={filtersId}
              onClick={() => setFiltersOpen((open) => !open)}
              // Beside the view switch on one row at 390 px (about 330 px together); open or shut is aria-expanded
              // and the raised fill, the panel below says the rest.
              className={cn("min-h-hec-target gap-2", (filtersOn > 0 || filtersOpen) && "border-hec-brass bg-hec-sunken")}
            >
              <SlidersHorizontal aria-hidden="true" className="h-4 w-4" />
              <span className="whitespace-nowrap">{filtersOn > 0 ? `Filters (${filtersOn} on)` : "Filters"}</span>
            </Button>
          ) : null}
          </div>
        </div>

        {foldFilters ? (
          <>
            {/* In the open: only the chips that say something needs doing (registers not marked, a wrong length). */}
            <CalendarFilters {...filterProps} part="alerts" />
            {choicesToFold ? (
              // While shut it takes no room, not even the column's gap.
              <Disclosure id={filtersId} open={filtersOpen} className={cn("-mx-1", !filtersOpen && "!mt-0")}>
                <div className="px-1 py-1">
                  <CalendarFilters {...filterProps} part="choices" />
                </div>
              </Disclosure>
            ) : null}
          </>
        ) : (
          <CalendarFilters {...filterProps} />
        )}

        <div className="flex flex-wrap items-center gap-2 text-hec-caption text-hec-ink-soft" aria-live="polite">
          {/* While the first read is under way there is no count to give (never a believable 0). C4 (R7-ADMIN Minor):
              the cancelled lessons and holidays are named ("9 lessons, 2 cancelled"), as the class page names its own. */}
          {isLoading && inRange.length === 0 ? null : (
            <span className="tabular-nums">{periodCountWords(countLessons(visible))}</span>
          )}
          {visible.length !== inRange.length && (
            <span className="tabular-nums">· {inRange.length} before filtering</span>
          )}
          {legend ? (
            <button
              type="button"
              aria-expanded={keyOpen}
              aria-controls={keyId}
              onClick={toggleKey}
              className="inline-flex min-h-hec-target items-center rounded-hec-sm px-1 font-medium text-hec-brass underline-offset-4 transition-colors duration-hec-hover ease-hec hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring"
            >
              {keyOpen ? "Hide the key" : "Key: what the colours and icons mean"}
            </button>
          ) : null}
          {/* C5 (R8-ADMIN Major S3): one line with the count below 1280 px, where the whole sentence took a line of its
              own above the lessons; its second half from 1280. */}
          {isAdmin && !isMobile && view !== "agenda" && (
            <span className="ml-auto">
              Drag a lesson to move it<span className="hidden xl:inline">; the move is checked before it is saved</span>
            </span>
          )}
        </div>
        {legend ? (
          <Disclosure id={keyId} open={keyOpen}>
            <div className="pb-1">{legend}</div>
          </Disclosure>
        ) : null}

        {/* Body */}
        <div className="rounded-hec-lg border border-hec-line bg-hec-surface p-2 shadow-hec-1 md:p-3">
          {/* Named in words where the view has no room for the name (a phone's month) or is not drawn (an empty week). */}
          {closedInView.length > 0 && ((view === "month" && isMobile) || ((view === "week" || view === "day") && (noneInRange || allFiltered))) ? (
            <ClosedDayList days={closedInView} family={family} />
          ) : null}
          {isLoading && inRange.length === 0 ? (
            // Shaped like the lessons it is waiting for, not a bare line of text.
            <SkeletonRows rows={6} figure={false} label="Loading the lessons" className="p-2" />
          ) : (view === "week" || view === "day") && (noneInRange || allFiltered) ? (
            // An empty time grid said nothing: say which it is, and what to do.
            allFiltered ? (
              <EmptyState
                kind="filtered"
                compact
                title={`No lesson ${PERIOD_WORD[view]} matches the filters`}
                body="There are lessons in this period; the filters above hide every one of them."
                action={
                  hasActiveFilters(filters) ? (
                    <Button variant="outline" onClick={clearFilters}>
                      Clear filters
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <EmptyState
                kind="none"
                compact
                title={`No lessons ${PERIOD_WORD[view]}`}
                body={`Move to another ${view === "day" ? "day" : "week"} with the arrows, or open the month to see what is scheduled.`}
                action={
                  <Button variant="outline" onClick={() => setView("month")}>
                    Open the month
                  </Button>
                }
              />
            )
          ) : (
            // C2 (R5 Minor): the new view appears at once and fades in; it no longer waits for the old one to
            // fade out (no exit, no mode="wait"), as the Admin tabs since C1.
            <AnimatePresence initial={false}>
              <motion.div
                key={view}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={transition}
              >
                {view === "month" && (
                  <MonthView
                    cursor={cursor}
                    events={visible}
                    onSelectEvent={onSelectEvent}
                    onOpenDay={openDay}
                    onAddSession={onAddSession}
                    isAdmin={isAdmin}
                    isMobile={isMobile}
                    colorFor={colorFor}
                    closed={closedByDate}
                    family={family}
                  />
                )}
                {(view === "week" || view === "day") && (
                  <TimeGridView
                    days={days}
                    events={visible}
                    onSelectEvent={onSelectEvent}
                    onOpenDay={openDay}
                    isAdmin={isAdmin}
                    isMobile={isMobile}
                    colorFor={colorFor}
                    // The boxes say a wrong length only where the "wrong length" chip is offered (R7-TEACHER N6), and
                    // on a class's own page keep the time before the teacher.
                    showVariance={showVarianceChip}
                    timeBeforeTeacher={singleClass}
                    closed={closedByDate}
                    family={family}
                  />
                )}
                {view === "agenda" && (
                  <AgendaView
                    events={visible}
                    closedDays={closedDays}
                    family={family}
                    currentMonth={cursor}
                    onSelectEvent={onSelectEvent!}
                    filtered={allFiltered}
                    onClearFilters={hasActiveFilters(filters) ? clearFilters : undefined}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          )}
        </div>
      </div>

      <DragOverlay dropAnimation={null}>
        {dragging && (
          <div
            className={cn(
              "pointer-events-none rounded-hec-md border px-2 py-1 text-[11px] font-semibold shadow-hec-2",
              colorFor(colorKeyFor(dragging)).tint,
              colorFor(colorKeyFor(dragging)).border,
            )}
          >
            {dragging.class_name} · {formatTime(dragging.start_time)}
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
}
