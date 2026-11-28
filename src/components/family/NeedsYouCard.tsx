/**
 * The parent's one card at the top of the home (docs/EXPERIENCE_DESIGN_BRIEF.md H1, I1 row 14, I6).
 *
 * It says only what the page has READ. It never says "Everything is in order.": nothing on these pages can know
 * that, and a parent who owes tuition must not be told so. Nothing here calls calculate-tuition (it saves the bill
 * on every call), so the card never states a tuition amount or status either.
 *
 * The one narrower statement it may make comes from data already in the app: the signed-in person's notifications,
 * as the bell in the header reads them. The card VIEWS that query's cache (no request is made from here; it is the
 * way useAgeBand views the shell cache):
 *   - some unread   "You have {n} unread messages from the school. Open the bell at the top to read them."
 *   - none, known   "No new messages from the school." with the ink tick and Pip's 40 px badge (the only place either appears)
 *   - not known (the bell has not read them, the read failed, or the bell's 20-row window is full)  no sentence at all
 * There is no notifications page, so the sentence points to the bell. Below it: a plain link "This month's
 * tuition" with one neutral line, no status, no colour, no tick. No persuasion of any kind near money (I4).
 * Motion is design system section 9 only: the tick draws once; no pointer effects, no loops, no Tide.
 * Aurelia FAM-HOME: the box is the Aurelia `Surface` (same recipe as the Ivory card); words and logic unchanged.
 */
import { Link } from "react-router-dom";
import { skipToken, useQuery } from "@tanstack/react-query";
import { Bell, ChevronRight } from "lucide-react";
import { Surface } from "@/components/aurelia";
import { InkCheck } from "@/components/fx/InkCheck";
import { FamilyBi } from "@/components/family/FamilyBi";
import { useAuth } from "@/hooks/useAuth";
import { useStudentProfile } from "@/contexts/StudentProfileContext";
import { cn } from "@/lib/utils";

const FOCUS = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring";

/** The bell reads at most this many rows; with a full window an older unread message could be missing. */
const BELL_WINDOW = 20;

export type Unread = { state: "unknown" } | { state: "some"; n: number } | { state: "none" };

/**
 * What the bell has already read, seen from its query cache (same key as NotificationBell). Never a request.
 * Unknown unless the rows are there: not loaded, failed, or (for "none") a full window.
 */
export function useUnreadFromBell(): Unread {
  const { role } = useAuth();
  const { studentId } = useStudentProfile();
  const { data, isError } = useQuery<any[]>({ queryKey: ["notifications", studentId, role], queryFn: skipToken });
  if (isError || !Array.isArray(data)) return { state: "unknown" };
  const n = data.filter((row) => !row.is_read).length;
  if (n > 0) return { state: "some", n };
  return data.length < BELL_WINDOW ? { state: "none" } : { state: "unknown" };
}

/**
 * Aurelia FAM-HOME round 2, the family home: the card is split in two so the child leads the page (R1 Major 3).
 *
 * `UnreadAlert`: a compact alert, drawn ONLY when the bell has read unread messages (the one thing on this card that
 * genuinely needs the parent now). The bell's list follows the selected child, so the home puts it with that child's
 * portrait, not above the tabs as if it were about the whole family (R1 Minor 8). Nothing when none or not known.
 */
export function UnreadAlert({ className }: { className?: string }) {
  const unread = useUnreadFromBell();
  if (unread.state !== "some") return null;
  return (
    <p
      role="status"
      className={cn(
        "flex min-w-0 items-start gap-3 rounded-hec-md border border-hec-line-strong bg-hec-raised px-4 py-3 text-hec-small text-hec-ink",
        className,
      )}
    >
      <Bell className="mt-0.5 h-4 w-4 shrink-0 text-hec-brass" aria-hidden />
      <FamilyBi
        k={unread.n === 1 ? "needs.unreadOne" : "needs.unread"}
        vars={{ n: unread.n }}
        className="min-w-0"
        viClassName="text-hec-caption"
      />
    </p>
  );
}

/**
 * `TuitionRow`: the tuition link as one quiet row (no box, no amount, no status, no colour), placed after the
 * portrait's first part. The page reads no amount, so none is shown or guessed (I4, I6).
 */
export function TuitionRow({ className }: { className?: string }) {
  return (
    <Link
      to="/tuition"
      className={cn(
        // square ends: a radius curls the two hairlines at both ends (R2 Minor 5)
        "flex min-h-hec-target min-w-0 items-center justify-between gap-3 rounded-none border-y border-hec-line py-2 text-hec-small text-hec-ink transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken",
        FOCUS,
        className,
      )}
    >
      <span className="min-w-0">
        <FamilyBi k="needs.tuition" inline className="font-medium" />
        <span className="block text-hec-caption text-hec-ink-soft">
          <FamilyBi k="needs.tuitionNote" inline />
        </span>
      </span>
      <ChevronRight className="h-5 w-5 shrink-0 text-hec-ink-faint" aria-hidden />
    </Link>
  );
}

/** The original card (both parts in one box), still used by the family hub (`pages/Index.tsx`). */
export function NeedsYouCard({ className }: { className?: string }) {
  const unread = useUnreadFromBell();
  return (
    <Surface tone="plain" padding="md" className={cn("space-y-4", className)}>
        {unread.state === "some" && (
          <p className="text-hec-body text-hec-ink">
            <FamilyBi k={unread.n === 1 ? "needs.unreadOne" : "needs.unread"} vars={{ n: unread.n }} viClassName="text-hec-small" />
          </p>
        )}
        {unread.state === "none" && (
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-hec-leaf-tint text-hec-leaf">
              <InkCheck size={22} />
            </span>
            <p className="min-w-0 flex-1 font-display text-hec-h3 font-medium text-hec-ink">
              <FamilyBi k="needs.none" />
            </p>
            {/* Pip: once at most, the 40 px badge, beside the one statement that is known to be true */}
            <img src="/mascot/pip-badge.svg" width={40} height={40} alt="" draggable={false} className="shrink-0" />
          </div>
        )}

        {/* No amount and no status: the figure is not read on this page, so it is not guessed. A plain link. */}
        <Link
          to="/tuition"
          className={cn("flex min-h-hec-target items-center justify-between gap-3 rounded-hec-md text-hec-body text-hec-ink", unread.state !== "unknown" && "border-t border-hec-line pt-3", FOCUS)}
        >
          <span className="min-w-0">
            <FamilyBi k="needs.tuition" viClassName="text-hec-caption" />
            <span className="mt-1 block text-hec-small text-hec-ink-soft">
              <FamilyBi k="needs.tuitionNote" viClassName="text-hec-caption" />
            </span>
          </span>
          <ChevronRight className="h-5 w-5 shrink-0 text-hec-ink-faint" aria-hidden />
        </Link>
    </Surface>
  );
}
