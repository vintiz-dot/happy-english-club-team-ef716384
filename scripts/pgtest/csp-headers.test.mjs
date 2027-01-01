// The Content-Security-Policy's script hashes (public/_headers; docs/evidence/CSP.md). Aurelia C9 lead (R11/R12-LI-AUTH
// Minor 7): until now only sign-in's preload hash was held (preload-sign-in.test.mjs); the theme-boot script and the
// one inline handler were recomputed by hand. This suite recomputes all four from the files and fails when a script or
// the handler changes and the policy does not, or when the policy keeps a hash nothing needs.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const read = (p) => readFileSync(resolve(repo, p), "utf8");
let pass = 0, fail = 0;
const ok = (name, cond, detail = "") => {
  if (cond) { pass++; console.log(`  PASS  ${name}`); }
  else { fail++; console.log(`  FAIL  ${name}${detail ? ` :: ${detail}` : ""}`); }
};
const sha = (text) => `'sha256-${createHash("sha256").update(text, "utf8").digest("base64")}'`;

const headers = read("public/_headers");
const policyLine = headers.split(/\r?\n/).find((l) => /^\s*Content-Security-Policy(-Report-Only)?:/.test(l)) ?? "";
ok("the policy line is there", !!policyLine);
const scriptSrc = (/script-src ([^;]+);/.exec(policyLine) ?? [])[1] ?? "";
const listed = scriptSrc.match(/'sha256-[A-Za-z0-9+/=]+'/g) ?? [];
const needed = new Map();

// 1, 2. The theme-boot <script> in index.html, as git and Cloudflare's build hold it (LF) and as a dist built on a
// Windows checkout holds it (CRLF). Vite copies an inline classic script into dist unchanged.
const html = read("index.html").replace(/\r\n/g, "\n");
const inline = [...html.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g)];
ok("index.html has exactly one inline script (the theme boot); any other needs its own hash here", inline.length === 1, `${inline.length}`);
if (inline.length) {
  const body = inline[0][2];
  needed.set("theme boot (LF)", sha(body));
  needed.set("theme boot (CRLF)", sha(body.replace(/\n/g, "\r\n")));
}

// 3. Sign-in's preload script (one line, the same text in every build).
const { SIGN_IN_PRELOAD_SCRIPT } = await import(pathToFileURL(resolve(repo, "scripts/vite/preload-sign-in.mjs")).href);
needed.set("sign-in preload", sha(SIGN_IN_PRELOAD_SCRIPT));

// 4. The one inline handler 'unsafe-hashes' allows: the fallback PDF's logo.
const handlers = [...read("src/components/homework/HomeworkPdfDownload.tsx").matchAll(/\bonerror="([^"]*)"/g)].map((m) => m[1]);
ok("HomeworkPdfDownload.tsx has exactly one inline onerror handler", handlers.length === 1, JSON.stringify(handlers));
if (handlers.length) needed.set("the PDF logo's onerror", sha(handlers[0]));
ok("'unsafe-hashes' is there for that handler", /'unsafe-hashes'/.test(scriptSrc));

for (const [what, hash] of needed) ok(`script-src holds the hash of ${what}`, listed.includes(hash), `${hash} not in the policy`);
const extra = listed.filter((h) => ![...needed.values()].includes(h));
ok("script-src holds no hash that nothing needs", extra.length === 0, extra.join(" "));
ok("no 'unsafe-inline' in script-src", !/'unsafe-inline'/.test(scriptSrc));

// 5. What the browsers' reports keep (functions/csp-report.js): the screen, never a secret in its path. Made-up values.
{
  const { screenOf, sourceOf, blockedOf } = await import(pathToFileURL(resolve(repo, "functions/csp-report.js")).href);
  const hex32 = "0123456789abcdef".repeat(2), word = "abcdefghijklmnopqrstuv", at = (path) => `https://school.test${path}`;
  for (const [path, want] of [
    [`/r/${hex32}`, "/r/:token"], [`/r/${hex32}/lesson/12?x=1#y`, "/r/:token/lesson/:n"], [`/watch/${hex32}aa`, "/watch/:token"],
    [`/r-manifest/${hex32}`, "/r-manifest/:token"], [`/cal/${hex32}`, "/cal/:token"], [`/cal/${hex32}.ics`, "/cal/:token"],
    [`/z/${hex32}`, "/z/:token"], [`/diagnostic/${word}`, "/diagnostic/:token"], [`/elsewhere/${hex32}`, "/elsewhere/:token"],
    ["/students/2f0c0000-0000-4000-8000-000000000001/tuition", "/students/:id/tuition"],
    ["/teacher/vocabulary-audit", "/teacher/vocabulary-audit"], ["/student/lesson-reports", "/student/lesson-reports"], ["/", "/"],
  ]) ok(`a report keeps the screen only: ${want}`, screenOf(at(path)) === want, screenOf(at(path)));
  const left = [sourceOf(at(`/r/${hex32}?a=b`)), sourceOf(`/r/${hex32}`), blockedOf(`/r/${hex32}`), blockedOf(at(`/watch/${hex32}`))].join(" ");
  ok("the script's address and what was blocked carry no secret either", !left.includes("0123456789"), left);
}

// Cloudflare's limit.
const long = headers.split(/\r?\n/).filter((l) => l.length >= 2000);
ok("every _headers line is under 2,000 characters", long.length === 0, `${long.length} too long`);
ok("the comment names this suite", /csp-headers\.test\.mjs/.test(headers));

console.log(`\ncsp-headers: ${pass} passed, ${fail} failed`);
process.exitCode = fail ? 1 : 0;
