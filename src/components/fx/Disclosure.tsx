/**
 * Disclosure - content that opens and closes in place (Aurelia contract s.5).
 *
 * The height is revealed by animating `grid-template-rows` from 0fr to 1fr in
 * CSS (`motionDur.tab`), so nothing is measured and nothing re-renders per
 * frame. The content stays in the DOM; while closed it is `inert` and
 * `aria-hidden`, so it cannot be focused, clicked or read.
 *
 *   full and calm  the height eases open and shut, the content fades
 *   off            open and shut at once (also under the OS reduced-motion request)
 *
 * The trigger is the caller's: give it `aria-expanded={open}` and
 * `aria-controls` = this Disclosure's `id`.
 *
 *   <button aria-expanded={open} aria-controls="more-1" onClick={() => setOpen(!open)}>More</button>
 *   <Disclosure id="more-1" open={open}>...</Disclosure>
 */
import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { motionDur, useMotionLevel } from "./motion";

export interface DisclosureProps {
  open: boolean;
  children: ReactNode;
  /** for the trigger's aria-controls */
  id?: string;
  className?: string;
  /** classes for the inner content box */
  contentClassName?: string;
}

export function Disclosure({ open, children, id, className, contentClassName }: DisclosureProps) {
  const level = useMotionLevel();
  const inner = useRef<HTMLDivElement>(null);
  const instant = level === "off";

  // `inert` set on the element itself: React 18 does not know the attribute
  useEffect(() => {
    const el = inner.current;
    if (!el) return;
    if (open) el.removeAttribute("inert");
    else el.setAttribute("inert", "");
  }, [open]);

  const duration = instant ? "0s" : `${motionDur.tab}s`;
  return (
    <div
      id={id}
      className={cn(
        "grid ease-hec motion-reduce:transition-none",
        "transition-[grid-template-rows]",
        className,
      )}
      style={{ gridTemplateRows: open ? "1fr" : "0fr", transitionDuration: duration }}
    >
      <div
        ref={inner}
        aria-hidden={open ? undefined : true}
        className={cn("min-h-0 overflow-hidden transition-opacity ease-hec motion-reduce:transition-none", open ? "opacity-100" : "opacity-0", contentClassName)}
        style={{ transitionDuration: duration }}
      >
        {children}
      </div>
    </div>
  );
}
