/**
 * The way back from a profile, with the directory's search and filters as they were (Aurelia C1 ADM-PROFILES,
 * item 4), and with no child's name in an address (C2 ADM, QA-ENGINEERING-2 Minor 7).
 *
 * One rule for the three profiles and the class page (R5 Minor):
 *   1. a `returnTo` in the history state, put there by the link that opened the page (Home's "Start here", a
 *      family's child rows): "Back to Home", "Back to Gia đình Hoàng";
 *   2. an old link's `?from=<directory path and query>` (read once; the page then takes it out of the address);
 *   3. the directory as it was last left in this browser tab (sessionStorage, below): "Back to students (filtered)";
 *   4. the plain directory: "Back to students".
 *
 * Where the search lives: a directory keeps its FILTERS in its own address (`/students?class=...&sort=...`), but the
 * typed SEARCH (a name) only in this tab's sessionStorage and in the history state of the link that goes back to
 * it. Before C2 the search was `?q=<name>` and every profile link copied it into `?from=`, so children's names sat in
 * browser history on shared school PCs, in shared links and in request logs on a reload. An old `?q=` or `?from=`
 * still opens what it named: it is read once and then dropped from the address.
 *
 * No React, no router, no data. Storage reads and writes are guarded: private windows and blocked storage simply
 * fall back to the plain directory.
 */
import { readReturnTo } from "@/components/admin/class/returnPath";

export type Directory = "students" | "teachers" | "families";

/** Each directory's own path. A `from` must start with exactly this. */
export const DIRECTORY_PATH: Record<Directory, string> = {
  students: "/students",
  teachers: "/teachers",
  families: "/families",
};

/** The filters each directory keeps in its address (ids and switches, never a name): what makes it "filtered". */
export const DIRECTORY_FILTER_PARAMS: Record<Directory, readonly string[]> = {
  students: ["class", "inactive", "nodob"],
  teachers: ["archived"],
  families: [],
};

/** Parameters that change only how the rows are shown (the order): carried back, but not a filter. */
export const DIRECTORY_VIEW_PARAMS: Record<Directory, readonly string[]> = {
  students: ["sort"],
  teachers: [],
  families: [],
};

/** The old search parameter. Read once from an old link, then taken out of the address; never written. */
export const SEARCH_PARAM = "q";

/** The old way-back parameter on a profile. Read once from an old link, then taken out of the address; never written. */
export const FROM_PARAM = "from";

const params = (search: string): URLSearchParams =>
  new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);

const hasAny = (names: readonly string[], search: string): boolean => {
  const p = params(search);
  return names.some((name) => {
    const value = p.get(name);
    return value !== null && value !== "";
  });
};

/** "?a=1&b=2" without the named parameters, or "" when nothing is left. */
export function queryWithout(search: string, names: readonly string[]): string {
  const p = params(search);
  for (const n of names) p.delete(n);
  const s = p.toString();
  return s ? `?${s}` : "";
}

/** True when this query string holds at least one of the directory's filter parameters. */
export function isFilteredDirectory(directory: Directory, search: string): boolean {
  return hasAny(DIRECTORY_FILTER_PARAMS[directory], search);
}

/**
 * The address a directory row opens: the profile's own path, nothing added (the way back is in the directory's
 * memory, not in the address). The same address every other link in the app uses.
 */
export function profileHref(directory: Directory, id: string): string {
  return `${DIRECTORY_PATH[directory]}/${id}`;
}

// ---------------------------------------------------------------- the directory's memory (this tab only)

/** The directory as it was last shown: its filters (the address's query, no search) and the search typed. */
export interface DirectoryMemory {
  /** "?class=...&sort=...", or "" */
  query: string;
  /** what the search box asked for, or "" */
  search: string;
}

const memoryKey = (directory: Directory) => `hec.directory.${directory}`;

/** A query string fit to remember: "" or "?...", in-app only, and never carrying a search or a way back. */
function cleanQuery(query: unknown): string | null {
  if (typeof query !== "string" || query.length > 2000) return null;
  if (query !== "" && !query.startsWith("?")) return null;
  if (query.includes("\\") || query.includes("//") || [...query].some((ch) => ch.charCodeAt(0) < 0x20)) return null;
  return queryWithout(query, [SEARCH_PARAM, FROM_PARAM]);
}

/** Called by the directory whenever what it shows changes. */
export function rememberDirectory(directory: Directory, query: string, search: string): void {
  const q = cleanQuery(query);
  if (q === null) return;
  try {
    window.sessionStorage.setItem(memoryKey(directory), JSON.stringify({ query: q, search: search.slice(0, 200) }));
  } catch {
    /* storage blocked: the way back opens the plain list */
  }
}

/** The directory as it was last left in this tab, or null. */
export function readDirectoryMemory(directory: Directory): DirectoryMemory | null {
  try {
    const raw = window.sessionStorage.getItem(memoryKey(directory));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { query?: unknown; search?: unknown };
    const query = cleanQuery(parsed?.query);
    const search = typeof parsed?.search === "string" ? parsed.search.slice(0, 200) : "";
    return query === null ? null : { query, search };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- the search a link hands the directory

/** History state that hands a directory the search to show (the way back from a profile, "Find it in Families"). */
export function directorySearchState(search: string): { directorySearch: string } {
  return { directorySearch: search };
}

/** The search a link handed over in the history state, or null. */
export function readDirectorySearch(state: unknown): string | null {
  if (!state || typeof state !== "object") return null;
  const v = (state as { directorySearch?: unknown }).directorySearch;
  return typeof v === "string" ? v.slice(0, 200) : null;
}

// ---------------------------------------------------------------- the profile's way back

export interface ReturnLink {
  /** Where the link goes: the page it came from, the directory with its filters, or the plain directory. */
  to: string;
  /** "Back to Home", "Back to students (filtered)", "Back to students". */
  label: string;
  /** The link restores a search or a filter. */
  filtered: boolean;
  /** History state for the link (the search, when it goes back to a searched directory). */
  state?: { directorySearch: string };
}

/** An old `?from=` value, when it is the directory's own path (alone or with a query); else null. */
function legacyFrom(directory: Directory, from: string | null | undefined): DirectoryMemory | null {
  const path = DIRECTORY_PATH[directory];
  if (from === null || from === undefined || from === "") return null;
  if (from !== path && !from.startsWith(`${path}?`)) return null;
  // No second path, no scheme, no backslash or control character: an internal address of this directory only.
  if (from.includes("\\") || from.includes("//") || [...from].some((ch) => ch.charCodeAt(0) < 0x20)) return null;
  const query = from.slice(path.length);
  return { query: queryWithout(query, [SEARCH_PARAM, FROM_PARAM]), search: params(query).get(SEARCH_PARAM) ?? "" };
}

/** The directory's way back from a memory (or an old `from`): its filters in the address, its search in the state. */
function directoryLink(directory: Directory, memory: DirectoryMemory): ReturnLink {
  const path = DIRECTORY_PATH[directory];
  const filtered = memory.search.trim() !== "" || isFilteredDirectory(directory, memory.query);
  return {
    to: `${path}${memory.query}`,
    label: filtered ? `Back to ${directory} (filtered)` : `Back to ${directory}`,
    filtered,
    state: memory.search.trim() !== "" ? directorySearchState(memory.search) : undefined,
  };
}

/**
 * The profile's way back, by the one rule above. `state` is the page's history state, `from` an old link's `?from=`
 * (null when absent), `memory` the directory's memory (`readDirectoryMemory`).
 */
export function returnLink(
  directory: Directory,
  sources: { state?: unknown; from?: string | null; memory?: DirectoryMemory | null } = {},
): ReturnLink {
  const cameFrom = readReturnTo(sources.state);
  if (cameFrom) return { to: cameFrom.href, label: `Back to ${cameFrom.label}`, filtered: false };
  const old = legacyFrom(directory, sources.from);
  if (old) return directoryLink(directory, old);
  if (sources.memory) return directoryLink(directory, sources.memory);
  return { to: DIRECTORY_PATH[directory], label: `Back to ${directory}`, filtered: false };
}

/** What an old `?from=` asked for, so the page can remember it before taking it out of the address; null otherwise. */
export function legacyFromMemory(directory: Directory, from: string | null | undefined): DirectoryMemory | null {
  return legacyFrom(directory, from);
}
