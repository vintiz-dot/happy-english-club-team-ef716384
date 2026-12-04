/**
 * Sign-in's first paint (Project Aurelia C12, KNOWN_ISSUES A41). index.html carries the sign-in page's first screen
 * as HTML (rendered at build time from the real page, scripts/vite/prerender-sign-in.mjs); the inline script in the
 * head marks the page (`html[data-hec-first-paint]`) on the sign-in address with no saved session, and index.css
 * shows that HTML as a layer over the app until the real page is there. This removes it: when the sign-in frame
 * mounts (its own layout effect, before the browser paints, so the two never show together), when any other page
 * or the offline or error screen is drawn, and nowhere else. Safe to call any number of times, and in a test.
 */
export const FIRST_PAINT_ID = "hec-first-paint";

export function dropFirstPaint(): void {
  if (typeof document === "undefined") return;
  document.getElementById(FIRST_PAINT_ID)?.remove();
  document.documentElement.removeAttribute("data-hec-first-paint");
}

/** The addresses the first paint stands for: the sign-in page, and the bare address that is sent to it. */
export function isFirstPaintPath(pathname: string): boolean {
  return pathname === "/auth" || pathname === "/auth/" || pathname === "/";
}
