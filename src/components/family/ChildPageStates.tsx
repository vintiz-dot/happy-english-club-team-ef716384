/**
 * The states a family page about ONE named child shares (Tuition and the class reports), so the same link and the
 * same failure read the same on both (Aurelia C2 FAM, R5 Major 1 and Minors 1, 2). Presentational only: the page
 * decides which applies (childSelection.resolveChild) and hands in its own retry.
 *  - ChildUnconfirmed: no child can be named (the list of children could not be loaded and nothing earlier names one),
 *    so nothing about any child is shown; Retry asks the list again.
 *  - RosterFailedNote: the list could not be loaded but the child IS named, from the list read earlier this visit; the
 *    page shows that child and says why no other child can be chosen, with Retry.
 *  - ChildLinkNote: the address named a child this page does not list (another family's, or the parent's own child
 *    who has left: the roster lists children studying now); says who is shown instead, never "not on this account".
 *  - ChildNamePlaceholder: the heading's place while the list is read (identity first: a name is never guessed).
 *  - ChildHeading: the page's anchor, the same on both pages (R5 reports' Design consistency): what the page is in a
 *    quiet sentence-case line (English over Vietnamese), then the child's full name in the display serif, never cut.
 *  - RetryNote (C3 FAM, R6 Minor 5): the one recipe for "this could not be read again / checked, Retry" on these pages
 *    (the warn box with the shared Button), used by RosterFailedNote and Tuition's own notes.
 *  - ChildLeftNote (C3 FAM, R6 Major 2): under the name of a child who has left, shown on Tuition from a bill that
 *    still holds money.
 */
import type { ReactNode } from "react";
import { RotateCw } from "lucide-react";
import { ErrorState } from "@/components/aurelia";
import { FOCUS, NAME } from "@/components/aurelia/shared";
import { Button } from "@/components/ui/button";
import { FamilyBi, biText } from "@/components/family/FamilyBi";
import { cn } from "@/lib/utils";

export function ChildHeading({
  lead,
  title,
  description,
  announce,
}: {
  /**
   * what the page is ("Tuition for November 2026", "Daily class reports"), English over Vietnamese; left out when the
   * title already says it (no child named)
   */
  lead?: ReactNode;
  /** the child's full name (or the page's title when no child is named, or a placeholder while waiting) */
  title: ReactNode;
  description?: ReactNode;
  /** said once by a polite live region (after a real switch of child); empty otherwise */
  announce?: string;
}) {
  return (
    <header className="min-w-0 space-y-2">
      {lead ? <p className="text-hec-body text-hec-ink-soft">{lead}</p> : null}
      <h1 className={cn(NAME, "font-display text-hec-display font-medium text-hec-ink [[data-hec-scale=young]_&]:font-bold")}>
        {title}
      </h1>
      {description ? <div className="max-w-prose text-pretty pt-1 text-hec-body text-hec-ink-soft">{description}</div> : null}
      <p className="sr-only" aria-live="polite">
        {announce ?? ""}
      </p>
    </header>
  );
}

/** The links' row held while the list of children is read (when this login is known to have two or more). */
export function SiblingLinksPlaceholder() {
  return (
    <div aria-hidden="true" className="flex gap-6 py-2 shadow-[inset_0_-1px_0_0_hsl(var(--hec-line))]">
      <span className="hec-skeleton block h-9 w-32 rounded-hec-sm bg-hec-sunken" />
      <span className="hec-skeleton block h-9 w-28 rounded-hec-sm bg-hec-sunken" />
    </div>
  );
}

export function ChildUnconfirmed({
  linked,
  reason = "list",
  onRetry,
  retrying,
}: {
  /** the address names a child: "which child this link is for"; otherwise "this page" */
  linked: boolean;
  /**
   * "list": the list of children could not be loaded (Retry asks again). "name": the list answered but names this
   * child with no name on record, so nothing is shown and Retry would not help (the school office can fix it).
   */
  reason?: "list" | "name";
  onRetry: () => void;
  retrying: boolean;
}) {
  return (
    <ErrorState
      as="h2"
      // C3 FAM (R6 Minor 3): balanced, so the title never leaves one word ("for") alone on its last line
      title={<FamilyBi k={linked ? "link.unconfirmed" : "page.unconfirmed"} className="text-balance" viClassName="text-hec-small text-balance" />}
      body={<FamilyBi k={reason === "name" ? "child.noNameBody" : "link.unconfirmedBody"} viClassName="text-hec-caption" />}
      onRetry={reason === "name" ? undefined : onRetry}
      retrying={retrying}
      retryLabel={biText("home.retry")}
      retryingLabel={biText("home.retrying")}
    />
  );
}

/**
 * A warn box with words and Retry (the shared Button), for something read earlier that could not be read again, or
 * could not be checked: what is on screen stays, and the words say what it cannot vouch for.
 */
export function RetryNote({ children, onRetry, retrying }: { children: ReactNode; onRetry: () => void; retrying: boolean }) {
  return (
    <div className="flex min-w-0 flex-col gap-3 rounded-hec-md border border-hec-warn/40 bg-hec-surface p-4 sm:flex-row sm:items-start">
      {/* C5 FAM (R8): the live region is the words only; a button inside role="status" is read as part of the message */}
      <div role="status" className="min-w-0 flex-1 text-pretty text-hec-small text-hec-ink">{children}</div>
      <Button type="button" variant="outline" className="min-h-hec-target shrink-0 self-start" onClick={onRetry} disabled={retrying}>
        {/* C9 FAM (R12 Minor 5): still under the app's own Motion Off (data-hec-motion="off", useMotionLevel) as well as
            the device's reduced-motion request; the words say it is trying again */}
        <RotateCw
          aria-hidden="true"
          className={cn("h-4 w-4", retrying && "motion-safe:animate-spin [[data-hec-motion=off]_&]:animate-none")}
        />
        {retrying ? biText("home.retrying") : biText("home.retry")}
      </Button>
    </div>
  );
}

export function RosterFailedNote({ name, onRetry, retrying }: { name: string; onRetry: () => void; retrying: boolean }) {
  return (
    <RetryNote onRetry={onRetry} retrying={retrying}>
      <FamilyBi k="roster.failedNamed" vars={{ name }} viClassName="mt-1 text-hec-caption text-hec-ink-soft" />
    </RetryNote>
  );
}

/**
 * `name`: the child shown instead (full name); null when no child is shown (several children, none chosen).
 * `page`: which page's reason sits behind "Why?" (Tuition also lists a child who has left with a bill holding money).
 * C3 FAM (R6 Minor 9): two short sentences; the reason and what the office can do are one tap away, not nine lines.
 */
export function ChildLinkNote({ name, page = "reports" }: { name: string | null; page?: "tuition" | "reports" }) {
  return (
    <div role="note" className="max-w-prose text-pretty text-hec-small text-hec-ink-soft">
      <p>
        {name ? (
          <FamilyBi k="link.notShown" vars={{ name }} viClassName="mt-1 text-hec-caption text-hec-ink-faint" />
        ) : (
          <FamilyBi k="link.notShownNone" viClassName="mt-1 text-hec-caption text-hec-ink-faint" />
        )}
      </p>
      <details className="mt-1 [&_summary::-webkit-details-marker]:hidden">
        <summary
          className={cn(
            "inline-flex min-h-hec-target cursor-pointer list-none items-center rounded-hec-sm text-hec-small font-medium text-hec-ink underline decoration-hec-line-strong underline-offset-4 transition-colors duration-hec-hover ease-hec hover:decoration-hec-ink",
            FOCUS,
          )}
        >
          <FamilyBi k="link.why" inline />
        </summary>
        <p className="pt-1">
          <FamilyBi k={page === "tuition" ? "link.whyBodyTuition" : "link.whyBody"} viClassName="mt-1 text-hec-caption text-hec-ink-faint" />
        </p>
      </details>
    </div>
  );
}

/**
 * Under the name of a child who has left (C3 FAM): said plainly, so the bill is never read as a current child's.
 * `month`: the month on screen when its bill holds money ("...this is their bill for <month>"); null for another month
 * (only that the child has left: the statement below says what, if anything, was charged).
 */
export function ChildLeftNote({ name, month, viMonth }: { name: string; month: string | null; viMonth: string }) {
  return (
    <p role="note" className="max-w-prose text-pretty text-hec-small text-hec-ink-soft">
      {month ? (
        <FamilyBi k="left.shown" vars={{ name, month }} viVars={{ name, month: viMonth }} viClassName="mt-1 text-hec-caption text-hec-ink-faint" />
      ) : (
        <FamilyBi k="left.shownOther" vars={{ name }} viClassName="mt-1 text-hec-caption text-hec-ink-faint" />
      )}
    </p>
  );
}

/** The heading's place, held: `label` is what the page is, for a screen reader. */
export function ChildNamePlaceholder({ label }: { label: string }) {
  return (
    <span className="block">
      <span className="sr-only">{label}</span>
      <span aria-hidden="true" className="hec-skeleton block h-10 w-2/3 max-w-sm rounded-hec-sm bg-hec-sunken" />
    </span>
  );
}
