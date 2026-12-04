// Aurelia C9 LI (R12-LI-AUTH): the states this round changed, and the captures R12 asked for and did not get, on the
// first screen from the URL alone (a fold or a tall window, never a lift; the method of screens/c8li.ts, made sturdier).
// Built on the c1li screens: the same made-up school, teacher, lesson and children; nobody here is real.
//
// Why a new runner (R12: the Approve section after a refusal was not folded, for the fifth round): c8li's refusal plan
// waited for the dialog to leave the page ({ gone }) before it folded. A closing dialog whose exit animation never
// reports its end stays in the page, invisible, so that wait never ended and the fold never ran. Here nothing waits for
// a dialog to go (a pause instead), a closed dialog left behind is hidden, and a fold is applied again on every change
// to the page until the screenshot, so a late re-render cannot undo it.
//
// When everything is in place the page sets <html data-preview-ready>. Give these plans --virtual-time-budget=15000
// or more (the lead's shoot script uses 30000).
//
// The Report region (/teacher/lesson-report/ses-lr-1?view=report):
//   c9li-refused-approve           after a refused Approve, the draft folded to Approve and share: the strip, then the
//                                  section's error, its Details and the one Try again (the bar under it below lg).
//   c9li-phone-approved            reopened approved report: the bar's "Approved for families" (no third date).
//   c9li-phone-rebuilt             rebuilt since the approval: "Rebuilt: approving replaces the approved report"; the bar's
//                                  replace line (one short line under 740 px tall) and Approve again on the first screen.
//   c9li-phone-refused             a first approval refused: "Not approved yet: refused", ONE See why (the bar's), Try again.
//   c9li-phone-refused-again       approved earlier, edited, Approve again refused: "Approving again was refused" (C11), See why,
//                                  the replace line, Try again.
//   c9li-phone-fix                 "2 to fix · first: ...", the bar's Show me.
//   c9li-stale-replace             title edited, approved meanwhile by a co-teacher, Approve pressed: the replace dialog
//                                  naming who and when, then the one loss sentence.
//   c9li-stale-approved            nothing edited, approved meanwhile, Approve pressed: no dialog; approved, who and when.
//   c9li-stale-check-failed        the check before Approve fails: "Could not check...", Check again, and the header chip
//                                  "Approval for families: could not be checked" (never "not yet").
//   c9li-stale-check-failed-approve  the same, folded to Approve and share: its note and its one Check again.
//   c9li-stale-stopped             the plain dialog open, approved meanwhile, its button pressed: the dialog CLOSES; the
//                                  strip (focused) says who approved it and when, then "Nothing was sent."
//   c9li-stale-db-refused          the database's own refusal (APPROVAL_CHANGED): the same outcome, after a re-read.
//   c9li-refused-then-approved     a refusal, then the co-teacher approves and the page reads it on focus: approved, who
//                                  and when; no Try again, no error (R12 Minor 8).
// The list, the pilot, Voices (1280, and Voices dark with &theme=dark):
//   c9li-list / c9li-monitor / c9li-voices
import { iso, params } from "../helpers";
import { buildDb } from "../fixtures";
import { C1LI_SCREENS } from "./c1li";
import { C8LI_SCREENS } from "./c8li";
import { LESSON_ID } from "./teacher";
import type { DbPart, ScreenDef } from "./types";

const SCREEN = params.get("screen") ?? "";

/** The fixture parameters each screen stands for, set before any fixture reads them (a URL parameter still wins). */
const PRESETS: Record<string, Record<string, string>> = {
  "c9li-refused-approve": { report: "ready", approve: "refuse" },
  "c9li-phone-approved": { report: "approved" },
  "c9li-phone-rebuilt": { report: "approved" },
  "c9li-phone-refused": { report: "ready", approve: "refuse" },
  "c9li-phone-refused-again": { report: "approved", approve: "refuse" },
  "c9li-phone-fix": { report: "problems" },
  "c9li-stale-replace": { report: "ready" },
  "c9li-stale-approved": { report: "ready" },
  "c9li-stale-check-failed": { report: "ready" },
  "c9li-stale-check-failed-approve": { report: "ready" },
  "c9li-stale-stopped": { report: "ready" },
  "c9li-stale-db-refused": { report: "ready", guard: "changed" },
  "c9li-refused-then-approved": { report: "ready", approve: "refuse" },
};
for (const [k, v] of Object.entries(PRESETS[SCREEN] ?? {})) if (!params.has(k)) params.set(k, v);

const lesson = C1LI_SCREENS["c1li-lesson"];
const TEACHER = "Cô Trần Thu Hà";

function lessonScreen(view: string, change?: (p: DbPart) => DbPart): ScreenDef {
  return { role: "teacher", path: lesson.path, name: TEACHER, query: { view }, build: () => (change ? change(lesson.build()) : lesson.build()) };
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

// ---- what a second session does to the database while the page is open ---------------------------------------------
/** A made-up co-teacher of the class who approves the report from another device. */
const CO_TEACHER = { id: "t-preview-co", user_id: "user-preview-co-teacher", full_name: "Thầy Phạm Văn Sơn", is_active: true };
/** The co-teacher approves the report now (a few minutes ago, as the page would read it). */
function approvedElsewhere(): boolean {
  const db = buildDb();
  db.tables.lesson_reports = [{
    id: "lr-preview-1", session_id: LESSON_ID, approved_at: new Date(Date.now() - 3 * 60_000).toISOString(),
    approved_by: CO_TEACHER.user_id, review_homework_id: null, photo_ids: [],
  }];
  const teachers = db.tables.teachers ?? [];
  if (!teachers.some((x: { user_id?: string }) => x.user_id === CO_TEACHER.user_id)) db.tables.teachers = [...teachers, CO_TEACHER];
  return true;
}
/** From now on, the read of the approval fails (the check before Approve). */
function approvalReadFails(): boolean {
  const db = buildDb();
  if (!db.fail.includes("lesson_reports")) db.fail.push("lesson_reports");
  return true;
}
/** The window gains focus (the teacher comes back to the tab): the page reads the approval again on its own. */
function windowFocused(): boolean {
  window.dispatchEvent(new Event("focus"));
  return true;
}
// The guard's refusal (screens/c1li.ts, &guard=changed) puts the in-between approval in place as it refuses.
if (SCREEN === "c9li-stale-db-refused" && typeof globalThis !== "undefined") {
  (globalThis as { __c8liApprovedInBetween?: () => void }).__c8liApprovedInBetween = () => { approvedElsewhere(); };
}

export const C9LI_SCREENS: Record<string, ScreenDef> = {
  "c9li-refused-approve": lessonScreen("report"),
  "c9li-phone-approved": lessonScreen("report"),
  "c9li-phone-rebuilt": lessonScreen("report", rebuiltToday),
  "c9li-phone-refused": lessonScreen("report"),
  "c9li-phone-refused-again": lessonScreen("report"),
  "c9li-phone-fix": lessonScreen("report"),
  "c9li-stale-replace": lessonScreen("report"),
  "c9li-stale-approved": lessonScreen("report"),
  "c9li-stale-check-failed": lessonScreen("report"),
  "c9li-stale-check-failed-approve": lessonScreen("report"),
  "c9li-stale-stopped": lessonScreen("report"),
  "c9li-stale-db-refused": lessonScreen("report"),
  "c9li-refused-then-approved": lessonScreen("report"),
  "c9li-list": { ...C8LI_SCREENS["c8li-list"] },
  "c9li-monitor": { ...C8LI_SCREENS["c8li-monitor"] },
  "c9li-voices": { ...C8LI_SCREENS["c8li-voices"] },
};

// ---- the presses a state needs, then the fold; never a wait for a dialog to leave ------------------------------------
type Step =
  | { press: string; within?: string }
  | { type: string; text: string }
  | { waitText: string }
  | { waitFor: string }
  | { pause: number }
  | { top: true }
  /** Change the fake database as another session would, or act as the browser would (true when done). */
  | { run: () => boolean }
  | { fold: string; within: string };

const DIALOG = '[role="alertdialog"]';
const DRAFT = 'fieldset[aria-label="The lesson report draft"]';
const APPROVE = "Approve and share with families";
const TITLE = 'input[aria-label="Title"]';
/** A refused first approval: the dialog's refusal, then Not yet; a pause, never a wait for the dialog to go. */
const REFUSED: Step[] = [
  { waitText: "Ready to approve" },
  { press: APPROVE }, { waitFor: DIALOG }, { press: "Approve and share", within: DIALOG }, { waitText: "It did not work." },
  { press: "Not yet", within: DIALOG }, { pause: 600 }, { waitText: "the last try was refused" }, { top: true },
];

const PLANS: Record<string, Step[]> = {
  "c9li-refused-approve": [...REFUSED, { fold: "#lr-approve", within: DRAFT }, { pause: 300 }],
  "c9li-phone-approved": [{ waitText: "Approved for families on" }, { pause: 300 }],
  "c9li-phone-rebuilt": [{ waitText: "Rebuilt: approving replaces the approved report" }, { pause: 300 }],
  "c9li-phone-refused": [...REFUSED, { pause: 300 }],
  "c9li-phone-refused-again": [
    { waitText: "Approved for families on" }, { type: TITLE, text: " (edited)" },
    { waitText: "Changed: approving replaces the approved report" }, { press: "Approve again" }, { waitFor: DIALOG },
    { press: "Replace what families see", within: DIALOG }, { waitText: "It did not work." },
    { press: "Not yet", within: DIALOG }, { pause: 600 }, { waitText: "Not approved again: the last try was refused" }, { top: true }, { pause: 300 },
  ],
  "c9li-phone-fix": [{ waitText: "2 things to fix before approving" }, { pause: 300 }],
  "c9li-stale-replace": [
    { waitText: "Ready to approve" }, { type: TITLE, text: " (edited)" },
    { run: approvedElsewhere }, { press: APPROVE }, { waitFor: DIALOG }, { waitText: "While this page was open" }, { pause: 400 },
  ],
  "c9li-stale-approved": [
    { waitText: "Ready to approve" }, { run: approvedElsewhere }, { press: APPROVE },
    { waitText: "While this page was open" }, { top: true }, { pause: 300 },
  ],
  "c9li-stale-check-failed": [
    { waitText: "Ready to approve" }, { run: approvalReadFails }, { press: APPROVE },
    { waitText: "Could not check whether this report was approved" }, { waitText: "Approval for families: could not be checked" },
    { top: true }, { pause: 300 },
  ],
  "c9li-stale-check-failed-approve": [
    { waitText: "Ready to approve" }, { run: approvalReadFails }, { press: APPROVE },
    { waitText: "Could not check whether this report was approved" }, { top: true }, { fold: "#lr-approve", within: DRAFT }, { pause: 300 },
  ],
  "c9li-stale-stopped": [
    { waitText: "Ready to approve" }, { type: TITLE, text: " (edited)" }, { press: APPROVE },
    { waitFor: DIALOG }, { run: approvedElsewhere }, { press: "Approve and share", within: DIALOG },
    { waitText: "Nothing was sent." }, { pause: 600 }, { top: true }, { pause: 300 },
  ],
  "c9li-stale-db-refused": [
    { waitText: "Ready to approve" }, { type: TITLE, text: " (edited)" }, { press: APPROVE },
    { waitFor: DIALOG }, { press: "Approve and share", within: DIALOG },
    { waitText: "Nothing was sent." }, { pause: 600 }, { top: true }, { pause: 300 },
  ],
  "c9li-refused-then-approved": [
    ...REFUSED, { run: approvedElsewhere }, { run: windowFocused }, { waitText: "While this page was open" }, { top: true }, { pause: 300 },
  ],
  "c9li-list": [{ waitFor: "h1" }, { pause: 800 }],
  "c9li-monitor": [{ waitText: "Read it here" }, { pause: 300 }],
  "c9li-voices": [{ waitText: "What these figures are" }, { pause: 300 }],
};

const visible = (el: Element) => el.getClientRects().length > 0;

/** Hide every earlier sibling on the way up from `target` to `within` (kept: `within` itself and what precedes it). */
function foldFrom(target: Element | null, within: Element | null): boolean {
  if (!within || !target) return false;
  for (let node: Element | null = target; node && node !== within; node = node.parentElement) {
    for (let s = node.previousElementSibling; s; s = s.previousElementSibling) {
      if (!s.hasAttribute("data-preview-fold")) s.setAttribute("data-preview-fold", "");
    }
  }
  return true;
}
const fold = (targetSel: string, withinSel: string) => {
  const within = document.querySelector(withinSel);
  return foldFrom(within?.querySelector(targetSel) ?? null, within);
};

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
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    setter?.call(input, `${input.value}${step.text}`);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    return true;
  }
  if ("run" in step) return step.run();
  if ("waitText" in step) return document.body.textContent?.includes(step.waitText) ?? false;
  if ("waitFor" in step) return !!document.querySelector(step.waitFor);
  if ("fold" in step) return fold(step.fold, step.within);
  if ("top" in step) { window.scrollTo(0, 0); return true; }
  return true; // pause: timed by the runner
}

/** The folds a plan has reached, kept in place on every change to the page until the screenshot. */
const folds: { target: string; within: string }[] = [];
function keepFolded() {
  let queued = false;
  const again = () => {
    queued = false;
    for (const f of folds) fold(f.target, f.within);
  };
  new MutationObserver(() => {
    if (queued || !folds.length) return;
    queued = true;
    window.requestAnimationFrame(again);
  }).observe(document.body, { childList: true, subtree: true });
}

function finish() {
  for (const f of folds) fold(f.target, f.within);
  window.dispatchEvent(new Event("resize"));
  document.documentElement.setAttribute("data-preview-ready", "");
}

if (typeof window !== "undefined" && typeof document !== "undefined") {
  const steps = PLANS[SCREEN] ?? null;
  if (steps) {
    const style = document.createElement("style");
    // A fold; and a dialog that has closed but not left the page (its exit animation unreported) is not drawn.
    style.textContent = "[data-preview-fold]{display:none !important}"
      + '[role="alertdialog"][data-state="closed"],.fixed.inset-0[data-state="closed"]{display:none !important}';
    document.head.appendChild(style);
    keepFolded();
    let i = 0;
    let pausedUntil = 0;
    const timer = window.setInterval(() => {
      const now = Date.now();
      if (now < pausedUntil) return;
      if (i < steps.length) {
        const step = steps[i];
        if ("pause" in step) { pausedUntil = now + step.pause; i++; return; }
        if (act(step)) {
          if ("fold" in step) folds.push({ target: step.fold, within: step.within });
          i++;
        }
        return;
      }
      window.clearInterval(timer);
      window.setTimeout(finish, 300);
    }, 100);
    window.setTimeout(() => {
      if (i < steps.length) {
        window.clearInterval(timer);
        console.error(`[preview:${SCREEN}] could not do step ${i + 1}: ${JSON.stringify(steps[i])}`);
      }
    }, 25_000);
  }
}
