/**
 * What a family page says when this login's list of children answered and lists NOBODY studying now (Aurelia C7 FAM,
 * R10 Major 1). ONE wiring of the one decision (childSelection.emptyRosterState) for every page that would otherwise
 * say "No children are linked": the family home, the class reports, Homework and the Schedule (FamilyNoChildShown).
 * Tuition keeps its own wiring, because its window widens with a month named in the address and it opens a left
 * child's own statement, but it decides with the same rule; with no month in the address the two read the same cache
 * entry.
 *
 * The read is Tuition's (useLeftChildren: the family row, its children with `is_active = false`, their bills in the
 * twelve months Tuition offers; three reads as the caller, RLS deciding), asked only when `emptyRoster` is true and only
 * for the logins Tuition asks for (asksLeftChildren). A family with a child studying now makes no new request. No
 * amount is read or shown: a bill's figures are calculate-tuition's, on Tuition. The month is the school's (Hanoi)
 * clock, `monthKey()`, as Tuition's (R10 Minor 4).
 */
import { useAuth } from "@/hooks/useAuth";
import { monthKey } from "@/lib/date";
import { billShownInMonth } from "@/lib/finance/monthRoster";
import {
  asksLeftChildren,
  emptyRosterState,
  leftChildrenWithBills,
  leftReadOf,
  monthsOffered,
  type EmptyRosterState,
  type LeftChild,
} from "@/components/family/childSelection";
import { useLeftChildren } from "@/components/family/tuition/useLeftChildren";

/** A bill holds money for a child who was not enrolled that month (lib/finance/monthRoster's one rule). */
const NOT_ENROLLED: Set<string> = new Set();

export interface EmptyRoster {
  /** What to say; null while the page's roster lists someone (or has not answered: `emptyRoster` false). */
  state: EmptyRosterState | null;
  /** The children who have left with a bill holding money (leftChildrenWithBills: still to pay first). */
  kids: LeftChild[];
  /** Every child who has left that the read returned, with a bill or not (for the "no bill" state's name). */
  onRecord: ReadonlyArray<{ id: string; full_name: string | null }>;
  /** Asks the read of children who have left again ("could not check" Try again; part of Check again). */
  retryLeft: () => void;
  retrying: boolean;
  /** This login is one whose children who have left are asked about (a family login; see asksLeftChildren). */
  asked: boolean;
}

/** `emptyRoster`: the page's own roster answered (live) and lists nobody studying now. */
export function useEmptyRoster(emptyRoster: boolean): EmptyRoster {
  const { user, role, loading: authLoading } = useAuth();
  const settling = !!authLoading;
  const asked = asksLeftChildren(role, settling);
  const offered = monthsOffered(monthKey());
  const q = useLeftChildren({
    userId: user?.id,
    first: offered?.first ?? null,
    last: offered?.last ?? null,
    enabled: emptyRoster && asked,
  });
  const kids =
    emptyRoster && q.data && offered
      ? leftChildrenWithBills({
          students: q.data.students,
          bills: q.data.bills,
          rosterIds: [],
          months: offered,
          holdsMoney: (bill) => billShownInMonth(bill, NOT_ENROLLED),
        })
      : [];
  const state = emptyRoster
    ? emptyRosterState({
        left: leftReadOf({ settling, asked, answered: !!q.data, failed: q.isError, ids: kids.map((k) => k.id) }),
        leftCount: kids.length,
        leftOnRecord: q.data?.students.length ?? 0,
      })
    : null;
  return {
    state,
    kids,
    onRecord: emptyRoster ? q.data?.students ?? [] : [],
    retryLeft: () => {
      void q.refetch();
    },
    retrying: q.isFetching,
    asked,
  };
}
