/**
 * The school's mascot, Pip, on the sign-in brand panel (owner, 30 Nov 2026: he replaced the drawn exercise-book
 * mark and is animated everywhere he appears). Decorative: the school's name sits above him, so the picture has no
 * alt text. He pops in once, breathes and now and then hops, within the motion level and the loop limit of
 * PipImage (still at "calm" and "off", and for a device that asks for reduced motion). No storage is written.
 *
 * Loaded only where he is shown (checkpoint 9, KNOWN_ISSUES A41): the brand panel exists from `lg` (1024 px) up, and
 * PipImage brings the animation library with it. A phone, where sign-in speed matters most, never downloads either;
 * a wide screen gets a box of his exact size first, so nothing moves when he arrives.
 */
import { lazy, Suspense, useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";

const PipImage = lazy(() => import("@/components/fx/PipImage").then((m) => ({ default: m.PipImage })));

const SIZE = 176;
// The `lg` breakpoint, where AuthFrame's brand side appears (`hidden ... lg:flex`).
const WIDE = "(min-width: 1024px)";

function subscribe(onChange: () => void) {
  const mq = typeof window !== "undefined" ? window.matchMedia?.(WIDE) : undefined;
  mq?.addEventListener?.("change", onChange);
  return () => mq?.removeEventListener?.("change", onChange);
}
const isWide = () => (typeof window !== "undefined" ? !!window.matchMedia?.(WIDE).matches : false);

export function AuthMark({ className }: { className?: string }) {
  const wide = useSyncExternalStore(subscribe, isWide, () => false);
  const box = <div aria-hidden="true" className={cn("block shrink-0", className)} style={{ width: SIZE, height: SIZE }} />;
  if (!wide) return box;
  return (
    <Suspense fallback={box}>
      <PipImage pose="hello" size={SIZE} className={cn("block", className)} />
    </Suspense>
  );
}
