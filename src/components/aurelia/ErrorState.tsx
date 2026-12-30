import * as React from "react";
import { CircleAlert, RotateCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { ErrorShake } from "@/components/fx/ErrorShake";
import { TextSwap } from "@/components/fx/TextSwap";
import { FOCUS, type HeadingLevel } from "./shared";

export interface ErrorStateProps extends Omit<React.HTMLAttributes<HTMLDivElement>, "title"> {
  /** What failed, in words: "The register could not be loaded". */
  title: React.ReactNode;
  /** What the person can do, or what is safe. Never a stack trace or an error code alone. */
  body?: React.ReactNode;
  /** Shows the retry button. Pass the refetch the screen already has. */
  onRetry?: () => void;
  /** While true the button says `retryingLabel` and is disabled. */
  retrying?: boolean;
  /** Default "Try again". */
  retryLabel?: string;
  /** Default "Trying again…". */
  retryingLabel?: string;
  /** The heading element. Default "h3". */
  as?: HeadingLevel;
}

/**
 * A read that failed, said plainly: `role="alert"`, a danger panel with an
 * icon and words, and a retry where one exists. Use it instead of an empty
 * state whenever the data did not arrive.
 */
export const ErrorState = React.forwardRef<HTMLDivElement, ErrorStateProps>(
  (
    {
      title,
      body,
      onRetry,
      retrying = false,
      retryLabel = "Try again",
      retryingLabel = "Trying again…",
      as = "h3",
      className,
      ...rest
    },
    ref,
  ) => {
    return (
      <ErrorShake
        ref={ref}
        active={!retrying}
        role="alert"
        className={cn(
          "flex min-w-0 flex-col gap-4 rounded-hec-lg border border-hec-danger/35 bg-hec-danger-tint p-4 sm:flex-row sm:items-start sm:p-6",
          className,
        )}
        {...rest}
      >
        <span aria-hidden="true" className="flex h-6 shrink-0 items-center">
          <CircleAlert className="h-5 w-5 text-hec-danger" />
        </span>
        <div className="min-w-0 flex-1 space-y-1">
          {React.createElement(
            as,
            { className: "min-w-0 whitespace-normal break-words text-hec-body font-semibold text-hec-ink" },
            title,
          )}
          {body ? <div className="text-hec-small text-hec-ink-soft">{body}</div> : null}
        </div>
        {onRetry ? (
          <button
            type="button"
            onClick={onRetry}
            disabled={retrying}
            className={cn(
              "inline-flex min-h-hec-target min-w-hec-target shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-hec-md border border-hec-line-strong bg-hec-raised px-4 text-hec-small font-medium text-hec-ink shadow-hec-1 transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken disabled:cursor-not-allowed disabled:opacity-60",
              FOCUS,
            )}
          >
            <RotateCw aria-hidden="true" className={cn("h-4 w-4 shrink-0", retrying && "motion-safe:animate-spin")} />
            <TextSwap stateKey={retrying ? "retrying" : "idle"}>
              {retrying ? retryingLabel : retryLabel}
            </TextSwap>
          </button>
        ) : null}
      </ErrorShake>
    );
  },
);
ErrorState.displayName = "ErrorState";
