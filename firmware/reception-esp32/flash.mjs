#!/usr/bin/env node
// Build and flash the reception ESP32.
//   node firmware/reception-esp32/flash.mjs --ssid HEC --pass <wifi password> [--port COM12] [--monitor] [--build-only]
// Reads the display token, the TV's address/MAC/key and the feed address from the
// PC helper's ~/.hec-reception/config.json, writes them with the wifi into a
// secrets.h in a build copy under ~/hec-tools (never in the repo), then flashes.
// The wifi password may also come from the HEC_WIFI_PASS environment variable.
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const arg = (n) => { const i = process.argv.indexOf(`--${n}`); return i > -1 ? process.argv[i + 1] : undefined; };
const flag = (n) => process.argv.includes(`--${n}`);

const cfg = JSON.parse(readFileSync(join(homedir(), ".hec-reception", "config.json"), "utf8"));
const ssid = arg("ssid"), pass = arg("pass") ?? process.env.HEC_WIFI_PASS;
if (!ssid || !pass) { console.error("Give --ssid and --pass (or HEC_WIFI_PASS)."); process.exit(1); }
for (const k of ["token", "clientKey", "feedUrl", "apiKey", "tvIp", "tvMac"]) {
  if (!cfg[k]) { console.error(`config.json has no ${k}. Run the PC helper's setup/pair/show first.`); process.exit(1); }
}
const c = (s) => JSON.stringify(String(s)); // C string literal (JSON escapes are valid C)

const build = join(homedir(), "hec-tools", "esp32-reception-project");
rmSync(build, { recursive: true, force: true });
mkdirSync(build, { recursive: true });
cpSync(join(here, "src"), join(build, "src"), { recursive: true });
cpSync(join(here, "platformio.ini"), join(build, "platformio.ini"));
writeFileSync(join(build, "src", "secrets.h"), `#pragma once
#define WIFI_SSID ${c(ssid)}
#define WIFI_PASS ${c(pass)}
#define TV_IP ${c(cfg.tvIp)}
#define TV_MAC ${c(cfg.tvMac)}
#define TV_CLIENT_KEY ${c(cfg.clientKey)}
#define DISPLAY_TOKEN ${c(cfg.token)}
#define FEED_URL ${c(cfg.feedUrl)}
#define FEED_API_KEY ${c(cfg.apiKey)}
`);

const pio = (args) => spawnSync("python", ["-m", "platformio", ...args], { cwd: build, stdio: "inherit" }).status;
const port = arg("port");
const portArgs = port ? ["--upload-port", port] : [];
let code = pio(["run", ...(flag("build-only") ? [] : ["-t", "upload", ...portArgs])]);
if (code === 0 && flag("monitor")) code = pio(["device", "monitor", "-b", "115200", ...(port ? ["-p", port] : [])]);
process.exit(code ?? 1);
