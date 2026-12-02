// Aurelia C8 LI (R11-LI-AUTH): every state this round changed or R11 could not see, on the first screen from the URL alone
// (a fold or a tall window, never a scroll or a lift; the method of screens/c7li.ts). The new one is the STALE APPROVAL:
// the page opens with no approval, someone else approves while it is open (the fake database is changed by a step, as a
// second session would change the real one), and the teacher presses Approve.
//
// When everything is in place the page sets <html data-preview-ready>. These plans have more steps than C7's: give them
// --virtual-time-budget=15000 (R11: refused-approve-1280 was handed over before its fold ran).
// Built on the c1li screens: the same made-up school, teacher, lesson and children; nobody here is real.
//
// The Report region (/teacher/lesson-report/ses-lr-1?view=report):
//   c8li-report-refused-approve     after a refused Approve, the draft folded to Approve and share: the strip, then the
//                                   section's error, its Details and the one Try again. 1280 and 390.
//   c8li-phone-first-approved       PHONE: reopened approved report, the first screen: the bar says "Approved <date>".
//   c8li-phone-first-rebuilt        PHONE: rebuilt since the approval: the bar's replace line and Approve again.
//   c8li-phone-refused              PHONE: after a refusal: "Not approved yet: refused", See why, Try again.
//   c8li-phone-fix                  PHONE: "2 to fix · first: ...", the bar's Show me; the strip has no "Show me the first".
//   c8li-stale-replace              opened with no approval, the title edited, approved meanwhile by a co-teacher, Approve
//                                   pressed: the replace dialog naming who and when, the loss stated. 1280 and 390.
//   c8li-stale-approved             the same with nothing edited: no dialog; the strip says approved, who and when; no
//                                   Approve anywhere. 1280 and 390.
//   c8li-stale-check-failed         the check before Approve fails: no dialog, "Could not check whether this report was
//                                   approved", Check again. 1280 and 390.
//   c8li-stale-check-failed-approve the same at 1280, folded to Approve and share: its note and its one Check again.
//   c8li-stale-dialog-stopped       the plain dialog open, approved meanwhile, its button pressed: "It did not work. Nothing
//                                   was sent: ...approved somewhere else while this was open", the strip behind it naming
//                                   who. 1280.
//   c8li-stale-db-refused           the database's own refusal (the guard, migration 20261202130000): the same words, read
//                                   again after APPROVAL_CHANGED. Renders as promised only once build-schema.mjs has read
//                                   that migration; before, the approval falls back and goes through. 1280.
// The recording, the list, the pilot, Voices:
//   c8li-record-what                1280 x 2000: the Recording region folded to "What was recorded", which runs to the
//                                   page's end in the window.
//   c8li-list / c8li-monitor / c8li-voices   390 (and 1280): the list, the pilot reader (rows: "Read it here" at one
//                                   right edge, "Open lesson report" on its own line), Admin > Voices.
//   c8li-voices-fail                the Voices read fails: one retry (the error's), no Refresh in the header. 1280 and 390.
//   c8li-processing-stopped         1280 x 1400: a stopped recording that saved 21 min: "Upload: Stopped with the recording".
import { iso, params } from "../helpers";
import { buildDb } from "../fixtures";
import { C1LI_SCREENS } from "./c1li";
import { C7LI_SCREENS } from "./c7li";
import { LESSON_ID } from "./teacher";
import type { DbPart, ScreenDef } from "./types";

const SCREEN = params.get("screen") ?? "";

/** The fixture parameters each screen stands for, set before any fixture reads them (a URL parameter still wins). */
const PRESETS: Record<string, Record<string, string>> = {
  "c8li-report-refused-approve": { report: "ready", approve: "refuse" },
  "c8li-phone-first-approved": { report: "approved" },
  "c8li-phone-first-rebuilt": { report: "approved" },
  "c8li-phone-refused": { report: "ready", approve: "refuse" },
  "c8li-phone-fix": { report: "problems" },
  "c8li-stale-replace": { report: "ready" },
  "c8li-stale-approved": { report: "ready" },
  "c8li-stale-check-failed": { report: "ready" },
  "c8li-stale-check-failed-approve": { report: "ready" },
  "c8li-stale-dialog-stopped": { report: "ready" },
  "c8li-stale-db-refused": { report: "ready", guard: "changed" },
  "c8li-record-what": { case: "audio" },
  "c8li-processing-stopped": { case: "failed" },
  "c8li-voices-fail": { diag: "fail" },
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
// The guard's refusal (screens/c1li.ts, &guard=changed) puts the in-between approval in place as it refuses.
if (SCREEN === "c8li-stale-db-refused" && typeof globalThis !== "undefined") {
  (globalThis as { __c8liApprovedInBetween?: () => void }).__c8liApprovedInBetween = () => { approvedElsewhere(); };
}

export const C8LI_SCREENS: Record<string, ScreenDef> = {
  "c8li-report-refused-approve": lessonScreen("report"),
  "c8li-phone-first-approved": lessonScreen("report"),
  "c8li-phone-first-rebuilt": lessonScreen("report", rebuiltToday),
  "c8li-phone-refused": lessonScreen("report"),
  "c8li-phone-fix": lessonScreen("report"),
  "c8li-stale-replace": lessonScreen("report"),
  "c8li-stale-approved": lessonScreen("report"),
  "c8li-stale-check-failed": lessonScreen("report"),
  "c8li-stale-check-failed-approve": lessonScreen("report"),
  "c8li-stale-dialog-stopped": lessonScreen("report"),
  "c8li-stale-db-refused": lessonScreen("report"),
  "c8li-record-what": lessonScreen("recording"),
  // c1li's &case=failed: switched off after 21 minutes of audio were saved.
  "c8li-processing-stopped": lessonScreen("processing"),
  "c8li-list": { ...C7LI_SCREENS["c7li-list"] },
  "c8li-monitor": { ...C7LI_SCREENS["c7li-monitor"] },
  "c8li-voices": { ...C7LI_SCREENS["c7li-voices"] },
  "c8li-voices-fail": { ...C7LI_SCREENS["c7li-voices-fail"] },
};

// ---- the presses a state needs, then the fold; never a scroll ----------------------------------------------------
type Step =
  | { press: string; within?: string }
  | { type: string; text: string }
  | { waitText: string }
  | { waitFor: string }
  | { gone: string }
  | { pause: number }
  | { top: true }
  /** Change the fake database as another session would (true when done). */
  | { run: () => boolean }
  | { fold: string; within: string }
  /** Fold what comes before the element whose heading says `text`, inside `within`. */
  | { foldText: string; within: string };

const DIALOG = '[role="alertdialog"]';
const DRAFT = 'fieldset[aria-label="The lesson report draft"]';
const REGION = '[role="tabpanel"][data-state="active"]';
const APPROVE = "Approve and share with families";
const REFUSED: Step[] = [
  { waitText: "Ready to approve" },
  { press: APPROVE }, { press: "Approve and share", within: DIALOG }, { waitText: "It did not work." },
  { press: "Not yet", within: DIALOG }, { gone: DIALOG }, { top: true },
];

const PLANS: Record<string, Step[]> = {
  "c8li-report-refused-approve": [...REFUSED, { fold: "#lr-approve", within: DRAFT }],
  "c8li-phone-first-approved": [{ waitText: "Approved for families on" }, { pause: 300 }],
  "c8li-phone-first-rebuilt": [{ waitText: "Rebuilt since it was approved" }, { pause: 300 }],
  "c8li-phone-refused": REFUSED,
  "c8li-phone-fix": [{ waitText: "2 things to fix before approving" }, { pause: 300 }],
  "c8li-stale-replace": [
    { waitText: "Ready to approve" }, { type: 'input[aria-label="Title"]', text: " (edited)" },
    { run: approvedElsewhere }, { press: APPROVE }, { waitFor: DIALOG }, { waitText: "While this page was open" }, { pause: 400 },
  ],
  "c8li-stale-approved": [
    { waitText: "Ready to approve" }, { run: approvedElsewhere }, { press: APPROVE },
    { waitText: "While this page was open" }, { top: true }, { pause: 300 },
  ],
  "c8li-stale-check-failed": [
    { waitText: "Ready to approve" }, { run: approvalReadFails }, { press: APPROVE },
    { waitText: "Could not check whether this report was approved" }, { top: true }, { pause: 300 },
  ],
  "c8li-stale-check-failed-approve": [
    { waitText: "Ready to approve" }, { run: approvalReadFails }, { press: APPROVE },
    { waitText: "Could not check whether this report was approved" }, { top: true }, { fold: "#lr-approve", within: DRAFT },
  ],
  "c8li-stale-dialog-stopped": [
    { waitText: "Ready to approve" }, { type: 'input[aria-label="Title"]', text: " (edited)" }, { press: APPROVE },
    { waitFor: DIALOG }, { run: approvedElsewhere }, { press: "Approve and share", within: DIALOG },
    { waitText: "It did not work." }, { waitText: "While this page was open" }, { pause: 300 },
  ],
  "c8li-stale-db-refused": [
    { waitText: "Ready to approve" }, { type: 'input[aria-label="Title"]', text: " (edited)" }, { press: APPROVE },
    { waitFor: DIALOG }, { press: "Approve and share", within: DIALOG },
    { waitText: "It did not work." }, { waitText: "While this page was open" }, { pause: 300 },
  ],
  "c8li-record-what": [{ waitText: "What was recorded" }, { foldText: "What was recorded", within: REGION }, { pause: 600 }],
  "c8li-processing-stopped": [{ waitText: "Recording in class: stopped" }, { waitText: "Stopped with the recording" }, { pause: 300 }],
  "c8li-list": [{ waitFor: "h1" }, { pause: 800 }],
  "c8li-monitor": [{ waitText: "Read it here" }, { pause: 300 }],
  "c8li-voices": [{ waitText: "What these figures are" }, { pause: 300 }],
  "c8li-voices-fail": [{ waitText: "The voice figures could not be read" }, { pause: 300 }],
};

const visible = (el: Element) => el.getClientRects().length > 0;

/** Hide every earlier sibling on the way up from `target` to `within` (kept: `within` itself and what precedes it). */
function foldFrom(target: Element | null, within: Element | null): boolean {
  if (!within || !target) return false;
  for (let node: Element | null = target; node && node !== within; node = node.parentElement) {
    for (let s = node.previousElementSibling; s; s = s.previousElementSibling) s.setAttribute("data-preview-fold", "");
  }
  return true;
}
const fold = (targetSel: string, withinSel: string) => {
  const within = document.querySelector(withinSel);
  return foldFrom(within?.querySelector(targetSel) ?? null, within);
};
const foldText = (text: string, withinSel: string) => {
  const within = document.querySelector(withinSel);
  const heading = Array.from(within?.querySelectorAll("h1, h2, h3") ?? []).find((h) => h.textContent?.trim() === text) ?? null;
  return foldFrom(heading?.closest("section") ?? heading, within);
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
  if ("gone" in step) return !document.querySelector(step.gone);
  if ("foldText" in step) return foldText(step.foldText, step.within);
  if ("fold" in step) return fold(step.fold, step.within);
  if ("top" in step) { window.scrollTo(0, 0); return true; }
  return true; // pause: timed by the runner
}

function finish(steps: Step[]) {
  // A late re-render may draw a folded part anew: fold once more, then say ready.
  for (const s of steps) {
    if ("foldText" in s) foldText(s.foldText, s.within);
    else if ("fold" in s) fold(s.fold, s.within);
  }
  window.dispatchEvent(new Event("resize"));
  document.documentElement.setAttribute("data-preview-ready", "");
}

if (typeof window !== "undefined" && typeof document !== "undefined") {
  const steps = PLANS[SCREEN] ?? null;
  if (steps) {
    const style = document.createElement("style");
    style.textContent = "[data-preview-fold]{display:none !important}";
    document.head.appendChild(style);
    let i = 0;
    let pausedUntil = 0;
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
    }, 100);
    window.setTimeout(() => {
      if (i < steps.length) {
        window.clearInterval(timer);
        console.error(`[preview:${SCREEN}] could not do step ${i + 1}: ${JSON.stringify(steps[i])}`);
      }
    }, 20_000);
  }
}
