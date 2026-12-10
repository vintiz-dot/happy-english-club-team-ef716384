/**
 * A line for parents: the Vietnamese first, the English beneath it in small soft type (as ParentAlerts writes its
 * lines; parents read the Vietnamese, the English is there for the child and for families who prefer it).
 */
import { cn } from "@/lib/utils";

export function ParentBi({ vi, en, className, enClassName }: { vi: string; en: string; className?: string; enClassName?: string }) {
  return (
    <span className={cn("block", className)}>
      <span lang="vi" className="block">{vi}</span>
      <span className={cn("block text-hec-small text-hec-ink-soft", enClassName)}>{en}</span>
    </span>
  );
}
