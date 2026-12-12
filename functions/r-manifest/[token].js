// Cloudflare Pages Function: /r-manifest/<token>, the home-screen manifest of one child's report page
// (owner, 9 Dec 2026: lesson reports reach parents as free phone alerts).
//
// An iPhone shows web alerts only for a page added to the home screen (iOS 16.4+), and the icon opens the manifest's
// start_url. The app's own manifest starts at "/" (the sign-in page), so the parent page (/r/<token>, rewritten by
// functions/r/[token].js) points at this one instead: the icon opens the child's page, and alerts are turned on there.
// The token is the page's secret already in the address; nothing is looked up or kept here.
//
// No imports and plain JavaScript, so scripts/pgtest/parent-page-manifest.test.mjs runs this same file in node.

export const TOKEN = /^[0-9a-f]{32}$/;

export function manifestFor(token) {
  return {
    name: "Happy English Club · Báo cáo buổi học",
    short_name: "HEC báo cáo",
    id: `/r/${token}`,
    start_url: `/r/${token}`,
    // The whole app (10 Dec 2026): a parent who signs up from this page goes on to the child's app, and the icon's
    // window must not treat that as leaving (a browser bar would appear over it). The icon still opens the child's page.
    scope: "/",
    display: "standalone",
    theme_color: "#0B1324",
    background_color: "#0B1324",
    lang: "vi",
    icons: [
      // Same pictures as the app's own manifest (11 Dec 2026, scripts/app-icons/make-app-icons.py): a rounded tile for
      // "any", a full-bleed one for Android's "maskable" shapes. iPhone takes /apple-touch-icon.png from the page.
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}

export async function onRequestGet(context) {
  const token = String(context.params?.token ?? "");
  if (!TOKEN.test(token)) return new Response("Not found", { status: 404 });
  return new Response(JSON.stringify(manifestFor(token)), {
    headers: {
      "Content-Type": "application/manifest+json; charset=utf-8",
      "Cache-Control": "public, max-age=86400",
      "X-Robots-Tag": "noindex",
    },
  });
}
