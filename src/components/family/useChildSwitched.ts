/**
 * True once the child on a family page has changed after the first child was shown: a real switch, not the first load
 * (Aurelia C1 FAM). A page fills its polite live region ("Showing {name}'s ...") only then, so opening the page, a
 * refetch or a month change is never announced as a switch. Remembers nothing beyond the mounted page.
 *
 * C2 FAM (R5 Minor 6): the family home uses it too, so a switch from the tabs, the picker or Back is treated the same.
 * It answers in the SAME render as the change (React's "state from the previous render" pattern, no effect), so the
 * home's cross-fade, which is decided when the new child's panel mounts, already plays on the first switch.
 */
import { useState } from "react";

export function useChildSwitched(id: string | null | undefined): boolean {
  const [seen, setSeen] = useState<{ first: string | null; switched: boolean }>({ first: null, switched: false });
  const now = id ?? null;
  if (now !== null && seen.first === null) {
    setSeen({ first: now, switched: false });
    return false;
  }
  const changed = now !== null && seen.first !== null && now !== seen.first;
  if (changed && !seen.switched) setSeen({ first: seen.first, switched: true });
  return seen.switched || changed;
}
