/**
 * The way back from a class, and between a class and Enrolment changes (Aurelia C1, brief s.1: "Filter,
 * inspect a class, visit Enrolment changes, and return").
 *
 * - The Classes directory remembers its own address (search included) for this browser tab, so "Back to
 *   Classes" on a class page returns to the list as it was left, even after the class page is reloaded.
 *   sessionStorage only: an address such as "/admin?tab=classes&q=stars", never a child's name, and
 *   every read and write is guarded (private windows and blocked storage simply fall back).
 * - A link that leaves for another page can carry `returnTo` in the history state (the address it left
 *   and what to call it), read back by the page it opens. Only an in-app path is ever followed.
 */

export const CLASSES_DIRECTORY = "/admin?tab=classes";
const MEMORY_KEY = "hec.classes.directory";

export interface ReturnTo {
  /** An in-app path with its search, e.g. "/admin/classes/cls-1?tab=enrollments". */
  href: string;
  /** What the link calls it: "Classes", or the class's name. */
  label: string;
}

/** The path when it is an in-app path ("/..."), else null: never another site, never a protocol-relative "//". */
export function safeInternalHref(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > 2000) return null;
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) return null;
  return raw;
}

/** History state for a link that should offer the way back to `href`. */
export function returnState(href: string, label: string): { returnTo: ReturnTo } {
  return { returnTo: { href, label } };
}

/** The way back a link put in the history state, when it is well formed and in-app. */
export function readReturnTo(state: unknown): ReturnTo | null {
  if (!state || typeof state !== "object") return null;
  const raw = (state as { returnTo?: unknown }).returnTo;
  if (!raw || typeof raw !== "object") return null;
  const href = safeInternalHref((raw as { href?: unknown }).href);
  const label = (raw as { label?: unknown }).label;
  if (!href || typeof label !== "string" || label.trim() === "") return null;
  return { href, label: label.trim() };
}

/** Called by the directory whenever its address changes. */
export function rememberClassesDirectory(href: string): void {
  const safe = safeInternalHref(href);
  if (!safe || !safe.startsWith("/admin")) return;
  try {
    window.sessionStorage.setItem(MEMORY_KEY, safe);
  } catch {
    /* storage blocked: "Back to Classes" opens the plain list instead */
  }
}

/** The directory as it was last left in this tab, else the plain list. */
export function classesDirectoryHref(): string {
  try {
    const saved = safeInternalHref(window.sessionStorage.getItem(MEMORY_KEY));
    if (saved && saved.startsWith("/admin")) return saved;
  } catch {
    /* storage blocked */
  }
  return CLASSES_DIRECTORY;
}
