/**
 * The child Homework and the Schedule may draw (Aurelia C8 FAM, R11-FAMILY Major 1, the pages' half). The device
 * remembers the child last chosen (StudentProfileContext); for a family login these pages draw that child only once the
 * shell's list of children studying now holds him, so a family whose children have all left reads "has left" on every
 * bar page, as on the home and Class reports, and never a departed child's homework or timetable under a bare title.
 * The decision is `rememberedChildShown` (childSelection.ts, pure, family-child-switch.test.mjs); this hook only wires
 * the sign-in and the roster to it.
 *
 * Reads nothing new: the roster is the shell's cached question (useFamilyRoster, the key ProfileSwitcher and the picker
 * ask), and it is observed only while it can decide something (a child remembered, and a family login or a sign-in
 * still settling). A child's own login and staff get "show", as before.
 *
 * C9 FAM (R12-FAMILY Minor 2): the More sheet's pages (Journal, Videos, Class gallery, Resources) take their child
 * here too, and `view` (childPageView, pure) tells them what to draw: the child's page, the skeleton, FamilyNoChildShown
 * for a family login with no child shown, or their own words for a child's own login.
 */
import { useAuth } from "@/hooks/useAuth";
import { useStudentProfile } from "@/contexts/StudentProfileContext";
import {
  asksLeftChildren,
  childPageView,
  rememberedChildShown,
  type ChildPageView,
  type RememberedShown,
} from "@/components/family/childSelection";
import { useFamilyRoster } from "@/components/family/useFamilyRoster";

export interface RememberedChild {
  /** The child the page draws: the remembered one when `shown` is "show", else undefined (no child's reads run). */
  studentId: string | undefined;
  shown: RememberedShown;
  /**
   * What a page about one child draws (childPageView). C10 FAM (R13-FAMILY Minor 5): all six pages decide by it
   * (Homework, the Schedule and the More sheet's four), so one tested function decides for every one of them.
   */
  view: ChildPageView;
}

export function useRememberedChildShown(): RememberedChild {
  const { studentId: remembered, isHydrated } = useStudentProfile();
  const { role, loading } = useAuth();
  const settling = !!loading;
  const family = asksLeftChildren(role, settling);
  const roster = useFamilyRoster(!!remembered && (settling || family));
  const shown = rememberedChildShown({ remembered, roster: roster.roster, family, settling });
  const studentId = shown === "show" ? remembered : undefined;
  const view = childPageView({ studentId, hydrated: isHydrated === true, settling, shown, role });
  return { studentId, shown, view };
}
