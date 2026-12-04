// The entry, kept tiny (C16, KNOWN_ISSUES A41). The stylesheet stays here so the build links it from index.html and the
// sign-in page's HTML first paint is styled before any JavaScript runs. The app (src/boot.tsx) is imported after that
// first paint on the sign-in page, and at once everywhere else (src/lib/firstPaint.ts, afterFirstPaint).
import "./index.css";
import { afterFirstPaint, dropFirstPaint } from "./lib/firstPaint";
import { hookPreloadErrors, isChunkLoadError, reloadForNewVersion } from "./lib/chunkReload";

hookPreloadErrors();
afterFirstPaint()
  .then(() => import("./boot"))
  .catch((e) => {
    // A file from an older build (a tab or cache across a deploy): reload once, as for any lazy page. Otherwise take
    // the inert copy away so the page is not left looking usable, and report it.
    if (isChunkLoadError(e) && reloadForNewVersion()) return;
    dropFirstPaint();
    throw e;
  });
