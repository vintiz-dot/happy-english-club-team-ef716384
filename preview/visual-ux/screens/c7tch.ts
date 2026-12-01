// C7 TCH (R10-TEACHER): capturable states for this round, each reachable by URL with no click. Made-up people only.
// Registered in screens/index.ts with one line (`...C7_TCH_SCREENS`).
//
// Every screen is an existing teacher screen (c1tchday / c1finpayrep) with parameters preset, plus where a state
// needs presses a small autopilot that presses what a person would, once the page has drawn it. It changes no data
// of its own: the fake client answers the save, as in c1tchday.ts. The app's own toaster (`@/components/ui/sonner`,
// not sonner's raw one) is mounted on the register screens, so a toast, if any is made, is seen in the app's skin.
//
//   c7-register-failed      /teacher/attendance?session=ses-c1-done   the register, two kept marks sent, the save fails:
//                                                                     the footer alone says it (no toast over Try again)
//   c7-class-next-failed    /teacher/classes/cls-c1-sun?tab=calendar  the register opened from the calendar, the save
//                                                                     fails, then the sheet is closed keeping the marks
//                                                                     ("Close without saving"): Next lessons' row says
//                                                                     "Not saved" and "Open and try again"
//   c7-class-uuid           /teacher/classes/<uuid-like id>           the class page under a class id of UUID shape, so
//                                                                     the phone bar's "level above a record" rule applies
//   c7-teacher-payroll-unavailable  /teacher/payroll                 calculate-payroll sends no earned total: "Figure
//                                                                     unavailable", at body size, never 0
//   c7-home-links-before    /teacher/dashboard (&lessons=soon)       the NOW card's four links before a lesson
//   c7-home-links-during    /teacher/dashboard (&lessons=mix)        ...and while one runs (Leaderboard in Resources' place)
//
// Parameters:
//   &fail=network|server|refusal  (register screens) how the save fails: no answer at all (default; "the save did not
//                                 go through: No answer came back from the server..."), the function's own sentence
//                                 ("the server said: This lesson is more than a week old..."), or the old made-up 503.
//   &earned=none|sent             (payroll) none (default): every row of the answer loses its earned total.
//   &holdtoast=0                  let a toast time out as in the app (held otherwise: a capture's moment is unknown).
//   &autosave=0                   leave the register open and unpressed.
// At phone width use the frame: /phone.html?w=390&h=844&q=screen%3Dc7-class-next-failed
import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { Toaster } from "@/components/ui/sonner";
import { param, params, uuid } from "../helpers";
import { C1_TCH_DAY_SCREENS } from "./c1tchday";
import { C1_FIN_PAY_REP_SCREENS } from "./c1finpayrep";
import type { DbPart, ScreenDef } from "./types";

const CLASS_SUN = "cls-c1-sun";
/** A made-up class id of UUID shape: 36 characters with digits, as real class ids are (the phone bar's endsInId rule). */
const CLASS_SUN_UUID = uuid(1, 7107);

/** The app's own toaster, once (the preview mounts only the dialog toaster). */
function mountAppToaster() {
  if (typeof document === "undefined" || document.getElementById("c7tch-toaster")) return;
  const host = document.createElement("div");
  host.id = "c7tch-toaster";
  document.body.appendChild(host);
  createRoot(host).render(createElement(Toaster, { duration: param("holdtoast") === "0" ? 4000 : Number.POSITIVE_INFINITY }));
}

/** Presses each step's element in turn, once the page has drawn it (found on two ticks in a row, so it is settled). */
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
    if (Date.now() - started > 30_000) {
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

const buttonByText = (root: ParentNode, text: RegExp): HTMLElement | null =>
  Array.from(root.querySelectorAll<HTMLElement>("button")).find((el) => text.test((el.textContent ?? "").trim()) && !(el as HTMLButtonElement).disabled) ?? null;
const sheet = (): HTMLElement | null => document.querySelector<HTMLElement>('[role="dialog"]');
const saveButton = () => {
  const s = sheet();
  return s ? buttonByText(s, /^Save the register$/) : null;
};
// The sheet's own X, once the failure is on screen (Try again is the footer's button then).
const closeAfterFailure = () => {
  const s = sheet();
  if (!s || !buttonByText(s, /^Try again$/)) return null;
  return buttonByText(s, /^Close$/);
};
// Changed marks: the register asks once; "Close without saving" keeps them on this device.
const closeWithoutSaving = () => buttonByText(document, /^Close without saving$/);
const lessonBlock = () => (sheet() ? null : document.querySelector<HTMLElement>('[data-event-id="ses-c1-done"]'));

/** mark-attendance fails, as &fail= says. The fake client turns `rawError` / `httpError` into supabase-js's errors. */
function failingSave(): (body: any) => any {
  const kind = param("fail") ?? "network";
  if (kind === "server") {
    // One of mark-attendance's own sentences (supabase/functions/mark-attendance): the server's words, as sent.
    return () => ({ httpError: [403, { error: "This lesson is more than a week old. Please ask an administrator to change it." }] });
  }
  if (kind === "refusal") return () => ({ httpError: [503, { error: "The server did not answer in time. Nothing was saved." }] });
  // No answer at all: what a dropped classroom connection gives (functions-js FunctionsFetchError).
  return () => ({ rawError: { name: "FunctionsFetchError", message: "Failed to send a request to the Edge Function", context: {} } });
}

function derive(base: ScreenDef, preset: Record<string, string>, extra: Partial<ScreenDef> = {}, shape?: (part: DbPart) => DbPart, before?: () => void): ScreenDef {
  return {
    ...base,
    ...extra,
    build: (): DbPart => {
      // c1tchday.ts reads its parameters once from the address; set the ones this screen presets.
      for (const [k, v] of Object.entries(preset)) if (!params.has(k)) params.set(k, v);
      before?.();
      const part = base.build();
      return shape ? shape(part) : part;
    },
  };
}

const withFailingSave = (part: DbPart): DbPart => ({ ...part, functions: { ...(part.functions ?? {}), "mark-attendance": failingSave() } });

/** Every string equal to `from` in the made-up rows becomes `to` (ids only; functions and rpcs are left as they are). */
function renameId(value: any, from: string, to: string): any {
  if (value === from) return to;
  if (Array.isArray(value)) return value.map((v) => renameId(v, from, to));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, renameId(v, from, to)]));
  return value;
}
const withUuidClass = (part: DbPart): DbPart => ({ ...part, tables: renameId(part.tables ?? {}, CLASS_SUN, CLASS_SUN_UUID) });

/** calculate-payroll's answer with no earned total in any row (&earned=sent keeps it). */
function withoutEarned(part: DbPart): DbPart {
  const real = part.functions?.["calculate-payroll"];
  if (!real || param("earned") === "sent") return part;
  const strip = (row: any) => {
    if (!row || typeof row !== "object") return row;
    const copy: any = { ...row };
    delete copy.totalAmountActual;
    delete copy.liveTotalAmountActual;
    if (copy.live && typeof copy.live === "object") {
      copy.live = { ...copy.live };
      delete copy.live.totalAmountActual;
    }
    return copy;
  };
  return {
    ...part,
    functions: {
      ...part.functions,
      "calculate-payroll": (body: any) => {
        const out = real(body);
        const rows = out?.data?.payrollData;
        return Array.isArray(rows) ? { ...out, data: { ...out.data, payrollData: rows.map(strip) } } : out;
      },
    },
  };
}

const REGISTER = C1_TCH_DAY_SCREENS["c1-register"];
const HOME = C1_TCH_DAY_SCREENS["c1-home"];

export const C7_TCH_SCREENS: Record<string, ScreenDef> = {
  "c7-register-failed": derive(REGISTER, { draft: "1" }, {}, withFailingSave, () => {
    mountAppToaster();
    if (param("autosave") !== "0") autopilot("c7-register-failed", [saveButton]);
  }),
  "c7-class-next-failed": derive(
    REGISTER,
    { draft: "1" },
    { path: `/teacher/classes/${CLASS_SUN}`, query: { tab: "calendar" } },
    withFailingSave,
    () => {
      mountAppToaster();
      if (param("autosave") !== "0") autopilot("c7-class-next-failed", [lessonBlock, saveButton, closeAfterFailure, closeWithoutSaving]);
    },
  ),
  "c7-class-uuid": derive(REGISTER, {}, { path: `/teacher/classes/${CLASS_SUN_UUID}`, query: { tab: "calendar" } }, withUuidClass),
  "c7-teacher-payroll-unavailable": derive(C1_FIN_PAY_REP_SCREENS["c1-teacher-payroll"], {}, {}, withoutEarned),
  "c7-home-links-before": derive(HOME, { lessons: "soon" }),
  "c7-home-links-during": derive(HOME, { lessons: "mix" }),
};
