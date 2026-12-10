/**
 * The student's navigation, per age band (docs/EXPERIENCE_DESIGN_BRIEF.md G1-G5). The routes are the same for
 * every band; what changes is the form:
 *
 *   early   bottom bar: three picture buttons (Home, Homework, Video) and a smaller "Grown-ups"; primary 72 px
 *   young   bottom bar: Home, Homework, Record, Me, and More; 56 px
 *   junior  bottom bar: Home, Homework, Record, Me, and More; 44 px (Lessons moved into More on 29 Nov 2026:
 *           six buttons did not fit 375 px, and a bar holds at most five)
 *   teen    bottom bar: Home, Homework, Lessons, Record, More
 *
 * Desktop (md+), every band: Home, Homework, four groups (Learn, Make, Class, Me) that open a menu, and Tuition
 * (teen) or Grown-ups (younger bands). Every destination is there, only grouped (Project Aurelia T11).
 *
 * Round 2 (R1-STUDENT-HOME): the group names carry the Vietnamese beneath for the bands that read it, as the items
 * do; "My work" is "Make" (it held an item of the same name); My Classes is under Me on both forms; the phone More
 * sheet is a real modal dialog (focus, Escape, its role) with the rail's group headings; scrolling follows the
 * motion level; the bar's height is published as --hec-bottom-bar (src/components/bottomBar.ts) so a page's
 * primary button can clear it.
 *
 * Money is behind "Grown-ups" for the three younger bands: the Grown-ups page (?tab=grownups on the student
 * dashboard) holds Tuition, the wallet and every other destination, so nothing that was reachable is lost. Me
 * (?tab=achievements) holds badges, reports and the schedule; those URLs keep working.
 * The lists themselves are pure data in src/lib/navSections.ts (STUDENT_NAV, STUDENT_BAR, STUDENT_RAIL), held by
 * scripts/pgtest/navigation-reachability.test.mjs. No emoji in navigation (DESIGN_SYSTEM s.16): drawn icons.
 */
import { useNavigate, useLocation } from "react-router-dom";
import { navProgress } from "@/lib/navProgress";
import { cn } from "@/lib/utils";
import { useIsMobile } from "@/hooks/use-mobile";
import { useState, useRef, useEffect } from "react";
import { Home, BookOpen, CalendarDays, MoreHorizontal, NotebookPen, DollarSign, Trophy, FileText, FolderOpen, Sparkles, FileImage, BookOpenCheck, Scale, Video, Languages, Images, ChevronLeft, ChevronRight, ChevronDown, ClipboardList, UserRound, Users, Sprout, Mic } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { useStudentProfile } from "@/contexts/StudentProfileContext";
import { useSetsForStudent } from "@/hooks/useLanguageSupport";
import { useAgeBand } from "@/hooks/useAgeBand";
import { useMotionLevel } from "@/components/fx/motion";
import { Bi } from "@/components/student/band/Bi";
import { useBottomBarHeight } from "@/components/bottomBar";
import type { AgeBand } from "@/lib/ageBand";
import type { StudentCopyKey } from "@/lib/copy/student";
import { navCopy, type NavCopyKey } from "@/lib/copy/navigation";
import {
  STUDENT_NAV, STUDENT_ME, STUDENT_GROWNUPS, STUDENT_UNDER_ME, STUDENT_BAR,
  studentMore, studentMoreGroups, studentRail, type StudentNavEntry,
} from "@/lib/navSections";

export interface NavItem {
  id: string;
  copy: StudentCopyKey;
  path: string;
  icon: React.ElementType;
}

const ICONS: Record<string, React.ElementType> = {
  dashboard: Home, homework: BookOpen, lessons: BookOpenCheck, "class-reports": ClipboardList, record: Video,
  schedule: CalendarDays, reports: FileText, journal: NotebookPen, tuition: DollarSign, achievements: Trophy,
  resources: FolderOpen, vocabulary: Sparkles, mywork: FileImage, "class-gallery": Images, videos: Video,
  "picture-reader": Languages, defend: Scale, me: UserRound, grownups: Users, journey: Sprout, games: Mic,
};
const withIcon = (e: StudentNavEntry): NavItem => ({ ...e, icon: ICONS[e.id] ?? Home });

/** Every destination, in the order the Grown-ups page lists them. */
export const studentNavItems: NavItem[] = STUDENT_NAV.map(withIcon);

const ME: NavItem = withIcon(STUDENT_ME);
const GROWNUPS: NavItem = withIcon(STUDENT_GROWNUPS);

// The destinations that live under "Me" for the younger bands (their URLs keep working).
const UNDER_ME = new Set(STUDENT_UNDER_ME);

/** Smallest tap target of the bar's main buttons (brief G1): 72 px early, then the band's own. */
const BUTTON_HEIGHT: Record<AgeBand, string> = {
  early: "min-h-[4.5rem]",
  young: "min-h-hec-target",
  junior: "min-h-hec-target",
  teen: "min-h-hec-target",
};

/**
 * R14-STUDENT B2: a bar label is never broken. At 320 px a cell is 64 px (the bar holds five at most), and "Quay video"
 * at the 13 px caption needs about 64 px, so it split ("Quay / video") and lifted its icon above its neighbours'. Each
 * line stays whole (`whitespace-nowrap`; "Grown-ups" is not broken at its hyphen either); below 370 px the cell's side
 * padding goes (`max-[369px]:px-0` on the button) and the Vietnamese line takes 12 px, the widest ("Quay video") then
 * about 59 px of the 64.
 */
const BAR_LABEL = "whitespace-nowrap text-center leading-tight";
const BAR_VI = "whitespace-nowrap text-hec-caption max-[369px]:text-[0.75rem]";

/** A navigation word (navCopy), English with the Vietnamese beneath when the band reads it (as Bi does). */
function NavBi({ k, viClassName }: { k: NavCopyKey; viClassName?: string }) {
  const { viBeneath } = useAgeBand();
  const entry = navCopy[k];
  return (
    <span className="inline-block">
      <span>{entry.en}</span>
      {viBeneath && (
        <span lang="vi" className={cn("block text-hec-small font-normal text-hec-ink-soft", viClassName)}>{entry.vi}</span>
      )}
    </span>
  );
}

export function StudentNavBar() {
  const navigate = useNavigate();
  const location = useLocation();
  const isMobile = useIsMobile();
  const { band } = useAgeBand();
  const motionLevel = useMotionLevel();
  // Smooth scrolling only at the full motion level (Calm and Off jump; R1-STUDENT-HOME 2.4).
  const scrollBehavior: ScrollBehavior = motionLevel === "full" ? "smooth" : "auto";
  const [moreOpen, setMoreOpen] = useState(false);
  const barRef = useRef<HTMLElement>(null);
  useBottomBarHeight(barRef, isMobile);

  // Desktop rail scroll affordances: the grouped rail fits from 768 px, but a long label or a zoomed page
  // must still never crop an item silently.
  const railRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef<HTMLButtonElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollState = () => {
    const el = railRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  };

  const scrollByAmount = (delta: number) =>
    railRef.current?.scrollBy({ left: delta, behavior: scrollBehavior });

  useEffect(() => {
    updateScrollState();
    const el = railRef.current;
    if (!el) return;
    const ro = new ResizeObserver(updateScrollState);
    ro.observe(el);
    return () => ro.disconnect();
  }, [isMobile]);

  // Keep the current item visible.
  useEffect(() => {
    activeRef.current?.scrollIntoView({ behavior: scrollBehavior, block: "nearest", inline: "center" });
    const t = setTimeout(updateScrollState, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname, location.search]);

  // The sheet closes when the page changes.
  useEffect(() => { setMoreOpen(false); }, [location.pathname, location.search]);

  const isActive = (path: string, id: string) => {
    const searchParams = new URLSearchParams(location.search);
    const currentTab = searchParams.get("tab");
    const isOnDashboard = location.pathname === "/student/dashboard" || location.pathname === "/student" || location.pathname === "/student/";

    if (id === "achievements") return isOnDashboard && currentTab === "achievements";
    if (id === "schedule") return isOnDashboard && currentTab === "schedule";
    if (id === "reports") return isOnDashboard && currentTab === "reports";
    if (id === "grownups") return isOnDashboard && currentTab === "grownups";
    if (id === "me") return isOnDashboard && !!currentTab && UNDER_ME.has(currentTab);
    if (id === "dashboard") return isOnDashboard && !currentTab;
    return location.pathname.startsWith(path);
  };

  // Picture Reader appears only once a teacher has switched a set on for one of the child's classes.
  const { studentId } = useStudentProfile();
  const { data: pictureSets = [] } = useSetsForStudent(studentId);
  const visible = studentNavItems.filter((i) => i.id !== "picture-reader" || pictureSets.length > 0);

  const youngerBand = band !== "teen";
  const all: NavItem[] = youngerBand ? [...visible.filter((i) => i.id !== "tuition"), ME, GROWNUPS] : visible;
  const byId = new Map(all.map((i) => [i.id, i]));
  const barIds = STUDENT_BAR[band];
  const bar = barIds.filter((id) => id !== "more").map((id) => byId.get(id)).filter(Boolean) as NavItem[];
  const hasMore = barIds.includes("more");
  // What More holds: everything not on the bar. For the younger bands, what lives under Me and the money stay out of it
  // (money is behind Grown-ups); Grown-ups itself is in More, and on the Grown-ups page every destination is listed.
  const moreIds = new Set(studentMore(band, all).map((i) => i.id));
  const moreItems = all.filter((i) => moreIds.has(i.id));
  const moreParts = studentMoreGroups(band, all);
  const isMoreActive = moreItems.some((i) => isActive(i.path, i.id));

  const go = (item: NavItem) => {
    if (item.path !== location.pathname + location.search) navProgress.start();
    navigate(item.path);
  };

  // "Ivory" design system (DESIGN_SYSTEM s.15). The bar renders only for a
  // student, and every student route is in the system since the student flip
  // (R08), so the old look is gone.
  const IVORY_FOCUS =
    "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring";

  // Mobile: bottom tab bar
  if (isMobile) {
    const early = band === "early";
    return (
      <>
        {/* More: a modal sheet from the bottom (Radix: focus moves in and stays, Escape and the scrim close it,
            focus returns to More), its places under the rail's headings. Radix draws the 44 px close button. */}
        {hasMore && (
          <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
            <SheetContent
              side="bottom"
              aria-describedby={undefined}
              className="max-h-[80dvh] overflow-y-auto rounded-t-hec-lg p-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] md:hidden"
            >
              <SheetTitle className="px-3 pb-1 pr-14 pt-2 font-sans text-hec-body font-medium text-hec-ink">
                <NavBi k="student.more.title" viClassName="text-hec-caption" />
              </SheetTitle>
              {moreParts.map((part, i) => (
                <div key={part.copy ?? `rest-${i}`} className="pt-2">
                  {part.copy && (
                    <p className="px-3 pb-1 text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft">
                      <NavBi k={part.copy} viClassName="text-hec-caption normal-case tracking-normal" />
                    </p>
                  )}
                  <ul>
                    {part.entries.map((entry) => {
                      const item = byId.get(entry.id);
                      if (!item) return null;
                      const active = isActive(item.path, item.id);
                      const Icon = item.icon;
                      return (
                        <li key={item.id}>
                          <button
                            type="button"
                            onClick={() => {
                              go(item);
                              setMoreOpen(false);
                            }}
                            aria-current={active ? "page" : undefined}
                            className={cn(
                              "flex min-h-hec-target w-full items-center gap-3 rounded-hec-sm px-3 py-1 text-left text-hec-body transition-colors duration-hec-1 ease-hec",
                              active ? "bg-hec-sunken font-medium text-hec-ink" : "text-hec-ink hover:bg-hec-sunken",
                              IVORY_FOCUS,
                            )}
                          >
                            <Icon className="h-5 w-5 shrink-0 text-hec-ink-soft" aria-hidden />
                            <Bi k={item.copy} />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </SheetContent>
          </Sheet>
        )}

        {/* Bottom tab bar: solid surface, hairline top, the active item marked by a brass line */}
        <nav
          ref={barRef}
          data-hec-theme="ivory"
          aria-label="Student"
          className="fixed inset-x-0 bottom-0 z-[45] border-t border-hec-line bg-hec-surface pb-[env(safe-area-inset-bottom)] shadow-hec-2 md:hidden"
        >
          <div className="flex items-stretch">
            {bar.map((item) => {
              const active = isActive(item.path, item.id);
              const Icon = item.icon;
              // "Grown-ups" is the early band's fourth, smaller button.
              const small = early && item.id === "grownups";
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => go(item)}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    // R14 B2: the icons start on one line whatever the label below holds (justify-start), and below
                    // 370 px the cell's side padding goes so a label is never broken (BAR_LABEL)
                    "relative flex min-w-0 flex-col items-center gap-1 px-1 pb-2 pt-3 text-hec-caption text-hec-ink-soft transition-colors duration-hec-1 ease-hec max-[369px]:px-0",
                    small ? "min-h-hec-target flex-[0.8] justify-center" : cn(BUTTON_HEIGHT[band], "flex-1 justify-start"),
                    "aria-[current=page]:font-medium aria-[current=page]:text-hec-ink",
                    IVORY_FOCUS,
                  )}
                >
                  {active && <span aria-hidden className="absolute left-1/2 top-0 h-0.5 w-6 -translate-x-1/2 rounded-full bg-hec-brass" />}
                  <Icon className={cn("shrink-0", early && !small ? "h-8 w-8" : "h-5 w-5")} aria-hidden />
                  <span className={BAR_LABEL}><Bi k={item.copy} viClassName={BAR_VI} /></span>
                </button>
              );
            })}
            {hasMore && (
              <button
                type="button"
                onClick={() => setMoreOpen(!moreOpen)}
                aria-expanded={moreOpen}
                aria-haspopup="dialog"
                aria-current={isMoreActive ? "page" : undefined}
                className={cn(
                  "relative flex min-w-0 flex-1 flex-col items-center justify-start gap-1 px-1 pb-2 pt-3 text-hec-caption transition-colors duration-hec-1 ease-hec max-[369px]:px-0",
                  BUTTON_HEIGHT[band],
                  isMoreActive || moreOpen ? "font-medium text-hec-ink" : "text-hec-ink-soft",
                  IVORY_FOCUS,
                )}
              >
                {isMoreActive && <span aria-hidden className="absolute left-1/2 top-0 h-0.5 w-6 -translate-x-1/2 rounded-full bg-hec-brass" />}
                <MoreHorizontal className="h-5 w-5 shrink-0" aria-hidden />
                <span className={BAR_LABEL}><Bi k="nav.more" viClassName={BAR_VI} /></span>
              </button>
            )}
          </div>
        </nav>
      </>
    );
  }

  // Desktop: a quiet grouped rail on the paper, labels only (no emoji in navigation), the current item or
  // group marked by a 2 px brass line, 44 px targets. A group opens a menu of its pages (keyboard: Enter or
  // Space opens it, arrows move, Escape closes); links, group names and menu items all carry the Vietnamese
  // beneath when the band reads it. The rail sits inside the shell's sticky header block (Layout).
  const slots = studentRail(all);
  const ITEM = cn(
    "relative inline-flex min-h-hec-target shrink-0 items-center gap-1 whitespace-nowrap px-3 py-1 text-left text-hec-small text-hec-ink-soft transition-colors duration-hec-1 ease-hec hover:text-hec-ink",
    "aria-[current=page]:font-medium aria-[current=page]:text-hec-ink",
    IVORY_FOCUS,
  );
  const MARK = <span aria-hidden className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-hec-brass" />;
  return (
    <nav
      data-hec-theme="ivory"
      aria-label="Student"
      className="border-b border-hec-line bg-hec-paper"
    >
      <div className="container relative mx-auto px-4">
        {canScrollLeft && (
          <div className="pointer-events-none absolute bottom-0 left-1 top-0 z-20 flex items-center">
            <div className="absolute inset-y-0 -left-1 w-16 bg-gradient-to-r from-hec-paper via-hec-paper/90 to-transparent" />
            <button
              type="button"
              onClick={() => scrollByAmount(-220)}
              className={cn(
                "pointer-events-auto relative flex min-h-hec-target min-w-hec-target items-center justify-center rounded-full border border-hec-line bg-hec-surface text-hec-ink-soft shadow-hec-1 hover:text-hec-ink",
                IVORY_FOCUS,
              )}
              aria-label="Scroll navigation left"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
          </div>
        )}

        {/* C5 STU (R8-STUDENT V9): the rail reaches 12 px past the page's edge on each side, so the first item's WORDS
            (not its box, which keeps its 12 px inner space and 44 px target) start on the edge the logo and the page
            title share. A negative margin on the item itself would be clipped by this scroller. */}
        <div
          ref={railRef}
          onScroll={updateScrollState}
          className="-mx-3 flex items-stretch gap-1 overflow-x-auto scrollbar-hide"
        >
          {slots.map((slot) => {
            if (slot.kind === "link") {
              const item = byId.get(slot.id);
              if (!item) return null;
              const active = isActive(item.path, item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  ref={active ? activeRef : undefined}
                  onClick={() => go(item)}
                  aria-current={active ? "page" : undefined}
                  className={ITEM}
                >
                  <Bi k={item.copy} viClassName="text-hec-caption" />
                  {active && MARK}
                </button>
              );
            }
            const items = slot.ids.map((id) => byId.get(id)).filter(Boolean) as NavItem[];
            const groupActive = items.some((i) => isActive(i.path, i.id));
            return (
              <DropdownMenu key={slot.id} modal={false}>
                <DropdownMenuTrigger
                  ref={groupActive ? activeRef : undefined}
                  aria-current={groupActive ? "page" : undefined}
                  className={ITEM}
                >
                  <NavBi k={slot.copy} viClassName="text-hec-caption" />
                  <ChevronDown className="h-4 w-4 shrink-0" aria-hidden />
                  {groupActive && MARK}
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-72 max-w-[calc(100vw-2rem)]">
                  {items.map((item) => {
                    const active = isActive(item.path, item.id);
                    const Icon = item.icon;
                    return (
                      <DropdownMenuItem
                        key={item.id}
                        onSelect={() => go(item)}
                        aria-current={active ? "page" : undefined}
                        className={cn("flex min-h-hec-target items-start gap-3 py-2", active && "bg-hec-sunken font-medium")}
                      >
                        <Icon className="mt-0.5 h-5 w-5 shrink-0 text-hec-ink-soft" aria-hidden />
                        <Bi k={item.copy} />
                      </DropdownMenuItem>
                    );
                  })}
                </DropdownMenuContent>
              </DropdownMenu>
            );
          })}
        </div>

        {canScrollRight && (
          <div className="pointer-events-none absolute bottom-0 right-1 top-0 z-20 flex items-center justify-end">
            <div className="absolute inset-y-0 -right-1 w-16 bg-gradient-to-l from-hec-paper via-hec-paper/90 to-transparent" />
            <button
              type="button"
              onClick={() => scrollByAmount(220)}
              className={cn(
                "pointer-events-auto relative flex min-h-hec-target min-w-hec-target items-center justify-center rounded-full border border-hec-line bg-hec-surface text-hec-ink-soft shadow-hec-1 hover:text-hec-ink",
                IVORY_FOCUS,
              )}
              aria-label="Scroll navigation right"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
        )}
      </div>
    </nav>
  );
}
