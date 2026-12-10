// The parent page's home-screen manifest (owner, 9 Dec 2026): functions/r-manifest/[token].js and functions/r/[token].js.
// Holds: a token gets a manifest that starts at, and is scoped to, that child's page; anything else 404s; the page
// function leaves a bad token and non-HTML untouched, and points the manifest link at the child's manifest.
import { manifestFor, onRequestGet as manifestGet, TOKEN } from "../../functions/r-manifest/[token].js";
import { manifestHref, onRequestGet as pageGet } from "../../functions/r/[token].js";

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const T = "0123456789abcdef0123456789abcdef";

const m = manifestFor(T);
ok("start_url and id are the child's page; the scope is the whole app, so the sign-up can go on into it", m.start_url === `/r/${T}` && m.id === `/r/${T}` && m.scope === "/");
ok("standalone (iPhone alerts need it)", m.display === "standalone");
ok("icons are the app's", m.icons.every((i) => i.src.startsWith("/icons/")));
ok("token shape", TOKEN.test(T) && !TOKEN.test("../etc") && !TOKEN.test(T.toUpperCase()) && !TOKEN.test(T + "0"));

const res = await manifestGet({ params: { token: T } });
ok("manifest answers 200 as a manifest", res.status === 200 && /manifest\+json/.test(res.headers.get("Content-Type")));
ok("manifest body is the child's", JSON.parse(await res.text()).start_url === `/r/${T}`);
ok("a bad token is 404", (await manifestGet({ params: { token: "nope" } })).status === 404);
ok("the link href", manifestHref(T) === `/r-manifest/${T}`);

// The page function outside Cloudflare (no HTMLRewriter): passes the page through untouched.
const html = new Response("<html><head><link rel=\"manifest\" href=\"/manifest.json\"></head></html>", { headers: { "Content-Type": "text/html" } });
const same = await pageGet({ params: { token: T }, next: async () => html });
ok("without HTMLRewriter the page is passed through", same === html);
const js = new Response("x", { headers: { "Content-Type": "application/javascript" } });
ok("not HTML: untouched", (await pageGet({ params: { token: T }, next: async () => js })) === js);
const bad = new Response("<html></html>", { headers: { "Content-Type": "text/html" } });
ok("bad token: untouched", (await pageGet({ params: { token: "x" }, next: async () => bad })) === bad);

// With a stand-in HTMLRewriter: the manifest link is re-pointed.
globalThis.HTMLRewriter = class {
  constructor() { this.h = []; }
  on(sel, h) { this.h.push([sel, h]); return this; }
  transform(r) {
    const attrs = {}; const appended = [];
    for (const [sel, h] of this.h) {
      if (sel === 'link[rel="manifest"]') h.element({ setAttribute: (k, v) => { attrs[k] = v; } });
      if (sel === "head") h.element({ append: (s) => appended.push(s) });
    }
    globalThis.__seen = { attrs, appended };
    return new Response(r.body, r);
  }
};
const out = await pageGet({ params: { token: T }, next: async () => new Response("<html></html>", { headers: { "Content-Type": "text/html; charset=utf-8" } }) });
ok("the manifest link points at the child's manifest", globalThis.__seen.attrs.href === `/r-manifest/${T}`);
ok("noindex added, no referrer", globalThis.__seen.appended.some((s) => /noindex/.test(s)) && out.headers.get("Referrer-Policy") === "no-referrer");
delete globalThis.HTMLRewriter;

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
