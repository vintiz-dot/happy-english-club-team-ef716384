// C6 ADM (Project Aurelia, corrective round 6): the states R9-ADMIN asked for, each reachable by URL with no click.
// Built over the C1, C4 and C5 screens' made-up worlds; made-up names and amounts only. docs/project-aurelia/status/
// C6-ADM.md lists what each one should show and at which sizes to capture it.
//
//   c6adm-schedule-week-2     S9, S3b, S10: the week with weekday 17:30 lessons and the weekend's 15:00 (c4adm's week 2).
//                             Capture at 1024 x 768, 1024 x 900, 1280 x 800, 1280 x 900 and 1440 x 900
//   c6adm-schedule-week-3     S3b, S10 at 1024: names in one-lane boxes; Saturday's three lanes a number and one glyph
//   c6adm-schedule-day        S9 in the day view (today, or the next day with lessons), 1280 x 900 and 1024 x 768
//   c6adm-home-today          the admin home (two of today's lessons over, no register taken) brought to Today
//   c6adm-student-weekly      P5: the long-named child's class facts, "Weekly lessons" with the days and times
//   c6adm-student-ended       P3: the same child's Ended table, "class fee now" under the amount
//   c6adm-student-tabs        the profile's tab strip (capture at 390: the shade at its right edge)
//   c6adm-class-tabs          the class page's tab strip (capture at 390)
//
// The scroll (R9-ADMIN Process: home-today-1024 came out blank and two profiles had the shell pushed down, from the
// harness's scrollIntoView under the capture tool): once the page has settled, the harness scrolls the WINDOW with
// window.scrollTo, nothing else. &scroll=0 stops it, for a fullPage capture cropped to the part wanted. Capture a
// scrolled screen with captureBeyondViewport: false.
//
// Registration (screens/index.ts): import { C6ADM_SCREENS } from "./c6adm"; ...C6ADM_SCREENS
import { param } from "../helpers";
import { C1_CLASSES_SCREENS } from "./c1classes";
import { C4ADM_SCREENS } from "./c4adm";
import { C5ADM_SCREENS } from "./c5adm";
import type { DbPart, ScreenDef } from "./types";

type Where = "start" | "center";

/**
 * Scrolls the window so `find()`'s element is at the top (under the sticky top bar, by the element's own
 * scroll-margin) or in the middle, once the page has settled: the element is drawn and its place on the page has not
 * moved for three ticks in a row. Once; never fights a person's scroll; nothing at all with &scroll=0.
 */
let scrolled = false;
function scrollWindowWhenSettled(label: string, find: () => HTMLElement | null, where: Where) {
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
    const box = el.getBoundingClientRect();
    const top = Math.round(box.top + window.scrollY);
    still = lastTop === top ? still + 1 : 0;
    lastTop = top;
    if (still < 3) return;
    window.clearInterval(timer);
    const margin = parseFloat(window.getComputedStyle(el).scrollMarginTop) || 72;
    const target = where === "start" ? top - margin : top - Math.max(0, (window.innerHeight - box.height) / 2);
    window.scrollTo({ top: Math.max(0, target), left: 0, behavior: "auto" });
  }, 300);
}

function withWindowScroll(base: ScreenDef, label: string, find: () => HTMLElement | null, where: Where): ScreenDef {
  return {
    ...base,
    build: (): DbPart => {
      scrollWindowWhenSettled(label, find, where);
      return base.build();
    },
  };
}

const byText = (root: ParentNode, selector: string, text: RegExp): HTMLElement | null =>
  Array.from(root.querySelectorAll<HTMLElement>(selector)).find((el) => text.test((el.textContent ?? "").trim())) ?? null;

/** The home's Today section, once its rows (or its empty or failed state) and the decisions above it are drawn. */
const todaySection = (): HTMLElement | null => {
  const section = document.getElementById("today");
  if (!section || section.querySelector(".hec-skeleton")) return null;
  const decisions = byText(document, "h2", /^Needs a decision$/)?.closest("section");
  return decisions && decisions.querySelector(".hec-skeleton") ? null : section;
};

/** The profile's first class's "Weekly lessons" fact (P5). */
const weeklyFact = (): HTMLElement | null => byText(document, "dt", /^Weekly lessons$|^Lesson length$/)?.parentElement ?? null;

/** The profile's Ended section (P3). */
const endedSection = (): HTMLElement | null =>
  byText(document, "h2, h3", /^Ended$|^Other enrolments$/)?.closest("section") ?? null;

const FREE_PLACE = C4ADM_SCREENS["c4adm-student-free-place"];
const CLASS_FEE = C4ADM_SCREENS["c4adm-student-class-fee"];

export const C6ADM_SCREENS: Record<string, ScreenDef> = {
  "c6adm-schedule-week-2": C5ADM_SCREENS["c5adm-schedule-week-2"],
  "c6adm-schedule-week-3": C5ADM_SCREENS["c5adm-schedule-week-3"],
  "c6adm-schedule-day": C1_CLASSES_SCREENS["c1-schedule-day"],
  "c6adm-home-today": withWindowScroll(C4ADM_SCREENS["c4adm-home-register"], "c6adm-home-today", todaySection, "start"),
  "c6adm-student-weekly": withWindowScroll(CLASS_FEE, "c6adm-student-weekly", weeklyFact, "center"),
  "c6adm-student-ended": withWindowScroll(FREE_PLACE, "c6adm-student-ended", endedSection, "start"),
  "c6adm-student-tabs": CLASS_FEE,
  "c6adm-class-tabs": C1_CLASSES_SCREENS["c1-class"],
};
