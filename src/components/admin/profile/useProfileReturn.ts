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
  rememberDirectory,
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
      link: returnLink(directory, { state: location.state, from, memory: readDirectoryMemory(directory) }),
    };
  }

  // An old `?from=`: remember what it asked for, then take it out of the address (replace; the tab and the history
  // state are kept). Nothing else in the app reads it.
  useEffect(() => {
    if (from === null) return;
    const old = legacyFromMemory(directory, from);
    if (old) rememberDirectory(directory, old.query, old.search);
    const copy = new URLSearchParams(params);
    copy.delete(FROM_PARAM);
    setParams(copy, { replace: true, state: location.state });
  }, [from, directory, params, setParams, location.state]);

  return held.current.link;
}
