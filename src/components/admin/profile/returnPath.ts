/**
 * The way back from a profile to the directory it was opened from, with the
 * directory's search and filters as they were (Aurelia C1 ADM-PROFILES, item 4).
 *
 * A directory keeps its search and filters in its own address (`/students?q=lan&class=...`).
 * When a row is opened from a FILTERED directory, the profile link carries that
 * address as `?from=<the directory's path and query>`; the profile reads it back,
 * accepts it only when it is that directory's own path, and offers
 * "Back to students (filtered)". With no `from`, or one that is not the
 * directory's, the link goes to the plain directory, as before. An unfiltered
 * directory adds nothing, so the profile's address is unchanged for it.
 *
 * Pure: no React, no router, no data. Old URLs keep working: `from` is optional
 * everywhere and nothing else reads it.
 */

export type Directory = "students" | "teachers" | "families";

/** Each directory's own path. A `from` must start with exactly this. */
export const DIRECTORY_PATH: Record<Directory, string> = {
  students: "/students",
  teachers: "/teachers",
  families: "/families",
};

/** The query parameters each directory keeps its search and filters in (what makes it "filtered"). */
export const DIRECTORY_FILTER_PARAMS: Record<Directory, readonly string[]> = {
  students: ["q", "class", "inactive", "nodob"],
  teachers: ["q", "archived"],
  families: ["q"],
};

/** Parameters that change only how the rows are shown (the order): carried back, but not a filter. */
export const DIRECTORY_VIEW_PARAMS: Record<Directory, readonly string[]> = {
  students: ["sort"],
  teachers: [],
  families: [],
};

/** The parameter a profile reads its way back from. */
export const FROM_PARAM = "from";

const hasAny = (names: readonly string[], search: string): boolean => {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  return names.some((name) => {
    const value = params.get(name);
    return value !== null && value !== "";
  });
};

/** True when this query string holds at least one of the directory's search or filter parameters. */
export function isFilteredDirectory(directory: Directory, search: string): boolean {
  return hasAny(DIRECTORY_FILTER_PARAMS[directory], search);
}

/** True when the list differs from the plain one in any way worth returning to: a filter, or the order. */
export function isChangedDirectory(directory: Directory, search: string): boolean {
  return isFilteredDirectory(directory, search) || hasAny(DIRECTORY_VIEW_PARAMS[directory], search);
}

/**
 * The address a directory row opens. `directorySearch` is the directory's own
 * query string as it is now (`location.search`). Filtered or re-sorted: the
 * profile path plus `?from=<directory path + query>`. Otherwise the profile path
 * alone (the address every other link in the app uses).
 */
export function profileHref(directory: Directory, id: string, directorySearch: string): string {
  const base = `${DIRECTORY_PATH[directory]}/${id}`;
  if (!isChangedDirectory(directory, directorySearch)) return base;
  const query = directorySearch.startsWith("?") ? directorySearch : `?${directorySearch}`;
  return `${base}?${FROM_PARAM}=${encodeURIComponent(`${DIRECTORY_PATH[directory]}${query}`)}`;
}

export interface ReturnLink {
  /** Where the link goes: the directory with its query, or the plain directory. */
  to: string;
  /** "Back to students (filtered)" or "Back to students". */
  label: string;
  /** The link restores a search or a filter. */
  filtered: boolean;
}

/**
 * The profile's way back, from its own `from` parameter (`null` when absent).
 * Accepted only when it is the directory's own path, alone or followed by a
 * query: anything else (another page, another site, a malformed value) falls
 * back to the plain directory.
 */
export function returnLink(directory: Directory, from: string | null): ReturnLink {
  const path = DIRECTORY_PATH[directory];
  const plain: ReturnLink = { to: path, label: `Back to ${directory}`, filtered: false };
  if (from === null || from === "") return plain;
  if (from !== path && !from.startsWith(`${path}?`)) return plain;
  // No second path, no scheme, no backslash or control character: an internal address of this directory only.
  if (from.includes("\\") || from.includes("//") || [...from].some((ch) => ch.charCodeAt(0) < 0x20)) return plain;
  const query = from.slice(path.length);
  const filtered = isFilteredDirectory(directory, query);
  return {
    to: from,
    label: filtered ? `Back to ${directory} (filtered)` : `Back to ${directory}`,
    filtered,
  };
}
