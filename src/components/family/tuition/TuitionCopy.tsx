/**
 * Parent tuition wording: English with the Vietnamese beneath (same shape as FamilyBi, for the tuition page's own copy file).
 */
import { cn } from "@/lib/utils";
import { fill } from "@/lib/copy/student";
import { familyTuitionCopy, type FamilyTuitionCopyKey } from "@/lib/copy/familyTuition";
import { InkCheck } from "@/components/fx/InkCheck";

export function TuitionBi({
  k,
  vars,
  viVars,
  className,
  inline = false,
}: {
  k: FamilyTuitionCopyKey;
  vars?: Record<string, string | number>;
  /** Values for the Vietnamese line when they differ (a month as "11/2026", not "November 2026"). */
  viVars?: Record<string, string | number>;
  className?: string;
  /**
   * C6 FAM (R9 Minor 7): the Vietnamese on the SAME line after a dot, in caption size (a short label such as the line
   * above the child's name, which must not cost the figure a line at 200 % zoom).
   */
  inline?: boolean;
}) {
  const entry = familyTuitionCopy[k];
  if (inline) {
    return (
      <span className={className}>
        <span>{fill(entry.en, vars)}</span>
        <span lang="vi" className="text-hec-caption font-normal text-hec-ink-faint">
          {" · "}
          {fill(entry.vi, viVars ? { ...(vars ?? {}), ...viVars } : vars)}
        </span>
      </span>
    );
  }
  return (
    <span className={cn("inline-block", className)}>
      <span>{fill(entry.en, vars)}</span>
      <span lang="vi" className="block text-hec-small font-normal text-hec-ink-soft">
        {fill(entry.vi, viVars ? { ...(vars ?? {}), ...viVars } : vars)}
      </span>
    </span>
  );
}

/** Shown only when the page already holds a payment recorded for the month. One line and a tick drawn once; nothing else. */
export function ReceivedWithThanks() {
  return (
    <div className="flex items-start gap-2 text-hec-body text-hec-ink">
      <InkCheck className="mt-0.5 text-hec-leaf" />
      <TuitionBi k="tuition.received" />
    </div>
  );
}
