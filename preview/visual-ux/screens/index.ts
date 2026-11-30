// Every screen added by Project Aurelia's QA thread, by id. The original screens stay in fixtures.ts.
import { ADMIN_SCREENS } from "./admin";
import { AUTH_SCREENS } from "./auth";
import { FAMILY_SCREENS } from "./family";
import { STUDENT_SCREENS } from "./student";
import { TEACHER_SCREENS } from "./teacher";
import { C1_PROFILE_SCREENS } from "./c1profiles";
import { C1_STU_PAGES_SCREENS } from "./c1stupages";
import type { ScreenDef } from "./types";

export const SCREENS: Record<string, ScreenDef> = {
  ...AUTH_SCREENS,
  ...FAMILY_SCREENS,
  ...ADMIN_SCREENS,
  ...TEACHER_SCREENS,
  ...STUDENT_SCREENS,
  // Continuation round C1 (30 Nov 2026): one file per unit.
  ...C1_STU_PAGES_SCREENS,
  ...C1_PROFILE_SCREENS,
};
