import * as React from "react";
import { CloudOff, Hourglass, Inbox, Lock, SearchX, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { ShimmerText } from "@/components/fx/ShimmerText";
import type { HeadingLevel } from "./shared";

/**
 * Why there is nothing to show. Each kind has its own icon and wording, so a
 * filter that matched nothing never reads like an empty class, and a failed
 * read never reads like "nothing to show" (use `ErrorState` for that when a
 * retry exists).
 */
export type EmptyKind = "none" | "filtered" | "processing" | "forbidden" | "failed";

const KIND: Record<EmptyKind, { icon: LucideIcon; title: string; body: string }> = {
  none: { icon: Inbox, title: "Nothing here yet", body: "New items appear here as soon as they are added." },
  filtered: { icon: SearchX, title: "No matching results", body: "Adjust your search or clear a filter." },
  processing: { icon: Hourglass, title: "Preparing now…", body: "Results appear here automatically once ready." },
  forbidden: { icon: Lock, title: "Access restricted", body: "Contact the school office if you need access." },
  failed: { icon: CloudOff, title: "Could not load data", body: "Check your connection and reload the page." },
};

export interface EmptyStateProps extends Omit<React.HTMLAttributes<HTMLDivElement>, "title"> {
  /** Default "none". */
  kind?: EmptyKind;
  /** Overrides the kind's default title. Say what is missing: "No homework this week". */
  title?: React.ReactNode;
  /** Overrides the kind's default sentence. */
  body?: React.ReactNode;
  /** One button or link that resolves it ("Clear filters", "Add a child"). */
  action?: React.ReactNode;
  /** The heading element. Default "h3". */
  as?: HeadingLevel;
  /** Less vertical space, for inside a chart or a small panel. */
  compact?: boolean;
  /**
   * Another icon than the kind's (an open door for "has left"), or `null` for none. Default: the kind's own.
   * (C8-FAM: the family's has-left states needed their own icon and kept a copy of this recipe for it.)
   */
  icon?: LucideIcon | null;
}

/** A calm, centred note in place of content: icon, a serif title, one sentence, one action. */
export const EmptyState = React.forwardRef<HTMLDivElement, EmptyStateProps>(
  ({ kind = "none", title, body, action, as = "h3", compact = false, icon, className, ...rest }, ref) => {
    const spec = KIND[kind];
    const Icon = icon === undefined ? spec.icon : icon;
    return (
      <div
        ref={ref}
        role={kind === "processing" ? "status" : undefined}
        className={cn(
          "mx-auto flex min-w-0 max-w-md flex-col items-center text-center",
          compact ? "gap-2 py-6" : "gap-3 py-12",
          className,
        )}
        {...rest}
      >
        {Icon ? (
          <span
            aria-hidden="true"
            className={cn(
              "mb-1 inline-flex items-center justify-center rounded-full bg-hec-sunken text-hec-ink-soft",
              compact ? "h-10 w-10" : "h-12 w-12",
            )}
          >
            <Icon className="h-5 w-5" />
          </span>
        ) : null}
        {React.createElement(
          as,
          {
            className: cn(
              "min-w-0 whitespace-normal break-words text-balance font-display font-medium text-hec-ink",
              compact ? "text-hec-h3" : "text-hec-h2",
            ),
          },
          kind === "processing" ? <ShimmerText>{title ?? spec.title}</ShimmerText> : (title ?? spec.title),
        )}
        <div className="min-w-0 space-y-2 text-pretty text-hec-small text-hec-ink-soft">{body ?? spec.body}</div>
        {action ? <div className={compact ? "pt-1" : "pt-3"}>{action}</div> : null}
      </div>
    );
  },
);
EmptyState.displayName = "EmptyState";
