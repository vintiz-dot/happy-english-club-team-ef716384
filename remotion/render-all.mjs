#!/usr/bin/env node
// Renders every reception TV screen (src/scenes.ts) to out/<id>.mp4 with Remotion,
// frame by frame from the real display page, so each video is what the TV draws.
//   npm run render -- [--ids Welcome,Leaderboard] [--scale 1] [--browser-executable <chrome>]
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const all = [...readFileSync(new URL("./src/scenes.ts", import.meta.url), "utf8").matchAll(/id: "(\w+)"/g)].map((m) => m[1]);
const ids = arg("ids") ? arg("ids").split(",") : all;
const extra = arg("browser-executable") ? [`--browser-executable=${arg("browser-executable")}`] : [];
// a full Chrome (not the headless shell) loads the web fonts where the shell's certificates fail
if (arg("chrome-mode")) extra.push(`--chrome-mode=${arg("chrome-mode")}`);
mkdirSync("out", { recursive: true });
for (const id of ids) {
  console.log(`rendering ${id}`);
  const r = spawnSync("npx", ["remotion", "render", "src/index.ts", id, `out/${id}.mp4`, `--scale=${arg("scale", "1")}`, "--log=error", ...extra], { stdio: "inherit" });
  if (r.status !== 0) { console.error(`${id} failed`); process.exitCode = 1; }
}
