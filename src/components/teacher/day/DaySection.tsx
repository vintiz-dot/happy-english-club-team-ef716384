/**
 * A region of the teacher's day: the aurelia `Section` (its layout, hairline, heading id and action slot),
 * with the heading set in the SANS. On these working pages the serif is kept for the page title and the hero
 * lesson's class name only (creative direction, round 4): a region heading is a working label, not a headline.
 *
 * Not a second Section (R4 Minor 11): it renders `Section` and only sets the heading's type. The aurelia
 * Section has no sans option yet; the heading's text is a sans span inside Section's own heading element
 * (see C1-TCH-DAY "Needs the lead" for a `headingTone` prop that would retire this wrapper).
 * Presentational.
 */
import type { ReactNode } from "react";
import { Section } from "@/components/aurelia";

export function DaySection({
  title,
  description,
  action,
  divided = true,
  className,
  children,
  id,
  as = "h2",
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
  return (
    <Section
      id={id}
      as={as}
      size="md"
      divided={divided}
      className={className}
      action={action}
      description={description ? <span className="tabular-nums">{description}</span> : undefined}
      title={<span className="font-sans text-hec-h3 font-semibold">{title}</span>}
    >
      {children}
    </Section>
  );
}
