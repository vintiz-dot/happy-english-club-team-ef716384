import * as React from "react";
import { cn } from "@/lib/utils";
import { StatusBadge } from "./StatusBadge";
import { TextLink } from "./TextLink";
import { NAME, TONE_DOT, type ActionSpec, type HeadingLevel, type Tone } from "./shared";

/** A vertical list of dated events, newest or oldest first as the caller orders them. */
export const Timeline = React.forwardRef<HTMLOListElement, React.OlHTMLAttributes<HTMLOListElement>>(
  ({ className, ...rest }, ref) => <ol ref={ref} className={cn("min-w-0", className)} {...rest} />,
);
Timeline.displayName = "Timeline";

export interface TimelineItemProps extends Omit<React.LiHTMLAttributes<HTMLLIElement>, "title"> {
  /** The date as people read it, already formatted: "Tue 12 Nov", "12/11/2026 17:30". */
  date: React.ReactNode;
  /** The same moment as ISO 8601 for the `<time>` element ("2026-11-12" or "2026-11-12T17:30"). */
  dateTime?: string;
  /** What happened: "Payment recorded", "Moved to Flyers A". */
  title: React.ReactNode;
  /** A sentence or two of detail. */
  body?: React.ReactNode;
  /** Colours the marker. Decoration only: give `toneLabel` when the state matters. Default "neutral". */
  tone?: Tone;
  /** The state in words ("Cancelled", "Paid"), shown as a StatusBadge beside the title. */
  toneLabel?: string;
  /** One link or button under the event: a spec ({ label, to }) or your own node. */
  action?: ActionSpec | React.ReactNode;
  /** The title element. Default "h3". */
  as?: HeadingLevel;
}

function isSpec(a: unknown): a is ActionSpec {
  return typeof a === "object" && a !== null && !React.isValidElement(a) && typeof (a as ActionSpec).label === "string";
}

/**
 * One event: a marker on a hairline, the date (caption, tabular), the title,
 * the body and an action. The line stops at the last event.
 */
export const TimelineItem = React.forwardRef<HTMLLIElement, TimelineItemProps>(
  ({ date, dateTime, title, body, tone = "neutral", toneLabel, action, as = "h3", className, ...rest }, ref) => {
    return (
      <li ref={ref} className={cn("group relative min-w-0 pb-8 pl-8 last:pb-0", className)} {...rest}>
        <span
          aria-hidden="true"
          className="absolute bottom-0 left-[5px] top-6 w-px bg-hec-line group-last:hidden"
        />
        <span aria-hidden="true" className={cn("absolute left-0 top-1.5 h-3 w-3 rounded-full", TONE_DOT[tone])} />
        <div className="min-w-0 space-y-1">
          <p className="text-hec-caption font-medium tabular-nums text-hec-ink-soft">
            {dateTime ? <time dateTime={dateTime}>{date}</time> : date}
          </p>
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
            {React.createElement(as, { className: cn(NAME, "text-hec-body font-semibold text-hec-ink") }, title)}
            {toneLabel ? <StatusBadge tone={tone}>{toneLabel}</StatusBadge> : null}
          </div>
          {body ? <div className="text-hec-small text-hec-ink-soft">{body}</div> : null}
          {action ? (
            <div>
              {isSpec(action) ? (
                <TextLink to={action.to} href={action.href} onClick={action.onClick} arrow>
                  {action.label}
                </TextLink>
              ) : (
                action
              )}
            </div>
          ) : null}
        </div>
      </li>
    );
  },
);
TimelineItem.displayName = "TimelineItem";
