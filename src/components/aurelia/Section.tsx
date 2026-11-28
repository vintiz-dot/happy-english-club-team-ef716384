import * as React from "react";
import { cn } from "@/lib/utils";
import { NAME, type HeadingLevel } from "./shared";

export interface SectionProps extends Omit<React.HTMLAttributes<HTMLElement>, "title"> {
  /** The section's heading (serif). Without it, give the section an `aria-label`. */
  title?: React.ReactNode;
  /** One sentence under the heading. */
  description?: React.ReactNode;
  /** One quiet action at the heading's right, usually a `TextLink` ("See all"). */
  action?: React.ReactNode;
  /** The heading element. Default "h2". */
  as?: HeadingLevel;
  /**
   * "lg" (default, 24 px serif) for a page's main sections, "md" (20 px) for a
   * section inside an aside or a `Surface`.
   */
  size?: "lg" | "md";
  /** The hairline above the section. Default true; turn it off for the first section under a header. */
  divided?: boolean;
}

/**
 * A titled part of a page. No card: a hairline above and space carry it.
 * Wrap the content in a `Surface` only when it really is a separate object.
 */
export const Section = React.forwardRef<HTMLElement, SectionProps>(
  (
    { title, description, action, as = "h2", size = "lg", divided = true, className, children, ...rest },
    ref,
  ) => {
    const headingId = React.useId();
    const hasHeader = Boolean(title || description || action);
    return (
      <section
        ref={ref}
        aria-labelledby={title ? headingId : undefined}
        className={cn("min-w-0", divided && "border-t border-hec-line pt-6 lg:pt-8", className)}
        {...rest}
      >
        {hasHeader ? (
          <div className="mb-4 flex min-w-0 flex-wrap items-end justify-between gap-x-6 gap-y-2 lg:mb-6">
            <div className="min-w-0 max-w-prose flex-1 space-y-1">
              {title
                ? React.createElement(
                    as,
                    {
                      id: headingId,
                      className: cn(
                        NAME,
                        "font-display font-medium text-hec-ink [[data-hec-scale=young]_&]:font-bold",
                        size === "lg" ? "text-hec-h1" : "text-hec-h2",
                      ),
                    },
                    title,
                  )
                : null}
              {description ? <div className="text-hec-small text-hec-ink-soft">{description}</div> : null}
            </div>
            {action ? <div className="shrink-0">{action}</div> : null}
          </div>
        ) : null}
        {children}
      </section>
    );
  },
);
Section.displayName = "Section";
