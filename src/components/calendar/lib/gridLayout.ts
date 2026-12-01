/**
 * The Schedule's week and day grid: the rules that need no browser (C5, R8-ADMIN Major S3, Minors S5 and S8).
 *
 *   openingScrollTop  where the grid's own scroll box opens: AT the first lesson (it opened 30 minutes above it, and
 *                     at 1024 px that half hour was part of what pushed today's lessons to the window's bottom edge)
 *   classNumbers      the number each class shows when its box is too small for its name: one order for the period,
 *                     by first lesson, whatever the window's width (a class's number used to change with the width)
 *   tightGlyph        the one state glyph a box shows at the tightest step (two icons and the number did not fit a
 *                     24 px lane, and what did not fit was clipped)
 *
 * Pure: imports nothing, so the suite loads it with Node's type stripping (scripts/pgtest/schedule-grid-c5adm.test.mjs).
 */

/** Space kept above the first lesson when the grid opens (px): the box's border and a breath under the day row. */
export const OPEN_GAP = 8;
/**
 * Space kept instead when a day will show its "↑ earlier" cue, which sits over the top of its column (a 4 px gap and
 * a 20 px pill): a box opened under it would have its first line covered.
 */
export const OPEN_GAP_CUE = 28;
/** How far a lesson already running at the opening time may pull the opening up (minutes), so it opens whole. */
export const PULL_UP_MAX = 30;

/** A lesson's end as the grid draws it: at least 30 minutes long (layoutDay's rule). */
export function drawnEnd(start: number, end: number): number {
  return Math.max(end, start + 30);
}

/** True when a lesson's box ends at or above `top` (px from the axis's start): the "↑ earlier" cue's own rule. */
export function endsAbove(lesson: { start: number; end: number }, top: number, startMin: number, pxPerMin: number): boolean {
  return (drawnEnd(lesson.start, lesson.end) - startMin) * pxPerMin <= top + 1;
}

/**
 * The grid's opening scroll position (px). `first` is the opening lesson's start (openingMinutes: today's first
 * lesson, else the next day's, else the first shown), minutes since midnight; `lessons` are every lesson shown.
 * A lesson on another day that started up to 30 minutes earlier and is still running at `first` pulls the opening up
 * to its own start, so no box opens cut across its name. The gap above is OPEN_GAP, or OPEN_GAP_CUE when some lesson
 * would end above the view at OPEN_GAP (its day would show the cue over the top of its column). Judged at OPEN_GAP on
 * purpose: a lesson ending in the 20 px between the two openings would get a cue over a box at OPEN_GAP and gets none
 * at OPEN_GAP_CUE, so the wider gap is the one that never covers a box (it costs at most 20 px). Every day shown counts:
 * a phone scrolls sideways to the others, whose cues are drawn too.
 */
export function openingScrollTop(
  lessons: ReadonlyArray<{ start: number; end: number }>,
  first: number,
  startMin: number,
  pxPerMin: number,
): number {
  let openAt = first;
  for (const lesson of lessons) {
    if (lesson.start < openAt && lesson.start >= first - PULL_UP_MAX && drawnEnd(lesson.start, lesson.end) > first) {
      openAt = lesson.start;
    }
  }
  const top = (openAt - startMin) * pxPerMin - OPEN_GAP;
  const cue = lessons.some((lesson) => endsAbove(lesson, top, startMin, pxPerMin));
  return Math.max(0, Math.round(cue ? top - (OPEN_GAP_CUE - OPEN_GAP) : top));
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
