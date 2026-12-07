// The Windows installer: the TV helper copied in, rclone fetched and checked (scripts/get-rclone.mjs), then electron-builder. The update address (HEC_UPDATES_URL, the
// public R2 folder lib/updater.cjs reads from) is baked in; a build without one gets "updates.invalid", which the app
// takes as "no updates" (installed by hand).
import { spawnSync } from "node:child_process";
const env = { ...process.env, HEC_UPDATES_URL: (process.env.HEC_UPDATES_URL || "").trim() || "https://updates.invalid/" };
const run = (cmd, args) => {
  const r = spawnSync(cmd, args, { stdio: "inherit", env, shell: process.platform === "win32" });
  if (r.status !== 0) process.exit(r.status ?? 1);
};
run(process.execPath, ["scripts/copy-tv.mjs"]);
run(process.execPath, ["scripts/get-rclone.mjs"]);
run("npx", ["electron-builder", ...(process.argv.slice(2).length ? process.argv.slice(2) : ["--win", "nsis", "--x64"]), "--publish", "never"]);
