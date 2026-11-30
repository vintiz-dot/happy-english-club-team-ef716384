/**
 * This login's children for a family page that names one child (Tuition, the class reports): Aurelia C2 FAM.
 *
 * The read is the shell's own cached question (useShellQueries `shellStudentsQuery`, the one ProfileSwitcher,
 * ProfilePicker and the nav ask): same key, same request, nothing new is fetched. What it adds (R5 Major 1): when that
 * read fails, the page can still NAME the child it shows from this login's LAST COMPLETE answer, which is kept in the
 * query cache (memory only, never storage; for the session, not the app's 5-minute collection) under the shell's cache
 * root and the user's id, so sign-out removes it with everything else (clearShellCache) and another person's sign-in
 * can never read it. A failed answer is never kept.
 * The decision itself is `rosterView` / `resolveChild` (childSelection.ts, pure, tested by
 * scripts/pgtest/family-child-switch.test.mjs); this hook only wires the query to it.
 */
import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { useStudentProfile } from "@/contexts/StudentProfileContext";
import { SHELL_CACHE_ROOT, shellStudentsQuery } from "@/hooks/useShellQueries";
import { rosterView, type Roster, type RosterChild } from "@/components/family/childSelection";

/** Where this login's last complete roster answer is held (in memory, this session). */
export function confirmedRosterKey(userId: string) {
  return [SHELL_CACHE_ROOT, "students-confirmed", userId] as const;
}

export interface FamilyRoster {
  /** For resolveChild. */
  roster: Roster;
  /** The children whose names the page can show (see rosterView). */
  kids: RosterChild[];
  /** `kids` are a live answer's: a list of them (sibling links) may be drawn. */
  live: boolean;
  /** How many children this login had at its last complete answer (0 when none is held): a hint for reserving space. */
  expected: number;
  /** Asks the roster again (the Retry of a failed read). */
  retry: () => void;
  retrying: boolean;
}

/** `enabled` false: the page does not need the roster (a child's own login on the reports): always pending. */
export function useFamilyRoster(enabled = true): FamilyRoster {
  const { user } = useAuth();
  const { isHydrated } = useStudentProfile();
  const queryClient = useQueryClient();
  const userId = user?.id ?? "";
  const asked = enabled && !!userId && isHydrated === true;
  const q = useQuery({ ...shellStudentsQuery(userId), enabled: asked });
  const confirmed = userId ? queryClient.getQueryData<RosterChild[]>(confirmedRosterKey(userId)) : undefined;
  const view = rosterView({ asked, answer: q.data, failed: q.isError, confirmed });

  // Keep the last complete answer (only when it just succeeded; a failure is never remembered).
  const liveKids = view.live ? view.kids : null;
  const signature = liveKids ? JSON.stringify(liveKids) : null;
  useEffect(() => {
    if (!userId || !signature) return;
    const key = confirmedRosterKey(userId);
    // Nothing observes this entry (it is only read back with getQueryData), so the app's 5-minute gcTime would drop
    // it; it is kept for the session instead and still removed on sign-out with the shell root (clearShellCache).
    queryClient.setQueryDefaults(key, { gcTime: Infinity });
    queryClient.setQueryData(key, JSON.parse(signature) as RosterChild[]);
  }, [queryClient, userId, signature]);

  return {
    roster: view.roster,
    kids: view.kids,
    live: view.live,
    expected: view.live ? view.kids.length : confirmed?.length ?? 0,
    retry: () => {
      void q.refetch();
    },
    retrying: q.isFetching,
  };
}
