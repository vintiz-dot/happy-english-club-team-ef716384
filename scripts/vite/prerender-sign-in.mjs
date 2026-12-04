// Sign-in's first screen as plain HTML, painted before the app's JavaScript (Project Aurelia C12, KNOWN_ISSUES A41).
//
// Why: on a phone on a slow line the sign-in page could only paint once the app's entry (about 650 kB raw) had
// downloaded and run, then the page's own chunk: LCP about 2.9 s against a 2.5 s gate (owner's review of checkpoint
// 13). This renders the REAL page (src/pages/Auth.tsx, its own components and words) to HTML at build time with
// React's server renderer, so the first paint cannot drift from the page: same markup, same classes, same stylesheet.
// preload-sign-in.mjs puts the HTML into index.html (hidden), its inline script shows it on the sign-in address
// only, and the page removes it the moment it mounts (src/lib/firstPaint.ts).
//
// Network and sign-in are stubbed: nothing is fetched while rendering, and no session exists. If anything throws,
// the build carries on without the first paint (the old behaviour) and says so.
import { build } from "esbuild";
import { createRequire } from "node:module";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const FAKES = {
  "@/integrations/supabase/client": `
    const q = () => {
      const o = {};
      for (const m of ["select","eq","in","order","limit","maybeSingle","single","insert","update","upsert","delete","or","gte","lte","is","neq","match","filter","range"]) o[m] = () => o;
      o.then = (ok, bad) => Promise.resolve({ data: null, error: null }).then(ok, bad);
      return o;
    };
    const none = async () => ({ data: null, error: null });
    export const supabase = {
      from: q, rpc: none, functions: { invoke: none },
      auth: {
        getSession: async () => ({ data: { session: null }, error: null }),
        getUser: async () => ({ data: { user: null }, error: null }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
        signInWithPassword: none, signUp: none, resetPasswordForEmail: none, signOut: none,
      },
      channel: () => { const c = { on: () => c, subscribe: () => c }; return c; },
      removeChannel: () => Promise.resolve("ok"),
    };`,
  "@/hooks/useAuth": `
    export const useAuth = () => ({ user: null, session: null, role: null, roles: [], loading: false, signOut: async () => {} });
    export const AuthProvider = ({ children }) => children;`,
};

/** The sign-in page's HTML as the server renderer draws it for /auth, signed out. */
export async function renderSignInHtml(root) {
  const require = createRequire(join(root, "package.json"));
  const dir = mkdtempSync(join(tmpdir(), "hec-sign-in-first-"));
  const outfile = join(dir, "render.cjs");
  try {
    await build({
      absWorkingDir: root,
      bundle: true,
      format: "cjs",
      platform: "node",
      jsx: "automatic",
      outfile,
      logLevel: "silent",
      loader: { ".css": "empty", ".png": "empty", ".jpg": "empty", ".svg": "empty", ".webp": "empty", ".woff2": "empty" },
      define: {
        "import.meta.env": JSON.stringify({ DEV: false, PROD: true, MODE: "production", SSR: true, BASE_URL: "/" }),
        "process.env.NODE_ENV": '"production"',
      },
      stdin: {
        resolveDir: root,
        loader: "tsx",
        contents: `
          import { renderToStaticMarkup } from "react-dom/server";
          import { MemoryRouter } from "react-router-dom";
          import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
          import { IvoryContext } from "./src/hooks/useIvory";
          import Auth from "./src/pages/Auth";
          // In the Ivory scope, as the app's IvoryScope puts /auth: the shared primitives draw their Ivory classes.
          export function render() {
            return renderToStaticMarkup(
              <QueryClientProvider client={new QueryClient()}>
                <IvoryContext.Provider value={true}>
                  <MemoryRouter initialEntries={["/auth"]}><Auth /></MemoryRouter>
                </IvoryContext.Provider>
              </QueryClientProvider>,
            );
          }`,
      },
      plugins: [
        {
          name: "hec-sign-in-fakes",
          setup(b) {
            b.onResolve({ filter: /^@\/(integrations\/supabase\/client|hooks\/useAuth)$/ }, ({ path }) => ({ path, namespace: "hec-fake" }));
            b.onLoad({ filter: /.*/, namespace: "hec-fake" }, ({ path }) => ({ contents: FAKES[path], loader: "js", resolveDir: root }));
            b.onResolve({ filter: /^(?:[^.@/]|@[^/])/ }, ({ path }) => ({ path: require.resolve(path), external: true }));
          },
        },
      ],
    });
    const html = require(outfile).render();
    if (typeof html !== "string" || html.length < 200) throw new Error("the render came back empty");
    return html;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** The id of the first paint's container (src/lib/firstPaint.ts removes it; index.css styles it). */
export const FIRST_PAINT_ID = "hec-first-paint";

/**
 * The container: a layer over the app (index.css), in the Ivory scope so its tokens apply before the app sets the theme.
 *
 * C17 (A41): its fields can be typed in. Since checkpoint 15 the app's code starts only once this is on screen, so on a
 * slow line it stands alone for a few seconds; the real page takes what was typed (src/lib/firstPaint.ts). So:
 * - the form is a plain block: with no JavaScript, Enter in a form would reload the page and lose what was typed;
 * - the Sign in button is marked `data-hec-submit`: the entry remembers a press and the real page sends the form;
 * - every other button does nothing until the app is there, so it is out of the tab order and says it is unavailable
 *   (index.css lets no tap reach it). Links are real links and work.
 */
export function firstPaintBlock(html) {
  if (/<script/i.test(html)) throw new Error("a script in the first paint");
  const usable = html
    .replace(/<form\b([^>]*)>/g, "<div$1>")
    .replace(/<\/form>/g, "</div>")
    .replace(/<button\b([^>]*)>/g, (_, attrs) =>
      /\btype="submit"/.test(attrs)
        ? `<button data-hec-submit${attrs}>`
        : `<button tabindex="-1" aria-disabled="true"${attrs.replace(/\s+(?:tabindex|aria-disabled)="[^"]*"/gi, "")}>`,
    );
  if ((usable.match(/data-hec-submit/g) ?? []).length !== 1) throw new Error("the first paint needs exactly one Sign in button");
  return `<div id="${FIRST_PAINT_ID}" data-hec-theme="ivory">${usable}</div>`;
}
