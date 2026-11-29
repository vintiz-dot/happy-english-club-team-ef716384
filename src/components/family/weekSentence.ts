/**
 * The family home's sentence about a child's week, and the one rule for "may the register be incomplete?"
 * (Aurelia FAM-HOME round 4). Pure: no React, no data access, no clock (the caller filters the week).
 *
 * `registerFraming` is the ONE place that decides whether a count of lessons may be presented as the whole register.
 * The band's week sentence (ThisWeek) and the register (AttendanceStrip) both read it, so they cannot disagree: when
 * lessons may be hidden from the family's read (an enrolment with an end date; see registerMayBeShort in
 * pages/FamilyDashboard.tsx), every count says "shown" and the caveat line stands beside it, in both languages.
 *
 * `weekSentence` builds one or two plain, true sentences from facts the page already holds: this week's register rows
 * (held lessons only) and whether the latest approved class note is from this week. No adjective about the child, no
 * judgement from attendance, nothing a row does not support. Branches (also listed in status/FAM-HOME.md, Round 4):
 *   register read failed                      -> no register sentence (the register part shows the failure)
 *   0 marks, complete                         -> "No lessons have been marked for {name} yet this week."
 *   0 marks, may be short                     -> "No lessons to show for {name} yet this week." + caveat
 *   1 mark attended, complete / short         -> "This week {name} attended the lesson on {day}." / "... the one lesson shown ..."
 *   1 mark not attended, complete / short     -> "This week the register for {day} marks {name} as absent|excused." / "The one lesson shown ..."
 *   2+ marks, may be short                    -> "{name} attended {a} of the {n} lessons shown for this week." + caveat
 *   2 marks, both attended                    -> "{name} attended both lessons marked so far this week."
 *   3+ marks, all attended                    -> "{name} attended all {n} lessons marked so far this week."
 *   2+ marks, none attended                   -> "{name} attended none of the {n} lessons marked so far this week."
 *   2+ marks, some attended                   -> "{name} attended {a} of the {n} lessons marked so far this week."
 *   + when the latest note is from this week  -> "A class note from the lesson on {day} is below."
 *     (round 5: the band no longer asks for this line, ThisWeek passes noteDay null: the lesson part right under the
 *     band says the same, R4 Minor 7)
 *   nothing at all to say                     -> null
 * Round 5: the caveat is the band's own wording (no "list" there), and names a failed read as a failed read.
 * Attended = Present or Late, as everywhere on the page.
 */
import { familyCopy, type FamilyCopyKey } from "@/lib/copy/family";
import { fill } from "@/lib/copy/student";
import { dayEn, dayVi } from "@/components/family/familyDates";

export interface BiLine {
  en: string;
  vi: string;
}

function line(k: FamilyCopyKey, en: Record<string, string | number>, vi?: Record<string, string | number>): BiLine {
  return { en: fill(familyCopy[k].en, en), vi: fill(familyCopy[k].vi, vi ?? en) };
}

export interface RegisterFraming {
  /** true: the counts may be presented as the whole register */
  complete: boolean;
  /** the caveat to set beside any count when not complete */
  caveat: BiLine | null;
}

/**
 * Why the register may be short (round 5, R4-FAMILY-HOME Minor 2):
 *   "ended"   an enrolment with an end date reaches into the window (that class's lessons may be hidden)
 *   "unread"  the enrolments could not be read, so the page cannot tell whether anything is missing
 */
export type ShortCause = "ended" | "unread";

export interface FramingOptions {
  /** why it may be short; unknown = "ended", the wording before round 5 */
  cause?: ShortCause | null;
  /** where the caveat stands: under the band's sentence (no list there) or under the register's list */
  where?: "band" | "list";
  /** the child's given name, for the caveat's sentence */
  name?: string;
}

/**
 * The one rule: a register that may be short is never presented as complete, anywhere on the page. Round 5: the
 * caveat is true where it stands: in the band it does not say "this list" (there is none), and when the enrolments
 * read FAILED it says the page could not check, instead of blaming a class the child left.
 */
export function registerFraming(mayBeShort: boolean | null | undefined, opts: FramingOptions = {}): RegisterFraming {
  const complete = mayBeShort !== true;
  if (complete) return { complete, caveat: null };
  const en = { name: opts.name ?? "your child" };
  const vi = { name: opts.name ?? "con" };
  if (opts.cause === "unread") return { complete, caveat: line("att.mayBeShortUnread", en, vi) };
  if (opts.where === "band") return { complete, caveat: line("att.mayBeShortBand", en, vi) };
  return { complete, caveat: line("att.mayBeShort", {}) };
}

/** A Vietnamese name is family name first, given name last ("Lê Bảo Châu" is Châu). */
export function givenName(fullName: string): string {
  const words = String(fullName).trim().split(/\s+/).filter(Boolean);
  return words.length ? words[words.length - 1] : String(fullName);
}

export function isAttended(status: string): boolean {
  return status === "Present" || status === "Late";
}

function markWords(status: string): { en: string; vi: string } {
  if (status === "Absent") return { en: familyCopy["week.mark.Absent"].en, vi: familyCopy["week.mark.Absent"].vi };
  if (status === "Excused") return { en: familyCopy["week.mark.Excused"].en, vi: familyCopy["week.mark.Excused"].vi };
  return { en: status.toLowerCase(), vi: status.toLowerCase() };
}

export interface WeekInput {
  /** the child's full name; the sentence uses the given name */
  fullName: string;
  /** this week's register rows (held lessons only); null when the register read failed */
  marks: Array<{ date: string; status: string }> | null;
  /** the family's read may be missing lessons */
  mayBeShort: boolean;
  /** why (round 5); unset = "ended" */
  shortCause?: ShortCause | null;
  /** the latest approved class note's lesson date, ONLY when it falls in this week; else null */
  noteDay: string | null;
}

export interface WeekSentence {
  lines: BiLine[];
  /** the caveat line to show beside the count, or null */
  caveat: BiLine | null;
}

export function weekSentence({ fullName, marks, mayBeShort, shortCause = null, noteDay }: WeekInput): WeekSentence | null {
  const name = givenName(fullName);
  // the band's caveat: no "list" here (round 5)
  const framing = registerFraming(mayBeShort, { cause: shortCause, where: "band", name });
  const lines: BiLine[] = [];

  if (marks) {
    const sorted = [...marks].sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0));
    const n = sorted.length;
    const a = sorted.filter((m) => isAttended(m.status)).length;
    if (n === 0) {
      lines.push(line(framing.complete ? "week.s.empty" : "week.s.emptyShown", { name }));
    } else if (n === 1) {
      const m = sorted[0];
      if (isAttended(m.status)) {
        lines.push(line(framing.complete ? "week.s.one" : "week.s.shownOne", { name, day: dayEn(m.date) }, { name, day: dayVi(m.date) }));
      } else {
        const w = markWords(m.status);
        lines.push(
          line(
            framing.complete ? "week.s.oneMarked" : "week.s.shownOneMarked",
            { name, day: dayEn(m.date), mark: w.en },
            { name, day: dayVi(m.date), mark: w.vi },
          ),
        );
      }
    } else if (!framing.complete) {
      lines.push(line("week.s.shown", { name, a, n }));
    } else if (a === n) {
      lines.push(n === 2 ? line("week.s.both", { name }) : line("week.s.all", { name, n }));
    } else if (a === 0) {
      lines.push(line("week.s.none", { name, n }));
    } else {
      lines.push(line("week.s.some", { name, a, n }));
    }
  }

  if (noteDay) lines.push(line("week.s.note", { day: dayEn(noteDay) }, { day: dayVi(noteDay) }));
  if (lines.length === 0) return null;
  return { lines, caveat: marks ? framing.caveat : null };
}
