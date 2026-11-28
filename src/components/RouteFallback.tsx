import { useEffect } from "react";
import { AppLoader } from "@/components/AppLoader";
import { navProgress } from "@/lib/navProgress";

/**
 * The route-level Suspense fallback: the usual loader, and it tells the progress bar a page is still loading.
 * The paper paints at once; the loader's words appear only if the page takes longer than 200 ms, so a page
 * that arrives quickly never flashes a loading screen.
 */
export function RouteFallback() {
  useEffect(() => {
    navProgress.suspend();
    return () => navProgress.resume();
  }, []);
  return <AppLoader delayMs={200} />;
}
