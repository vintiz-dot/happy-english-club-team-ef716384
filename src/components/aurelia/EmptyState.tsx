import * as React from "react";
import { CloudOff, Hourglass, Inbox, Lock, SearchX, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import type { HeadingLevel } from "./shared";

/**
 * Why there is nothing to show. Each kind has its own icon and wording, so a
 * filter that matched nothing never reads like an empty class, and a failed
 * read never reads like "nothing to show" (use `ErrorState` for that when a
 * retry exists).
 */
export type EmptyKind = "none" | "filtered" | "processing" | "forbidden" | "failed";

const KIND: Record<EmptyKind, { icon: LucideIcon; title: string; body: string }> = {
  none: { icon: Inbox, title: "Nothing here yet", body: "When there is something to show, it will appear here." },
  filtered: { icon: SearchX, title: "Nothing matches", body: "Try a different search or clear a filter." },
  processing: { icon: Hourglass, title: "Still being prepared", body: "This appears here as soon as it is ready." },
  forbidden: { icon: Lock, title: "Not available to you", body: "Ask the school office if you think you should see this." },
  failed: { icon: CloudOff, title: "This could not be loaded", body: "Check the connection and open the page again." },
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
}

/** A calm, centred note in place of content: icon, a serif title, one sentence, one action. */
export const EmptyState = React.forwardRef<HTMLDivElement, EmptyStateProps>(
  ({ kind = "none", title, body, action, as = "h3", compact = false, className, ...rest }, ref) => {
    const spec = KIND[kind];
    const Icon = spec.icon;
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
        <span
          aria-hidden="true"
          className={cn(
            "mb-1 inline-flex items-center justify-center rounded-full bg-hec-sunken text-hec-ink-soft",
            compact ? "h-10 w-10" : "h-12 w-12",
          )}
        >
          <Icon className="h-5 w-5" />
        </span>
        {React.createElement(
          as,
          {
            className: cn(
              "min-w-0 whitespace-normal break-words text-balance font-display font-medium text-hec-ink",
              compact ? "text-hec-h3" : "text-hec-h2",
            ),
          },
          title ?? spec.title,
        )}
        <div className="text-hec-small text-hec-ink-soft">{body ?? spec.body}</div>
        {action ? <div className={compact ? "pt-1" : "pt-3"}>{action}</div> : null}
      </div>
    );
  },
);
EmptyState.displayName = "EmptyState";
