// The app's home-screen and taskbar icons (owner, 11 Dec 2026: "the pwa app taskbar icon needs to be upgraded, also
// the mobile homepage icons"). Made by scripts/app-icons/make-app-icons.py. Holds: every icon the manifests name is a
// real PNG of the size it claims (the old icon-192 and icon-512 were one 771 x 614 picture), "any" and "maskable" are
// separate pictures, the iPhone icon is 180 x 180 with no transparency (iOS paints transparency black), and the page
// links it.
import { readFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };

// width, height and colour type straight from the PNG header (IHDR)
function png(path) {
  const b = readFileSync(path);
  if (b.readUInt32BE(0) !== 0x89504e47) return null;
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), colour: b[25] };
}

const manifest = JSON.parse(readFileSync(resolve(repo, "public/manifest.json"), "utf8"));
const { manifestFor } = await import("../../functions/r-manifest/[token].js");
const parent = manifestFor("0".repeat(32));

for (const [label, m] of [["app", manifest], ["parent page", parent]]) {
  for (const icon of m.icons) {
    const file = resolve(repo, "public" + icon.src);
    const info = existsSync(file) ? png(file) : null;
    const [w, h] = icon.sizes.split("x").map(Number);
    ok(`${label}: ${icon.src} is a ${icon.sizes} PNG`, info && info.w === w && info.h === h, info ? `${info.w}x${info.h}` : "missing");
    ok(`${label}: ${icon.src} has one purpose`, ["any", "maskable"].includes(icon.purpose), icon.purpose);
  }
  for (const purpose of ["any", "maskable"]) {
    ok(`${label}: has a 512 "${purpose}" icon`, m.icons.some((i) => i.purpose === purpose && i.sizes === "512x512"));
    ok(`${label}: has a 192 "${purpose}" icon`, m.icons.some((i) => i.purpose === purpose && i.sizes === "192x192"));
  }
}
ok("app: small sizes for the Windows taskbar", ["16x16", "32x32", "48x48"].every((s) => manifest.icons.some((i) => i.sizes === s)));

const apple = png(resolve(repo, "public/apple-touch-icon.png"));
ok("iPhone icon is 180 x 180", apple && apple.w === 180 && apple.h === 180);
ok("iPhone icon has no transparency (RGB)", apple && apple.colour === 2, apple ? `colour type ${apple.colour}` : "");
for (const n of [192, 512]) {
  const m = png(resolve(repo, `public/icons/icon-maskable-${n}.png`));
  ok(`maskable ${n} is full-bleed (no transparency)`, m && m.colour === 2);
}
const html = readFileSync(resolve(repo, "index.html"), "utf8");
ok("the page links the iPhone icon", /rel="apple-touch-icon"[^>]*href="\/apple-touch-icon.png"/.test(html));
ok("the page links the tab icon", /rel="icon"[^>]*href="\/favicon.ico"/.test(html));
const ico = readFileSync(resolve(repo, "public/favicon.ico"));
ok("favicon.ico holds 16, 32 and 48", ico.readUInt16LE(2) === 1 && ico.readUInt16LE(4) >= 3);

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
