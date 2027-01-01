// Every screen added by Project Aurelia's QA thread, by id. The original screens stay in fixtures.ts.
import { C7_STU_SCREENS } from "./c7stu"; // C7 STU: FIRST on purpose: its ids set the flags c4stu/c5stu/c6stu read as they load
import { ADMIN_SCREENS } from "./admin";
import { AUTH_SCREENS } from "./auth";
import { FAMILY_SCREENS } from "./family";
import { STUDENT_SCREENS } from "./student";
import { TEACHER_SCREENS } from "./teacher";
import { C1_PROFILE_SCREENS } from "./c1profiles";
import { C1_STU_PAGES_SCREENS } from "./c1stupages";
import { C1LI_SCREENS } from "./c1li";
import { C1_CLASSES_SCREENS } from "./c1classes";
import { C1FIN_SCREENS } from "./c1fin";
import { C1OPS_SCREENS } from "./c1ops";
import { C1_ADMSYS_SCREENS } from "./c1admsys";
import { C1_TCH_DAY_SCREENS } from "./c1tchday";
import { C1_AUTH_HOME_SCREENS } from "./c1authhome";
import { C1_TCH_PAGES_SCREENS } from "./c1tchpages";
import { C1_FIN_PAY_REP_SCREENS } from "./c1finpayrep";
import { C4_FAM_SCREENS } from "./c4fam";
import { C5_FAM_SCREENS } from "./c5fam";
import { C6_FAM_SCREENS } from "./c6fam";
import { C7_FAM_SCREENS } from "./c7fam";
import { C4_TCH_SCREENS } from "./c4tch";
import { C4_FIN_SCREENS } from "./c4fin";
import { C4_STU_SCREENS } from "./c4stu";
import { C4LI_SCREENS } from "./c4li";
import { C4ADM_SCREENS } from "./c4adm";
import { C5_STU_SCREENS } from "./c5stu";
import { C5ADM_SCREENS } from "./c5adm";
import { C6ADM_SCREENS } from "./c6adm";
import { C7ADM_SCREENS } from "./c7adm";
import { C8ADM_SCREENS } from "./c8adm";
import { C9ADM_SCREENS } from "./c9adm";
import { C5LI_SCREENS } from "./c5li";
import { C6_TCH_SCREENS } from "./c6tch";
import { C7_TCH_SCREENS } from "./c7tch";
import { C6LI_SCREENS } from "./c6li";
import { VOICE_SCREENS } from "./voice";
import { C6_STU_SCREENS } from "./c6stu";
import { C7LI_SCREENS } from "./c7li";
import { C8LI_SCREENS } from "./c8li";
import { C9LI_SCREENS } from "./c9li";
import { C10LI_SCREENS } from "./c10li";
import { C11LI_SCREENS } from "./c11li";
import { CHILD_PART_SCREENS } from "./childPart";
import { CLOSED_DAYS_SCREENS } from "./closedDays";
import { CLASS_HIGHLIGHT_SCREENS } from "./classHighlights";
import { UXAUDIT_SCREENS } from "./uxaudit";
import { ZALOFOLD_SCREENS } from "./zalofold";
import { CONTROL_CENTER_SCREENS } from "./controlcenter";
import { PARENT_REPORT_FLOW_SCREENS } from "./parentReportFlow";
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
  ...C1LI_SCREENS,
  ...C1_CLASSES_SCREENS,
  ...C1FIN_SCREENS,
  ...C1OPS_SCREENS,
  ...C1_ADMSYS_SCREENS,
  ...C1_TCH_DAY_SCREENS,
  ...C1_AUTH_HOME_SCREENS,
  ...C1_TCH_PAGES_SCREENS,
  ...C1_FIN_PAY_REP_SCREENS,
  ...C4_FAM_SCREENS,
  ...C5_FAM_SCREENS, // C5 FAM: the family states with a scroll anchor, the all-left family, the home's real id
  ...C6_FAM_SCREENS, // C6 FAM: the all-left states from the top, the home with nobody studying now
  ...C7_FAM_SCREENS, // C7 FAM: Class reports, Homework and the Schedule with nobody studying now or the list failed
  ...C4_TCH_SCREENS,
  ...C4_FIN_SCREENS, // C4-FIN: fin-periods again, months pinned (after C1FIN on purpose)
  ...C4_STU_SCREENS,
  ...C4LI_SCREENS,
  ...C4ADM_SCREENS,
  ...C5_STU_SCREENS,
  ...C5ADM_SCREENS,
  ...C6ADM_SCREENS, // C6 ADM: the Schedule's opening at 1024/1280/1440, Today and the Ended table scrolled by the window
  ...C7ADM_SCREENS, // C7 ADM: Today, the Ended table and the weekly lessons lifted to the first screen (no scroll)
  ...C8ADM_SCREENS, // C8 ADM: the Schedule's box after a page scroll, Points and rankings' four states, table heads in their boxes
  ...C9ADM_SCREENS, // C9 ADM: the home with Today on the first screen at every width (held after the lift)
  ...C5LI_SCREENS,
  ...C6_TCH_SCREENS, // C6 TCH: the R9 teacher states (links, Materials, Next lessons failed save, engagement between lessons)
  ...C7_TCH_SCREENS, // C7 TCH: R10's teacher states (a failed save said once, the row with the sheet closed, a uuid class, payroll unavailable)
  ...C6LI_SCREENS, // C6 LI: R9's states at first paint (a lift, never a scroll), and &lift= for any screen
  ...VOICE_SCREENS, // voice (1 Dec 2026): the daily reading, its lesson action, the report's voice part, voice points
  ...C6_STU_SCREENS, // C6 STU: no screens, only flags (&camera, &record, &readback, &thanks, &drive=join)
  ...C7_STU_SCREENS, // C7 STU: one id per student state, every flag implied (R10 section 7)
  ...C7LI_SCREENS, // C7 LI: R10's states on the first screen from the URL alone (a fold or a tall window, never a scroll or a lift)
  ...C8LI_SCREENS, // C8 LI: R11's states, and the stale approval (approved elsewhere while the page was open)
  ...C9LI_SCREENS, // C9 LI: R12's states; folds that hold (no wait for a dialog to leave), the 375 x 667 and 768 x 1024 bars
  ...C10LI_SCREENS, // C10 LI: a failed check over an approval on record; the loader, offline and error screens (R13)
  ...CLOSED_DAYS_SCREENS, // closed days on the staff and family calendars, and the admin card that sets them
  ...CHILD_PART_SCREENS, // each child's part of the lesson report: a line used, little heard, nothing heard, absent, taps
  ...C11LI_SCREENS, // C11 LI: What was recorded opened; the database's own refusal with its Details (R14)
  ...CLASS_HIGHLIGHT_SCREENS, // class highlights (1 Dec 2026): clips upload in the background
  ...ZALOFOLD_SCREENS, // Fix it's Zalo parts folded to one line (12 Dec 2026); &problems=1
  ...CONTROL_CENTER_SCREENS, // the Control center on our own server (2 Jan 2027); &old=1
  ...UXAUDIT_SCREENS, // UX audit (12 Dec 2026): Fix it's parent report pages opened on one class
  ...PARENT_REPORT_FLOW_SCREENS, // Rebuilt parent lesson report flow (/r/<token>), 21 Dec 2026
};
