/**
 * ONE rule for a level's title wherever a child can see it (Aurelia STU-HOME round 3, lead's decision 3):
 *   teen                      no title: the level is "Level N" (a 15-year-old is not a "Brain Master", brief G5)
 *   early, young, junior      the title from getLevelTitle, up to level 10, where the titles end
 *                             (getLevelTitle repeats "Supreme Scholar" above it and the server's levels are uncapped)
 *   above level 10, any band  no title: "Level N"
 * Every student surface that prints a level title asks here (Grep `levelTitleFor` / `levelNameFor`): the home's
 * ring, journey and ribbon, the level-up moment, the profile card, the inactive landing, the analytics pop-up.
 * The band is the VIEWER's (useAgeBand); outside the student shell (staff) it answers junior, so staff keep the titles.
 * src/lib/levelUtils.ts is not changed.
 */
import { getLevelTitle } from "@/lib/levelUtils";
import type { AgeBand } from "@/lib/ageBand";

/** The level's title for this band, or null when the band (or the level) shows the number only. */
export function levelTitleFor(level: number, band: AgeBand): string | null {
  if (band === "teen") return null;
  if (!Number.isFinite(level) || level < 1 || level > 10) return null;
  return getLevelTitle(level);
}

/**
 * The Vietnamese of each title (round 4, R3 finding 8: the young ribbon was English only). Drafts, `draft` in the
 * STU-HOME status file's strings list. Same rule as levelTitleFor: null where the band shows the number only.
 */
const LEVEL_TITLES_VI: Record<number, string> = {
  1: "Nhà thám hiểm tập sự",
  2: "Ngôi sao đang lên",
  3: "Người tìm tri thức",
  4: "Chiến binh đố vui",
  5: "Hiệp sĩ học giả",
  6: "Bậc thầy trí tuệ",
  7: "Phù thủy thông thái",
  8: "Nhà vô địch lớn",
  9: "Huyền thoại xuất sắc",
  10: "Học giả tối cao",
};

export function levelTitleViFor(level: number, band: AgeBand): string | null {
  if (levelTitleFor(level, band) === null) return null;
  return LEVEL_TITLES_VI[level] ?? null;
}

/** The level's name for this band: its title where the band shows one, else "Level N" (pass the band's own words). */
export function levelNameFor(level: number, band: AgeBand, levelLabel: (n: number) => string): string {
  return levelTitleFor(level, band) ?? levelLabel(level);
}
