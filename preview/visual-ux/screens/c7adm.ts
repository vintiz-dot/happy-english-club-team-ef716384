// C7 ADM (Project Aurelia, corrective round 7): R10-ADMIN's states that the captures kept missing, each ON THE FIRST
// SCREEN AT FIRST PAINT, from the URL alone. Made-up names and amounts only (the C1 / C4 / C5 admin worlds).
//
// Why a lift and not a scroll (R10-ADMIN Process): c6adm scrolled the WINDOW once the page had settled; the captures
// came out before the scroll (home-today-1024, student-ended-1280: the page's top) or with the whole shell pushed down
// under a blank band (student-weekly-1280: the capture tool's captureBeyondViewport with a scrolled window). Here
// nothing scrolls: the page is LIFTED (a negative top margin on #root; the window and <main> stay at 0), the way C6 LI's
// `&lift=` does it, so whatever the capture tool does with scrolling, the part is on the first screen. Sticky parts
// resolve as after a real scroll (the shell's top bar and the sidebar stay where they are). When the part is in place
// the page sets <html data-preview-ready>: a capture waits for that attribute.
//
//   c7adm-home-today        the admin home (two of today's lessons over, no register taken) with Today at the top of
//                           the first screen: at 1024 Today comes after the decisions (H5). Capture at 1024 x 768 / 900
//   c7adm-home              the same home from its top, ready once Today and the decisions are drawn: at 1440 Today
//                           sits beside the decisions; the opening sentence's line spacing (H9) at 1024; dark mode
//   c7adm-student-ended     the long-named child's Ended / Other enrolments section at the top (P3, P6): on a phone the
//                           row's From / To and the session rate "280.000 ₫ / this child's own rate; class fee now ..."
//   c7adm-student-weekly    the long-named child's class (Movers Sparks) at the top: "Weekly lessons Tue 17:30–19:00,
//                           Thu 17:30–19:00" beside the session rate (P5, and the en dash)
//   c7adm-schedule-week-2   the Schedule's week (c5adm's week 2), ready once its boxes are drawn: the cue line in the
//                           day row (S12, S13), the hour labels (S11), the balanced teacher names (S14). Needs no lift
//   c7adm-schedule-phone    the same week on a phone, the calendar brought to the top of the first screen
//
// C10 (R13 Process): a part that never settles, or a lifted part not on the first screen, sets <html
// data-preview-error> with the reason (the capture tool draws it into the frame) instead of data-preview-ready.
//
// Do not add C6 LI's &lift= to these screens: both would move #root. &theme=dark works as on every screen; the phone
// frame is /phone.html?w=390&h=844&q=screen%3Dc7adm-student-ended. docs/project-aurelia/status/C7-ADM.md lists the
// URLs and sizes.
//
// Registration (screens/index.ts): import { C7ADM_SCREENS } from "./c7adm"; ...C7ADM_SCREENS
import { params } from "../helpers";
import { C4ADM_SCREENS } from "./c4adm";
import { C5ADM_SCREENS } from "./c5adm";
import type { ScreenDef } from "./types";

const SCREEN = params.get("screen") ?? "";

const byText = (root: ParentNode, selector: string, text: RegExp): HTMLElement | null =>
  Array.from(root.querySelectorAll<HTMLElement>(selector)).find((el) => text.test((el.textContent ?? "").trim())) ?? null;

/** Nothing inside `el` is still a loading skeleton. */
const settled = (el: Element | null): boolean => !!el && !el.querySelector(".hec-skeleton");

/** The home's Today section, once its rows (or its empty or failed state) and the decisions above it are drawn. */
function todaySection(): HTMLElement | null {
  const section = document.getElementById("today");
  if (!settled(section)) return null;
  const decisions = byText(document, "h2", /^Needs a decision$/)?.closest("section") ?? null;
  return decisions && !settled(decisions) ? null : section;
}

/** The profile's Ended (or "Other enrolments") section, its rows drawn. */
function endedSection(): HTMLElement | null {
  const section = byText(document, "h2, h3", /^Ended$|^Other enrolments$/)?.closest("section") ?? null;
  return section && settled(section) && section.querySelector("li, tr td") ? section : null;
}

/** The profile's first class block: its name over the facts, once "Weekly lessons" (or "Lesson length") is drawn. */
function classBlock(): HTMLElement | null {
  const fact = byText(document, "dt", /^Weekly lessons$|^Lesson length$/);
  const block = fact?.closest<HTMLElement>("div.space-y-3") ?? null;
  return block && block.querySelector("h3") ? block : null;
}

/** The Schedule's calendar, once the grid has drawn its lessons. */
function calendarRoot(): HTMLElement | null {
  const root = document.querySelector<HTMLElement>("[data-calendar-root]");
  return root && root.querySelector("[data-event-id]") ? root : null;
}

interface Lift {
  /** The part to bring to the first screen; null until it is drawn and settled. */
  find: () => HTMLElement | null;
  /** Lift it (true) or only wait for it (false: it is on the first screen by itself). */
  lift: boolean;
}

const LIFTS: Record<string, Lift> = {
  "c7adm-home-today": { find: todaySection, lift: true },
  "c7adm-home": { find: todaySection, lift: false },
  "c7adm-student-ended": { find: endedSection, lift: true },
  "c7adm-student-weekly": { find: classBlock, lift: true },
  "c7adm-schedule-week-2": { find: calendarRoot, lift: false },
  "c7adm-schedule-phone": { find: calendarRoot, lift: true },
};

const rootEl = () => document.getElementById("root");

function setLift(px: number) {
  const root = rootEl();
  if (!root) return;
  const n = Math.max(0, Math.round(px));
  root.style.marginTop = n ? `${-n}px` : "";
  root.dataset.previewLift = String(n);
}

/** The bottom of whatever stays fixed or sticky at the top of the screen (the shell's top bar), in px. */
function topClearance(): number {
  const x = Math.round(document.documentElement.clientWidth * 0.6);
  let bottom = 0;
  for (const el of document.elementsFromPoint(x, 2)) {
    for (let n: Element | null = el; n && n !== document.body && n !== document.documentElement; n = n.parentElement) {
      const pos = getComputedStyle(n).position;
      if (pos === "fixed" || pos === "sticky") {
        bottom = Math.max(bottom, n.getBoundingClientRect().bottom);
        break;
      }
    }
  }
  return bottom;
}

/** Puts `el`'s top 16 px under the shell's top bar, with the window and <main> at 0. */
function liftTo(el: HTMLElement) {
  setLift(0);
  window.scrollTo(0, 0);
  const main = document.querySelector<HTMLElement>("main");
  if (main) main.scrollTop = 0;
  setLift(el.getBoundingClientRect().top - topClearance() - 16);
}

/** Sets the screen's failure where the capture tool reads it (and draws it into the frame), and logs it. C10 (R13). */
function fail(reason: string) {
  console.error(`[preview:${SCREEN}] ${reason}`);
  document.documentElement.removeAttribute("data-preview-ready");
  document.documentElement.setAttribute("data-preview-error", reason);
}

/**
 * C10 (R13 Process): the capture tool shoots at ready, so a lifted part is checked on the first screen first (its top
 * under the shell's bar and above the window's bottom); `el` null (a wait without a lift) is not checked.
 */
function finish(el: HTMLElement | null = null) {
  // Anything that measures on scroll or resize measures again, then the capture may be taken.
  window.dispatchEvent(new Event("scroll"));
  if (el) {
    const top = el.getBoundingClientRect().top;
    const bar = topClearance();
    if (top < bar - 1 || top > window.innerHeight - 40) {
      fail(`the part is not on the first screen: its top is at y ${Math.round(top)} (the bar ends at ${Math.round(bar)})`);
      return;
    }
  }
  document.documentElement.setAttribute("data-preview-ready", "");
}

if (typeof window !== "undefined" && typeof document !== "undefined" && LIFTS[SCREEN]) {
  const plan = LIFTS[SCREEN];
  const started = Date.now();
  let lastTop: number | null = null;
  let still = 0;
  const timer = window.setInterval(() => {
    if (Date.now() - started > 20_000) {
      window.clearInterval(timer);
      fail("the part to show never settled in 20 s");
      return;
    }
    const el = plan.find();
    if (!el) return;
    // Settled: drawn, and its place on the page unchanged for three ticks in a row (fonts, late reads, the key).
    const top = Math.round(el.getBoundingClientRect().top + window.scrollY);
    still = lastTop === top ? still + 1 : 0;
    lastTop = top;
    if (still < 3) return;
    window.clearInterval(timer);
    if (!plan.lift) {
      finish();
      return;
    }
    liftTo(el);
    // Once more a moment later: a late layout change (an image, a font) after the first lift.
    window.setTimeout(() => {
      const again = plan.find() ?? el;
      liftTo(again);
      finish(again);
    }, 300);
  }, 150);
}

export const C7ADM_SCREENS: Record<string, ScreenDef> = {
  "c7adm-home-today": C4ADM_SCREENS["c4adm-home-register"],
  "c7adm-home": C4ADM_SCREENS["c4adm-home-register"],
  "c7adm-student-ended": C4ADM_SCREENS["c4adm-student-free-place"],
  "c7adm-student-weekly": C4ADM_SCREENS["c4adm-student-class-fee"],
  "c7adm-schedule-week-2": C5ADM_SCREENS["c5adm-schedule-week-2"],
  "c7adm-schedule-phone": C5ADM_SCREENS["c5adm-schedule-week-2"],
};
