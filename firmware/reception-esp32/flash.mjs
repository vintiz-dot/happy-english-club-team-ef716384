#!/usr/bin/env node
// Build and flash the reception ESP32.
//   node firmware/reception-esp32/flash.mjs --ssid HEC [--pass <wifi password>] [--port COM12] [--monitor] [--build-only]
//   node firmware/reception-esp32/flash.mjs --ssid HEC [--pass <wifi password>] --ota [address]
// --ota sends the build over the reception wifi (no USB): this laptop must be on the same wifi as the
// board; address defaults to hec-reception.local (the board prints its address at start). Needs a board
// that already runs a build with updates over wifi. The update password is made once and kept in
// config.json (otaPass); Windows may ask once to let Python through the firewall: allow it.
// Reads the display token, the TVs' addresses/MACs/key and the feed address from the
// PC helper's ~/.hec-reception/config.json, writes them with the wifi into a
// secrets.h in a build copy under ~/hec-tools (never in the repo), then flashes.
// The wifi password may also come from HEC_WIFI_PASS, an existing build secrets.h, or
// Windows `netsh wlan show profile name=<ssid> key=clear` (kept in memory, never printed).
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { appendFileSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const arg = (n) => { const i = process.argv.indexOf(`--${n}`); return i > -1 ? process.argv[i + 1] : undefined; };
const flag = (n) => process.argv.includes(`--${n}`);

const cfgPath = join(homedir(), ".hec-reception", "config.json");
const cfg = JSON.parse(readFileSync(cfgPath, "utf8"));
if (!cfg.otaPass) { cfg.otaPass = randomBytes(12).toString("hex"); writeFileSync(cfgPath, JSON.stringify(cfg, null, 2)); }
const OTA_HOST = "hec-reception";
const build = join(homedir(), "hec-tools", "esp32-reception-project");

function readWifiPassFromSecrets(p) {
  if (!existsSync(p)) return undefined;
  const txt = readFileSync(p, "utf8");
  const m = txt.match(/^\s*#define\s+WIFI_PASS\s+("(?:\\.|[^"\\])*")\s*$/m);
  if (!m) return undefined;
  try { return JSON.parse(m[1]); } catch { return undefined; }
}

function readWifiPassFromNetsh(ssidName) {
  if (process.platform !== "win32" || !ssidName) return undefined;
  const r = spawnSync("netsh", ["wlan", "show", "profile", `name=${ssidName}`, "key=clear"], { encoding: "utf8" });
  if (r.status !== 0 || !r.stdout) return undefined;
  const m = r.stdout.match(/Key Content\s*:\s*(.+)/i);
  return m ? m[1].trim() : undefined;
}

const ssid = arg("ssid") ?? "HEC";
const pass = arg("pass") ?? process.env.HEC_WIFI_PASS ?? readWifiPassFromSecrets(join(build, "src", "secrets.h")) ?? readWifiPassFromNetsh(ssid);
if (!ssid || !pass) { console.error("Give --ssid and --pass (or HEC_WIFI_PASS)."); process.exit(1); }
for (const k of ["token", "clientKey", "feedUrl", "apiKey", "tvIp", "tvMac"]) {
  if (!cfg[k]) { console.error(`config.json has no ${k}. Run the PC helper's setup/pair/show first.`); process.exit(1); }
}
const c = (s) => JSON.stringify(String(s)); // C string literal (JSON escapes are valid C)

const sam1Ip = cfg.sam1Ip ?? "192.168.1.10";
const sam1Mac = cfg.sam1Mac ?? "b8:b4:09:06:b8:44";
const sam2Ip = cfg.sam2Ip ?? "192.168.1.136";
const sam2Mac = cfg.sam2Mac ?? "38:68:a4:b3:29:5c";
const skyIp = cfg.skyIp ?? "192.168.1.250";
const skyMac = cfg.skyMac ?? "f6:b6:33:e3:2c:94";

rmSync(build, { recursive: true, force: true });
mkdirSync(build, { recursive: true });
cpSync(join(here, "src"), join(build, "src"), { recursive: true });
cpSync(join(here, "platformio.ini"), join(build, "platformio.ini"));
writeFileSync(join(build, "src", "secrets.h"), `#pragma once
#define WIFI_SSID ${c(ssid)}
#define WIFI_PASS ${c(pass)}
#define TV_IP ${c(cfg.tvIp)}
#define TV_MAC ${c(cfg.tvMac)}
#define SAM1_IP ${c(sam1Ip)}
#define SAM1_MAC ${c(sam1Mac)}
#define SAM2_IP ${c(sam2Ip)}
#define SAM2_MAC ${c(sam2Mac)}
#define SKY_IP ${c(skyIp)}
#define SKY_MAC ${c(skyMac)}
#define TV_CLIENT_KEY ${c(cfg.clientKey)}
#define DISPLAY_TOKEN ${c(cfg.token)}
#define FEED_URL ${c(cfg.feedUrl)}
#define FEED_API_KEY ${c(cfg.apiKey)}
#define OTA_HOST ${c(OTA_HOST)}
#define OTA_PASS ${c(cfg.otaPass)}
`);

function findPioCmd() {
  const candidates = [
    join(homedir(), ".platformio", "penv", "Scripts", "platformio.exe"),
    join(homedir(), "AppData", "Roaming", "Python", "Python313", "Scripts", "platformio.exe"),
    "platformio",
  ];
  for (const exe of candidates) {
    if (exe === "platformio" || existsSync(exe)) {
      const probe = spawnSync(exe, ["--version"], { stdio: "ignore" });
      if (probe.status === 0) return [exe];
    }
  }
  return ["python", "-m", "platformio"];
}

const pioCmd = findPioCmd();
// With --ota the upload line carries the update password: print the output with it hidden.
const hide = (b) => String(b ?? "").split(cfg.otaPass).join("********").split(pass).join("********");
const pio = (args, quiet) => {
  const [cmd, ...prefix] = pioCmd;
  if (!quiet) return spawnSync(cmd, [...prefix, ...args], { cwd: build, stdio: "inherit" }).status;
  const r = spawnSync(cmd, [...prefix, ...args], { cwd: build, maxBuffer: 64 * 1024 * 1024 });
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
