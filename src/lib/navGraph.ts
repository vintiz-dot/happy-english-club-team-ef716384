/**
 * The reachability graph of the visible navigation (Project Aurelia T11, 29 Nov 2026). Pure: it reads only the
 * menu definitions in ./navSections, so scripts/pgtest/navigation-reachability.test.mjs can bundle it with esbuild
 * and hold every role's menu to the routes in src/App.tsx (the owner's rule: "zero manual URL").
 *
 * A destination is { path, via }: the address the control opens and the control a person presses to get there.
 * Contextual pages (a row's detail page, a redirect kept for old links, a public page) are not here; the test
 * lists them by name with their entry point.
 */
import {
  allMembers,
  isAlsoOnPattern,
  navGroupsFor,
  FAMILY_NAV,
  STUDENT_BAR,
  STUDENT_UNDER_ME,
  STUDENT_NAV,
  studentAll,
  studentMore,
  studentRail,
  type StudentNavBand,
  type StudentNavEntry,
} from "./navSections";

export type GraphRole = "admin" | "teacher" | "student" | "family";
export interface Destination {
  path: string;
  via: string;
}
export interface GraphOptions {
  /** A teacher of a lesson-monitor pilot class (the Lesson monitor tab). */
  pilot?: boolean;
  /** The student's age band. */
  band?: StudentNavBand;
  /** A teacher has switched a Picture Reader set on for one of the child's classes. */
  pictureReader?: boolean;
}

/** The address without its query or hash. */
export const routeOf = (href: string): string => href.split(/[?#]/)[0].replace(/\/+$/, "") || "/";

/** Account-menu entries (src/components/theme/UserMenu.tsx), per role. */
export const ACCOUNT_MENU: Record<GraphRole, Destination[]> = {
  admin: [{ path: "/admin?tab=account", via: "account menu > Account & security" }],
  teacher: [],
  student: [],
  family: [],
};

/** The student's phone form for one band: what the bar, More, the Me page and the Grown-ups page offer. */
export function studentPhone(band: StudentNavBand, pictureReader = false): { bar: string[]; reachable: Destination[] } {
  const all = studentAll(band, pictureReader);
  const byId = new Map(all.map((i) => [i.id, i]));
  const bar = STUDENT_BAR[band].filter((id) => id !== "more");
  const out: Destination[] = [];
  const add = (e: StudentNavEntry | undefined, via: string) => { if (e) out.push({ path: e.path, via }); };
  for (const id of bar) add(byId.get(id), `bottom bar > ${id}`);
  if (STUDENT_BAR[band].includes("more")) for (const e of studentMore(band, all)) add(e, `bottom bar > More > ${e.id}`);
  // Me (?tab=achievements) holds badges, exam reports and the schedule (components/student/home/MeLinks.tsx).
  if (byId.has("me") && (bar.includes("me") || studentMore(band, all).some((e) => e.id === "me"))) {
    for (const id of STUDENT_UNDER_ME) add(byId.get(id) ?? STUDENT_NAV.find((e) => e.id === id), `Me > ${id}`);
  }
  // Grown-ups (?tab=grownups) lists every destination (components/student/home/GrownUps.tsx).
  const grownupsShown = bar.includes("grownups") || studentMore(band, all).some((e) => e.id === "grownups");
  if (grownupsShown) {
    for (const e of STUDENT_NAV) if (e.id !== "dashboard" && (e.id !== "picture-reader" || pictureReader)) add(e, `Grown-ups > ${e.id}`);
  }
  return { bar: STUDENT_BAR[band], reachable: out };
}

/** The student's desktop rail for one band: links and the pages inside each group's menu. */
export function studentDesktop(band: StudentNavBand, pictureReader = false): Destination[] {
  const all = studentAll(band, pictureReader);
  const byId = new Map(all.map((i) => [i.id, i]));
  const out: Destination[] = [];
  for (const slot of studentRail(all)) {
    if (slot.kind === "link") {
      const e = byId.get(slot.id);
      if (e) out.push({ path: e.path, via: `rail > ${slot.id}` });
    } else {
      for (const id of slot.ids) {
        const e = byId.get(id);
        if (e) out.push({ path: e.path, via: `rail > ${slot.id} menu > ${id}` });
      }
    }
  }
  return out;
}

/** Every destination the visible navigation offers a role (sidebar, tab strips, bars, account menu). */
export function navDestinations(role: GraphRole, opts: GraphOptions = {}): Destination[] {
  if (role === "admin" || role === "teacher") {
    const out: Destination[] = [];
    for (const g of navGroupsFor(role, { pilot: opts.pilot })) {
      for (const s of g.sections) {
        for (const m of s.members) {
          const via = s.members.length > 1 ? `sidebar ${s.label} > tab ${m.label}` : `sidebar ${m.label}`;
          out.push({ path: m.path, via });
          // A redirect entry ("Home" = /dashboard) also stands for the page it lands on.
          for (const p of m.alsoOn ?? []) if (!isAlsoOnPattern(p)) out.push({ path: p, via: `${via} (lands here)` });
        }
      }
    }
    return [...out, ...ACCOUNT_MENU[role]];
  }
  if (role === "family") {
    return FAMILY_NAV.map((i) => ({
      path: i.path,
      via: i.place === "bar" ? `family bar > ${i.id}` : i.place === "row" ? `family row > ${i.id} (phone: More)` : `family More > ${i.id}`,
    }));
  }
  const band = opts.band ?? "teen";
  return [...studentDesktop(band, opts.pictureReader), ...studentPhone(band, opts.pictureReader).reachable];
}

/** The same, as a set of route paths (queries dropped). */
export const navRoutes = (role: GraphRole, opts: GraphOptions = {}): Set<string> =>
  new Set(navDestinations(role, opts).map((d) => routeOf(d.path)));

/** For the palette and the test: every staff page by name, as the sidebar lists them. */
export const staffPages = (role: "admin" | "teacher", pilot = false) => allMembers(navGroupsFor(role, { pilot }));
