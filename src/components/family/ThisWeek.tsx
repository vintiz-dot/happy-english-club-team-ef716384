/**
 * "This week" in a child's portrait: up to three plain facts, each ONLY if the page can read it truthfully from data it
 * already holds (docs/EXPERIENCE_DESIGN_BRIEF.md H1, I6). Never estimated; a fact that cannot be read is left out, and
 * with none to show nothing is drawn.
 *
 * What the parent's home can state today:
 *   - this week's register: lessons marked Present or Late out of every lesson with a register mark this week
 *     (the attendance rows the page reads now carry their date; Aurelia FAM-HOME)
 *   - a lesson note added this week (the newest lesson_overview carries its date)
 * What it cannot, and so leaves out:
 *   - lessons HELD this week: a lesson nobody marked has no attendance row, so "of held" is not knowable here; the
 *     sentence says "lessons attended" out of the marked ones and nothing more
 *   - homework handed in out of set: the page reads no homework
 *   - the teacher's latest approved note with the teacher's name: lesson_overviews carry no teacher and teacher_notes
 *     are not read here
 */
import { CalendarCheck, NotebookPen } from "lucide-react";
import { FamilyBi } from "@/components/family/FamilyBi";
import { dayjs } from "@/lib/date";

export function ThisWeek({
  latestLessonDate,
  formatDay,
  attendance,
}: {
  latestLessonDate: string | null;
  formatDay: (d: string) => string;
  /** the register rows the page holds, with their dates */
  attendance?: Array<{ date: string; status: string }>;
}) {
  const facts: { id: string; icon: typeof CalendarCheck; node: React.ReactNode }[] = [];
  const week = (attendance ?? []).filter((r) => dayjs(r.date).isSame(dayjs(), "isoWeek"));
  if (week.length > 0) {
    const present = week.filter((r) => r.status === "Present" || r.status === "Late").length;
    facts.push({
      id: "att",
      icon: CalendarCheck,
      node: <FamilyBi k="week.attended" vars={{ present, total: week.length }} viClassName="text-hec-caption" />,
    });
  }
  if (latestLessonDate && dayjs(latestLessonDate).isSame(dayjs(), "isoWeek")) {
    facts.push({
      id: "note",
      icon: NotebookPen,
      node: <FamilyBi k="week.lessonNote" vars={{ date: formatDay(latestLessonDate) }} viClassName="text-hec-caption" />,
    });
  }
  if (facts.length === 0) return null;
  return (
    <div className="min-w-0">
      <h3 className="font-display text-hec-h3 font-medium text-hec-ink">
        <FamilyBi k="week.title" viClassName="font-sans text-hec-caption" />
      </h3>
      <ul className="mt-3 space-y-2 text-hec-body text-hec-ink">
        {facts.slice(0, 3).map((f) => {
          const Icon = f.icon;
          return (
            <li key={f.id} className="flex items-start gap-3">
              <Icon className="mt-1 h-4 w-4 shrink-0 text-hec-ink-soft" aria-hidden />
              <span className="min-w-0">{f.node}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
