/**
 * Aurelia STU-PAGES-R3 (m15): who a student page is speaking to. A family sign-in opens Homework and Schedule for the
 * child it has chosen, so those pages address the parent about the child ("Châu's homework"), not the child.
 *
 * Presentation only. The role is the one useAuth already holds. The child's name is the shell's own cached lookup of
 * the login's children (`loadMyStudents`, under the same key FamilyNav uses, so it is the answer the menu already
 * fetched, not a new read). While that answer is not in, or when it has no name, the page uses words that name no one
 * ("Homework", "Next class"); it never guesses a name.
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { useStudentProfile } from "@/contexts/StudentProfileContext";
import { SHELL_CACHE_ROOT, loadMyStudents } from "@/hooks/useShellQueries";
import { givenName } from "@/lib/givenName";

export interface ChildAudience {
  /** a family sign-in: speak to the parent about the child */
  family: boolean;
  /** the chosen child's given name, when the family's list has answered; null otherwise */
  childName: string | null;
}

export function useChildAudience(): ChildAudience {
  const { user, role } = useAuth();
  const { studentId } = useStudentProfile();
  const queryClient = useQueryClient();
  const family = role === "family";
  const { data } = useQuery({
    queryKey: [SHELL_CACHE_ROOT, "family-nav-students", user?.id ?? ""],
    enabled: family && !!user,
    staleTime: 30_000,
    queryFn: async () => (await loadMyStudents(queryClient, user!.id)) ?? [],
  });
  if (!family) return { family: false, childName: null };
  const kids: Array<{ id: string; full_name: string }> = Array.isArray(data) ? data : [];
  const full = kids.find((k) => k.id === studentId)?.full_name ?? null;
  const name = full ? givenName(full) : "";
  return { family: true, childName: name || null };
}
