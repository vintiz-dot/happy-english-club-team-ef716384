/**
 * True once the child on a family page has changed after the first child was shown: a real switch, not the first load
 * (Aurelia C1 FAM). A page fills its polite live region ("Showing {name}'s ...") only then, so opening the page, a
 * refetch or a month change is never announced as a switch. Remembers nothing beyond the mounted page.
 */
import { useEffect, useRef, useState } from "react";

export function useChildSwitched(id: string | null | undefined): boolean {
  const first = useRef<string | null>(null);
  const [switched, setSwitched] = useState(false);
  useEffect(() => {
    if (!id) return;
    if (first.current === null) {
      first.current = id;
      return;
    }
    if (id !== first.current) setSwitched(true);
  }, [id]);
  return switched;
}
