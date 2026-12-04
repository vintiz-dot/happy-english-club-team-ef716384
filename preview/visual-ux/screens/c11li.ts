// Aurelia C11 LI (R14-LI-AUTH and the owner's review of checkpoint 13): the captures R14 could not judge, and a
// low-confidence transcript line, each showing its own state from the URL alone (a fold, and at most a scroll inside the
// transcript's own box; never the window's). Built on the c1li screens: the same made-up school, teacher, lesson and children; nobody here
// is real. Every other C11 state is drawn by an earlier round's screen (status/C11-LI.md lists the shot lines).
//
// When everything is in place the page sets <html data-preview-ready>; a step that cannot be done within 25 s sets
// <html data-preview-error="..."> with the step (the lead's c14-shoot draws it into the frame). The ids match c14's
// "planned" pattern (c11li-).
//
//   c11li-record-what       the Recording region folded to "What was recorded", its Show pressed: the part opened, with
//                           "Share of talk time" and the lesson monitor's one sentence ("You: about 52-62 % of speaking
//                           time; others: about 38-48 %"). R14: c10-record-what showed the part still folded behind Show.
//   c11li-stale-db-refused  the title edited, Approve and share confirmed, and the DATABASE refuses (the guard's
//                           APPROVAL_CHANGED, a co-teacher approved in between): the strip names who approved and says
//                           "Nothing was sent.", and its Details, opened, hold the database's own message. Only this path
//                           has that message, so the shot is no longer the same picture as c9li-stale-stopped (the
//                           dialog's own check), which R14 found byte-identical.
//   c11li-transcript-low    the Recording region folded to its Transcript, the list scrolled inside its own box to the
//                           low-confidence lines: "mm the elephant" (unsure, the faint ink) and "(sound)" with "(may not be
//                           speech)" (italics, the secondary ink; no opacity). Light, and &theme=dark. The owner's review of
//                           checkpoint 13 measured 4.39:1 and 2.97:1 here; every word must now reach 4.5:1.
import { params } from "../helpers";
import { buildDb } from "../fixtures";
import { C1LI_SCREENS } from "./c1li";
import { LESSON_ID } from "./teacher";
import type { DbPart, ScreenDef } from "./types";

const SCREEN = params.get("screen") ?? "";

/** The fixture parameters each screen stands for, set before any fixture reads them (a URL parameter still wins). */
const PRESETS: Record<string, Record<string, string>> = {
  "c11li-record-what": { case: "audio" },
  "c11li-stale-db-refused": { report: "ready", guard: "changed" },
  "c11li-transcript-low": { case: "audio" },
};
for (const [k, v] of Object.entries(PRESETS[SCREEN] ?? {})) if (!params.has(k)) params.set(k, v);

const lesson = C1LI_SCREENS["c1li-lesson"];
const TEACHER = "Cô Trần Thu Hà";

function lessonScreen(view: string, change?: (p: DbPart) => DbPart): ScreenDef {
  return { role: "teacher", path: lesson.path, name: TEACHER, query: { view }, build: () => (change ? change(lesson.build()) : lesson.build()) };
}

/** A made-up co-teacher of the class who approves the report from another device (as screens/c9li.ts). */
const CO_TEACHER = { id: "t-preview-co", user_id: "user-preview-co-teacher", full_name: "Thầy Phạm Văn Sơn", is_active: true };
function approvedElsewhere(): void {
  const db = buildDb();
  db.tables.lesson_reports = [{
    id: "lr-preview-1", session_id: LESSON_ID, approved_at: new Date(Date.now() - 3 * 60_000).toISOString(),
    approved_by: CO_TEACHER.user_id, review_homework_id: null, photo_ids: [],
  }];
  const teachers = db.tables.teachers ?? [];
  if (!teachers.some((x: { user_id?: string }) => x.user_id === CO_TEACHER.user_id)) db.tables.teachers = [...teachers, CO_TEACHER];
}
// The guard's refusal (screens/c1li.ts, &guard=changed) puts the in-between approval in place as it refuses.
if (SCREEN === "c11li-stale-db-refused" && typeof globalThis !== "undefined") {
  (globalThis as { __c8liApprovedInBetween?: () => void }).__c8liApprovedInBetween = () => { approvedElsewhere(); };
}

export const C11LI_SCREENS: Record<string, ScreenDef> = {
  "c11li-record-what": lessonScreen("recording"),
  "c11li-stale-db-refused": lessonScreen("report"),
  "c11li-transcript-low": lessonScreen("recording"),
};

// ---- the presses a state needs, then the fold (the method of screens/c9li.ts) ----------------------------------------
type Step =
  | { press: string; within?: string }
  | { click: string }
  | { type: string; text: string }
  | { waitText: string; within?: string }
  | { waitFor: string }
  | { pause: number }
  | { top: true }
  /** Act as the browser would, or bring something into view inside its own box (true when done). */
  | { run: () => boolean }
  /** Fold what comes before the section whose heading says `text`, inside `within`. */
  | { foldText: string; within: string };

const DIALOG = '[role="alertdialog"]';
const REGION = '[role="tabpanel"][data-state="active"]';
const STRIP = '[aria-label="Where this report stands"]';
const WHAT = "#lesson-what-was-recorded";

/**
 * Scroll the transcript's own box (never the window) so the line that may not be speech stands a few rows down, with the
 * unsure line above it in view.
 */
function showLowConfidence(): boolean {
  const row = Array.from(document.querySelectorAll<HTMLElement>(`${REGION} li`)).find((li) => li.textContent?.includes("(may not be speech)"));
  if (!row) return false;
  let box: HTMLElement | null = row.parentElement;
  while (box && box !== document.body && !/(auto|scroll)/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
  if (box && box !== document.body) box.scrollTop += row.getBoundingClientRect().top - box.getBoundingClientRect().top - 120;
  return true;
}

const PLANS: Record<string, Step[]> = {
  "c11li-record-what": [
    { waitText: "What was recorded" }, { foldText: "What was recorded", within: REGION },
    { click: 'button[aria-controls="lesson-what-was-recorded"]' }, { waitText: "Share of talk time", within: WHAT },
    { waitText: "of speaking time", within: WHAT }, { top: true }, { pause: 600 },
  ],
  "c11li-stale-db-refused": [
    { waitText: "Ready to approve" }, { type: 'input[aria-label="Title"]', text: " (edited)" },
    { press: "Approve and share with families" }, { waitFor: DIALOG }, { press: "Approve and share", within: DIALOG },
    { waitText: "Nothing was sent.", within: STRIP }, { pause: 600 }, { press: "Details", within: STRIP },
    { waitText: "APPROVAL_CHANGED", within: STRIP }, { top: true }, { pause: 300 },
  ],
  "c11li-transcript-low": [
    { waitText: "(may not be speech)", within: REGION }, { foldText: "Transcript", within: REGION }, { top: true },
    { pause: 300 }, { run: showLowConfidence }, { pause: 400 },
  ],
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
function foldText(text: string, withinSel: string): boolean {
  const within = document.querySelector(withinSel);
  const heading = Array.from(within?.querySelectorAll("h1, h2, h3") ?? []).find((h) => h.textContent?.trim() === text) ?? null;
  return foldFrom(heading?.closest("section") ?? heading, within);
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
  if ("click" in step) {
    const el = document.querySelector<HTMLElement>(step.click);
    if (!el || !visible(el)) return false;
    el.click();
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
  if ("waitText" in step) {
    const root = step.within ? document.querySelector(step.within) : document.body;
    return root?.textContent?.includes(step.waitText) ?? false;
  }
  if ("waitFor" in step) return !!document.querySelector(step.waitFor);
  if ("run" in step) return step.run();
  if ("foldText" in step) return foldText(step.foldText, step.within);
  if ("top" in step) { window.scrollTo(0, 0); return true; }
  return true; // pause: timed by the runner
}

if (typeof window !== "undefined" && typeof document !== "undefined" && PLANS[SCREEN]) {
  const steps = PLANS[SCREEN];
  document.documentElement.setAttribute("data-preview-plan", SCREEN);
  const style = document.createElement("style");
  // A fold; and a dialog that has closed but not left the page (its exit animation unreported) is not drawn.
  style.textContent = "[data-preview-fold]{display:none !important}"
    + '[role="alertdialog"][data-state="closed"],.fixed.inset-0[data-state="closed"]{display:none !important}';
  document.head.appendChild(style);
  // A fold is applied again on every change to the page until the screenshot, so a late re-render cannot undo it.
  const folds: { text: string; within: string }[] = [];
  let queued = false;
  new MutationObserver(() => {
    if (queued || !folds.length) return;
    queued = true;
    window.requestAnimationFrame(() => { queued = false; for (const f of folds) foldText(f.text, f.within); });
  }).observe(document.body, { childList: true, subtree: true });
  let i = 0;
  let pausedUntil = 0;
  const timer = window.setInterval(() => {
    const now = Date.now();
    if (now < pausedUntil) return;
    if (i < steps.length) {
      const step = steps[i];
      if ("pause" in step) { pausedUntil = now + step.pause; i++; return; }
      if (act(step)) {
        if ("foldText" in step) folds.push({ text: step.foldText, within: step.within });
        i++;
      }
      return;
    }
    window.clearInterval(timer);
    window.setTimeout(() => {
      for (const f of folds) foldText(f.text, f.within);
      window.dispatchEvent(new Event("resize"));
      document.documentElement.setAttribute("data-preview-ready", "");
    }, 300);
  }, 100);
  window.setTimeout(() => {
    if (i < steps.length) {
      window.clearInterval(timer);
      document.documentElement.setAttribute("data-preview-error", `${SCREEN}: could not do step ${i + 1}: ${JSON.stringify(steps[i])}`);
    }
  }, 25_000);
}
