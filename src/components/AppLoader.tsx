/**
 * The full-screen wait: route-level Suspense, the startup guard, and the
 * access check.
 *
 * This is the one people see most often without realising it — every
 * navigation to a lazily-loaded page passes through here — so it is the
 * one most worth getting right.
 *
 * Aurelia (AUTH): the paper, the school mark, the name, what is happening in
 * words (English with the Vietnamese beneath) and one thin brass line that
 * grows once towards the right and then waits: nothing spins, nothing loops.
 * The block has a fixed size and sits in the middle of the screen, so nothing
 * shifts when the app appears. With `delayMs` the paper paints at once and the
 * words fade in only if the wait lasts that long, so a fast page never flashes
 * a loader. Motion level "off" (or reduced motion) draws the line still.
 *
 * It can render before any layout and outside the theme scope, so it carries
 * the theme attribute itself and imports no router or auth.
 */
import { useEffect, useState } from "react";
import { authCopy } from "@/lib/copy/auth";
import { useMotionLevel } from "@/components/fx/motion";

interface AppLoaderProps {
  message?: string;
  /** Show the words only after this many milliseconds (the paper paints at once). Default 0. */
  delayMs?: number;
}

/** The callers' words (StartupGuard, ProtectedRoute, Suspense), said plainly in both languages. */
function loaderWords(message: string): { en: string; vi: string } {
  if (message === "Initializing") return authCopy["load.starting"];
  if (message === "Verifying access") return authCopy["load.access"];
  if (message === "Loading") return authCopy["load.default"];
  return { en: message, vi: authCopy["load.default"].vi };
}

export function AppLoader({ message = "Loading", delayMs = 0 }: AppLoaderProps) {
  const level = useMotionLevel();
  const still = level === "off";
  const [shown, setShown] = useState(delayMs <= 0);
  const [grown, setGrown] = useState(false);

  useEffect(() => {
    if (delayMs <= 0) return;
    const t = window.setTimeout(() => setShown(true), delayMs);
    return () => window.clearTimeout(t);
  }, [delayMs]);

  useEffect(() => {
    if (!shown || still) return;
    // One frame later, so the line starts short and grows once.
    const raf = window.requestAnimationFrame(() => setGrown(true));
    return () => window.cancelAnimationFrame(raf);
  }, [shown, still]);

  const words = loaderWords(message);

  return (
    <div data-hec-theme="ivory" className="grid min-h-screen w-full place-items-center bg-hec-paper px-6 text-hec-ink">
      <div
        role="status"
        aria-live="polite"
        className="flex w-64 max-w-full flex-col items-center text-center"
        style={{
          opacity: shown ? 1 : 0,
          transition: still ? "none" : "opacity var(--hec-motion-hover, 140ms) var(--hec-ease, ease-out)",
        }}
      >
        <img
          src="/favicon.jpg"
          alt=""
          width={48}
          height={48}
          className="h-12 w-12 rounded-full border border-hec-line bg-hec-raised object-cover"
        />
        <p className="mt-4 font-display text-hec-h3 font-medium text-hec-ink">Happy English Club</p>
        <p className="mt-1 text-hec-small text-hec-ink-soft">
          <span className="block">{words.en}</span>
          <span lang="vi" className="block text-hec-caption">
            {words.vi}
          </span>
        </p>
        <span aria-hidden="true" className="mt-5 block h-0.5 w-40 overflow-hidden rounded-full bg-hec-line">
          <span
            className="block h-full w-full origin-left rounded-full bg-hec-brass"
            style={{
              transform: `scaleX(${still ? 0.4 : grown ? 0.9 : 0.08})`,
              transition: still ? "none" : "transform 6s cubic-bezier(0.22, 1, 0.36, 1)",
            }}
          />
        </span>
      </div>
    </div>
  );
}
