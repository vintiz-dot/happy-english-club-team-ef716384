// Sign-in starts downloading its own code at once (Project Aurelia checkpoint 9, KNOWN_ISSUES A41).
//
// The sign-in page is a lazy route: the browser fetched the entry, ran it, and only then asked for the Auth chunk
// and its imports, one round trip and one download after the other. On a phone on a slow line that waterfall was
// most of the time before the page showed (LCP 3.5 s against a 2.5 s gate). This build-only plugin writes a tiny
// inline script into index.html that, on the sign-in address (or the bare address with no saved session, which is
// sent to sign-in), adds `<link rel="modulepreload">` for the Auth chunk and the chunks it imports that the entry
// does not already preload. Every other address is untouched; nothing else changes.
//
// Kept as plain JS so scripts/pgtest/preload-sign-in.test.mjs can run it against a made-up bundle.
//
// Content-Security-Policy (R10-LI-AUTH Major 1): the inline script is the SAME text in every build, so its sha256 is
// pinned once in public/_headers' script-src (preload-sign-in.test.mjs fails if they differ). The build's file
// names, which change every build, travel in a <meta name="hec-sign-in-preload"> the script reads; a meta tag is
// not a script and needs no hash.
//
// C12 (A41, the owner's review of checkpoint 13: LCP 2.93 s): the same script also marks the page
// (`html[data-hec-first-paint]`) so the sign-in page's first screen, rendered to HTML at build time from the real page
// (prerender-sign-in.mjs) and put into index.html, is shown before the app's JavaScript runs. The page removes it the
// moment it mounts (src/lib/firstPaint.ts); index.css shows it only while the mark is there.
import { firstPaintBlock, renderSignInHtml } from "./prerender-sign-in.mjs";

/** The chunk a module ends up in, by the module's path ending (forward slashes). */
function chunkOf(chunks, ending) {
  return chunks.find((c) => c.facadeModuleId && c.facadeModuleId.split("\\").join("/").endsWith(ending)) ?? null;
}

/** Every chunk a chunk imports statically, itself included. */
function closure(chunk, byName) {
  const seen = new Set();
  const walk = (c) => {
    if (!c || seen.has(c.fileName)) return;
    seen.add(c.fileName);
    for (const name of c.imports ?? []) walk(byName.get(name));
  };
  walk(chunk);
  return seen;
}

/** The files to preload for sign-in: the page's chunk and its imports, minus what the entry already loads. */
export function signInPreloads(bundle, page = "/src/pages/Auth.tsx") {
  const chunks = Object.values(bundle ?? {}).filter((c) => c && c.type === "chunk");
  const byName = new Map(chunks.map((c) => [c.fileName, c]));
  const auth = chunkOf(chunks, page);
  if (!auth) return [];
  const entry = chunks.find((c) => c.isEntry);
  const loaded = entry ? closure(entry, byName) : new Set();
  return [...closure(auth, byName)].filter((f) => !loaded.has(f));
}

/** Where the file list travels: a meta tag the script reads (not a script, so the policy needs no hash for it). */
export const SIGN_IN_PRELOAD_META = "hec-sign-in-preload";

/** The meta tag with this build's files, comma-separated, each from the site's base. */
export function signInPreloadMeta(files, base = "/") {
  const content = files.map((f) => base + f).join(",").replace(/&/g, "&amp;").replace(/"/g, "&quot;");
  return `<meta name="${SIGN_IN_PRELOAD_META}" content="${content}">`;
}

/**
 * The inline script: the same text in every build (its sha256 is pinned in public/_headers). ES5 on purpose: it runs
 * before anything else, on every browser that can sign in. Only on sign-in, or the bare address with no saved session.
 */
export const SIGN_IN_PRELOAD_SCRIPT =
  "(function(){try{" +
  "var p=location.pathname,signedIn=false;" +
  "try{for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);if(k&&/^sb-.+-auth-token$/.test(k)){signedIn=true;break;}}}catch(e){}" +
  "if(!(p==='/auth'||p==='/auth/'||(p==='/'&&!signedIn)))return;" +
  "try{if(!signedIn){var de=document.documentElement;de.setAttribute('data-hec-first-paint','');" +
  // The first paint's theme, when index.html's boot script decided nothing (a first visit): what the page will choose
  // a moment later (IvoryScope's next-themes: the stored active theme, else DEFAULT_THEME "system").
  "if(!de.hasAttribute('data-hec-theme')){var t=null;try{t=localStorage.getItem('hec-theme-active');}catch(e){}" +
  "if(t!=='light'&&t!=='dark')t='system';" +
  "if(t==='dark'||(t==='system'&&window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches))de.classList.add('dark');}}}catch(e){}" +
  "var m=document.querySelector('meta[name=\"" + "hec-sign-in-preload" + "\"]');if(!m)return;" +
  "var h=(m.getAttribute('content')||'').split(',');" +
  "for(var j=0;j<h.length;j++){if(!h[j])continue;var l=document.createElement('link');l.rel='modulepreload';l.crossOrigin='';l.href=h[j];document.head.appendChild(l);}" +
  "}catch(e){}})();";

/** Kept for the suite: the script no longer depends on the files. */
export function signInPreloadScript() {
  return SIGN_IN_PRELOAD_SCRIPT;
}

export function preloadSignIn(options = {}) {
  const page = options.page ?? "/src/pages/Auth.tsx";
  let base = "/";
  let root = process.cwd();
  return {
    name: "hec-preload-sign-in",
    apply: "build",
    configResolved(config) {
      base = config.base || "/";
      root = config.root || root;
    },
    transformIndexHtml: {
      order: "post",
      async handler(html, ctx) {
        const files = signInPreloads(ctx && ctx.bundle, page);
        if (!files.length) return html;
        // The meta first: the script reads it as soon as it runs.
        const tags = `${signInPreloadMeta(files, base)}\n    <script data-hec-preload="sign-in">${SIGN_IN_PRELOAD_SCRIPT}</script>`;
        let out = html.replace("</head>", `  ${tags}\n  </head>`);
        // The first paint (C12): the real page as HTML, before #root. A failure keeps the old behaviour.
        if (options.firstPaint !== false && out.includes('<div id="root">')) {
          try {
            const quiet = console.error;
            console.error = (...a) => { if (!String(a[0]).includes("useLayoutEffect does nothing on the server")) quiet(...a); };
            let markup;
            try { markup = await renderSignInHtml(root); } finally { console.error = quiet; }
            out = out.replace('<div id="root">', `${firstPaintBlock(markup)}\n    <div id="root">`);
          } catch (e) {
            console.warn(`[hec-preload-sign-in] sign-in's first paint was not rendered: ${e && e.message ? e.message : e}`);
          }
        }
        return out;
      },
    },
  };
}
