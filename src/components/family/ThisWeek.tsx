/**
 * "This week" in a child's portrait band: up to two plain one-line facts, each ONLY if the page can read it truthfully
 * from data it already holds (docs/EXPERIENCE_DESIGN_BRIEF.md H1, I6). Never estimated; a fact that cannot be read
 * is left out.
 *
 * What the parent's home can state today:
 *   - this week's register: lessons marked Present or Late out of every lesson with a register mark this week (the
 *     marks are read through their lesson: held or scheduled, never cancelled, never in the future; Aurelia FAM-HOME r2)
 *   - a note from a lesson this week (the newest lesson_overview carries the LESSON's date, not when it was written)
 * With neither, and the register read having succeeded, it says so in one line ("No register marks or lesson notes
 * yet this week."): that is what the page read. With the register read failed it says nothing (the register part
 * below shows the failure).
 * What it cannot, and so leaves out:
 *   - lessons HELD this week: a lesson nobody marked has no attendance row, so the sentence counts marked lessons
 *   - homework handed in out of set: the page reads no homework
 */
import { CalendarCheck, NotebookPen } from "lucide-react";
import { FamilyBi } from "@/components/family/FamilyBi";
import { dayEn, dayVi } from "@/components/family/familyDates";
import { dayjs } from "@/lib/date";
import { familyCopy } from "@/lib/copy/family";

export function ThisWeek({
  latestLessonDate,
  attendance,
}: {
  latestLessonDate: string | null;
  /** the register rows the page holds, with their dates; undefined when the register read failed */
  attendance?: Array<{ date: string; status: string }>;
}) {
  const facts: { id: string; icon: typeof CalendarCheck; node: React.ReactNode }[] = [];
  const week = (attendance ?? []).filter((r) => dayjs(r.date).isSame(dayjs(), "isoWeek"));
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
  if (latestLessonDate && dayjs(latestLessonDate).isSame(dayjs(), "isoWeek")) {
    facts.push({
      id: "note",
      icon: NotebookPen,
      node: (
        <FamilyBi
          k="week.lessonNote"
          vars={{ date: dayEn(latestLessonDate) }}
          viVars={{ date: dayVi(latestLessonDate) }}
          viClassName="text-hec-caption"
        />
      ),
    });
  }
  if (facts.length === 0 && attendance === undefined) return null;

  return (
    <div className="min-w-0">
      <h3 className="text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft">
        {/* a short English label may be uppercase; the Vietnamese after it is not */}
        <span>{familyCopy["week.title"].en}</span>
        <span lang="vi" className="normal-case tracking-normal font-normal text-hec-ink-faint"> · {familyCopy["week.title"].vi}</span>
      </h3>
      {facts.length === 0 ? (
        <p className="mt-2 text-hec-small text-hec-ink-soft">
          <FamilyBi k="week.nothing" viClassName="text-hec-caption" />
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
