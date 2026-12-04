// The entry, kept tiny (C16, KNOWN_ISSUES A41). The stylesheet stays here so the build links it from index.html and the
// sign-in page's HTML first paint is styled before any JavaScript runs. The app (src/boot.tsx) is imported after that
// first paint on the sign-in page, and at once everywhere else (src/lib/firstPaint.ts, afterFirstPaint).
import "./index.css";
import { afterFirstPaint, dropFirstPaint, listenOnFirstPaint } from "./lib/firstPaint";
import { hookPreloadErrors, isChunkLoadError, reloadForNewVersion } from "./lib/chunkReload";

hookPreloadErrors();
// C17: a press of Sign in on the HTML copy before the app is there is remembered (the copy can be typed in).
listenOnFirstPaint();
afterFirstPaint()
  .then(() => import("./boot"))
  .catch((e) => {
    // A file from an older build (a tab or cache across a deploy): reload once, as for any lazy page. Otherwise take
    // the copy away so the page is not left looking usable, and report it.
    if (isChunkLoadError(e) && reloadForNewVersion()) return;
    dropFirstPaint();
    throw e;
  });
