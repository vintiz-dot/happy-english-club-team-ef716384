// C8 ADM (Project Aurelia, corrective round 8): R11-ADMIN's states, each from the URL alone. Made-up names, points and
// entries only (the C1 / C4 / C5 admin worlds).
//
// As c7adm: nothing scrolls the WINDOW. A part is brought to the first screen by LIFTING the page (a negative top margin
// on #root; the window and <main> stay at 0), and <html data-preview-ready> is set once it is in place. What these
// screens add: a part's OWN scroll box may be scrolled (a table's box, to show its head pinned over its rows), and one
// screen presses the button a person would press first (the raw log's Load).
//
//   c8adm-schedule-week            the Schedule's week (c5adm's week 2) on the first screen, no lift: at 1024 x 768,
//                                  1280 x 720 and 1280 x 800 the grid's box is now the window's height under the bar
//                                  (S15); the first screen shows the day row and the box's first hours
//   c8adm-schedule-week-scrolled   the same week as one page scroll leaves it: the grid's box lifted to just under the
//                                  shell's bar, so the whole box is on screen (nine hours and more at 1024 x 768;
//                                  1280 x 720; 1366 x 650)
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
// Registration (screens/index.ts): import { C8ADM_SCREENS } from "./c8adm"; ...C8ADM_SCREENS
import { CLASSES } from "../adminFixtures";
import { hanoiMonth, params } from "../helpers";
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
}

const PLANS: Record<string, Plan> = {
  "c8adm-schedule-week": { find: gridBox, lift: null },
  "c8adm-schedule-week-scrolled": { find: gridBox, lift: 0 },
  "c8adm-schedule-phone-scrolled": { find: gridBox, lift: 0 },
  "c8adm-points": { find: pointsDrawn, lift: 16 },
  "c8adm-points-loading": { find: pointsLoading, lift: 16 },
  "c8adm-points-failed": { find: pointsDrawn, lift: 16 },
  "c8adm-points-empty": { find: pointsDrawn, lift: 16 },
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

function finish(plan: Plan, el: HTMLElement | null) {
  if (el && plan.boxScroll) el.scrollTop = plan.boxScroll;
  // Anything that measures on scroll or resize measures again, then the capture may be taken.
  window.dispatchEvent(new Event("scroll"));
  document.documentElement.setAttribute("data-preview-ready", "");
}

if (typeof window !== "undefined" && typeof document !== "undefined" && PLANS[SCREEN]) {
  const plan = PLANS[SCREEN];
  const started = Date.now();
  let lastTop: number | null = null;
  let still = 0;
  const timer = window.setInterval(() => {
    if (Date.now() - started > 20_000) {
      window.clearInterval(timer);
      console.error(`[preview:${SCREEN}] the part to show never settled`);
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
  const at = (dayOfMonth: number) => `${month}-${String(dayOfMonth).padStart(2, "0")}`;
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

/** The profile world with this block's points: `rows` for the long-named child, the others' rows kept. */
function withPoints(rows: any[], extra: Partial<DbPart> = {}): DbPart {
  const built = PROFILE.build();
  const tables = { ...(built.tables ?? {}) } as Record<string, any[]>;
  tables.point_transactions = [...(tables.point_transactions ?? []).filter((r: any) => r.student_id !== LONG.id), ...rows];
  return { ...built, ...extra, tables, pause: [...(built.pause ?? []), ...(extra.pause ?? [])], fail: [...(built.fail ?? []), ...(extra.fail ?? [])] };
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
  "c8adm-points": { ...PROFILE, build: () => withPoints(longChildPoints()) },
  "c8adm-points-loading": { ...PROFILE, build: () => withPoints(longChildPoints(), { pause: ["point_transactions"] }) },
  "c8adm-points-failed": { ...PROFILE, build: () => withPoints(longChildPoints(), { fail: ["point_transactions"] }) },
  "c8adm-points-empty": { ...PROFILE, build: () => withPoints([]) },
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
