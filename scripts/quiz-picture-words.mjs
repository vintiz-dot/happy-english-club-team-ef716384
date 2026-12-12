// Writes supabase/functions/_lib/picture-words.ts: the words that have a real photo, copied for the edge function
// (which cannot import from src). Run after adding a photo to photos.ts or pictures.ts: node scripts/quiz-picture-words.mjs
import { build } from "esbuild";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const out = resolve(tmpdir(), `quiz-picture-words.${process.pid}.mjs`);
await build({ entryPoints: [resolve(repo, "src/lib/lessonQuizPictures.ts")], bundle: true, format: "esm", outfile: out, logLevel: "silent", alias: { "@": resolve(repo, "src") } });
const { pictureWords } = await import(pathToFileURL(out).href);
const words = pictureWords();
const lines = [];
let line = " ";
for (const w of words) { const piece = ` ${JSON.stringify(w)},`; if ((line + piece).length > 118) { lines.push(line); line = " "; } line += piece; }
lines.push(line);
writeFileSync(resolve(repo, "supabase/functions/_lib/picture-words.ts"), `/**
 * The words that have a real photo in public/deck-photos, for the review quiz of the youngest classes: a "listen"
 * or "match" question is kept only when every one of its words is here (lesson-report-draft.ts hasPicture).
 *
 * A COPY, written by a script: the lists themselves are src/content/speakWords/photos.ts and
 * src/lib/lessonDecks/pictures.ts (src/lib/lessonQuizPictures.ts pictureWords). After adding a photo there, run
 *   node scripts/quiz-picture-words.mjs
 * scripts/pgtest/quiz-floor.test.mjs fails while this file is behind.
 *
 * Imports nothing.
 */
export const PICTURE_WORDS: string[] = [
${lines.join("\n")}
];
`);
console.log(words.length, "words");
