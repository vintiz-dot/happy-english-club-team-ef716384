import * as React from "react";
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { TextReveal } from "@/components/fx/TextReveal";
import { EYEBROW, FOCUS, NAME, type HeadingLevel } from "./shared";

/** One step of the breadcrumb trail. The last step is the current page and is not a link. */
export interface BreadcrumbStep {
  label: string;
  /** In-app route (react-router `Link`). */
  to?: string;
  /** Plain link. */
  href?: string;
}

export interface PageHeaderProps extends Omit<React.HTMLAttributes<HTMLElement>, "title"> {
  /** Short line above the title ("Finance", "Term 2"). English labels only are set in capitals. */
  eyebrow?: React.ReactNode;
  /** The page title, in the serif. A child's name is welcome here: it wraps, never truncates. */
  title: React.ReactNode;
  /** One or two sentences under the title. */
  description?: React.ReactNode;
  /** Quiet facts beside the description: "Updated 09:40", "12 children". */
  meta?: React.ReactNode;
  /**
   * Buttons. On a phone they wrap under the title and each one is full width
   * (the primary action first); from `sm` they sit in a row, from `lg` to the right.
   */
  actions?: React.ReactNode;
  /**
   * Where the actions sit from `lg`. "beside" (default): to the right of the title, as before. "below": on their own
   * row under the meta, aligned left with it, so a long record name (a child, a teacher, a class) has the full
   * measure instead of being squeezed into a narrow column beside the buttons (C2, R5 Major P1). Phone and tablet
   * are the same in both: the actions wrap under the title.
   * "title" (C9 lead, R12-LI-AUTH Voices): on the title's own line, at the right of the page, at every width (they wrap
   * under it only when the line is too narrow). For one small action about the page as a whole, such as Refresh.
   */
  actionsPlacement?: "beside" | "below" | "title";
  /** A trail of parent pages, shown above everything else. */
  breadcrumb?: BreadcrumbStep[];
  /** "display" (default, 28-40 px) or "hero" (36-56 px; one per landing page at most). */
  size?: "display" | "hero";
  /** Masked word entrance on hero titles (< 320 ms). Defaults to true when `size === "hero"` and `title` is a string. */
  revealTitle?: boolean;
  /** The heading element. Default "h1". */
  as?: HeadingLevel;
}

function Crumbs({ steps }: { steps: BreadcrumbStep[] }) {
  return (
    <nav aria-label="Breadcrumb" className="-mt-2">
      <ol className="flex flex-wrap items-center gap-x-1 text-hec-small text-hec-ink-soft">
        {steps.map((step, i) => {
          const last = i === steps.length - 1;
          const linkClass = cn(
            "inline-flex min-h-hec-target items-center rounded-hec-sm underline-offset-4 transition-colors duration-hec-hover ease-hec hover:text-hec-ink hover:underline",
            FOCUS,
          );
          let node: React.ReactNode;
          if (last) {
            node = (
              <span aria-current="page" className="inline-flex min-h-hec-target items-center font-medium text-hec-ink">
                {step.label}
              </span>
            );
          } else if (step.to !== undefined) {
            node = (
              <Link to={step.to} className={linkClass}>
                {step.label}
              </Link>
            );
          } else if (step.href !== undefined) {
            node = (
              <a href={step.href} className={linkClass}>
                {step.label}
              </a>
            );
          } else {
            node = <span className="inline-flex min-h-hec-target items-center">{step.label}</span>;
          }
          return (
            <li key={`${i}-${step.label}`} className="flex min-w-0 items-center gap-1">
              {node}
              {!last ? <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-hec-ink-faint" /> : null}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/**
 * The top of a page: eyebrow, serif title, description, meta and actions.
 * Hierarchy comes from type and space, not from a box: there is no card here.
 */
export const PageHeader = React.forwardRef<HTMLElement, PageHeaderProps>(
  (
    {
      eyebrow,
      title,
      description,
      meta,
      actions,
      actionsPlacement = "beside",
      breadcrumb,
      size = "display",
      revealTitle,
      as = "h1",
      className,
      ...rest
    },
    ref,
  ) => {
    const titleRow = actionsPlacement === "title" && !!actions;
    const below = actionsPlacement === "below" || titleRow;
    const shouldReveal = (revealTitle ?? size === "hero") && typeof title === "string";
    const renderedTitle = shouldReveal ? <TextReveal text={title} /> : title;
    return (
      <header ref={ref} className={cn("min-w-0 space-y-4", className)} {...rest}>
        {breadcrumb && breadcrumb.length > 0 ? <Crumbs steps={breadcrumb} /> : null}
        <div
          className={cn(
            "flex min-w-0 flex-col",
            below ? "gap-5" : "gap-6 lg:flex-row lg:items-end lg:justify-between",
          )}
        >
          <div className={cn("min-w-0 space-y-2", !titleRow && "max-w-3xl")}>
            {eyebrow ? <p className={EYEBROW}>{eyebrow}</p> : null}
            {titleRow ? (
              <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-2">
                {React.createElement(
                  as,
                  {
                    className: cn(
                      NAME,
                      "min-w-0 font-display font-medium text-hec-ink [[data-hec-scale=young]_&]:font-bold",
                      size === "hero" ? "text-hec-hero" : "text-hec-display",
                    ),
                  },
                  title,
                )}
                <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
              </div>
            ) : (
              React.createElement(
                as,
                {
                  className: cn(
                    NAME,
                    "font-display font-medium text-hec-ink [[data-hec-scale=young]_&]:font-bold",
                    size === "hero" ? "text-hec-hero" : "text-hec-display",
                  ),
                },
                renderedTitle,
              )
            )}
            {description ? (
              <div className="max-w-prose pt-1 text-hec-body text-hec-ink-soft">{description}</div>
            ) : null}
            {meta ? (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-hec-small tabular-nums text-hec-ink-soft">
                {meta}
              </div>
            ) : null}
          </div>
          {actions && !titleRow ? (
            <div
              className={cn(
                "flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center [&>*]:w-full sm:[&>*]:w-auto",
                below ? "sm:justify-start" : "lg:shrink-0 lg:justify-end",
              )}
            >
              {actions}
            </div>
          ) : null}
        </div>
      </header>
    );
  },
);
PageHeader.displayName = "PageHeader";
