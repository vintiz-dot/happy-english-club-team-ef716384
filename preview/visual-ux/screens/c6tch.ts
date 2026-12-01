// C6 TCH (R9-TEACHER): capturable states for this round, each reachable by URL with no click. Made-up people only.
// Registered in screens/index.ts with one line (`...C6_TCH_SCREENS`).
//
// Every screen is an existing teacher screen from c1tchday / c1tchpages / c4tch with parameters preset.
//
//   c6-home-links           /teacher/dashboard                         the NOW card's quiet links (no orphan at 390 / 1024;
//                                                                      &lessons=soon, or a running lesson, adds Leaderboard)
//   c6-class-materials      /teacher/classes/cls-c1-sun?tab=materials  the Materials tab (menu names, three groups)
//   c6-class-next-failed    /teacher/classes/cls-c1-sun?tab=calendar   a save from the calendar that fails (503): the Next
//                                                                      lessons row says "Not saved" and "Open and try again"
//   c6-class-between        /teacher/classes/cls-c1-sun?tab=calendar   Live engagement with no lesson running (still line)
//   c6-journal-class-note   /teacher/journal?class=<id>                the class note inside the Class journals tab
//
// The payroll page's unavailable figure is the existing `c1-teacher-payroll` (c1finpayrep.ts).
import { params } from "../helpers";
import { C1_TCH_DAY_SCREENS } from "./c1tchday";
import { C1_TCH_PAGES_SCREENS } from "./c1tchpages";
import { C4_TCH_SCREENS } from "./c4tch";
import type { DbPart, ScreenDef } from "./types";

const CLASS_SUN = "cls-c1-sun";

function derive(base: ScreenDef, preset: Record<string, string>, extra: Partial<ScreenDef> = {}): ScreenDef {
  return {
    ...base,
    ...extra,
    build: (): DbPart => {
      for (const [k, v] of Object.entries(preset)) if (!params.has(k)) params.set(k, v);
      return base.build();
    },
  };
}

const REGISTER = C1_TCH_DAY_SCREENS["c1-register"];

export const C6_TCH_SCREENS: Record<string, ScreenDef> = {
  "c6-home-links": C1_TCH_DAY_SCREENS["c1-home"],
  "c6-class-materials": derive(REGISTER, {}, { path: `/teacher/classes/${CLASS_SUN}`, query: { tab: "materials" } }),
  // The same autopilot as c4-register-saved-toast: it opens the lesson's register from the calendar and presses Save.
  "c6-class-next-failed": derive(C4_TCH_SCREENS["c4-register-saved-toast"], { save: "fail" }),
  "c6-class-between": C4_TCH_SCREENS["c4-class"],
  "c6-journal-class-note": C1_TCH_PAGES_SCREENS["c1-journal-link"],
};
