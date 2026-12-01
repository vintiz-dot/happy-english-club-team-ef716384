/**
 * The family shell's name for the page the parent is on, in both languages (Aurelia C4 FAM, R7 Navigation minor 8 /
 * Reports minor 5): the SAME words as the family navigation (navCopy "family.*", the row and the bar), so the header
 * and the menu name a page one way. Null where the page is not one of the family navigation's places; the shell then
 * keeps the English title it already prints. Pure.
 */
import { FAMILY_NAV, linkActive } from "@/lib/navSections";
import { navCopy } from "@/lib/copy/navigation";

export function familyShellTitle(pathname: string, search: string): { en: string; vi: string } | null {
  // The most specific match wins: a path with a query (the schedule tab) before a bare path.
  const items = [...FAMILY_NAV].sort((a, b) => b.path.length - a.path.length);
  const hit = items.find((i) => linkActive(i.path, pathname, search));
  if (!hit) return null;
  const c = navCopy[hit.copy];
  return { en: c.en, vi: c.vi };
}
