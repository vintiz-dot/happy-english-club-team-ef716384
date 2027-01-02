import { ReactNode, useEffect, useId, useRef, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { useNavigate, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { LogOut, Menu, X, ChevronLeft, ChevronRight, ChevronDown } from "lucide-react";
import ProfileSwitcher from "@/components/ProfileSwitcher";
import { ChangePassword } from "@/components/auth/ChangePassword";
import NotificationBell from "@/components/NotificationBell";
// Voice points' header pill (staff only; renders nothing for anyone else or when voice points is off).
import { VoiceStatusPill } from "@/components/voiceAward/VoiceStatusPill";
import { SchoolWifiSwitch } from "@/components/admin/SchoolWifiSwitch";
import { supabase } from "@/integrations/supabase/client";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useIdentity, initialsOf } from "@/hooks/useIdentity";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipProvider, TooltipTrigger, RichTooltipContent } from "@/components/ui/tooltip";
import { StudentNavBar } from "@/components/student/StudentNavBar";
import { FamilyNav } from "@/components/family/FamilyNav";
import { familyShellTitle } from "@/components/family/familyTitle";
import { AdminTopBar } from "@/components/AdminTopBar";
import { ClassroomToolsLauncher } from "@/components/classroom-tools/ClassroomToolsLauncher";
import { PWAInstallButton } from "./PWAInstallButton";
import { CommandPalette } from "@/components/CommandPalette";
import { AssistantLauncher } from "@/components/chat/AssistantLauncher";
import { AmbientBackground } from "@/components/fx/AmbientBackground";
import { AiActionBanner } from "@/components/admin/AiActionBanner";
import { AnimatePresence, motion, MotionConfig } from "framer-motion";
import { useIvory } from "@/hooks/useIvory";
import { UserMenu } from "@/components/theme/UserMenu";
import { guardedSignOut } from "@/components/recorder/signOutGuard";
import { useMyPilotClasses } from "@/hooks/useLessonMonitor";
import { navProgress } from "@/lib/navProgress";
import { dur, ease, snappy, useMotionLevel, useSyncMotionLevel } from "@/components/fx/motion";
import { AgeBandProvider } from "@/hooks/useAgeBand";
import { navGroupsFor, sectionIsActive, groupOfPath, sectionOfPath, memberActive, sectionEntry, type NavSection } from "@/lib/navSections";
import { navIcon } from "@/components/navIcons";
import { SCHOOL_MARK_SRC } from "@/components/auth/SchoolMark";
import { SectionTabs } from "@/components/SectionTabs";
import { CheckBadge } from "@/components/admin/CheckBadge";
import { useCheckProblems } from "@/hooks/useCheckProblems";
import { problemLines } from "@/lib/checkProblems";
import { buildCrumbs, pageTitle } from "@/lib/breadcrumbs";
import { syncRouteMeta } from "@/lib/routeMeta";
import { IconSwap } from "@/components/fx/IconSwap";

interface LayoutProps {
  children: ReactNode;
  title?: string;
  hideNavigation?: boolean;
}

const SIDEBAR_KEY = "sidebar-collapsed";
const GROUPS_KEY = "sidebar-groups-closed";

// Which admin headings the person folded shut (headings are open unless listed here).
const readClosedGroups = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(GROUPS_KEY) || "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
};

// The last tab used in each several-page section: { section id: member path }. Fixed menu paths only, no names.
const LAST_TAB_KEY = "hec-nav-last-tab";
const readLastTabs = (): Record<string, string> => {
  try {
    const v = JSON.parse(localStorage.getItem(LAST_TAB_KEY) || "{}");
    if (!v || typeof v !== "object" || Array.isArray(v)) return {};
    const out: Record<string, string> = {};
    for (const [k, p] of Object.entries(v)) if (typeof p === "string" && p.startsWith("/")) out[k] = p;
    return out;
  } catch {
    return {};
  }
};
const rememberLastTab = (sectionId: string, path: string) => {
  try {
    const all = readLastTabs();
    if (all[sectionId] === path) return;
    localStorage.setItem(LAST_TAB_KEY, JSON.stringify({ ...all, [sectionId]: path }));
  } catch { /* storage unavailable: the section opens its usual tab */ }
};

// Every page renders its own <Layout>, so the sidebar is built again on each navigation.
// The shared active marker starts where it was on the previous page and glides to the
// current item, which is what makes it one element moving instead of two appearing.
let lastMarker: { pathname: string; search: string } | null = null;

/** True while a scrolling box has more below its visible part (a pixel of rounding allowed). */
function moreBelow(el: HTMLElement): boolean {
  return el.scrollHeight - el.clientHeight - el.scrollTop > 1;
}

const Layout = ({ children, title, hideNavigation = false }: LayoutProps) => {
  const mainId = useId();
  const mobileNavId = useId();
  const menuTrigger = useRef<HTMLButtonElement>(null);
  const { user, role, signOut: rawSignOut } = useAuth();
  // Motion level (Full / Calm / Off): load this person's own choice onto <html data-hec-motion>.
  useSyncMotionLevel(user?.id);
  // Lesson monitor pilot (D-28): the menu entry only for a teacher of a pilot class.
  const pilotClasses = useMyPilotClasses(role === "teacher");
  // Money checks that need a person: a red count on Reports in the menu (the cards are Reports > Checks).
  const checks = useCheckProblems(role === "admin");
  // The class recorder may refuse (a lesson is being recorded) or tidy its local audio first.
  const signOut = () => guardedSignOut(rawSignOut);
  const navigate = useNavigate();
  const location = useLocation();
  // R7 LI Minor 9: in a long staff menu the current entry could sit under the profile footer (the nav scrolls, the
  // footer does not). After a page change the menu scrolls itself so the current entry is wholly visible; only the
  // menu moves, never the page.
  const sidebarNavRef = useRef<HTMLElement | null>(null);
  const [navMoreBelow, setNavMoreBelow] = useState(false);
  useEffect(() => {
    const nav = sidebarNavRef.current;
    if (!nav) return;
    const check = () => setNavMoreBelow(moreBelow(nav));
    check();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(check);
    observer.observe(nav);
    if (nav.firstElementChild) observer.observe(nav.firstElementChild);
    return () => observer.disconnect();
  }, [role]);
  // R9-ADMIN N6: measured once, the entry could still end under the footer when the menu's height settled later
  // (groups opening, the footer's name wrapping, fonts). It is measured again whenever the menu or its contents
  // change size, and a hidden entry is brought to the middle of the menu, not to its edge.
  useEffect(() => {
    const nav = sidebarNavRef.current;
    if (!nav) return;
    const reveal = () => {
      const item = nav.querySelector<HTMLElement>('[aria-current="page"]');
      if (!item) return;
      const navBox = nav.getBoundingClientRect();
      const box = item.getBoundingClientRect();
      if (box.top >= navBox.top && box.bottom <= navBox.bottom) return;
      // C9 lead (R12-LI-AUTH Voices craft): centred, the entry could leave its group's heading cut in half at the menu's
      // top ("CLASSES & LESSONS" under the brand block). When the heading and the entry fit together, the heading
      // goes to the top (4 px of room); otherwise the entry is centred as before.
      const group = item.closest<HTMLElement>("[data-nav-group]")?.getBoundingClientRect();
      if (group && box.bottom - group.top + 8 <= navBox.height) {
        nav.scrollTop += group.top - navBox.top - 4;
        return;
      }
      nav.scrollTop += box.top - navBox.top - (navBox.height - box.height) / 2;
    };
    reveal();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(reveal);
    observer.observe(nav);
    if (nav.firstElementChild) observer.observe(nav.firstElementChild);
    // Follow only while the menu settles after the page change (about a second and a half), and never once the
    // person uses the menu: opening a group must not pull the menu back to the current entry.
    const USER = ["wheel", "touchstart", "pointerdown", "keydown"] as const;
    const stop = () => {
      observer.disconnect();
      window.clearTimeout(timer);
      for (const t of USER) nav.removeEventListener(t, stop);
    };
    const timer = window.setTimeout(stop, 1500);
    for (const t of USER) nav.addEventListener(t, stop, { passive: true });
    return stop;
  }, [location.pathname, location.search]);
  // --hec-sticky-top (R10-ADMIN N8, R10-LI-AUTH): the height of the shell's sticky header now on screen (the desktop top
  // bar, the phone header, or the student/family block), so a page's sticky parts (table heads, the agenda's day
  // headings) stick BELOW it instead of under it. Measured from whichever is displayed, and again when it changes size.
  useEffect(() => {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    const measure = () => {
      let top = 0;
      document.querySelectorAll<HTMLElement>("[data-hec-sticky-top]").forEach((el) => {
        if (el.offsetParent === null && getComputedStyle(el).position !== "fixed") return; // display: none
        top = Math.max(top, Math.round(el.getBoundingClientRect().height));
      });
      root.style.setProperty("--hec-sticky-top", `${top}px`);
    };
    measure();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    document.querySelectorAll<HTMLElement>("[data-hec-sticky-top]").forEach((el) => observer?.observe(el));
    window.addEventListener("resize", measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [role, location.pathname]);
  const { data: identity } = useIdentity();
  const userName = identity?.name ?? "";
  const avatarUrl = identity?.avatarUrl ?? null;
  const [sidebarOpen, setSidebarOpen] = useState(() => {
    const saved = localStorage.getItem(SIDEBAR_KEY);
    return saved !== "true"; // collapsed = true means sidebar is closed
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [closedGroups, setClosedGroups] = useState<string[]>(readClosedGroups);
  const toggleGroup = (id: string) =>
    setClosedGroups((c) => {
      const next = c.includes(id) ? c.filter((x) => x !== id) : [...c, id];
      try { localStorage.setItem(GROUPS_KEY, JSON.stringify(next)); } catch { /* storage unavailable: the fold lasts this visit */ }
      return next;
    });
  const ivory = useIvory();
  const motionLevel = useMotionLevel();
  // Where the shared active marker sits: the previous page's item first, then this page's (see lastMarker).
  const [marker, setMarker] = useState(() => lastMarker ?? { pathname: location.pathname, search: location.search });
  useEffect(() => {
    const here = { pathname: location.pathname, search: location.search };
    lastMarker = here;
    setMarker((m) => (m.pathname === here.pathname && m.search === here.search ? m : here));
  }, [location.pathname, location.search]);

  // One name per page (round 2): the header and the browser tab say "Home" on every home page, and a home page's
  // tab by its own name, whatever title the page passes (src/lib/breadcrumbs.ts pageTitle).
  const shownTitle = pageTitle(location.pathname, location.search, title);
  // The phone's top bar (R9-ADMIN carried): on a record's page (a student, a class) the page's own heading already
  // says the record's name, so the bar names the level above it ("Students", "Classes") instead of repeating it.
  const phoneCrumbs = buildCrumbs(location.pathname, new URLSearchParams(location.search).get("tab"), location.search, title, role);
  // Only for a record: the address ends in an id and the title is the crumb that stands for it (the last one, one
  // crumb per part of the address). A page titled by its own kind ("Lesson report", "Payroll", a student's
  // "Tuition") keeps its title.
  const parts = location.pathname.split("/").filter(Boolean);
  const endsInId = /^(?=.*\d)[A-Za-z0-9_-]{16,}$/.test(parts[parts.length - 1] ?? "");
  const nameAt = title && endsInId && phoneCrumbs.length === parts.length ? phoneCrumbs.length - 1 : -1;
  const phoneTitle = nameAt > 0 && phoneCrumbs[nameAt].label === title ? phoneCrumbs[nameAt - 1].label : shownTitle;
  const familyTitle = role === "family" ? familyShellTitle(location.pathname, location.search) : null;
  useEffect(() => {
    if (typeof document === "undefined") return;
    // The class recorder page owns the tab title while it is open (DailyRecorder sets "Class recorder").
    if (location.pathname.startsWith("/teacher/recorder")) return;
    // C9 (R12-FAMILY, carried): a family's tab says the page in both languages, Vietnamese first.
    const named = familyTitle ? `${familyTitle.vi} · ${familyTitle.en}` : shownTitle;
    syncRouteMeta({ title: named });
  }, [shownTitle, familyTitle?.en, familyTitle?.vi, location.pathname]);

  // Persist sidebar state
  useEffect(() => {
    localStorage.setItem(SIDEBAR_KEY, (!sidebarOpen).toString());
  }, [sidebarOpen]);

  // The tab of a several-page section the person is on, so the sidebar entry reopens it next time.
  useEffect(() => {
    if (role !== "admin" && role !== "teacher") return;
    const groups = navGroupsFor(role, { pilot: (pilotClasses.data ?? []).length > 0 });
    const section = sectionOfPath(groups, location.pathname, location.search);
    if (!section || section.members.length < 2) return;
    const member = section.members.find((m) => memberActive(m, location.pathname, location.search));
    if (member) rememberLastTab(section.id, member.path);
  }, [role, pilotClasses.data, location.pathname, location.search]);


  if (!user) {
    return <>{children}</>;
  }

  if (hideNavigation) {
    return (
      <div className="min-h-svh bg-background w-full flex flex-col">
        <main className="flex-1 overflow-auto">{children}</main>
      </div>
    );
  }

  const skipNavigation = (
    <a
      href={`#${mainId}`}
      className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-hec-md focus:bg-hec-surface focus:px-4 focus:py-3 focus:text-hec-ink focus:shadow-lg"
      onClick={(event) => {
        event.preventDefault();
        setMobileMenuOpen(false);
        document.getElementById(mainId)?.focus();
      }}
    >
      Skip to main content
    </a>
  );

  const navGroups = navGroupsFor(role, { pilot: (pilotClasses.data ?? []).length > 0 });
  const lastTabs = readLastTabs();
  // One sidebar entry per section; it opens the section's first page and is current on any member page.
  const entryOf = (section: NavSection) => ({
    key: section.id,
    label: section.label,
    // With problems waiting, the Reports entry opens straight on them. A section of several pages opens the
    // tab the person last used there, else its most-used one (navSections `entry`).
    path: section.id === "/admin?tab=reports" && checks.total > 0 ? "/admin?tab=reports&view=checks" : sectionEntry(section, lastTabs),
    icon: navIcon(section.icon),
    section,
    // Only the Reports entry carries the checks' count.
    badge: section.id === "/admin?tab=reports" ? checks.total : 0,
  });
  const badgeLines = problemLines(checks.problems);
  type NavEntry = ReturnType<typeof entryOf>;
  const activeGroupId = groupOfPath(navGroups, location.pathname, location.search)?.id;
  const showSidebar = role === "admin" || role === "teacher";

  // Student/Family layout (Ivory design system). Solid paper, no glow; the
  // controls are 44 px and labelled; a child's name in the switcher wraps,
  // never cut. The old student/family header was deleted with R24.
  if (!showSidebar) {
    return (
      <MotionConfig reducedMotion="user">
        {/* The age band of the selected child (brief F2): data-hec-band / data-hec-scale on a wrapper, on the child's own pages only. */}
        <AgeBandProvider>
        <div className="min-h-svh w-full overflow-x-clip bg-hec-paper text-hec-ink">
          {skipNavigation}
          {/* The header and the desktop navigation row stick together as ONE block, so the row can never slide
              under a header that grew (a wrapped name, a 44 px control): no measured offsets, no shift on mount. */}
          {/* R7-STUDENT S5: on the student and family shells the header and the menu row start on the same left edge as
              the page column (aurelia/Page "workspace", 72rem centred). Their inner `container` rows are held to that
              width plus their own padding; the borders and the paper stay full width. */}
          <div data-hec-sticky-top="" className={cn("sticky top-0 z-50 bg-hec-paper", (role === "student" || role === "family") && "[&_.container]:max-w-[calc(72rem+2rem)]")}>
          <header className={cn("hec-ink-panel", role !== "student" && role !== "family" && "hec-ink-edge")}>
            <div className="container mx-auto flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2 sm:py-3">
              <div className="flex min-w-0 shrink-0 items-center gap-3">
                <img src={SCHOOL_MARK_SRC} alt="Happy English Club" width={54} height={48} className="h-11 w-auto shrink-0 object-contain sm:h-12" />
                <div className="hidden min-w-0 sm:block">
                  {/* Not the page's h1 (each page has its own): the shell's name for where you are. */}
                  {/* C4 FAM (R7): a family's header says the page's name in both languages, as its menu does. */}
                  {/* 2 Jan 2027: the school's name leads in the serif; where you are is beneath it, in champagne. */}
                  {familyTitle ? null : <p className="hidden whitespace-nowrap font-display text-hec-h2 font-medium leading-tight text-hec-ink md:block">Happy English Club</p>}
                  <p className={familyTitle ? "font-display text-hec-h3 font-medium text-hec-ink" : "font-display text-hec-h3 font-medium text-hec-ink md:font-sans md:text-hec-caption md:text-hec-brass"}>
                    {familyTitle ? <span lang="vi">{familyTitle.vi}</span> : shownTitle}
                    {familyTitle ? <span className="block font-sans text-hec-caption font-normal text-hec-ink-soft">{familyTitle.en}</span> : null}
                  </p>
                  {/* C9 (R12-FAMILY, carried): a family's header is two lines (the page, in both languages); the school's
                      name is the logo beside it and the tab's title. */}
                </div>
              </div>
              {/* On a phone the switcher takes its own full-width row under the bar,
                  so the name has room to wrap; from sm it sits inline (DESIGN_SYSTEM s.13). */}
              <div className="order-last w-full empty:hidden sm:order-none sm:flex sm:w-auto sm:min-w-0 sm:flex-1 sm:justify-end [&>button]:h-auto sm:[&>button]:w-auto sm:[&>button]:max-w-xs [&>button]:w-full [&>button]:justify-start [&>button]:whitespace-normal [&>button]:py-2 [&>button]:text-left [&>button>span]:min-w-0 [&>button>span]:flex-1 [&>button>span]:break-words">
                <ProfileSwitcher />
              </div>
              <div className="ml-auto flex shrink-0 items-center gap-1">
                {/* Icon only, 44 px, named (the PWA button labels itself when its text is hidden). */}
                <PWAInstallButton variant="ghost" sidebarOpen={false} className="min-h-hec-target min-w-hec-target text-hec-ink-soft" />
                <VoiceStatusPill />
                <NotificationBell />
                {/* Change password is in the account menu (one way in, labelled), not a button on every page. */}
                <UserMenu name={userName} role={role} avatarUrl={avatarUrl} onSignOut={signOut} />
              </div>
            </div>
          </header>
          {/* The desktop forms of both navigations draw here, inside the sticky block; their phone bars are fixed. */}
          {role === "student" && <StudentNavBar />}
          {/* A parent's navigation (Project Aurelia T11): a bottom bar on a phone, a row under the header from md. */}
          {role === "family" && <FamilyNav />}
          </div>
          <main
            id={mainId}
            tabIndex={-1}
            className={
              role === "student" || role === "family"
                ? // Room below for the fixed bottom bar (its height is --hec-bottom-bar, set by the bar itself), the
                  // assistant button above it and the home indicator. lg:pb-24 too: lg:py-8 otherwise wins at 1024+.
                  "container mx-auto overflow-x-clip px-4 py-4 md:py-6 lg:py-8 pb-[calc(var(--hec-bottom-bar,5.5rem)+5.25rem)] md:pb-24 lg:pb-24"
                : "container mx-auto overflow-x-clip px-4 py-4 md:py-6 lg:py-8 pb-[calc(6.5rem+env(safe-area-inset-bottom))] md:pb-24 lg:pb-24"
            }
          >{children}</main>
          {/* The family home has its own assistant button in the page ("Ask a question"): one door, not two. */}
          {!(role === "family" && location.pathname === "/family/dashboard") && <AssistantLauncher />}
        </div>
        </AgeBandProvider>
      </MotionConfig>
    );
  }

  // Admin/Teacher layout with sidebar. On a route in the Ivory system the same
  // markup takes the system's classes (IV.*); elsewhere it is unchanged.
  const IV_FOCUS =
    "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring";
  return (
    <MotionConfig reducedMotion="user">
    <div className={ivory ? "min-h-svh w-full overflow-x-clip flex bg-hec-paper text-hec-ink" : "min-h-svh w-full overflow-x-clip bg-background flex"}>
      {skipNavigation}
      {!ivory && <AmbientBackground intensity="subtle" />}
      {/* Global Cmd+K / Ctrl+K command bar */}
      <CommandPalette />
      {/*
        No AssistantLauncher here on purpose. For teachers and admins the
        assistant is the first tab inside ClassroomToolsLauncher (below):
        both floating buttons were pinned to the same bottom-right corner on
        desktop, and the assistant's z-50 bubble covered the classroom-tools
        button. Students and families, who have no tools launcher, still get
        the standalone bubble in the layout above.
      */}
      {/* Desktop Sidebar — liquid glass command rail */}
      <aside
        className={cn(
          ivory
            ? "hec-ink-panel hidden md:flex flex-col sticky top-0 h-svh"
            : "hidden md:flex flex-col border-r border-border/60 bg-card/70 backdrop-blur-xl supports-[backdrop-filter]:bg-card/55 transition-[width,background-color] duration-200 sticky top-0 h-svh",
          // Same widths in both looks: the page (and a display board scaled to it) keeps its size.
          sidebarOpen ? "w-56" : "w-16"
        )}
      >
        {/* Sidebar Header */}
        <div className={ivory ? "flex items-center justify-between gap-2 border-b border-hec-line p-3" : "p-4 border-b border-border/60 flex items-center justify-between"}>
          {sidebarOpen && (
            ivory ? (
              <div className="flex min-w-0 items-center gap-3">
                <img src={SCHOOL_MARK_SRC} alt="Happy English Club" width={41} height={36} className="h-9 w-auto shrink-0 object-contain" />
                <span className="whitespace-nowrap font-display text-hec-h3 font-medium text-hec-ink">Happy English</span>
              </div>
            ) : (
            <div className="flex items-center gap-2">
              <div className="h-9 w-9 rounded-full p-[2px] bg-[conic-gradient(from_140deg,#3b82f6,#22d3ee,#facc15,#3b82f6)] shadow-[0_0_14px_-4px_rgba(59,130,246,0.5)]">
                <div className="h-full w-full rounded-full overflow-hidden bg-card">
                  <img src="/favicon.jpg" alt="HEC Logo" className="h-full w-full object-cover" />
                </div>
              </div>
              <span className="font-semibold text-sm text-shimmer">Happy English</span>
            </div>
            )
          )}
          <Button
            variant="ghost"
            size="icon"
            className={ivory ? "shrink-0" : "h-8 w-8 group"}
            onClick={() => setSidebarOpen(!sidebarOpen)}
            aria-label={sidebarOpen ? "Collapse the menu" : "Expand the menu"}
            aria-expanded={sidebarOpen}
          >
            <IconSwap stateKey={sidebarOpen}>
              {sidebarOpen ? (
                <ChevronLeft className="h-4 w-4 transition-colors" />
              ) : (
                <ChevronRight className="h-4 w-4 transition-colors" />
              )}
            </IconSwap>
          </Button>
        </div>

        {/* Navigation */}
        <nav
          ref={sidebarNavRef}
          onScroll={(e) => setNavMoreBelow(moreBelow(e.currentTarget))}
          // A soft fade at the foot while more of the menu is below (R10-ADMIN N10: the last entry was cut in half by the
          // footer with nothing to say the menu scrolls). Gone once the end is in view.
          className={cn("flex-1 p-2 space-y-1 overflow-y-auto", navMoreBelow && "eased-mask-bottom")}
        >
          <TooltipProvider delayDuration={100}>
            {navGroups.map((group) => {
              const entries = group.sections.map(entryOf);
              // A heading folds its entries (admin); the one holding the current page is always open.
              // A collapsed (icon-only) sidebar shows no headings, only a hairline between groups.
              const foldable = !!group.label && sidebarOpen;
              const groupOpen = !foldable || group.id === activeGroupId || !closedGroups.includes(group.id);
              return (
              <div key={group.id} data-nav-group="" className={cn(!sidebarOpen && group.label && "border-t border-hec-line pt-1 first:border-t-0 first:pt-0")}>
                {foldable && (
                  <button
                    type="button"
                    aria-expanded={groupOpen}
                    aria-controls={`nav-group-${group.id}`}
                    onClick={() => { if (group.id !== activeGroupId) toggleGroup(group.id); }}
                    className={cn(
                      "mt-2 flex min-h-hec-target w-full items-center justify-between gap-2 rounded-hec-md px-3 text-left",
                      ivory
                        ? cn("text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft hover:text-hec-ink", IV_FOCUS)
                        : "text-xs font-semibold uppercase tracking-wider text-muted-foreground hover:text-foreground focus-premium",
                    )}
                  >
                    <span>{group.label}</span>
                    <ChevronDown aria-hidden className={cn("h-4 w-4 shrink-0 transition-transform duration-hec-1", !groupOpen && "-rotate-90")} />
                  </button>
                )}
                <div id={`nav-group-${group.id}`} className="space-y-1" hidden={!groupOpen}>
            {entries.map((item) => {
              const isActive = sectionIsActive(item.section, location.pathname, location.search);

              const buttonContent = ivory ? (
                // Ivory nav item (DESIGN_SYSTEM s.15): 44 px, sunken wash and a brass mark at the left edge
                // when current. The wash and the mark are ONE shared element (layoutId) that glides between
                // items (Signature tier, brief C1); hovered items take the sunken wash in 140 ms. No icon motion.
                <button
                  type="button"
                  aria-current={isActive ? "page" : undefined}
                  aria-label={sidebarOpen ? undefined : item.label}
                  className={cn(
                    "relative flex min-h-hec-target w-full items-center gap-3 rounded-hec-md px-3 text-left text-hec-small transition-colors duration-hec-1 ease-hec",
                    IV_FOCUS,
                    !sidebarOpen && "justify-center px-0",
                    isActive ? "font-medium text-hec-ink" : "text-hec-ink-soft hover:bg-hec-sunken hover:text-hec-ink",
                  )}
                  onClick={() => { if (item.path !== location.pathname) navProgress.start(); navigate(item.path); }}
                >
                  {sectionIsActive(item.section, marker.pathname, marker.search) && (
                    <motion.span
                      layoutId="hec-nav-marker"
                      aria-hidden
                      transition={motionLevel === "off" ? { duration: 0 } : snappy}
                      className="absolute inset-0 rounded-hec-md bg-hec-sunken shadow-hec-1"
                    >
                      <span className="absolute inset-y-1.5 left-0 w-[3px] rounded-full bg-hec-brass" />
                    </motion.span>
                  )}
                  <item.icon className={cn("relative h-5 w-5 shrink-0", isActive && "text-hec-brass")} strokeWidth={1.75} aria-hidden />
                  {sidebarOpen && <span className="relative min-w-0">{item.label}</span>}
                  <CheckBadge total={item.badge} lines={badgeLines} dot={!sidebarOpen} />
                </button>
              ) : (
                <button
                  type="button"
                  className={cn(
                    "relative w-full flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors group focus-premium",
                    !sidebarOpen && "justify-center px-2",
                    isActive
                      ? "text-blue-700 dark:text-blue-300"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
                  )}
                  onClick={() => { if (item.path !== location.pathname) navProgress.start(); navigate(item.path); }}
                >
                  {/* Spring-animated active pill glides between items */}
                  {isActive && (
                    <motion.span
                      layoutId="sidebar-active-pill"
                      className="absolute inset-0 rounded-xl bg-gradient-to-r from-blue-600/15 via-blue-500/10 to-cyan-500/10 ring-1 ring-blue-500/25 shadow-[0_0_18px_-4px_rgba(59,130,246,0.45)]"
                      transition={{ type: "spring", stiffness: 400, damping: 32 }}
                    />
                  )}
                  <item.icon
                    className={cn(
                      "relative z-10 h-4 w-4 shrink-0 transition-transform duration-200",
                      isActive ? "icon-glow" : "group-hover:scale-110"
                    )}
                  />
                  {sidebarOpen && <span className="relative z-10 truncate">{item.label}</span>}
                  <CheckBadge total={item.badge} lines={badgeLines} dot={!sidebarOpen} />
                </button>
              );

              // Only show tooltip when sidebar is collapsed
              if (sidebarOpen) {
                return <div key={item.path}>{buttonContent}</div>;
              }

              return (
                <Tooltip key={item.path}>
                  <TooltipTrigger asChild>
                    {buttonContent}
                  </TooltipTrigger>
                  <RichTooltipContent side="right" icon={item.icon} title={item.label} />
                </Tooltip>
              );
            })}
                </div>
              </div>
              );
            })}
          </TooltipProvider>
        </nav>

        {/* Sidebar Footer */}
        {ivory ? (
          <div className="space-y-1 border-t border-hec-line p-2">
            {sidebarOpen && userName && (
              <div className="flex items-start gap-3 px-3 py-2">
                <Avatar className="h-8 w-8 shrink-0 border border-hec-line">
                  <AvatarImage src={avatarUrl || undefined} alt="" />
                  <AvatarFallback className="bg-hec-sunken text-hec-caption text-hec-ink">{initialsOf(userName)}</AvatarFallback>
                </Avatar>
                {/* A name wraps, never cut (DESIGN_SYSTEM s.13). */}
                <span className="min-w-0 flex-1 whitespace-normal break-words text-hec-small font-medium text-hec-ink">{userName}</span>
              </div>
            )}
            {/* Styled like the Sign out row below it (ghost, soft ink, 44 px): R1-ADMIN-HOME minor. */}
            {/* Both footer rows at the menu entries' size and spacing (text-hec-small, regular weight, px-3, gap-3). */}
            <PWAInstallButton className={cn("min-h-hec-target w-full gap-3 px-3 text-hec-small font-normal text-hec-ink-soft", sidebarOpen && "justify-start")} sidebarOpen={sidebarOpen} variant="ghost" />
            <Button
              variant="ghost"
              className={cn("min-h-hec-target w-full justify-start gap-3 px-3 text-hec-small font-normal text-hec-ink-soft", !sidebarOpen && "justify-center px-0")}
              onClick={signOut}
              aria-label={sidebarOpen ? undefined : "Sign out"}
            >
              <LogOut className="h-5 w-5 shrink-0" aria-hidden />
              {sidebarOpen && <span>Sign out</span>}
            </Button>
          </div>
        ) : (
        <div className="p-2 border-t border-border/60 space-y-2">
          {sidebarOpen && userName && (
            <div className="flex items-center gap-2 px-3 py-2 rounded-xl glass-sm">
              <div className="rounded-full p-[1.5px] bg-gradient-to-br from-blue-500 via-cyan-400 to-amber-300 shrink-0">
                <Avatar className="h-7 w-7 ring-1 ring-background">
                  <AvatarImage src={avatarUrl || undefined} alt={userName} />
                  <AvatarFallback className="text-xs">{initialsOf(userName)}</AvatarFallback>
                </Avatar>
              </div>
              <span className="text-sm font-medium truncate">{userName}</span>
            </div>
          )}
          <PWAInstallButton className="w-full" sidebarOpen={sidebarOpen} variant="ghost" />
          <Button
            variant="ghost"
            className={cn("w-full justify-start gap-3 text-muted-foreground group", !sidebarOpen && "justify-center px-2")}
            onClick={signOut}
          >
            <LogOut className="h-4 w-4 shrink-0 group-hover:text-royalGreen dark:group-hover:text-royalGreen-light transition-colors" />
            {sidebarOpen && <span>Sign Out</span>}
          </Button>
        </div>
        )}
      </aside>

      {/* Mobile Header + Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile Header */}
        <header
          data-hec-sticky-top=""
          className={ivory ? "hec-ink-panel hec-ink-edge md:hidden sticky top-0 z-50" : "md:hidden sticky top-0 z-50 border-b bg-card/95 backdrop-blur shadow-sm"}
          onKeyDown={(event) => {
            if (!mobileMenuOpen || event.key !== "Escape" || event.defaultPrevented) return;
            event.preventDefault();
            setMobileMenuOpen(false);
            menuTrigger.current?.focus();
          }}
        >
          <div className={ivory ? "flex items-center justify-between gap-2 px-4 py-2" : "px-4 py-3 flex items-center justify-between"}>
            <div className={ivory ? "flex min-w-0 items-center gap-2" : "flex items-center gap-3"}>
              <Button
                variant="ghost"
                size="icon"
                className={cn("group relative shrink-0", ivory && "min-h-hec-target min-w-hec-target")}
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                ref={menuTrigger}
                aria-controls={mobileMenuOpen ? mobileNavId : undefined}
                aria-label={mobileMenuOpen ? "Close the menu" : "Open the menu"}
                aria-expanded={mobileMenuOpen}
              >
                {!mobileMenuOpen && <CheckBadge total={checks.total} lines={badgeLines} dot />}
                <IconSwap stateKey={mobileMenuOpen}>
                  {mobileMenuOpen ? (
                    <X className="h-5 w-5 transition-colors" />
                  ) : (
                    <Menu className="h-5 w-5 transition-colors" />
                  )}
                </IconSwap>
              </Button>
              {/* The page's name wraps onto a second line rather than pushing the bell and the account menu off. */}
              <span className={ivory ? "min-w-0 break-words font-display text-hec-h3 font-medium leading-tight text-hec-ink" : "min-w-0 break-words font-semibold"}>{phoneTitle}</span>
            </div>
            <div className={ivory ? "flex shrink-0 items-center gap-1" : "flex items-center gap-2"}>
              <SchoolWifiSwitch compact />
              <VoiceStatusPill />
              <NotificationBell />
              {/* Ivory: Change password is in the account menu. The old look has no account menu, so it keeps the button. */}
              {!ivory && <ChangePassword />}
              {ivory && <UserMenu name={userName} role={role} avatarUrl={avatarUrl} onSignOut={signOut} />}
            </div>
          </div>

          {/* Mobile Menu */}
          {/* The menu opens as paper sliding down (240 ms) and closes in 140 ms; the old look keeps its plain toggle. */}
          <AnimatePresence initial={false}>
          {mobileMenuOpen && (
            <motion.nav
              id={mobileNavId}
              aria-label="Main navigation"
              initial={ivory && motionLevel !== "off" ? { opacity: 0, y: -8 } : false}
              animate={{ opacity: 1, y: 0 }}
              exit={ivory && motionLevel !== "off" ? { opacity: 0, y: -8, transition: { duration: dur.press, ease } } : { opacity: 1, transition: { duration: 0 } }}
              transition={{ duration: dur.reveal, ease }}
              className={ivory ? "max-h-[calc(100dvh-4rem)] space-y-1 overflow-y-auto border-t border-hec-line bg-hec-surface p-2" : "border-t bg-card p-2 space-y-1"}>
              {navGroups.map((group) => (
                <div key={group.id} className="space-y-1">
                  {group.label && (
                    <p className={cn("px-3 pt-2", ivory ? "text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft" : "text-xs font-semibold uppercase tracking-wider text-muted-foreground")}>{group.label}</p>
                  )}
                  {group.sections.map(entryOf).map((item) => {
                const isActive = sectionIsActive(item.section, location.pathname, location.search);
                return (
                  <Button
                    key={item.path}
                    variant={isActive ? "secondary" : "ghost"}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "relative h-auto min-h-hec-target w-full justify-start gap-3 whitespace-normal py-2 text-left group",
                      isActive && (ivory ? "font-medium" : "bg-blue-600/15 text-blue-700 dark:bg-blue-500/20 dark:text-blue-400")
                    )}
                    onClick={() => {
                      if (item.path !== location.pathname) navProgress.start();
                      navigate(item.path);
                      setMobileMenuOpen(false);
                    }}
                  >
                    {/* The same brass mark as the desktop sidebar (one mark, the current entry). */}
                    {ivory && isActive && <span aria-hidden className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-hec-brass" />}
                    <item.icon className={cn(
                      "h-4 w-4 shrink-0 transition-colors",
                      !isActive && "group-hover:text-royalGreen dark:group-hover:text-royalGreen-light"
                    )} />
                    <span className="min-w-0">{item.label}</span>
                    <CheckBadge total={item.badge} lines={badgeLines} />
                  </Button>
                );
              })}
                </div>
              ))}
              <PWAInstallButton className={cn("w-full justify-start gap-3", ivory && "min-h-hec-target text-hec-ink-soft")} variant="ghost" />
              <Button
                variant="ghost"
                className={cn("w-full justify-start gap-3 group", ivory ? "min-h-hec-target text-hec-ink-soft" : "text-muted-foreground")}
                onClick={signOut}
              >
                <LogOut className="h-4 w-4 group-hover:text-royalGreen dark:group-hover:text-royalGreen-light transition-colors" />
                <span>Sign out</span>
              </Button>
            </motion.nav>
          )}
          </AnimatePresence>
        </header>

        {/* Desktop Header — breadcrumbs + ⌘K palette + user controls */}
        <AdminTopBar
          title={title}
          rightSlot={
            <>
              <ProfileSwitcher />
              <SchoolWifiSwitch />
              <VoiceStatusPill />
              <NotificationBell />
              {!ivory && <ChangePassword />}
              {ivory && <UserMenu name={userName} role={role} avatarUrl={avatarUrl} onSignOut={signOut} />}
            </>
          }
        />

        {/* Main Content */}
        {/* One arrival per page (round 2): the shell no longer fades <main>. Pages arrive through `Page`
            (hec-page-enter, 320 ms) or their own tab cross-fade (Admin.tsx); the shell's 240 ms fade stacked on
            top of both, so the home entered two or three times. A page without either simply appears. The
            sidebar and the header never animate. */}
        <main
          id={mainId}
          tabIndex={-1}
          // overflow-x-clip, not overflow-auto (R9-LI-AUTH Major 1): `auto` made <main> a scroll container that never
          // scrolls (the document does), so nothing `sticky` inside a page ever pinned: the lesson report's phone
          // approval bar, Split's side column, the highlights review bar. `clip` keeps wide content from widening the
          // page without being a scroll container. The student and family <main> above already used it.
          className={ivory ? "min-w-0 flex-1 overflow-x-clip px-4 py-4 pb-24 sm:px-6 md:py-6 lg:px-8 lg:py-8" : "min-w-0 flex-1 overflow-x-clip p-4 md:p-6 lg:p-8"}
        >
          {/* What the assistant set up, until the admin says it looks right or undoes it */}
          <AiActionBanner />
          {/* The tab strip of a multi-page section (teacher menu): the same pages, one entry in the sidebar.
              C9 lead (R10-TEACHER N13): in the page's own column, so the strip, the eyebrow and the h1 share one left
              edge. C10 lead (R13-TEACHER N5): the column the page publishes (Page measures its content column:
              reading pages, `max-w-4xl`, `px-0` included; `.hec-strip-col` in index.css); until a Page has measured,
              the workspace frame. */}
          {ivory ? (
            <div className="hec-strip-col mx-auto w-full min-w-0 max-w-6xl px-4 sm:px-6 lg:px-8">
              <SectionTabs groups={navGroups} />
            </div>
          ) : (
            <SectionTabs groups={navGroups} />
          )}
          {children}
        </main>
      </div>

      {/* Floating Classroom Tools — teachers and admins only.
          Stays mounted across pages so it can be triggered mid-lesson. */}
      {(role === "teacher" || role === "admin") && <ClassroomToolsLauncher />}
    </div>
    </MotionConfig>
  );
};

export default Layout;
