/**
 * The Schedule's week and day grid: the rules that need no browser (C5, R8-ADMIN Major S3, Minors S5 and S8; C6,
 * R9-ADMIN Major S9; C7, R10-ADMIN Minors S12 and S13).
 *
 *   openingPlan       where the grid's own scroll box opens, and how far the time axis runs on past its last hour so
 *                     that place can be scrolled to (C6: it was worked out without knowing how far the box scrolls, so
 *                     with evening lessons the browser clamped it and the grid opened cut across earlier lessons)
 *   cueLineNeeded     whether the day row keeps its line for the "↑ earlier" cues (C7: the cue sits in the day row now,
 *                     never over the grid, so it can neither cover a lesson nor push the opening about)
 *   hourLabelTop      where an hour's label is drawn: just under its line, so a line at the top edge keeps its label
 *   gridBoxHeight     how tall the grid's own scroll box is: the room left on the first screen when that holds the day
 *                     row and four hours, else the window under the shell's bar (C8, R11-ADMIN Major S15: on a 768 px
 *                     laptop and on a phone the first screen's room was a 240 px box showing two hours, for good)
 *   belowWindowCue    whether the "↓ Today 17:30" cue shows: a box sized to the window runs past the window's bottom
 *                     edge with the lesson the grid opened for below it (C9, R12-ADMIN Minor S17: the first screen at
 *                     1024 x 768 ended on two empty late-morning hours, and nothing said today's lessons were below)
 *   belowCueChoice /  which lessons that cue names and how (C10, R13-ADMIN Minor S20: a cancelled lesson was named as
 *   belowCueLabel     today's first lesson, and two lessons as one)
 *   daysInView /      the day columns a phone shows, and the key's entries for them (C10, R13-ADMIN Major S19: on a
 *   phoneKeyEntries   phone the key was one sideways-scrolling line that showed its first entry only)
 *   BOX_PADDING       a box's side padding at each step, as classes and pixels (boxTextWidth: what is left for text)
 *   rowFits           whether a short box's row (marker, start time, glyphs) ends inside the box's content edge
 *   classNumbers     the number each class shows when its box is too small for its name: one order for the period,
 *                     by first lesson, whatever the window's width (a class's number used to change with the width)
 *   tightGlyph        the one state glyph a box shows at the tightest step (two icons and the number did not fit a
 *                     24 px lane, and what did not fit was clipped)
 *
 * Pure: imports nothing, so the suites load it with Node's type stripping (scripts/pgtest/schedule-grid-c5adm.test.mjs,
 * schedule-grid-c6adm.test.mjs, schedule-grid-c7adm.test.mjs, schedule-grid-c8adm.test.mjs, -c9adm and -c10adm).
 */

/** Space kept above the first lesson when the grid opens (px): the box's border and a breath under the day row. */
export const OPEN_GAP = 8;
/**
 * The height of the day row's cue line (px): a 20 px "↑ earlier" pill with 4 px above and below, the whole line its
 * press area. C7 (R10-ADMIN Minors S12 and S13): the cue used to hang under the day row over the top of its column. The
 * opening had to keep a 28 px band free for it, which at 1024 x 900 ran the axis on by two empty evening hours, and its
 * invisible 44 px press area lay over the top of the lesson below it. In the day row it covers nothing.
 * C8 (R11-ADMIN Minor S16): the line stays 28 px, and the cue's press area is the full 44 px (CUE_TARGET_OVERLAP more,
 * reaching up into the bottom of its own day's button; the day's count stays above it and still opens the day).
 */
export const CUE_LINE = 28;
/** How far the cue's 44 px press area reaches up past its 28 px line, into its day's button (px). */
export const CUE_TARGET_OVERLAP = 44 - CUE_LINE;
/** The space between an hour's line and the top of its label (px). */
export const HOUR_LABEL_GAP = 2;
/**
 * An hour label's height (px): the caption on one line with no leading, 13 px (15 px in the young scale), rounded up.
 * The opening prefers a place where no label is cut by the top edge (labelCut in openingPlan).
 */
export const HOUR_LABEL_H = 16;
/** The axis never runs past midnight. */
const DAY_END = 24 * 60;

/** A lesson's end as the grid draws it: at least 30 minutes long (layoutDay's rule). */
export function drawnEnd(start: number, end: number): number {
  return Math.max(end, start + 30);
}

/** True when a lesson's box ends at or above `top` (px from the axis's start): the "↑ earlier" cue's own rule. */
export function endsAbove(lesson: { start: number; end: number }, top: number, startMin: number, pxPerMin: number): boolean {
  return (drawnEnd(lesson.start, lesson.end) - startMin) * pxPerMin <= top + 1;
}

/**
 * True when the day row needs its cue line (C7): some lesson's box can be scrolled wholly above the view, so some day
 * can show "↑ earlier". `maxTop` is the furthest the grid scrolls WITHOUT the line (px from the axis's start; the line
 * only makes the view shorter, so a grid that needs no line without it needs none with it either, and the answer
 * cannot flip back and forth). A grid that does not scroll, or whose lessons all start in the first screen's reach,
 * keeps no empty line under the days.
 */
export function cueLineNeeded(
  lessons: ReadonlyArray<{ start: number; end: number }>,
  startMin: number,
  pxPerMin: number,
  maxTop: number,
): boolean {
  return maxTop > 0 && lessons.some((lesson) => endsAbove(lesson, maxTop, startMin, pxPerMin));
}

/**
 * Where an hour's label is drawn (px from the axis's start): just under its line (C7, R10-ADMIN Minor S11). It was
 * centred on its line, so the first hour of an axis (the day view opened at its top) and any hour line the grid opened
 * on had half its label under the sticky day row ("16:00" cut through). Under its line, a label whose line is in view
 * is whole, and the opening prefers a place where no label straddles the top edge (openingPlan's labelCut).
 */
export function hourLabelTop(minutes: number, startMin: number, pxPerMin: number): number {
  return (minutes - startMin) * pxPerMin + HOUR_LABEL_GAP;
}

/**
 * The grid's scroll box is never shorter than this (px): the day row and about five half-hours. C5 (R8-ADMIN Major S3):
 * it was 288 with a day row 100 px tall, and at 1024 x 768 that floor alone ran the box past the window's bottom edge.
 */
export const MIN_BOX = 240;
/** Space kept between the grid's box and the window's bottom edge (px). */
export const BOX_GAP = 16;
/**
 * The hours of lessons the first screen must hold under the day row before the box is fitted to it (C8, R11-ADMIN Major
 * S15). Fewer, and the box is sized to the window instead: one page scroll brings a grid that fills the window.
 */
export const USEFUL_HOURS = 4;
/**
 * How far past the floor the first screen's room must be before a box sized to the window goes back to fitting the first
 * screen (px). The day row's height takes part in the floor and can change with the box (a scrollbar narrows the columns
 * and a count wraps, at most a caption line): without this band the box could flip between the two sizes.
 */
export const BOX_MODE_BAND = 24;

/** How the box was sized: to the room left on the first screen, or to the window under the shell's bar. */
export type BoxMode = "first-screen" | "window";

export interface BoxFitInput {
  /** The window's height (innerHeight). */
  viewport: number;
  /** The box's top, from the document's top (so a scrolled page measures the same). */
  docTop: number;
  /** The height of the shell's bar that stays on screen when the page scrolls (Layout's --hec-sticky-top). */
  stickyTop: number;
  /**
   * The box's sticky header WITHOUT the "↑ earlier" cue line (the line comes and goes with the box; it must not
   * decide): the day row and, since C9 (R12-ADMIN Major S18), the key of numbered boxes above it, so the four-hour
   * floor and the opening count the key, and the key is in view whenever the day row is.
   */
  dayRow: number;
  /** The grid's scale (px per minute). */
  pxPerMin: number;
  /** The mode the box had before, if any (BOX_MODE_BAND). */
  previous?: BoxMode | null;
}

export interface BoxFit {
  height: number;
  mode: BoxMode;
}

/**
 * The grid box's height (C8, R11-ADMIN Major S15).
 *
 * C3 (R6 Major S1) sized the box to the room left on the first screen below its top, so the opening put today's first
 * lesson right under the day row on the first screen. That holds on a 900 px window. On a 768 px laptop (about 650 px of
 * window), at 1280 x 800, and on a phone, everything above the grid (the title, the Sync button, the dates, the view
 * switch, the chips, the key) takes 500 px or more: the room left was under MIN_BOX, so the box was a 240 px porthole
 * with two hours in it, and it stayed that size once the page was scrolled to it.
 *
 * Now: when the room left holds the day row and USEFUL_HOURS of lessons, the box fits it as before (never above the old
 * cap, max(416, 70% of the window)). When it does not (and when the box's top is not on the first screen at all), the
 * box is the window under the shell's sticky bar, less BOX_GAP: the first screen shows the day row and the top of the
 * hours, and one page scroll brings the whole box into view under the bar, nine or more hours of the week at once.
 * Never below MIN_BOX. A box that was sized to the window goes back only when the room is BOX_MODE_BAND past the floor.
 */
export function gridBoxHeight({ viewport, docTop, stickyTop, dayRow, pxPerMin, previous = null }: BoxFitInput): BoxFit {
  const room = Math.round(viewport - docTop - BOX_GAP);
  const floor = Math.round(Math.max(0, dayRow) + USEFUL_HOURS * 60 * pxPerMin);
  const needed = previous === "window" ? floor + BOX_MODE_BAND : floor;
  if (room >= needed) {
    const cap = Math.round(Math.max(416, viewport * 0.7, floor));
    return { height: Math.max(MIN_BOX, Math.min(room, cap)), mode: "first-screen" };
  }
  return { height: Math.max(MIN_BOX, Math.round(viewport - Math.max(0, stickyTop) - BOX_GAP)), mode: "window" };
}

/**
 * A box sized to the window, made shorter only if its opening would otherwise run the axis on by empty hours (C8). A view
 * nearly as tall as the axis leaves the opening one hour of room to move in (the axis ends an hour after the last
 * lesson), and a single box across that hour (the weekend's 09:00-10:30 at 1280 x 800) left no place that cuts no box and
 * keeps today's lesson whole: the opening rule's last resort added four empty evening hours. A few pixels less view
 * slides that hour of room clear of the box. So: the tallest height from `height` down to `minHeight` (in `step` px)
 * whose opening (openingPlan, the cue line as the grid would draw it) needs no added hours; `height` itself when none
 * does (the rule's own last resort then stands). Pure, the same sums the grid makes when it opens.
 */
export function windowBoxHeight({
  lessons,
  first,
  firstDay,
  axis,
  height,
  dayRow,
  minHeight,
  step = 2,
}: {
  lessons: ReadonlyArray<GridLesson>;
  /** The opening lesson's start (openingMinutes) and its day. */
  first: number;
  firstDay?: string;
  /** The axis as drawn from the lessons, with no added hours. */
  axis: GridAxis;
  /** The box sized to the window (gridBoxHeight). */
  height: number;
  /** The day row without its cue line. */
  dayRow: number;
  /** Never below this (the four-hour floor). */
  minHeight: number;
  step?: number;
}): number {
  const body = (axis.endMin - axis.startMin) * axis.pxPerMin;
  const start = Math.round(height);
  for (let h = start; h >= minHeight; h -= Math.max(1, step)) {
    const line = cueLineNeeded(lessons, axis.startMin, axis.pxPerMin, body + dayRow - h) ? CUE_LINE : 0;
    const view = h - dayRow - line;
    if (view <= 0) break;
    if (openingPlan(lessons, first, axis, view, firstDay).extendMin === 0) return h;
  }
  return start;
}

/**
 * How much of a lesson must be above the window's bottom edge before the "↓" cue goes (px): its first half hour, so
 * its start and its class are readable (C9).
 */
export const CUE_PEEK = 32;

export interface BelowCueInput {
  /** How the box was sized: the cue is only for a box sized to the window (a first-screen box ends on the screen). */
  mode: BoxMode | null;
  /** The part of the box above the window's bottom edge (px): the window's height less the box's top on screen. */
  room: number;
  /** The box's sticky header: the key of numbered boxes, the day row and its cue line (px). */
  header: number;
  /** How far the grid's hours are scrolled inside the box (px; the box's scrollTop). */
  top: number;
  /** The lesson's top on the axis (px from the axis's start). */
  lessonY: number;
}

/**
 * True when the "↓ Today 17:30" cue shows in the lesson's day's cue line (C9, R12-ADMIN Minor S17). A box sized to the
 * window (C8, S15) shows the day row and the top of its hours on the first screen, and the opening lesson (today's
 * first, else the next day's) lower in the box; at 1024 x 768 and 1280 x 720 the first screen ended on two empty
 * late-morning hours and nothing said where the lessons were. The cue says it, and its press scrolls the page so the
 * box sits under the shell's bar. Shown while less than CUE_PEEK of the lesson is above the window's bottom edge;
 * never for a box fitted to the first screen. The page is never scrolled on its own.
 */
export function belowWindowCue({ mode, room, header, top, lessonY }: BelowCueInput): boolean {
  if (mode !== "window") return false;
  return header + (lessonY - top) > room - CUE_PEEK;
}

/** A lesson the "↓" cue may name: its class's name, and whether it is cancelled. */
export interface CueLesson {
  name: string;
  cancelled: boolean;
}

/**
 * The lessons the "↓ Today 17:30" cue names (C10, R13-ADMIN Minor S20): of the lessons at the opening's minute on its
 * day, the ones that run; the cancelled ones only when none runs. The grid's opening keeps its own rule (it counts a
 * cancelled lesson); only the cue's choice and its name change, so a cancelled class is never heard as today's first
 * lesson while another runs at that time.
 */
export function belowCueChoice<T extends { cancelled: boolean }>(lessons: ReadonlyArray<T>): T[] {
  const running = lessons.filter((lesson) => !lesson.cancelled);
  return running.length > 0 ? running : [...lessons];
}

/**
 * The "↓" cue's accessible name (C10, R13-ADMIN Minor S20): "Show today's first lesson, below the window: 17:30,
 * Starters Stars (Mon/Wed)"; "lessons" for two or more, joined with "and"; "(cancelled)" after each cancelled one (named
 * only when no lesson at that time runs, belowCueChoice). `day` is null for today, else the day's own words ("Thursday
 * 4 December").
 * C11 (R14-ADMIN Minor S21): with `word`, the pill's own words ("Today", "Thu"), the name STARTS with what the pill
 * shows, "Today 17:30: show today's first lesson, below the window: Starters Stars (Mon/Wed)", so a speech user's
 * "click Today 17:30" (or "click 17:30", when the pill drops its word) matches it (WCAG 2.5.3). The grid passes it.
 */
export function belowCueLabel({
  day,
  time,
  lessons,
  word,
}: {
  day: string | null;
  time: string;
  lessons: ReadonlyArray<CueLesson>;
  word?: string;
}): string {
  const names = lessons.map((lesson) => `${lesson.name}${lesson.cancelled ? " (cancelled)" : ""}`);
  const list = names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  const noun = lessons.length > 1 ? "first lessons" : "first lesson";
  const which = day === null ? `today's ${noun}` : `the ${noun} on ${day}`;
  if (word !== undefined) return `${word ? `${word} ` : ""}${time}: show ${which}, below the window${list ? `: ${list}` : ""}`;
  return `Show ${which}, below the window: ${time}${list ? `, ${list}` : ""}`;
}

/**
 * Whether the "↓" cue's pill draws its time as cancelled (C11, R14-ADMIN Minor S21): when every lesson it points at is
 * cancelled (belowCueChoice keeps a cancelled one only when nothing at that time runs). On a day whose only early
 * lesson was cancelled the pill read "↓ Today 17:30", as if it were the day's work; now the time is struck through with
 * the cancelled glyph the box itself carries.
 */
export function belowCueCancelled(lessons: ReadonlyArray<{ cancelled: boolean }>): boolean {
  return lessons.length > 0 && lessons.every((lesson) => lesson.cancelled);
}

/**
 * The day columns a phone's grid shows now, by index (C10, R13-ADMIN Major S19): the columns that reach into the view
 * between the sticky hour gutter and the box's right edge, a part of a column counted. `contentWidth` is the grid's
 * full width (the box's scrollWidth), `gutter` the hour gutter's width; the days share the rest equally. Every column
 * while nothing is measured, so a key filtered by it never lists less than the view shows.
 */
export function daysInView({
  scrollLeft,
  viewWidth,
  contentWidth,
  gutter,
  count,
}: {
  scrollLeft: number;
  viewWidth: number;
  contentWidth: number;
  gutter: number;
  count: number;
}): number[] {
  const all = Array.from({ length: Math.max(0, count) }, (_, i) => i);
  const column = (contentWidth - gutter) / Math.max(1, count);
  if (count <= 0 || !(viewWidth > gutter) || !(column > 0)) return all;
  const from = scrollLeft + gutter;
  const to = scrollLeft + viewWidth;
  return all.filter((i) => {
    const start = gutter + i * column;
    return start + column > from + 0.5 && start < to - 0.5;
  });
}

/**
 * The most entries the phone's key lists for the whole period (C10, R13-ADMIN Major S19). Up to this many, every entry,
 * wrapped onto lines; more, and the key lists only the classes numbered in the day columns in view (daysInView), so it
 * stays a few lines and every number on screen is still named on screen.
 */
export const KEY_PHONE_ALL = 3;

/**
 * The key's entries a phone shows (C10, R13-ADMIN Major S19): every entry while there are KEY_PHONE_ALL or fewer, or
 * while nothing is measured (`inView` null); else the entries whose class has a numbered box on a day in view. `days`
 * is each entry's days with a numbered box. It replaces the one sideways-scrolling line that hid every entry after the
 * first with nothing to say there was more.
 */
export function phoneKeyEntries<T extends { days: ReadonlyArray<string> }>(
  entries: ReadonlyArray<T>,
  inView: ReadonlySet<string> | null,
): { entries: T[]; filtered: boolean } {
  if (entries.length <= KEY_PHONE_ALL || inView === null) return { entries: [...entries], filtered: false };
  return { entries: entries.filter((entry) => entry.days.some((day) => inView.has(day))), filtered: true };
}

/**
 * The box's scroll after its key changed height by itself (C11, R14-ADMIN Minor S22): a phone's key of the days in
 * view gains or loses a line when the days in view change. The key sits in the box's sticky header, in flow above the
 * hours, so every lesson moved by that line while the finger was still moving sideways (and the box was fitted
 * again). Moving the box's scroll by the same amount keeps every hour where it was on screen: a point of the hours at
 * `p` px is drawn at header + p - scrollTop, unchanged when both grow by the same amount. Never above the top.
 */
export function keyChangeScroll(scrollTop: number, keyBefore: number, keyAfter: number): number {
  return Math.max(0, scrollTop + (keyAfter - keyBefore));
}

/** The hours of the axis a box shows under its day row (and its cue line, when drawn), for the suites and the notes. */
export function hoursInView(boxHeight: number, dayRow: number, cueLine: number, pxPerMin: number): number {
  return Math.max(0, boxHeight - dayRow - cueLine) / pxPerMin / 60;
}

/** A lesson as the opening sees it: minutes since midnight, and its day. */
export interface GridLesson {
  start: number;
  end: number;
  /** The lesson's date: with `firstDay`, which of the lessons starting at `first` is the one the grid opens at. */
  day?: string;
}

/** The time axis as drawn from the lessons: its first and last minute, and its scale. */
export interface GridAxis {
  startMin: number;
  endMin: number;
  pxPerMin: number;
}

export interface OpeningPlan {
  /** The scroll position the grid opens at (px from the axis's start). Reachable once `extendMin` is added. */
  top: number;
  /** Minutes the axis runs on past `endMin` so that `top` can be scrolled to (whole hours; 0 when it already can). */
  extendMin: number;
}

/**
 * Where the grid opens (C6, R9-ADMIN Major S9). `first` is the opening lesson's start (openingMinutes: today's first
 * lesson, else the next day's, else the first shown), minutes since midnight, on `firstDay`; `lessons` are every
 * lesson shown; `view` is the height of the grid's body in view under its day row (px; left out, no limit). The
 * Schedule's "↑ earlier" press uses it too, with the earlier lesson as `first`.
 *
 * The opening is the LOWEST scroll position (the closest to "the first lesson at the top", C5) at which:
 *   - the first lesson is at least OPEN_GAP under the day row, and whole on screen (or, when it is taller than the
 *     view, its top exactly OPEN_GAP under the day row);
 *   - no box is cut by the top edge: each one is wholly under it or wholly above it.
 * C7 (R10-ADMIN Minor S12): the third rule (no box inside a day's "↑ earlier" band) is gone with the band: the cue sits
 * in the day row now. At 1024 x 900 that rule alone refused the opening that shows the weekend's 15:00 lessons and
 * today's whole, and the axis was run on by two empty evening hours instead.
 * Where the box can scroll that far, that is the answer. Where it cannot (the axis ends an hour after the last lesson,
 * so with evening lessons the box stops short, and the browser clamped the old opening into the afternoon's boxes),
 * the lowest such position the box CAN reach is taken: higher, so the earlier lessons are on screen whole as well.
 * Only when there is none (a short box: the first lesson would not be whole) does the axis run on by whole hours so
 * the opening can be reached; those hours are drawn empty, as any hour without a lesson.
 * When no position meets both (a long lesson running across the opening on another day, and a view too short to open
 * above it with the first lesson whole), the grid opens at the first lesson as C5 did.
 */
export function openingPlan(
  lessons: ReadonlyArray<GridLesson>,
  first: number,
  axis: GridAxis,
  view: number = Number.POSITIVE_INFINITY,
  firstDay?: string,
): OpeningPlan {
  const { startMin, endMin, pxPerMin } = axis;
  const y = (minutes: number) => (minutes - startMin) * pxPerMin;
  const boxes = lessons.map((lesson) => ({
    a: y(lesson.start),
    b: y(drawnEnd(lesson.start, lesson.end)),
    day: lesson.day ?? "",
  }));
  const anchorTop = y(first);
  // The first lesson's box, or the longest starting then on its day (`firstDay`; any day when it is not given).
  let anchorEnd = y(first + 30);
  for (const box of boxes) {
    if (Math.abs(box.a - anchorTop) < 0.5 && (firstDay === undefined || box.day === firstDay) && box.b > anchorEnd) {
      anchorEnd = box.b;
    }
  }
  // The part of the first lesson that must be on screen: all of it, or what a view opened just above it can show.
  const need = Math.min(anchorEnd, anchorTop - OPEN_GAP + view);

  const isAbove = (box: { b: number }, top: number) => box.b <= top + 1;
  const cuts = (top: number) => boxes.some((box) => !isAbove(box, top) && box.a < top - 0.5);
  const fits = (top: number) => top >= 0 && top <= anchorTop - OPEN_GAP && top + view >= need - 0.5;
  const clean = (top: number) => fits(top) && !cuts(top);
  // C7 (R10-ADMIN Minor S11): the hour lines, and whether one's label (just under its line, hourLabelTop) is cut by the
  // top edge, part above it and part below. A place that cuts no label is preferred; only when there is none is one
  // cut, never at the price of a box or of the first lesson.
  const lines: number[] = [];
  for (let minutes = Math.ceil(startMin / 60) * 60; minutes < endMin; minutes += 60) lines.push(y(minutes));
  const labelCut = (top: number) =>
    lines.some((line) => line + HOUR_LABEL_GAP < top - 0.5 && top < line + HOUR_LABEL_GAP + HOUR_LABEL_H - 0.5);

  // Every position worth trying: a box's start less the gap, a box's end, the first lesson less the gap, the top of
  // the axis, an hour's label top (the label whole at the top edge; a box starting on that hour would be cut there, so
  // no box is ever drawn flush under the day row) and the place just under that label, and (when there is one) the
  // bottom of the scroll.
  const candidates = [Math.floor(anchorTop - OPEN_GAP), 0];
  for (const box of boxes) {
    candidates.push(Math.floor(box.a - OPEN_GAP), Math.ceil(box.b));
  }
  for (const line of lines) {
    candidates.push(Math.floor(line + HOUR_LABEL_GAP), Math.ceil(line + HOUR_LABEL_GAP + HOUR_LABEL_H));
  }
  const pickWith = (limit: number, labels: boolean): number | null => {
    let best: number | null = null;
    for (const top of [...candidates, Math.floor(limit)]) {
      if (!Number.isFinite(top) || top > limit || (best !== null && top <= best)) continue;
      if (clean(top) && (!labels || !labelCut(top))) best = top;
    }
    return best;
  };
  const pick = (limit: number): number | null => pickWith(limit, true) ?? pickWith(limit, false);

  const atFirst = Math.max(0, Math.floor(anchorTop - OPEN_GAP));
  const ideal = pick(Number.POSITIVE_INFINITY) ?? atFirst;
  const maxTop = Number.isFinite(view) ? Math.max(0, Math.floor(y(endMin) - view)) : Number.POSITIVE_INFINITY;
  if (ideal <= maxTop) return { top: ideal, extendMin: 0 };
  const reachable = pick(maxTop);
  if (reachable !== null) return { top: reachable, extendMin: 0 };
  const extendMin = Math.max(0, Math.min(Math.ceil((ideal - maxTop) / pxPerMin / 60) * 60, DAY_END - endMin));
  return { top: Math.min(ideal, Math.floor(maxTop + extendMin * pxPerMin)), extendMin };
}

/**
 * A lesson box's side padding at each step, as the classes TimeGridView draws and as pixels, side by side so the two
 * cannot drift (the C6 suite checks they agree with Tailwind's scale). C6 (R9-ADMIN Minor S3b): `compact` is the name
 * steps' last try before the key, the narrow steps' padding (4 px more for a word than `full`).
 */
export const BOX_PADDING = {
  full: { className: "py-1 pl-2 pr-1", left: 8, right: 4 },
  compact: { className: "py-1 pl-1.5 pr-0.5", left: 6, right: 2 },
  short: { className: "py-0.5 pl-1.5 pr-0.5", left: 6, right: 2 },
  tight: { className: "py-0 pl-1 pr-px", left: 4, right: 1 },
} as const;
export type BoxPadding = keyof typeof BOX_PADDING;
/** A lesson box's border on each side (px; the class rail sits inside the left padding). */
export const BOX_BORDER = 1;

/** The width a lesson box leaves for its text at a padding step (px): its width less both borders and that padding. */
export function boxTextWidth(boxWidth: number, padding: BoxPadding): number {
  return boxWidth - 2 * BOX_BORDER - BOX_PADDING[padding].left - BOX_PADDING[padding].right;
}

/**
 * True when every part of a box's row (the marker, the start time, the state glyphs) ends at or before the box's
 * content edge, with no tolerance (C6, R9-ADMIN Minor S10: the old test allowed a pixel and measured the padding box,
 * so a start time running through the right padding and under the border was not caught, and read "17:3").
 */
export function rowFits(partRights: ReadonlyArray<number>, contentRight: number): boolean {
  return partRights.every((right) => right <= contentRight + 0.01);
}

/**
 * Each class's number for the period shown: 1 for the class of the first lesson (by day, then start, then key), 2 for
 * the next new class, and so on. Every class gets one, whether or not its box is short at this width, so "1" is the
 * same class at 1024 and at 1440 (R8-ADMIN Minor S8); the key lists only the classes whose boxes show their number.
 */
export function classNumbers(lessons: ReadonlyArray<{ key: string; date: string; start: number }>): Map<string, number> {
  const sorted = [...lessons].sort(
    (a, b) => a.date.localeCompare(b.date) || a.start - b.start || a.key.localeCompare(b.key),
  );
  const out = new Map<string, number>();
  for (const lesson of sorted) if (!out.has(lesson.key)) out.set(lesson.key, out.size + 1);
  return out;
}

/**
 * The numbers the boxes and the key show (C11, R14-ADMIN Minor S23). classNumbers numbered every class of the period,
 * so a class whose boxes always had room for its name still took a number, never drawn: the key read "1 Starters
 * Stars, 3 Tiếng Anh ..." and a reader looked for a "2" that was nowhere. Now only the classes with a numbered box
 * (`numbered`) get one, in the order of their first lesson (`order`, classNumbers' order), 1, 2, 3 with no gap.
 * Grow-only for the mounted period (`previous`): a class keeps its number while the window changes (a narrower window
 * numbers a new class after the others, a wider one never takes a number back), so "1" stays the same class within a
 * visit (R8-ADMIN Minor S8). Returns `previous` itself when nothing is new, so a caller can keep its state.
 */
export function growNumbers(
  previous: ReadonlyMap<string, number> | null,
  order: ReadonlyArray<string>,
  numbered: ReadonlySet<string>,
): ReadonlyMap<string, number> {
  const base = previous ?? new Map<string, number>();
  const fresh = order.filter((key, i) => numbered.has(key) && !base.has(key) && order.indexOf(key) === i);
  if (fresh.length === 0 && previous) return previous;
  const out = new Map(base);
  let next = 0;
  for (const n of base.values()) next = Math.max(next, n);
  for (const key of fresh) out.set(key, ++next);
  return out;
}

/**
 * The one glyph a box draws at the tightest step (R8-ADMIN Minor S5), most urgent first: cancelled, then a wrong
 * length (the timer), then the state's own icon (register not marked, held, holiday). The rest stays in the box's
 * accessible name and its hover title.
 */
export type TightGlyph = "cancelled" | "length" | "state" | null;

export function tightGlyph(box: { cancelled: boolean; wrongLength: boolean; hasStateIcon: boolean }): TightGlyph {
  if (box.cancelled) return "cancelled";
  if (box.wrongLength) return "length";
  return box.hasStateIcon ? "state" : null;
}
