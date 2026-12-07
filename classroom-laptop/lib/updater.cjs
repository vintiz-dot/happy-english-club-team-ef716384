// The app updating itself (owner/coordinator, 5 Dec 2026). The website inside the window is always the live one; this
// is for the app around it (tray, drive watcher, TV helper).
//
// Where updates come from: a PUBLIC folder that holds only the installer and its latest.yml (the repo is private, and
// a GitHub token must never sit on the laptop). Its address is baked in at build time from HEC_UPDATES_URL
// (.github/workflows/classroom-laptop.yml uploads each main build there). A build without it never looks.
//
// When it installs: it looks 30 s after starting and then every 30 minutes (it used to look every 6 hours, so an app
// left open all day never saw a new version; owner, 7 Dec 2026: "why can't the app update?"). A new version downloads
// quietly in full (r2.dev refuses the partial "differential" download with 400, so it is not tried). It is installed
// when nothing is going (no lesson armed, recorded or saved, no Lark upload: lib/power.cjs) AND nobody is using it:
// the window is hidden, or nobody has touched the laptop for 10 minutes. Also when the app is quit, and at once from
// the tray's "Restart to update" item. The app restarts by itself.
const CHECK_EVERY_MS = 30 * 60_000;
const TRY_INSTALL_EVERY_MS = 2 * 60_000;
const IDLE_SECONDS = 10 * 60;

/** Pure: may a downloaded update be installed now? */
function mayInstall({ downloaded, busy, windowVisible, idleSeconds = 0 }) {
  return !!downloaded && !busy && (!windowVisible || idleSeconds >= IDLE_SECONDS);
}

/** Pure: is the baked-in feed address a real one (the build had HEC_UPDATES_URL)? */
function feedUsable(url) {
  try { const u = new URL(String(url || "")); return u.protocol === "https:" && !u.hostname.endsWith(".invalid"); } catch { return false; }
}

function startUpdater({ app, log, isBusy, windowVisible, idleSeconds = () => 0, onState, onReady }) {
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
  autoUpdater.disableDifferentialDownload = true;
  autoUpdater.logger = { info: (m) => log(`updates: ${m}`), warn: (m) => log(`updates: ${m}`), error: (m) => log(`updates: ${m}`), debug: () => {} };
  autoUpdater.on("update-available", (i) => set(`downloading ${i.version}`));
  autoUpdater.on("update-not-available", () => set("up to date"));
  autoUpdater.on("error", (e) => { log(`updates: ${e && e.message}`); set("could not check"); });
  autoUpdater.on("update-downloaded", (i) => {
    const fresh = downloaded !== i.version;
    downloaded = i.version; set(`${i.version} ready`);
    if (fresh && onReady) onReady(i.version);
  });

  let checking = false;
  const check = () => {
    if (checking) return;
    checking = true;
    autoUpdater.checkForUpdates().catch((e) => log(`updates: ${e && e.message}`)).finally(() => { checking = false; });
  };
  const installNow = () => {
    if (!downloaded) return false;
    log(`updates: installing ${downloaded} now`);
    autoUpdater.quitAndInstall(true, true);
    return true;
  };
  setTimeout(check, 30_000);
  setInterval(check, CHECK_EVERY_MS);
  setInterval(() => {
    let idle = 0;
    try { idle = idleSeconds(); } catch { /* unknown: treat as in use */ }
    if (!mayInstall({ downloaded, busy: isBusy(), windowVisible: windowVisible(), idleSeconds: idle })) return;
    log(`updates: installing ${downloaded} (nothing is going, nobody is using the app)`);
    autoUpdater.quitAndInstall(true, true);
  }, TRY_INSTALL_EVERY_MS);

  return { state: () => state, check, ready: () => downloaded, installNow };
}

module.exports = { mayInstall, feedUsable, startUpdater, IDLE_SECONDS };
