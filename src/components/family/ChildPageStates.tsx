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
 */
import { RotateCw } from "lucide-react";
import { ErrorState } from "@/components/aurelia";
import { FOCUS } from "@/components/aurelia/shared";
import { FamilyBi, biText } from "@/components/family/FamilyBi";
import { cn } from "@/lib/utils";

export function ChildUnconfirmed({
  linked,
  onRetry,
  retrying,
}: {
  /** the address names a child: "which child this link is for"; otherwise "this page" */
  linked: boolean;
  onRetry: () => void;
  retrying: boolean;
}) {
  return (
    <ErrorState
      as="h2"
      title={<FamilyBi k={linked ? "link.unconfirmed" : "page.unconfirmed"} viClassName="text-hec-small" />}
      body={<FamilyBi k="link.unconfirmedBody" viClassName="text-hec-caption" />}
      onRetry={onRetry}
      retrying={retrying}
      retryLabel={biText("home.retry")}
      retryingLabel={biText("home.retrying")}
    />
  );
}

export function RosterFailedNote({ name, onRetry, retrying }: { name: string; onRetry: () => void; retrying: boolean }) {
  return (
    <div
      role="status"
      className="flex min-w-0 flex-col gap-3 rounded-hec-md border border-hec-warn/40 bg-hec-surface p-4 sm:flex-row sm:items-start"
    >
      <p className="min-w-0 flex-1 text-pretty text-hec-small text-hec-ink">
        <FamilyBi k="roster.failedNamed" vars={{ name }} viClassName="mt-1 text-hec-caption text-hec-ink-soft" />
      </p>
      <button
        type="button"
        onClick={onRetry}
        disabled={retrying}
        className={cn(
          "inline-flex min-h-hec-target min-w-hec-target shrink-0 items-center justify-center gap-2 self-start rounded-hec-md border border-hec-line-strong bg-hec-raised px-4 text-hec-small font-medium text-hec-ink transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken disabled:cursor-not-allowed disabled:opacity-60",
          FOCUS,
        )}
      >
        <RotateCw aria-hidden="true" className={cn("h-4 w-4", retrying && "motion-safe:animate-spin")} />
        {retrying ? biText("home.retrying") : biText("home.retry")}
      </button>
    </div>
  );
}

/** `name`: the child shown instead (full name); null when no child is shown (several children, none chosen). */
export function ChildLinkNote({ name }: { name: string | null }) {
  return (
    <p role="note" className="max-w-prose text-pretty text-hec-small text-hec-ink-soft">
      {name ? (
        <FamilyBi k="link.notShown" vars={{ name }} viClassName="mt-1 text-hec-caption text-hec-ink-faint" />
      ) : (
        <FamilyBi k="link.notShownNone" viClassName="mt-1 text-hec-caption text-hec-ink-faint" />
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
