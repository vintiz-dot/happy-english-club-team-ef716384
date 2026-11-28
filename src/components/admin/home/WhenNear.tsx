/**
 * Admin home: mounts its children only once the place they will occupy comes
 * within 200 px below the bottom of the screen, and keeps them mounted after.
 * Until then it shows `placeholder`, shaped like the content.
 *
 * Round 4: the margin was one whole screen-height, which on any desktop
 * viewport reached the figures at load, so the deferral did nothing there
 * (R3 minor). With 200 px, the figures' reads (the counts, calculate-payroll
 * for "Collected") and their four realtime listeners start only when the admin
 * scrolls towards them, on a desktop as on a phone; on a screen tall enough to
 * show them at load they mount at load, as they must. The placeholder is the
 * figures' own skeleton, so the swap happens just below the fold, not in view.
 *
 * Without IntersectionObserver (very old browsers) the children mount at once.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";

/** How far below the screen's bottom edge the content starts to mount. */
const AHEAD = "0px 0px 200px 0px";

export function WhenNear({ children, placeholder }: { children: ReactNode; placeholder: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(() => typeof window === "undefined" || !("IntersectionObserver" in window));

  useEffect(() => {
    if (near) return;
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setNear(true);
          observer.disconnect();
        }
      },
      { rootMargin: AHEAD },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [near]);

  return <div ref={ref} className="min-w-0">{near ? children : placeholder}</div>;
}
