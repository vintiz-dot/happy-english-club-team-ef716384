/**
 * A directory's search and filters live in its own address (Aurelia C1
 * ADM-PROFILES, item 4): `/students?q=lan&class=...`, `/teachers?q=ha&archived=1`,
 * `/families?q=nguyen`. So a refresh, a shared link, and the way back from a
 * profile ("Back to students (filtered)") land on the same list. Every write
 * uses `replace` (no history entry per keystroke) and keeps every other
 * parameter (a tab, the preview's own). An address with none of them is the
 * plain list, as before.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";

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
 * The directory's query and a way to change parts of it (with `replace`).
 * Make one call per change: React Router's setter starts from the address of
 * the current render, so two calls in one tick would lose the first.
 */
export function useDirectoryParams(): [URLSearchParams, (changes: ParamChanges) => void] {
  const [params, setParams] = useSearchParams();
  const update = useCallback(
    (changes: ParamChanges) => {
      setParams((prev) => applyParams(prev, changes), { replace: true });
    },
    [setParams],
  );
  return [params, update];
}

/**
 * The search box's text, kept in the address under `name` after a pause.
 * `text` is what is typed (shown at once); `asked` is what the address holds
 * (what a server read should use); `pending` while they differ. When the
 * address changes by itself (Back, a link), the box follows it.
 */
export function useSearchText(name: string = "q", pauseMs: number = 300) {
  const [params, update] = useDirectoryParams();
  const asked = params.get(name) ?? "";
  const [text, setText] = useState(asked);
  // The value this hook last wrote (or first read), to tell its own writes from the address changing by itself.
  const written = useRef(asked);

  useEffect(() => {
    if (asked === written.current) return;
    written.current = asked;
    setText(asked);
  }, [asked]);

  useEffect(() => {
    if (text === asked) return;
    const timer = window.setTimeout(() => {
      written.current = text;
      update({ [name]: text === "" ? null : text });
    }, pauseMs);
    return () => window.clearTimeout(timer);
  }, [text, asked, update, name, pauseMs]);

  // `also`: other parameters to change in the SAME write. React Router's setter does not queue:
  // two writes in one tick would each start from the same address, and the second would undo the first.
  const clear = useCallback(
    (also: ParamChanges = {}) => {
      setText("");
      written.current = "";
      update({ ...also, [name]: null });
    },
    [update, name],
  );

  return { text, setText, asked, pending: text !== asked, clear };
}
