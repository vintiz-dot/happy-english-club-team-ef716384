/**
 * The family's navigation (Project Aurelia T11, 29 Nov 2026). Before it a parent had none: the header held the
 * child switcher, the bell and the account menu, and 11 of 14 parent destinations needed a typed address.
 *
 * Phone first (parents read it inside the Zalo in-app browser): a fixed bottom bar of five labelled items
 * (Home, Schedule, Homework, Reports, More) with safe-area padding; More opens a sheet with the rest. From md a
 * calm row under the header (Home .. Tuition and a More menu; every item flat from xl). One brass mark on the
 * current item, 44 px targets, `aria-current="page"`, English with the Vietnamese beneath.
 *
 * The items are FAMILY_NAV in src/lib/navSections.ts (pure, read by the reachability test). Every child page
 * reads the child chosen in the header switcher; with two or more children the nav names that child in full
 * ("Viewing: ..."), and the switcher stays the way to change it. Both forms are drawn with CSS breakpoints, not
 * a width check in JS, so nothing jumps when the page mounts.
 */
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MoreHorizontal, X } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/hooks/useAuth";
import { useStudentProfile } from "@/contexts/StudentProfileContext";
import { loadMyStudents, SHELL_CACHE_ROOT } from "@/hooks/useShellQueries";
import { navCopy, type NavCopyKey } from "@/lib/copy/navigation";
import { fill } from "@/lib/copy/student";
import { FAMILY_NAV, linkActive, type FamilyNavItem } from "@/lib/navSections";
import { navIcon } from "@/components/navIcons";
import { navProgress } from "@/lib/navProgress";
import { cn } from "@/lib/utils";

const FOCUS =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring";

/** English, with the Vietnamese beneath in the small type (parents always get both, as FamilyBi does). */
function NavText({ k, vars, viClassName }: { k: NavCopyKey; vars?: Record<string, string>; viClassName?: string }) {
  const entry = navCopy[k];
  return (
    <span className="inline-block">
      <span>{fill(entry.en, vars)}</span>
      <span lang="vi" className={cn("block text-hec-caption font-normal text-hec-ink-soft", viClassName)}>
        {fill(entry.vi, vars)}
      </span>
    </span>
  );
}

/**
 * The selected child's full name when the login looks after two or more children; null otherwise. Same cached
 * lookup the header switcher makes (src/hooks/useShellQueries.ts), under the shell cache root so sign-out clears it.
 */
function useViewingName(): string | null {
  const { user } = useAuth();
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
  return kids.find((k) => k.id === studentId)?.full_name ?? null;
}

function Viewing({ name, className }: { name: string; className?: string }) {
  // The name wraps, never cut (DESIGN_SYSTEM s.13).
  return (
    <p className={cn("min-w-0 whitespace-normal break-words text-hec-small text-hec-ink-soft", className)}>
      <span>{fill(navCopy["family.viewing"].en, { name: "" })}</span>
      <span className="font-medium text-hec-ink">{name}</span>
      <span lang="vi" className="block text-hec-caption">{fill(navCopy["family.viewing"].vi, { name })}</span>
    </p>
  );
}

export function FamilyNav() {
  const location = useLocation();
  const navigate = useNavigate();
  const viewing = useViewingName();
  const [moreOpen, setMoreOpen] = useState(false);
  const moreButton = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLDivElement>(null);

  const active = (item: FamilyNavItem) => linkActive(item.path, location.pathname, location.search);
  const bar = FAMILY_NAV.filter((i) => i.place === "bar");
  const phoneMore = FAMILY_NAV.filter((i) => i.place !== "bar");
  const rowMore = FAMILY_NAV.filter((i) => i.place === "more");
  const phoneMoreActive = phoneMore.some(active);
  const rowMoreActive = rowMore.some(active);

  const start = (item: FamilyNavItem) => {
    if (item.path !== location.pathname + location.search) navProgress.start();
  };

  // The sheet closes when the page changes, and takes focus when it opens.
  useEffect(() => { setMoreOpen(false); }, [location.pathname, location.search]);
  useEffect(() => {
    if (moreOpen) sheet.current?.querySelector<HTMLElement>("a,button")?.focus();
  }, [moreOpen]);

  const closeSheet = () => {
    setMoreOpen(false);
    moreButton.current?.focus();
  };
  const onSheetKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      closeSheet();
    }
  };

  return (
    <>
      {/* From md: a calm row under the header. */}
      <nav
        aria-label={navCopy["family.nav"].en}
        className="sticky top-[57px] z-40 hidden border-b border-hec-line bg-hec-paper md:top-[65px] md:block"
      >
        <div className="container mx-auto flex flex-wrap items-center gap-x-6 px-4">
          <ul className="flex min-w-0 flex-wrap items-stretch gap-1">
            {FAMILY_NAV.map((item) => {
              const current = active(item);
              return (
                <li key={item.id} className={item.place === "more" ? "hidden xl:block" : undefined}>
                  <Link
                    to={item.path}
                    onClick={() => start(item)}
                    aria-current={current ? "page" : undefined}
                    className={cn(
                      "relative inline-flex min-h-hec-target items-center whitespace-nowrap px-3 py-2 text-hec-small text-hec-ink-soft transition-colors duration-hec-1 ease-hec hover:text-hec-ink",
                      "aria-[current=page]:font-medium aria-[current=page]:text-hec-ink",
                      FOCUS,
                    )}
                  >
                    <NavText k={item.copy} />
                    {current && <span aria-hidden className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-hec-brass" />}
                  </Link>
                </li>
              );
            })}
            <li className="xl:hidden">
              <DropdownMenu modal={false}>
                <DropdownMenuTrigger
                  aria-current={rowMoreActive ? "page" : undefined}
                  className={cn(
                    "relative inline-flex min-h-hec-target items-center gap-2 whitespace-nowrap px-3 py-2 text-left text-hec-small text-hec-ink-soft transition-colors duration-hec-1 ease-hec hover:text-hec-ink",
                    "aria-[current=page]:font-medium aria-[current=page]:text-hec-ink",
                    FOCUS,
                  )}
                >
                  <NavText k="family.more" />
                  <MoreHorizontal className="h-4 w-4 shrink-0" aria-hidden />
                  {rowMoreActive && <span aria-hidden className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-hec-brass" />}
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
                        className={cn("flex min-h-hec-target items-start gap-3 py-2", current && "bg-hec-sunken font-medium")}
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

      {/* Phone: the More sheet over a scrim, above the bar. */}
      {moreOpen && (
        <div className="fixed inset-0 z-[44] bg-hec-scrim/60 md:hidden" onClick={() => setMoreOpen(false)}>
          <div
            ref={sheet}
            id="family-nav-more"
            role="dialog"
            aria-label={navCopy["family.more"].en}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={onSheetKey}
            className="absolute inset-x-4 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] max-h-[70dvh] overflow-y-auto rounded-hec-lg border border-hec-line bg-hec-raised p-2 shadow-hec-3"
          >
            <div className="flex items-start justify-between gap-3 px-3 pb-2 pt-1">
              {viewing ? (
                <div className="min-w-0">
                  <Viewing name={viewing} />
                  <p className="mt-1 text-hec-caption text-hec-ink-soft">
                    {navCopy["family.switchHint"].en}
                    <span lang="vi" className="block">{navCopy["family.switchHint"].vi}</span>
                  </p>
                </div>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={closeSheet}
                aria-label={navCopy["family.close"].en}
                className={cn("inline-flex min-h-hec-target min-w-hec-target shrink-0 items-center justify-center rounded-hec-md text-hec-ink-soft hover:bg-hec-sunken hover:text-hec-ink", FOCUS)}
              >
                <X className="h-5 w-5" aria-hidden />
              </button>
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
                        current && "bg-hec-sunken font-medium",
                        FOCUS,
                      )}
                    >
                      <Icon className="h-5 w-5 shrink-0 text-hec-ink-soft" aria-hidden />
                      <NavText k={item.copy} />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}

      {/* Phone: the bottom bar (DESIGN_SYSTEM s.15). */}
      <nav
        aria-label={navCopy["family.nav"].en}
        className="fixed inset-x-0 bottom-0 z-[45] border-t border-hec-line bg-hec-surface pb-[env(safe-area-inset-bottom)] shadow-hec-2 md:hidden"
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
                    "relative flex min-h-hec-target min-w-hec-target flex-1 flex-col items-center justify-center gap-1 px-1 pb-2 pt-3 text-center text-hec-caption leading-tight text-hec-ink-soft transition-colors duration-hec-1 ease-hec",
                    "aria-[current=page]:font-medium aria-[current=page]:text-hec-ink",
                    FOCUS,
                  )}
                >
                  {current && <span aria-hidden className="absolute left-1/2 top-0 h-0.5 w-6 -translate-x-1/2 rounded-full bg-hec-brass" />}
                  <Icon className="h-5 w-5" aria-hidden />
                  <NavText k={item.copy} />
                </Link>
              </li>
            );
          })}
          <li className="flex min-w-0 flex-1">
            <button
              ref={moreButton}
              type="button"
              onClick={() => setMoreOpen((o) => !o)}
              aria-expanded={moreOpen}
              aria-controls="family-nav-more"
              aria-current={phoneMoreActive ? "page" : undefined}
              className={cn(
                "relative flex min-h-hec-target min-w-hec-target flex-1 flex-col items-center justify-center gap-1 px-1 pb-2 pt-3 text-center text-hec-caption leading-tight transition-colors duration-hec-1 ease-hec",
                phoneMoreActive || moreOpen ? "font-medium text-hec-ink" : "text-hec-ink-soft",
                FOCUS,
              )}
            >
              {phoneMoreActive && <span aria-hidden className="absolute left-1/2 top-0 h-0.5 w-6 -translate-x-1/2 rounded-full bg-hec-brass" />}
              <MoreHorizontal className="h-5 w-5" aria-hidden />
              <NavText k="family.more" />
            </button>
          </li>
        </ul>
      </nav>
    </>
  );
}
