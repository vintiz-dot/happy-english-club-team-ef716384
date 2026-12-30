/**
 * The full-screen wait: route-level Suspense, the startup guard, and the
 * access check.
 *
 * This is the one people see most often without realising it — every
 * navigation to a lazily-loaded page passes through here — so it is the
 * one most worth getting right.
 *
 * Aurelia (AUTH): the paper, the school mark, the name, what is happening in
 * words (English with the Vietnamese beneath) and one still hairline with a
 * brass mark at its start. Round 2: the line no longer grows towards "almost
 * done" (it measured nothing); nothing spins, nothing loops.
 * The block has a fixed size and sits in the middle of the screen, so nothing
 * shifts when the app appears. With `delayMs` the paper paints at once and the
 * words fade in only if the wait lasts that long, so a fast page never flashes
 * a loader. Motion level "off" (or reduced motion) draws the line still.
 *
 * It can render before any layout and outside the theme scope, so it carries
 * the theme attribute itself and imports no router or auth.
 */
import { useEffect, useState } from "react";
import { shellCopy } from "@/lib/copy/shell";
import { useMotionLevel } from "@/components/fx/motion";
import { SchoolMark } from "@/components/auth/SchoolMark";

/**
 * The three callers' words, and only those: StartupGuard ("Initializing"), ProtectedRoute ("Verifying
 * access"), RouteFallback (the default). A new caller adds its key here with its Vietnamese, so no English
 * reaches the screen with a Vietnamese line that does not translate it.
 */
type LoaderMessage = "Loading" | "Initializing" | "Verifying access";

interface AppLoaderProps {
  message?: LoaderMessage;
  /** Show the words only after this many milliseconds (the paper paints at once). Default 0. */
  delayMs?: number;
}

function loaderWords(message: LoaderMessage): { en: string; vi: string } {
  if (message === "Initializing") return shellCopy["load.starting"];
  if (message === "Verifying access") return shellCopy["load.access"];
  return shellCopy["load.default"];
}

export function AppLoader({ message = "Loading", delayMs = 0 }: AppLoaderProps) {
  const level = useMotionLevel();
  const still = level === "off";
  const [shown, setShown] = useState(delayMs <= 0);

  useEffect(() => {
    if (delayMs <= 0) return;
    const t = window.setTimeout(() => setShown(true), delayMs);
    return () => window.clearTimeout(t);
  }, [delayMs]);

  const words = loaderWords(message);

  return (
    <div data-hec-theme="ivory" className="grid min-h-svh w-full place-items-center bg-hec-paper px-6 text-hec-ink">
      <div
        role="status"
        aria-live="polite"
        className="flex w-64 max-w-full flex-col items-center text-center"
        style={{
          opacity: shown ? 1 : 0,
          transition: still ? "none" : "opacity var(--hec-motion-hover, 140ms) var(--hec-ease, ease-out)",
        }}
      >
        {/* C1 (R2-AUTH Minor 6): the same school mark as the sign-in page and the other system screens. */}
        <SchoolMark />
        <p className="mt-4 font-display text-hec-h3 font-medium text-hec-ink">Happy English Club</p>
        <p className="mt-1 text-hec-small text-hec-ink-soft">
          <span className={still ? "block" : "hec-shimmer-text block"}>{words.en}</span>
          <span lang="vi" className="block text-hec-caption">
            {words.vi}
          </span>
        </p>
        {/* One short, still brass rule centred under the words: the app measures no progress, so none is drawn. Round 3
            (R2-AUTH Minor 5): no track behind it, which read as a progress bar stuck at a quarter. */}
        <span aria-hidden="true" className="mt-5 block h-0.5 w-10 rounded-full bg-hec-brass" />
      </div>
    </div>
  );
}
