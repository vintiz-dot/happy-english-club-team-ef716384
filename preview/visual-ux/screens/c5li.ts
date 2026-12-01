// Aurelia C5 LI: the states R8-LI-AUTH asked to see, each reachable by its OWN screen id with no click (the preview
// presses and scrolls itself once the page is drawn, as c4li.ts does). Built on the c1li screens: the same made-up
// school, teacher, lesson and children; nobody here is real.
//
// The Report region's first line (R8 Major 1 / Minor 2), /teacher/lesson-report/ses-lr-1?view=report:
//   c5li-report                 a draft with nothing to fix: "Ready to approve" first, Approve beside it on a desktop
//   c5li-report-problems        an undecided name suggestion and an empty quiz: "2 things to fix before approving" +
//                               "Show me the first" first (its first screen differs from c5li-report's)
//   c5li-report-approved        approved yesterday: "Approved for families on <date>"
//   c5li-report-changed         the same, then the title edited on the page: "Changed since it was approved: approve again
//                               to share the changes" (never the green "Approved" over changes families have not seen)
//   c5li-report-refused        Approve, then the database refuses, then "Not yet": the top says "Not approved yet: the
//                               last try was refused" (never "Ready"); on a phone the bar says it with "Try again"
//   c5li-report-refused-approve the same, scrolled to Approve and share: the error has no retry of its own
//   c5li-approve-refused-dialog the refusal inside the dialog: focus is on "Not yet" (R8 Minor 3)
//   c5li-classlist-loading      the class list never answers: "Loading the class list" first
//   c5li-classlist-failed       the class list fails: said first, with "Load the class list again" on a desktop
//   c5li-lesson-failed          the lesson's own read fails: said once in the header with Try again; the region
//                               waits for it in words ("Waiting for the lesson's details"), no second retry
// What was recorded and where the audio goes (R8 Minors 1 and 4):
//   c5li-recording-stopped      the recorder was switched off: "Recorded in class: stopped" in words (no raw code), and
//                               "There is no lesson monitor report for this lesson" to its own teacher
//   c5li-processing-saved       Processing with a saved report: where the audio goes + the 3-hour deletion
//   c5li-processing-waiting     recorded, no report yet: both cases, each with its condition
//   c5li-processing-stopped     a stopped recording: only "No lesson monitor report is made for this lesson..."
//   c5li-processing-off         the class is not switched on for the monitor (as read): the same, from the switch
//   c5li-processing-deleted     the audio is deleted: only where it went
//   c5li-record-jump            the lesson's teacher on Recording, jumped to "What was recorded" with the transcript
//                               on the page: the shell reaches the bottom of the screen, no blank paper (capture check)
// The pilot reader, Voices, the feedback form (R8 Minors 6-8, 11):
//   c5li-monitor                /teacher/lesson-reports: who may open a report, and "Where the audio goes" closed
//   c5li-monitor-privacy        the same, opened: where, the 3-hour deletion, and the no-report case
//   c5li-voices-stale           Admin > Voices on 80-hour-old figures: "Out of date: published 3 days ago", one
//                               paragraph above the tiles, tiles that do not wrap
//   c5li-voices-basis           the same, "What these figures are" opened
//   c5li-voices-fail            the overview fails: "Details for the developer" on the kit's disclosure, opened
//   c5li-feedback-refused       /feedback, Send pressed with nothing filled: the reasons at the top, focused
// (The reset page's failed link, with its access-card link, is c4li-reset-failedlink.)
//
// Every screen takes &theme=dark and the phone frame: /phone.html?w=390&h=844&q=screen%3Dc5li-report.
import { params } from "../helpers";
import { C1LI_SCREENS } from "./c1li";
import { AUTH_SCREENS } from "./auth";
import type { DbPart, ScreenDef } from "./types";

const SCREEN = params.get("screen") ?? "";

/** The fixture parameters each screen stands for, set before any fixture reads them (a URL parameter still wins). */
const PRESETS: Record<string, Record<string, string>> = {
  "c5li-report": { report: "ready" },
  "c5li-report-problems": { report: "problems" },
  "c5li-report-approved": { report: "approved" },
  "c5li-report-changed": { report: "approved" },
  "c5li-report-refused": { report: "ready", approve: "refuse" },
  "c5li-report-refused-approve": { report: "ready", approve: "refuse" },
  "c5li-approve-refused-dialog": { report: "ready", approve: "refuse" },
  "c5li-classlist-loading": { report: "ready" },
  "c5li-classlist-failed": { report: "ready" },
  "c5li-lesson-failed": { report: "ready" },
  "c5li-recording-stopped": { case: "failed" },
  "c5li-processing-saved": { case: "audio" },
  "c5li-processing-waiting": { case: "processing" },
  "c5li-processing-stopped": { case: "failed" },
  "c5li-processing-off": { case: "processing" },
  "c5li-processing-deleted": { case: "deleted" },
  "c5li-record-jump": { case: "audio" },
  "c5li-voices-stale": { diag: "stale" },
  "c5li-voices-basis": { diag: "stale" },
  "c5li-voices-fail": { diag: "fail" },
};
for (const [k, v] of Object.entries(PRESETS[SCREEN] ?? {})) if (!params.has(k)) params.set(k, v);

const lesson = C1LI_SCREENS["c1li-lesson"];
const TEACHER = "Cô Trần Thu Hà";

/** The lesson workspace on one region (as its own teacher), its fixture changed by `change`. */
function lessonScreen(view: string, change?: (p: DbPart) => DbPart): ScreenDef {
  return {
    role: "teacher",
    path: lesson.path,
    name: TEACHER,
    query: { view },
    build: () => (change ? change(lesson.build()) : lesson.build()),
  };
}

const pauseOn = (name: string) => (p: DbPart): DbPart => ({ ...p, pause: [...(p.pause ?? []), name] });
const failOn = (name: string) => (p: DbPart): DbPart => ({ ...p, fail: [...(p.fail ?? []), name] });
/** The lesson's class as the teacher's pilot classes list it, switched OFF (lesson_monitor_my_classes' own shape). */
const classSwitchedOff = (p: DbPart): DbPart => ({
  ...p,
  rpcs: {
    ...(p.rpcs ?? {}),
    lesson_monitor_my_classes: () => [{ class_id: "cls-t2", class_name: "Flyers Comets", enabled: false, starts_on: null, ends_on: null }],
  },
});

export const C5LI_SCREENS: Record<string, ScreenDef> = {
  "c5li-report": lessonScreen("report"),
  "c5li-report-problems": lessonScreen("report"),
  "c5li-report-approved": lessonScreen("report"),
  "c5li-report-changed": lessonScreen("report"),
  "c5li-report-refused": lessonScreen("report"),
  "c5li-report-refused-approve": lessonScreen("report"),
  "c5li-approve-refused-dialog": lessonScreen("report"),
  // The class list is the lesson's enrolments with the children's names (useLessonRecords); the lesson is `sessions`.
  "c5li-classlist-loading": lessonScreen("report", pauseOn("enrollments")),
  "c5li-classlist-failed": lessonScreen("report", failOn("enrollments")),
  "c5li-lesson-failed": lessonScreen("report", failOn("sessions")),
  "c5li-recording-stopped": lessonScreen("recording"),
  "c5li-processing-saved": lessonScreen("processing"),
  "c5li-processing-waiting": lessonScreen("processing"),
  "c5li-processing-stopped": lessonScreen("processing"),
  "c5li-processing-off": lessonScreen("processing", classSwitchedOff),
  "c5li-processing-deleted": lessonScreen("processing"),
  "c5li-record-jump": lessonScreen("recording"),
  "c5li-monitor": { ...C1LI_SCREENS["c1li-monitor"] },
  "c5li-monitor-privacy": { ...C1LI_SCREENS["c1li-monitor"] },
  "c5li-voices-stale": { ...C1LI_SCREENS["c1li-voices"] },
  "c5li-voices-basis": { ...C1LI_SCREENS["c1li-voices"] },
  "c5li-voices-fail": { ...C1LI_SCREENS["c1li-voices"] },
  "c5li-feedback-refused": { ...AUTH_SCREENS.feedback },
};

// ---- the presses and scrolls a state needs, done by the preview itself ---------------------------------------------
type Step =
  /** Press the visible, enabled button whose own words are `press` (inside `within` when given). */
  | { press: string; within?: string }
  /** Press the visible, enabled element `click` (a CSS selector). */
  | { click: string }
  /** Type `text` at the end of the input `type` (a CSS selector), as a person's keystrokes reach React. */
  | { type: string; text: string }
  /** Wait until the page says `waitText`. */
  | { waitText: string }
  /** Bring the element with this id into view (top of the screen). */
  | { scrollTo: string }
  /** Bring the heading with these words into view, as the page's own jump does (scrollIntoView, block start). */
  | { scrollToHeading: string }
  /** Back to the top of the page (after a dialog returned focus to its trigger further down). */
  | { top: true };

const DIALOG = '[role="alertdialog"]';
const APPROVE: Step[] = [{ press: "Approve and share with families" }, { press: "Approve and share", within: DIALOG }, { waitText: "It did not work." }];
const REFUSED: Step[] = [...APPROVE, { press: "Not yet", within: DIALOG }];

const DRIVE: Record<string, Step[]> = {
  "c5li-report-changed": [{ type: 'input[aria-label="Title"]', text: " (edited)" }, { top: true }],
  "c5li-report-refused": [...REFUSED, { top: true }],
  "c5li-report-refused-approve": [...REFUSED, { scrollTo: "lr-approve" }],
  "c5li-approve-refused-dialog": APPROVE,
  "c5li-record-jump": [{ waitText: "What was recorded" }, { scrollToHeading: "What was recorded" }],
  "c5li-monitor-privacy": [{ press: "Where the audio goes" }],
  "c5li-voices-basis": [{ press: "What these figures are" }],
  "c5li-voices-fail": [{ press: "Details for the developer" }],
  "c5li-feedback-refused": [{ click: 'form button[type="submit"]' }],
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
  if ("click" in step) {
    const el = document.querySelector<HTMLElement>(step.click);
    if (!el || !visible(el) || (el as HTMLButtonElement).disabled) return false;
    el.click();
    return true;
  }
  if ("type" in step) {
    const input = document.querySelector<HTMLInputElement>(step.type);
    if (!input || input.disabled) return false;
    // React listens for the native setter's change: set it the way a keystroke does, then announce the input.
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    setter?.call(input, `${input.value}${step.text}`);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    return true;
  }
  if ("waitText" in step) return document.body.textContent?.includes(step.waitText) ?? false;
  if ("top" in step) {
    // The dialog has closed when its trigger has focus again; then the page goes back to its top.
    if (document.querySelector(DIALOG)) return false;
    window.scrollTo(0, 0);
    return true;
  }
  const el = "scrollTo" in step
    ? document.getElementById(step.scrollTo)
    : Array.from(document.querySelectorAll<HTMLElement>("h1, h2, h3")).find((h) => h.textContent?.trim() === step.scrollToHeading) ?? null;
  if (!el) return false;
  el.scrollIntoView({ block: "start" });
  return true;
}

if (typeof window !== "undefined" && typeof document !== "undefined") {
  const at = params.get("at");
  const steps: Step[] = at
    ? [...(DRIVE[SCREEN] ?? []).filter((s) => !("scrollTo" in s) && !("scrollToHeading" in s) && !("top" in s)), { scrollTo: at }]
    : DRIVE[SCREEN] ?? [];
  if (SCREEN.startsWith("c5li-") && steps.length) {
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
