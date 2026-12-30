import * as React from "react";
import * as TabsPrimitive from "@radix-ui/react-tabs";
import { cn } from "@/lib/utils";
import { motionDur, useMotionLevel, useMotionLocked } from "@/components/fx/motion";
import { FOCUS } from "./shared";

/** One tab of the strip. */
export interface UnderlineTabItem {
  value: string;
  /** Short label: one or two words. */
  label: React.ReactNode;
  /** An optional count after the label ("Unpaid 4"). Tabular, quiet. */
  count?: number;
  /** Says what the count counts ("3 unread"), so it is not read against another figure. */
  countSuffix?: string;
  disabled?: boolean;
}

export interface UnderlineTabsProps
  extends Omit<React.ComponentPropsWithoutRef<typeof TabsPrimitive.Root>, "value" | "defaultValue" | "onValueChange"> {
  items: UnderlineTabItem[];
  /** Controlled value. */
  value?: string;
  /** Uncontrolled start. Default: the first item. */
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  /** The tab list's accessible name ("Payroll views"). */
  label: string;
  /** Classes for the tab strip. */
  listClassName?: string;
  /** `UnderlineTabsContent` panels. */
  children?: React.ReactNode;
}

/**
 * Tabs with one brass underline that moves between them, within the
 * `--hec-motion-tab` 200 ms budget. Under reduced motion or motion level
 * "off" the underline simply appears under the new tab.
 *
 * The move is a FLIP with the Web Animations API (checkpoint 9, KNOWN_ISSUES A41): the underline is drawn
 * under the new tab and starts from where the old one was. It used framer-motion's shared `layoutId`, which
 * put the whole animation library on the critical path of every page with tabs, sign-in included. Keyboard: arrows move,
 * as Radix gives it. Hairline under the strip; no pill, no fill.
 */
export const UnderlineTabs = React.forwardRef<React.ElementRef<typeof TabsPrimitive.Root>, UnderlineTabsProps>(
  ({ items, value, defaultValue, onValueChange, label, listClassName, className, children, ...rest }, ref) => {
    const [inner, setInner] = React.useState<string | undefined>(defaultValue ?? items[0]?.value);
    const active = value ?? inner;
    const stripRef = React.useRef<HTMLDivElement>(null);
    const activeTabRef = React.useRef<HTMLButtonElement>(null);
    const level = useMotionLevel();
    const locked = useMotionLocked();
    const still = level === "off" || locked;
    const [edges, setEdges] = React.useState<{ left: boolean; right: boolean }>({ left: false, right: false });
    // Where the underline was (in the strip's own coordinates, so a scroll of the strip does not count as a move).
    const lastSpot = React.useRef<{ left: number; width: number } | null>(null);

    const updateEdges = React.useCallback(() => {
      const strip = stripRef.current;
      if (!strip) return;
      const maxScroll = strip.scrollWidth - strip.clientWidth;
      const left = strip.scrollLeft > 2;
      const right = maxScroll - strip.scrollLeft > 2;
      setEdges((prev) => (prev.left === left && prev.right === right ? prev : { left, right }));
    }, []);

    React.useLayoutEffect(() => {
      const strip = stripRef.current;
      const tab = activeTabRef.current;
      if (!strip || !tab) {
        lastSpot.current = null;
        return;
      }
      const sb = strip.getBoundingClientRect();
      const tb = tab.getBoundingClientRect();
      const spot = { left: tb.left - sb.left + strip.scrollLeft, width: tb.width };
      const from = lastSpot.current;
      lastSpot.current = spot;
      if (!from || still || spot.width <= 0) return;
      const line = tab.querySelector<HTMLElement>("[data-underline]");
      if (!line || typeof line.animate !== "function") return;
      const dx = from.left - spot.left;
      const sx = from.width / spot.width;
      if (Math.abs(dx) < 0.5 && Math.abs(sx - 1) < 0.01) return;
      // ease-out with a slight settle, the feel of fx/motion's `snappy` spring without the library
      line.animate(
        [{ transform: `translateX(${dx}px) scaleX(${sx})` }, { transform: "translateX(0) scaleX(1)" }],
        { duration: motionDur.tab * 1000, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
      );
    }, [active, still]);

    // Keep the remembered spot current while this tab stays chosen (R10-LI-AUTH): a resize, a font arriving or the
    // labels changing (a count) moves the tab, and the next glide must start where the line is now, not where it was.
    React.useEffect(() => {
      const strip = stripRef.current;
      const tab = activeTabRef.current;
      if (!strip || !tab || typeof ResizeObserver === "undefined") return;
      const remember = () => {
        const sb = strip.getBoundingClientRect();
        const tb = tab.getBoundingClientRect();
        if (tb.width > 0) lastSpot.current = { left: tb.left - sb.left + strip.scrollLeft, width: tb.width };
      };
      const observer = new ResizeObserver(remember);
      observer.observe(strip);
      // Every tab, not only the chosen one: a neighbour growing (a count arriving) moves the chosen tab without
      // resizing it (R11-LI-AUTH: the glide could still start from a stale place).
      strip.querySelectorAll<HTMLElement>('[role="tab"]').forEach((t) => observer.observe(t));
      return () => observer.disconnect();
    }, [active, items.length]);

    React.useLayoutEffect(() => {
      const strip = stripRef.current;
      const tab = activeTabRef.current;
      if (!strip || !tab) return;

      // A deep link or a narrower window can hide the selected tab. Move only
      // the tab strip, without moving keyboard focus or scrolling the page.
      const revealTab = () => {
        const bounds = strip.getBoundingClientRect();
        const selected = tab.getBoundingClientRect();
        if (selected.left < bounds.left || selected.width > bounds.width) {
          strip.scrollLeft += selected.left - bounds.left;
        } else if (selected.right > bounds.right) {
          strip.scrollLeft += selected.right - bounds.right;
        }
        updateEdges();
      };
      revealTab();
      if (typeof ResizeObserver === "undefined") {
        window.addEventListener("resize", revealTab);
        return () => window.removeEventListener("resize", revealTab);
      }
      const observer = new ResizeObserver(revealTab);
      observer.observe(strip);
      observer.observe(tab);
      return () => observer.disconnect();
    }, [active, updateEdges]);

    return (
      <TabsPrimitive.Root
        ref={ref}
        value={active}
        onValueChange={(next) => {
          if (value === undefined) setInner(next);
          onValueChange?.(next);
        }}
        className={cn("min-w-0", className)}
        {...rest}
      >
          <TabsPrimitive.List
            ref={stripRef}
            aria-label={label}
            onScroll={updateEdges}
            className={cn(
              "flex min-w-0 gap-x-4 overflow-x-auto overflow-y-hidden shadow-[inset_0_-1px_0_0_hsl(var(--hec-line))] [scrollbar-width:thin] sm:gap-x-5",
              edges.left && edges.right && "[mask-image:linear-gradient(to_right,transparent,black_20px,black_calc(100%-24px),transparent)]",
              edges.left && !edges.right && "[mask-image:linear-gradient(to_right,transparent,black_20px)]",
              !edges.left && edges.right && "[mask-image:linear-gradient(to_right,black_calc(100%-24px),transparent)]",
              listClassName,
            )}
          >
            {items.map((item) => {
              const selected = item.value === active;
              return (
                <TabsPrimitive.Trigger
                  ref={selected ? activeTabRef : undefined}
                  key={item.value}
                  value={item.value}
                  disabled={item.disabled}
                  className={cn(
                    "relative inline-flex min-h-hec-target shrink-0 items-center gap-2 whitespace-nowrap rounded-hec-sm px-1 text-hec-small font-medium text-hec-ink-soft transition-colors duration-hec-hover ease-hec hover:text-hec-ink disabled:cursor-not-allowed disabled:opacity-50 data-[state=active]:text-hec-ink",
                    FOCUS,
                    "focus-visible:outline-offset-[-2px]",
                  )}
                >
                  <span>{item.label}</span>
                  {item.count !== undefined ? (
                    <span className="tabular-nums text-hec-ink-faint">{item.count.toLocaleString("en-US")}{item.countSuffix ? ` ${item.countSuffix}` : ""}</span>
                  ) : null}
                  {selected ? (
                    <span aria-hidden="true" data-underline className="absolute inset-x-0 bottom-0 h-0.5 origin-left rounded-full bg-hec-brass" />
                  ) : null}
                </TabsPrimitive.Trigger>
              );
            })}
          </TabsPrimitive.List>
        {children}
      </TabsPrimitive.Root>
    );
  },
);
UnderlineTabs.displayName = "UnderlineTabs";

/** One panel. Shown when its `value` is the active tab. */
export const UnderlineTabsContent = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Content>
>(({ className, ...rest }, ref) => (
  <TabsPrimitive.Content ref={ref} className={cn("mt-6 min-w-0 rounded-hec-sm", FOCUS, className)} {...rest} />
));
UnderlineTabsContent.displayName = "UnderlineTabsContent";
