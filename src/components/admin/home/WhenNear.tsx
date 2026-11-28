/**
 * Admin home: mounts its children only once the place they will occupy comes
 * near the screen (one screen-height ahead), and keeps them mounted after.
 * Until then it shows `placeholder`, shaped like the content, so the page does
 * not jump. Used for the parts below the fold, so their reads (and realtime
 * listeners) start only when the admin scrolls towards them.
 *
 * Without IntersectionObserver (very old browsers) the children mount at once.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";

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
      { rootMargin: "100% 0px 100% 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [near]);

  return <div ref={ref} className="min-w-0">{near ? children : placeholder}</div>;
}
