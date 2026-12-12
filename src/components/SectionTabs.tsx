import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { motionDur, useMotionLevel, useMotionLocked } from "@/components/fx/motion";
import { useIvory } from "@/hooks/useIvory";
import { cn } from "@/lib/utils";
import { navProgress } from "@/lib/navProgress";
import { memberActive, sectionOfPath, type NavGroup } from "@/lib/navSections";

/**
 * The shared tab strip of a sidebar section: route links to its member pages, so every page keeps
 * its URL. Rendered by Layout above the page, and only when the page belongs to a section with
 * more than one member the role can see.
 *
 * On a narrow phone the strip scrolls sideways; a fade at the edge says there is more (Project
 * Aurelia T11, inventory A4 P3), and the current tab is scrolled into view.
 */
export function SectionTabs({ groups }: { groups: NavGroup[] }) {
  const { pathname, search } = useLocation();
  const ivory = useIvory();
  const section = sectionOfPath(groups, pathname, search);
  const shown = !!section && section.members.length >= 2;

  const scroller = useRef<HTMLDivElement>(null);
  const current = useRef<HTMLAnchorElement>(null);
  const [more, setMore] = useState({ left: false, right: false });
  const level = useMotionLevel();
  const locked = useMotionLocked();
  const still = !ivory || level === "off" || locked;
  const lastSpot = useRef<{ sectionId: string; left: number; width: number } | null>(null);

  useLayoutEffect(() => {
    const strip = scroller.current;
    const tab = current.current;
    if (!shown || !section || !strip || !tab) {
      lastSpot.current = null;
      return;
    }
    const sb = strip.getBoundingClientRect();
    const tb = tab.getBoundingClientRect();
    const spot = { sectionId: section.id, left: tb.left - sb.left + strip.scrollLeft, width: tb.width };
    const from = lastSpot.current;
    lastSpot.current = spot;
    if (!from || from.sectionId !== spot.sectionId || still || spot.width <= 0) return;
    const line = tab.querySelector<HTMLElement>("[data-sec-underline]");
    if (!line || typeof line.animate !== "function") return;
    const dx = from.left - spot.left;
    const sx = from.width / spot.width;
    if (Math.abs(dx) < 0.5 && Math.abs(sx - 1) < 0.01) return;
    line.animate(
      [{ transform: `translateX(${dx}px) scaleX(${sx})` }, { transform: "translateX(0) scaleX(1)" }],
      { duration: motionDur.tab * 1000, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
    );
  }, [shown, section, pathname, search, still]);

  useEffect(() => {
    const el = scroller.current;
    if (!shown || !el) return;
    const update = () =>
      setMore({ left: el.scrollLeft > 4, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
    // The current tab into view without moving the page vertically.
    const tab = current.current;
    // C11 lead (R14-LI-AUTH Minor 2): the current tab clears the edge cue too (48 px each side), never sits dimmed under it.
    const CUE = 48;
    if (tab && (tab.offsetLeft < el.scrollLeft + CUE || tab.offsetLeft + tab.offsetWidth > el.scrollLeft + el.clientWidth - CUE)) {
      el.scrollLeft = Math.max(0, tab.offsetLeft - CUE);
    }
    update();
    el.addEventListener("scroll", update, { passive: true });
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(update) : null;
    ro?.observe(el);
    // C10 lead (R13-LI-AUTH): the labels widen after the fonts arrive, and the box itself may not change size; watch
    // the list too, and look again once the fonts are in, so the fade is there whenever a tab is cut.
    if (el.firstElementChild) ro?.observe(el.firstElementChild);
    let gone = false;
    void (typeof document !== "undefined" && document.fonts ? document.fonts.ready : Promise.resolve()).then(() => { if (!gone) update(); });
    return () => {
      gone = true;
      el.removeEventListener("scroll", update);
      ro?.disconnect();
    };
  }, [shown, pathname, search]);

  if (!section || !shown) return null;

  const fade = ivory ? "from-hec-paper" : "from-background";
  return (
    <nav aria-label={section.label} className={cn("relative -mx-1 mb-4", ivory ? "border-b border-hec-line" : "border-b border-border/60")}>
      <div ref={scroller} className="overflow-x-auto px-1 scrollbar-hide">
        {/* C10 lead (R13-TEACHER N8): one strip style. In Ivory the section strip is drawn as the kit's UnderlineTabs
            (24 px apart, 4 px padding, medium weight, the brass line under the current one), so a page with its own tabs
            under this strip shows two strips of one kind. */}
        <ul className={cn("flex min-w-max", ivory ? "gap-x-6" : "gap-1")}>
          {section.members.map((m) => {
            const active = memberActive(m, pathname, search);
            return (
              <li key={m.path}>
                <Link
                  ref={active ? current : undefined}
                  to={m.path}
                  aria-current={active ? "page" : undefined}
                  onClick={() => { if (!active) navProgress.start(); }}
                  className={cn(
                    ivory
                      ? cn(
                          "relative inline-flex min-h-hec-target items-center whitespace-nowrap rounded-hec-sm px-1 text-hec-small font-medium transition-colors duration-hec-hover ease-hec focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-hec-ring",
                          active ? "text-hec-ink" : "text-hec-ink-soft hover:text-hec-ink",
                        )
                      : cn(
                          "inline-flex min-h-[44px] items-center whitespace-nowrap border-b-2 px-4 text-sm transition-colors focus-premium",
                          active ? "border-blue-600 font-medium text-blue-700 dark:text-blue-300" : "border-transparent text-muted-foreground hover:text-foreground",
                        ),
                  )}
                >
                  {m.label}
                  {ivory && active ? (
                    <span data-sec-underline aria-hidden="true" className="absolute inset-x-0 bottom-0 h-0.5 origin-left rounded-full bg-hec-brass" />
                  ) : null}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
      {/* The scroll cue: a fade over the clipped edge, only while there is more that way. */}
      {/* C11 lead (R14-LI-AUTH Minor 2): the fade alone could fall on the 24 px gap between two labels and show nothing; a
          chevron in the fade says "more this way" wherever the cut falls. Decorative: every tab is a link the keyboard reaches. */}
      {more.left && (
        <div aria-hidden className={cn("pointer-events-none absolute inset-y-0 left-0 flex w-10 items-center justify-start bg-gradient-to-r to-transparent", fade)}>
          <ChevronLeft className={cn("h-4 w-4", ivory ? "text-hec-ink-soft" : "text-muted-foreground")} />
        </div>
      )}
      {more.right && (
        <div aria-hidden className={cn("pointer-events-none absolute inset-y-0 right-0 flex w-12 items-center justify-end bg-gradient-to-l from-50% to-transparent", fade)}>
          <ChevronRight className={cn("h-4 w-4", ivory ? "text-hec-ink-soft" : "text-muted-foreground")} />
        </div>
      )}
    </nav>
  );
}
