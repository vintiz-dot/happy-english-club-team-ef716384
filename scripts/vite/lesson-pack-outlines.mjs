// Lesson packs: what the SERVER needs to know of the lesson slides (owner, 10 Dec 2026).
//
// The slides live in the website's code, so the 20:00 Zalo run sheet (edge function zalo-bot) cannot read them from the
// database. At build this writes small static files into the site, and the function fetches them from there:
//   /lesson-pack/catalog.json       every book's lessons in teaching order (which lesson comes after which);
//   /lesson-pack/decks/<id>.json    one lesson's outline: timed steps, pages, what to prepare, homework to set.
// Both are made by the same rules the page uses (src/lib/lessonPack/runSheet.ts: buildCatalog, deckOutline).
// They carry no child's name and nothing a signed-out visitor could not see in a printed lesson plan's headings;
// answers, scripts and teacher notes are not in an outline.
//
// In `vite dev` the same files are served from memory, made on the first request.
import { build } from "esbuild";
import { mkdirSync, statSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const alias = (repo) => ({ name: "alias", setup(b) {
  b.onResolve({ filter: /^@\// }, (a) => {
    const base = resolve(repo, "src", a.path.slice(2));
    for (const ext of ["", ".ts", ".tsx", "/index.ts", "/index.tsx"]) {
      try { if (statSync(base + ext).isFile()) return { path: base + ext }; } catch { /* next */ }
    }
    return { path: base };
  });
} });

async function load(repo, entry, tag) {
  const cache = resolve(repo, "node_modules", ".cache", "lesson-pack");
  mkdirSync(cache, { recursive: true });
  const out = resolve(cache, `${tag}-${process.pid}-${Date.now()}.mjs`);
  await build({ entryPoints: [resolve(repo, entry)], bundle: true, format: "esm", platform: "node", outfile: out, logLevel: "silent", plugins: [alias(repo)], packages: "external" });
  try { return await import(pathToFileURL(out).href); } finally { try { rmSync(out); } catch { /* left for the cache to clear */ } }
}

/** { "lesson-pack/catalog.json": "...", "lesson-pack/decks/<id>.json": "..." } for every lesson the app holds. */
export async function lessonPackFiles(repo) {
  const [{ UNITS }, rules] = await Promise.all([
    load(repo, "src/content/lessonDecks/index.ts", "units"),
    load(repo, "src/lib/lessonPack/runSheet.ts", "rules"),
  ]);
  const files = { "lesson-pack/catalog.json": JSON.stringify(rules.buildCatalog(UNITS)) };
  for (const unit of UNITS) {
    for (const deck of unit.decks) {
      if (!/^[a-z0-9-]{1,80}$/.test(deck.id)) throw new Error(`lesson pack: "${deck.id}" cannot be a file name`);
      files[`lesson-pack/decks/${deck.id}.json`] = JSON.stringify(rules.deckOutline(deck, unit));
    }
  }
  return files;
}

export function lessonPackOutlines({ repo }) {
  let made = null;
  const files = () => (made ??= lessonPackFiles(repo).catch((e) => { made = null; throw e; }));
  return {
    name: "hec-lesson-pack-outlines",
    async generateBundle() {
      for (const [fileName, source] of Object.entries(await lessonPackFiles(repo))) this.emitFile({ type: "asset", fileName, source });
    },
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const path = (req.url ?? "").split("?")[0].replace(/^\//, "");
        if (!path.startsWith("lesson-pack/") || !path.endsWith(".json")) return next();
        try {
          const body = (await files())[path];
          if (body == null) { res.statusCode = 404; return res.end("{}"); }
          res.setHeader("content-type", "application/json");
          res.end(body);
        } catch (e) { next(e); }
      });
    },
  };
}
