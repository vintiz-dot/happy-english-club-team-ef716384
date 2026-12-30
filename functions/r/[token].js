// Cloudflare Pages Function: /r/<token>, a child's report page for parents (owner, 9 Dec 2026).
//
// The page itself is the app (index.html, through the site's SPA fallback). One change on the way out: its manifest
// link points at /r-manifest/<token> (functions/r-manifest/[token].js), so "Add to Home Screen" on an iPhone makes an
// icon that opens THIS page, where alerts are turned on. Done here rather than in the page's script because Safari may
// read the manifest before any script runs. Anything that is not a well-formed token, or not HTML, passes untouched.
//
// No imports and plain JavaScript, so scripts/pgtest/parent-page-manifest.test.mjs runs this same file in node.

export const TOKEN = /^[0-9a-f]{32}$/;

export const REPORT_TITLE = "Báo cáo buổi học · Happy English Club";
export const REPORT_DESCRIPTION = "Xem nhận xét buổi học, bài tập và tiến bộ của con tại Happy English Club.";

export function manifestHref(token) {
  return `/r-manifest/${token}`;
}

export async function onRequestGet(context) {
  const answer = await context.next();
  const token = String(context.params?.token ?? "");
  const type = answer.headers.get("Content-Type") || "";
  if (!TOKEN.test(token) || !type.includes("text/html") || typeof HTMLRewriter === "undefined") return answer;
  let origin = "https://user.hanoienglish.com";
  try {
    if (context.request?.url) origin = new URL(context.request.url).origin;
  } catch { /* fallback origin */ }
  const rewriter = new HTMLRewriter()
    .on('link[rel="manifest"]', { element(el) { el.setAttribute("href", manifestHref(token)); } })
    .on("title", { element(el) { el.setInnerContent(REPORT_TITLE); } })
    .on('meta[property="og:title"]', { element(el) { el.setAttribute("content", REPORT_TITLE); } })
    .on('meta[name="twitter:title"]', { element(el) { el.setAttribute("content", REPORT_TITLE); } })
    .on('meta[property="og:description"]', { element(el) { el.setAttribute("content", REPORT_DESCRIPTION); } })
    .on('meta[name="twitter:description"]', { element(el) { el.setAttribute("content", REPORT_DESCRIPTION); } })
    .on('meta[name="description"]', { element(el) { el.setAttribute("content", REPORT_DESCRIPTION); } })
    .on('meta[property="og:url"]', { element(el) { el.setAttribute("content", `${origin}/`); } })
    .on("head", { element(el) { el.append('<meta name="robots" content="noindex" />', { html: true }); } });
  const page = rewriter.transform(answer);
  const out = new Response(page.body, page);
  out.headers.set("Referrer-Policy", "no-referrer");
  out.headers.set("X-Robots-Tag", "noindex");
  out.headers.set("Cache-Control", "private, no-store");
  return out;
}
