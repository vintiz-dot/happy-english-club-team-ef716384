// Aurelia C10 LI (R13-LI-AUTH): the states this round changed that no earlier screen shows, on the first screen from the
// URL alone, and the system screens R13 has asked to see for five rounds. Built on the c1li screens: the same made-up
// school, teacher, lesson and children; nobody here is real.
//
// When everything is in place the page sets <html data-preview-ready>; a step that cannot be done within 25 s sets
// <html data-preview-error="..."> instead (the lead's c14-shoot draws it into the frame). These ids do not match c14's
// "planned" pattern (c6-c9), so give each shot line a settle time: `wait=12000`.
//
// The Report region (/teacher/lesson-report/ses-lr-1?view=report):
//   c10li-check-failed-rebuilt          approved yesterday, rebuilt this morning, Approve again pressed, the check fails:
//                                       "Could not check whether it was approved again since <the approval's time>" in
//                                       the strip, "Could not check for a newer approval" in the bar (R13 Minor 3).
//   c10li-check-failed-rebuilt-approve  the same, folded to Approve and share: its note names that time too.
// The system screens, drawn as the app draws them (the real components, rendered over the hidden page):
//   c10li-sys-loader                    the full-screen wait ("Loading").
//   c10li-sys-offline                   the app opened with no connection.
//   c10li-sys-error                     a page that failed: Reload (filled), Try again, Go to my home page.
//   c10li-sys-error-update              a page from before an update: "Reload to open it." and Reload.
//   c10li-sys-error-lark                a page that failed while Lark mics upload: Try again filled, Reload says it pauses
//                                       the upload, no home link (R13 Minor 8).
//   c10li-sys-error-lark-update         the same after an update: the update's sentence first, Reload filled.
//   c10li-sys-error-recording           a page that failed while a lesson records: Reload (the recording resumes).
//   &back=1 on any error screen: the route's boundary with an in-app page behind it, so Back is drawn.
// Dark: &theme=dark (inside `q` for the phone frame).
import { createElement, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { AppLoader } from "@/components/AppLoader";
import { OfflineFallback } from "@/components/OfflineFallback";
import { RELOAD_KEY, setLarkImportBusy, setRecorderBusy } from "@/lib/chunkReload";
import { iso, params } from "../helpers";
import { buildDb } from "../fixtures";
import { C1LI_SCREENS } from "./c1li";
import type { DbPart, ScreenDef } from "./types";

const SCREEN = params.get("screen") ?? "";

/** The fixture parameters each screen stands for, set before any fixture reads them (a URL parameter still wins). */
const PRESETS: Record<string, Record<string, string>> = {
  "c10li-check-failed-rebuilt": { report: "approved" },
  "c10li-check-failed-rebuilt-approve": { report: "approved" },
};
for (const [k, v] of Object.entries(PRESETS[SCREEN] ?? {})) if (!params.has(k)) params.set(k, v);

const lesson = C1LI_SCREENS["c1li-lesson"];
const TEACHER = "Cô Trần Thu Hà";

/** The draft was rebuilt this morning, after yesterday evening's approval. */
const rebuiltToday = (p: DbPart): DbPart => {
  const tables = { ...(p.tables ?? {}) };
  tables.lesson_report_drafts = (tables.lesson_report_drafts ?? []).map((d) => ({ ...d, run: 2, started_at: iso(0, 8), finished_at: iso(0, 9) }));
  return { ...p, tables };
};
const rebuiltScreen = (): ScreenDef => ({
  role: "teacher", path: lesson.path, name: TEACHER, query: { view: "report" }, build: () => rebuiltToday(lesson.build()),
});

/** A signed-out page under the system screen (hidden): any page will do, this one reads nothing of note. */
const systemScreen = (): ScreenDef => ({ role: "none", path: "/feedback", build: () => ({}) });

export const C10LI_SCREENS: Record<string, ScreenDef> = {
  "c10li-check-failed-rebuilt": rebuiltScreen(),
  "c10li-check-failed-rebuilt-approve": rebuiltScreen(),
  "c10li-sys-loader": systemScreen(),
  "c10li-sys-offline": systemScreen(),
  "c10li-sys-error": systemScreen(),
  "c10li-sys-error-update": systemScreen(),
  "c10li-sys-error-lark": systemScreen(),
  "c10li-sys-error-lark-update": systemScreen(),
  "c10li-sys-error-recording": systemScreen(),
};

const ready = () => document.documentElement.setAttribute("data-preview-ready", "");
const failed = (why: string) => document.documentElement.setAttribute("data-preview-error", why);

// ---- the system screens: the real components, rendered over the page --------------------------------------------------
const CHUNK_MESSAGE = "Failed to fetch dynamically imported module: /assets/Page-before-the-update.js";
const ORDINARY_MESSAGE = "Preview: a made-up failure while drawing the page";

function Boom({ message }: { message: string }): ReactElement {
  throw new Error(message);
}

function systemElement(id: string): ReactElement | null {
  if (id === "c10li-sys-loader") return createElement(AppLoader, { message: "Loading" });
  if (id === "c10li-sys-offline") return createElement(OfflineFallback);
  if (!id.startsWith("c10li-sys-error")) return null;
  const update = id.endsWith("-update");
  if (id.startsWith("c10li-sys-error-lark")) setLarkImportBusy(true);
  if (id === "c10li-sys-error-recording") setRecorderBusy(true);
  // A page from before an update reloads itself once; the preview shows the page as it looks when it may not (a reload of
  // this address a moment ago), so the shot is the error page, not a reload.
  if (update) {
    try {
      sessionStorage.setItem(RELOAD_KEY, JSON.stringify({ url: window.location.pathname + window.location.search + window.location.hash, at: Date.now() }));
    } catch { /* private mode: a Lark or recording flag still blocks the reload */ }
  }
  // &back=1: the route's boundary (resetKey) with an in-app page behind it (React Router's history index), so Back shows.
  const back = params.get("back") === "1";
  if (back) {
    try { window.history.replaceState({ ...(window.history.state ?? {}), idx: 1 }, ""); } catch { /* */ }
  }
  return createElement(ErrorBoundary, {
    resetKey: back ? window.location.pathname : undefined,
    children: createElement(Boom, { message: update ? CHUNK_MESSAGE : ORDINARY_MESSAGE }),
  });
}

if (typeof window !== "undefined" && typeof document !== "undefined" && SCREEN.startsWith("c10li-sys-")) {
  // After the page has mounted (the theme and the Ivory scope are then on <html>, as in the app), draw the system screen
  // in its own root and hide the page under it.
  window.setTimeout(() => {
    const element = systemElement(SCREEN);
    if (!element) { failed(`unknown system screen ${SCREEN}`); return; }
    const style = document.createElement("style");
    style.textContent = "#root{display:none !important}";
    document.head.appendChild(style);
    const host = document.createElement("div");
    host.setAttribute("data-c10li-system", SCREEN);
    document.body.appendChild(host);
    createRoot(host).render(element);
    const started = Date.now();
    const timer = window.setInterval(() => {
      const drawn = SCREEN === "c10li-sys-loader" ? !!host.querySelector("[data-hec-theme]")
        : SCREEN === "c10li-sys-offline" ? !!host.querySelector("h1")
          : !!host.querySelector('[role="alert"] h1');
      if (drawn) { window.clearInterval(timer); window.setTimeout(ready, 600); }
      else if (Date.now() - started > 10_000) { window.clearInterval(timer); failed(`${SCREEN}: the system screen was not drawn`); }
    }, 100);
  }, 1200);
}

// ---- the Report region: presses, then a fold (the method of screens/c9li.ts) ----------------------------------------
type Step =
  | { press: string; within?: string }
  | { waitText: string }
  | { pause: number }
  | { top: true }
  | { run: () => boolean }
  | { fold: string; within: string };

const DRAFT = 'fieldset[aria-label="The lesson report draft"]';
/** From now on, the read of the approval fails (the check before Approve). */
function approvalReadFails(): boolean {
  const db = buildDb();
  if (!db.fail.includes("lesson_reports")) db.fail.push("lesson_reports");
  return true;
}
const CHECK_FAILED: Step[] = [
  { waitText: "Rebuilt: approving replaces the approved report" }, { run: approvalReadFails }, { press: "Approve again" },
  { waitText: "Could not check whether it was approved again since" }, { top: true },
];
const PLANS: Record<string, Step[]> = {
  "c10li-check-failed-rebuilt": [...CHECK_FAILED, { pause: 300 }],
  "c10li-check-failed-rebuilt-approve": [...CHECK_FAILED, { fold: "#lr-approve", within: DRAFT }, { pause: 300 }],
};

const visible = (el: Element) => el.getClientRects().length > 0;

/** Hide every earlier sibling on the way up from `target` to `within` (kept: `within` itself and what precedes it). */
function fold(targetSel: string, withinSel: string): boolean {
  const within = document.querySelector(withinSel);
  const target = within?.querySelector(targetSel) ?? null;
  if (!within || !target) return false;
  for (let node: Element | null = target; node && node !== within; node = node.parentElement) {
    for (let s = node.previousElementSibling; s; s = s.previousElementSibling) {
      if (!s.hasAttribute("data-preview-fold")) s.setAttribute("data-preview-fold", "");
    }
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
  if ("run" in step) return step.run();
  if ("waitText" in step) return document.body.textContent?.includes(step.waitText) ?? false;
  if ("fold" in step) return fold(step.fold, step.within);
  if ("top" in step) { window.scrollTo(0, 0); return true; }
  return true; // pause: timed by the runner
}

if (typeof window !== "undefined" && typeof document !== "undefined" && PLANS[SCREEN]) {
  const steps = PLANS[SCREEN];
  const style = document.createElement("style");
  style.textContent = "[data-preview-fold]{display:none !important}";
  document.head.appendChild(style);
  const folds: { target: string; within: string }[] = [];
  let queued = false;
  new MutationObserver(() => {
    if (queued || !folds.length) return;
    queued = true;
    window.requestAnimationFrame(() => { queued = false; for (const f of folds) fold(f.target, f.within); });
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
        if ("fold" in step) folds.push({ target: step.fold, within: step.within });
        i++;
      }
      return;
    }
    window.clearInterval(timer);
    window.setTimeout(() => {
      for (const f of folds) fold(f.target, f.within);
      window.dispatchEvent(new Event("resize"));
      ready();
    }, 300);
  }, 100);
  window.setTimeout(() => {
    if (i < steps.length) {
      window.clearInterval(timer);
      failed(`${SCREEN}: could not do step ${i + 1}: ${JSON.stringify(steps[i])}`);
    }
  }, 25_000);
}
