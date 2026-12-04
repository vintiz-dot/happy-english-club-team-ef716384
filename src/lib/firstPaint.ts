/**
 * Sign-in's first paint (Project Aurelia C12, KNOWN_ISSUES A41). index.html carries the sign-in page's first screen
 * as HTML (rendered at build time from the real page, scripts/vite/prerender-sign-in.mjs); the inline script in the
 * head marks the page (`html[data-hec-first-paint]`) on the sign-in address with no saved session, and index.css
 * shows that HTML as a layer over the app until the real page is there. This removes it: when the sign-in frame
 * mounts (its own layout effect, before the browser paints, so the two never show together), when any other page
 * or the offline or error screen is drawn, and nowhere else. Safe to call any number of times, and in a test.
 *
 * C17 (A41): the copy can be typed in. The app's code now starts only once the copy is on screen, so on a slow line the
 * copy stands alone for a few seconds; a person may type the login and password into it, and a press of Sign in (or
 * Enter in a field) is remembered. `keepTyping` (the sign-in frame, and the 15-second fallback) carries what was typed,
 * where the cursor was and that press into the real page (`takeFirstPaintTyping`); every other caller drops it.
 */
export const FIRST_PAINT_ID = "hec-first-paint";

/** What was typed on the copy before the app was there: field values by id, the field that had the cursor, a press. */
export type FirstPaintTyping = { values: Record<string, string>; focus: string | null; submit: boolean };

let typed: FirstPaintTyping | null = null;
let submitAsked = false;

export function dropFirstPaint(keepTyping = false): void {
  if (typeof document === "undefined") return;
  const layer = document.getElementById(FIRST_PAINT_ID);
  if (layer) {
    typed = keepTyping ? readTyping(layer) : null;
    submitAsked = false;
    // The cursor moves to the same field of the real page before the copy goes, so a phone's keyboard stays up. The
    // real field gets its value from the page's own state (takeFirstPaintTyping), in the same commit.
    if (typed?.focus) {
      const target = fieldById(document.getElementById("root"), typed.focus);
      try { target?.focus({ preventScroll: true }); } catch { /* an old browser without focus options */ }
    }
    layer.remove();
  }
  document.documentElement.removeAttribute("data-hec-first-paint");
}

/** Hands what was typed on the copy to the real page, once. */
export function takeFirstPaintTyping(): FirstPaintTyping | null {
  const t = typed;
  typed = null;
  return t;
}

function fieldById(box: Element | null, id: string): HTMLInputElement | null {
  if (!box) return null;
  for (const el of Array.from(box.querySelectorAll("input[id]"))) if ((el as HTMLInputElement).id === id) return el as HTMLInputElement;
  return null;
}

function readTyping(layer: Element): FirstPaintTyping {
  const values: Record<string, string> = {};
  for (const el of Array.from(layer.querySelectorAll("input[id]"))) {
    const input = el as HTMLInputElement;
    if (input.value) values[input.id] = input.value;
  }
  const active = document.activeElement as HTMLElement | null;
  const focus = active && active !== layer && layer.contains(active) && active.tagName === "INPUT" && active.id ? active.id : null;
  return { values, focus, submit: submitAsked };
}

/**
 * C17 (A41): run by the entry before it waits. A press of the copy's Sign in button (marked `data-hec-submit` by the
 * build) or Enter in one of its fields is remembered for the real page, which sends the form once it is there; the
 * button looks busy meanwhile. Enter while an input method is still composing a word (Vietnamese Telex, VNI) is not a
 * press. The listeners go with the copy.
 */
export function listenOnFirstPaint(): void {
  if (!firstPaintShown()) return;
  const layer = document.getElementById(FIRST_PAINT_ID);
  if (!layer) return;
  const ask = (e: Event) => {
    e.preventDefault();
    submitAsked = true;
    layer.querySelector("[data-hec-submit]")?.setAttribute("aria-busy", "true");
  };
  layer.addEventListener("click", (e) => {
    const t = e.target as Element | null;
    if (t && typeof t.closest === "function" && t.closest("[data-hec-submit]")) ask(e);
  });
  layer.addEventListener("keydown", (e) => {
    const k = e as KeyboardEvent;
    const t = k.target as Element | null;
    if (k.key === "Enter" && !k.isComposing && k.keyCode !== 229 && t?.tagName === "INPUT") ask(k);
  });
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

/** Where the build lists the app's own files beyond the entry (scripts/vite/preload-sign-in.mjs, APP_PRELOAD_META). */
export const APP_PRELOAD_META = "hec-app-preload";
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
 * then are the app's file, then sign-in's chunks preloaded and the app imported. So nothing the app needs competes with the stylesheet, the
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
      // C17: the app's own file first (about 200 kB, the longest), so it does not start behind sign-in's small chunks.
      preloadModules(APP_PRELOAD_META);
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
