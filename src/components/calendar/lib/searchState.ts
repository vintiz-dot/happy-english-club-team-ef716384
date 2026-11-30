/**
 * Page state kept in the address (Aurelia C1, admin "return to the previous query, period or filter"):
 * a class, a lesson or a period that is opened and left comes back as it was, after Back and after a
 * reload. Only presentation lives here (which month, which view, which filter); no read or write of
 * data depends on it, and an address without these parameters opens exactly as before.
 *
 * Every write REPLACES the history entry unless `push` is asked for (Back keeps meaning "the page I
 * was on"), and starts from the address as it is at that moment (window.location: BrowserRouter
 * changes it synchronously on navigate), not from a render's copy, so two writes in one event (a day
 * opened from the month: its date and the day view) both land. The entry keeps the state it had
 * (react-router keeps it under `usr`) unless a new one is given.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams, type NavigateFunction } from "react-router-dom";

export interface PatchSearchOptions {
  /** A new history entry (a lesson opened), instead of replacing this one. */
  push?: boolean;
  /** History state for the entry written. Default: the state the current entry holds. */
  state?: unknown;
}

/** Set (a string) or remove (null or "") search parameters, keeping every other one. */
export function patchSearch(
  navigate: NavigateFunction,
  patch: Record<string, string | null>,
  options: PatchSearchOptions = {},
): void {
  if (typeof window === "undefined") return;
  const current = new URLSearchParams(window.location.search);
  const next = new URLSearchParams(current);
  for (const [key, value] of Object.entries(patch)) {
    if (value === null || value === "") next.delete(key);
    else next.set(key, value);
  }
  const search = next.toString();
  if (!options.push && search === current.toString()) return;
  const kept = (window.history.state as { usr?: unknown } | null)?.usr;
  navigate(
    { search: search ? `?${search}` : "" },
    { replace: !options.push, state: options.state !== undefined ? options.state : kept },
  );
}

/**
 * One piece of state mirrored in one search parameter. The value is held locally, so a text field bound
 * to it never waits for the router; a change writes the address (replace); the fallback is written as no
 * parameter at all. When the address changes on its own (a link to the same page, Back), the value follows.
 */
export function useParamState<T extends string>(
  key: string,
  read: (raw: string | null) => T,
  fallback: T,
): [T, (next: T) => void] {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const fromAddress = read(params.get(key));
  const [value, setValue] = useState<T>(fromAddress);
  // What this hook last wrote, and every value it wrote since the address last caught up: the router
  // may show an older write of ours a render late while the person is still typing, and that echo must
  // not be taken for an outside change (it would put back a letter already deleted, or drop one typed).
  const known = useRef<T>(fromAddress);
  const echoes = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (fromAddress === known.current) {
      echoes.current.clear();
      return;
    }
    if (echoes.current.has(fromAddress)) return;
    known.current = fromAddress;
    echoes.current.clear();
    setValue(fromAddress);
  }, [fromAddress]);

  const set = useCallback(
    (next: T) => {
      known.current = next;
      echoes.current.add(next);
      setValue(next);
      patchSearch(navigate, { [key]: next === fallback ? null : next });
    },
    [key, fallback, navigate],
  );

  return [value, set];
}

/** "2026-11" when it is a real month, else null. */
export function readMonthParam(raw: string | null): string | null {
  if (!raw || !/^\d{4}-(0[1-9]|1[0-2])$/.test(raw)) return null;
  return raw;
}

/** "2026-11-30" when it is a real calendar day, else null. */
export function readDayParam(raw: string | null): string | null {
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  const [y, m, d] = raw.split("-").map(Number);
  const probe = new Date(Date.UTC(y, m - 1, d));
  return probe.getUTCFullYear() === y && probe.getUTCMonth() === m - 1 && probe.getUTCDate() === d ? raw : null;
}
