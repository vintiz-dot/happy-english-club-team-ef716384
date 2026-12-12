/**
 * The age band of the child whose screens these are (docs/EXPERIENCE_DESIGN_BRIEF.md F2, F3).
 *
 * <AgeBandProvider> sits in the student / family branch of the shell. It reads the selected child's date of
 * birth from what the shell and the student home ALREADY loaded (the `shell/students/<user>` cache that
 * ProfileSwitcher fills, and the `student-profile` query of the home): it asks the database for nothing.
 * From it `ageProfile()` gives the band, which is derived here in the browser and never stored or sent.
 *
 * What it sets: `data-hec-band` on its wrapper, and `data-hec-scale="young"` for the young scale, so CSS and the
 * Tailwind `early:` / `junior:` / `teen:` variants follow the child. On a shared login a profile switch changes
 * the band with a 240 ms fade of the whole student area.
 *
 * C6 STU (R9-STUDENT W1): the same two attributes go on <body> too, the container every portal renders into (the
 * homework sheet and dialog, the hand-in moment, the catalogue's request dialog, menus, toasts). Before this, a
 * Grade 1-3 child's homework sheet was drawn at the teen's scale: 44 px targets and regular-weight titles in the one
 * place they act, because `[data-hec-theme="ivory"] [data-hec-scale="young"]` never matched outside the wrapper.
 *
 * Banded only on the child's own pages (/student...). The parent's screens, /tuition and /schedule are adult
 * presentation always: there the wrapper carries no band.
 *
 * Look (F3): "Playful" is the child's own band, "Classic" the next band up. Remembered per student id in
 * localStorage; a child can grow into an older look, never be forced into a younger one. The word for a band is
 * never shown to a child.
 */
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery, skipToken } from "@tanstack/react-query";
import { useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { useStudentProfile } from "@/contexts/StudentProfileContext";
import { shellStudentsKey } from "@/hooks/useShellQueries";
import { ageProfile, type AgeBand, type AgeProfile } from "@/lib/ageBand";
import { dur, ease, useMotionLevel } from "@/components/fx/motion";

export type Look = "playful" | "classic";

const NEXT_BAND: Record<AgeBand, AgeBand> = { early: "young", young: "junior", junior: "teen", teen: "teen" };

export interface AgeBandState {
  /** The band that drives layout: the child's own, or the next one up when they chose Classic. */
  band: AgeBand;
  /** From the date of birth alone. Used for the "moving up" moment; never shown. */
  natural: AgeProfile;
  /** The design system's young scale for the band in force. */
  youngScale: boolean;
  /** false on the parent's screens, /tuition and /schedule: adult presentation, no band attributes. */
  banded: boolean;
  look: Look;
  setLook: (next: Look) => void;
  /** Pip on the screen: early, young and junior by default, teen only when chosen. */
  showPip: boolean;
  setShowPip: (next: boolean) => void;
  /**
   * Vietnamese under the English: always for early and young; a per-device switch for junior and teen. Always for a
   * family login (C10 FAM, R13-FAMILY Minor 1): a parent reading the child's Homework or More pages reads them in both
   * languages, as every other family page, whatever the child's age. A child's own login is unchanged.
   */
  viBeneath: boolean;
  /** True for a family login: bilingual copy shows Vietnamese first, English second. */
  viFirst?: boolean;
  viSwitch: boolean;
  setViSwitch: (next: boolean) => void;
  studentId?: string;
  /** The school year that began in the September before today (Hanoi). */
  schoolYear: number;
  /**
   * The selected child's own date of birth (YYYY-MM-DD) as the shell's and the home's caches hold it; null when
   * not known yet. For the birthday moment only: it is never sent anywhere and never shown to anyone else.
   */
  dateOfBirth: string | null;
}

const FALLBACK: AgeBandState = {
  band: "junior",
  natural: ageProfile(null, { year: 2000, month: 1 }),
  youngScale: false,
  banded: false,
  look: "playful",
  setLook: () => {},
  showPip: true,
  setShowPip: () => {},
  viBeneath: false,
  viFirst: false,
  viSwitch: false,
  setViSwitch: () => {},
  schoolYear: 2000,
  dateOfBirth: null,
};

const AgeBandContext = createContext<AgeBandState>(FALLBACK);

export const lookKey = (studentId: string) => `hec-look:${studentId}`;
export const pipKey = (studentId: string) => `hec-pip:${studentId}`;
export const VI_KEY = "hec-vi-beneath";

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* storage blocked: the choice lasts for this visit only */
  }
}

/** Is this one of the child's own pages? (/student, /student/...) */
export const isChildPath = (pathname: string) => pathname === "/student" || pathname.startsWith("/student/");

/** Works out the band for the selected child. One copy runs for the whole app (AgeBandRoot). */
function useAgeBandValue(): AgeBandState {
  const { user, role } = useAuth();
  // Sound's default follows the role (students on; staff and parents off). The sound manager loads only now.
  useEffect(() => {
    import("@/lib/soundManager").then(({ soundManager }) => soundManager.setRole(role)).catch(() => undefined);
  }, [role]);
  const { studentId } = useStudentProfile();
  const { pathname } = useLocation();

  // Read-only views of two caches the shell and the home already fill. No request is made from here.
  const shell = useQuery<{ students: { id: string; date_of_birth: string | null }[] | null }>({
    queryKey: shellStudentsKey(user?.id ?? "none"),
    queryFn: skipToken,
  });
  const home = useQuery<{ date_of_birth?: string | null } | null>({
    queryKey: ["student-profile", studentId],
    queryFn: skipToken,
  });

  const fromShell = studentId ? shell.data?.students?.find((s) => s.id === studentId) : undefined;
  const dobKnown = !!fromShell || (home.data !== undefined && home.data !== null);
  const dob = fromShell?.date_of_birth ?? home.data?.date_of_birth ?? null;

  // Hanoi is UTC+7 all year (no daylight saving), so today's year and month need no time-zone lookup. C12 (A41): the
  // dayjs `.tz()` call this replaces made the browser load its time-zone data on the first render of every page,
  // about 130 ms of main thread on a slowed phone, the signed-out sign-in page included.
  const hanoi = new Date(Date.now() + 7 * 3_600_000);
  const today = { year: hanoi.getUTCFullYear(), month: hanoi.getUTCMonth() + 1 };
  const schoolYear = today.month >= 9 ? today.year : today.year - 1;
  const computed = ageProfile(dob, today);

  // While the new child's date of birth is still being read, keep the last answer: no flicker through "unknown".
  const held = useRef<{ id?: string; profile: AgeProfile } | null>(null);
  let natural = computed;
  if (!dobKnown && held.current) natural = held.current.profile;
  useEffect(() => {
    if (dobKnown) held.current = { id: studentId, profile: computed };
  }, [dobKnown, studentId, computed.band, computed.known]);

  const [look, setLookState] = useState<Look>("playful");
  const [pip, setPipState] = useState<boolean | null>(null);
  const [viSwitch, setViState] = useState(false);
  useEffect(() => {
    setLookState(studentId && read(lookKey(studentId)) === "classic" ? "classic" : "playful");
    const savedPip = studentId ? read(pipKey(studentId)) : null;
    setPipState(savedPip === "1" ? true : savedPip === "0" ? false : null);
  }, [studentId]);
  useEffect(() => setViState(read(VI_KEY) === "1"), []);

  const setLook = useCallback((next: Look) => {
    setLookState(next);
    if (studentId) write(lookKey(studentId), next);
  }, [studentId]);
  const setShowPip = useCallback((next: boolean) => {
    setPipState(next);
    if (studentId) write(pipKey(studentId), next ? "1" : "0");
  }, [studentId]);
  const setViSwitch = useCallback((next: boolean) => {
    setViState(next);
    write(VI_KEY, next ? "1" : "0");
  }, []);

  const banded = isChildPath(pathname);
  const band: AgeBand = look === "classic" ? NEXT_BAND[natural.band] : natural.band;
  const youngScale = band === "early" || band === "young";
  const showPip = pip ?? band !== "teen";
  const viBeneath = band === "early" || band === "young" || viSwitch || role === "family";
  const viFirst = role === "family";

  const value = useMemo<AgeBandState>(
    () => ({ band, natural, youngScale, banded, look, setLook, showPip, setShowPip, viBeneath, viFirst, viSwitch, setViSwitch, studentId, schoolYear, dateOfBirth: dob }),
    [band, natural, youngScale, banded, look, setLook, showPip, setShowPip, viBeneath, viFirst, viSwitch, setViSwitch, studentId, schoolYear, dob],
  );

  return value;
}

const HasRoot = createContext(false);

/**
 * The band, for every page. Mounted once above the routes (App.tsx), so a page component can read the band
 * itself and not only the components it renders inside <Layout>. It draws nothing.
 * (Found 23 Nov 2026: with the provider inside Layout, a page that called useAgeBand() at its top got the fallback.)
 */
export function AgeBandRoot({ children }: { children: ReactNode }) {
  const value = useAgeBandValue();
  return (
    <HasRoot.Provider value={true}>
      <AgeBandContext.Provider value={value}>{children}</AgeBandContext.Provider>
    </HasRoot.Provider>
  );
}

/** The two attributes the band puts on an element: none off the child's own pages (adult presentation). */
export interface BandAttributes {
  "data-hec-band"?: AgeBand;
  "data-hec-scale"?: "young";
}
export function bandAttributes({ band, banded, youngScale }: Pick<AgeBandState, "band" | "banded" | "youngScale">): BandAttributes {
  return {
    "data-hec-band": banded ? band : undefined,
    "data-hec-scale": banded && youngScale ? "young" : undefined,
  };
}

/**
 * The band on the portal container (R9-STUDENT W1). Radix dialogs and sheets, HandInMoment and the toaster render
 * into <body>, outside BandScope's wrapper, so <body> carries the band's attributes too while a banded scope is
 * mounted. One entry per mounted scope, the newest one wins (a test or a preview may mount two); when the last one
 * goes, so do the attributes. Nothing else in the app sets these two on <body>.
 * On a profile switch the wrapper fades (240 ms) and what is portalled takes the new scale at once, with no fade: a
 * modal sheet or dialog keeps the header's switcher out of reach while it is open, so in practice only a toast that is
 * still up changes size under the fade. Accepted: fading <body> would fade the whole page a second time.
 */
const portalScopes: { current: BandAttributes }[] = [];
const PORTAL_ATTRS = ["data-hec-band", "data-hec-scale"] as const;
function paintPortalContainer() {
  if (typeof document === "undefined" || !document.body) return;
  const top = portalScopes[portalScopes.length - 1]?.current ?? {};
  for (const name of PORTAL_ATTRS) {
    const value = top[name];
    if (value) document.body.setAttribute(name, value);
    else document.body.removeAttribute(name);
  }
}

/** The wrapper that carries data-hec-band / data-hec-scale, and the 240 ms fade when a profile switch changes the band. */
function BandScope({ children }: { children: ReactNode }) {
  const { band, banded, youngScale } = useAgeBand();
  const attrs = bandAttributes({ band, banded, youngScale });
  const level = useMotionLevel();
  // The portal container follows this scope (W1). Layout effects, so a sheet opened on the first frame (a link with
  // ?homework=) is already drawn at the band's scale: no frame at the teen's size first.
  const entry = useRef<{ current: BandAttributes }>({ current: attrs });
  useLayoutEffect(() => {
    const mine = entry.current;
    portalScopes.push(mine);
    return () => {
      const at = portalScopes.indexOf(mine);
      if (at >= 0) portalScopes.splice(at, 1);
      paintPortalContainer();
    };
  }, []);
  useLayoutEffect(() => {
    entry.current.current = attrs;
    paintPortalContainer();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attrs["data-hec-band"], attrs["data-hec-scale"]]);
  const box = useRef<HTMLDivElement | null>(null);
  const lastBand = useRef<AgeBand | null>(null);
  // The fade is the browser's own (Web Animations), not framer-motion: this module is imported by the app shell
  // (AgeBandRoot), so framer-motion here put 110 kB of motion code in every first page, sign-in included
  // (checkpoint 7 review: mobile sign-in performance). Same 240 ms and the same easing; none when motion is off.
  useEffect(() => {
    const before = lastBand.current;
    lastBand.current = band;
    if (before !== null && before !== band && level !== "off") {
      box.current?.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: dur.reveal * 1000, easing: `cubic-bezier(${ease.join(", ")})` });
    }
  }, [band, level]);

  return (
    <div ref={box} {...attrs}>
      {children}
    </div>
  );
}

/** In the student / family shell (Layout): the banded wrapper. Under AgeBandRoot it only draws; alone (a test, a preview) it also computes. */
export function AgeBandProvider({ children }: { children: ReactNode }) {
  const hasRoot = useContext(HasRoot);
  if (hasRoot) return <BandScope>{children}</BandScope>;
  return (
    <AgeBandRoot>
      <BandScope>{children}</BandScope>
    </AgeBandRoot>
  );
}

/** The band in force for this child. Outside the provider (staff, tests) it answers junior, unbanded. */
export function useAgeBand(): AgeBandState {
  return useContext(AgeBandContext);
}
