/**
 * Compact editorial header at the top of a child's parent page /r/<token> (rebuilt 21 Dec 2026).
 * Keeps identity, class, and honest monthly counts crisp and above the fold so the active guide
 * card and #1 priority Homework card are immediately visible on mobile.
 */
import { Check } from "lucide-react";
import { SchoolMark } from "@/components/auth/SchoolMark";
import { StatusBadge } from "@/components/aurelia";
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

export function ParentWelcome({
  summary,
  name,
  compact = false,
  statusPill,
}: {
  summary: ParentSummary | null;
  name: string | null;
  /** Compact mode keeps child identity, class and stats in one tight mobile band. */
  compact?: boolean;
  /** Optional quiet status badge ("App & alerts on") once setup is complete. */
  statusPill?: "all" | "app" | null;
}) {
  const shown = summary?.name ?? name;

  if (compact) {
    const statLine = summary
      ? [
          summary.monthLessons > 0 ? `${summary.monthLessons} buổi tháng này` : "",
          summary.monthPoints > 0 ? `${summary.monthPoints} điểm` : "",
          summary.lessons > 0 ? `${summary.lessons} báo cáo` : "",
        ].filter(Boolean).join(" · ")
      : "";
    return (
      <header className="space-y-1.5 pt-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <SchoolMark size="sm" />
            <p className={cn(EYEBROW, "min-w-0 break-words")}>
              HEC{summary?.classes.length ? ` · ${summary.classes.join(", ")}` : ""}
            </p>
          </div>
          {statusPill === "all" ? (
            <StatusBadge tone="success" icon={Check} className="shrink-0">
              <span lang="vi">App &amp; thông báo</span>
            </StatusBadge>
          ) : statusPill === "app" ? (
            <StatusBadge tone="success" icon={Check} className="shrink-0">
              <span>App</span>
            </StatusBadge>
          ) : null}
        </div>
        <h1 className={cn(NAME, "font-display text-hec-h1 font-medium leading-tight text-hec-ink break-words")}>
          {shown ?? <><span lang="vi">Báo cáo buổi học</span> · Class reports</>}
        </h1>
        {statLine ? (
          <p className="text-hec-caption tabular-nums text-hec-ink-soft" lang="vi">{statLine}</p>
        ) : null}
      </header>
    );
  }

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
