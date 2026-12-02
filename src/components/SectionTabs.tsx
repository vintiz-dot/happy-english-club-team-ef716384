import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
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

  useEffect(() => {
    const el = scroller.current;
    if (!shown || !el) return;
    const update = () =>
      setMore({ left: el.scrollLeft > 4, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
    // The current tab into view without moving the page vertically.
    const tab = current.current;
    if (tab && (tab.offsetLeft < el.scrollLeft || tab.offsetLeft + tab.offsetWidth > el.scrollLeft + el.clientWidth)) {
      el.scrollLeft = Math.max(0, tab.offsetLeft - 16);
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
        <ul className="flex min-w-max gap-1">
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
                    "inline-flex min-h-[44px] items-center whitespace-nowrap border-b-2 px-4 text-sm transition-colors",
                    ivory
                      ? "text-hec-small focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-hec-ring"
                      : "focus-premium",
                    active
                      ? cn("font-medium", ivory ? "border-hec-brass text-hec-ink" : "border-blue-600 text-blue-700 dark:text-blue-300")
                      : cn("border-transparent", ivory ? "text-hec-ink-soft hover:text-hec-ink" : "text-muted-foreground hover:text-foreground"),
                  )}
                >
                  {m.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
      {/* The scroll cue: a fade over the clipped edge, only while there is more that way. */}
      {more.left && <div aria-hidden className={cn("pointer-events-none absolute inset-y-0 left-0 w-8 bg-gradient-to-r to-transparent", fade)} />}
      {more.right && <div aria-hidden className={cn("pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l to-transparent", fade)} />}
    </nav>
  );
}
