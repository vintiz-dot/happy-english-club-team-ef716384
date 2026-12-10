/**
 * The top of a child's parent page /r/<token>: whose page it is, and the child's month in plain numbers (owner,
 * 10 Dec 2026: the report should build affinity for the school, honestly). The school's mark, the child's name as the
 * heading, one warm line on how a report is made, and up to three figures read from the child's own approved reports
 * (parent_link_summary, 20261210170000): lessons joined this month, points this month, reports so far.
 *
 * Honest by construction: a figure is drawn only when it is above zero, nothing is compared with another child, and
 * nothing counts down or warns of losing anything. The numbers are the teacher-approved reports', not estimates.
 */
import { SchoolMark } from "@/components/auth/SchoolMark";
import { EYEBROW, NAME } from "@/components/aurelia/shared";
import { cn } from "@/lib/utils";
import type { ParentSummary } from "@/lib/parentSignup";
import { ParentBi } from "./ParentBi";

function Figure({ value, vi, en }: { value: number; vi: string; en: string }) {
  return (
    <li className="min-w-0 flex-1 rounded-hec-md border border-hec-line bg-hec-raised px-3 py-2 text-center">
      <span className="block font-display text-hec-h2 font-medium tabular-nums text-hec-ink">{value}</span>
      <ParentBi className="text-hec-caption text-hec-ink" enClassName="text-hec-caption" vi={vi} en={en} />
    </li>
  );
}

export function ParentWelcome({ summary, name }: { summary: ParentSummary | null; name: string | null }) {
  const shown = summary?.name ?? name;
  const figures = summary
    ? [
        summary.monthLessons > 0 ? <Figure key="l" value={summary.monthLessons} vi="buổi học tháng này" en={summary.monthLessons === 1 ? "lesson this month" : "lessons this month"} /> : null,
        summary.monthPoints > 0 ? <Figure key="p" value={summary.monthPoints} vi="điểm thưởng tháng này" en={summary.monthPoints === 1 ? "point this month" : "points this month"} /> : null,
        summary.lessons > 0 ? <Figure key="r" value={summary.lessons} vi="báo cáo đến nay" en={summary.lessons === 1 ? "report so far" : "reports so far"} /> : null,
      ].filter(Boolean)
    : [];
  return (
    <header className="space-y-4 text-center">
      <div className="flex flex-col items-center gap-2">
        <SchoolMark size="md" />
        <p className={EYEBROW}>Happy English Club{summary?.classes.length ? ` · ${summary.classes.join(", ")}` : ""}</p>
      </div>
      <h1 className={cn(NAME, "font-display text-hec-display font-medium text-hec-ink")}>
        {shown ? (
          <>
            <span lang="vi" className="block">{`Báo cáo buổi học của ${shown}`}</span>
            <span className="block font-display text-hec-h3 text-hec-ink-soft">{`${shown}'s class reports`}</span>
          </>
        ) : (
          <>
            <span lang="vi" className="block">Báo cáo buổi học</span>
            <span className="block font-display text-hec-h3 text-hec-ink-soft">Class reports</span>
          </>
        )}
      </h1>
      <ParentBi
        className="text-hec-body text-hec-ink"
        vi="Sau mỗi buổi học, thầy cô ghi lại lớp đã học gì và con tiến bộ thế nào, rồi đọc lại trước khi gửi đến phụ huynh."
        en="After every lesson the teachers write down what the class did and how your child got on, and read it through before it reaches you."
      />
      {figures.length ? <ul className="flex gap-2" aria-label="This month in numbers">{figures}</ul> : null}
    </header>
  );
}
