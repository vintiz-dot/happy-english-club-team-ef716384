/**
 * What the app shows when it STARTS with no connection (App.tsx renders it instead of the app on a cold
 * start only; going offline later shows OfflineNotice and keeps the page).
 *
 * Aurelia (AUTH): it says what is true, in English with the Vietnamese beneath: the device is offline, and
 * when the connection returns the page reloads by itself at the same address (App.tsx does that on the
 * browser's `online` event).
 * "Try again" never leaves the address: while the device is still offline it only says so, instead of
 * reloading into the browser's own offline page; once a connection is reported it reloads the same URL.
 *
 * It renders outside the router and the theme scope, so it carries the theme attribute itself and uses
 * plain elements (no router, no auth, no theme-aware primitives).
 */
import { useLayoutEffect, useState } from "react";
import { dropFirstPaint } from "@/lib/firstPaint";
import { WifiOff, RefreshCw } from "lucide-react";
import { shellCopy } from "@/lib/copy/shell";
// the one focus-ring recipe (round 3, R2-AUTH Minor 12); ivory.ts imports nothing, so this screen stays standalone
import { FOCUS } from "@/components/student/nova/ivory";
// router-free and theme-free (React and `cn` only), so it can render here
import { SchoolName } from "@/components/auth/SchoolMark";

export function OfflineFallback() {
  const [stillOffline, setStillOffline] = useState(false);
  const [tries, setTries] = useState(0);
  // C12 (A41): the offline screen is shown, never hidden under sign-in's HTML first paint.
  useLayoutEffect(() => {
    dropFirstPaint();
  }, []);

  const handleRetry = () => {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      setStillOffline(true);
      setTries((n) => n + 1);
      return;
    }
    window.location.reload();
  };

  const title = shellCopy["offline.title"];
  const body = shellCopy["offline.body"];
  const retry = shellCopy["offline.retry"];
  const still = shellCopy["offline.still"];

  return (
    <div data-hec-theme="ivory" className="grid min-h-svh place-items-center bg-hec-paper px-4 py-8 text-hec-ink">
      <main className="w-full max-w-md space-y-6">
        {/* C1: the school's mark and name, as on every front-door and system screen (the picture stays out of the
            way if it cannot load offline; the name still says whose screen this is). */}
        <div className="border-b border-hec-line pb-6">
          <SchoolName size="sm" />
        </div>
        <span className="flex h-12 w-12 items-center justify-center rounded-full border border-hec-line bg-hec-sunken">
          <WifiOff aria-hidden="true" className="h-6 w-6 text-hec-ink-soft" />
        </span>
        <div className="space-y-3">
          <h1 className="font-display text-hec-h1 font-medium text-hec-ink [text-wrap:balance]">
            <span className="block">{title.en}</span>
            <span lang="vi" className="mt-1 block font-sans text-hec-small font-normal text-hec-ink-soft">
              {title.vi}
            </span>
          </h1>
          <p className="text-hec-body text-hec-ink-soft">
            <span className="block">{body.en}</span>
            <span lang="vi" className="mt-1 block text-hec-small">
              {body.vi}
            </span>
          </p>
        </div>
        <button
          type="button"
          onClick={handleRetry}
          className={`inline-flex min-h-hec-target w-full items-center justify-center gap-2 rounded-hec-md bg-hec-action px-6 py-2 text-hec-body font-medium text-hec-on-action shadow-hec-action transition-colors duration-hec-hover ease-hec hover:bg-hec-action/90 sm:w-auto ${FOCUS}`}
        >
          <RefreshCw aria-hidden="true" className="h-4 w-4 shrink-0" />
          <span className="text-left">
            <span className="block">{retry.en}</span>
            <span lang="vi" className="block text-hec-caption font-normal">
              {retry.vi}
            </span>
          </span>
        </button>
        <p key={tries} role="status" aria-live="polite" className={`text-hec-small text-hec-ink-soft ${stillOffline ? "motion-safe:animate-hec-shake" : ""}`}>
          {stillOffline ? (
            <>
              <span className="block">{still.en}</span>
              <span lang="vi" className="block text-hec-caption">
                {still.vi}
              </span>
            </>
          ) : null}
        </p>
      </main>
    </div>
  );
}
