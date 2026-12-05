// Copies the reception TV helper from the repo into build/tv, which the installer ships as resources/tv with the
// same layout (scripts/reception-tv.mjs finds public/reception-tv beside it, as in the repo).
// The display token is NOT in the repo (config.js holds only the public feed address) and so not in the app.
import { cpSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "..", "..");
const out = resolve(here, "..", "build", "tv");
rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, "scripts"), { recursive: true });
for (const f of ["reception-tv.mjs", "reception-tv-music.mjs"]) cpSync(join(repo, "scripts", f), join(out, "scripts", f));
cpSync(join(repo, "public", "reception-tv"), join(out, "public", "reception-tv"), {
  recursive: true,
  filter: (p) => !/demo-(feed\.js|video\.mp4|loader\.js)$/.test(p),
});
console.log(`TV helper copied to ${out}`);
