// Class highlights, 10 Dec 2026: two clips shrunk in the browser had their picture stop part-way (20 s of 32 s,
// 49 s of 90 s) while the sound ran on, so they froze everywhere. shrinkForTv now reads the shrunk copy's frame
// times, makes it again once if the picture stops early, and otherwise sends the ORIGINAL, never the broken copy.
// Runs the real check (mediabunny, frame times only) on two tiny MP4s: picture to 20 s with 32 s of sound, and a
// whole one.
import { transform } from "esbuild";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
let pass = 0, fail = 0;
const eq = (n, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  console.log(`  ${g === w ? "PASS" : "FAIL"}  ${n}${g === w ? "" : ` :: got ${g}, want ${w}`}`);
  g === w ? pass++ : fail++;
};
const tmp = mkdtempSync(join(tmpdir(), "shrink-check-"));
const out = join(tmp, "shrink.mjs");
const src = readFileSync(resolve(repo, "src/lib/video/shrinkForTv.ts"), "utf8");
writeFileSync(out, (await transform(src, { loader: "ts", format: "esm" })).code.replace('import("mediabunny")', `import(${JSON.stringify(pathToFileURL(resolve(repo, "node_modules/mediabunny/dist/modules/src/index.js")).href)})`));
const { pictureStops, pictureStopsInFile, SHRINK_TRIES } = await import(pathToFileURL(out).href);

const every = (from, to, step) => { const a = []; for (let t = from; t < to; t += step) a.push(Math.round(t * 1000) / 1000); return a; };
eq("a picture that runs to the end", pictureStops(every(0, 32, 1 / 30), 32), null);
eq("a picture that stops at 20 s of 32 s (7 Dec clip)", pictureStops(every(0, 20, 1 / 30), 32), 20);
eq("a picture that stops at 49 s of 90 s (8 Dec clip)", pictureStops(every(0, 49, 1 / 30), 90), 49);
eq("a long hole in the middle counts too", pictureStops([...every(0, 10, 0.5), ...every(15, 32, 0.5)], 32), 9.5);
eq("frames out of order (B-frames) are fine", pictureStops([0, 0.066, 0.033, 0.1, 0.133], 0.2), null);
eq("no frames at all", pictureStops([], 10), 0);
eq("the shrink is tried twice before the original is sent", SHRINK_TRIES, 2);

const buf = (f) => { const b = readFileSync(resolve(repo, "scripts/fixtures/video", f)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
eq("a real MP4 whose picture stops at 20 s under 32 s of sound", await pictureStopsInFile(buf("picture-stops-at-20s.mp4")), 19.5);
eq("a real MP4 whose picture runs to the end", await pictureStopsInFile(buf("picture-whole-32s.mp4")), null);

const shrink = src.slice(src.indexOf("export async function shrinkForTv"));
eq("the broken copy is never returned: kind broken carries the ORIGINAL file", /return \{ kind: "broken", file, stopsAt \}/.test(shrink), true);
const index = readFileSync(resolve(repo, "src/lib/highlightUploads/index.ts"), "utf8");
eq("the upload sends the original and says why", /r\.kind === "broken"[\s\S]{0,200}blob: file, ext, note: \{ key: "note\.shrinkBroken"/.test(index), true);

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
