/**
 * Small presentational pieces shared by the three administrator profile pages
 * (student, teacher, family) and their tabs. Project Aurelia, package ADM-PROFILES.
 * Nothing here fetches or writes.
 */
import * as React from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  EmptyState,
  ErrorState,
  Page,
  SkeletonCard,
  SkeletonRows,
  SkeletonText,
} from "@/components/aurelia";
import { cn } from "@/lib/utils";

/**
 * The active tab, mirrored in the URL as `?tab=<id>`.
 * Read on load; written with `replace` on change; an unknown or missing value
 * falls back to `fallback`; every other query parameter is kept, and so is the
 * history state (C2: the way back a link put there, `returnTo`, survives a tab
 * change and a reload after it).
 */
export function useTabParam(ids: readonly string[], fallback: string): [string, (next: string) => void] {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const state = location.state;
  const raw = params.get("tab");
  const tab = raw !== null && ids.includes(raw) ? raw : fallback;
  const unknown = raw !== null && !ids.includes(raw);
  // An unknown `?tab=` (an old link, a typo) is taken out of the address with
  // `replace`, so the URL says what is on screen (Aurelia ADM r2, ruling 8).
  // Built from the address as it is NOW (not this render's copy), so a clean-up written in the same tick by another
  // hook (an old `?from=`, useProfileReturn) is not undone.
  React.useEffect(() => {
    if (!unknown) return;
    const copy = new URLSearchParams(window.location.search);
    const current = copy.get("tab");
    if (current === null || ids.includes(current)) return;
    copy.delete("tab");
    setParams(copy, { replace: true, state });
  }, [unknown, ids, setParams, state]);
  const setTab = React.useCallback(
    (next: string) => {
      const copy = new URLSearchParams(params);
      copy.set("tab", next);
      setParams(copy, { replace: true, state });
    },
    [params, setParams, state],
  );
  return [tab, setTab];
}

/** True when a PostgREST `.single()` read found no row (or RLS hid it). */
export function isNoRow(error: unknown): boolean {
  const code = (error as { code?: string } | null)?.code;
  return code === "PGRST116";
}

/** Skeleton shaped like a profile: header, tab strip, a block of content. */
export function ProfileSkeleton({ label }: { label: string }) {
  return (
    <Page variant="workspace" enter={false}>
      <div className="flex items-start gap-4">
        <div className="hec-skeleton h-14 w-14 shrink-0 rounded-full bg-hec-sunken" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <SkeletonText heading lines={2} label={label} />
        </div>
      </div>
      <div className="space-y-6">
        <SkeletonRows rows={1} label="Loading tabs" />
        <SkeletonCard lines={4} label={label} />
      </div>
    </Page>
  );
}

/** The read failed (not "this record does not exist"). */
export function ProfileLoadFailed({
  what,
  onRetry,
  retrying,
}: {
  what: string;
  onRetry: () => void;
  retrying: boolean;
}) {
  return (
    <Page variant="reading">
      <ErrorState
        title={`The ${what} could not be loaded`}
        body="Nothing was changed. Check the connection and try again."
        onRetry={onRetry}
        retrying={retrying}
      />
    </Page>
  );
}

/** The record does not exist, or the signed-in person may not see it. */
export function ProfileNotFound({
  what,
  listTo,
  listLabel,
  listState,
}: {
  what: string;
  listTo: string;
  listLabel: string;
  /** The way back's history state (a directory's search, or the page it returns to's own way back; C3). */
  listState?: unknown;
}) {
  return (
    <Page variant="reading">
      <EmptyState
        kind="none"
        title={`This ${what} was not found`}
        body={`It may have been removed, or you may not be allowed to see it.`}
        action={
          <Button asChild variant="outline">
            <Link to={listTo} state={listState}>{listLabel}</Link>
          </Button>
        }
      />
    </Page>
  );
}

/** One term and its value inside a `<dl>`. Renders a dash when the value is empty. */
export function Fact({
  label,
  children,
  className,
  numeric,
}: {
  label: string;
  children?: React.ReactNode;
  className?: string;
  numeric?: boolean;
}) {
  const empty = children === undefined || children === null || children === "";
  return (
    <div className={cn("min-w-0 space-y-1 border-t border-hec-line pt-3", className)}>
      <dt className="text-hec-caption font-medium text-hec-ink-soft">{label}</dt>
      <dd
        className={cn(
          "min-w-0 whitespace-normal break-words text-hec-body text-hec-ink [overflow-wrap:anywhere]",
          numeric && "tabular-nums",
        )}
      >
        {empty ? <span className="text-hec-ink-faint">Not recorded</span> : children}
      </dd>
    </div>
  );
}

/**
 * A record page's tab strip's edge cue (C6, R9-ADMIN carried): on a phone the strip scrolls sideways and the last tab
 * in view was cut at the screen's edge ("Tuit", "Lead") with nothing to say more was there. A soft shade sits at
 * whichever end has more to scroll to. Backgrounds only: two shades fixed to the strip's ends, and two page-coloured
 * covers that travel with the tabs and hide a shade once its end is reached, so nothing measures, moves or animates,
 * and a strip that fits shows no shade. Passed as UnderlineTabs' `listClassName`; the strip sits on the page (paper).
 */
export const TAB_STRIP_EDGE_CUE =
  "[background:linear-gradient(to_right,hsl(var(--hec-paper))_40%,hsl(var(--hec-paper)/0))_left_center/1.5rem_100%_no-repeat_local,linear-gradient(to_left,hsl(var(--hec-paper))_40%,hsl(var(--hec-paper)/0))_right_center/1.5rem_100%_no-repeat_local,radial-gradient(farthest-side_at_0_50%,hsl(var(--hec-ink)/0.2),hsl(var(--hec-ink)/0))_left_center/0.75rem_100%_no-repeat_scroll,radial-gradient(farthest-side_at_100%_50%,hsl(var(--hec-ink)/0.2),hsl(var(--hec-ink)/0))_right_center/0.75rem_100%_no-repeat_scroll]";

/** A definition list laid out in two columns from `sm`. */
export function FactList({ children, className }: { children: React.ReactNode; className?: string }) {
  return <dl className={cn("grid gap-x-8 gap-y-4 sm:grid-cols-2", className)}>{children}</dl>;
}

/** Initials for an avatar fallback. */
export function initialsOf(fullName: string): string {
  return fullName
    .split(" ")
    .filter(Boolean)
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

/** "12 Mar 2026" from an ISO date or timestamp, in a stable form; "" when missing or invalid. */
export function shortDate(value: string | null | undefined): string {
  if (!value) return "";
  const d = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}
