/**
 * Client-side route metadata synchronization for `<title>`, description,
 * OpenGraph, and Twitter Card tags across SPA routes and standalone pages.
 *
 * Pure DOM helper with zero runtime dependencies so it stays safe on the
 * critical sign-in path. Preserves active class-recorder tab prefixes
 * ("● RECORDING - ...", "◌ ARMED - ...", etc.) and avoids exposing secret
 * bearer-token paths in `og:url`.
 */

const SITE_NAME = "Happy English Club";
const DEFAULT_ORIGIN = "https://user.hanoienglish.com";
const DEFAULT_DESCRIPTION =
  "Báo cáo buổi học, bài tập và lịch học tại Happy English Club · Lessons, progress reports, and schedules.";

const RECORDER_PREFIX_RE =
  /^(● RECORDING|◌ ARMED|⚠ NOT RECORDING|◌ WAITING FOR THE SERVER) - /;

const SECRET_TOKEN_PATH_RE = /^\/(r|r-manifest|cal|p\/videos)\//;

export interface RouteMetaOptions {
  /** Page title without the trailing " · Happy English Club" suffix (added automatically unless `rawTitle` is true). */
  title: string;
  /** Description for `<meta name="description">`, `og:description`, and `twitter:description`. */
  description?: string;
  /** Explicit canonical path (e.g. "/auth"); defaults to current pathname when non-secret. */
  canonicalPath?: string;
  /** When true, uses `title` verbatim without appending " · Happy English Club". */
  rawTitle?: boolean;
}

function setMetaContent(attr: "name" | "property", key: string, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  if (el.getAttribute("content") !== content) {
    el.setAttribute("content", content);
  }
}

export function syncRouteMeta({
  title,
  description = DEFAULT_DESCRIPTION,
  canonicalPath,
  rawTitle = false,
}: RouteMetaOptions): void {
  if (typeof document === "undefined") return;

  const cleanTitle = title.trim() || SITE_NAME;
  const fullTitle =
    rawTitle || cleanTitle === SITE_NAME || cleanTitle.endsWith(`· ${SITE_NAME}`)
      ? cleanTitle
      : `${cleanTitle} · ${SITE_NAME}`;

  const prefix = RECORDER_PREFIX_RE.exec(document.title)?.[0] ?? "";
  document.title = `${prefix}${fullTitle}`;

  setMetaContent("name", "description", description);
  setMetaContent("property", "og:title", fullTitle);
  setMetaContent("name", "twitter:title", fullTitle);
  setMetaContent("property", "og:description", description);
  setMetaContent("name", "twitter:description", description);
  setMetaContent("property", "og:site_name", SITE_NAME);

  const origin =
    typeof window !== "undefined" && window.location?.origin
      ? window.location.origin
      : DEFAULT_ORIGIN;
  const rawPath =
    canonicalPath ??
    (typeof window !== "undefined" ? window.location.pathname : "/");
  const safePath = SECRET_TOKEN_PATH_RE.test(rawPath) ? "/" : rawPath || "/";
  setMetaContent("property", "og:url", `${origin}${safePath}`);
}
