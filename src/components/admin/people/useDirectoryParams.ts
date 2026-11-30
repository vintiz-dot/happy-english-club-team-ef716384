/**
 * A directory's filters live in its own address (Aurelia C1 ADM-PROFILES, item 4): `/students?class=...&sort=...`,
 * `/teachers?archived=1`. So a refresh, a shared link and the way back from a profile land on the same list. Every
 * write uses `replace` (no history entry per change) and keeps every other parameter (a tab, the preview's own) and
 * the history state. An address with none of them is the plain list, as before.
 *
 * The typed SEARCH is a name, so it is NOT in the address (C2 ADM, QA-ENGINEERING-2 Minor 7: children's names sat
 * in browser history on shared school PCs, in shared links and in request logs). It lives in this tab's memory of
 * the directory (sessionStorage, `rememberDirectory` in profile/returnPath.ts) and comes back:
 *   - from a link that hands it over in the history state (a profile's "Back to students (filtered)", "Find it in
 *     Families");
 *   - on Back, Forward or a reload (the browser's own navigation), from the memory;
 *   - from an old link's `?q=`, read once and then taken out of the address.
 * A fresh visit (the menu, a plain link) starts with an empty search, as a fresh address did.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigationType, useSearchParams } from "react-router-dom";
import {
  FROM_PARAM,
  readDirectoryMemory,
  readDirectorySearch,
  rememberDirectory,
  rememberDirectoryLeft,
  queryWithout,
  type Directory,
} from "@/components/admin/profile/returnPath";

/** A change to the query: a value sets the parameter, null or "" removes it. */
export type ParamChanges = Record<string, string | null>;

/** The query with `changes` applied; every other parameter kept. Pure. */
export function applyParams(search: string | URLSearchParams, changes: ParamChanges): URLSearchParams {
  const next = new URLSearchParams(typeof search === "string" ? (search.startsWith("?") ? search.slice(1) : search) : search);
  for (const [name, value] of Object.entries(changes)) {
    if (value === null || value === "") next.delete(name);
    else next.set(name, value);
  }
  return next;
}

/** "?a=1&b=2", or "" when empty. Pure. */
export function searchString(params: URLSearchParams): string {
  const s = params.toString();
  return s ? `?${s}` : "";
}

/**
 * The directory's query and a way to change parts of it (with `replace`, the history state kept).
 * Make one call per change: React Router's setter starts from the address of the current render, so two calls in
 * one tick would lose the first.
 */
export function useDirectoryParams(): [URLSearchParams, (changes: ParamChanges) => void] {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const state = useRef<unknown>(location.state);
  state.current = location.state;
  const update = useCallback(
    (changes: ParamChanges) => {
      setParams((prev) => applyParams(prev, changes), { replace: true, state: state.current });
    },
    [setParams],
  );
  return [params, update];
}

/**
 * The search box's text, kept OUT of the address (see the file's header). `text` is what is typed (shown at once);
 * `asked` is the same after a pause (what a server read should use); `pending` while they differ. `directory` names
 * the list whose memory it reads and writes; without it the search is this page's alone.
 *
 * `name` is the old address parameter ("q"): an old link that carries it opens with that search, and the parameter
 * is then taken out of the address.
 */
export function useSearchText(name: string = "q", pauseMs: number = 300, directory?: Directory) {
  const [params, update] = useDirectoryParams();
  const location = useLocation();
  const navigation = useNavigationType();
  const legacy = params.get(name);

  // Where the search comes back from, decided once when the list opens. Back, Forward and a reload ("POP") bring
  // back the list as it was last shown in this tab (an old `?q=` in the address being opened wins); a link
  // ("PUSH") brings what it handed over, else an old `?q=`, else nothing.
  const [initial] = useState<string>(() => {
    const handed = readDirectorySearch(location.state);
    if (navigation === "POP") {
      if (legacy !== null) return legacy;
      const memory = directory ? readDirectoryMemory(directory) : null;
      if (memory) return memory.search;
      return handed ?? "";
    }
    if (handed !== null) return handed;
    return legacy ?? "";
  });
  const [text, setText] = useState(initial);
  const [asked, setAsked] = useState(initial);

  // An old `?q=`: taken out of the address once read (replace; every other parameter and the state kept).
  const legacySeen = legacy !== null;
  useEffect(() => {
    if (legacySeen) update({ [name]: null });
  }, [legacySeen, name, update]);

  // A link to this list while it is already open (a new entry, "PUSH"; never this list's own replace, whose writes
  // keep the state): the search it hands over, else an old `?q=` it carries, else none. So the menu's plain link
  // to the same list clears the box, as a plain address did before.
  const handedNow = readDirectorySearch(location.state);
  const entry = location.key;
  useEffect(() => {
    if (navigation !== "PUSH") return;
    const next = handedNow ?? legacy ?? "";
    setText(next);
    setAsked(next);
  }, [entry, navigation, handedNow, legacy]);

  // The pause before what is typed is asked for.
  useEffect(() => {
    if (text === asked) return;
    const timer = window.setTimeout(() => setAsked(text), pauseMs);
    return () => window.clearTimeout(timer);
  }, [text, asked, pauseMs]);

  // The list as it is shown now, for the way back from a profile: its filters (the address without the search and
  // without an old way back) and the search asked.
  const filters = queryWithout(location.search, [name, FROM_PARAM]);
  useEffect(() => {
    if (directory) rememberDirectory(directory, filters, asked);
  }, [directory, filters, asked]);

  // As the list closes: the page it was left for (React Router has already put that address in the bar) and the box
  // as it stood, typed text included (a row can be opened before the pause), so only that profile offers "Back to
  // students (filtered)", and it brings back exactly what was on screen.
  const leaving = useRef({ filters, text });
  leaving.current = { filters, text };
  useEffect(() => {
    if (!directory) return;
    return () => rememberDirectoryLeft(directory, leaving.current.filters, leaving.current.text, window.location.pathname);
  }, [directory]);

  // `also`: other parameters to change in the SAME write. React Router's setter does not queue: two writes in one
  // tick would each start from the same address, and the second would undo the first.
  const clear = useCallback(
    (also: ParamChanges = {}) => {
      setText("");
      setAsked("");
      if (Object.keys(also).length > 0) update(also);
    },
    [update],
  );

  return { text, setText, asked, pending: text !== asked, clear };
}
