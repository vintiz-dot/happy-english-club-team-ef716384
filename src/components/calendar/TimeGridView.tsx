import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useDraggable, useDroppable } from "@dnd-kit/core";
import { Timer } from "lucide-react";
import { cn } from "@/lib/utils";
import { dayjs, nowBangkok } from "@/lib/date";
import { statusTreatment, type ClassColor } from "@/lib/classColors";
import { describeVariance, formatSignedMinutes } from "@/lib/sessionDuration";
import { eventAccessibleName } from "./lib/eventLabel";
import {
  STATUS_ICON,
  STATUS_META,
  colorKeyFor,
  deriveTimeWindow,
  eventVariance,
  formatTime,
  getStatusKey,
  layoutDay,
  openingMinutes,
  type CalendarEvent,
} from "./lib/calendarStatus";

/**
 * The week and day views, as an actual time axis.
 *
 * What was here before called itself a week view but was seven stacked
 * lists: no time axis, so two classes at 17:30 looked identical to one at
 * 16:15 and one at 19:30, and a genuine clash was invisible. On a timetable
 * that repeats every week, the shape of the week IS the information.
 *
 * The axis is derived from the data (see deriveTimeWindow), so for a school
 * teaching 16:00-21:00 this is ten rows of signal rather than forty-eight
 * rows that are mostly empty.
 */
const SLOT_MIN = 30;
const SLOT_H = 32;
const PX_PER_MIN = SLOT_H / SLOT_MIN;
const GUTTER = "3.5rem";
/** The grid box is never shorter than this (px): the day row and about six half-hours. */
const MIN_BOX = 288;

/** The `FOCUS` ring of docs/DESIGN_SYSTEM.md s.15. */
const FOCUS =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring";

/* ------------------------------------------------------------------ block */

type ColorFor = (key: string) => ClassColor;

function EventBlock({
  positioned,
  onSelect,
  draggable,
  colorFor,
}: {
  positioned: ReturnType<typeof layoutDay>[number];
  onSelect?: (event: CalendarEvent) => void;
  draggable?: boolean;
  colorFor: ColorFor;
}) {
  const { event, top, height, leftPct, widthPct } = positioned;
  const statusKey = getStatusKey(event);
  const meta = STATUS_META[statusKey];
  const color = colorFor(colorKeyFor(event));
  const treatment = statusTreatment(statusKey);
  const variance = eventVariance(event);
  // A lesson that is over keeps full-contrast text on a quiet sunken box (never faded), and its state's
  // icon sits beside the name with the Schedule key's own icon; the word is in the accessible name.
  const past = treatment.past;
  const StateIcon = past || treatment.showWarning ? STATUS_ICON[statusKey] : null;
  const stateIconTone =
    statusKey === "canceled" ? "text-hec-danger" : statusKey === "needsAttention" ? "text-hec-warn" : "text-hec-ink-soft";

  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: event.id,
    disabled: !draggable,
    data: { event },
  });

  // Round 3 (ruling M3): nothing is clipped mid-word. The block is laid out to
  // fit its box, measured after render and before paint: every line first;
  // if the text is taller than the box, the time line goes (the block's place
  // on the axis says it, and it stays in the accessible name and on opening);
  // then the teacher's line; and if the class name alone is still taller than
  // a short lesson's box, the box grows to the name (drawn above its
  // neighbours) instead of cutting it. Names wrap at word boundaries.
  //   fit 2 = name, time, teacher; 1 = name, teacher; 0 = name only.
  const [fit, setFit] = useState<0 | 1 | 2>(2);
  const [grown, setGrown] = useState(false);
  // C4 (final-entry defect): a box narrower than one word of the name ("Starters" in a lesson that shares its
  // slot) no longer breaks the word letter by letter ("Star / ters"). Names wrap only between words; when a word
  // is wider than the box, the name is shown one word per line and only a word that is still too wide ends in
  // "…". The whole name stays in the hover title, the accessible name and the lesson sheet.
  const [narrow, setNarrow] = useState(false);
  const nameRef = useRef<HTMLDivElement | null>(null);
  const boxRef = useRef<HTMLButtonElement | null>(null);
  const lastWidth = useRef<number | null>(null);

  // A new lesson, a new box height, or a new name starts the fitting again.
  useLayoutEffect(() => {
    setFit(2);
    setGrown(false);
    setNarrow(false);
  }, [height, event.class_name, event.teacher_name, event.start_time, event.end_time]);

  useLayoutEffect(() => {
    const name = nameRef.current;
    if (!narrow && name && name.scrollWidth > name.clientWidth + 1) {
      setNarrow(true);
      return;
    }
    const el = boxRef.current;
    if (!el || grown) return;
    if (el.scrollHeight <= el.clientHeight + 1) return;
    if (fit === 2) setFit(1);
    else if (fit === 1) setFit(0);
    else setGrown(true);
  });

  // Only a change of WIDTH starts again (a grown box changes only its height,
  // so this cannot loop).
  useEffect(() => {
    const el = boxRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const w = Math.round(entries[0]?.contentRect.width ?? 0);
      if (lastWidth.current !== null && lastWidth.current !== w) {
        setFit(2);
        setGrown(false);
        setNarrow(false);
      }
      lastWidth.current = w;
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const showMeta = fit === 2;
  const showTeacher = fit >= 1;

  // What the block shows, line by line; the name starts with exactly that,
  // then adds what does not fit (times, teacher), the status and any note.
  // The Schedule fills enrolled_count with the lesson's attendance marks, so the number says so ("· 2 marked", as the
  // list view writes it; C2 R5 Minor: "· 2" was an unlabelled number).
  const metaText = `${formatTime(event.start_time)}–${formatTime(event.end_time)}${variance ? ` (${formatSignedMinutes(variance.deltaMinutes)})` : ""}${event.enrolled_count ? ` · ${event.enrolled_count} marked` : ""}`;
  const teacherShown = showTeacher && !!event.teacher_name;
  const label = eventAccessibleName(
    [event.class_name, showMeta && metaText, teacherShown && event.teacher_name],
    [
      !showMeta && `${formatTime(event.start_time)} to ${formatTime(event.end_time)}`,
      !teacherShown && event.teacher_name,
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
      aria-label={label}
      // The whole label (which ends with any variance) is also the hover title: the name is never replaced.
      title={label}
      style={{
        top,
        height: grown ? undefined : height,
        minHeight: grown ? height : undefined,
        left: `calc(${leftPct}% + 2px)`,
        width: `calc(${widthPct}% - 4px)`,
      }}
      className={cn(
        "absolute rounded-hec-sm border py-1 pl-2 pr-1 text-left",
        grown ? "z-10 shadow-hec-1" : "overflow-hidden",
        "transition-shadow duration-hec-hover ease-hec hover:shadow-hec-2",
        FOCUS,
        past ? past.fill : color.tint,
        past ? past.border : color.border,
        treatment.wrapper,
        draggable && "cursor-grab active:cursor-grabbing",
        isDragging && "opacity-40",
      )}
    >
      <span
        aria-hidden
        className={cn("absolute inset-y-0 left-0 w-[3px] rounded-l-hec-sm", color.rail)}
      />
      {/* In a narrow box the state icons wrap under the name, so the name keeps the box's whole width. */}
      <div className={cn("flex items-start gap-1", narrow && "flex-wrap")}>
        <div
          ref={nameRef}
          className={cn(
            "min-w-0 flex-1 [hyphens:none] text-hec-caption font-semibold leading-tight",
            narrow ? "basis-full overflow-hidden" : "whitespace-normal break-normal",
            past ? past.text : color.text,
            treatment.label,
          )}
        >
          {narrow
            ? event.class_name.split(/\s+/).filter(Boolean).map((word, i) => (
                <span key={i} className="block truncate">
                  {word}
                </span>
              ))
            : event.class_name}
        </div>
        {StateIcon ? <StateIcon className={cn("h-3.5 w-3.5 shrink-0", stateIconTone)} aria-hidden /> : null}
        {/* A wrong length is the Schedule's "wrong length" filter's own timer, not the warning triangle,
            which is the register's. */}
        {variance && <Timer className="h-3.5 w-3.5 shrink-0 text-hec-warn" aria-hidden />}
      </div>
      {/* A space between the lines, so their text does not run together
          ("...Nguyên17:30") for WCAG 2.5.3. White space between blocks is not drawn. */}
      {" "}
      {showMeta && (
        <div
          className={cn(
            // C3 (R6 Minor): the line wraps between its parts instead of cutting "· 2 marked" to "· 2 …" in a
            // narrow box; each part stays whole. If the wrapped line no longer fits the box, the fitting above
            // drops it (it is still in the accessible name), as for any line.
            "whitespace-normal text-hec-caption leading-tight tabular-nums",
            variance
              ? "font-medium text-hec-warn"
              : "text-hec-ink-soft",
          )}
        >
          {/* Rendered as before (one string here moved the dash by a sub-pixel); metaText is the same text. */}
          <span className="whitespace-nowrap">
            {formatTime(event.start_time)}–{formatTime(event.end_time)}
          </span>
          {variance ? (
            <>
              {" "}
              <span className="whitespace-nowrap">{`(${formatSignedMinutes(variance.deltaMinutes)})`}</span>
            </>
          ) : (
            ""
          )}
          {event.enrolled_count ? (
            <>
              {" "}
              <span className="whitespace-nowrap">{`· ${event.enrolled_count} marked`}</span>
            </>
          ) : (
            ""
          )}
        </div>
      )}
      {" "}
      {showTeacher && event.teacher_name && (
        <div className="whitespace-normal break-words [hyphens:none] text-hec-caption leading-tight text-hec-ink-soft">{event.teacher_name}</div>
      )}
    </button>
  );
}

/* ------------------------------------------------------------- drop slots */

function DropSlot({ dateStr, minutes }: { dateStr: string; minutes: number }) {
  const { setNodeRef, isOver } = useDroppable({
    id: `slot:${dateStr}:${minutes}`,
    data: { date: dateStr, minutes },
  });
  return (
    <div
      ref={setNodeRef}
      style={{ height: SLOT_H }}
      className={
        cn("transition-colors duration-hec-1 ease-hec", isOver && "bg-hec-sunken ring-1 ring-inset ring-hec-brass")
      }
    />
  );
}

/* --------------------------------------------------------------- the grid */

interface TimeGridViewProps {
  days: dayjs.Dayjs[];
  events: CalendarEvent[];
  onSelectEvent?: (event: CalendarEvent) => void;
  onOpenDay?: (dateStr: string) => void;
  isAdmin?: boolean;
  isMobile?: boolean;
  colorFor: ColorFor;
}

export default function TimeGridView({
  days,
  events,
  onSelectEvent,
  onOpenDay,
  isAdmin,
  isMobile,
  colorFor,
}: TimeGridViewProps) {
  const { startMin, endMin } = useMemo(() => deriveTimeWindow(events), [events]);
  const bodyHeight = (endMin - startMin) * PX_PER_MIN;
  const scrollRef = useRef<HTMLDivElement>(null);

  // Re-render the "now" line each minute rather than animating anything.
  const [now, setNow] = useState(() => nowBangkok());
  useEffect(() => {
    const id = setInterval(() => setNow(nowBangkok()), 60_000);
    return () => clearInterval(id);
  }, []);

  const byDate = useMemo(() => {
    const map: Record<string, CalendarEvent[]> = {};
    for (const event of events) (map[event.date] ||= []).push(event);
    return map;
  }, [events]);

  const slotStarts = useMemo(() => {
    const out: number[] = [];
    for (let m = startMin; m < endMin; m += SLOT_MIN) out.push(m);
    return out;
  }, [startMin, endMin]);

  const hourStarts = useMemo(
    () => slotStarts.filter((m) => m % 60 === 0),
    [slotStarts],
  );

  const nowMinutes = now.hour() * 60 + now.minute();
  const nowVisible = nowMinutes >= startMin && nowMinutes <= endMin;
  const nowTop = (nowMinutes - startMin) * PX_PER_MIN;

  const colMinWidth = isMobile ? 112 : 0;

  // Where the grid opens (Aurelia C1, R1 teacher m6, R2 schedule): the time axis runs from the earliest
  // lesson of the whole week, so a Saturday-morning class put the grid's top hours before the evening
  // lessons people come for, below the fold. The grid is its own scroll box (the day row stays on top,
  // the hours on the left) and opens 30 minutes above today's first lesson when today is shown and has
  // one, else the next day's that has one (C3), else above the first lesson shown; a phone also opens at
  // that day's column. Once per period shown
  // (week or day) and size: a refetch, a filter or the minute tick never moves it, and the person's own
  // scrolling is never fought. An instant jump, not an animation.
  const firstDayKey = days[0]?.format("YYYY-MM-DD");
  const todayIndex = days.findIndex((day) => day.isSame(now, "day"));
  const todayKey = todayIndex >= 0 ? days[todayIndex].format("YYYY-MM-DD") : undefined;
  const anchorKey = `${firstDayKey}:${days.length}:${isMobile ? "phone" : "wide"}`;
  const anchoredFor = useRef<string | null>(null);

  // The box is as tall as the room left on the first screen below its top (C3, R6 Major S1). It used to be
  // `max(26rem, 70vh)`: when the whole time window fitted that box, nothing scrolled, the opening above had
  // nothing to move, and today's 17:30 lessons sat at y 882 of a 900 px screen under the empty 13:00 rows.
  // Sized to the room left, the box scrolls inside itself and the opening puts today's first lesson right
  // under the day row, on the first screen. Never below MIN_BOX (a day row and about six half-hours) nor above
  // the old cap; measured from the document's top, so a scrolled page measures the same. A grid whose day row
  // is not on the first screen at all keeps the old box (there is no first screen to fit, and a short box only
  // costs the person who scrolls to it). Set before the opening below runs (same commit, declared first);
  // again when what sits above it changes height (the calendar's Filters, its key, a chip that appears: a
  // ResizeObserver on the calendar, `data-calendar-root`), and when the window's width, or its height by more
  // than a phone's address bar, changes. A style on the element: no re-render, and nothing animates.
  const lastFit = useRef<{ w: number; h: number } | null>(null);
  useLayoutEffect(() => {
    const fit = (force: boolean) => {
      const el = scrollRef.current;
      if (!el || typeof window === "undefined") return;
      const w = window.innerWidth;
      const h = window.innerHeight;
      const last = lastFit.current;
      if (!force && last && last.w === w && Math.abs(last.h - h) < 120) return;
      lastFit.current = { w, h };
      const docTop = el.getBoundingClientRect().top + window.scrollY;
      const cap = Math.round(Math.max(416, h * 0.7));
      const onFirstScreen = docTop < h - 120;
      const room = Math.round(h - docTop - 16);
      const next = `${onFirstScreen ? Math.max(MIN_BOX, Math.min(room, cap)) : cap}px`;
      if (el.style.maxHeight !== next) el.style.maxHeight = next;
    };
    fit(true);
    const onResize = () => fit(false);
    window.addEventListener("resize", onResize);
    // What sits above the grid inside the calendar (Filters, the key, the alert chips) moves it down or up. The
    // fit reads only the grid's top, which its own height does not change, so this settles at once.
    // Fitted in the next frame, outside the observer's callback, so a change of the grid's own height never makes
    // the observer report a loop.
    let frame = 0;
    const root = scrollRef.current?.closest("[data-calendar-root]");
    const ro =
      root && typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(() => fit(true));
          })
        : null;
    if (root && ro) ro.observe(root);
    return () => {
      window.removeEventListener("resize", onResize);
      ro?.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el || anchoredFor.current === anchorKey) return;
    const first = openingMinutes(events, todayKey);
    // Nothing on screen yet: wait for the lessons rather than settle on the empty top.
    if (first === null) return;
    anchoredFor.current = anchorKey;
    el.scrollTop = Math.max(0, (first - 30 - startMin) * PX_PER_MIN);
    // A phone opens at today's column, or at the next day with a lesson when today has none (the same day
    // `openingMinutes` took its time from).
    let openIndex = todayIndex;
    if (todayIndex >= 0) {
      for (let i = todayIndex; i < days.length; i++) {
        if (events.some((e) => e.date === days[i].format("YYYY-MM-DD"))) {
          openIndex = i;
          break;
        }
      }
    }
    if (isMobile && openIndex > 0) el.scrollLeft = openIndex * colMinWidth;
  }, [anchorKey, events, todayKey, startMin, isMobile, todayIndex, colMinWidth, days]);

  return (
    <div
      ref={scrollRef}
      // The grid scrolls inside its own box (both ways on a phone); the box is never taller than most of
      // the screen, so the page around it still scrolls past it. The class is the first paint's height; the
      // room left on the screen replaces it before the first paint (above).
      className="max-h-[max(26rem,70vh)] overflow-auto"
    >
      <div style={{ minWidth: isMobile ? days.length * colMinWidth + 56 : undefined }}>
        {/* Day headers: they stay on top while the hours scroll under them. */}
        <div
          className="sticky top-0 z-40 grid border-b border-hec-line bg-hec-surface"
          style={{ gridTemplateColumns: `${GUTTER} repeat(${days.length}, minmax(0, 1fr))` }}
        >
          {/* Round 3 (review finding 5): the corner stays with the sticky hour gutter on a phone. */}
          <div className={cn(isMobile && "sticky left-0 z-30 bg-hec-surface")} />
          {days.map((day) => {
            const isToday = day.isSame(now, "day");
            const count = (byDate[day.format("YYYY-MM-DD")] || []).length;
            // C3 (R6 Minor): the count is worded, on screen and in the button's name ("Mon 30 2" before).
            const countWords = count === 0 ? "No lessons" : count === 1 ? "1 lesson" : `${count} lessons`;
            return (
              <button
                key={day.format("YYYY-MM-DD")}
                type="button"
                onClick={() => onOpenDay?.(day.format("YYYY-MM-DD"))}
                aria-label={`${day.format("dddd D MMMM")}${isToday ? ", today" : ""}: ${countWords.toLowerCase()}. Open the day`}
                className={cn(
                  "flex min-h-hec-target min-w-0 flex-col items-center gap-1 rounded-hec-sm py-2 transition-colors duration-hec-1 ease-hec hover:bg-hec-sunken/60",
                  "focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-hec-ring",
                )}
              >
                <span className="text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft">
                  {day.format("ddd")}
                </span>
                <span
                  className={cn(
                    "flex h-8 min-w-8 items-center justify-center rounded-full px-2 text-hec-small font-semibold tabular-nums",
                    isToday
                      ? "bg-hec-action text-hec-on-action"
                      : "text-hec-ink",
                  )}
                >
                  {day.format("D")}
                </span>
                {/* Wraps under the number in a narrow column (a week at 768 px), never cut. */}
                <span className="px-1 text-center text-hec-caption leading-tight tabular-nums text-hec-ink-faint">{countWords}</span>
              </button>
            );
          })}
        </div>

        {/* Time body */}
        <div
          className="relative grid"
          style={{ gridTemplateColumns: `${GUTTER} repeat(${days.length}, minmax(0, 1fr))` }}
        >
          {/* Hour gutter */}
          {/* Sticky on a phone, so the times stay while the days scroll sideways (review finding 5). */}
          <div
            className={cn(isMobile ? "sticky left-0 z-30 bg-hec-surface" : "relative")}
            style={{ height: bodyHeight }}
          >
            {hourStarts.map((m) => (
              <div
                key={m}
                style={{ top: (m - startMin) * PX_PER_MIN }}
                className="absolute right-2 -translate-y-1/2 text-hec-caption tabular-nums text-hec-ink-faint"
              >
                {String(Math.floor(m / 60)).padStart(2, "0")}:00
              </div>
            ))}
          </div>

          {days.map((day) => {
            const dateStr = day.format("YYYY-MM-DD");
            const dayEvents = byDate[dateStr] || [];
            const positioned = layoutDay(dayEvents, startMin, PX_PER_MIN);
            const isToday = day.isSame(now, "day");

            return (
              <div
                key={dateStr}
                className={
                  cn("relative border-l border-hec-line", isToday && "bg-hec-sunken/40")}
                style={{ height: bodyHeight, minWidth: colMinWidth || undefined }}
              >
                {/* Hour rules */}
                {slotStarts.map((m) => (
                  <div
                    key={m}
                    style={{ top: (m - startMin) * PX_PER_MIN }}
                    className={cn(
                      "pointer-events-none absolute inset-x-0 border-t",
                      m % 60 === 0
                        ? "border-hec-line"
                        : "border-hec-line/50",
                    )}
                  />
                ))}

                {/* Drop targets, 30 minutes each */}
                {isAdmin && (
                  <div className="absolute inset-0">
                    {slotStarts.map((m) => (
                      <DropSlot key={m} dateStr={dateStr} minutes={m} />
                    ))}
                  </div>
                )}

                {positioned.map((p) => (
                  <EventBlock
                    key={p.event.id}
                    positioned={p}
                    onSelect={onSelectEvent}
                    draggable={isAdmin}
                    colorFor={colorFor}
                  />
                ))}

                {isToday && nowVisible && (
                  <div
                    className="pointer-events-none absolute inset-x-0 z-20"
                    style={{ top: nowTop }}
                    aria-hidden
                  >
                    <div className="relative border-t-2 border-hec-brass">
                      <span className="absolute -left-1 -top-[5px] h-2 w-2 rounded-full bg-hec-brass" />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
