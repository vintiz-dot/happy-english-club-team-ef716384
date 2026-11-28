/**
 * "This week" in a child's portrait band: one plain fact, ONLY if the page can read it truthfully from data it already
 * holds (docs/EXPERIENCE_DESIGN_BRIEF.md H1, I6). Never estimated; a fact that cannot be read is left out.
 *
 * What it states:
 *   - this week's register: lessons marked Present or Late out of every HELD lesson with a register mark this week
 *     (round 3: a scheduled lesson's seeded mark never counts; the week is Monday-Sunday on the Hanoi clock)
 * Round 3: the "note from the lesson on {date}" line is gone from here: "The latest lesson", right below, states that
 * date with the note itself, and the report says a fact once.
 * With no held lesson marked this week, and the register read having succeeded, it says so in one line, worded by
 * what was read: no marks and no note, no marks (a note this week is below), or, when the family's read may be missing
 * lessons, that the register may be incomplete. With the register read failed it says nothing (the register part
 * below shows the failure).
 * What it cannot, and so leaves out:
 *   - lessons HELD this week: a lesson nobody marked has no attendance row, so the sentence counts marked lessons
 *   - homework handed in out of set: the page reads no homework
 */
import { CalendarCheck } from "lucide-react";
import { FamilyBi } from "@/components/family/FamilyBi";
import { dayjs, todayKey } from "@/lib/date";
import { familyCopy } from "@/lib/copy/family";

/**
 * Is a calendar date ("2026-11-24") in this Monday-to-Sunday week on the Hanoi clock (R2 Minor 2: `dayjs()` alone is
 * the device's clock; a phone set to another zone could put Monday's lesson outside "this week" for hours).
 */
function inHanoiWeek(d: string): boolean {
  const monday = dayjs(todayKey()).startOf("isoWeek").format("YYYY-MM-DD");
  const sunday = dayjs(monday).add(6, "day").format("YYYY-MM-DD");
  const day = String(d).slice(0, 10);
  return day >= monday && day <= sunday;
}

export function ThisWeek({
  latestLessonDate,
  attendance,
  mayBeShort = false,
}: {
  latestLessonDate: string | null;
  /** the register rows the page holds (held lessons only), with their dates; undefined when the register read failed */
  attendance?: Array<{ date: string; status: string }>;
  /** some lessons may be hidden from the family's read: never say "no register marks" as if complete */
  mayBeShort?: boolean;
}) {
  const facts: { id: string; icon: typeof CalendarCheck; node: React.ReactNode }[] = [];
  const week = (attendance ?? []).filter((r) => inHanoiWeek(r.date));
  if (week.length > 0) {
    const present = week.filter((r) => r.status === "Present" || r.status === "Late").length;
    facts.push({
      id: "att",
      icon: CalendarCheck,
      node:
        week.length === 1 ? (
          <FamilyBi k="week.attendedOne" vars={{ present }} viClassName="text-hec-caption" />
        ) : (
          <FamilyBi k="week.attended" vars={{ present, total: week.length }} viClassName="text-hec-caption" />
        ),
    });
  }
  if (facts.length === 0 && attendance === undefined) return null;
  const noteThisWeek = !!latestLessonDate && inHanoiWeek(latestLessonDate);
  const emptyKey = mayBeShort ? "week.nothingMaybe" : noteThisWeek ? "week.noMarks" : "week.nothing";

  return (
    <div className="min-w-0">
      <h3 className="text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft">
        {/* a short English label may be uppercase; the Vietnamese after it is not */}
        <span>{familyCopy["week.title"].en}</span>
        <span lang="vi" className="normal-case tracking-normal font-normal text-hec-ink-faint"> · {familyCopy["week.title"].vi}</span>
      </h3>
      {facts.length === 0 ? (
        <p className="mt-2 text-hec-small text-hec-ink-soft">
          <FamilyBi k={emptyKey} viClassName="text-hec-caption" />
        </p>
      ) : (
        <ul className="mt-2 space-y-2 text-hec-body text-hec-ink">
          {facts.map((f) => {
            const Icon = f.icon;
            return (
              <li key={f.id} className="flex items-start gap-3">
                <Icon className="mt-1 h-4 w-4 shrink-0 text-hec-ink-soft" aria-hidden />
                <span className="min-w-0">{f.node}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
