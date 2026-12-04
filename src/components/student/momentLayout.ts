/**
 * How a student reward moment is laid out on its FIRST frame (C10 STU, R13-STUDENT A2, 2 Dec 2026). Pure: it imports
 * nothing, so the suites read it directly.
 *
 * Why: until C10 the grade moment decided whether the teacher's words scroll, Pip's size and where "See it" sits by a
 * measurement taken after the card was drawn (RewardMoment's `check`). On a phone that can show one wrong frame: the
 * display font's Vietnamese letters arriving late, the band resolving or Safari's bars all change the card's size after
 * the first paint, and a ResizeObserver's state update is painted a frame later still. R13 saw the 375 x 667 moment in
 * exactly that state (Pip 168, "Read all" under the foot, no fade, no edge). Now the layout is a function of what is
 * known when the moment is first rendered:
 *   - the screen's height, by the same media queries the CSS would use (a short screen, 740 px or less; a phone, 900 px
 *     or less), read when the moment is created;
 *   - the text scale (the root font size against 16 px: a browser's larger text, or 200 % text);
 *   - the child's band;
 *   - the teacher's comment's length.
 * The measurement stays, only as a correction (a comment that turned out to fit, words that scroll anyway).
 */

export type MomentBand = "early" | "young" | "junior" | "teen";

/** What is known about the screen when the moment is first rendered. */
export interface MomentScreen {
  /** `(max-height: 740px)`: a short screen (375 x 667, most iPhones in Safari) */
  short: boolean;
  /** `(max-height: 900px)`: a phone, where the young card cannot hold a large Pip beside the words */
  phone: boolean;
  /** the root font size against 16 px (1 = 100 % text, 2 = 200 % text) */
  textScale: number;
}

/** A screen this short (or shorter): Pip small, "See it" in the words, the foot an edge. */
export const SHORT_SCREEN = "(max-height: 740px)";
/** A phone (900 px tall or less): the young and early grade moment draws Pip small beside the medallion from the start. */
export const PHONE_SCREEN = "(max-height: 900px)";
/** Text at 150 % or more: "See it" joins the words and the foot is an edge (the foot would be a third of the card). */
export const BIG_TEXT = 1.5;

/**
 * A comment longer than this, at 100 % text, starts folded: about five lines of the card's width at the young scale
 * (under that, the open comment is no taller than the fold and its button). At larger text fewer characters fill the
 * same lines, so the bar comes down with the text scale (200 % text: 80 characters).
 */
export const COMMENT_FOLD_CHARS = 160;
/** The lines a folded comment shows: three where the young scale and Pip share the card, four for the others. */
export const FOLD_LINES_YOUNG = 3;
export const FOLD_LINES = 4;

/** The text scale from the root's computed font size ("32px" -> 2); 1 when it cannot be read. */
export function textScaleOf(rootFontSize: string | null | undefined): number {
  if (!rootFontSize) return 1;
  const text = String(rootFontSize).trim();
  const n = parseFloat(text);
  if (!Number.isFinite(n) || n <= 0) return 1;
  const scale = text.endsWith("%") ? n / 100 : text.endsWith("em") ? n : n / 16;
  return Number.isFinite(scale) && scale > 0 ? scale : 1;
}

/** The young and early bands share their card with Pip. */
export function pipBand(band: MomentBand): boolean {
  return band === "early" || band === "young";
}

/** The lines a folded comment shows in this band. */
export function foldLinesFor(band: MomentBand): number {
  return pipBand(band) ? FOLD_LINES_YOUNG : FOLD_LINES;
}

/** Does this comment start folded? By its length against the text scale, and its own line breaks. */
export function commentStartsFolded(comment: string | null | undefined, band: MomentBand, textScale = 1): boolean {
  if (!comment) return false;
  const scale = Number.isFinite(textScale) && textScale > 1 ? textScale : 1;
  return comment.length > COMMENT_FOLD_CHARS / scale || comment.split(/\r?\n/).length > foldLinesFor(band);
}

/**
 * The grade moment's first frame: how many lines a long comment shows, whether it starts folded, and whether Pip
 * starts small beside the grade's medallion (the young and early bands only; the teen's Seal and the junior card have
 * no Pip). Pip is small when the comment folds, or on any phone (900 px or less), so the early band's short comment
 * on an 812 px phone no longer waits for a measurement to step down.
 */
export function gradeMomentStart(
  band: MomentBand,
  comment: string | null | undefined,
  screen: MomentScreen,
): { foldLines: number; folds: boolean; pipSmall: boolean } {
  const folds = commentStartsFolded(comment, band, screen.textScale);
  return { foldLines: foldLinesFor(band), folds, pipSmall: pipBand(band) && (folds || pipSmallOn(screen)) };
}

/** Pip small whatever the comment: on a phone (900 px or less) or a short screen. Only for the bands with a Pip. */
export function pipSmallOn(screen: MomentScreen): boolean {
  return screen.phone || screen.short;
}

/**
 * RewardMoment's first frame: "See it" at the end of the words (where it scrolls with them, Close alone in the foot)
 * on a short screen or at 150 % text or more; and the foot drawn as an edge (the strong hairline) on those screens
 * whether or not a measurement has yet said the words scroll.
 */
export function rewardMomentStart(screen: MomentScreen): { seeInWords: boolean; edge: boolean } {
  const tight = screen.short || screen.textScale >= BIG_TEXT;
  return { seeInWords: tight, edge: tight };
}
