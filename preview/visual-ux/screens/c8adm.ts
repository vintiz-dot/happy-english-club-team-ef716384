// C8 ADM (Project Aurelia, corrective round 8): R11-ADMIN's states, each from the URL alone. Made-up names, points and
// entries only (the C1 / C4 / C5 admin worlds).
//
// As c7adm: nothing scrolls the WINDOW. A part is brought to the first screen by LIFTING the page (a negative top margin
// on #root; the window and <main> stay at 0), and <html data-preview-ready> is set once it is in place. What these
// screens add: a part's OWN scroll box may be scrolled (a table's box, to show its head pinned over its rows), and one
// screen presses the button a person would press first (the raw log's Load).
// C9 (R12-ADMIN P-1): the two Schedule "-scrolled" screens lift by the distance a real window scroll goes and make
// window.scrollY answer it, so the grid (which measures its box from the document's top) sizes the box as after a real
// scroll; they set <html data-preview-error> instead of data-preview-ready if the box was re-fitted anyway.
// C10 (R13 Process, the capture tool now shoots at ready and draws data-preview-error into the frame): the box must be
// under the bar whatever stopped the scroll (P-6), the three Schedule screens check that every class number drawn in
// view is named by the key on screen (S19), and a part that never settles is an error, not only a console line.
//
//   c8adm-schedule-week            the Schedule's week (c5adm's week 2) on the first screen, no lift: at 1024 x 768,
//                                  1280 x 720 and 1280 x 800 the grid's box is now the window's height under the bar
//                                  (S15); the first screen shows the day row and the box's first hours
//   c8adm-schedule-week-scrolled   the same week as one page scroll leaves it: the grid's box lifted to just under the
//                                  shell's bar, so the whole box is on screen (nine hours and more at 1024 x 768;
//                                  1280 x 720; 1366 x 650). C9 (R12-ADMIN P-1): a real scroll as the grid measures it
//                                  (realScroll below), so the box keeps production's height after the lift
//   c8adm-schedule-phone-scrolled  the same on a phone (390 x 844 frame): the box under the phone's header
//   c8adm-points                   the long-named child's "Points and rankings", lifted: the month's figures, one per
//                                  kind, and the running total (P8)
//   c8adm-points-loading           the same, the points never answered: the skeleton (no spinner)
//   c8adm-points-failed            the same, the points read fails: "The points could not be loaded" and Try again,
//                                  never "0 points"
//   c8adm-points-empty             the same, no points this month: "No points in <month>"
//   c8adm-audit-log                Data tools > Raw log at 1280, Load pressed: 30 made-up entries in the log's own
//                                  600 px box, the box scrolled 160 px, so its head is seen pinned at the box's top
//                                  over the rows (the lead's N11 fix), not 61 px down
//   c8adm-family-add-child         the family page's "Add a child" list at 1280 (17 made-up children who can be added),
//                                  its 28rem box scrolled 160 px: the head pinned at the box's top
//
// The student's ledger (StudentLedger, the third box R11 names) is the student portal's dialog: not here.
// &theme=dark works as on every screen; the phone frame is /phone.html?w=390&h=844&q=screen%3D<id>.
// docs/project-aurelia/status/C8-ADM.md lists the URLs and sizes.
//
// Added in C10 (R13-ADMIN Major S19; kept in this file, whose plans it shares, so it needs no new registration):
//   c8adm-schedule-phone-crowded   the week as c8adm-schedule-phone-scrolled, with two more classes beside Sunday's
//                                  15:00 Kindy Sunbeams, so the week has more numbered classes than the phone's key
//                                  lists whole (KEY_PHONE_ALL): the key names the classes numbered on the days in view,
//                                  and says so ("Numbered boxes on the days in view:"); its check fails otherwise
//
// Added in C11 (R14-ADMIN Minors S21 and S23; here for the same reason):
//   c8adm-schedule-cancelled-first the week as c8adm-schedule-week, with today's lessons that run taken out, so today's
//                                  first lesson is the cancelled 17:30 one: the "↓" pill (390 x 844, 1024 x 768) draws
//                                  its time struck through with the cancelled glyph, and its name contains what it
//                                  shows; its check fails otherwise
//   (every Schedule screen)        the key's numbers run 1, 2, 3 with no gap when it lists the whole period (S23)
//   c8adm-points-outside           c8adm-points with one more row filed under this month but dated the last day of the
//                                  month before (P14): the line never runs backwards, and the quiet line under the
//                                  chart says the entry is in the total; its check fails without that line
//   c8adm-teacher-audit            the teacher profile's Audit tab, lifted to its rows (D4; R14's 390 frame ended at the
//                                  tab strip): "Changed by" names the account; its check fails on an id's fragment
// The capture pins the page's clock (Wed 2 Dec 2026, 15:00 Hanoi, c14-shoot.mjs SHOT_NOW); every date here is read from
// `Date` (helpers.ts day / hanoiToday / hanoiMonth), so the screens follow it and agree with the suites' Wednesday.
//
// Registration (screens/index.ts): import { C8ADM_SCREENS } from "./c8adm"; ...C8ADM_SCREENS
import { CLASSES } from "../adminFixtures";
import { day, hanoiMonth, hanoiPrevMonth, hanoiToday, params } from "../helpers";
import { ADMIN_SCREENS } from "./admin";
import { C1_PROFILE_SCREENS } from "./c1profiles";
import { C4ADM_SCREENS } from "./c4adm";
import { C5ADM_SCREENS } from "./c5adm";
import { LONG } from "./adminWorld";
import type { DbPart, ScreenDef } from "./types";

const SCREEN = params.get("screen") ?? "";

const byText = (root: ParentNode, selector: string, text: RegExp): HTMLElement | null =>
  Array.from(root.querySelectorAll<HTMLElement>(selector)).find((el) => text.test((el.textContent ?? "").trim())) ?? null;

/** Nothing inside `el` is still a loading skeleton. */
const settled = (el: Element | null): boolean => !!el && !el.querySelector(".hec-skeleton");

/** The nearest ancestor of `el` that scrolls vertically (its own box), or null. */
function scrollBoxOf(el: Element | null): HTMLElement | null {
  for (let n = el?.parentElement ?? null; n && n !== document.body; n = n.parentElement) {
    const oy = getComputedStyle(n).overflowY;
    if ((oy === "auto" || oy === "scroll") && n.scrollHeight > n.clientHeight + 1) return n;
  }
  return null;
}

// ---- the parts ---------------------------------------------------------------------------------------------------

/** The Schedule's grid box, once the grid has drawn its lessons and the box has been sized (data-box-mode). */
function gridBox(): HTMLElement | null {
  const root = document.querySelector<HTMLElement>("[data-calendar-root]");
  if (!root || !root.querySelector("[data-event-id]")) return null;
  return root.querySelector<HTMLElement>("[data-grid-box][data-box-mode]");
}

/** The profile's "Points and rankings" section. */
const pointsSection = (): HTMLElement | null => byText(document, "h2", /^Points and rankings$/)?.closest("section") ?? null;

/** The section once its figures, its empty state or its failed state are drawn and nothing in it is loading. */
function pointsDrawn(): HTMLElement | null {
  const section = pointsSection();
  if (!section || !settled(section)) return null;
  return section.querySelector("dl, [role='alert'], h4") ? section : null;
}

/** The section while the points are loading: their skeleton is there, and nothing else in the section still loads. */
function pointsLoading(): HTMLElement | null {
  const section = pointsSection();
  const status = section ? byText(section, "[role='status']", /^Loading points/) : null;
  if (!section || !status) return null;
  const others = Array.from(section.querySelectorAll(".hec-skeleton")).filter((el) => !status.contains(el));
  return others.length === 0 ? section : null;
}

/** The teacher profile's audit log, its rows (a table from sm, a list on a phone) drawn and their names read. */
function auditSection(): HTMLElement | null {
  const section = byText(document, "h2, h3", /^Audit log$/)?.closest("section") ?? null;
  if (!section || !settled(section) || !section.querySelector("tbody tr, li")) return null;
  // The accounts' names arrive in a second read ("…" in their cells until then).
  return (section.textContent ?? "").includes("…") ? null : section;
}

/** The raw log's table box, its rows drawn (Load pressed once). */
function auditLogBox(): HTMLElement | null {
  const table = byText(document, "table", /Recent system activity/);
  if (table && table.querySelector("tbody tr")) return scrollBoxOf(table);
  const load = byText(document, "button", /^Load$/);
  if (load && !(load as HTMLButtonElement).disabled && !load.dataset.previewPressed) {
    load.dataset.previewPressed = "1";
    load.click();
  }
  return null;
}

/** The family page's "Add a child" table box, its rows drawn. */
function addChildBox(): HTMLElement | null {
  const table = byText(document, "table", /^Children who can be added to this family/);
  return table && table.querySelector("tbody tr") ? scrollBoxOf(table) : null;
}

interface Plan {
  /** The part to bring to the first screen; null until it is drawn and settled. */
  find: () => HTMLElement | null;
  /** Lift it (a gap in px under the shell's bar), or only wait for it (null: on the first screen by itself). */
  lift: number | null;
  /** Scroll the part's own box by this much once it is in place (a table head pinned over its rows). */
  boxScroll?: number;
  /**
   * C9 (R12-ADMIN Process P-1): the page as a real scroll of the window leaves it, for the Schedule's window-sized box.
   * The lift alone moved the box's getBoundingClientRect().top while window.scrollY stayed 0, so the grid's next fit
   * (it measures the box's top from the document's top, rect.top + scrollY) saw a box 84 px from the top with room for
   * four hours and took the first-screen branch: the capture showed a 547 px box where production keeps 691. Here the
   * lift is the distance a real scroll would go (the box's top under the shell's bar, never past the page's end), and
   * window.scrollY / pageYOffset answer that distance while it holds, so every fit measures exactly what it measures
   * after a real scroll. Before <html data-preview-ready> the box's mode and height are checked unchanged by the lift.
   */
  realScroll?: boolean;
  /**
   * C10 (R13 Process): the screen's own check of the state it claims, once the part is in place: the reason it is not
   * what the screen says, or null. A reason is set as <html data-preview-error> (the capture tool draws it into the
   * frame) instead of data-preview-ready.
   */
  check?: (el: HTMLElement) => string | null;
}

/**
 * C10 (R13-ADMIN Major S19): every class number drawn in the grid's view is named by the key ON SCREEN, its entry whole
 * inside the window and the box's width (on a phone the key was one sideways-scrolling line that showed its first entry
 * only). The view is the box under its sticky header, right of the hour gutter, inside the window.
 */
function keyUncovered(box: HTMLElement): string | null {
  const boxRect = box.getBoundingClientRect();
  const headerBottom = box.querySelector<HTMLElement>("[data-grid-header]")?.getBoundingClientRect().bottom ?? boxRect.top;
  const gutterRight = box.querySelector<HTMLElement>("[data-day-grid]")?.firstElementChild?.getBoundingClientRect().right ?? boxRect.left;
  const right = Math.min(boxRect.right, window.innerWidth);
  const view = { left: Math.max(boxRect.left, gutterRight), right, top: Math.max(headerBottom, 0), bottom: Math.min(boxRect.bottom, window.innerHeight) };
  const drawn = new Set<string>();
  box.querySelectorAll<HTMLElement>("[data-event-id] [data-class-marker]").forEach((marker) => {
    const r = marker.getBoundingClientRect();
    if (r.width > 0 && r.right > view.left && r.left < view.right && r.bottom > view.top && r.top < view.bottom) {
      drawn.add((marker.textContent ?? "").trim());
    }
  });
  if (drawn.size === 0) return null;
  const key = box.querySelector<HTMLElement>("[data-grid-key]");
  if (!key) return `the numbers ${[...drawn].join(", ")} are drawn in view and there is no key`;
  const entries = new Map<string, HTMLElement>();
  key.querySelectorAll<HTMLElement>("li").forEach((li) => {
    entries.set((li.querySelector("[data-class-marker]")?.textContent ?? "").trim(), li);
  });
  // C11 (R14-ADMIN Minor S23): a key that lists the whole period numbers its classes 1, 2, 3 with no gap ("1 ... 3"
  // sent a reader looking for a 2 drawn nowhere). A phone's key of the days in view may skip, and says it is filtered.
  if (!key.hasAttribute("data-key-filtered")) {
    const listed = [...entries.keys()].map(Number);
    const gap = listed.some((n, i) => n !== i + 1);
    if (gap) return `the key's numbers read ${listed.join(", ")}: a number is skipped`;
  }
  for (const n of [...drawn].sort()) {
    const li = entries.get(n);
    if (!li) return `the number ${n} is drawn in view and the key does not name it`;
    const r = li.getBoundingClientRect();
    const name = li.lastElementChild as HTMLElement | null;
    // Under the shell's bar is not on screen either.
    if (r.left < boxRect.left - 0.5 || r.right > right + 0.5 || r.top < stickyTop() - 0.5 || r.bottom > window.innerHeight + 0.5) {
      return `the key's entry ${n} is not wholly on screen (x ${Math.round(r.left)}-${Math.round(r.right)}, y ${Math.round(r.top)}-${Math.round(r.bottom)})`;
    }
    if (name && name.scrollWidth > name.clientWidth + 1) return `the key's entry ${n} runs past its line`;
  }
  return null;
}

/**
 * C11 (R14-ADMIN Minor S21): today's first lesson is cancelled and nothing at its time runs: the "↓" pill is drawn as
 * cancelled (its time struck through, the cancelled glyph), and its name contains what it shows (WCAG 2.5.3).
 */
function cancelledCue(box: HTMLElement): string | null {
  const uncovered = keyUncovered(box);
  if (uncovered) return uncovered;
  const cue = box.querySelector<HTMLElement>("[data-below-cue]");
  if (!cue) return "no ↓ cue is drawn: today's first lesson should be below the window at this size (390 x 844, 1024 x 768)";
  const shown = (cue.textContent ?? "").replace(/\s+/g, " ").trim();
  if (!cue.hasAttribute("data-cue-cancelled")) return `the ↓ cue ("${shown}") does not say its lesson is cancelled`;
  if (!cue.querySelector(".line-through")) return `the ↓ cue's time ("${shown}") is not struck through`;
  const name = cue.getAttribute("aria-label") ?? "";
  if (!name.includes(shown)) return `the ↓ cue's name does not contain what it shows ("${shown}" in "${name}")`;
  return /\(cancelled\)/.test(name) ? null : `the ↓ cue's name does not say the lesson is cancelled ("${name}")`;
}

/** C11 (R14-ADMIN Minor P14): the row dated outside the month is said under the chart. */
function outsideNoted(section: HTMLElement): string | null {
  return /dated outside .* is in the total/.test(section.textContent ?? "")
    ? null
    : "no line under the chart says an entry is dated outside the month (the fixture files one under this month)";
}

/** C11 (R14-ADMIN Minor D4): the audit log names who changed the profile, never a fragment of an id. */
function actorNamed(section: HTMLElement): string | null {
  const text = section.textContent ?? "";
  if (/user-pre|user-preview/.test(text)) return "the audit log shows an account's id, not its name";
  return /Changed by/.test(text) ? null : "the audit log does not say who changed the profile";
}

/** The crowded week's check: the key covers the view, and it is the key of the days in view (C10, S19). */
function crowdedKey(box: HTMLElement): string | null {
  const uncovered = keyUncovered(box);
  if (uncovered) return uncovered;
  return box.querySelector("[data-grid-key][data-key-filtered]")
    ? null
    : "the key is not limited to the days in view (the week should have more numbered classes than the phone lists whole)";
}

const PLANS: Record<string, Plan> = {
  "c8adm-schedule-week": { find: gridBox, lift: null, check: keyUncovered },
  "c8adm-schedule-week-scrolled": { find: gridBox, lift: 0, realScroll: true, check: keyUncovered },
  "c8adm-schedule-phone-scrolled": { find: gridBox, lift: 0, realScroll: true, check: keyUncovered },
  "c8adm-schedule-phone-crowded": { find: gridBox, lift: 0, realScroll: true, check: crowdedKey },
  "c8adm-schedule-cancelled-first": { find: gridBox, lift: null, check: cancelledCue },
  "c8adm-points": { find: pointsDrawn, lift: 16 },
  "c8adm-points-loading": { find: pointsLoading, lift: 16 },
  "c8adm-points-failed": { find: pointsDrawn, lift: 16 },
  "c8adm-points-empty": { find: pointsDrawn, lift: 16 },
  "c8adm-points-outside": { find: pointsDrawn, lift: 16, check: outsideNoted },
  "c8adm-teacher-audit": { find: auditSection, lift: 16, check: actorNamed },
  "c8adm-audit-log": { find: auditLogBox, lift: 16, boxScroll: 160 },
  "c8adm-family-add-child": { find: addChildBox, lift: 16, boxScroll: 160 },
};

// ---- the lift (as c7adm) -------------------------------------------------------------------------------------------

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

/** Puts `el`'s top `gap` px under the shell's top bar, with the window and <main> at 0. */
function liftTo(el: HTMLElement, gap: number) {
  setLift(0);
  window.scrollTo(0, 0);
  const main = document.querySelector<HTMLElement>("main");
  if (main) main.scrollTop = 0;
  setLift(el.getBoundingClientRect().top - topClearance() - gap);
}

// ---- a real window scroll, as the grid measures it (C9, R12-ADMIN Process P-1) -----------------------------------

/** What window.scrollY and window.pageYOffset answer while a realScroll plan's lift holds (px). */
let emulatedScroll = 0;
let scrollEmulated = false;

function emulateWindowScroll() {
  if (scrollEmulated) return;
  scrollEmulated = true;
  for (const key of ["scrollY", "pageYOffset"] as const) {
    Object.defineProperty(window, key, { configurable: true, get: () => emulatedScroll });
  }
}

/** The shell's sticky bar as the grid reads it (Layout's --hec-sticky-top), else the bar found at the top. */
function stickyTop(): number {
  const set = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--hec-sticky-top"));
  return Number.isFinite(set) ? set : topClearance();
}

/**
 * Lifts the page by the distance a real scroll of the window goes to put `el`'s top under the shell's bar (never past
 * the page's end, where the browser would stop), with window.scrollY answering that distance. Returns it.
 */
function scrollLikeTo(el: HTMLElement): number {
  emulateWindowScroll();
  setLift(0);
  emulatedScroll = 0;
  window.scrollTo(0, 0);
  const main = document.querySelector<HTMLElement>("main");
  if (main) main.scrollTop = 0;
  const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  const distance = Math.max(0, Math.min(Math.round(el.getBoundingClientRect().top - stickyTop()), maxScroll));
  emulatedScroll = distance;
  setLift(distance);
  return distance;
}

/**
 * Why the capture would not be what a real scroll shows (the box re-fitted, not under the bar, or running past the
 * window's bottom), or null. C10 (R13-ADMIN Process P-6): the top is checked whatever stopped the scroll. C9 skipped it
 * when the page's end capped the lift, so a frame whose box could not reach the bar still looked like a result; now
 * that case says so (it would be the real page's end, the box's last pixels out of reach of any scroll).
 */
function unfaithful(el: HTMLElement, before: { mode: string; height: string }, distance: number): string | null {
  if ((el.dataset.boxMode ?? "") !== before.mode) return `the box's mode went from ${before.mode} to ${el.dataset.boxMode}`;
  if (el.style.maxHeight !== before.height) return `the box's height went from ${before.height} to ${el.style.maxHeight}`;
  const maxScroll = Math.max(0, document.documentElement.scrollHeight + distance - window.innerHeight);
  const rect = el.getBoundingClientRect();
  const bar = stickyTop();
  if (Math.abs(rect.top - bar) > 1) {
    return distance >= maxScroll
      ? `the page ends before the box reaches the bar: the scroll stops at ${distance} px of ${maxScroll}, the box's top at ${Math.round(rect.top)} (the bar ends at ${bar})`
      : `the box's top is at ${Math.round(rect.top)}, not under the bar (${bar}); lifted ${distance} px of ${maxScroll}`;
  }
  if (before.mode === "window" && rect.bottom > window.innerHeight + 0.5) {
    return `the box runs past the window's bottom (${Math.round(rect.bottom)} of ${window.innerHeight})`;
  }
  return null;
}

/** Sets the screen's failure where the capture tool reads it (and draws it into the frame), and logs it. */
function fail(reason: string) {
  console.error(`[preview:${SCREEN}] ${reason}`);
  document.documentElement.removeAttribute("data-preview-ready");
  document.documentElement.setAttribute("data-preview-error", reason);
}

function finish(plan: Plan, el: HTMLElement | null) {
  if (el && plan.boxScroll) el.scrollTop = plan.boxScroll;
  // Anything that measures on scroll or resize measures again, then the capture may be taken.
  window.dispatchEvent(new Event("scroll"));
  if (!el || !plan.check) {
    document.documentElement.setAttribute("data-preview-ready", "");
    return;
  }
  // C10: the screen's own check, once what the scroll measured has been drawn.
  const check = plan.check;
  window.setTimeout(() => {
    const wrong = check(el);
    if (wrong) fail(wrong);
    else document.documentElement.setAttribute("data-preview-ready", "");
  }, 300);
}

if (typeof window !== "undefined" && typeof document !== "undefined" && PLANS[SCREEN]) {
  const plan = PLANS[SCREEN];
  const started = Date.now();
  let lastTop: number | null = null;
  let still = 0;
  const timer = window.setInterval(() => {
    if (Date.now() - started > 20_000) {
      window.clearInterval(timer);
      // C10 (R13 Process): said where the capture tool reads it, not only in the console.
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
    if (plan.lift === null) {
      finish(plan, el);
      return;
    }
    if (plan.realScroll) {
      // The box as production sized it on the first screen; a real scroll changes neither its mode nor its height.
      const before = { mode: el.dataset.boxMode ?? "", height: el.style.maxHeight };
      scrollLikeTo(el);
      window.dispatchEvent(new Event("scroll"));
      window.setTimeout(() => {
        const again = plan.find() ?? el;
        const distance = scrollLikeTo(again);
        window.dispatchEvent(new Event("scroll"));
        const wrong = unfaithful(again, before, distance);
        if (wrong) {
          fail(`not what a real scroll shows: ${wrong}`);
          return;
        }
        finish(plan, again);
      }, 300);
      return;
    }
    const gap = plan.lift;
    liftTo(el, gap);
    // Once more a moment later: a late layout change (an image, a font) after the first lift.
    window.setTimeout(() => {
      const again = plan.find() ?? el;
      liftTo(again, gap);
      finish(plan, again);
    }, 300);
  }, 150);
}

// ---- the worlds ----------------------------------------------------------------------------------------------------

/** The long-named child's profile world (a free place in Movers Sparks now, and an ended enrolment). */
const PROFILE = C4ADM_SCREENS["c4adm-student-free-place"];

/**
 * Made-up points for the long-named child in Movers Sparks this month (Hanoi's, the month the block opens on): every
 * kind, a penalty among them, spread over the month's first half whatever today is, so the chart has steps to draw.
 */
function longChildPoints(): any[] {
  const month = hanoiMonth();
  // C9 (R12-ADMIN P-4): never a day still to come. The rows were dated up to the 15th whatever today was, so early in
  // a month the chart drew days that had not happened; before the 15th the days are spread over the month so far.
  const today = Number(hanoiToday().slice(8, 10));
  const at = (dayOfMonth: number) => {
    const d = today >= 15 ? dayOfMonth : Math.max(1, Math.min(today, Math.round((dayOfMonth * today) / 15)));
    return `${month}-${String(d).padStart(2, "0")}`;
  };
  const rows: Array<[number, string, number, string | null]> = [
    [1, "homework", 10, null],
    [4, "participation", 5, "Answered in full sentences"],
    [4, "participation", 7, "Led the pair work"],
    [8, "bonus", 3, "Helped a classmate"],
    [12, "penalty", -2, "Late back from the break"],
    [15, "homework", 8, null],
  ];
  return rows.map(([d, type, points, notes], i) => ({
    id: `pt-c8-${i}`, student_id: LONG.id, class_id: CLASSES.movers.id, points, type, date: at(d), month, notes,
    homework_id: null, homework_title: type === "homework" ? "Unit 5 reading log" : null, session_id: null,
    created_at: `${at(d)}T10:00:00Z`, created_by: "user-teacher-ha",
  }));
}

/**
 * C11 (R14-ADMIN Minor P14): the month's points with one more row filed under this month (`month`) but dated the last
 * day of the month before, as an award written beside a UTC date could be. Production's writers set `month` from the
 * row's date; the chart must still never run backwards for such a row.
 */
function pointsWithOutside(): any[] {
  const prev = hanoiPrevMonth();
  const [y, m] = prev.split("-").map(Number);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const date = `${prev}-${String(lastDay).padStart(2, "0")}`;
  return [
    {
      id: "pt-c11-outside", student_id: LONG.id, class_id: CLASSES.movers.id, points: 6, type: "participation", date,
      month: hanoiMonth(), notes: "Made up: dated in the month before", homework_id: null, homework_title: null, session_id: null,
      created_at: `${date}T17:30:00Z`, created_by: "user-teacher-ha",
    },
    ...longChildPoints(),
  ];
}

/** The profile world with this block's points: `rows` for the long-named child, the others' rows kept. */
function withPoints(rows: any[], extra: Partial<DbPart> = {}): DbPart {
  const built = PROFILE.build();
  const tables = { ...(built.tables ?? {}) } as Record<string, any[]>;
  tables.point_transactions = [...(tables.point_transactions ?? []).filter((r: any) => r.student_id !== LONG.id), ...rows];
  return { ...built, ...extra, tables, pause: [...(built.pause ?? []), ...(extra.pause ?? [])], fail: [...(built.fail ?? []), ...(extra.fail ?? [])] };
}

/** Days from today to this week's Sunday (the Schedule's week runs Monday to Sunday). */
function toSunday(): number {
  const dow = new Date(`${day(0)}T12:00:00`).getDay(); // 0 Sunday .. 6 Saturday
  return dow === 0 ? 0 : 7 - dow;
}

/** A lesson shaped like the world's own lessons of that class (as c4adm's lessonLike), at the given day and times. */
function lessonOf(tables: Record<string, any[]>, id: string, classId: string, d: number, start: string, end: string): any {
  const sessions = tables.sessions ?? [];
  const template = sessions.find((s: any) => s.class_id === classId) ?? sessions[0];
  const cls = (tables.classes ?? []).find((c: any) => c.id === classId);
  const name = cls?.name ?? template?.class?.name ?? "A class";
  return {
    ...template,
    id,
    class_id: classId,
    date: day(d),
    start_time: `${start}:00`,
    end_time: `${end}:00`,
    status: "Scheduled",
    notes: null,
    rate_override_vnd: null,
    canceled_at: null,
    canceled_by: null,
    canceled_reason: null,
    attendance: [],
    classes: { ...(template?.classes ?? {}), id: classId, name },
    class: { name },
  };
}

/**
 * C10 (R13-ADMIN Major S19): the Schedule's week with Flyers Comets and Movers Sparks beside Sunday's 15:00 Kindy
 * Sunbeams, three to a slot, so on a phone the week has five numbered classes, more than the key lists whole.
 */
function crowdedWeek(): DbPart {
  const base = C5ADM_SCREENS["c5adm-schedule-week-2"].build();
  const tables = { ...(base.tables ?? {}) } as Record<string, any[]>;
  const sunday = toSunday();
  tables.sessions = [
    ...(tables.sessions ?? []),
    lessonOf(tables, "ses-c10-sun-flyers", CLASSES.flyers.id, sunday, "15:00", "16:00"),
    lessonOf(tables, "ses-c10-sun-movers", CLASSES.movers.id, sunday, "15:00", "16:00"),
  ];
  return { ...base, tables };
}

/**
 * C11 (R14-ADMIN Minor S21): the Schedule's week (c5adm's week 2) with today's lessons that run taken out, so today's
 * first lesson is the long class's cancelled 17:30 one (c1classes' cancelledToday), alone at its time. Whatever today
 * is: the lessons are dated from `Date`, as the grid reads today.
 */
function cancelledFirst(): DbPart {
  const base = C5ADM_SCREENS["c5adm-schedule-week-2"].build();
  const tables = { ...(base.tables ?? {}) } as Record<string, any[]>;
  const today = day(0);
  tables.sessions = (tables.sessions ?? []).filter((s: any) => s.date !== today || s.status === "Canceled");
  return { ...base, tables };
}

/** 30 made-up raw log entries, newest first. */
function auditLogs(): any[] {
  const actions = ["update", "insert", "update", "delete"];
  const entities = ["enrollment", "student", "session", "payment", "class"];
  return Array.from({ length: 30 }, (_, i) => ({
    id: `al-c8-${i}`,
    action: actions[i % actions.length],
    entity: entities[i % entities.length],
    entity_id: `0000c8a${String(i).padStart(2, "0")}-made-up`,
    occurred_at: new Date(Date.now() - i * 47 * 60_000).toISOString(),
    diff: { note: "Made-up entry for the preview", n: i },
  }));
}

/** The family of three's world, with 14 more made-up children who can be added (17 in the list in all). */
function familyWithCandidates(): DbPart {
  const built = C1_PROFILE_SCREENS["c1-family-three"].build();
  const tables = { ...(built.tables ?? {}) } as Record<string, any[]>;
  const students = [...(tables.students ?? [])];
  const template = students.find((s: any) => s.id === LONG.id) ?? students[0];
  const given = ["An", "Bình", "Chi", "Dũng", "Giang", "Hà", "Khánh", "Lan", "Mai", "Nam", "Phúc", "Quỳnh", "Sơn", "Trang"];
  given.forEach((name, i) => {
    students.push({
      ...template,
      id: `stu-c8-${i}`,
      full_name: `Phạm Ngọc ${name}`,
      email: null,
      family_id: null,
      families: null,
      family: null,
      is_active: true,
      deactivated_at: null,
      linked_user_id: null,
      enrollments: [],
    });
  });
  tables.students = students;
  return { ...built, tables };
}

export const C8ADM_SCREENS: Record<string, ScreenDef> = {
  "c8adm-schedule-week": C5ADM_SCREENS["c5adm-schedule-week-2"],
  "c8adm-schedule-week-scrolled": C5ADM_SCREENS["c5adm-schedule-week-2"],
  "c8adm-schedule-phone-scrolled": C5ADM_SCREENS["c5adm-schedule-week-2"],
  "c8adm-schedule-phone-crowded": { ...C5ADM_SCREENS["c5adm-schedule-week-2"], build: crowdedWeek },
  "c8adm-schedule-cancelled-first": { ...C5ADM_SCREENS["c5adm-schedule-week-2"], build: cancelledFirst },
  "c8adm-points": { ...PROFILE, build: () => withPoints(longChildPoints()) },
  "c8adm-points-loading": { ...PROFILE, build: () => withPoints(longChildPoints(), { pause: ["point_transactions"] }) },
  "c8adm-points-failed": { ...PROFILE, build: () => withPoints(longChildPoints(), { fail: ["point_transactions"] }) },
  "c8adm-points-empty": { ...PROFILE, build: () => withPoints([]) },
  "c8adm-points-outside": { ...PROFILE, build: () => withPoints(pointsWithOutside()) },
  "c8adm-teacher-audit": { ...ADMIN_SCREENS["admin-teacher"], query: { tab: "audit" } },
  "c8adm-audit-log": {
    role: "admin",
    path: "/admin",
    query: { tab: "data", sub: "logs" },
    name: PROFILE.name,
    build: () => {
      const built = C1_PROFILE_SCREENS["c1-student-long"].build();
      return {
        ...built,
        functions: { ...(built.functions ?? {}), "admin-activity-logs": () => ({ data: { logs: auditLogs() }, error: null }) },
      };
    },
  },
  "c8adm-family-add-child": { ...C1_PROFILE_SCREENS["c1-family-three"], build: familyWithCandidates },
};
