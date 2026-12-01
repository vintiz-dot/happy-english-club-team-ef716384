// C5 ADM (Project Aurelia, corrective round 5): the states R8-ADMIN could not capture, and the class page's Next
// lessons after a save (R8-TEACHER N1), each reachable by URL with no click. Built over the C1 and C4 screens' made-up
// worlds; made-up names and amounts only. docs/project-aurelia/status/C5-ADM.md lists what each one should show and at
// which sizes to capture it.
//
//   c5adm-schedule-week-2      S3: the Schedule week (two lessons in a slot), as c4adm-schedule-week-2. Capture at
//                              1024 x 768, 1024 x 900, 1280 x 800 and 1440 x 900: today's lessons on the first screen
//   c5adm-schedule-week-3      S3, S5: the week with three lessons in one slot (Saturday 18:00), as
//                              c4adm-schedule-week-3. Capture at 1024 x 768 and 1440 x 900
//   c5adm-schedule-day-3       the same Saturday in the day view with ONLY the three 18:00 lessons, so the day opens at
//                              them (c4adm-schedule-day-3 opened at that day's 09:00 lesson, the day's first, as it should)
//   c5adm-home-today           H5: the admin home (c4adm-home-register's world) scrolled to Today once the page has
//                              settled: at 1024 Today is under the decisions, so this is Today's first screen there
//   c5adm-student-own-rate     P2: the profile (Ngọc, own rate 250.000 ₫), the session rate brought into view
//   c5adm-student-class-fee    P2, P3: the long-named child on the class fee; &to=ended scrolls to the Ended table
//                              ("class fee now" under its amount)
//   c5adm-student-free-place   P2, P3: a free place now, and an ended enrolment at her own rate; &to=ended as above
//   c5adm-class-next-saved     N1: the teacher's class page; the harness presses Next lessons' "Mark attendance" (the
//                              register opens in place) and then "Save the register": the toast "Register saved ·
//                              Sunflowers ..." and the row above reads "Lesson held". &autosave=0 stops after opening
//
// The scroll and the presses are the harness's (as c4tch.ts's autopilot): they only scroll, or press what the page
// itself offers, once it has drawn it; no data of their own.
//
// Registration (screens/index.ts): import { C5ADM_SCREENS } from "./c5adm"; ...C5ADM_SCREENS
import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { Toaster } from "sonner";
import { day, param, params } from "../helpers";
import { C4ADM_SCREENS } from "./c4adm";
import { C1_TCH_DAY_SCREENS } from "./c1tchday";
import type { DbPart, ScreenDef } from "./types";

const ADMIN = "Cô Nguyễn Thị Lan (admin)";

/** Days from today to this week's Saturday (the week runs Monday to Sunday, as the Schedule shows it). */
function toSaturday(): number {
  const dow = new Date(`${day(0)}T12:00:00`).getDay(); // 0 Sunday .. 6 Saturday
  return dow === 0 ? -1 : 6 - dow;
}

/**
 * Scrolls `find()`'s element into view once the page has settled: the element is drawn and its place on the page has
 * not moved for three ticks in a row (the reads above it have answered). Once, and never fights a person's scroll
 * after that.
 */
let scrolled = false;
function scrollWhenSettled(label: string, find: () => HTMLElement | null, block: ScrollLogicalPosition) {
  // C6 (R9-ADMIN Process): &scroll=0 stops the harness's scroll, for a fullPage capture cropped to the part wanted.
  if (scrolled || typeof window === "undefined" || param("scroll") === "0") return;
  scrolled = true;
  const started = Date.now();
  let lastTop: number | null = null;
  let still = 0;
  const timer = window.setInterval(() => {
    if (Date.now() - started > 25_000) {
      window.clearInterval(timer);
      console.error(`[preview:${label}] nothing to scroll to appeared`);
      return;
    }
    const el = find();
    if (!el) return;
    const top = Math.round(el.getBoundingClientRect().top + window.scrollY);
    still = lastTop === top ? still + 1 : 0;
    lastTop = top;
    if (still >= 3) {
      window.clearInterval(timer);
      // C6 (R9-ADMIN Process): the WINDOW is scrolled (scrollIntoView, under the capture tool, pushed the whole shell
      // down under a blank band). The element's own scroll-margin keeps it clear of the sticky top bar.
      const box = el.getBoundingClientRect();
      const margin = parseFloat(window.getComputedStyle(el).scrollMarginTop) || 72;
      const target = block === "center" ? top - Math.max(0, (window.innerHeight - box.height) / 2) : top - margin;
      window.scrollTo({ top: Math.max(0, target), left: 0, behavior: "auto" });
    }
  }, 300);
}

const byText = (root: ParentNode, selector: string, text: RegExp): HTMLElement | null =>
  Array.from(root.querySelectorAll<HTMLElement>(selector)).find((el) => text.test((el.textContent ?? "").trim())) ?? null;

/** The Today section, once its rows (or its empty or failed state) and the decisions above it are drawn. */
const todaySection = (): HTMLElement | null => {
  const section = document.getElementById("today");
  if (!section || section.querySelector(".hec-skeleton")) return null;
  const decisions = byText(document, "h2", /^Needs a decision$/)?.closest("section");
  return decisions && decisions.querySelector(".hec-skeleton") ? null : section;
};

/** The profile's first "Session rate" fact (P2), or with &to=ended the Ended section's heading (P3). */
const rateFact = (): HTMLElement | null => {
  if (param("to") === "ended") {
    const heading = byText(document, "h2, h3", /^Ended$|^Other enrolments$/);
    return heading?.closest("section") ?? null;
  }
  return byText(document, "dt", /^Session rate/)?.parentElement ?? null;
};

function withScroll(base: ScreenDef, label: string, find: () => HTMLElement | null, block: ScrollLogicalPosition): ScreenDef {
  return {
    ...base,
    build: (): DbPart => {
      scrollWhenSettled(label, find, block);
      return base.build();
    },
  };
}

// ---- the day view of three lessons only ------------------------------------------------------------------------

function dayThreeOnly(): DbPart {
  const built = C4ADM_SCREENS["c4adm-schedule-week-3"].build();
  const tables = { ...(built.tables ?? {}) } as Record<string, any[]>;
  const sat = day(toSaturday());
  // That Saturday keeps only the three lessons of one slot (ses-c4-three-*); every other day is as the week shows it.
  tables.sessions = (tables.sessions ?? []).filter((s: any) => s.date !== sat || String(s.id).startsWith("ses-c4-three-"));
  return { ...built, tables };
}

// ---- N1: the class page's Next lessons after a save --------------------------------------------------------------

/** The app's own toasts are sonner's: the preview mounts only the dialog toaster, so mount sonner's, once. */
function mountToaster() {
  if (typeof document === "undefined" || document.getElementById("c5adm-toaster")) return;
  const host = document.createElement("div");
  host.id = "c5adm-toaster";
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
    if (el && el === seen && !(el as HTMLButtonElement).disabled) {
      el.click();
      i += 1;
      seen = null;
    } else {
      seen = el;
    }
  }, 300);
}

const inSheet = (): ParentNode | null => document.querySelector('[role="dialog"]');
/** Next lessons' "Mark attendance" (the finished, unmarked Sunflowers lesson), only while no sheet is open. */
const nextLessonsMark = (): HTMLElement | null => {
  if (inSheet()) return null;
  const list = document.querySelector('ol[aria-label="Next lessons of this class"]');
  return list ? byText(list, "button", /^Mark attendance$/) : null;
};
const saveButton = (): HTMLElement | null => {
  const sheet = inSheet();
  return sheet ? byText(sheet, "button", /^Save the register$|^Try again$/) : null;
};

const REGISTER = C1_TCH_DAY_SCREENS["c1-register"];

const classNextSaved: ScreenDef = {
  ...REGISTER,
  path: "/teacher/classes/cls-c1-sun",
  query: { tab: "calendar" },
  build: (): DbPart => {
    // c1tchday.ts reads its parameters once from the address: an answered save that holds the lesson; no kept marks.
    if (!params.has("save")) params.set("save", "ok");
    mountToaster();
    autopilot("c5adm-class-next-saved", param("autosave") === "0" ? [nextLessonsMark] : [nextLessonsMark, saveButton]);
    return REGISTER.build();
  },
};

export const C5ADM_SCREENS: Record<string, ScreenDef> = {
  "c5adm-schedule-week-2": C4ADM_SCREENS["c4adm-schedule-week-2"],
  "c5adm-schedule-week-3": C4ADM_SCREENS["c4adm-schedule-week-3"],
  "c5adm-schedule-day-3": {
    role: "admin", path: "/schedule", query: { view: "day", date: day(toSaturday()) }, name: ADMIN, build: dayThreeOnly,
  },
  "c5adm-home-today": withScroll(C4ADM_SCREENS["c4adm-home-register"], "c5adm-home-today", todaySection, "start"),
  "c5adm-student-own-rate": withScroll(C4ADM_SCREENS["c4adm-student-own-rate"], "c5adm-student-own-rate", rateFact, "center"),
  "c5adm-student-class-fee": withScroll(C4ADM_SCREENS["c4adm-student-class-fee"], "c5adm-student-class-fee", rateFact, "center"),
  "c5adm-student-free-place": withScroll(C4ADM_SCREENS["c4adm-student-free-place"], "c5adm-student-free-place", rateFact, "center"),
  "c5adm-class-next-saved": classNextSaved,
};
