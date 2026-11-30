/**
 * A profile's way back (the rule is in ./returnPath.ts): the link that opened the page (history state `returnTo`),
 * else an old link's `?from=`, else the directory as it was last left in this tab, else the plain directory.
 *
 * Worked out once per record shown (a tab change keeps it), so an old `?from=` can be taken out of the address
 * straight after it is read (C2 ADM, QA-ENGINEERING-2 Minor 7: no child's name in an address) without the link
 * forgetting it: what it asked for is put in the directory's memory first, so a reload still goes back to it.
 */
import { useEffect, useRef } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import {
  FROM_PARAM,
  legacyFromMemory,
  readDirectoryMemory,
  rememberDirectoryLeft,
  returnLink,
  type Directory,
  type ReturnLink,
} from "./returnPath";

export function useProfileReturn(directory: Directory): ReturnLink {
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const from = params.get(FROM_PARAM);
  const held = useRef<{ path: string; link: ReturnLink } | null>(null);

  if (held.current === null || held.current.path !== location.pathname) {
    held.current = {
      path: location.pathname,
      link: returnLink(directory, {
        state: location.state,
        from,
        memory: readDirectoryMemory(directory),
        path: location.pathname,
      }),
    };
  }

  // An old `?from=`: remember what it asked for (as the list left for this profile, so a reload still goes back to
  // it), then take it out of the address (replace; the tab and the history state are kept). Built from the address
  // as it is NOW, not this render's copy: the unknown-tab clean-up (useTabParam) may have written in the same tick,
  // and starting from the older copy would put back what it took out. Nothing else in the app reads `from`.
  const path = location.pathname;
  const state = location.state;
  useEffect(() => {
    if (from === null) return;
    const old = legacyFromMemory(directory, from);
    if (old) rememberDirectoryLeft(directory, old.query, old.search, path);
    const copy = new URLSearchParams(window.location.search);
    if (!copy.has(FROM_PARAM)) return;
    copy.delete(FROM_PARAM);
    setParams(copy, { replace: true, state });
  }, [from, directory, path, setParams, state]);

  return held.current.link;
}
