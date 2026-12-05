// The app updating itself (owner/coordinator, 5 Dec 2026). The website inside the window is always the live one; this
// is for the app around it (tray, drive watcher, TV helper).
//
// Where updates come from: a PUBLIC folder that holds only the installer and its latest.yml (the repo is private, and
// a GitHub token must never sit on the laptop). Its address is baked in at build time from HEC_UPDATES_URL
// (.github/workflows/classroom-laptop.yml uploads each main build there). A build without it never looks.
//
// When it installs: a new version downloads quietly; it is installed only when nothing is going (no lesson armed,
// recorded or saved, no Lark upload: lib/power.cjs) AND the window is hidden (nobody using it), checked every 10
// minutes. The app then restarts by itself. The teacher never has to do anything.
const CHECK_EVERY_MS = 6 * 3600_000;
const TRY_INSTALL_EVERY_MS = 10 * 60_000;

/** Pure: may a downloaded update be installed now? */
function mayInstall({ downloaded, busy, windowVisible }) {
  return !!downloaded && !busy && !windowVisible;
}

/** Pure: is the baked-in feed address a real one (the build had HEC_UPDATES_URL)? */
function feedUsable(url) {
  try { const u = new URL(String(url || "")); return u.protocol === "https:" && !u.hostname.endsWith(".invalid"); } catch { return false; }
}

function startUpdater({ app, log, isBusy, windowVisible, onState }) {
  if (!app.isPackaged) return { state: () => "dev" };
  let autoUpdater;
  try { ({ autoUpdater } = require("electron-updater")); } catch (e) { log(`updates: ${e && e.message}`); return { state: () => "off" }; }
  let state = "idle";
  let downloaded = null;
  const set = (s) => { state = s; onState && onState(s); };

  let feed = null;
  try {
    const yml = require("node:fs").readFileSync(require("node:path").join(process.resourcesPath, "app-update.yml"), "utf8");
    feed = (/^url:\s*(.+)$/m.exec(yml) || [])[1]?.trim().replace(/^['"]|['"]$/g, "") ?? null;
  } catch { /* none */ }
  if (!feedUsable(feed)) { log("updates: this build has no update address; updates are installed by hand"); set("off"); return { state: () => state }; }

  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.logger = { info: (m) => log(`updates: ${m}`), warn: (m) => log(`updates: ${m}`), error: (m) => log(`updates: ${m}`), debug: () => {} };
  autoUpdater.on("update-available", (i) => set(`downloading ${i.version}`));
  autoUpdater.on("update-not-available", () => set("up to date"));
  autoUpdater.on("error", (e) => { log(`updates: ${e && e.message}`); set("could not check"); });
  autoUpdater.on("update-downloaded", (i) => { downloaded = i.version; set(`${i.version} ready`); });

  const check = () => { autoUpdater.checkForUpdates().catch((e) => log(`updates: ${e && e.message}`)); };
  setTimeout(check, 60_000);
  setInterval(check, CHECK_EVERY_MS);
  setInterval(() => {
    if (!mayInstall({ downloaded, busy: isBusy(), windowVisible: windowVisible() })) return;
    log(`updates: installing ${downloaded} (nothing is going, the window is hidden)`);
    autoUpdater.quitAndInstall(true, true);
  }, TRY_INSTALL_EVERY_MS);

  return { state: () => state, check };
}

module.exports = { mayInstall, feedUsable, startUpdater };
