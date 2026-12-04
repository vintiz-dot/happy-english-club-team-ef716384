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

/** Is the HTML first paint in this page and switched on (the head script marked it)? */
export function firstPaintShown(): boolean {
  if (typeof document === "undefined") return false;
  return document.documentElement.hasAttribute("data-hec-first-paint") && !!document.getElementById(FIRST_PAINT_ID);
}

/** Where the build lists sign-in's own chunks (scripts/vite/preload-sign-in.mjs, SIGN_IN_PRELOAD_META). */
export const SIGN_IN_PRELOAD_META = "hec-sign-in-preload";
/** And the bare address's page, which a signed-out visit to "/" loads before it is sent to sign-in (HOME_PRELOAD_META). */
export const HOME_PRELOAD_META = "hec-home-preload";

/** Does this browser report its first contentful paint (Chrome, Edge, Safari 14.1+, Firefox 84+)? */
function paintTimingSupported(): boolean {
  try {
    return typeof PerformanceObserver !== "undefined" && (PerformanceObserver.supportedEntryTypes ?? []).includes("paint");
  } catch {
    return false;
  }
}

/** Has the first contentful paint already been reported (for a browser that ignores `buffered`)? */
function alreadyPainted(): boolean {
  try {
    return typeof performance !== "undefined" && performance.getEntriesByName("first-contentful-paint").length > 0;
  } catch {
    return false;
  }
}

/**
 * C16 (A41): the app's code waits for the sign-in screen to be on screen. With the layer shown, this resolves in the
 * task after the browser reports its first contentful paint (reported once the frame is presented: a frame callback
 * comes before that, and on a slow first frame the app's files used to finish before the screen showed), and only
 * then are sign-in's chunks preloaded and the app imported. So nothing the app needs competes with the stylesheet, the
 * font and the mark the screen paints with, and a measurement of the first paint never waits for 200 kB of JavaScript.
 * A browser without paint timing waits for the next frame instead. A tab in the background paints nothing: a timer
 * starts it after `maxWaitMs`. Without the layer (every other page, anyone signed in) it resolves at once and preloads
 * nothing: the head script preloaded the app as the page began (preload-sign-in.mjs, `hec-app-preload`).
 */
export function afterFirstPaint(maxWaitMs = 1000): Promise<void> {
  if (!firstPaintShown() || typeof window === "undefined") return Promise.resolve();
  const byPaint = paintTimingSupported();
  if (!byPaint && typeof window.requestAnimationFrame !== "function") return Promise.resolve();
  return new Promise((resolve) => {
    let done = false;
    let observer: PerformanceObserver | null = null;
    const go = () => {
      if (done) return;
      done = true;
      try { observer?.disconnect(); } catch { /* */ }
      if (window.location?.pathname === "/") preloadModules(HOME_PRELOAD_META);
      preloadModules(SIGN_IN_PRELOAD_META);
      resolve();
    };
    const soon = () => window.setTimeout(go, 0);
    if (byPaint && alreadyPainted()) {
      soon();
    } else if (byPaint) {
      try {
        observer = new PerformanceObserver((list) => {
          if (list.getEntriesByName("first-contentful-paint").length) soon();
        });
        // buffered: the paint may already have happened before this module ran.
        observer.observe({ type: "paint", buffered: true });
      } catch {
        if (typeof window.requestAnimationFrame === "function") window.requestAnimationFrame(soon);
        else soon();
      }
    } else {
      window.requestAnimationFrame(soon);
    }
    window.setTimeout(go, maxWaitMs);
  });
}

/** Adds `<link rel="modulepreload">` for each file a build meta tag lists (comma-separated). */
export function preloadModules(metaName: string): number {
  if (typeof document === "undefined") return 0;
  const meta = document.querySelector(`meta[name="${metaName}"]`);
  const files = (meta?.getAttribute("content") ?? "").split(",").filter(Boolean);
  for (const href of files) {
    const link = document.createElement("link");
    link.rel = "modulepreload";
    link.crossOrigin = "";
    link.href = href;
    document.head.appendChild(link);
  }
  return files.length;
}
