/**
 * Admin > Fix it: a part of the page that folds to one line (owner, 12 Dec 2026: "in admin>fix it i need the zalo list
 * collapsible. it's too long"). Used by Parent report pages, Lesson reports on Zalo (free bot) and Lesson reports on
 * Zalo (the paid route); their words are src/lib/fixitFolds.ts.
 *
 * Closed (the default): the part's title, one line saying what is inside, and every problem that needs the owner. The
 * problems are outside the fold, so closing never hides one. A press anywhere on the title row opens the part in place
 * (the fx Disclosure: the height eases open in the `tab` duration, at once at motion level "off"); "Close ..." at its
 * end closes it again, moves the focus back to the title and brings the title into view, so nobody is left looking at
 * whatever slid up under them.
 *
 * The content is not mounted until the part is first opened, so what only the open part shows (the recent messages,
 * a bot's set-up form, 59 children's rows) costs nothing for an owner who never opens it. Once opened it stays
 * mounted: closing animates, and what was typed or started inside is kept.
 *
 * The title row is the WAI-ARIA accordion pattern: a button with `aria-expanded` / `aria-controls` inside the heading,
 * a 44 px target with the house's focus ring.
 */
import { useId, useRef, useState, type ReactNode } from "react";
import { ChevronDown, ChevronUp, CircleAlert, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import { FOCUS, NAME } from "@/components/aurelia";
import { Disclosure, useMotionLevel } from "@/components/fx";
import type { FoldProblem } from "@/lib/fixitFolds";

export interface Fold {
  open: boolean;
  /** true from the first opening on: the content is rendered */
  mounted: boolean;
  setOpen: (open: boolean) => void;
  toggle: () => void;
}

/** The fold's state, held by the part that owns the data, so the part can leave unread what only the open part shows. */
export function useFold(initiallyOpen = false): Fold {
  const [open, setOpenState] = useState(initiallyOpen);
  const [mounted, setMounted] = useState(initiallyOpen);
  const setOpen = (o: boolean) => {
    if (o) setMounted(true);
    setOpenState(o);
  };
  return { open, mounted, setOpen, toggle: () => setOpen(!open) };
}

export interface FoldSectionProps {
  fold: Fold;
  /** The part's name: the section's h2 and the start of the title row. */
  title: string;
  /** One line, shown open or closed: what is inside, in counts. */
  summary: ReactNode;
  /** Shown open or closed, under the title row. */
  problems?: FoldProblem[];
  /** The part's own sentence, at the top of the open part. */
  description?: ReactNode;
  children: ReactNode;
  /** The hairline above, as Section's. Default true. */
  divided?: boolean;
  className?: string;
}

export function FoldSection({ fold, title, summary, problems = [], description, children, divided = true, className }: FoldSectionProps) {
  const panelId = useId();
  const headingId = useId();
  const button = useRef<HTMLButtonElement>(null);
  const level = useMotionLevel();

  const closeFromEnd = () => {
    fold.setOpen(false);
    // The button pressed is about to go inert with the content: the focus goes back to the title, and the title comes
    // back into view (the content above the reader is folding away).
    button.current?.focus({ preventScroll: true });
    button.current?.scrollIntoView?.({ block: "nearest", behavior: level === "off" ? "auto" : "smooth" });
  };

  return (
    <section
      aria-labelledby={headingId}
      data-fold={fold.open ? "open" : "closed"}
      className={cn("min-w-0 pb-3 lg:pb-4", divided && "border-t border-hec-line pt-3 lg:pt-4", className)}
    >
      <h2 id={headingId} className="min-w-0">
        <button
          ref={button}
          type="button"
          aria-expanded={fold.open}
          aria-controls={panelId}
          onClick={fold.toggle}
          className={cn(
            "-mx-2 grid min-h-hec-target w-[calc(100%+1rem)] grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 rounded-hec-md px-2 py-2 text-left",
            "transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken/60 active:bg-hec-sunken motion-reduce:transition-none",
            FOCUS,
          )}
        >
          <span className="min-w-0">
            <span className={cn(NAME, "block font-display text-hec-h1 font-medium text-hec-ink [[data-hec-scale=young]_&]:font-bold")}>{title}</span>
            <span className="mt-0.5 block text-hec-small font-normal text-hec-ink-soft">{summary}</span>
          </span>
          <span className="inline-flex items-center gap-1 whitespace-nowrap text-hec-small font-medium text-hec-brass">
            <span className="hidden sm:inline">{fold.open ? "Close" : "Open"}</span>
            <ChevronDown
              aria-hidden="true"
              className={cn(
                "h-4 w-4 shrink-0",
                level !== "off" && "transition-transform duration-hec-tab ease-hec motion-reduce:transition-none",
                fold.open && "rotate-180",
              )}
            />
          </span>
        </button>
      </h2>
      {problems.length ? (
        <ul className="mt-1 space-y-1" aria-label={`${title}: needs a look`} data-fold-problems>
          {problems.map((p) => {
            const Icon = p.tone === "danger" ? CircleAlert : TriangleAlert;
            return (
              <li key={p.key} className="flex items-start gap-2 text-hec-small text-hec-ink">
                <Icon aria-hidden="true" className={cn("mt-0.5 h-4 w-4 shrink-0", p.tone === "danger" ? "text-hec-danger" : "text-hec-warn")} />
                <span className="min-w-0 break-words">{p.text}</span>
              </li>
            );
          })}
        </ul>
      ) : null}
      <Disclosure id={panelId} open={fold.open}>
        {fold.mounted ? (
          <div className="pt-4">
            {description ? <div className="mb-4 max-w-prose text-hec-small text-hec-ink-soft">{description}</div> : null}
            {children}
            <button
              type="button"
              onClick={closeFromEnd}
              className={cn(
                "mt-4 inline-flex min-h-hec-target items-center gap-1 rounded-hec-md px-1 text-hec-small font-medium text-hec-ink-soft underline-offset-4 hover:text-hec-ink hover:underline",
                FOCUS,
              )}
            >
              <ChevronUp aria-hidden="true" className="h-4 w-4 shrink-0" />
              Close {title}
            </button>
          </div>
        ) : null}
      </Disclosure>
    </section>
  );
}
