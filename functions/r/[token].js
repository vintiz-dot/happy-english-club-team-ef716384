// Cloudflare Pages Function: /r/<token>, a child's report page for parents (owner, 9 Dec 2026).
//
// The page itself is the app (index.html, through the site's SPA fallback). One change on the way out: its manifest
// link points at /r-manifest/<token> (functions/r-manifest/[token].js), so "Add to Home Screen" on an iPhone makes an
// icon that opens THIS page, where alerts are turned on. Done here rather than in the page's script because Safari may
// read the manifest before any script runs. Anything that is not a well-formed token, or not HTML, passes untouched.
//
// No imports and plain JavaScript, so scripts/pgtest/parent-page-manifest.test.mjs runs this same file in node.

export const TOKEN = /^[0-9a-f]{32}$/;

export function manifestHref(token) {
  return `/r-manifest/${token}`;
}

export async function onRequestGet(context) {
  const answer = await context.next();
  const token = String(context.params?.token ?? "");
  const type = answer.headers.get("Content-Type") || "";
  if (!TOKEN.test(token) || !type.includes("text/html") || typeof HTMLRewriter === "undefined") return answer;
  const page = new HTMLRewriter()
    .on('link[rel="manifest"]', { element(el) { el.setAttribute("href", manifestHref(token)); } })
    .on("head", { element(el) { el.append('<meta name="robots" content="noindex" />', { html: true }); } })
    .transform(answer);
  const out = new Response(page.body, page);
  out.headers.set("Referrer-Policy", "no-referrer");
  return out;
}
