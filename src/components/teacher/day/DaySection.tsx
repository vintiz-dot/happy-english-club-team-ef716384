/**
 * A section of the teacher's day with a SANS heading. The aurelia `Section`
 * sets every heading in the serif; on these working pages the serif is kept
 * for the page title and the hero lesson's class name only (creative
 * direction, round 4), so the regions below are headed in the sans: a working
 * label, not a headline. Same layout as `Section` (hairline above, heading,
 * a sentence, one quiet action at the right). Presentational.
 */
import { useId, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export function DaySection({
  title,
  description,
  action,
  divided = true,
  className,
  children,
  id,
  as: Heading = "h2",
}: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  /** A hairline above (default true). */
  divided?: boolean;
  className?: string;
  children?: ReactNode;
  id?: string;
  as?: "h2" | "h3";
}) {
  const headingId = useId();
  return (
    <section id={id} aria-labelledby={headingId} className={cn("min-w-0", divided && "border-t border-hec-line pt-6", className)}>
      <div className="mb-4 flex min-w-0 flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div className="min-w-0 max-w-prose flex-1 space-y-1">
          <Heading
            id={headingId}
            className="min-w-0 whitespace-normal break-words text-hec-h3 font-semibold text-hec-ink [hyphens:none]"
          >
            {title}
          </Heading>
          {description ? <div className="text-hec-small tabular-nums text-hec-ink-soft">{description}</div> : null}
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
      {children}
    </section>
  );
}
