import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";

interface StaleRowsProps {
  /**
   * The rows on screen are NOT the answer to what is asked now (a newer read
   * is on its way, or the typing has not been sent yet). While true the rows
   * are dimmed, marked busy and made inert: no link, no button and no field
   * inside can be pressed, focused or reached by a screen reader.
   */
  stale: boolean;
  children: ReactNode;
  className?: string;
}

/**
 * The one way the people directories show rows that are about to be replaced
 * (Aurelia ADM r2, ruling 1). An admin must never act on a row that belongs
 * to the previous search or the previous filter.
 */
export function StaleRows({ stale, children, className }: StaleRowsProps) {
  const ref = useRef<HTMLDivElement>(null);

  // `inert` is set on the element itself: React 18 does not know the attribute.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (stale) el.setAttribute("inert", "");
    else el.removeAttribute("inert");
  }, [stale]);

  return (
    <div
      ref={ref}
      aria-busy={stale || undefined}
      className={cn(
        "transition-opacity duration-hec-hover ease-hec",
        stale && "pointer-events-none select-none opacity-50",
        className,
      )}
    >
      {children}
    </div>
  );
}
