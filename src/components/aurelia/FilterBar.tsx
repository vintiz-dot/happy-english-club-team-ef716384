import * as React from "react";
import { Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { DissolveClearButton } from "@/components/fx/DissolveClear";
import { NumberPop } from "@/components/fx/NumberPop";
import { FOCUS } from "./shared";

export interface FilterBarProps extends Omit<React.HTMLAttributes<HTMLDivElement>, "onChange"> {
  /** The search text (controlled). */
  query: string;
  /** Called with the new text, and with "" when the clear button is pressed. */
  onQueryChange: (next: string) => void;
  /** The search field's visible label. Default "Search". */
  searchLabel?: string;
  /** An example, never the label: "Name, class or phone". */
  placeholder?: string;
  /**
   * How many rows match now. Spoken politely when it changes. Leave undefined
   * while the rows are loading, so nothing wrong is announced.
   */
  resultCount?: number;
  /** Words for the count. Default "1 result" / "N results". */
  formatResultCount?: (n: number) => string;
  /** Filter controls (selects, toggles) laid out after the search field. */
  children?: React.ReactNode;
  /** Shows "Reset" and calls this. Show it only when something is filtered. */
  onReset?: () => void;
  /** Default "Reset filters". */
  resetLabel?: string;
  /** Default "Clear search". */
  clearLabel?: string;
}

const defaultCount = (n: number) => (n === 1 ? "1 result" : `${n.toLocaleString("en-US")} results`);

/**
 * Search with a clear button, filter slots, a reset and a live "N results"
 * line (`aria-live="polite"`). Presentational: the screen filters its own rows.
 */
export const FilterBar = React.forwardRef<HTMLDivElement, FilterBarProps>(
  (
    {
      query,
      onQueryChange,
      searchLabel = "Search",
      placeholder,
      resultCount,
      formatResultCount = defaultCount,
      children,
      onReset,
      resetLabel = "Reset filters",
      clearLabel = "Clear search",
      className,
      ...rest
    },
    ref,
  ) => {
    const inputId = React.useId();
    const countId = React.useId();
    const inputRef = React.useRef<HTMLInputElement>(null);
    return (
      <div ref={ref} role="search" className={cn("min-w-0 space-y-3", className)} {...rest}>
        <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
          <div className="min-w-0 space-y-2 sm:w-80 sm:max-w-full">
            <label htmlFor={inputId} className="block text-hec-small font-medium text-hec-ink">
              {searchLabel}
            </label>
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-hec-ink-faint"
              />
              <input
                ref={inputRef}
                id={inputId}
                type="search"
                value={query}
                onChange={(e) => onQueryChange(e.target.value)}
                placeholder={placeholder}
                aria-describedby={resultCount !== undefined ? countId : undefined}
                autoComplete="off"
                className={cn(
                  "min-h-hec-target w-full rounded-hec-md border border-hec-line-strong bg-hec-raised pl-12 pr-12 text-hec-body text-hec-ink placeholder:text-hec-ink-faint [&::-webkit-search-cancel-button]:appearance-none",
                  FOCUS,
                )}
              />
              <DissolveClearButton
                visible={Boolean(query)}
                label={clearLabel}
                onClick={() => {
                  onQueryChange("");
                  inputRef.current?.focus();
                }}
                className="absolute right-0 top-0"
              />
            </div>
          </div>
          {children ? (
            <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">{children}</div>
          ) : null}
          {onReset ? (
            <button
              type="button"
              onClick={onReset}
              className={cn(
                "inline-flex min-h-hec-target shrink-0 items-center justify-center whitespace-nowrap rounded-hec-md px-4 text-hec-small font-medium text-hec-ink transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken sm:justify-start",
                FOCUS,
              )}
            >
              {resetLabel}
            </button>
          ) : null}
        </div>
        <p id={countId} aria-live="polite" className="min-h-[1.5em] text-hec-small tabular-nums text-hec-ink-soft">
          {resultCount !== undefined
            ? formatResultCount === defaultCount
              ? (
                  <>
                    <NumberPop value={resultCount} /> {resultCount === 1 ? "result" : "results"}
                  </>
                )
              : formatResultCount(resultCount)
            : ""}
        </p>
      </div>
    );
  },
);
FilterBar.displayName = "FilterBar";
