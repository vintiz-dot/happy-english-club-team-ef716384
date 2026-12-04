/**
 * One child's chip in Live engagement (LiveEngagementHUD): its look and its words (C7 TCH, R10 N5 and N6), from the
 * child's mark in today's register, the minutes since their last point today, their points today, and whether a
 * lesson of the class is running now. Pure; its one import is the register's words (`src/lib/copy/teacherDay.ts`, pure
 * too, by a relative path), so `scripts/pgtest/teacher-pages-c1.test.mjs` bundles and reads it.
 *
 * - Absent and Excused are facts from the register, shown in both states with the register's own look and word
 *   (MarkChip): Absent in the danger tone with its ×, Excused neutral with its ⊖. Never struck through: Excused was
 *   drawn as Absent, faint and crossed out, and the word itself was crossed out with it (R10 N6).
 * - Engagement (who took part lately) is judged only while a lesson runs: hot, warm, cold, none, with a dot.
 *   Between lessons every other chip is still: neutral, no dot, and its words are the day's points. A child who took
 *   part in the morning lesson turned amber after it, while one who never did stayed neutral (R10 N5).
 * - Recency is the running lesson's own (R11 N6): only a point given at or after that lesson's start counts as "lately".
 *   On a day with two lessons of a class, a child who took part in the first is not "Last engaged 180 min ago" from the
 *   second's first minute while a child with no point all day looks fine (`pointsByChild`). The words keep the day's
 *   points.
 * - Nobody is marked down for having taken part (R12 N1). Inside one lesson, a child whose last point is over
 *   QUIET_MINUTES old turned amber while a child with no point at all stayed neutral. Since R12, a child with no point
 *   yet has gone without one since the lesson started (`minutesWaited`), and is judged by the same rule as a child whose
 *   last point is that old; in the lesson's first QUIET_MINUTES nobody has had time to be quiet. A child with no point in
 *   this lesson carries `notYet`: the HUD draws its dot as a ring, so "never" and "a while ago" differ in shape, not only
 *   in a dot's shade (and `warm`, plain, never looks like "not yet").
 * - One rule for who is judged (C10 TCH, R13 N1): only a child marked Present or Late (`isHere`), the same children the
 *   meter counts. A child nobody has marked yet is not in the meter, so their chip is never amber either: neutral, with
 *   "Not marked yet" in its words. Before, from the lesson's tenth minute every unmarked child turned amber under a
 *   sentence saying no child was marked, and an absent child not marked yet was drawn as a quiet child to bring in.
 * - Amber is rare and means something (R13 N6): relative to the class (`quietIds`). Any child with no point in the last
 *   QUIET_MINUTES was amber, which in an ordinary lesson is most of the class most of the time, so it singled out no one.
 *   Now a child here is quiet only when they have gone longer than QUIET_MINUTES without a point (or, with none yet,
 *   since the lesson started) AND at most a third of the children here have gone as long: the few the class has moved on
 *   without. Ties are decided together, so two children who have waited alike never differ. While a lesson runs the
 *   chips are in order of need (`chipOrder`), and the sentence says the counts (`engagementSentence`).
 * - One window (C11 TCH, R14 N4): a chip is green (`hot`) for a point in the last QUIET_MINUTES, the same window the
 *   sentence counts as "engaged", so the green chips ARE the sentence's figure. Green was 5 minutes while the sentence
 *   said 10: "2 of 14 engaged" stood over one green chip, and the 7- and 18-minute children were drawn alike.
 * - A child not marked yet wears the register's word on the chip while a lesson runs ("Not marked", `mark`), as Absent
 *   and Excused wear theirs: the group the sentence counts can be found on the panel, and a line's shade is no longer
 *   the only thing between "here, took part a while ago" and "not marked yet, took part" (R14 N4).
 * - The small-class rule (R14 N4): at most a third of the children here, and at least one, can be quiet, and never all
 *   of them. With three or more here that is the third, as before. With two, a child who has gone over QUIET_MINUTES
 *   without a point while the other has had one more recently is amber (before, nobody in a class of one or two could
 *   ever be). A child alone in the room is never amber: there is no class to be behind, and the sentence says the
 *   figures ("0 of 1 child here engaged ..."). Nor is anyone when every child here has waited alike: the class is quiet,
 *   said in the sentence, not one child.
 */
import { REGISTER_WORDS } from "../../lib/copy/teacherDay";

/** A child with no point for longer than this, during a lesson, is quiet. */
export const QUIET_MINUTES = 10;

/**
 * At most one in this many of the children here can be quiet at once (R13 N6): a child is quiet only when no more than a
 * third of the children here (themselves included) have gone as long without a point. Whole numbers, so 4 of 12 is
 * exactly a third.
 */
export const QUIET_ONE_IN = 3;

/**
 * How many of `here` children may be quiet at once (R14 N4): a third, rounded down, and at least one, so a class of one
 * or two can have its quiet child too. `quietIds` also never marks every child here (a lone child, or a class all
 * alike, is not singled out).
 */
export function quietCap(here: number): number {
  return Math.max(1, Math.floor(here / QUIET_ONE_IN));
}

/** Marked Present or Late: the children in the room, the only ones the meter counts and a chip judges (R13 N1). */
export function isHere(attendance: string | null | undefined): boolean {
  const a = (attendance || "").toLowerCase();
  return a === "present" || a === "late";
}

/**
 * How long a child has gone without a point in the lesson running now, in minutes: since their last point in it, else
 * since the lesson started. Null when they have no point yet and the lesson's start is not known.
 */
export function minutesWaited(minutesSinceLast: number | null, minutesIntoLesson: number | null | undefined): number | null {
  if (minutesSinceLast !== null) return minutesSinceLast;
  return typeof minutesIntoLesson === "number" && Number.isFinite(minutesIntoLesson) ? minutesIntoLesson : null;
}

/** One child as the class-wide rules read them. */
export interface ChildNow {
  id: string;
  attendance: string | null;
  /** Minutes since their last point in the lesson running now (null: none in it). */
  minutesSinceLast: number | null;
}

/**
 * The ids of the children here who are QUIET right now (R13 N6): gone longer than QUIET_MINUTES without a point in the
 * running lesson, while at most `quietCap` of the children here have gone as long (a child with no point yet and an
 * unknown lesson start counts as having gone at least as long as anyone) and at least one child here has had a point
 * more recently (R14 N4: the small-class rule). Nobody between lessons; nobody not marked Present or Late (R13 N1).
 */
export function quietIds(children: ReadonlyArray<ChildNow>, running: boolean, minutesIntoLesson: number | null | undefined): Set<string> {
  const out = new Set<string>();
  if (!running) return out;
  const here = children.filter((c) => isHere(c.attendance)).map((c) => ({ id: c.id, waited: minutesWaited(c.minutesSinceLast, minutesIntoLesson) }));
  for (const c of here) {
    if (c.waited === null || c.waited <= QUIET_MINUTES) continue;
    const asLong = here.filter((o) => o.waited === null || o.waited >= (c.waited as number)).length;
    // With three or more here, `asLong <= quietCap` already leaves someone out; the second test is the small class's.
    if (asLong <= quietCap(here.length) && asLong < here.length) out.add(c.id);
  }
  return out;
}

/**
 * The chips' order (R13 N6). While a lesson runs, by need: the children here who have gone longest without a point first
 * (no point yet this lesson before the oldest last point), then the children not marked yet, then Absent, then Excused;
 * name order within each. Between lessons, name order, as before.
 */
export function chipOrder<T extends ChildNow & { name: string }>(children: ReadonlyArray<T>, running: boolean, minutesIntoLesson: number | null | undefined): T[] {
  const byName = (a: T, b: T) => a.name.localeCompare(b.name);
  if (!running) return [...children].sort(byName);
  const group = (c: T) => {
    if (isHere(c.attendance)) return 0;
    const a = (c.attendance || "").toLowerCase();
    return a === "absent" ? 2 : a === "excused" ? 3 : 1;
  };
  const waited = (c: T) => minutesWaited(c.minutesSinceLast, minutesIntoLesson) ?? Number.POSITIVE_INFINITY;
  return [...children].sort((a, b) => group(a) - group(b) || (group(a) === 0 ? waited(b) - waited(a) : 0) || byName(a, b));
}

/**
 * The meter's sentence while a lesson runs (R13 N6) as its parts: the figure the meter draws, then the counts a teacher
 * acts on. The HUD keeps each part after the first on one line with its " · " (R14 N4: "· 10" / "not marked yet" at 390).
 */
export function engagementParts(o: { here: number; engaged: number; notYet: number; unmarked: number }): string[] {
  if (o.here === 0) return ["No child is marked here yet."];
  const parts = [`${o.engaged} of ${o.here} ${o.here === 1 ? "child" : "children"} here engaged in the last ${QUIET_MINUTES} minutes`];
  if (o.notYet > 0) parts.push(`${o.notYet} with no point yet this lesson`);
  if (o.unmarked > 0) parts.push(`${o.unmarked} not marked yet`);
  return parts;
}

/**
 * The same sentence in one string (a screen reader's, and the cases'):
 * "3 of 12 children here engaged in the last 10 minutes · 9 with no point yet this lesson · 2 not marked yet".
 */
export function engagementSentence(o: { here: number; engaged: number; notYet: number; unmarked: number }): string {
  return engagementParts(o).join(" · ");
}

/** One point row of today, as the HUD reads it (point_transactions: student_id, points, created_at). */
export interface PointRow {
  student_id: string;
  points: number | null;
  created_at: string | null;
}

/**
 * Each child's points today (every row of the day) and the time of their last point IN THE LESSON RUNNING NOW: a row
 * created at or after `lessonStartMs` (the running lesson's start, epoch ms on the school's clock). With no lesson
 * running (`lessonStartMs` null) there is no recency: `last` is null and the chips are still (liveChip). A row whose
 * time cannot be read counts for the day's points, never for recency.
 */
export function pointsByChild(
  rows: ReadonlyArray<PointRow>,
  lessonStartMs: number | null,
): Map<string, { points: number; last: string | null }> {
  const out = new Map<string, { points: number; last: string | null; lastMs: number }>();
  for (const r of rows) {
    const cur = out.get(r.student_id) ?? { points: 0, last: null, lastMs: Number.NEGATIVE_INFINITY };
    cur.points += r.points || 0;
    if (lessonStartMs !== null && r.created_at) {
      const at = Date.parse(r.created_at);
      if (Number.isFinite(at) && at >= lessonStartMs && at > cur.lastMs) {
        cur.last = r.created_at;
        cur.lastMs = at;
      }
    }
    out.set(r.student_id, cur);
  }
  return new Map([...out].map(([id, v]) => [id, { points: v.points, last: v.last }]));
}

export type ChipTone = "hot" | "warm" | "cold" | "none" | "still" | "absent" | "excused";

export interface LiveChip {
  tone: ChipTone;
  /**
   * The register's word shown on the chip (with its icon), or null. "Not marked" (R14 N4) only while a lesson runs, for
   * a child with no mark in it yet; its fuller words stay in `hint`.
   */
  mark: "Absent" | "Excused" | typeof NOT_MARKED | null;
  /** The chip's state in words: its tooltip, and what a screen reader hears after the name. */
  hint: string;
  /** A recency dot: only while a lesson runs, only for a child who is not Absent or Excused. */
  dot: boolean;
  /** No point yet in the lesson running now (R12 N1): the dot is drawn as a ring, not filled. */
  notYet: boolean;
}

/** What a chip says for a child with no point yet in the lesson running now. */
export const NO_POINTS_YET = "No points yet this lesson";

/** Said before the rest of an unmarked child's words while a lesson runs (R13 N1): why the chip is not judged. */
export const NOT_MARKED_YET = "Not marked yet";

/** The register's own word for it (teacherDay's REGISTER_WORDS), worn on the chip of a child not marked yet (R14 N4). */
export const NOT_MARKED = REGISTER_WORDS.notMarked;

/** Added to a quiet child's words (R13 N6): amber now means "behind most of the class", so it is said, not only shown. */
export const QUIETER_THAN_MOST = "quieter than most of the class";

/** "No points today", "1 point today", "12 points today". */
export function pointsTodayWords(points: number): string {
  if (points === 0) return "No points today";
  return `${points} point${Math.abs(points) === 1 ? "" : "s"} today`;
}

export function liveChip(input: {
  attendance: string | null;
  minutesSinceLast: number | null;
  pointsToday: number;
  running: boolean;
  /**
   * Minutes since the running lesson started, on the school's clock (null or left out: not known). Kept for the callers
   * that pass it; whether a child is quiet is now decided for the whole class by `quietIds` (R13 N6) and given as `quiet`.
   */
  minutesIntoLesson?: number | null;
  /**
   * This child is one of the class's quiet few right now (`quietIds`, R13 N6). Left out: not quiet. Only a child marked
   * Present or Late can be (R13 N1); it is ignored for anyone else.
   */
  quiet?: boolean;
}): LiveChip {
  const att = (input.attendance || "").toLowerCase();
  if (att === "absent") return { tone: "absent", mark: "Absent", hint: "Absent today", dot: false, notYet: false };
  if (att === "excused") return { tone: "excused", mark: "Excused", hint: "Excused today", dot: false, notYet: false };
  if (!input.running) return { tone: "still", mark: null, hint: pointsTodayWords(input.pointsToday), dot: false, notYet: false };
  const m = input.minutesSinceLast;
  // R13 N1: a child nobody has marked yet is not judged (the meter does not count them either): neutral, a soft ring or
  // dot, and the words say why. They may not be in the room at all.
  if (!isHere(input.attendance)) {
    return {
      tone: "none",
      mark: NOT_MARKED,
      hint: `${NOT_MARKED_YET} · ${m === null ? NO_POINTS_YET.toLowerCase() : `last engaged ${m} min ago`}`,
      dot: true,
      notYet: m === null,
    };
  }
  const quiet = input.quiet === true;
  if (m === null) {
    return { tone: quiet ? "cold" : "none", mark: null, hint: quiet ? `${NO_POINTS_YET} · ${QUIETER_THAN_MOST}` : NO_POINTS_YET, dot: true, notYet: true };
  }
  const words = `Last engaged ${m} min ago · ${pointsTodayWords(input.pointsToday).toLowerCase()}`;
  // R14 N4: green for the sentence's own window. A child within it is never quiet (quietIds needs over QUIET_MINUTES).
  const engaged = m <= QUIET_MINUTES;
  return {
    tone: engaged ? "hot" : quiet ? "cold" : "warm",
    mark: null,
    hint: quiet && !engaged ? `${words} · ${QUIETER_THAN_MOST}` : words,
    dot: true,
    notYet: false,
  };
}
