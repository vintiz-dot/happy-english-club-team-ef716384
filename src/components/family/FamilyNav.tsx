/**
 * The family's navigation (Project Aurelia T11, 29 Nov 2026). Before it a parent had none: the header held the
 * child switcher, the bell and the account menu, and 11 of 14 parent destinations needed a typed address.
 *
 * Phone first (parents read it inside the Zalo in-app browser): a fixed bottom bar of five labelled items
 * (Home, Schedule, Homework, Reports, More) with safe-area padding; More opens a sheet with the rest. From md a
 * calm row under the header (Home .. Tuition and a More menu; every item flat from xl). The current item is
 * filled (row) or in the accent (bar), 44 px targets, `aria-current="page"`, English with the Vietnamese beneath.
 *
 * The items are FAMILY_NAV in src/lib/navSections.ts (pure, read by the reachability test). Every child page
 * reads the child chosen in the header switcher; with two or more children the nav names that child in full
 * ("Viewing: ..."), and the switcher stays the way to change it. Both forms are drawn with CSS breakpoints, not
 * a width check in JS, so nothing jumps when the page mounts.
 */
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MoreHorizontal } from "lucide-react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { useBottomBarHeight } from "@/components/bottomBar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/hooks/useAuth";
import { useStudentProfile } from "@/contexts/StudentProfileContext";
import { drawsOwnChildControl } from "@/components/family/childSelection";
import { loadMyStudents, SHELL_CACHE_ROOT } from "@/hooks/useShellQueries";
import { navCopy, type NavCopyKey } from "@/lib/copy/navigation";
import { fill } from "@/lib/copy/student";
import { FAMILY_NAV, linkActive, type FamilyNavItem } from "@/lib/navSections";
import { navIcon } from "@/components/navIcons";
import { NavTile, tileTone } from "@/components/NavTile";
import { navProgress } from "@/lib/navProgress";
import { cn } from "@/lib/utils";

const FOCUS =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring";

/** A capsule of the desktop row, as the student's rail (StudentNavBar): the current one is filled with the accent. */
const RAIL =
  "group/rail relative inline-flex min-h-hec-target items-center gap-2 whitespace-nowrap rounded-full px-4 py-1 text-left text-hec-small font-semibold text-hec-ink transition-colors duration-hec-1 ease-hec hover:bg-hec-brass/10 data-[state=open]:bg-hec-brass/10 aria-[current=page]:bg-hec-action aria-[current=page]:text-hec-on-action aria-[current=page]:shadow-hec-action aria-[current=page]:hover:bg-hec-action/90";
/** A bar label is never broken, as the student's (StudentNavBar BAR_LABEL): smaller below 370 px, where a cell is 64 px. */
const BAR_LABEL = "whitespace-nowrap max-[369px]:text-[0.75rem] max-[369px]:tracking-tight max-[369px]:[&_span]:text-[0.75rem]";
const RAIL_EN = "group-aria-[current=page]/rail:text-hec-on-action/85";

/** Vietnamese, with the English beneath in the small type (parents always get both, Vietnamese first). */
function NavText({
  k,
  vars,
  enClassName,
  viClassName,
}: {
  k: NavCopyKey;
  vars?: Record<string, string>;
  enClassName?: string;
  viClassName?: string;
}) {
  const entry = navCopy[k];
  return (
    <span className="inline-block">
      <span lang="vi">{fill(entry.vi, vars)}</span>
      <span className={cn("block text-hec-caption font-normal text-hec-ink-soft", enClassName ?? viClassName)}>
        {fill(entry.en, vars)}
      </span>
    </span>
  );
}

/**
 * The selected child's full name when the login looks after two or more children; null otherwise. Same cached
 * lookup the header switcher makes (src/hooks/useShellQueries.ts), under the shell cache root so sign-out clears it.
 */
function useViewingName(): string | null {
  const { user, role } = useAuth();
  const { pathname } = useLocation();
  const queryClient = useQueryClient();
  const { studentId } = useStudentProfile();
  const { data } = useQuery({
    queryKey: [SHELL_CACHE_ROOT, "family-nav-students", user?.id ?? ""],
    enabled: !!user,
    staleTime: 30_000,
    queryFn: async () => (await loadMyStudents(queryClient, user!.id)) ?? [],
  });
  const kids: Array<{ id: string; full_name: string }> = data ?? [];
  if (kids.length < 2) return null;
  // C4 FAM (R7 Major 1): a page that names its own child (home, Tuition, a family's reports) says so itself; the
  // shell's "Viewing:" would name the SELECTED child, which on a left child's bill is another child.
  if (drawsOwnChildControl(pathname, role)) return null;
  return kids.find((k) => k.id === studentId)?.full_name ?? null;
}

function Viewing({ name, className }: { name: string; className?: string }) {
  // The name wraps, never cut (DESIGN_SYSTEM s.13).
  return (
    <p className={cn("min-w-0 whitespace-normal break-words text-hec-small text-hec-ink-soft", className)}>
      <span lang="vi">{fill(navCopy["family.viewing"].vi, { name: "" })}</span>
      <span className="font-medium text-hec-ink">{name}</span>
      <span className="block text-hec-caption">{fill(navCopy["family.viewing"].en, { name })}</span>
    </p>
  );
}

export function FamilyNav() {
  const location = useLocation();
  const navigate = useNavigate();
  const viewing = useViewingName();
  const [moreOpen, setMoreOpen] = useState(false);
  const barRef = useRef<HTMLElement>(null);
  useBottomBarHeight(barRef);

  const active = (item: FamilyNavItem) => linkActive(item.path, location.pathname, location.search);
  const bar = FAMILY_NAV.filter((i) => i.place === "bar");
  const phoneMore = FAMILY_NAV.filter((i) => i.place !== "bar");
  const rowMore = FAMILY_NAV.filter((i) => i.place === "more");
  const phoneMoreActive = phoneMore.some(active);
  const rowMoreActive = rowMore.some(active);

  const start = (item: FamilyNavItem) => {
    if (item.path !== location.pathname + location.search) navProgress.start();
  };

  // The sheet closes when the page changes.
  useEffect(() => { setMoreOpen(false); }, [location.pathname, location.search]);

  return (
    <>
      {/* From md: a calm row under the header. */}
      {/* Round 2: the row holds the five everyday places and More at every desktop width (it used to unfold all ten
          two-line items from xl, which read as a wall). It sits inside the shell's sticky header block (Layout). */}
      <nav
        aria-label={`${navCopy["family.nav"].vi} · ${navCopy["family.nav"].en}`}
        className="hidden pb-2 md:block"
      >
        <div className="container mx-auto flex flex-wrap items-center gap-x-6 px-4">
          <ul className="flex min-w-0 flex-wrap items-stretch gap-1">
            {FAMILY_NAV.filter((i) => i.place !== "more").map((item) => {
              const RailIcon = navIcon(item.icon);
              const current = active(item);
              return (
                <li key={item.id}>
                  <Link
                    to={item.path}
                    onClick={() => start(item)}
                    aria-current={current ? "page" : undefined}
                    className={cn(
                      RAIL,
                      FOCUS,
                    )}
                  >
                    <RailIcon aria-hidden data-tone={tileTone(item.icon)} strokeWidth={2.25} className="hec-tone hidden h-[18px] w-[18px] shrink-0 lg:block" />
                    <NavText k={item.copy} enClassName={RAIL_EN} />
                  </Link>
                </li>
              );
            })}
            <li>
              <DropdownMenu modal={false}>
                <DropdownMenuTrigger
                  aria-current={rowMoreActive ? "page" : undefined}
                  className={cn(
                    RAIL,
                    FOCUS,
                  )}
                >
                  <NavText k="family.more" enClassName={RAIL_EN} />
                  <MoreHorizontal className="h-4 w-4 shrink-0" aria-hidden />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-72 max-w-[calc(100vw-2rem)]">
                  {rowMore.map((item) => {
                    const Icon = navIcon(item.icon);
                    const current = active(item);
                    return (
                      <DropdownMenuItem
                        key={item.id}
                        aria-current={current ? "page" : undefined}
                        onSelect={() => { start(item); navigate(item.path); }}
                        className={cn("flex min-h-hec-target items-start gap-3 py-2", current && "bg-hec-brass/10 font-semibold")}
                      >
                        <Icon className="mt-0.5 h-5 w-5 shrink-0 text-hec-ink-soft" aria-hidden />
                        <NavText k={item.copy} />
                      </DropdownMenuItem>
                    );
                  })}
                </DropdownMenuContent>
              </DropdownMenu>
            </li>
          </ul>
          {viewing && <Viewing name={viewing} className="ml-auto py-2 text-right" />}
        </div>
      </nav>

      {/* Phone: the More sheet (round 2: a real modal dialog: focus moves in and stays, Escape and the scrim close
          it, focus returns to More; R1-FAMILY-HOME minor 14). Radix draws the 44 px close button. */}
      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent
          side="bottom"
          id="family-nav-more"
          aria-describedby={undefined}
          className="max-h-[80dvh] overflow-y-auto rounded-t-hec-lg p-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] md:hidden"
        >
            <div className="px-3 pb-2 pr-14 pt-2">
              <SheetTitle className="font-sans text-hec-body font-medium text-hec-ink">
                <NavText k="family.more" />
              </SheetTitle>
              {viewing && (
                <div className="mt-2 min-w-0">
                  <Viewing name={viewing} />
                  <p className="mt-1 text-hec-caption text-hec-ink-soft">
                    <span lang="vi">{navCopy["family.switchHint"].vi}</span>
                    <span className="block">{navCopy["family.switchHint"].en}</span>
                  </p>
                </div>
              )}
            </div>
            <ul>
              {phoneMore.map((item) => {
                const Icon = navIcon(item.icon);
                const current = active(item);
                return (
                  <li key={item.id}>
                    <Link
                      to={item.path}
                      onClick={() => { start(item); setMoreOpen(false); }}
                      aria-current={current ? "page" : undefined}
                      className={cn(
                        "flex min-h-hec-target w-full items-center gap-3 rounded-hec-sm px-3 py-2 text-left text-hec-body text-hec-ink transition-colors duration-hec-1 ease-hec hover:bg-hec-sunken",
                        current && "bg-hec-brass/10 font-semibold",
                        FOCUS,
                      )}
                    >
                      <NavTile icon={Icon} tone={item.icon} />
                      <NavText k={item.copy} />
                    </Link>
                  </li>
                );
              })}
            </ul>
        </SheetContent>
      </Sheet>

      {/* Phone: the bottom bar (DESIGN_SYSTEM s.15). Its height is published as --hec-bottom-bar (useBottomBarHeight). */}
      <nav
        ref={barRef}
        aria-label={`${navCopy["family.nav"].vi} · ${navCopy["family.nav"].en}`}
        className="hec-glass hec-glass-bar fixed inset-x-0 bottom-0 z-[45] pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <ul className="flex items-stretch">
          {bar.map((item) => {
            const Icon = navIcon(item.icon);
            const current = active(item);
            return (
              <li key={item.id} className="flex min-w-0 flex-1">
                <Link
                  to={item.path}
                  onClick={() => start(item)}
                  aria-current={current ? "page" : undefined}
                  className={cn(
                    // justify-start (R9-FAMILY Major 2): the icons stay on one line even if a label ever wraps.
                    "relative flex min-h-hec-target min-w-hec-target flex-1 flex-col items-center justify-start gap-1 px-1 pb-2 pt-2 text-center max-[369px]:px-0 text-hec-caption leading-tight text-hec-ink-soft transition-colors duration-hec-1 ease-hec",
                    "aria-[current=page]:font-semibold aria-[current=page]:text-hec-brass",
                    FOCUS,
                  )}
                >
                  <span aria-hidden className={cn("flex h-7 w-12 items-center justify-center rounded-full", current && "bg-hec-brass/[0.14]")}>
                    <Icon className="h-[22px] w-[22px]" strokeWidth={current ? 2.4 : 2} />
                  </span>
                  <span className={BAR_LABEL}>
                    <NavText k={item.barCopy ?? item.copy} />
                  </span>
                </Link>
              </li>
            );
          })}
          <li className="flex min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setMoreOpen((o) => !o)}
              aria-expanded={moreOpen}
              aria-controls="family-nav-more"
              aria-current={phoneMoreActive ? "page" : undefined}
              className={cn(
                "relative flex min-h-hec-target min-w-hec-target flex-1 flex-col items-center justify-start gap-1 px-1 pb-2 pt-2 text-center max-[369px]:px-0 text-hec-caption leading-tight transition-colors duration-hec-1 ease-hec",
                phoneMoreActive || moreOpen ? "font-semibold text-hec-brass" : "text-hec-ink-soft",
                FOCUS,
              )}
            >
              <span aria-hidden className={cn("flex h-7 w-12 items-center justify-center rounded-full", (phoneMoreActive || moreOpen) && "bg-hec-brass/[0.14]")}>
                <MoreHorizontal className="h-[22px] w-[22px]" />
              </span>
              <span className={BAR_LABEL}>
                <NavText k="family.more" />
              </span>
            </button>
          </li>
        </ul>
      </nav>
    </>
  );
}
