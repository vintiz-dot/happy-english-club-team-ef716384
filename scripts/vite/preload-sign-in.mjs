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
//
// C16 (A41, still LCP 2.8 s deployed): the entry (src/main.tsx) is now tiny and imports the app (src/boot.tsx) itself.
// Where the layer is shown, it does so one frame after the layer is painted, with sign-in's chunks
// (firstPaint.ts, afterFirstPaint), so no JavaScript competes with the first screen. Everywhere else this script
// preloads the app at once (`hec-app-preload`), as the entry's own tag used to fetch it. So the script now sits BEFORE
// the entry's tag and the stylesheet: after the stylesheet the browser runs it only once the stylesheet is in.
import { firstPaintBlock, renderSignInHtml } from "./prerender-sign-in.mjs";

/**
 * The chunk a module ends up in, by the module's path ending (forward slashes): the chunk it is the facade of, else
 * the chunk that holds it (Rollup gives a dynamic entry that exports nothing, src/boot.tsx, no facade id).
 */
function chunkOf(chunks, ending) {
  const is = (id) => typeof id === "string" && id.split("\\").join("/").endsWith(ending);
  return chunks.find((c) => is(c.facadeModuleId)) ?? chunks.find((c) => (c.moduleIds ?? []).some(is)) ?? null;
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
  const app = chunkOf(chunks, APP_MODULE);
  if (app) for (const f of closure(app, byName)) loaded.add(f);
  return [...closure(auth, byName)].filter((f) => !loaded.has(f));
}

/** The app the entry imports (C16): src/main.tsx stays tiny and imports this. */
export const APP_MODULE = "/src/boot.tsx";

/** The app's files: its chunk and its imports, minus what the entry already loads. Preloaded at once off sign-in. */
export function appPreloads(bundle, app = APP_MODULE) {
  const chunks = Object.values(bundle ?? {}).filter((c) => c && c.type === "chunk");
  const byName = new Map(chunks.map((c) => [c.fileName, c]));
  const boot = chunkOf(chunks, app);
  if (!boot) return [];
  const entry = chunks.find((c) => c.isEntry);
  const loaded = entry ? closure(entry, byName) : new Set();
  return [...closure(boot, byName)].filter((f) => !loaded.has(f));
}

/** Where the file list travels: a meta tag the script reads (not a script, so the policy needs no hash for it). */
export const SIGN_IN_PRELOAD_META = "hec-sign-in-preload";

/** The app's files (C16), read by the script off the sign-in screen. */
export const APP_PRELOAD_META = "hec-app-preload";
/** Present only when the build put the HTML first paint into the page (C16): the script marks the page only then. */
export const FIRST_PAINT_META = "hec-first-paint";
/**
 * The bare address's page (src/pages/Index.tsx) and its own chunks (C16): a signed-out visit to "/" loads it before it
 * is sent on to sign-in, so the entry preloads it there with sign-in's chunks (src/lib/firstPaint.ts).
 */
export const HOME_PRELOAD_META = "hec-home-preload";
export const HOME_PAGE = "/src/pages/Index.tsx";

/** A meta tag with this build's files, comma-separated, each from the site's base. */
export function preloadMeta(name, files, base = "/") {
  const content = files.map((f) => base + f).join(",").replace(/&/g, "&amp;").replace(/"/g, "&quot;");
  return `<meta name="${name}" content="${content}">`;
}

/** The meta tag with this build's sign-in files. */
export function signInPreloadMeta(files, base = "/") {
  return preloadMeta(SIGN_IN_PRELOAD_META, files, base);
}

/**
 * The inline script: the same text in every build (its sha256 is pinned in public/_headers). ES5 on purpose: it runs
 * before anything else, on every browser that can sign in.
 * - Sign-in (or the bare address) with no saved session, in a build with the HTML first paint: marks the page and
 *   chooses the layer's theme, and preloads nothing (the entry does, once the layer is painted).
 * - Everywhere else: preloads the app at once, and on sign-in also sign-in's chunks.
 */
export const SIGN_IN_PRELOAD_SCRIPT =
  "(function(){try{" +
  "var p=location.pathname,signedIn=false;" +
  "try{for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);if(k&&/^sb-.+-auth-token$/.test(k)){signedIn=true;break;}}}catch(e){}" +
  "var signIn=p==='/auth'||p==='/auth/'||(p==='/'&&!signedIn);" +
  "if(signIn&&!signedIn&&document.querySelector('meta[name=\"" + "hec-first-paint" + "\"]')){" +
  "try{var de=document.documentElement;de.setAttribute('data-hec-first-paint','');" +
  // The first paint's theme, when index.html's boot script decided nothing (a first visit): what the page will choose
  // a moment later (IvoryScope's next-themes: the stored active theme, else DEFAULT_THEME "system").
  "if(!de.hasAttribute('data-hec-theme')){var t=null;try{t=localStorage.getItem('hec-theme-active');}catch(e){}" +
  "if(t!=='light'&&t!=='dark')t='system';" +
  "if(t==='dark'||(t==='system'&&window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches))de.classList.add('dark');}}catch(e){}" +
  "return;}" +
  "var pre=function(n){var m=document.querySelector('meta[name=\"'+n+'\"]');if(!m)return;" +
  "var h=(m.getAttribute('content')||'').split(',');" +
  "for(var j=0;j<h.length;j++){if(!h[j])continue;var l=document.createElement('link');l.rel='modulepreload';l.crossOrigin='';l.href=h[j];document.head.appendChild(l);}};" +
  "pre('" + "hec-app-preload" + "');if(signIn)pre('" + "hec-sign-in-preload" + "');" +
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
        const bundle = ctx && ctx.bundle;
        const files = signInPreloads(bundle, page);
        if (!files.length) return html;
        let out = html;
        // The first paint (C12): the real page as HTML, before #root. A failure keeps the old behaviour.
        let layer = false;
        if (options.firstPaint !== false && out.includes('<div id="root">')) {
          try {
            const quiet = console.error;
            console.error = (...a) => { if (!String(a[0]).includes("useLayoutEffect does nothing on the server")) quiet(...a); };
            let markup;
            try { markup = await renderSignInHtml(root); } finally { console.error = quiet; }
            const layerHtml = `${firstPaintBlock(markup)}\n    <div id="root">`;
            out = out.replace('<div id="root">', () => layerHtml);
            layer = true;
          } catch (e) {
            console.warn(`[hec-preload-sign-in] sign-in's first paint was not rendered: ${e && e.message ? e.message : e}`);
          }
        }
        // The metas first: the script reads them as soon as it runs.
        const metas = [
          signInPreloadMeta(files, base),
          preloadMeta(APP_PRELOAD_META, appPreloads(bundle), base),
          preloadMeta(HOME_PRELOAD_META, signInPreloads(bundle, HOME_PAGE), base),
          ...(layer ? [`<meta name="${FIRST_PAINT_META}" content="on">`] : []),
        ];
        const tags = `${metas.join("\n    ")}\n    <script data-hec-preload="sign-in">${SIGN_IN_PRELOAD_SCRIPT}</script>`;
        // C16: before the entry's tag (and so before the stylesheet Vite links after it), else at the end of the head.
        const entry = Object.values(bundle ?? {}).find((c) => c && c.type === "chunk" && c.isEntry);
        const entryTag = entry ? `<script type="module" crossorigin src="${base}${entry.fileName}">` : null;
        const at = entryTag ? out.indexOf(entryTag) : -1;
        return at >= 0 ? `${out.slice(0, at)}${tags}\n    ${out.slice(at)}` : out.replace("</head>", () => `  ${tags}\n  </head>`);
      },
    },
  };
}
