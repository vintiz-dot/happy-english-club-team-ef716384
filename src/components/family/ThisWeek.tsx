/**
 * "This week" in a child's portrait band: one warm, true sentence about the child's week (docs/EXPERIENCE_DESIGN_BRIEF.md
 * H1, I6: "Minh attended both lessons this week."), built by `weekSentence` (./weekSentence.ts, pure, every branch
 * listed there) from the register rows the page already holds and the latest approved note's date. Never estimated.
 *
 * Round 4 (R3 Major 1): the band and the register below share ONE rule for "may the register be incomplete?"
 * (`registerFraming`). When it may be, the sentence counts the lessons SHOWN and the caveat line stands right under it
 * in both languages, as it does under the register; the band never presents a possibly short register as the week.
 * The week is Monday-Sunday on the Hanoi clock (todayKey). With the register read failed it states only the note, or
 * nothing (the register part below shows the failure).
 */
import { dayjs, todayKey } from "@/lib/date";
import { familyCopy } from "@/lib/copy/family";
import { weekSentence, type ShortCause } from "@/components/family/weekSentence";
import { cn } from "@/lib/utils";

/**
 * Is a calendar date ("2026-11-24") in this Monday-to-Sunday week on the Hanoi clock (R2 Minor 2: `dayjs()` alone is
 * the device's clock; a phone set to another zone could put Monday's lesson outside "this week" for hours).
 */
export function inHanoiWeek(d: string): boolean {
  const monday = dayjs(todayKey()).startOf("isoWeek").format("YYYY-MM-DD");
  const sunday = dayjs(monday).add(6, "day").format("YYYY-MM-DD");
  const day = String(d).slice(0, 10);
  return day >= monday && day <= sunday;
}

export function ThisWeek({
  fullName,
  latestLessonDate,
  attendance,
  mayBeShort = false,
  shortCause = null,
  className,
}: {
  /** why the register may be short (round 5): "unread" = the enrolments could not be read */
  shortCause?: ShortCause | null;
  /** the child's full name (the sentence uses the given name) */
  fullName: string;
  latestLessonDate: string | null;
  /** the register rows the page holds (held lessons only), with their dates; undefined when the register read failed */
  attendance?: Array<{ date: string; status: string }>;
  /** some lessons may be hidden from the family's read */
  mayBeShort?: boolean;
  className?: string;
}) {
  const sentence = weekSentence({
    fullName,
    marks: attendance ? attendance.filter((r) => inHanoiWeek(r.date)) : null,
    mayBeShort,
    shortCause,
    // Round 5 (R4 Minor 7): no "A class note from the lesson on {day} is below." here: the lesson part right under the
    // band opens with the same fact, so the first screen said it twice. `latestLessonDate` stays in the props.
    noteDay: null,
  });
  void latestLessonDate;
  if (!sentence) return null;

  return (
    <div className={cn("min-w-0", className)}>
      <p className="text-hec-caption font-medium text-hec-ink-soft">
        {/* Vietnamese first (never uppercase); a short English label after it may be uppercase */}
        <span lang="vi">{familyCopy["week.title"].vi}</span>
        <span className="font-normal uppercase tracking-wider text-hec-ink-faint"> · {familyCopy["week.title"].en}</span>
      </p>
      <div className="mt-3 max-w-prose space-y-3">
        {sentence.lines.map((l, i) => (
          <p key={i} className={cn("text-pretty", i === 0 ? "text-hec-body font-medium text-hec-ink" : "text-hec-body text-hec-ink")}>
            <span lang="vi">{l.vi}</span>
            <span className="mt-1 block text-hec-small font-normal text-hec-ink-soft">
              {l.en}
            </span>
          </p>
        ))}
        {sentence.caveat ? (
          <p className="text-pretty text-hec-small text-hec-ink-soft">
            <span lang="vi">{sentence.caveat.vi}</span>
            <span className="mt-1 block text-hec-caption text-hec-ink-faint">
              {sentence.caveat.en}
            </span>
          </p>
        ) : null}
      </div>
    </div>
  );
}
