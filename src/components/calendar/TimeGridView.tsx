import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useDraggable, useDroppable } from "@dnd-kit/core";
import { ArrowDown, ArrowUp, Timer } from "lucide-react";
import { useMotionLevel } from "@/components/fx/motion";
import { cn } from "@/lib/utils";
import { closedName, closedWord, type ClosedDay } from "@/lib/closedDays";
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
  toMinutes,
  type CalendarEvent,
} from "./lib/calendarStatus";
import { countLessons, dayCountParts, dayCountWords } from "./lib/lessonCount";
import {
  BOX_PADDING,
  CUE_LINE,
  MIN_BOX,
  USEFUL_HOURS,
  belowCueCancelled,
  belowCueChoice,
  belowCueLabel,
  belowWindowCue,
  classNumbers,
  cueLineNeeded,
  daysInView,
  endsAbove,
  gridBoxHeight,
  growNumbers,
  hourLabelTop,
  keyChangeScroll,
  openingPlan,
  phoneKeyEntries,
  rowFits,
  tightGlyph,
  windowBoxHeight,
  type BoxMode,
} from "./lib/gridLayout";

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
/** How long a phone's sideways scroll must have stopped before the key follows the days in view (ms; C11, S22). */
const KEY_SETTLE_MS = 160;
/** No class numbered yet (a new period, before its boxes are measured). */
const NO_NUMBERS: ReadonlyMap<string, number> = new Map();
const PX_PER_MIN = SLOT_H / SLOT_MIN;
const GUTTER = "3.5rem";
// The box's floor (MIN_BOX) and its height rule (gridBoxHeight) are in ./lib/gridLayout (C8, R11-ADMIN Major S15).

/**
 * The height of the shell's bar that stays on screen when the page scrolls: Layout's --hec-sticky-top on the root (R10-
 * ADMIN N8). Layout sets it after its first paint; before that, the same measure Layout makes (the tallest header marked
 * `data-hec-sticky-top` that is displayed).
 */
function stickyTopPx(): number {
  if (typeof document === "undefined") return 0;
  const set = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--hec-sticky-top"));
  if (Number.isFinite(set)) return set;
  let top = 0;
  document.querySelectorAll<HTMLElement>("[data-hec-sticky-top]").forEach((el) => {
    if (el.offsetParent === null && getComputedStyle(el).position !== "fixed") return;
    top = Math.max(top, Math.round(el.getBoundingClientRect().height));
  });
  return top;
}

/** The `FOCUS` ring of docs/DESIGN_SYSTEM.md s.15. */
const FOCUS =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring";

/* ------------------------------------------------------------------ block */

type ColorFor = (key: string) => ClassColor;

/**
 * True when any line of an element's text runs past its right edge (C6, R9-ADMIN Minor S3b). Measured on the text
 * itself (a Range's rectangles, to the fraction of a pixel), not with `scrollWidth`, which rounds and was given a pixel
 * of tolerance: a name 2 px too wide and one that fits were told apart only by luck. Where a Range cannot be made, the
 * old test.
 */
function textOverflows(el: HTMLElement): boolean {
  if (typeof document === "undefined" || typeof document.createRange !== "function") {
    return el.scrollWidth > el.clientWidth + 1;
  }
  const right = el.getBoundingClientRect().right;
  const range = document.createRange();
  range.selectNodeContents(el);
  const rects = range.getClientRects();
  for (let i = 0; i < rects.length; i++) if (rects[i].right > right + 0.5) return true;
  return false;
}

/** The right edge of an element's content box (its border box less its right border and padding), in px. */
function contentRight(el: HTMLElement): number {
  const style = window.getComputedStyle(el);
  return el.getBoundingClientRect().right - (parseFloat(style.borderRightWidth) || 0) - (parseFloat(style.paddingRight) || 0);
}

/**
 * The number a lesson box too small for its class's name shows instead (C4, R7-ADMIN Major S2). The same class
 * keeps the same number for the whole period at every width (C5, R8-ADMIN Minor S8), and the key above the grid says
 * each number's full name, so the name is still readable on the grid itself, never cut and never only in a hover
 * title. Decorative for a screen reader: the box's accessible name says the class's full name. At the tightest step
 * (`tight`) it packs a two-digit number into the narrowest lane (C5, S5: "12" was clipped to "1").
 */
function ClassMarker({ n, tight = false }: { n: number | null; tight?: boolean }) {
  return (
    <span
      aria-hidden
      // C10: read by the preview's own check that every number in view is named in the key on screen (S19).
      data-class-marker=""
      className={cn(
        "inline-flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-hec-ink text-[0.6875rem] font-semibold leading-none tabular-nums text-hec-paper",
        tight ? "px-0.5 tracking-tighter" : "px-1",
      )}
    >
      {n ?? "·"}
    </span>
  );
}

/**
 * How much of its lesson a box shows, worked out before the first paint (C4, R7-ADMIN Major S2):
 *   0  the name, the times line and the teacher
 *   1  the name and the teacher (the box's place on the hour axis says the time); on a class's own page, where the
 *      class is known, the name and the times line instead (R7-TEACHER N6: the time is what a teacher came for)
 *   2  the name alone
 *   3  the key's marker and the start time: the name is in the key above the grid
 *   4  the marker alone, packed tight (the narrowest lane of a crowded day at 1024 px)
 * The state is shown at every step: its icons in the box's top-right corner beside the name (C5, R8-ADMIN Major S3:
 * the name gets the box's whole width under them), beside the marker at step 3, and at step 4 the one most urgent
 * glyph (cancelled, then wrong length, then the state's own; R8-ADMIN Minor S5), the rest in the accessible name.
 * A box is always exactly as tall as its lesson: it never grows past the lesson's end (a 30-minute lesson was drawn as
 * three and a half hours), and a name is never cut or broken inside a word (no "Start…"): a name that does not fit
 * whole goes to the key instead. Its content sits at the top of the box, where the lesson starts (R8-ADMIN Minor S4).
 * C6 (R9-ADMIN Minor S3b): before a name goes to the key, the box tries it once more `compact`: the narrow steps' side
 * padding and slightly tighter letters, about 7 px more for a word ("(Mon/Wed)" needed about 64 px and was given 62,
 * so every box of a week at 1024 was a number). The name's width is measured on its text, not rounded.
 * C6 (R9-ADMIN Minor S10): at step 3 every part of the row (the marker, the start time, the icons) is measured against
 * the box's content edge, with no tolerance; a start time that does not fit goes to step 4 (it was clipped to "17:3").
 */
type Fit = 0 | 1 | 2 | 3 | 4;

function EventBlock({
  positioned,
  onSelect,
  draggable,
  colorFor,
  marker,
  onShort,
  showVariance,
  timeBeforeTeacher,
  fontTick,
}: {
  positioned: ReturnType<typeof layoutDay>[number];
  onSelect?: (event: CalendarEvent) => void;
  draggable?: boolean;
  colorFor: ColorFor;
  /** This lesson's class's number for the period (the key above the grid lists it while the box shows it). */
  marker: number | null;
  /** Tells the grid whether this box shows its marker instead of the name, so the key lists the class. */
  onShort: (eventId: string, short: boolean) => void;
  /** Whether a wrong length is said on the box (false where the calendar offers no "wrong length" chip). */
  showVariance: boolean;
  /** A class's own page: the times line is kept before the teacher's name. */
  timeBeforeTeacher: boolean;
  /** Goes up when a font finishes loading (one listener for the grid): every box measures again. */
  fontTick: number;
}) {
  const { event, top, height, leftPct, widthPct } = positioned;
  const statusKey = getStatusKey(event);
  const meta = STATUS_META[statusKey];
  const color = colorFor(colorKeyFor(event));
  const treatment = statusTreatment(statusKey);
  // R7-TEACHER N6: where the calendar hides the "wrong length" chip (a teacher on a class's page), the box does not
  // say it either: no timer, no amber time, no "(+15 min)".
  const variance = showVariance ? eventVariance(event) : null;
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

  const nameRef = useRef<HTMLDivElement | null>(null);
  const rowRef = useRef<HTMLDivElement | null>(null);
  const boxRef = useRef<HTMLButtonElement | null>(null);
  const lastWidth = useRef<number | null>(null);
  // A new width (a resized window, the Filters opening, a scrollbar) starts the fitting again.
  const [widthTick, setWidthTick] = useState(0);
  // Everything that changes what fits. The fit is kept with the signature it was measured for, so a change starts
  // again from step 0 in the same render (never a stale step measured for other text or another size).
  const signature = [
    height,
    widthTick,
    event.class_name,
    event.teacher_name ?? "",
    event.start_time,
    event.end_time,
    event.enrolled_count ?? 0,
    statusKey,
    variance ? variance.deltaMinutes : "",
    timeBeforeTeacher ? "t" : "",
    // C6: the marker's number (a refetch can make it "10"), which step 3 and 4 must fit. C11 (S23): its WIDTH, the
    // number of digits: a box measured with "·" before its class was numbered (growNumbers numbers the classes whose
    // boxes are short, after they are measured) measures the same with "1", so it is not fitted twice.
    marker === null ? 1 : String(marker).length,
    // C7: a font finished loading (a word's width changes with no change to the box).
    fontTick,
  ].join("|");
  const [fitState, setFitState] = useState<{ signature: string; fit: Fit; compact: boolean }>({
    signature,
    fit: 0,
    compact: false,
  });
  const fresh = fitState.signature === signature;
  const fit: Fit = fresh ? fitState.fit : 0;
  const compact = fresh ? fitState.compact : false;

  // Measured after render and before paint, one step at a time: the box's content against the box. A word of the
  // name wider than the box is tried once compact (C6), then goes to the marker (it could only be shown cut or broken
  // inside the word). Each new step is measured again in the next render (so a marker wider than its lane steps on
  // to 4); a step measured and found to fit is not measured again until something that changes the fit does (C6,
  // R9-ADMIN Performance: it measured on every render of the grid, a scroll's cue included).
  const measuredFor = useRef("");
  useLayoutEffect(() => {
    const el = boxRef.current;
    const key = `${signature}#${fit}#${compact ? 1 : 0}`;
    if (!el || fit === 4 || measuredFor.current === key) return;
    measuredFor.current = key;
    if (fit <= 2) {
      const name = nameRef.current;
      if (name && textOverflows(name)) {
        setFitState(compact ? { signature, fit: 3, compact } : { signature, fit, compact: true });
        return;
      }
    }
    if (fit === 3) {
      // C6 (S10): the row's parts against the box's content edge, exactly; a start time past it goes to step 4.
      const row = rowRef.current;
      if (row && !rowFits(Array.from(row.children, (part) => part.getBoundingClientRect().right), contentRight(el))) {
        setFitState({ signature, fit: 4, compact });
        return;
      }
    }
    if (el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1) {
      setFitState({ signature, fit: (fit + 1) as Fit, compact });
    }
  });

  // Measured again from step 0 when the box's width changes (to a twentieth of a pixel: the fit is measured to less
  // than a pixel). A font finishing loading is the grid's one listener (fontTick, in the signature above; C7, R10-ADMIN
  // Performance: each box added its own).
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const again = () => setWidthTick((t) => t + 1);
    const ro =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver((entries) => {
            const w = entries[0]?.contentRect.width ?? 0;
            if (lastWidth.current !== null && Math.abs(lastWidth.current - w) > 0.05) again();
            lastWidth.current = w;
          });
    ro?.observe(el);
    return () => {
      ro?.disconnect();
    };
  }, []);

  const short = fit >= 3;
  const tight = fit === 4;
  const showMeta = fit === 0 || (timeBeforeTeacher && fit === 1);
  const showTeacher = fit === 0 || (!timeBeforeTeacher && fit === 1);

  // The key lists this lesson's class while its box shows the marker (and stops when the box is gone).
  useLayoutEffect(() => {
    onShort(event.id, short);
    return () => onShort(event.id, false);
  }, [event.id, short, onShort]);

  // What the block shows, line by line; the name starts with exactly that,
  // then adds what does not fit (times, teacher), the status and any note.
  // The Schedule fills enrolled_count with the lesson's attendance marks, so the number says so ("2 marked", as the
  // list view writes it; C2 R5 Minor: "· 2" was an unlabelled number).
  const start = formatTime(event.start_time);
  const end = formatTime(event.end_time);
  const metaText = `${start}–${end}${variance ? ` (${formatSignedMinutes(variance.deltaMinutes)})` : ""}${event.enrolled_count ? ` · ${event.enrolled_count} marked` : ""}`;
  const marked = event.enrolled_count ? `${event.enrolled_count} marked` : null;
  const teacherShown = showTeacher && !!event.teacher_name;
  const label = short
    ? // A box with the marker starts with what it shows, its number and start time ("1, 17:30", so "click 1" works for
      // a voice user, WCAG 2.5.3), then the full name and what the box leaves out.
      eventAccessibleName(
        [marker !== null && String(marker), fit === 3 && start],
        [
          event.class_name,
          fit === 3 ? `until ${end}` : `${start} to ${end}`,
          event.teacher_name,
          meta.label,
          variance ? describeVariance(variance) : null,
          marked,
        ],
      )
    : eventAccessibleName(
        [event.class_name, showMeta && metaText, teacherShown && event.teacher_name],
        [
          !showMeta && `${start} to ${end}`,
          !teacherShown && event.teacher_name,
          meta.label,
          variance ? describeVariance(variance) : null,
          !showMeta && marked,
        ],
      );

  const iconSize = tight ? "h-3 w-3" : "h-3.5 w-3.5";
  const stateIcon = StateIcon ? <StateIcon className={cn(iconSize, "shrink-0", stateIconTone)} aria-hidden /> : null;
  // A wrong length is the Schedule's "wrong length" filter's own timer, not the warning triangle, which is the
  // register's.
  const lengthIcon = variance ? <Timer className={cn(iconSize, "shrink-0 text-hec-warn")} aria-hidden /> : null;
  const glyph = tightGlyph({ cancelled: statusKey === "canceled", wrongLength: !!variance, hasStateIcon: !!StateIcon });
  const stateIcons = tight ? (
    glyph === "length" ? lengthIcon : glyph ? stateIcon : null
  ) : (
    <>
      {stateIcon}
      {lengthIcon}
    </>
  );
  const hasIcons = !!stateIcon || !!lengthIcon;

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
      data-event-id={event.id}
      aria-label={label}
      // The whole label (which ends with any variance) is also the hover title: the name is never replaced.
      title={label}
      // Exactly the lesson's height: the box ends where the lesson ends.
      style={{
        top,
        height,
        left: `calc(${leftPct}% + 2px)`,
        width: `calc(${widthPct}% - 4px)`,
      }}
      className={cn(
        // The box never shows part of a name: what it shows has been measured to fit, so this only keeps the
        // frame before that measure (never painted) inside the box. A column from the top (S4): a button centres
        // its content, so a number in a tall box read as a later start.
        "absolute flex flex-col items-stretch justify-start overflow-hidden rounded-hec-sm border text-left",
        BOX_PADDING[short ? (tight ? "tight" : "short") : compact ? "compact" : "full"].className,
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
      {short ? (
        // The marker, the start time (struck through when cancelled, as the name would be) and the state icons;
        // they wrap under each other in a narrow lane.
        <div ref={rowRef} className={cn("flex flex-wrap items-center", tight ? "gap-px" : "gap-x-1 gap-y-0.5")}>
          <ClassMarker n={marker} tight={tight} />
          {fit === 3 ? (
            <span
              className={cn(
                "whitespace-nowrap text-hec-caption leading-tight tabular-nums",
                variance ? "font-medium text-hec-warn" : past ? past.text : "text-hec-ink-soft",
                treatment.label,
              )}
            >
              {start}
            </span>
          ) : null}
          {stateIcons}
        </div>
      ) : (
        <>
          <div
            ref={nameRef}
            className={cn(
              // Wraps only between words (break-normal): a word wider than the box is measured above and sends
              // the name to the key, never broken or cut. Balanced (C7, R10-ADMIN Minor S14), so a wrapped name never
              // leaves one word alone on its last line; the fitting above measures the balanced lines.
              "min-w-0 whitespace-normal break-normal text-balance [hyphens:none] text-hec-caption font-semibold leading-tight",
              compact && "tracking-tight",
              past ? past.text : color.text,
              treatment.label,
            )}
          >
            {hasIcons ? (
              // C5 (R8-ADMIN Major S3): the state sits in the box's top-right corner and the name flows round it, so
              // the name has the whole width on every line but the first (it shared a row with the icons, and a
              // one-lane "Starters" at 1024 had 46 of its 52 px and went to a number).
              <span className="float-right ml-1 mt-px inline-flex items-center gap-0.5">{stateIcons}</span>
            ) : null}
            {event.class_name}
          </div>
          {/* A space between the lines, so their text does not run together
              ("...Nguyên17:30") for WCAG 2.5.3. White space between blocks is not drawn. */}
          {" "}
          {showMeta && (
            <div
              className={cn(
                // C3 (R6 Minor): the line wraps between its parts instead of cutting "· 2 marked" to "· 2 …" in a
                // narrow box; each part stays whole. If the wrapped line no longer fits the box, the fitting above
                // drops it (it is still in the accessible name), as for any line. C5 (R8-ADMIN Minor S6): the dot
                // ends the part before "2 marked", so a wrapped line never starts with it.
                "whitespace-normal text-hec-caption leading-tight tabular-nums",
                variance
                  ? "font-medium text-hec-warn"
                  : "text-hec-ink-soft",
              )}
            >
              <span className="whitespace-nowrap">
                {start}–{end}
                {!variance && marked ? " ·" : ""}
              </span>
              {variance ? (
                <>
                  {" "}
                  <span className="whitespace-nowrap">{`(${formatSignedMinutes(variance.deltaMinutes)})${marked ? " ·" : ""}`}</span>
                </>
              ) : (
                ""
              )}
              {marked ? (
                <>
                  {" "}
                  <span className="whitespace-nowrap">{marked}</span>
                </>
              ) : (
                ""
              )}
            </div>
          )}
          {" "}
          {teacherShown && (
            // A teacher's name, like the class's, wraps only between words; one that does not fit is dropped from
            // the box by the fitting (it stays in the accessible name and the lesson's sheet). Balanced (C7, S14):
            // "Thầy Phạm Văn / Sơn" left one syllable alone; it reads "Thầy Phạm / Văn Sơn".
            <div className="whitespace-normal break-normal text-balance [hyphens:none] text-hec-caption leading-tight text-hec-ink-soft">
              {event.teacher_name}
            </div>
          )}
        </>
      )}
    </button>
  );
}

/* ------------------------------------------------------------------ cues */

/** The cancelled state's own icon (the Schedule's key and the boxes use it), for the "↓" cue's pill (C11, S21). */
const CancelledGlyph = STATUS_ICON.canceled;

/**
 * A cue's button in the day row's cue line (C8, R11-ADMIN Minor S16): from the line's bottom up, 44 px (the young
 * scale's 56), over nothing but the bottom of its own day's button; the pill centred in the line, its focus ring drawn
 * round the pill. The "↑ earlier" cue and the "↓ Today 17:30" cue (C9) are the same button.
 */
const CUE_BUTTON =
  "group absolute inset-x-0 bottom-0 flex min-h-hec-target min-w-0 items-end justify-center rounded-hec-sm pb-1 focus-visible:outline-none";
const CUE_PILL =
  "inline-flex items-center gap-0.5 whitespace-nowrap rounded-full border border-hec-line-strong bg-hec-raised px-1.5 text-hec-caption font-medium tabular-nums text-hec-ink shadow-hec-1 transition-colors duration-hec-hover ease-hec group-hover:bg-hec-sunken group-focus-visible:outline group-focus-visible:outline-2 group-focus-visible:outline-offset-2 group-focus-visible:outline-hec-ring";

/**
 * "↓ Today 17:30" (C9, R12-ADMIN Minor S17): in the column of the day the grid opened for (in its cue line, or just
 * under the header when no line is drawn), while the box is sized to the window and that day's first lesson is below
 * the window's bottom edge (gridLayout.belowWindowCue). The day's word ("Today", "Thu") is dropped, leaving
 * "↓ 17:30", when the pill would not fit its column (a week at 1024 px): the column is that day's, its date is above,
 * and the full sentence is the button's name. Measured before the paint, and again when the column's width changes.
 */
function BelowCue({
  word,
  time,
  label,
  cancelled,
  onPress,
}: {
  word: string;
  time: string;
  label: string;
  /** C11 (R14-ADMIN Minor S21): every lesson it points at is cancelled: the time struck through, the box's glyph. */
  cancelled: boolean;
  onPress: () => void;
}) {
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const pillRef = useRef<HTMLSpanElement | null>(null);
  // The pill's width with the day's word, measured while it is shown, for the text it was measured with.
  const full = useRef<{ text: string; width: number } | null>(null);
  const [withWord, setWithWord] = useState(true);
  const [widthTick, setWidthTick] = useState(0);
  const text = `${word} ${time}${cancelled ? " (cancelled)" : ""}`;
  useLayoutEffect(() => {
    const button = buttonRef.current;
    const pill = pillRef.current;
    if (!button || !pill) return;
    if (withWord) full.current = { text, width: pill.offsetWidth };
    else if (full.current?.text !== text) {
      // Other words to fit: measure them shown.
      setWithWord(true);
      return;
    }
    const fits = (full.current?.width ?? 0) <= button.clientWidth - 4;
    if (fits !== withWord) setWithWord(fits);
  }, [withWord, widthTick, text]);
  useEffect(() => {
    const button = buttonRef.current;
    if (!button || typeof ResizeObserver === "undefined") return;
    let last = button.clientWidth;
    const ro = new ResizeObserver(() => {
      if (button.clientWidth !== last) {
        last = button.clientWidth;
        setWidthTick((t) => t + 1);
      }
    });
    ro.observe(button);
    return () => ro.disconnect();
  }, []);
  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={onPress}
      aria-label={label}
      data-below-cue=""
      data-cue-cancelled={cancelled ? "" : undefined}
      className={CUE_BUTTON}
    >
      <span ref={pillRef} className={CUE_PILL}>
        <ArrowDown aria-hidden className="h-3 w-3 shrink-0" />
        {withWord ? `${word} ` : null}
        {/* C11 (R14-ADMIN Minor S21): a cancelled lesson's time is struck through and carries the box's own glyph, so
            the pill never sends the admin down to a cancelled lesson as if it were the day's work. */}
        <span className={cancelled ? "line-through decoration-hec-danger/50" : undefined}>{time}</span>
        {cancelled ? <CancelledGlyph aria-hidden className="h-3 w-3 shrink-0 text-hec-danger" /> : null}
      </span>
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
  /**
   * Whether a box says a wrong length (its timer, amber time and "+15 min"). Default true. The calendar passes false
   * where it offers no "wrong length" chip (a teacher on a class's page; R7-TEACHER N6).
   */
  showVariance?: boolean;
  /** A class's own page: a box short of room keeps its times line before the teacher's name (R7-TEACHER N6). */
  timeBeforeTeacher?: boolean;
  /** The closed days by date, named in their day's head. */
  closed?: Map<string, ClosedDay>;
  family?: boolean;
}

export default function TimeGridView({
  days,
  events,
  onSelectEvent,
  onOpenDay,
  isAdmin,
  isMobile,
  colorFor,
  showVariance = true,
  timeBeforeTeacher = false,
  closed,
  family = false,
}: TimeGridViewProps) {
  const { startMin, endMin: lessonsEndMin } = useMemo(() => deriveTimeWindow(events), [events]);
  // C6 (R9-ADMIN Major S9): the axis runs on past the lessons' last hour only when the opening could not be scrolled to
  // otherwise (openingPlan's extendMin: whole hours, drawn as empty hours). Set by the opening below.
  const [extendMin, setExtendMin] = useState(0);
  const endMin = Math.min(24 * 60, lessonsEndMin + extendMin);
  const bodyHeight = (endMin - startMin) * PX_PER_MIN;
  const scrollRef = useRef<HTMLDivElement>(null);
  const dayRowRef = useRef<HTMLDivElement>(null);

  // Re-render the "now" line each minute rather than animating anything.
  const [now, setNow] = useState(() => nowBangkok());
  useEffect(() => {
    const id = setInterval(() => setNow(nowBangkok()), 60_000);
    return () => clearInterval(id);
  }, []);

  // A font finished loading: every box measures its fit again (C7: one listener for the grid, not one per box).
  const [fontTick, setFontTick] = useState(0);
  useEffect(() => {
    const fonts = typeof document !== "undefined" ? document.fonts : undefined;
    const again = () => setFontTick((t) => t + 1);
    fonts?.addEventListener?.("loadingdone", again);
    return () => {
      fonts?.removeEventListener?.("loadingdone", again);
    };
  }, []);

  const byDate = useMemo(() => {
    const map: Record<string, CalendarEvent[]> = {};
    for (const event of events) (map[event.date] ||= []).push(event);
    return map;
  }, [events]);

  // The key of the numbered boxes (C4, R7-ADMIN Major S2). A box too small for its class's whole name shows a number
  // instead; the key above the grid gives each number its class's full name. C5 (R8-ADMIN Minor S8): every class of
  // the period has its number, in the order of its first lesson, whether or not its box is short at this width, so a
  // class's number no longer changes with the window; the key lists only the classes whose boxes show their number.
  // C11 (R14-ADMIN Minor S23) keeps the second rule and changes the first: only the classes with a numbered box are
  // numbered, 1, 2, 3 in the order of their first lesson (classNumbers' order), kept for the mounted period
  // (growNumbers). The key read "1 ... 3": a class whose boxes always had room for its name took the number 2 and
  // never drew it.
  const classOrder = useMemo(
    () => [...classNumbers(events.map((e) => ({ key: colorKeyFor(e), date: e.date, start: toMinutes(e.start_time) }))).keys()],
    [events],
  );
  const periodKey = `${days[0]?.format("YYYY-MM-DD") ?? ""}:${days.length}:${isMobile ? "phone" : "wide"}`;
  const [shortIds, setShortIds] = useState<Record<string, true>>({});
  const shortClassesSig = useMemo(() => {
    const keys = new Set<string>();
    for (const event of events) if (shortIds[event.id]) keys.add(colorKeyFor(event));
    return [...keys].sort().join(",");
  }, [events, shortIds]);
  const [numbering, setNumbering] = useState<{ period: string; map: ReadonlyMap<string, number> }>(() => ({
    period: "",
    map: new Map(),
  }));
  useLayoutEffect(() => {
    const numbered = new Set(shortClassesSig.split(",").filter(Boolean));
    setNumbering((was) => {
      const base = was.period === periodKey ? was.map : null;
      const map = growNumbers(base, classOrder, numbered);
      return map === base ? was : { period: periodKey, map };
    });
  }, [periodKey, classOrder, shortClassesSig]);
  const markerOf = numbering.period === periodKey ? numbering.map : NO_NUMBERS;
  const onShort = useCallback((eventId: string, short: boolean) => {
    setShortIds((prev) => {
      if (short === Boolean(prev[eventId])) return prev;
      const next = { ...prev };
      if (short) next[eventId] = true;
      else delete next[eventId];
      return next;
    });
  }, []);
  // Each entry also keeps the days its class has a numbered box on (C10: the phone's key may list the days in view).
  const allKeyEntries = useMemo(() => {
    const listed = new Map<string, { name: string; days: Set<string> }>();
    for (const event of events) {
      if (!shortIds[event.id]) continue;
      const key = colorKeyFor(event);
      const entry = listed.get(key) ?? { name: event.class_name, days: new Set<string>() };
      entry.days.add(event.date);
      listed.set(key, entry);
    }
    // An entry waits for its number (given in the commit after its box was found short, before the paint).
    return [...listed.entries()]
      .map(([key, entry]) => ({ key, name: entry.name, days: [...entry.days], n: markerOf.get(key) ?? 0, rail: colorFor(key).rail }))
      .filter((entry) => entry.n > 0)
      .sort((a, b) => a.n - b.n);
  }, [events, shortIds, markerOf, colorFor]);
  // C10 (R13-ADMIN Major S19): on a phone the key wraps onto lines like a wide screen's, every entry readable without a
  // sideways scroll (it was one line that scrolled sideways, and showed its first entry only, with nothing to say there
  // was more). A long period (more than KEY_PHONE_ALL numbered classes) lists the classes numbered in the day columns in
  // view (daysInView, read on the box's scroll; a state set only when the days in view change), so the key stays a few
  // lines and every number on screen is still named on screen. Null until measured: every entry.
  const [inViewSig, setInViewSig] = useState<string | null>(null);
  const inViewDays = useMemo(() => (inViewSig === null ? null : new Set(inViewSig.split(",").filter(Boolean))), [inViewSig]);
  const phoneKey = useMemo(
    () => (isMobile ? phoneKeyEntries(allKeyEntries, inViewDays) : { entries: allKeyEntries, filtered: false }),
    [isMobile, allKeyEntries, inViewDays],
  );
  const keyEntries = phoneKey.entries;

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
  // the hours on the left) and opens at today's first lesson when today is shown and has one, else the
  // next day's that has one (C3), else at the first lesson shown; a phone also opens at that day's column.
  // C5 (R8-ADMIN Major S3): AT that lesson, with a small gap, not half an hour above it.
  // C6 (R9-ADMIN Major S9): where the box can really scroll to (gridLayout.openingPlan). The axis ends an hour after
  // the last lesson, so with evening lessons the box stopped short of C5's opening and the browser clamped it into
  // the weekend's 15:00 boxes, cut under the day row with the "↑ earlier" pill on their text. Now the opening knows
  // the box's height: it cuts no box at the top edge and keeps today's first lesson whole on screen (the cue has its
  // own line in the day row since C7, below); when the lowest such place is out of reach, a higher one is taken
  // (the earlier lessons whole as well), and only when there is none does the axis run on by empty hours.
  // Until the person moves the grid themselves (a wheel, a touch, a press or a key in it), it is opened again
  // whenever the box changes size or what it shows changes, so it is never one worked out for another height (the
  // box is fitted again in a later frame, and the key of numbered boxes arrives in a second commit). After that,
  // nothing moves it but a new period. An instant jump, not an animation.
  // C7 (R10-ADMIN Minors S12 and S13): the "↑ earlier" cues sit in a line of the day row (cueRoom, below), not over the
  // top of the columns, so the opening keeps no band free for them: at 1024 x 900 the week opens on the weekend's
  // 15:00 lessons and today's, whole, with no empty evening hours added.
  const firstDayKey = days[0]?.format("YYYY-MM-DD");
  const todayIndex = days.findIndex((day) => day.isSame(now, "day"));
  const todayKey = todayIndex >= 0 ? days[todayIndex].format("YYYY-MM-DD") : undefined;
  const anchorKey = `${firstDayKey}:${days.length}:${isMobile ? "phone" : "wide"}`;
  // The period's opening: its key, where it was put, and whether the person has moved the grid since.
  const opened = useRef<{ key: string; top: number; touched: boolean } | null>(null);
  const planLessons = useMemo(
    () => events.map((e) => ({ start: toMinutes(e.start_time), end: toMinutes(e.end_time || e.start_time), day: e.date })),
    [events],
  );
  // The height of the hours in view under the day row (px), its cue line included when it is drawn.
  const viewHeight = (el: HTMLElement) => el.clientHeight - (dayRowRef.current?.offsetHeight ?? 0);
  // C7 (R10-ADMIN Minors S12 and S13): the day row's line for the "↑ earlier" cues, kept only while some lesson can be
  // scrolled wholly above the view (cueLineNeeded), measured as the grid would scroll WITHOUT the line, so drawing the
  // line never changes the answer. Measured with every opening and fit, before the first paint; a change opens the grid
  // again for the shorter (or taller) view.
  const [cueRoom, setCueRoom] = useState(false);
  const measureCueRoom = () => {
    const el = scrollRef.current;
    if (!el) return;
    const line = dayRowRef.current?.querySelector<HTMLElement>("[data-cue-line]")?.offsetHeight ?? 0;
    const needed = cueLineNeeded(planLessons, startMin, PX_PER_MIN, el.scrollHeight - line - el.clientHeight);
    setCueRoom((was) => (was === needed ? was : needed));
  };
  // C9 (R12-ADMIN Minor S17): whether the "↓ Today 17:30" cue shows now (gridLayout.belowWindowCue): the page's scroll
  // and the grid's own move the opening lesson on and off screen. A state set only when it changes, so a scroll
  // re-renders the grid only then. The cue takes no room of its own (it sits in the cue line when that is drawn, else
  // just under the header), so showing or hiding it never moves the grid.
  const [belowNow, setBelowNow] = useState(false);
  const readBelow = () => {
    const el = scrollRef.current;
    const anchor = openingAnchor();
    let show = false;
    if (el && anchor && typeof window !== "undefined") {
      show = belowWindowCue({
        mode: boxMode.current,
        room: window.innerHeight - el.getBoundingClientRect().top,
        header: dayRowRef.current?.offsetHeight ?? 0,
        top: el.scrollTop,
        lessonY: (anchor.first - startMin) * PX_PER_MIN,
      });
    }
    setBelowNow((was) => (was === show ? was : show));
  };
  // The lesson the grid opens at: its start (openingMinutes) and the day it took it from (today, else the next day
  // with a lesson, else the first shown); null when there is nothing to open at yet.
  const openingAnchor = (): { first: number; firstDay: string } | null => {
    const first = openingMinutes(events, todayKey);
    if (first === null) return null;
    const at = events.filter((e) => toMinutes(e.start_time) === first).map((e) => e.date).sort();
    const firstDay = todayKey && at.includes(todayKey) ? todayKey : (todayKey && at.find((d) => d > todayKey)) || at[0];
    return { first, firstDay };
  };
  // Opens the grid for what is shown now; false when there is nothing to open at yet.
  const openGrid = (): boolean => {
    const el = scrollRef.current;
    if (!el) return false;
    measureCueRoom();
    const anchor = openingAnchor();
    if (anchor === null) return false;
    const { first, firstDay } = anchor;
    const plan = openingPlan(
      planLessons,
      first,
      { startMin, endMin: lessonsEndMin, pxPerMin: PX_PER_MIN },
      viewHeight(el),
      firstDay,
    );
    opened.current = { key: anchorKey, top: plan.top, touched: false };
    setExtendMin(plan.extendMin);
    // Set again once a longer axis is drawn (the extendMin effect below): until then the browser may clamp it.
    el.scrollTop = plan.top;
    return true;
  };
  const readRef = useRef<() => void>(() => {});
  // Opens the grid again after the box changed size, unless the person has moved it; the cues are read again either
  // way (R9-ADMIN S9 (c): they were read at a scroll position the later fit no longer had).
  const reopenGrid = () => {
    const o = opened.current;
    if (o && o.key === anchorKey && !o.touched) openGrid();
    else measureCueRoom();
    readRef.current();
  };
  // A box sized to the window, a little shorter if its opening would otherwise add empty hours (windowBoxHeight, C8).
  const windowFit = (height: number, dayRow: number): number => {
    const anchor = openingAnchor();
    if (anchor === null) return height;
    return windowBoxHeight({
      lessons: planLessons,
      first: anchor.first,
      firstDay: anchor.firstDay,
      axis: { startMin, endMin: lessonsEndMin, pxPerMin: PX_PER_MIN },
      height,
      dayRow,
      minHeight: Math.max(MIN_BOX, Math.round(dayRow + USEFUL_HOURS * 60 * PX_PER_MIN)),
    });
  };
  const reopenRef = useRef(reopenGrid);
  const openRef = useRef(openGrid);
  const windowFitRef = useRef(windowFit);
  const readBelowRef = useRef(readBelow);
  useLayoutEffect(() => {
    reopenRef.current = reopenGrid;
    openRef.current = openGrid;
    windowFitRef.current = windowFit;
    readBelowRef.current = readBelow;
  });

  // The box's height (gridBoxHeight). C3 (R6 Major S1): as tall as the room left on the first screen below its
  // top. It used to be `max(26rem, 70vh)`: when the whole time window fitted that box, nothing scrolled, the opening
  // above had nothing to move, and today's 17:30 lessons sat at y 882 of a 900 px screen under the empty 13:00 rows.
  // Sized to the room left, the box scrolls inside itself and the opening puts today's first lesson right under the
  // day row, on the first screen. C8 (R11-ADMIN Major S15): only while that room holds the day row and four hours.
  // On a 768 px laptop, at 1280 x 800 and on a phone it held two, and the box stayed a 240 px porthole after the page
  // was scrolled to it; there the box is the window under the shell's bar instead, so one page scroll brings a grid
  // that fills the window (nine hours and more), and the opening works for that view by the same rule. A grid whose
  // top is not on the first screen at all is sized to the window too. Measured from the document's top, so a
  // scrolled page measures the same; the day row without its cue line (which comes and goes with the box). Set
  // before the opening below runs (same commit, declared first); again when what sits above it changes height (the
  // calendar's Filters, a chip that appears: a ResizeObserver on the calendar, `data-calendar-root`; the key of
  // numbered boxes, in the same commit, below), and when the window's width, or its height by more than a phone's
  // address bar, changes. A style on the element: no re-render, and nothing animates.
  // C9 (R12-ADMIN Major S18): the key of numbered boxes is in the box's sticky header with the day row, so `dayRow`
  // (the header less its cue line) counts it: the four-hour floor and the opening hold with the key in view.
  const lastFit = useRef<{ w: number; h: number } | null>(null);
  const boxMode = useRef<BoxMode | null>(null);
  const fitRef = useRef<(force: boolean) => void>(() => {});
  useLayoutEffect(() => {
    const fit = (force: boolean) => {
      const el = scrollRef.current;
      if (!el || typeof window === "undefined") return;
      const w = window.innerWidth;
      const h = window.innerHeight;
      const last = lastFit.current;
      if (!force && last && last.w === w && Math.abs(last.h - h) < 120) return;
      lastFit.current = { w, h };
      // C9 (S18): the width of the box's view, for the key in its header on a phone (it stays put while the days
      // scroll sideways under it). C10 (S19): set BEFORE the header is measured: the phone's key wraps at this width,
      // so its lines are counted in `dayRow` as they will be drawn.
      const boxWidth = `${el.clientWidth}px`;
      if (el.style.getPropertyValue("--grid-box-w") !== boxWidth) el.style.setProperty("--grid-box-w", boxWidth);
      const row = dayRowRef.current;
      const cueLine = row?.querySelector<HTMLElement>("[data-cue-line]")?.offsetHeight ?? 0;
      const dayRow = Math.max(0, (row?.offsetHeight ?? 0) - cueLine);
      const box = gridBoxHeight({
        viewport: h,
        docTop: el.getBoundingClientRect().top + window.scrollY,
        stickyTop: stickyTopPx(),
        dayRow,
        pxPerMin: PX_PER_MIN,
        previous: boxMode.current,
      });
      boxMode.current = box.mode;
      // For the capture tool and a reader of the page: which rule sized the box.
      if (el.dataset.boxMode !== box.mode) el.dataset.boxMode = box.mode;
      const height = box.mode === "window" ? windowFitRef.current(box.height, dayRow) : box.height;
      const next = `${height}px`;
      if (el.style.maxHeight !== next) el.style.maxHeight = next;
      // C6 (S9): the opening and the cues follow the box's new height.
      reopenRef.current();
    };
    fitRef.current = fit;
    fit(true);
    const onResize = () => fit(false);
    window.addEventListener("resize", onResize);
    // What sits above the grid inside the calendar (Filters, the alert chips) moves it down or up. The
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

  // The key of numbered boxes appears (or grows, or goes) in the commit after the boxes are measured, before the
  // paint: the box's header grows with it (C9: the key is in the header, it used to move the grid's top), so the box
  // is fitted again in that same commit and the opening worked out for the shorter view (R8-ADMIN: it was fitted a
  // frame later, a one-frame jump of the grid's height when the key appeared).
  // C11 (R14-ADMIN Minor S22): on a phone, a long period's key lists the classes on the days in view, so a sideways
  // scroll changes it; re-fitting the box then moved every lesson by a key line while the finger was still moving
  // sideways. Once the person has moved the grid, a key that changed ONLY with the days in view (the period's
  // entries the same) keeps the box as it is: the box's height stays, and its scroll moves by the key's change in
  // the same commit, so the hours under the finger stay where they were on screen. The key's arrival, a box that
  // turned short or long, and an untouched grid are fitted as before. The days in view themselves are taken up once
  // the sideways scroll has stopped (read, below), never in the middle of a swipe.
  const keySig = keyEntries.map((entry) => entry.key).join(",");
  const allKeySig = allKeyEntries.map((entry) => entry.key).join(",");
  const keyHeight = useRef(0);
  const keyAll = useRef<string | null>(null);
  const keyBlockHeight = () => dayRowRef.current?.querySelector<HTMLElement>("[data-grid-key]")?.offsetHeight ?? 0;
  useLayoutEffect(() => {
    const sameEntries = keyAll.current === allKeySig;
    keyAll.current = allKeySig;
    const el = scrollRef.current;
    if (el && sameEntries && opened.current?.touched) {
      const next = keyChangeScroll(el.scrollTop, keyHeight.current, keyBlockHeight());
      if (Math.abs(next - el.scrollTop) > 0.5) el.scrollTop = next;
      return;
    }
    fitRef.current(true);
  }, [keySig, allKeySig]);
  // The key's height as the last commit drew it (after the effect above, every commit: a resize re-wraps it too). Only a
  // phone's key changes with the days in view, so only a phone measures it.
  useLayoutEffect(() => {
    if (isMobile) keyHeight.current = keyBlockHeight();
  });

  // C8: a box sized to the window is made a little shorter only for the lessons shown (windowBoxHeight), so a new
  // period or other lessons size it again, before the opening below runs (declared first, same commit). A refetch of
  // the same lessons changes nothing here.
  const lessonsSig = `${anchorKey}|${startMin}|${lessonsEndMin}|${todayKey ?? ""}|${planLessons.map((l) => `${l.day}:${l.start}-${l.end}`).join(",")}`;
  useLayoutEffect(() => {
    if (boxMode.current === "window") fitRef.current(true);
  }, [lessonsSig]);

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const o = opened.current;
    const samePeriod = !!o && o.key === anchorKey;
    // The person has moved the grid in this period: a refetch, a filter or the minute tick never moves it.
    if (samePeriod && o.touched) return;
    // Nothing on screen yet: wait for the lessons rather than settle on the empty top (and drop another period's
    // longer axis meanwhile).
    if (!openRef.current()) {
      setExtendMin(0);
      return;
    }
    if (samePeriod) return;
    // A phone opens at today's column, or at the next day with a lesson when today has none (the same day
    // `openingMinutes` took its time from). Once per period.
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

  // A longer axis is drawn in the commit after the opening asked for it; the opening's place is set again now that it
  // can be reached (unless the person has moved the grid meanwhile).
  useLayoutEffect(() => {
    const el = scrollRef.current;
    const o = opened.current;
    if (!el || !o || o.touched || o.key !== anchorKey) return;
    if (Math.abs(el.scrollTop - o.top) > 0.5) el.scrollTop = o.top;
    readRef.current();
  }, [extendMin, anchorKey]);

  // The cue line came or went (C7): the view under the day row changed by its height, so the opening is worked out
  // again for it, in the same commit, before the paint (unless the person has moved the grid).
  useLayoutEffect(() => {
    reopenRef.current();
  }, [cueRoom]);

  // C9 (R12-ADMIN Minor S17): the "↓" cue follows the page's scroll (and a resize). It only reads where the box is; it
  // never fits the box or opens the grid, so nothing in the grid moves as the page scrolls.
  useEffect(() => {
    if (typeof window === "undefined") return;
    let frame = 0;
    const onMove = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => readBelowRef.current());
    };
    window.addEventListener("scroll", onMove, { passive: true });
    window.addEventListener("resize", onMove);
    return () => {
      window.removeEventListener("scroll", onMove);
      window.removeEventListener("resize", onMove);
      cancelAnimationFrame(frame);
    };
  }, []);

  // The person's own move of the grid (a wheel, a touch, a press, a key) ends the re-opening for this period.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const touch = () => {
      if (opened.current) opened.current.touched = true;
    };
    // focusin too: a Tab into the grid scrolls it to the focused lesson, with the key pressed outside it.
    const kinds = ["wheel", "touchstart", "pointerdown", "keydown", "focusin"] as const;
    for (const kind of kinds) el.addEventListener(kind, touch, { passive: true });
    return () => {
      for (const kind of kinds) el.removeEventListener(kind, touch);
    };
  }, []);

  // Lessons scrolled away above the hours in view (C4, R7-ADMIN Minor): the grid opens at today's first lesson, so a
  // Saturday 15:00 lesson sat above the view with only "2 lessons" to say it existed. Per day, the lessons whose box
  // ends at or above the top of the view (the box's end as layoutDay draws it: at least 30 minutes, which is taller
  // than its minimum height); kept as one string and set only when it changes, so scrolling re-renders the grid only
  // when a lesson goes out of view or comes back.
  // C6 (R9-ADMIN Major S9): read before the first paint (a layout effect, after the opening) and again after every fit
  // of the box (reopenGrid). C7: the cue sits in the day row's own line, so it is drawn whenever its day has a lesson
  // above (no box can be under it any more).
  const dayKeys = days.map((day) => day.format("YYYY-MM-DD")).join(",");
  const [aboveSig, setAboveSig] = useState("");
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const perDay = dayKeys.split(",").map((key) =>
      (byDate[key] || []).map((e) => ({ id: e.id, start: toMinutes(e.start_time), end: toMinutes(e.end_time || e.start_time) })),
    );
    let frame = 0;
    let settle = 0;
    const keys = dayKeys.split(",");
    const read = () => {
      // C10 (R13-ADMIN Major S19): the day columns a phone shows now (sideways), for a long period's key. Set only when
      // they change. C11 (R14-ADMIN Minor S22): once the person has moved the grid, taken up only when its scroll has
      // stopped for KEY_SETTLE_MS, so the key never changes in the middle of a swipe.
      if (isMobile) {
        const gutterCell = dayRowRef.current?.querySelector<HTMLElement>("[data-day-grid]")?.firstElementChild;
        const shown = daysInView({
          scrollLeft: el.scrollLeft,
          viewWidth: el.clientWidth,
          contentWidth: el.scrollWidth,
          gutter: gutterCell ? gutterCell.getBoundingClientRect().width : 0,
          count: keys.length,
        })
          .map((i) => keys[i])
          .join(",");
        const take = () => setInViewSig((was) => (was === shown ? was : shown));
        window.clearTimeout(settle);
        if (opened.current?.touched) settle = window.setTimeout(take, KEY_SETTLE_MS);
        else take();
      }
      const top = el.scrollTop;
      const sig = perDay
        .map((lessons) =>
          lessons
            .filter((lesson) => endsAbove(lesson, top, startMin, PX_PER_MIN))
            .map((lesson) => lesson.id)
            .join(";"),
        )
        .join("|");
      setAboveSig(sig);
      // C9: the grid's own scroll moves the opening lesson too ("↓ Today 17:30").
      readBelowRef.current();
    };
    readRef.current = read;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(read);
    };
    read();
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      el.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
      window.clearTimeout(settle);
      readRef.current = () => {};
    };
  }, [dayKeys, byDate, startMin, isMobile]);
  const aboveByDay = useMemo(() => aboveSig.split("|").map((part) => new Set(part.split(";").filter(Boolean))), [aboveSig]);

  // The cue's press: the nearest earlier lesson comes into view just under the day row, at once (no animation, under
  // every motion setting), and takes focus, since the cue itself goes once nothing is above. C6: by the opening's own
  // rule with that lesson first (openingPlan on the axis as drawn): no box is left cut at the top edge (a lesson just
  // before it is brought in whole as well).
  const showLesson = (event: CalendarEvent) => {
    const el = scrollRef.current;
    if (!el) return;
    const plan = openingPlan(
      planLessons,
      toMinutes(event.start_time),
      { startMin, endMin, pxPerMin: PX_PER_MIN },
      viewHeight(el),
      event.date,
    );
    el.scrollTop = plan.top;
    const box = Array.from(el.querySelectorAll<HTMLElement>("[data-event-id]")).find(
      (node) => node.dataset.eventId === event.id,
    );
    box?.focus({ preventScroll: true });
  };

  // C9 (R12-ADMIN Minor S17): the "↓ Today 17:30" cue's lesson (the opening's: today's first, else the next day's)
  // and its press. The press scrolls the PAGE so the box sits under the shell's bar (smooth only at motion "full"
  // without the OS's reduced-motion request, at once otherwise, as the home's "3 lessons today"); if the person has
  // moved the grid since it opened, the lesson is brought back into the box's view first, by the opening's own rule.
  // It then takes focus, as the "↑" cue's lesson does. The page is never scrolled on arrival.
  const motion = useMotionLevel();
  // C10 (R13-ADMIN Minor S20): of the lessons at the opening's minute, the cue names and focuses the ones that run; a
  // cancelled one only when none runs, said to be cancelled (belowCueChoice, belowCueLabel). The opening keeps its rule.
  const belowAnchor = useMemo(() => {
    // openingAnchor reads only the lessons and today's key.
    const anchor = openingAnchor();
    if (anchor === null) return null;
    const at = events.filter((e) => e.date === anchor.firstDay && toMinutes(e.start_time) === anchor.first);
    const lessons = belowCueChoice(at.map((event) => ({ event, cancelled: getStatusKey(event) === "canceled" })));
    return { first: anchor.first, day: anchor.firstDay, lessons };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [events, todayKey]);
  const showBelow = () => {
    const el = scrollRef.current;
    if (!el || !belowAnchor || typeof window === "undefined") return;
    const view = viewHeight(el);
    const y = (belowAnchor.first - startMin) * PX_PER_MIN;
    if (y < el.scrollTop || y + 30 * PX_PER_MIN > el.scrollTop + view) {
      el.scrollTop = openingPlan(planLessons, belowAnchor.first, { startMin, endMin, pxPerMin: PX_PER_MIN }, view, belowAnchor.day).top;
    }
    const reduce =
      motion !== "full" ||
      (typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    const top = Math.max(0, Math.round(el.getBoundingClientRect().top + window.scrollY - stickyTopPx()));
    window.scrollTo({ top, behavior: reduce ? "auto" : "smooth" });
    const ids = new Set(belowAnchor.lessons.map((lesson) => lesson.event.id));
    const box = Array.from(el.querySelectorAll<HTMLElement>("[data-event-id]")).find((node) => ids.has(node.dataset.eventId ?? ""));
    box?.focus({ preventScroll: true });
  };

  return (
    <div className="min-w-0">
    <div
      ref={scrollRef}
      // The grid scrolls inside its own box (both ways on a phone); the box is never taller than the window under
      // the shell's bar, so the page around it still scrolls past it. The class is the first paint's height; the
      // fit above replaces it before the first paint (gridBoxHeight; data-box-mode says which rule sized it).
      data-grid-box=""
      className="max-h-[max(26rem,70vh)] overflow-auto"
    >
      <div style={{ minWidth: isMobile ? days.length * colMinWidth + 56 : undefined }}>
        {/* The box's header: the key of numbered boxes and the day row, one sticky block, so they stay on top
            together while the hours scroll under them. `top-0` of the GRID's own scroll box (its nearest scrolling
            ancestor), not of the window, so it never meets the shell's top bar and takes no --hec-sticky-top (C7,
            R10-ADMIN Minor N8: that offset is for what sticks to the window). Its height, less the cue line, is the
            fit's `dayRow` (dayRowRef). */}
        <div ref={dayRowRef} data-grid-header="" className="sticky top-0 z-40 bg-hec-surface">
          {/* The key of the numbered boxes: each number and its class's full name, never cut. C5 (R8-ADMIN Major S3):
              one line where it fits, its title beside the names. C9 (R12-ADMIN Major S18): in the box's header, with
              the day row. It sat above the box, so once a page scroll brought the window-sized box under the bar
              (the scroll S15 asks for) the key was always off screen and half the week read "1" and "2"; here the
              numbers are explained wherever the days are. Wrapping between words on a wide screen, its title beside
              the names. C10 (R13-ADMIN Major S19): on a phone too, every entry on its own lines under the title (it was
              one line that scrolled sideways and showed the first entry only), held at the box's left edge at the
              box's width while the days scroll sideways under it; its lines are counted in `dayRow` like a wide
              screen's. A long period lists the classes numbered on the days in view, and its title says so. */}
          {keyEntries.length > 0 ? (
            <div
              data-grid-key=""
              data-key-filtered={phoneKey.filtered ? "" : undefined}
              className={cn(
                "flex border-b border-hec-line px-1 py-1.5",
                isMobile ? "sticky left-0 flex-col gap-y-1" : "items-start gap-x-3",
              )}
              style={isMobile ? { width: "var(--grid-box-w, 100%)" } : undefined}
            >
              <p aria-hidden className="shrink-0 text-hec-caption text-hec-ink-soft">
                {phoneKey.filtered ? "Numbered boxes on the days in view:" : "Numbered boxes:"}
              </p>
              <ul
                aria-label={
                  phoneKey.filtered ? "Class names for the numbered boxes on the days in view" : "Class names for the numbered boxes"
                }
                className="flex min-w-0 flex-1 flex-wrap gap-x-4 gap-y-1"
              >
                {keyEntries.map((entry) => (
                  <li key={entry.key} className="flex min-w-0 max-w-full items-start gap-1.5">
                    <span className="mt-0.5 flex shrink-0 items-center gap-1">
                      <ClassMarker n={entry.n} />
                      <span aria-hidden className={cn("h-3.5 w-[3px] rounded-full", entry.rail)} />
                    </span>
                    <span className="min-w-0 whitespace-normal break-words [hyphens:none] text-hec-caption font-medium text-hec-ink">
                      <span className="sr-only">{entry.n}: </span>
                      {entry.name}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        <div
          data-day-grid=""
          className="grid border-b border-hec-line"
          style={{ gridTemplateColumns: `${GUTTER} repeat(${days.length}, minmax(0, 1fr))` }}
        >
          {/* Round 3 (review finding 5): the corner stays with the sticky hour gutter on a phone. */}
          <div className={cn(isMobile && "sticky left-0 z-30 bg-hec-surface")} />
          {days.map((day, dayIndex) => {
            const isToday = day.isSame(now, "day");
            const dayKey = day.format("YYYY-MM-DD");
            const dayEvents = byDate[dayKey] || [];
            const shut = closed?.get(dayKey);
            // C3 (R6 Minor): the count is worded, on screen and in the button's name ("Mon 30 2" before). C4 (R7
            // Minor): a cancelled lesson or a holiday is named as such ("2 lessons (1 cancelled)").
            const counted = countLessons(dayEvents);
            const countWords = dayCountWords(counted);
            const countParts = dayCountParts(counted);
            const aboveDay = aboveByDay[dayIndex];
            const above =
              aboveDay && aboveDay.size > 0
                ? dayEvents
                    .filter((e) => aboveDay.has(e.id))
                    .sort((a, b) => toMinutes(a.start_time) - toMinutes(b.start_time))
                : [];
            // The nearest of them (the latest to start) is the one the cue brings into view.
            const nearest = above.length > 0 ? above[above.length - 1] : null;
            // C9 (R12-ADMIN Minor S17): "↓ Today 17:30" in the opening day's column while its first lesson is below the
            // window. A day never has both cues: its first lesson is either above the view or below the window.
            const belowCue =
              !nearest && belowNow && belowAnchor && belowAnchor.day === dayKey && belowAnchor.lessons.length > 0 ? (
                <BelowCue
                  word={isToday ? "Today" : day.format("ddd")}
                  time={formatTime(belowAnchor.lessons[0].event.start_time)}
                  label={belowCueLabel({
                    day: isToday ? null : day.format("dddd D MMMM"),
                    time: formatTime(belowAnchor.lessons[0].event.start_time),
                    lessons: belowAnchor.lessons.map((lesson) => ({ name: lesson.event.class_name, cancelled: lesson.cancelled })),
                    // C11 (S21): the name starts with the pill's own words ("Today 17:30: show today's first lesson...").
                    word: isToday ? "Today" : day.format("ddd"),
                  })}
                  cancelled={belowCueCancelled(belowAnchor.lessons)}
                  onPress={showBelow}
                />
              ) : null;
            return (
              // A column: the day's button over the cue line, which every column keeps at the same height while the
              // line is drawn (the row's columns stretch to its tallest, the button takes what the line leaves).
              <div key={dayKey} className="relative flex min-w-0 flex-col">
                <button
                  type="button"
                  onClick={() => onOpenDay?.(dayKey)}
                  aria-label={`${day.format("dddd D MMMM")}${isToday ? ", today" : ""}: ${shut ? `${closedWord(family)}, ${closedName(shut, family)}; ` : ""}${countWords.toLowerCase()}. Open the day`}
                  className={cn(
                    // C5 (R8-ADMIN Major S3): the day and its date share one line (they were two, about 36 px of the
                    // first screen at every width), wrapping under each other only in a column too narrow for both.
                    "flex min-h-hec-target w-full min-w-0 flex-1 flex-col items-center justify-start gap-0.5 rounded-hec-sm px-0.5 py-1.5 transition-colors duration-hec-1 ease-hec hover:bg-hec-sunken/60",
                    "focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-hec-ring",
                  )}
                >
                  <span className="flex flex-wrap items-center justify-center gap-x-1.5">
                    <span className="text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft">
                      {day.format("ddd")}
                    </span>
                    <span
                      className={cn(
                        "flex h-7 min-w-7 items-center justify-center rounded-full px-1.5 text-hec-small font-semibold tabular-nums",
                        isToday
                          ? "bg-hec-action text-hec-on-action"
                          : "text-hec-ink",
                      )}
                    >
                      {day.format("D")}
                    </span>
                  </span>
                  {shut ? (
                    <span className="relative z-[1] max-w-full break-words rounded-hec-sm border border-hec-line bg-hec-sunken px-1 text-center text-hec-caption font-medium leading-tight text-hec-ink">
                      {closedWord(family)}: {closedName(shut, family)}
                    </span>
                  ) : null}
                  {/* Wraps under the date in a narrow column (a week at 1024 or 768 px), never cut, and only between
                      its two parts (C5, R8-ADMIN Minor S6): each is an inline block, kept whole while it fits.
                      C8 (R11-ADMIN Minor S16): above the cue's press area, which reaches up into this button's
                      bottom, so a press on the count still opens the day. */}
                  <span className="relative z-[1] px-0.5 text-center text-hec-caption leading-tight tabular-nums text-hec-ink-faint">
                    <span className="inline-block">{countParts.lessons}</span>
                    {countParts.off ? (
                      <>
                        {" "}
                        <span className="inline-block">{countParts.off}</span>
                      </>
                    ) : null}
                  </span>
                </button>
                {/* The cue for lessons above the view, in the day row's own line (C7, R10-ADMIN Minors S12 and S13). It
                    hung under the row over the top of the column: the opening kept a band free for it, and its
                    invisible 44 px press area lay over the lesson below it, so a press on that lesson's name scrolled
                    the grid instead. Here the whole line under the day is its press area, over nothing.
                    C8 (R11-ADMIN Minor S16): the line stays 28 px, and the press area is 44 px: it reaches up into the
                    bottom of its own day's button (CUE_TARGET_OVERLAP), never down over a lesson; the day's count stays
                    above it. The focus ring is drawn round the pill.
                    C9 (R12-ADMIN Minor S17): the same line holds "↓ Today 17:30" (belowCue) when it is drawn. When it is
                    not, the cue sits in a line of the same height just under the header that takes no room (absolute):
                    the line is never drawn for it, so it never adds an empty band under every day (it would stay after
                    the page scroll, the phone's "no cue band" R12 kept) and never moves the grid as it comes and goes.
                    It covers nothing there: while it shows, that day's first lesson is below the window, so the top of
                    its column in view holds none of that day's lessons. */}
                {!cueRoom && belowCue ? (
                  <div data-below-line="" className="absolute inset-x-0 top-full min-w-0" style={{ height: CUE_LINE }}>
                    {belowCue}
                  </div>
                ) : null}
                {cueRoom ? (
                  <div data-cue-line className="relative min-w-0" style={{ height: CUE_LINE }}>
                    {nearest ? (
                      <button
                        type="button"
                        onClick={() => showLesson(nearest)}
                        aria-label={
                          above.length === 1
                            ? `Show the earlier lesson on ${day.format("dddd D MMMM")}: ${formatTime(nearest.start_time)}, ${nearest.class_name}`
                            : `${above.length} earlier lessons on ${day.format("dddd D MMMM")}. Show the latest, ${formatTime(nearest.start_time)}, ${nearest.class_name}`
                        }
                        className={CUE_BUTTON}
                      >
                        <span className={CUE_PILL}>
                          <ArrowUp aria-hidden className="h-3 w-3 shrink-0" />
                          {above.length === 1 ? formatTime(nearest.start_time) : `${above.length} earlier`}
                        </span>
                      </button>
                    ) : (
                      belowCue
                    )}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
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
            {/* C7 (R10-ADMIN Minor S11): each hour's label just under its line (hourLabelTop), not centred on it, so the
                first hour of a day opened at its top, or an hour the grid opened on, is not half under the day row. */}
            {hourStarts.map((m) => (
              <div
                key={m}
                style={{ top: hourLabelTop(m, startMin, PX_PER_MIN) }}
                // One line, no leading: the label is HOUR_LABEL_H tall, the height the opening keeps clear of the edge.
                className="absolute right-2 text-hec-caption leading-none tabular-nums text-hec-ink-faint"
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
                    marker={markerOf.get(colorKeyFor(p.event)) ?? null}
                    onShort={onShort}
                    showVariance={showVariance}
                    timeBeforeTeacher={timeBeforeTeacher}
                    fontTick={fontTick}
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
    </div>
  );
}
