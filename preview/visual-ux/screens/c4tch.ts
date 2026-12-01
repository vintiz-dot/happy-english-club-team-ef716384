// C4 TCH: capturable states of the teacher portal, each reachable by URL with no click. Made-up people only.
// Registered by the lead in screens/index.ts (`...C4_TCH_SCREENS`, one line).
//
// Every screen below is an existing teacher screen with parameters preset, plus (where a state needs a press) a
// small "autopilot" that presses what a person would, once the page has drawn it. It only clicks buttons the page
// itself offers; it changes no data of its own (the fake client answers the save, as in c1tchday.ts).
//
//   c4-register-slow         /teacher/attendance?session=ses-c1-done   the register, a kept draft sent: "Saving",
//                                                                      then "Still saving" after 3 s (answer in 6 s)
//   c4-register-saved        same page                                 saved: the sheet closes, the row says "Saved at"
//   c4-register-failed       same page                                 the save fails (503): the marks stay, Try again
//   c4-register-saved-toast  /teacher/classes/cls-c1-sun               the register opened from the class calendar,
//                                                                      saved: the quiet toast "Register saved · <lesson>"
//   c4-class                 /teacher/classes/cls-c1-sun               the class page: next lessons with their times
//                                                                      (390 px: phone.html?w=390&h=844&q=screen%3Dc4-class)
//   c4-tools-bar             /teacher/lesson-report/<lesson>           the classroom-tools tab over a page with a fixed
//                                                                      bottom bar (the phone approval bar; use 390 px)
//   c4-home-grading          /teacher/dashboard                        the home with three written submissions waiting
//
// Parameters: &autosave=0 on a c4-register-* screen leaves the register open and unpressed (the same states by
// hand); &login=ta, &lessons=soon, &read=fail and the rest of c1tchday.ts's parameters still apply.
import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { Toaster } from "sonner";
import { param, params } from "../helpers";
import { C1_TCH_DAY_SCREENS } from "./c1tchday";
import { TEACHER_SCREENS } from "./teacher";
import type { DbPart, ScreenDef } from "./types";

const CLASS_SUN = "cls-c1-sun";

/** The app's own toasts are sonner's: the preview mounts only the dialog toaster, so mount sonner's, once. */
function mountToaster() {
  if (typeof document === "undefined" || document.getElementById("c4tch-toaster")) return;
  const host = document.createElement("div");
  host.id = "c4tch-toaster";
  document.body.appendChild(host);
  createRoot(host).render(createElement(Toaster, { position: "bottom-right" }));
}

/** Presses each step's button in turn, once the page has drawn it (found on two ticks in a row, so it is settled). */
let piloted = false;
function autopilot(label: string, steps: Array<() => HTMLElement | null>) {
  if (piloted || typeof window === "undefined") return;
  piloted = true;
  const started = Date.now();
  let i = 0;
  let seen: HTMLElement | null = null;
  const timer = window.setInterval(() => {
    if (i >= steps.length) {
      window.clearInterval(timer);
      return;
    }
    if (Date.now() - started > 25_000) {
      window.clearInterval(timer);
      console.error(`[preview:${label}] autopilot: step ${i + 1} never appeared`);
      return;
    }
    const el = steps[i]();
    if (el && el === seen) {
      el.click();
      i += 1;
      seen = null;
    } else {
      seen = el;
    }
  }, 300);
}

const byText = (root: ParentNode, selector: string, text: RegExp): HTMLElement | null =>
  Array.from(root.querySelectorAll<HTMLElement>(selector)).find((el) => text.test(el.textContent ?? "") && !(el as HTMLButtonElement).disabled) ?? null;
const inSheet = (): ParentNode | null => document.querySelector('[role="dialog"]');
const saveButton = () => {
  const sheet = inSheet();
  return sheet ? byText(sheet, "button", /^Save the register$|^Try again$/) : null;
};
const lessonBlock = () => (inSheet() ? null : document.querySelector<HTMLElement>('button[aria-label^="Sunflowers"]'));

function derive(base: ScreenDef, preset: Record<string, string>, extra: Partial<ScreenDef> = {}, before?: () => void): ScreenDef {
  return {
    ...base,
    ...extra,
    build: (): DbPart => {
      // c1tchday.ts reads its parameters once from the address; set the ones this screen presets.
      for (const [k, v] of Object.entries(preset)) if (!params.has(k)) params.set(k, v);
      before?.();
      return base.build();
    },
  };
}

const REGISTER = C1_TCH_DAY_SCREENS["c1-register"];
const press = (label: string) => () => {
  mountToaster();
  if (param("autosave") !== "0") autopilot(label, [saveButton]);
};

export const C4_TCH_SCREENS: Record<string, ScreenDef> = {
  "c4-register-slow": derive(REGISTER, { draft: "1", save: "slow" }, {}, press("c4-register-slow")),
  "c4-register-saved": derive(REGISTER, { draft: "1", save: "ok" }, {}, press("c4-register-saved")),
  "c4-register-failed": derive(REGISTER, { draft: "1", save: "fail" }, {}, press("c4-register-failed")),
  // From a calendar (the class page's), the register has no "Saved at" row: the toast says it.
  "c4-register-saved-toast": derive(
    REGISTER,
    { draft: "1", save: "ok" },
    { path: `/teacher/classes/${CLASS_SUN}`, query: { tab: "calendar" } },
    () => {
      mountToaster();
      if (param("autosave") !== "0") autopilot("c4-register-saved-toast", [lessonBlock, saveButton]);
    },
  ),
  "c4-class": derive(REGISTER, {}, { path: `/teacher/classes/${CLASS_SUN}`, query: { tab: "calendar" } }),
  // The phone approval bar on the lesson report (sticky at the foot of the screen): the tools tab rises above it.
  "c4-tools-bar": { ...TEACHER_SCREENS["teacher-lesson-report"] },
  // Three written submissions are waiting (and two videos, counted in the video review, not here).
  "c4-home-grading": derive(C1_TCH_DAY_SCREENS["c1-home"], {}),
};
