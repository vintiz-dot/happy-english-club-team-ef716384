// Cloudflare Pages Function: POST /csp-report (F-23, docs/evidence/CSP.md).
//
// Browsers post here when the Content-Security-Policy in public/_headers
// would block (report-only) or has blocked (enforcing) something. This keeps
// only what is needed to fix the policy - which directive, which origin, which
// screen - and drops everything that could carry a person's data: query
// strings, the referrer, ids in the path, the script sample, the policy text.
//
// Where the reports go:
//  - always a log line "csp-violation {...}": live in the Cloudflare dashboard
//    (Workers & Pages > the project > deployment > Functions > real-time logs)
//    or `npx wrangler pages deployment tail --project-name <project> --search csp-violation`;
//  - if the project has a KV namespace bound as CSP_REPORTS, a count per day,
//    directive, origin and screen, kept 30 days, readable in the dashboard
//    (Storage & databases > KV > the namespace > KV pairs).
// No binding, no storage: the function never fails a report.
//
// No imports and plain JavaScript, so `scripts/pgtest/csp-headers.test.mjs`
// runs this same file in node.

const MAX_BODY = 64 * 1024;
const MAX_REPORTS = 20;
const TTL_SECONDS = 30 * 24 * 3600;

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

// Some screens carry a whole secret in the path and it is not a UUID, so the part after these routes is always ":token"
// (/cal/<token>.ics too). Any other part of 16 or more letters, digits, "_" or "-" is taken for a secret as well, unless
// it is plain lower-case words joined by hyphens: that is how the app names its own screens
// (/teacher/vocabulary-audit), and the screen is what a report is kept for.
const TOKEN_ROUTE = /(^|\/)(r|watch|r-manifest|cal|diagnostic|z)\/[^/]+/gi;
const OPAQUE = /^[A-Za-z0-9_-]{16,}$/;
const SCREEN_NAME = /^[a-z]+(?:-[a-z]+)*$/;

/** A path with ids and secrets taken out: /students/2f0c...-.../tuition -> /students/:id/tuition, /r/9f3c... -> /r/:token */
export function pathOf(pathname) {
  return String(pathname)
    .replace(TOKEN_ROUTE, "$1$2/:token")
    .replace(UUID, ":id")
    .replace(/\/\d+(?=\/|$)/g, "/:n")
    .split("/")
    .map((part) => (OPAQUE.test(part) && !SCREEN_NAME.test(part) ? ":token" : part))
    .join("/");
}

/** Text that is not a URL (a keyword, or a path on its own): no query string, no secrets, 40 characters. */
const wordOf = (text) => pathOf(String(text).split(/[?#]/)[0]).slice(0, 40);

/** The screen a report came from: the page's path, cleaned by pathOf. */
export function screenOf(url) {
  try {
    const u = new URL(url);
    return pathOf(u.pathname).slice(0, 120) || "/";
  } catch {
    return "?";
  }
}

/** What was blocked, without the part of a URL that can hold data. */
export function blockedOf(uri) {
  if (!uri) return "none";
  const s = String(uri);
  if (/^(inline|eval|wasm-eval|trusted-types-policy|trusted-types-sink)$/.test(s)) return s;
  if (/^(data|blob|about|filesystem|mediastream):?/i.test(s)) return s.split(":")[0].toLowerCase() + ":";
  try {
    const u = new URL(s);
    if (u.protocol === "http:" || u.protocol === "https:" || u.protocol === "ws:" || u.protocol === "wss:") return u.origin;
    return u.protocol;
  } catch {
    return wordOf(s);
  }
}

/** The script a report names: its address without the query string, its path cleaned by pathOf (an inline script's file is the page itself). */
export function sourceOf(file) {
  if (!file) return null;
  try {
    const u = new URL(String(file));
    return (u.origin === "null" ? u.protocol : u.origin + pathOf(u.pathname)).slice(0, 160);
  } catch {
    return wordOf(file);
  }
}

/** Browser extensions inject into pages; their reports say nothing about the app. */
function fromExtension(r) {
  return /^(chrome|moz|safari|safari-web|ms-browser)-extension:/.test(`${r.blocked} ${r.rawSource ?? ""}`) ||
    /-extension$/.test(r.blocked.replace(/:$/, ""));
}

/**
 * Turn a request body into tidy entries. Accepts both formats:
 *  - report-uri:  {"csp-report": {"document-uri", "effective-directive", "blocked-uri", ...}}
 *  - report-to:   [{"type": "csp-violation", "body": {"documentURL", "effectiveDirective", "blockedURL", ...}}]
 */
export function normalise(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return [];
  }
  const raw = [];
  if (data && typeof data === "object" && !Array.isArray(data) && data["csp-report"]) {
    const r = data["csp-report"];
    raw.push({
      page: r["document-uri"],
      directive: r["effective-directive"] || String(r["violated-directive"] || "").split(" ")[0],
      blocked: r["blocked-uri"],
      source: r["source-file"],
      line: r["line-number"],
      disposition: r.disposition,
    });
  } else if (Array.isArray(data)) {
    for (const rep of data.slice(0, MAX_REPORTS)) {
      if (!rep || rep.type !== "csp-violation" || !rep.body) continue;
      const b = rep.body;
      raw.push({
        page: b.documentURL || rep.url,
        directive: b.effectiveDirective,
        blocked: b.blockedURL,
        source: b.sourceFile,
        line: b.lineNumber,
        disposition: b.disposition,
      });
    }
  }
  return raw
    .map((r) => ({
      directive: String(r.directive || "unknown").slice(0, 40),
      blocked: blockedOf(r.blocked),
      screen: screenOf(r.page),
      source: sourceOf(r.source),
      rawSource: r.source ? String(r.source).slice(0, 40) : null,
      line: Number.isFinite(Number(r.line)) ? Number(r.line) : null,
      disposition: r.disposition === "enforce" ? "enforce" : "report",
    }))
    .filter((r) => !fromExtension(r))
    .map(({ rawSource, ...r }) => (knownProbe(r) ? { ...r, known: "global-this-probe" } : r));
}

/**
 * The HEC Docs engine (nunjucks' browser build) finds the global object with
 * `try { Function("return this")() } catch { window }`. The policy refuses that
 * Function call and the catch takes over, so nothing breaks; the browser still
 * reports it once per engine load. Tagged, not hidden. docs/evidence/CSP.md.
 */
function knownProbe(r) {
  return r.directive === "script-src" && r.blocked === "eval" && /\/assets\/engine\.generated-[\w-]+\.js$/.test(r.source || "");
}

export async function onRequestPost({ request, env }) {
  const declared = Number(request.headers.get("content-length") || 0);
  if (declared > MAX_BODY) return new Response(null, { status: 413 });
  const text = await request.text();
  if (text.length > MAX_BODY) return new Response(null, { status: 413 });

  const entries = normalise(text);
  const day = new Date().toISOString().slice(0, 10);
  for (const e of entries) {
    console.log("csp-violation " + JSON.stringify({ day, ...e }));
    const kv = env && env.CSP_REPORTS;
    if (!kv) continue;
    const key = `${day}|${e.disposition}|${e.directive}|${e.blocked}|${e.screen}`.slice(0, 480);
    try {
      const n = Number((await kv.get(key)) || 0) + 1;
      await kv.put(key, String(n), { expirationTtl: TTL_SECONDS, metadata: { source: e.source, line: e.line } });
    } catch {
      // over the free plan's daily KV writes, or KV unavailable: the log line stands
    }
  }
  return new Response(null, { status: 204 });
}
