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
//                      C10 (R13 Process P-2): the lead's capture tool now shoots at ready, so ready is set only once
//                      Today's heading and its first row are on the first screen; a lift that cannot put them there
//                      sets <html data-preview-error> with the reason (drawn into the frame), as does a 20 s timeout.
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

/**
 * Why Today is not on the first screen (its heading or its first lesson row under the bar or past the window's
 * bottom), or null when it is. C10 (R13 Process P-2).
 */
function notOnFirstScreen(today: HTMLElement): string | null {
  const bar = topClearance();
  const heading = today.querySelector("h2") ?? today;
  const h = heading.getBoundingClientRect();
  if (h.top < bar - 1 || h.bottom > window.innerHeight) return `its heading is at y ${Math.round(h.top)} (the bar ends at ${Math.round(bar)})`;
  const row = today.querySelector("li, [role='alert'], [role='status']");
  if (row) {
    const r = row.getBoundingClientRect();
    if (r.top < bar - 1 || r.bottom > window.innerHeight) return `its first row is at y ${Math.round(r.top)}-${Math.round(r.bottom)} of ${window.innerHeight}`;
  }
  return null;
}

/** Sets the screen's failure where the capture tool reads it (and draws it into the frame), and logs it. */
function fail(reason: string) {
  console.error(`[preview:${SCREEN}] ${reason}`);
  document.documentElement.removeAttribute("data-preview-ready");
  document.documentElement.setAttribute("data-preview-error", reason);
}

/** Held for six seconds after ready: a late change above the pair moves it after the lift; put it back. */
function hold(pair: { grid: HTMLElement; aside: HTMLElement; today: HTMLElement }) {
  const held = Date.now();
  const timer = window.setInterval(() => {
    if (Date.now() - held > 6_000) {
      window.clearInterval(timer);
      return;
    }
    const now = homePair(false) ?? pair;
    if (!todayInView(now.today)) liftTo(liftTarget(now));
  }, 200);
}

if (typeof window !== "undefined" && typeof document !== "undefined" && SCREEN === "c9adm-home-today") {
  const started = Date.now();
  let lastTop: number | null = null;
  let still = 0;
  const timer = window.setInterval(() => {
    if (Date.now() - started > 20_000) {
      window.clearInterval(timer);
      fail("the home's decisions and Today never settled in 20 s");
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
      // C10 (R13 Process P-2): ready only once Today's heading and its first row ARE on the first screen (the capture
      // tool shoots at ready); a lift that cannot put them there is an error drawn into the frame, never a frame that
      // looks like a result. Tried for two seconds, the lift worked out again each time.
      const confirmStart = Date.now();
      const confirm = window.setInterval(() => {
        const now = homePair(false) ?? again;
        const why = notOnFirstScreen(now.today);
        if (why === null) {
          window.clearInterval(confirm);
          document.documentElement.setAttribute("data-preview-ready", "");
          hold(now);
          return;
        }
        if (Date.now() - confirmStart > 2_000) {
          window.clearInterval(confirm);
          fail(`Today is not on the first screen: ${why} (lift ${rootEl()?.dataset.previewLift ?? "0"} px)`);
          return;
        }
        liftTo(liftTarget(now));
      }, 200);
    }, 300);
  }, 150);
}

export const C9ADM_SCREENS: Record<string, ScreenDef> = {
  "c9adm-home-today": C4ADM_SCREENS["c4adm-home-register"],
};
