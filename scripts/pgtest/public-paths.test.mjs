// Which pages keep a signed-out person where they are (src/lib/publicPaths.ts; R9-LI-AUTH Minor 11).
// When a session ends, useAuth sends the person to sign-in, replacing the entry, EXCEPT on a public page.
// Bundled with esbuild and run in node; the list is held against the routes in src/App.tsx.
import { build } from "esbuild";
import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve, dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const src = (p) => readFileSync(resolve(repo, p), "utf8");
let pass = 0, fail = 0;
const ok = (name, cond, detail = "") => {
  if (cond) { pass++; console.log(`  PASS  ${name}`); }
  else { fail++; console.log(`  FAIL  ${name}${detail ? ` :: ${detail}` : ""}`); }
};

const out = await build({ entryPoints: [resolve(repo, "src/lib/publicPaths.ts")], bundle: true, format: "esm", platform: "neutral", write: false, logLevel: "silent" });
const f = join(tmpdir(), `public-paths-${process.pid}.mjs`);
writeFileSync(f, out.outputFiles[0].text);
const { isPublicPath, PUBLIC_PATHS } = await import(pathToFileURL(f).href);

for (const p of ["/auth", "/auth/", "/auth/reset-password", "/claim", "/feedback", "/watch/abc123", "/.lovable/oauth/consent"]) {
  ok(`public: ${p}`, isPublicPath(p) === true);
}
for (const p of ["/", "/admin", "/teacher/dashboard", "/family/dashboard", "/tuition", "/watch", "/watch/a/b", "/claimed", "/feedback/x", "/authx"]) {
  ok(`not public: ${p}`, isPublicPath(p) === false);
}

// Every public path is a real route. (Signed-in pages use several guards, so the reverse is not checked here.)
const app = src("src/App.tsx");
for (const p of PUBLIC_PATHS) ok(`${p} is a route in App.tsx`, app.includes(`path="${p}"`));

// useAuth uses it, with replace.
const auth = src("src/hooks/useAuth.tsx");
ok("useAuth keeps a public page and replaces the entry otherwise", /if \(typeof window === "undefined" \|\| !isPublicPath\(window\.location\.pathname\)\) navigate\("\/auth", \{ replace: true \}\);/.test(auth));
ok("useAuth imports the helper", /from "@\/lib\/publicPaths"/.test(auth));
const beforeSignOut = auth.split("const signOut = async ()")[0];
const navAuthCalls = beforeSignOut.match(/navigate\("\/auth"/g) ?? [];
const guardedCalls = beforeSignOut.match(/!isPublicPath\(window\.location\.pathname\)\)\s*(?:\{\s*)?navigate\("\/auth",\s*\{\s*replace:\s*true\s*\}\)/g) ?? [];
ok("every automatic navigate('/auth') in useAuth (including visibilitychange) guards with isPublicPath", navAuthCalls.length >= 2 && navAuthCalls.length === guardedCalls.length, `calls=${navAuthCalls.length} guarded=${guardedCalls.length}`);
ok("useAuth clears React Query cache on both signOut and cross-tab SIGNED_OUT", (auth.match(/queryClient\?\.clear\(\)/g) ?? []).length >= 2);

// One list (R10-LI-AUTH): the startup guard reads the same module, so the OAuth consent page keeps its request.
const guard = src("src/components/StartupGuard.tsx");
ok("StartupGuard uses the shared list", /from "@\/lib\/publicPaths"/.test(guard) && !/const PUBLIC_PATHS = \[/.test(guard));
ok("the OAuth consent page is public (it sends to /auth?next= itself)", isPublicPath("/.lovable/oauth/consent") && /\/auth\?next=/.test(src("src/pages/OAuthConsent.tsx")));

console.log(`\npublic-paths: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
