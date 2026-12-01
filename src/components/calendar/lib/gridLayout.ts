/**
 * The Schedule's week and day grid: the rules that need no browser (C5, R8-ADMIN Major S3, Minors S5 and S8; C6,
 * R9-ADMIN Major S9).
 *
 *   openingPlan       where the grid's own scroll box opens, and how far the time axis runs on past its last hour so
 *                     that place can be scrolled to (C6: it was worked out without knowing how far the box scrolls, so
 *                     with evening lessons the browser clamped it and the grid opened cut across earlier lessons)
 *   boxUnderCue       whether a day's "↑ earlier" cue would sit over one of that day's boxes (it is then not drawn)
 *   classNumbers      the number each class shows when its box is too small for its name: one order for the period,
 *                     by first lesson, whatever the window's width (a class's number used to change with the width)
 *   tightGlyph        the one state glyph a box shows at the tightest step (two icons and the number did not fit a
 *                     24 px lane, and what did not fit was clipped)
 *
 * Pure: imports nothing, so the suites load it with Node's type stripping (scripts/pgtest/schedule-grid-c5adm.test.mjs
 * and schedule-grid-c6adm.test.mjs).
 */

/** Space kept above the first lesson when the grid opens (px): the box's border and a breath under the day row. */
export const OPEN_GAP = 8;
/**
 * The band at the top of a day's column that its "↑ earlier" cue covers (px): a 4 px gap, a 20 px pill and a breath.
 * The grid opens with this much room above a box whose day shows the cue, and the cue is not drawn while a box of its
 * day is inside it.
 */
export const OPEN_GAP_CUE = 28;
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
 * True when one of a day's boxes is in view inside the band its "↑ earlier" cue covers (the top OPEN_GAP_CUE px of the
 * column at scroll position `top`). The cue is then not drawn: it would sit over that box's name or time (R9-ADMIN
 * Major S9). The opening below avoids that case; this is for every other scroll position.
 */
export function boxUnderCue(
  dayLessons: ReadonlyArray<{ start: number; end: number }>,
  top: number,
  startMin: number,
  pxPerMin: number,
): boolean {
  return dayLessons.some(
    (lesson) =>
      !endsAbove(lesson, top, startMin, pxPerMin) && (lesson.start - startMin) * pxPerMin < top + OPEN_GAP_CUE - 0.5,
  );
}

/** A lesson as the opening sees it: minutes since midnight, and its day (the column its cue would sit over). */
export interface GridLesson {
  start: number;
  end: number;
  /** The lesson's date. Lessons without one count as one column (the stricter reading). */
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
 * lesson, else the next day's, else the first shown), minutes since midnight; `lessons` are every lesson shown; `view`
 * is the height of the grid's body in view under its day row (px; left out, no limit).
 *
 * The opening is the LOWEST scroll position (the closest to "the first lesson at the top", C5) at which:
 *   - the first lesson is at least OPEN_GAP under the day row, and whole on screen (or, when it is taller than the
 *     view, its top within OPEN_GAP_CUE of the day row);
 *   - no box is cut by the top edge: each one is wholly under it or wholly above it;
 *   - no day that will show its "↑ earlier" cue has a box inside the cue's band (OPEN_GAP_CUE).
 * Where the box can scroll that far, that is the answer. Where it cannot (the axis ends an hour after the last lesson,
 * so with evening lessons the box stops short, and the browser clamped the old opening into the afternoon's boxes),
 * the lowest such position the box CAN reach is taken: higher, so the earlier lessons are on screen whole as well.
 * Only when there is none (a short box: the first lesson would not be whole) does the axis run on by whole hours so
 * the opening can be reached; those hours are drawn empty, as any hour without a lesson.
 * When no position meets all three (a long lesson running across the opening on another day, and a view too short
 * to open above it with the first lesson whole), the grid opens at the first lesson as C5 did, and the cue is not
 * drawn over a box (boxUnderCue).
 */
export function openingPlan(
  lessons: ReadonlyArray<GridLesson>,
  first: number,
  axis: GridAxis,
  view: number = Number.POSITIVE_INFINITY,
): OpeningPlan {
  const { startMin, endMin, pxPerMin } = axis;
  const y = (minutes: number) => (minutes - startMin) * pxPerMin;
  const boxes = lessons.map((lesson) => ({
    a: y(lesson.start),
    b: y(drawnEnd(lesson.start, lesson.end)),
    day: lesson.day ?? "",
  }));
  const anchorTop = y(first);
  let anchorEnd = y(first + 30);
  for (const box of boxes) if (Math.abs(box.a - anchorTop) < 0.5 && box.b > anchorEnd) anchorEnd = box.b;
  // The part of the first lesson that must be on screen: all of it, or what a view opened just above it can show.
  const need = Math.min(anchorEnd, anchorTop - OPEN_GAP_CUE + view);

  const isAbove = (box: { b: number }, top: number) => box.b <= top + 1;
  const cuts = (top: number) => boxes.some((box) => !isAbove(box, top) && box.a < top - 0.5);
  const cueOverBox = (top: number) => {
    const cueDays = new Set(boxes.filter((box) => isAbove(box, top)).map((box) => box.day));
    return boxes.some((box) => cueDays.has(box.day) && !isAbove(box, top) && box.a < top + OPEN_GAP_CUE - 0.5);
  };
  const fits = (top: number) => top >= 0 && top <= anchorTop - OPEN_GAP && top + view >= need - 0.5;
  const clean = (top: number) => fits(top) && !cuts(top) && !cueOverBox(top);

  // Every position worth trying: a box's start less either gap, a box's end, the first lesson less either gap, the
  // top of the axis and (when there is one) the bottom of the scroll.
  const candidates = [Math.floor(anchorTop - OPEN_GAP), Math.floor(anchorTop - OPEN_GAP_CUE), 0];
  for (const box of boxes) {
    candidates.push(Math.floor(box.a - OPEN_GAP), Math.floor(box.a - OPEN_GAP_CUE), Math.ceil(box.b));
  }
  const pick = (limit: number): number | null => {
    let best: number | null = null;
    for (const top of [...candidates, Math.floor(limit)]) {
      if (!Number.isFinite(top) || top > limit || (best !== null && top <= best)) continue;
      if (clean(top)) best = top;
    }
    return best;
  };

  const atFirst = Math.max(0, Math.floor(anchorTop - OPEN_GAP));
  const ideal =
    pick(Number.POSITIVE_INFINITY) ??
    (cueOverBox(atFirst) ? Math.max(0, Math.floor(anchorTop - OPEN_GAP_CUE)) : atFirst);
  const maxTop = Number.isFinite(view) ? Math.max(0, Math.floor(y(endMin) - view)) : Number.POSITIVE_INFINITY;
  if (ideal <= maxTop) return { top: ideal, extendMin: 0 };
  const reachable = pick(maxTop);
  if (reachable !== null) return { top: reachable, extendMin: 0 };
  const extendMin = Math.max(0, Math.min(Math.ceil((ideal - maxTop) / pxPerMin / 60) * 60, DAY_END - endMin));
  return { top: Math.min(ideal, Math.floor(maxTop + extendMin * pxPerMin)), extendMin };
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
