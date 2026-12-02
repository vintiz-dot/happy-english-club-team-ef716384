// C9 ADM (Project Aurelia, corrective round 9): R12-ADMIN's states that the captures missed, each from the URL alone.
// Made-up names and figures only (the C4 admin world).
//
//   c9adm-home-today   the admin home with Today on the first screen at every width (R12-ADMIN Process P-2:
//                      c7adm-home-today at 1280 showed the end of "Needs a decision", the school's figures and Points,
//                      not Today). From 1280 Today sits beside the decisions, so the page is lifted to the top of that
//                      pair ("Needs a decision" and "Today" side by side, the 7-5 split); below 1280 Today follows the
//                      decisions and is lifted to itself. The lift waits until nothing above the pair is still loading,
//                      and is then HELD: for six seconds after <html data-preview-ready> is set, whenever Today's
//                      heading is not on the first screen (something above it changed height after the lift), the lift
//                      is worked out again. The capture tool shoots at the end of its time budget, not at ready.
//
// As c7adm / c8adm: the window never scrolls; the page is LIFTED (a negative top margin on #root). &theme=dark works as
// on every screen; the phone frame is /phone.html?w=390&h=844&q=screen%3Dc9adm-home-today.
// docs/project-aurelia/status/C9-ADM.md lists the URLs and sizes.
//
// Registration (screens/index.ts): import { C9ADM_SCREENS } from "./c9adm"; ...C9ADM_SCREENS
import { params } from "../helpers";
import { C4ADM_SCREENS } from "./c4adm";
import type { ScreenDef } from "./types";

const SCREEN = params.get("screen") ?? "";

/** Nothing inside `el` is still a loading skeleton. */
const settled = (el: Element | null): boolean => !!el && !el.querySelector(".hec-skeleton");

/**
 * The home's Split: the decisions and Today, once both are drawn and (with `above`) nothing above them is still
 * loading: the greeting, its sentence, the lead decision.
 */
function homePair(above = true): { grid: HTMLElement; aside: HTMLElement; today: HTMLElement } | null {
  const today = document.getElementById("today");
  const aside = today?.closest<HTMLElement>("aside") ?? null;
  const grid = aside?.parentElement ?? null;
  if (!today || !aside || !grid || !settled(grid)) return null;
  if (above) for (let n = grid.previousElementSibling; n; n = n.previousElementSibling) if (!settled(n)) return null;
  return { grid, aside, today };
}

/** Where the lift brings the page: the pair's top when Today is beside the decisions, else Today's own top. */
function liftTarget(pair: { grid: HTMLElement; aside: HTMLElement }): HTMLElement {
  const beside = pair.aside.getBoundingClientRect().left > pair.grid.getBoundingClientRect().left + 40;
  return beside ? pair.grid : pair.aside;
}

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

/** True when Today's heading is on the first screen, under the bar. */
function todayInView(today: HTMLElement): boolean {
  const heading = today.querySelector("h2") ?? today;
  const top = heading.getBoundingClientRect().top;
  return top >= topClearance() - 1 && top <= window.innerHeight - 80;
}

if (typeof window !== "undefined" && typeof document !== "undefined" && SCREEN === "c9adm-home-today") {
  const started = Date.now();
  let lastTop: number | null = null;
  let still = 0;
  const timer = window.setInterval(() => {
    if (Date.now() - started > 20_000) {
      window.clearInterval(timer);
      console.error(`[preview:${SCREEN}] the home's decisions and Today never settled`);
      return;
    }
    // Nothing above the pair still loading; after six seconds, whatever is above (the hold below puts Today back if a
    // late read there moves it).
    const pair = homePair(Date.now() - started < 6_000);
    if (!pair) return;
    // Settled: drawn, and its place on the page unchanged for three ticks in a row.
    const top = Math.round(pair.grid.getBoundingClientRect().top + window.scrollY);
    still = lastTop === top ? still + 1 : 0;
    lastTop = top;
    if (still < 3) return;
    window.clearInterval(timer);
    liftTo(liftTarget(pair));
    window.setTimeout(() => {
      const again = homePair(false) ?? pair;
      liftTo(liftTarget(again));
      window.dispatchEvent(new Event("scroll"));
      document.documentElement.setAttribute("data-preview-ready", "");
      // Held: a late change above the pair moves it after the lift; put it back.
      const held = Date.now();
      const hold = window.setInterval(() => {
        if (Date.now() - held > 6_000) {
          window.clearInterval(hold);
          return;
        }
        const now = homePair(false) ?? again;
        if (!todayInView(now.today)) liftTo(liftTarget(now));
      }, 200);
    }, 300);
  }, 150);
}

export const C9ADM_SCREENS: Record<string, ScreenDef> = {
  "c9adm-home-today": C4ADM_SCREENS["c4adm-home-register"],
};
