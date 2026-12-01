// Aurelia C4 LI: the states R7-LI-AUTH could not see, each reachable by its OWN screen id, with no click and no
// URL-encoding trick. Built on the c1li screens (the same made-up school, teacher, lesson and children; nobody here
// is real). Where a state needs a click (an open dialog, a busy confirm) or a place below the first screen, the
// preview presses and scrolls itself once the page is drawn, as main.tsx does for `pressTab`.
//
//   c4li-report               /teacher/lesson-report/ses-lr-1?view=report: the Report region (the workspace's
//                             default) with a draft that has nothing left to fix: "Ready to approve".
//   c4li-report-problems      the same with an undecided name suggestion: "N things to fix" under the draft's status,
//                             the problem list at Approve and, on a phone, the sticky bar's "Show me".
//   c4li-approve-busy         Approve pressed, then "Approve and share" in the dialog; the approval never answers, so
//                             the confirm button stays busy: "Approving…" in words, a still hourglass, no spinner.
//   c4li-approve-failed       the same, refused by the database: the dialog STAYS open with "It did not work." and
//                             the house's words.
//   c4li-approve-failed-page  then "Not yet": the page's "The report was not approved" with Details and Try again
//                             (scrolled to Approve and share).
//   c4li-classlist-loading    the class list's read never answers: "Loading the class list. Approve is ready once it
//                             has loaded." at Approve (scrolled there), Approve disabled, no "Ready to approve".
//   c4li-classlist-failed     the class list's read fails: the error with Try again above Each child (scrolled there);
//                             at Approve "The class list could not be loaded…" with "Load the class list again".
//   c4li-record-failed        the office (admin) on the Recording region with the reads behind "What was recorded"
//                             failing, scrolled to that section: the alert naming only what it shows.
//   c4li-recording-abandoned  the lesson's own teacher, the recorder abandoned the recording: "Recorded in class:
//                             failed" with the minutes saved.
//   c4li-voices-stale         Admin > Voices on figures 80 hours old: the published line carries "Out of date" and
//                             its one sentence; the verdict reads "Met the bar on <day>" in neutral with its age, never
//                             green. Add #voice-reliability to land on the verdict.
//   c4li-reset-switch         /auth/reset-password: the recovery arrives (0.6 s), then ANOTHER account signs in on this
//                             device (1.5 s): the typed passwords clear and the change is said.
//   c4li-reset-signedout      the same, but the device signs out (1.5 s). What a person then sees is the SIGN-IN page:
//                             the app's AuthProvider (src/hooks/useAuth.tsx) sends a signed-out device to /auth, so the
//                             reset page's own "no longer signed in" notice is replaced at once (said in C4-LI.md).
//   c4li-reset-failedlink     the provider's failed link (?error=access_denied&error_code=otp_expired, set by the
//                             screen): "This reset link has expired or was already used" and "Request a new link".
//
// Every screen takes the usual &theme=dark and the phone frame: /phone.html?w=390&h=844&q=screen%3Dc4li-report (no
// other parameter needs encoding). &at=<element id> scrolls to another place (lr-approve, lr-children, lr-quiz).
import { params } from "../helpers";
import { C1LI_SCREENS } from "./c1li";
import type { DbPart, ScreenDef } from "./types";

const SCREEN = params.get("screen") ?? "";

/**
 * The fixture parameters each screen stands for. They are set on the preview's own copy of the address BEFORE any
 * fixture reads it (fixtures read `param()` when they build), so the c1li fixtures answer this state. A parameter
 * given in the URL still wins.
 */
const PRESETS: Record<string, Record<string, string>> = {
  "c4li-report": { report: "ready" },
  "c4li-report-problems": { report: "problems" },
  "c4li-approve-busy": { report: "ready" },
  "c4li-approve-failed": { report: "ready", approve: "refuse" },
  "c4li-approve-failed-page": { report: "ready", approve: "refuse" },
  "c4li-classlist-loading": { report: "ready" },
  "c4li-classlist-failed": { report: "ready" },
  "c4li-record-failed": { viewer: "admin", case: "recordfail" },
  "c4li-recording-abandoned": { case: "failed" },
  "c4li-voices-stale": { diag: "stale" },
  "c4li-reset-switch": { switch: "1" },
  "c4li-reset-signedout": { switch: "2" },
};
for (const [k, v] of Object.entries(PRESETS[SCREEN] ?? {})) if (!params.has(k)) params.set(k, v);

const lesson = C1LI_SCREENS["c1li-lesson"];
const TEACHER = "Cô Trần Thu Hà";
const ADMIN = "Cô Nguyễn Thị Lan (admin)";

/** The lesson workspace on one region, its fixture changed by `change`. */
function lessonScreen(view: string, change?: (p: DbPart) => DbPart, role: "teacher" | "admin" = "teacher"): ScreenDef {
  return {
    role,
    path: lesson.path,
    name: role === "admin" ? ADMIN : TEACHER,
    query: { view },
    build: () => (change ? change(lesson.build()) : lesson.build()),
  };
}

const pauseOn = (name: string) => (p: DbPart): DbPart => ({ ...p, pause: [...(p.pause ?? []), name] });
const failOn = (name: string) => (p: DbPart): DbPart => ({ ...p, fail: [...(p.fail ?? []), name] });

export const C4LI_SCREENS: Record<string, ScreenDef> = {
  "c4li-report": lessonScreen("report"),
  "c4li-report-problems": lessonScreen("report"),
  "c4li-approve-busy": lessonScreen("report", pauseOn("rpc:approve_lesson_report")),
  "c4li-approve-failed": lessonScreen("report"),
  "c4li-approve-failed-page": lessonScreen("report"),
  // The class list is the lesson's enrolments with the children's names (useLessonRecords).
  "c4li-classlist-loading": lessonScreen("report", pauseOn("enrollments")),
  "c4li-classlist-failed": lessonScreen("report", failOn("enrollments")),
  "c4li-record-failed": lessonScreen("recording", undefined, "admin"),
  "c4li-recording-abandoned": lessonScreen("recording"),
  "c4li-voices-stale": { ...C1LI_SCREENS["c1li-voices"] },
  "c4li-reset-switch": { role: "none", path: "/auth/reset-password", build: () => ({}) },
  "c4li-reset-signedout": { role: "none", path: "/auth/reset-password", build: () => ({}) },
  "c4li-reset-failedlink": {
    role: "none",
    path: "/auth/reset-password",
    // In the page's own query, as PKCE reports a failed link; the page shows none of the address's text.
    query: { error: "access_denied", error_code: "otp_expired", error_description: "Email link is invalid or has expired" },
    build: () => ({}),
  },
};

// ---- the presses and scrolls a state needs, done by the preview itself -------------------------------------------
type Step =
  /** Press the visible, enabled button whose own words are `label` (inside `within` when given). */
  | { press: string; within?: string }
  /** Wait until the page says `text`. */
  | { waitText: string }
  /** Bring the element with this id into view (top of the screen). */
  | { scrollTo: string }
  /** Bring the heading with these words into view. */
  | { scrollToHeading: string };

const DIALOG = '[role="alertdialog"]';
const APPROVE: Step[] = [{ press: "Approve and share with families" }, { press: "Approve and share", within: DIALOG }];

const DRIVE: Record<string, Step[]> = {
  "c4li-approve-busy": APPROVE,
  "c4li-approve-failed": [...APPROVE, { waitText: "It did not work." }],
  "c4li-approve-failed-page": [...APPROVE, { waitText: "It did not work." }, { press: "Not yet", within: DIALOG }, { scrollTo: "lr-approve" }],
  "c4li-classlist-loading": [{ scrollTo: "lr-approve" }],
  "c4li-classlist-failed": [{ scrollTo: "lr-children" }],
  "c4li-record-failed": [{ scrollToHeading: "What was recorded" }],
};

const visible = (el: HTMLElement) => el.getClientRects().length > 0;

function act(step: Step): boolean {
  if ("press" in step) {
    const root: ParentNode = step.within ? document.querySelector(step.within) ?? document.createElement("div") : document;
    const button = Array.from(root.querySelectorAll<HTMLButtonElement>("button"))
      .find((b) => b.textContent?.trim() === step.press && !b.disabled && visible(b));
    if (!button) return false;
    button.click();
    return true;
  }
  if ("waitText" in step) return document.body.textContent?.includes(step.waitText) ?? false;
  const el = "scrollTo" in step
    ? document.getElementById(step.scrollTo)
    : Array.from(document.querySelectorAll<HTMLElement>("h1, h2, h3")).find((h) => h.textContent?.trim() === step.scrollToHeading) ?? null;
  if (!el) return false;
  el.scrollIntoView({ block: "start" });
  return true;
}

if (typeof window !== "undefined" && typeof document !== "undefined") {
  const at = params.get("at");
  const steps: Step[] = at ? [...(DRIVE[SCREEN] ?? []).filter((s) => !("scrollTo" in s) && !("scrollToHeading" in s)), { scrollTo: at }] : DRIVE[SCREEN] ?? [];
  if (SCREEN.startsWith("c4li-") && steps.length) {
    let i = 0;
    const started = Date.now();
    const timer = window.setInterval(() => {
      // One step a tick (150 ms): a dialog opened by one press has rendered before the next looks for its button.
      if (i < steps.length && act(steps[i])) i++;
      if (i >= steps.length) window.clearInterval(timer);
      else if (Date.now() - started > 15_000) {
        window.clearInterval(timer);
        console.error(`[preview:${SCREEN}] could not do step ${i + 1}: ${JSON.stringify(steps[i])}`);
      }
    }, 150);
  }
}
