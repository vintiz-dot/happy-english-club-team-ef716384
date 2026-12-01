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

/** The inline script. ES5 on purpose: it runs before anything else, on every browser that can sign in. */
export function signInPreloadScript(files, base = "/") {
  const hrefs = JSON.stringify(files.map((f) => base + f));
  return (
    "(function(){try{" +
    "var p=location.pathname,signedIn=false;" +
    "try{for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);if(k&&/^sb-.+-auth-token$/.test(k)){signedIn=true;break;}}}catch(e){}" +
    "if(!(p==='/auth'||p==='/auth/'||(p==='/'&&!signedIn)))return;" +
    "var h=" + hrefs + ";" +
    "for(var j=0;j<h.length;j++){var l=document.createElement('link');l.rel='modulepreload';l.crossOrigin='';l.href=h[j];document.head.appendChild(l);}" +
    "}catch(e){}})();"
  );
}

export function preloadSignIn(options = {}) {
  const page = options.page ?? "/src/pages/Auth.tsx";
  let base = "/";
  return {
    name: "hec-preload-sign-in",
    apply: "build",
    configResolved(config) {
      base = config.base || "/";
    },
    transformIndexHtml: {
      order: "post",
      handler(html, ctx) {
        const files = signInPreloads(ctx && ctx.bundle, page);
        if (!files.length) return html;
        const tag = `<script data-hec-preload="sign-in">${signInPreloadScript(files, base)}</script>`;
        return html.replace("</head>", `  ${tag}\n  </head>`);
      },
    },
  };
}
