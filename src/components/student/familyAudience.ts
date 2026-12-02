/**
 * Aurelia STU-PAGES-R3 (m15): who a student page is speaking to. A family sign-in opens Homework and Schedule for the
 * child it has chosen, so those pages address the parent about the child ("Châu's homework"), not the child.
 *
 * Presentation only. The role is the one useAuth already holds. While the list has not answered, or when it has no
 * name, the page uses words that name no one ("Homework", "Next class"); it never guesses a name.
 *
 * Aurelia C9 FAM (R12-FAMILY Minor 3): the child's name comes from the SAME list the remembered-child rule trusts
 * (useFamilyRoster: the shell's cached roster question, and this login's last complete answer when a later read
 * failed), not from a second lookup of its own. Before, the name was read from the live answer only, so when the list
 * failed mid-visit (an incomplete answer replaces the complete one after its 30 s freshness) the rule still drew the
 * child it had confirmed but the title lost his name: his homework under the bare title "Homework". Now the page draws a
 * child only under a name. Nothing new is read: the roster is the query the header, the picker and the rule observe.
 */
import { useAuth } from "@/hooks/useAuth";
import { useStudentProfile } from "@/contexts/StudentProfileContext";
import { rosterChildName } from "@/components/family/childSelection";
import { useFamilyRoster } from "@/components/family/useFamilyRoster";
import { givenName } from "@/lib/givenName";

export interface ChildAudience {
  /** a family sign-in: speak to the parent about the child */
  family: boolean;
  /** the chosen child's given name, when the family's list has answered; null otherwise */
  childName: string | null;
}

export function useChildAudience(): ChildAudience {
  const { role } = useAuth();
  const { studentId } = useStudentProfile();
  const family = role === "family";
  // the rule's list: the live answer's children, or this login's last complete answer when the read failed
  const roster = useFamilyRoster(family);
  if (!family) return { family: false, childName: null };
  const full = rosterChildName(roster.kids, studentId);
  const name = full ? givenName(full) : "";
  return { family: true, childName: name || null };
}
