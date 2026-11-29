/**
 * DrawOncePerDay - lets the marks inside it draw on the day's first arrival only (Aurelia STU-HOME round 5,
 * R4-STUDENT-HOME finding 7; MOTION_SYSTEM s.6: nothing replays on a re-mount with unchanged data).
 *
 * The young ribbon's ring, the path's done ticks and the finish card's Seal / tick drew from nothing on EVERY visit
 * and tab return. Inside this wrapper they draw on the first arrival of the Hanoi day, per signed-in person, per
 * child (the `scope` carries the child's id); every later visit that day shows them already drawn.
 *
 * Memory: the fx kit's own first-arrival record (`useFirstArrival` in fx/Arrive.tsx, localStorage key
 * `hec-arrived:<user>:<scope>`, the date only, no name). No storage key of this package's own. With storage blocked
 * the marks are shown drawn (no draw rather than one on every visit), as the fx kit decides.
 *
 * How: on a later visit the children render inside `AnimatePresence initial={false}`, which framer-motion uses to
 * start every motion element present on the first render at its `animate` values (no initial draw). A value that
 * changes AFTER the mount (a new tick, a ring that grows) still moves as before. Presentation only.
 */
import type { ReactNode } from "react";
import { AnimatePresence } from "framer-motion";
import { useFirstArrival } from "@/components/fx/Arrive";

export function DrawOncePerDay({
  scope,
  userId,
  children,
}: {
  /** what is drawn and for which child, e.g. `young-ribbon:<studentId>` */
  scope: string;
  userId: string | null | undefined;
  children: ReactNode;
}) {
  const first = useFirstArrival(`draw:${scope}`, userId);
  if (first) return <>{children}</>;
  return (
    <AnimatePresence initial={false}>
      <span key="drawn" className="contents">
        {children}
      </span>
    </AnimatePresence>
  );
}
