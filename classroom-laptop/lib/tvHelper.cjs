// The reception TV helper (scripts/reception-tv.mjs `watch`), run by the app so nobody starts it by hand.
//
// The helper is the repo's own script, shipped inside the app (resources/tv, copied by scripts/copy-tv.mjs at build)
// and run with the app's own Node (ELECTRON_RUN_AS_NODE), so the laptop needs no Node install. Its settings and
// secrets stay where they always were, outside the app: %USERPROFILE%\.hec-reception\config.json (display token, TV
// key from `pair`). A computer without that file does not run it; "Import TV helper settings..." in the tray copies
// the file from the PC that ran the helper until now. If it ends, it is started again after 30 seconds (as helper.vbs
// did). The ESP32 in reception does most of the same job on its own; it cannot renew the TV's Developer Mode, which
// is why the helper is still wanted.
//
// One helper at a time: an older helper started from the Windows Startup folder (`autostart`) is detected, and the
// tray offers to hand it over to the app (its Startup entry is removed and it is stopped).
const { spawn, execFile } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const HOME = path.join(os.homedir(), ".hec-reception");
const CONFIG = path.join(HOME, "config.json");
const LOG = path.join(HOME, "helper.log");
const STARTUP_LINK = path.join(process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming"),
  "Microsoft", "Windows", "Start Menu", "Programs", "Startup", "HEC Reception TV helper.vbs");
const RESTART_MS = 30_000;

/** Pure: does this config.json text hold what `watch` needs (the display token)? */
function configReady(text) {
  try { const c = JSON.parse(text); return !!(c && typeof c.token === "string" && c.token); } catch { return false; }
}
const hasConfig = () => { try { return configReady(fs.readFileSync(CONFIG, "utf8")); } catch { return false; } };

function ps(command) {
  return new Promise((resolve) => execFile("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", command],
    { windowsHide: true, timeout: 20000 }, (err, stdout) => resolve(err ? "" : String(stdout).trim())));
}

/** Helpers running outside the app (node.exe ... reception-tv.mjs watch), Windows only. */
async function outsideHelpers() {
  if (process.platform !== "win32") return 0;
  const n = Number(await ps("(Get-CimInstance Win32_Process -Filter \"name='node.exe'\" | Where-Object { $_.CommandLine -like '*reception-tv.mjs* watch*' } | Measure-Object).Count"));
  return Number.isFinite(n) ? n : 0;
}

/** Stop the Startup-folder helper for good: its entry, its looping wscript and its node. */
async function takeOverOutside() {
  try { fs.unlinkSync(STARTUP_LINK); } catch { /* not there */ }
  if (process.platform !== "win32") return;
  await ps("Get-CimInstance Win32_Process | Where-Object { ($_.Name -eq 'wscript.exe' -and $_.CommandLine -like '*helper.vbs*') -or ($_.Name -eq 'node.exe' -and $_.CommandLine -like '*reception-tv.mjs* watch*') } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }");
}

function makeTvHelper({ script, log, onState }) {
  let child = null;
  let wanted = false;
  let timer = null;
  let state = "off";
  const set = (s) => { state = s; onState && onState(s); };

  async function start() {
    wanted = true;
    if (child) return;
    if (!hasConfig()) { set("no_settings"); return; }
    if (!fs.existsSync(script)) { set("missing"); log(`tv helper: ${script} is missing from the app`); return; }
    if ((await outsideHelpers()) > 0) { set("outside"); return; }
    if (!wanted || child) return;
    child = spawn(process.execPath, [script, "watch"], {
      env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" }, windowsHide: true, stdio: "ignore", cwd: path.dirname(script),
    });
    set("running");
    log(`tv helper: started (pid ${child.pid}); its log is ${LOG}`);
    child.on("exit", (code) => {
      child = null;
      if (!wanted) { set("off"); return; }
      log(`tv helper: ended (code ${code}); starting again in 30 s`);
      set("restarting");
      timer = setTimeout(() => { timer = null; if (wanted) void start(); }, RESTART_MS);
    });
  }

  function stop() {
    wanted = false;
    if (timer) { clearTimeout(timer); timer = null; }
    if (child) { try { child.kill(); } catch {} child = null; }
    set("off");
  }

  /** Copy a config.json chosen by the person into place (kept as config.json.before-app if one was there). */
  function importConfig(file) {
    const text = fs.readFileSync(file, "utf8");
    if (!configReady(text)) throw new Error("That file has no display token: choose the config.json from the .hec-reception folder of the PC that ran the TV helper.");
    fs.mkdirSync(HOME, { recursive: true });
    if (fs.existsSync(CONFIG)) fs.copyFileSync(CONFIG, `${CONFIG}.before-app`);
    fs.writeFileSync(CONFIG, text);
  }

  return { start, stop, state: () => state, importConfig, takeOver: async () => { await takeOverOutside(); if (wanted) { child = null; await start(); } } };
}

module.exports = { HOME, CONFIG, LOG, configReady, hasConfig, makeTvHelper };
