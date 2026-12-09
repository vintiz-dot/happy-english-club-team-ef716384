#!/usr/bin/env node
// Preview videos of the reception TV's animations (public/reception-tv/motion.js).
//
//   node scripts/reception-motion-render.mjs --out <folder> [--ids word-drop,clock] [--item 0] [--at 17:05] [--size 1280x720]
//
// Opens the display page with made-up data (?demo=1&motion=<id>&capture=1) in
// a headless Chromium and records it frame by frame: every CSS animation is
// paused and moved to the frame's time, and the counters are set with
// HEC_MOTION.seek(t), so each video is exactly what the TV draws, at a steady
// 30 frames a second whatever the machine's speed. Writes one MP4 per
// animation, all of them in one MP4 (all-20.mp4) and a picture of each at
// 6 seconds (contact-sheet.png).
//
// Needs Playwright with its Chromium (`npm i -D playwright && npx playwright install chromium`
// if it is not installed already) and ffmpeg on the PATH.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import http from "node:http";
import { createRequire } from "node:module";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "public", "reception-tv");
const arg = (name, dflt) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : dflt; };
const OUT = resolve(arg("out", "reception-motion-previews"));
const ITEM = +arg("item", "0");
const AT = arg("at", "17:05");
const [VW, VH] = arg("size", "1280x720").split("x").map(Number);
const FPS = 30, SECONDS = 10;

let chromium;
try { ({ chromium } = createRequire(import.meta.url)("playwright")); }
catch { console.error("Playwright is not installed: npm i -D playwright && npx playwright install chromium"); process.exit(1); }
if (spawnSync("ffmpeg", ["-version"]).status !== 0) { console.error("ffmpeg is not on the PATH"); process.exit(1); }

// the display's files, served as the TV's app would open them
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".mp4": "video/mp4" };
const server = http.createServer((req, res) => {
  const p = join(ROOT, decodeURIComponent(req.url.split(/[?#]/)[0]));
  if (!p.startsWith(ROOT) || !existsSync(p) || statSync(p).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "Content-Type": TYPES[extname(p)] || "application/octet-stream" });
  res.end(readFileSync(p));
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const base = `http://127.0.0.1:${server.address().port}/index.html`;

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: VW, height: VH }, deviceScaleFactor: 1 });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));

await page.goto(`${base}?demo=1&motion=word-drop&capture=1`);
const all = await page.evaluate(() => window.HEC_MOTION.ids);
const ids = arg("ids", "") ? arg("ids").split(",") : all;

function encoder(file) {
  const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(FPS), "-i", "-",
    "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p", "-movflags", "+faststart", file], { stdio: ["pipe", "inherit", "inherit"] });
  const done = new Promise((ok, bad) => ff.on("close", (code) => (code ? bad(new Error(`ffmpeg exited ${code}`)) : ok())));
  return { write: (buf) => new Promise((ok) => (ff.stdin.write(buf) ? ok() : ff.stdin.once("drain", ok))), end: () => { ff.stdin.end(); return done; } };
}

const stills = [];
for (const id of ids) {
  await page.goto(`${base}?demo=1&motion=${id}&item=${ITEM}&capture=1&at=${AT}`);
  // no cross-fade from a previous scene in a single clip; the clock above shows the preview's time
  await page.addStyleTag({ content: ".scene{-webkit-transition:none!important;transition:none!important}" });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => document.querySelector(".scene.on .mo") && document.getAnimations().length > 0);
  await page.evaluate((at) => {
    for (let i = 1; i < 100000; i++) clearInterval(i); // the ticker, the clock: moved by hand below
    document.getElementById("clock-time").textContent = at.length === 4 ? "0" + at : at;
  }, AT);
  const file = join(OUT, `${String(all.indexOf(id) + 1).padStart(2, "0")}-${id}.mp4`);
  const enc = encoder(file);
  for (let f = 0; f < FPS * SECONDS; f++) {
    const t = f / FPS;
    await page.evaluate((t) => {
      for (const a of document.getAnimations()) { a.pause(); a.currentTime = t * 1000; }
      window.HEC_MOTION.seek(t);
      const tr = document.getElementById("ticker-track"), x = "translateX(" + (-45 * t).toFixed(1) + "px)";
      tr.style.webkitTransform = tr.style.transform = x;
    }, t);
    const shot = await page.screenshot({ type: "png" });
    await enc.write(shot);
    if (f === FPS * 6) { const still = join(OUT, `.still-${String(stills.length).padStart(2, "0")}.png`); writeFileSync(still, shot); stills.push(still); }
  }
  await enc.end();
  console.log("wrote", file);
}
await browser.close();
server.close();

// all of them in one, and a picture of each
if (ids.length > 1) {
  const list = join(OUT, ".list.txt");
  writeFileSync(list, ids.map((id) => `file '${join(OUT, `${String(all.indexOf(id) + 1).padStart(2, "0")}-${id}.mp4`)}'`).join("\n"));
  spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", list, "-c", "copy", "-movflags", "+faststart", join(OUT, "all-20.mp4")], { stdio: "inherit" });
  rmSync(list);
  const cols = 4, rows = Math.ceil(stills.length / cols);
  spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", "1", "-i", join(OUT, ".still-%02d.png"),
    "-vf", `scale=480:-1,tile=${cols}x${rows}:padding=8:margin=8:color=0x071330`, "-frames:v", "1", join(OUT, "contact-sheet.png")], { stdio: "inherit" });
}
for (const s of stills) rmSync(s);
if (errors.length) { console.error("page errors:\n" + errors.join("\n")); process.exit(1); }
console.log("done:", OUT);
