/**
 * TabIndicator - the one moving brass underline of a tab row (Aurelia contract s.5).
 *
 * Render it inside EVERY tab (a `relative` element), with the same `layoutId`
 * for the whole row and `active` true on the selected tab only: framer-motion
 * moves the single 2 px line from the old tab to the new one on the `snappy`
 * spring. The selected state itself must be carried by the tab
 * (`aria-selected`, Radix's `data-state`), never by this line alone.
 *
 *   full and calm  the line moves (a tab marker confirms the choice; calm keeps it)
 *   off            the line jumps to the new tab
 *
 *   <button role="tab" aria-selected={on} className="relative ...">
 *     Overview <TabIndicator layoutId="family-tabs" active={on} />
 *   </button>
 *
 * Use one `layoutId` per tab row on a screen: two rows sharing one would pass
 * the line between them.
 */
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { snappy, useMotionLevel } from "./motion";

export interface TabIndicatorProps {
  /** shared by every tab of ONE row */
  layoutId: string;
  /** true on the selected tab */
  active: boolean;
  className?: string;
}

export function TabIndicator({ layoutId, active, className }: TabIndicatorProps) {
  const level = useMotionLevel();
  if (!active) return null;
  return (
    <motion.span
      aria-hidden="true"
      layoutId={layoutId}
      className={cn("pointer-events-none absolute inset-x-0 -bottom-px block h-[2px] rounded-full bg-hec-brass", className)}
      transition={level === "off" ? { duration: 0 } : snappy}
    />
  );
}
