/**
 * Admin home: one closed part at the bottom of the page ("Points and
 * leaderboards", "Points administration"). Closed, it is one row: its name and
 * one line saying what is inside. It opens in place with the fx `Disclosure`.
 *
 * Its content is NOT mounted until it is first opened, so nothing inside it
 * reads the database (or subscribes to anything) for an admin who never opens
 * it. Once opened it stays mounted, so closing it animates and a second
 * opening does not read again from scratch.
 */
import { useId, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { FOCUS } from "@/components/aurelia";
import { Disclosure } from "@/components/fx";

export interface HomeDisclosureProps {
  /** The part's name, an h3 under the section's h2. */
  title: string;
  /** One line, shown open or closed: what is inside. */
  summary: ReactNode;
  children: ReactNode;
}

export function HomeDisclosure({ title, summary, children }: HomeDisclosureProps) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const panelId = useId();

  const toggle = () => {
    if (!open) setMounted(true);
    setOpen(!open);
  };

  return (
    <div className="min-w-0">
      <h3>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={toggle}
          className={cn(
            "-mx-2 grid min-h-hec-target w-[calc(100%+1rem)] grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 rounded-hec-md px-2 py-4 text-left",
            "transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken/60 active:bg-hec-sunken",
            FOCUS,
          )}
        >
          <span className="min-w-0">
            <span className="block text-hec-body font-semibold text-hec-ink">{title}</span>
            <span className="mt-0.5 block text-hec-small font-normal text-hec-ink-soft">{summary}</span>
          </span>
          <span className="inline-flex items-center gap-1 whitespace-nowrap text-hec-small font-medium text-hec-brass">
            <span className="hidden sm:inline">{open ? "Close" : "Open"}</span>
            <ChevronDown
              aria-hidden
              className={cn(
                "h-4 w-4 shrink-0 transition-transform duration-hec-tab ease-hec motion-reduce:transition-none",
                open && "rotate-180",
              )}
            />
          </span>
        </button>
      </h3>
      <Disclosure id={panelId} open={open}>
        {mounted ? <div className="px-1 pb-8 pt-2">{children}</div> : null}
      </Disclosure>
    </div>
  );
}
