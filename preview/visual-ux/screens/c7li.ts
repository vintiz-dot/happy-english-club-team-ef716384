// Aurelia C7 LI (R10-LI-AUTH): every state this round changed or R10 could not see, each ON THE FIRST SCREEN AT FIRST PAINT,
// from the URL alone: no scroll and no lift. R10 found the lift (a negative top margin on #root, screens/c6li.ts) could
// carry the page past the document's end and drag the sticky sidebar with it, so two states were missed a third time.
// Here a screen either needs no movement (a first screen, a dialog), or FOLDS the parts of the draft that come before
// what it shows (`display: none` on those sections, marked `data-preview-fold`; the page itself is unchanged and nothing
// is scrolled), or names a taller window in its line below so the whole region is on one screen.
//
// When everything is in place the page sets <html data-preview-ready> (about 1-2 s; use --virtual-time-budget=6000).
// Built on the c1li screens: the same made-up school, teacher, lesson and children; nobody here is real. Every screen
// takes &theme=dark and the phone frame (/phone.html?w=390&h=844&q=screen%3D<id>).
//
// The Report region (/teacher/lesson-report/ses-lr-1?view=report):
//   c7li-report-refused-approve     Approve, refused, "Not yet"; the draft's sections folded: the strip ("Not approved
//                                   yet: the last try was refused", See why) and Approve and share under it, with the
//                                   error, its Details and the one Try again. 1280 and 390 (the bar under it).
//   c7li-report-approved-approve    approved yesterday, reopened, nothing new; folded to Approve and share: the strip
//                                   says the page holds the AI's draft and nothing needs approving; NO Approve anywhere.
//                                   1280 (light and dark) and 390.
//   c7li-report-approved-asked-again  the same, the AI's draft asking again for a name suggestion decided at the
//                                   approval: still "Approved", no "to fix", no Approve (R10 Major 2's root).
//   c7li-report-replace-dialog      the same reopened report, the title edited, Approve again pressed: the dialog in the
//                                   danger tone, "Replace the report families see?", that the corrections go, and its
//                                   button "Replace what families see". 1280 and 390.
//   c7li-report-approval-failed     the read of whether it was already approved fails: never "Ready to approve", no
//                                   Approve anywhere, "Read it again" (an approval then would replace what families see
//                                   without a word). 1280 and 390.
//   c7li-phone-first                PHONE: the first screen of a draft ready to approve: "Ready to approve" once (the
//                                   strip), no "Go to Approve", the bar's one line its Approve button. 390 and 768.
//   c7li-phone-first-approved       PHONE: the first screen of the reopened approved report: the bar says
//                                   "Approved <date>" with no button.
//   c7li-phone-first-rebuilt        PHONE: approved yesterday, rebuilt this morning: the bar says what Approve again
//                                   replaces, then Approve again.
//   c7li-phone-refused              PHONE: the first screen after a refusal: "Not approved yet: refused", See why, Try
//                                   again. 390 and 768.
//   c7li-phone-fix                  PHONE: two things to fix: "2 to fix · first: accept or delete 1 name suggestion",
//                                   Show me. 390 and 768.
//   c7li-objectives                 TABLET (768 x 1024): folded to Objectives: each objective's two fields the whole row,
//                                   labels on one line, Met and Remove under them.
// The lesson's recording and processing:
//   c7li-record-jump                1280 x 2000 (a tall window, no scroll): the whole Recording region: the player, who
//                                   spoke, the transcript box, "What was recorded", the page's end and the sidebar
//                                   reaching the bottom (no blank paper).
//   c7li-processing-stopped         1280 x 1400: a stopped recording: the stop mark, the steps after it in quiet ink, and
//                                   the Microphones notice "No lesson monitor report is made for this lesson: the
//                                   recording was stopped."
//   c7li-processing-retry           1280: the office on a lesson whose last run failed: "Transcription: will try again",
//                                   a turning mark, no "No progress figure" line.
// The list, the pilot reader, Voices:
//   c7li-list                       /teacher/class-reports, 1280 and 390.
//   c7li-monitor                    /teacher/lesson-reports, 1280 and 390: "Read it here" and "Open lesson report".
//   c7li-monitor-privacy            the same, "Where the audio goes" opened (the one shared disclosure).
//   c7li-voices                     /admin?tab=voices, 1280 (light and dark) and 390.
//   c7li-voices-fail                the overview fails: "Details for the developer" opened (the one shared disclosure).
import { iso, params } from "../helpers";
import { C1LI_SCREENS } from "./c1li";
import { TEACHER_SCREENS } from "./teacher";
import type { DbPart, ScreenDef } from "./types";

const SCREEN = params.get("screen") ?? "";

/** The fixture parameters each screen stands for, set before any fixture reads them (a URL parameter still wins). */
const PRESETS: Record<string, Record<string, string>> = {
  "c7li-report-refused-approve": { report: "ready", approve: "refuse" },
  "c7li-report-approved-approve": { report: "approved" },
  "c7li-report-approved-asked-again": { report: "approved" },
  "c7li-report-replace-dialog": { report: "approved" },
  "c7li-report-approval-failed": { report: "ready" },
  "c7li-phone-first": { report: "ready" },
  "c7li-phone-first-approved": { report: "approved" },
  "c7li-phone-first-rebuilt": { report: "approved" },
  "c7li-phone-refused": { report: "ready", approve: "refuse" },
  "c7li-phone-fix": { report: "problems" },
  "c7li-objectives": { report: "ready" },
  "c7li-record-jump": { case: "audio" },
  "c7li-processing-stopped": { case: "failed" },
  "c7li-processing-retry": { case: "processing", viewer: "admin" },
  "c7li-voices-fail": { diag: "fail" },
};
for (const [k, v] of Object.entries(PRESETS[SCREEN] ?? {})) if (!params.has(k)) params.set(k, v);

const lesson = C1LI_SCREENS["c1li-lesson"];
const TEACHER = "Cô Trần Thu Hà";

/** The lesson workspace on one region (as its own teacher), its fixture changed by `change`. */
function lessonScreen(view: string, change?: (p: DbPart) => DbPart, extra: Partial<ScreenDef> = {}): ScreenDef {
  return {
    role: "teacher",
    path: lesson.path,
    name: TEACHER,
    query: { view },
    build: () => (change ? change(lesson.build()) : lesson.build()),
    ...extra,
  };
}

const withTables = (fn: (t: Record<string, any[]>) => void) => (p: DbPart): DbPart => {
  const tables = { ...(p.tables ?? {}) };
  fn(tables);
  return { ...p, tables };
};
/** The draft was rebuilt this morning, after yesterday evening's approval. */
const rebuiltToday = withTables((t) => {
  t.lesson_report_drafts = (t.lesson_report_drafts ?? []).map((d) => ({ ...d, run: 2, started_at: iso(0, 8), finished_at: iso(0, 9) }));
});
/** The AI's draft asks again for a name suggestion the teacher decided when approving (the approval does not write back). */
const suggestionAskedAgain = withTables((t) => {
  t.lesson_report_drafts = (t.lesson_report_drafts ?? []).map((d) => {
    const body = (d.body ?? {}) as Record<string, any>;
    const kids = Array.isArray(body.students) ? body.students : [];
    return {
      ...d,
      body: {
        ...body,
        students: kids.map((s: Record<string, unknown>, i: number) => (i === 0
          ? { ...s, name_moments: [{ t: 312, quote: "Can a dolphin fly? No, it can't!", why: "the teacher said the child's name just before", decision: null }] }
          : s)),
      },
    };
  });
});
/** The read of the approval (lesson_reports) fails. */
const approvalReadFails = (p: DbPart): DbPart => ({ ...p, fail: [...(p.fail ?? []), "lesson_reports"] });
/** The last processing run failed (the office reads the run log): its code is error_timeouterror. */
const runTimedOut = withTables((t) => {
  t.lesson_monitor_runs = (t.lesson_monitor_runs ?? []).map((r) => ({ ...r, outcome: "failed", reason: "error_timeouterror", audio_seconds: null, processing_seconds: null }));
});

export const C7LI_SCREENS: Record<string, ScreenDef> = {
  "c7li-report-refused-approve": lessonScreen("report"),
  "c7li-report-approved-approve": lessonScreen("report"),
  "c7li-report-approved-asked-again": lessonScreen("report", suggestionAskedAgain),
  "c7li-report-replace-dialog": lessonScreen("report"),
  "c7li-report-approval-failed": lessonScreen("report", approvalReadFails),
  "c7li-phone-first": lessonScreen("report"),
  "c7li-phone-first-approved": lessonScreen("report"),
  "c7li-phone-first-rebuilt": lessonScreen("report", rebuiltToday),
  "c7li-phone-refused": lessonScreen("report"),
  "c7li-phone-fix": lessonScreen("report"),
  "c7li-objectives": lessonScreen("report"),
  "c7li-record-jump": lessonScreen("recording"),
  "c7li-processing-stopped": lessonScreen("processing"),
  "c7li-processing-retry": lessonScreen("processing", runTimedOut, { role: "admin", name: "Cô Nguyễn Thị Lan (admin)" }),
  "c7li-list": { ...TEACHER_SCREENS["teacher-class-reports"] },
  "c7li-monitor": { ...C1LI_SCREENS["c1li-monitor"] },
  "c7li-monitor-privacy": { ...C1LI_SCREENS["c1li-monitor"] },
  "c7li-voices": { ...C1LI_SCREENS["c1li-voices"] },
  "c7li-voices-fail": { ...C1LI_SCREENS["c1li-voices"] },
};

// ---- the presses a state needs, then the fold; never a scroll ----------------------------------------------------
type Step =
  /** Press the visible, enabled button whose own words are `press` (inside `within` when given). */
  | { press: string; within?: string }
  /** Type `text` at the end of the input `type` (a CSS selector), as a person's keystrokes reach React. */
  | { type: string; text: string }
  /** Wait until the page says `waitText`. */
  | { waitText: string }
  /** Wait until an element matches `waitFor`. */
  | { waitFor: string }
  /** Wait until no element matches `gone` (a dialog has closed). */
  | { gone: string }
  /** Wait this many milliseconds. */
  | { pause: number }
  /** Back to the top of the page, where it was at first paint (a dialog may return focus to a trigger further down). */
  | { top: true }
  /**
   * Fold what comes before `target` inside `within`: every earlier sibling on the way up from the target to `within`
   * is hidden (data-preview-fold), so the target sits under what precedes `within` with nothing scrolled.
   */
  | { fold: string; within: string };

const DIALOG = '[role="alertdialog"]';
const DRAFT = 'fieldset[aria-label="The lesson report draft"]';
const REFUSED: Step[] = [
  { waitText: "Ready to approve" },
  { press: "Approve and share with families" }, { press: "Approve and share", within: DIALOG }, { waitText: "It did not work." },
  { press: "Not yet", within: DIALOG }, { gone: DIALOG }, { pause: 300 }, { top: true },
];

const PLANS: Record<string, Step[]> = {
  "c7li-report-refused-approve": [...REFUSED, { fold: "#lr-approve", within: DRAFT }],
  "c7li-report-approved-approve": [{ waitText: "Approved for families on" }, { fold: "#lr-approve", within: DRAFT }],
  "c7li-report-approved-asked-again": [{ waitText: "Approved for families on" }, { fold: "#lr-approve", within: DRAFT }],
  "c7li-report-replace-dialog": [
    { waitText: "Approved for families on" }, { type: 'input[aria-label="Title"]', text: " (edited)" },
    { waitText: "Changed since it was approved" }, { press: "Approve again" }, { waitFor: DIALOG }, { pause: 400 },
  ],
  "c7li-report-approval-failed": [{ waitText: "already approved could not be read" }, { pause: 300 }],
  "c7li-phone-first": [{ waitText: "Ready to approve" }, { pause: 300 }],
  "c7li-phone-first-approved": [{ waitText: "Approved for families on" }, { pause: 300 }],
  "c7li-phone-first-rebuilt": [{ waitText: "Rebuilt since it was approved" }, { pause: 300 }],
  "c7li-phone-refused": REFUSED,
  "c7li-phone-fix": [{ waitText: "2 things to fix before approving" }, { pause: 300 }],
  "c7li-objectives": [{ waitFor: "#lr-objectives" }, { fold: "#lr-objectives", within: DRAFT }],
  "c7li-record-jump": [{ waitText: "What was recorded" }, { pause: 600 }],
  "c7li-processing-stopped": [{ waitText: "Recording in class: stopped" }, { waitText: "No lesson monitor report is made for this lesson" }, { pause: 300 }],
  "c7li-processing-retry": [{ waitText: "The last attempt did not finish" }, { pause: 300 }],
  "c7li-list": [{ waitFor: "h1" }, { pause: 800 }],
  "c7li-monitor": [{ waitText: "Read it here" }, { pause: 300 }],
  "c7li-monitor-privacy": [{ waitText: "Read it here" }, { press: "Where the audio goes" }, { pause: 400 }],
  "c7li-voices": [{ waitText: "What these figures are" }, { pause: 300 }],
  "c7li-voices-fail": [{ press: "Details for the developer" }, { pause: 400 }],
};

const visible = (el: Element) => el.getClientRects().length > 0;

/** Hide every earlier sibling on the way up from `target` to `within` (kept: `within` itself and what precedes it). */
function fold(targetSel: string, withinSel: string): boolean {
  const within = document.querySelector(withinSel);
  const target = within?.querySelector(targetSel);
  if (!within || !target) return false;
  for (let node: Element | null = target; node && node !== within; node = node.parentElement) {
    for (let s = node.previousElementSibling; s; s = s.previousElementSibling) s.setAttribute("data-preview-fold", "");
  }
  return true;
}

function act(step: Step): boolean {
  if ("press" in step) {
    const root: ParentNode = step.within ? document.querySelector(step.within) ?? document.createElement("div") : document;
    const button = Array.from(root.querySelectorAll<HTMLButtonElement>("button"))
      .find((b) => b.textContent?.trim() === step.press && !b.disabled && visible(b));
    if (!button) return false;
    button.click();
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
  if ("waitFor" in step) return !!document.querySelector(step.waitFor);
  if ("gone" in step) return !document.querySelector(step.gone);
  if ("fold" in step) return fold(step.fold, step.within);
  if ("top" in step) { window.scrollTo(0, 0); return true; }
  return true; // pause: timed by the runner
}

function finish(steps: Step[]) {
  // A late re-render (a font, a read that answers later) may draw a folded section anew: fold once more, then say ready.
  for (const s of steps) if ("fold" in s) fold(s.fold, s.within);
  // Anything that measures on resize (the classroom-tools tab rises above a bar along the bottom) measures again.
  window.dispatchEvent(new Event("resize"));
  document.documentElement.setAttribute("data-preview-ready", "");
}

if (typeof window !== "undefined" && typeof document !== "undefined") {
  const steps = PLANS[SCREEN] ?? null;
  if (steps) {
    // The fold is a style rule on a marker, so React's own re-renders of a folded node keep it hidden.
    const style = document.createElement("style");
    style.textContent = "[data-preview-fold]{display:none !important}";
    document.head.appendChild(style);
    let i = 0;
    let pausedUntil = 0;
    const started = Date.now();
    const timer = window.setInterval(() => {
      const now = Date.now();
      if (now < pausedUntil) return;
      if (i < steps.length) {
        const step = steps[i];
        if ("pause" in step) { pausedUntil = now + step.pause; i++; return; }
        if (act(step)) i++;
        return;
      }
      window.clearInterval(timer);
      window.setTimeout(() => finish(steps), 300);
      if (now - started > 15_000) console.error(`[preview:${SCREEN}] finished late`);
    }, 150);
    window.setTimeout(() => {
      if (i < steps.length) {
        window.clearInterval(timer);
        console.error(`[preview:${SCREEN}] could not do step ${i + 1}: ${JSON.stringify(steps[i])}`);
      }
    }, 15_000);
  }
}
