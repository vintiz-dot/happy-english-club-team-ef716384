#!/usr/bin/env node
// Build and flash the reception ESP32.
//   node firmware/reception-esp32/flash.mjs --ssid HEC --pass <wifi password> [--port COM12] [--monitor] [--build-only]
//   node firmware/reception-esp32/flash.mjs --ssid HEC --pass <wifi password> --ota [address]
// --ota sends the build over the reception wifi (no USB): this laptop must be on the same wifi as the
// board; address defaults to hec-reception.local (the board prints its address at start). Needs a board
// that already runs a build with updates over wifi. The update password is made once and kept in
// config.json (otaPass); Windows may ask once to let Python through the firewall: allow it.
// Reads the display token, the TV's address/MAC/key and the feed address from the
// PC helper's ~/.hec-reception/config.json, writes them with the wifi into a
// secrets.h in a build copy under ~/hec-tools (never in the repo), then flashes.
// The wifi password may also come from the HEC_WIFI_PASS environment variable.
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { appendFileSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const arg = (n) => { const i = process.argv.indexOf(`--${n}`); return i > -1 ? process.argv[i + 1] : undefined; };
const flag = (n) => process.argv.includes(`--${n}`);

const cfgPath = join(homedir(), ".hec-reception", "config.json");
const cfg = JSON.parse(readFileSync(cfgPath, "utf8"));
if (!cfg.otaPass) { cfg.otaPass = randomBytes(12).toString("hex"); writeFileSync(cfgPath, JSON.stringify(cfg, null, 2)); }
const OTA_HOST = "hec-reception";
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
#define OTA_HOST ${c(OTA_HOST)}
#define OTA_PASS ${c(cfg.otaPass)}
`);

// With --ota the upload line carries the update password: print the output with it hidden.
const hide = (b) => String(b ?? "").split(cfg.otaPass).join("********");
const pio = (args, quiet) => {
  if (!quiet) return spawnSync("python", ["-m", "platformio", ...args], { cwd: build, stdio: "inherit" }).status;
  const r = spawnSync("python", ["-m", "platformio", ...args], { cwd: build, maxBuffer: 64 * 1024 * 1024 });
  process.stdout.write(hide(r.stdout)); process.stderr.write(hide(r.stderr));
  return r.status;
};
const ota = flag("ota");
const otaArg = arg("ota");
const otaAddr = otaArg && !otaArg.startsWith("--") ? otaArg : `${OTA_HOST}.local`;
if (ota) appendFileSync(join(build, "platformio.ini"), `
[env:ota]
extends = env:esp32dev
upload_protocol = espota
upload_port = ${otaAddr}
upload_flags = --auth=${cfg.otaPass}
`);
const port = arg("port");
const portArgs = !ota && port ? ["--upload-port", port] : [];
const env = ["-e", ota ? "ota" : "esp32dev"];
let code = pio(["run", ...env, ...(flag("build-only") ? [] : ["-t", "upload", ...portArgs])], ota);
if (code === 0 && flag("monitor")) code = pio(["device", "monitor", "-b", "115200", ...(port ? ["-p", port] : [])]);
process.exit(code ?? 1);
