/**
 * The offline notice while the app stays mounted (Project Aurelia T11 round 2, 29 Nov 2026).
 *
 * Until round 2 App.tsx swapped the WHOLE app for OfflineFallback the moment the browser reported no connection,
 * and useNetworkStatus reloaded the page when it came back: a lesson being recorded, homework being typed and any
 * unsaved form were unmounted. Now a dropped connection only shows this notice above the page; nothing unmounts and
 * nothing reloads. Reads fail and show their own failed states; react-query retries paused reads by itself once
 * the browser is online again. The full OfflineFallback is kept for a cold start with no connection (App.tsx).
 *
 * A small fixed panel at the top (no layout shift), `role="status"`, English with the Vietnamese beneath, a
 * 44 px "Hide" button. When the connection returns it says so for a few seconds, then goes.
 */
import { useEffect, useState } from "react";
import { Wifi, WifiOff, X } from "lucide-react";
import { navCopy } from "@/lib/copy/navigation";

const FOCUS =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring";

/** How long "Back online" stays up. */
const BACK_MS = 4000;

/** The browser's own online flag, followed through its events (no reload, unlike useNetworkStatus). */
export function useOnline(): boolean {
  const [online, setOnline] = useState(() => (typeof navigator === "undefined" ? true : navigator.onLine !== false));
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);
  return online;
}

export function OfflineNotice({ online }: { online: boolean }) {
  // "offline" while there is no connection, "back" for a moment after it returns, else nothing.
  const [phase, setPhase] = useState<"none" | "offline" | "back">(online ? "none" : "offline");
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    if (!online) {
      setPhase("offline");
      setHidden(false);
      return;
    }
    setPhase((p) => (p === "offline" ? "back" : p));
    const t = window.setTimeout(() => setPhase((p) => (p === "back" ? "none" : p)), BACK_MS);
    return () => window.clearTimeout(t);
  }, [online]);

  const showing = phase === "back" || (phase === "offline" && !hidden);
  const title = phase === "back" ? navCopy["offline.back"] : navCopy["offline.title"];
  const body = navCopy["offline.body"];
  const hide = navCopy["offline.hide"];

  return (
    // The live region is always in the page, so a screen reader hears the change when it happens.
    <div
      data-hec-theme="ivory"
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-[calc(0.5rem+env(safe-area-inset-top))] z-[70] flex justify-center px-4"
    >
      {showing && (
        <div className="pointer-events-auto flex w-full max-w-lg items-start gap-3 rounded-hec-lg border border-hec-line bg-hec-raised p-3 text-hec-ink shadow-hec-3">
          {phase === "back" ? (
            <Wifi aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-hec-ink-soft" />
          ) : (
            <WifiOff aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-hec-ink-soft" />
          )}
          <div className="min-w-0 flex-1">
            <p className="text-hec-small font-medium text-hec-ink">
              {title.en}
              <span lang="vi" className="block text-hec-caption font-normal text-hec-ink-soft">{title.vi}</span>
            </p>
            {phase === "offline" && (
              <p className="mt-1 text-hec-caption text-hec-ink-soft">
                {body.en}
                <span lang="vi" className="block">{body.vi}</span>
              </p>
            )}
          </div>
          {phase === "offline" && (
            <button
              type="button"
              onClick={() => setHidden(true)}
              aria-label={hide.en}
              className={`inline-flex min-h-hec-target min-w-hec-target shrink-0 items-center justify-center rounded-hec-md text-hec-ink-soft transition-colors duration-hec-1 ease-hec hover:bg-hec-sunken hover:text-hec-ink ${FOCUS}`}
            >
              <X aria-hidden="true" className="h-5 w-5" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
