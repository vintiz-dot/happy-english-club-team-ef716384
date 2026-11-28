// Every screen added by Project Aurelia's QA thread, by id. The original screens stay in fixtures.ts.
import { ADMIN_SCREENS } from "./admin";
import { AUTH_SCREENS } from "./auth";
import { FAMILY_SCREENS } from "./family";
import { STUDENT_SCREENS } from "./student";
import { TEACHER_SCREENS } from "./teacher";
import type { ScreenDef } from "./types";

export const SCREENS: Record<string, ScreenDef> = {
  ...AUTH_SCREENS,
  ...FAMILY_SCREENS,
  ...ADMIN_SCREENS,
  ...TEACHER_SCREENS,
  ...STUDENT_SCREENS,
};
