// Keeps Windows' shortcuts for HEC Classroom correct (owner, 7 Dec 2026: the taskbar and Start showed a blank page on
// 1.0.19 although the exe carried the gold logo). The laptop had NO Start menu shortcut, and the Desktop one had a
// broken icon path. The taskbar draws a running window that has an app id (club.happyenglish.classroom) from the
// shortcut with that same id, so a missing or broken one shows a blank page.
// So at every start: make sure the Start menu shortcut exists and points at this exe, its icon and the app id; repair
// the Desktop one if it exists (never add one); and tell the window itself where its icon is (setAppDetails). When a
// shortcut was rewritten, Windows' icon cache is refreshed once (ie4uinit -show).
//
// 8 Dec 2026: the taskbar icon went blank AGAIN after a self-update (1.0.33 -> new). Cause: while an update installs,
// the old uninstaller moves the whole install folder away, then tells Explorer "icons changed" (SHChangeNotify) BEFORE
// the new HEC Classroom.exe is copied in. Explorer re-reads the pinned shortcut's icon from an exe that does not exist
// at that moment and caches a blank page. Nothing at start fixed it, because the shortcuts themselves were still right.
// So now: (1) every shortcut, the pinned taskbar one included, takes its icon from a copy of the logo kept in the app's
// data folder (%APPDATA%\HEC Classroom\taskbar-icon.ico), which an update never touches; (2) on the first start of each
// new version the icon cache is refreshed whatever happened; (3) the tray has "Fix the taskbar icon" for any other case.
const fs = require("node:fs");
const path = require("node:path");

/** Pure: does an existing shortcut (from shell.readShortcutLink, or null) differ from the one we want? */
function needsRepair(existing, want) {
  if (!existing) return true;
  const same = (a, b) => String(a || "").toLowerCase() === String(b || "").toLowerCase();
  return !same(existing.target, want.target) || !same(existing.icon, want.icon) || (existing.iconIndex || 0) !== (want.iconIndex || 0)
    || existing.appUserModelId !== want.appUserModelId;
}

function wantedLink({ exe, appId, icon }) {
  return { target: exe, cwd: path.dirname(exe), icon: icon || exe, iconIndex: 0, appUserModelId: appId, description: "HEC Classroom" };
}

/** Pure: is this shortcut (pinned to the taskbar) one of ours? Same exe, or our app id. */
function isOurs(link, { exe, appId }) {
  if (!link) return false;
  return String(link.target || "").toLowerCase() === String(exe).toLowerCase() || link.appUserModelId === appId;
}

/** Pure: should the icon cache be refreshed this start? Yes when a shortcut changed, or this version never did it. */
function shouldRefresh({ rewritten, version, lastRefreshed, force }) {
  return !!force || rewritten > 0 || String(lastRefreshed || "").trim() !== String(version);
}

/** Copies the logo out of the app (which an update replaces) into the data folder (which it keeps). */
function stableIcon({ source, dest, log }) {
  try {
    const want = fs.readFileSync(source);
    let have = null;
    try { have = fs.readFileSync(dest); } catch { /* not there yet */ }
    if (!have || !have.equals(want)) {
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, want);
      log && log(`taskbar icon file written: ${dest}`);
    }
    return dest;
  } catch (e) {
    log && log(`taskbar icon file: ${e && e.message}`);
    return null;
  }
}

function pinnedDir(appData) {
  return path.join(appData, "Microsoft", "Internet Explorer", "Quick Launch", "User Pinned", "TaskBar");
}

function fixShortcuts({ app, shell, log, appId, name, spawn, force = false, iconSource }) {
  if (process.platform !== "win32" || !app.isPackaged) return { rewritten: 0, refreshed: false };
  const exe = process.execPath;
  const userData = app.getPath("userData");
  const icon = stableIcon({ source: iconSource || path.join(__dirname, "..", "assets", "icon.ico"), dest: path.join(userData, "taskbar-icon.ico"), log }) || exe;
  const want = wantedLink({ exe, appId, icon });
  const appData = process.env.APPDATA || path.join(app.getPath("home"), "AppData", "Roaming");
  const startLink = path.join(appData, "Microsoft", "Windows", "Start Menu", "Programs", `${name}.lnk`);
  const desktops = [...new Set([app.getPath("desktop"), path.join(app.getPath("home"), "Desktop")])].map((d) => path.join(d, `${name}.lnk`));
  let rewritten = 0;
  const read = (file) => { try { return shell.readShortcutLink(file); } catch { return { broken: true }; } };
  const ensure = (file, createIfMissing) => {
    let existing = null;
    if (fs.existsSync(file)) existing = read(file);
    else if (!createIfMissing) return;
    if (!needsRepair(existing, want)) return;
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      // "replace" keeps the file where it is, so a pinned shortcut stays pinned.
      if (shell.writeShortcutLink(file, "replace", want) || shell.writeShortcutLink(file, "create", want)) {
        rewritten++;
        log(`shortcut ${existing ? "repaired" : "created"}: ${file}`);
      } else log(`shortcut not written: ${file}`);
    } catch (e) { log(`shortcut ${file}: ${e && e.message}`); }
  };
  ensure(startLink, true);
  for (const d of desktops) ensure(d, false);
  // The taskbar pin is its own shortcut file. Repair ours there too; never add one (that would not pin anything).
  try {
    const dir = pinnedDir(appData);
    for (const f of fs.existsSync(dir) ? fs.readdirSync(dir) : []) {
      if (!/\.lnk$/i.test(f)) continue;
      const file = path.join(dir, f);
      if (isOurs(read(file), { exe, appId })) ensure(file, false);
    }
  } catch (e) { log(`taskbar pin: ${e && e.message}`); }

  const marker = path.join(userData, "icon-refreshed-version.txt");
  let last = "";
  try { last = fs.readFileSync(marker, "utf8"); } catch { /* first time */ }
  let refreshed = false;
  if (spawn && shouldRefresh({ rewritten, version: app.getVersion(), lastRefreshed: last, force })) {
    try {
      const sys = process.env.SystemRoot || "C:\\Windows";
      spawn(path.join(sys, "System32", "ie4uinit.exe"), ["-show"], { detached: true, stdio: "ignore", windowsHide: true }).unref();
      fs.writeFileSync(marker, app.getVersion());
      refreshed = true;
      log(`icon cache refreshed (ie4uinit -show) for ${app.getVersion()}${force ? ", asked from the tray" : ""}`);
    } catch (e) { log(`icon cache: ${e && e.message}`); }
  }
  return { rewritten, refreshed, icon };
}

/** The window's own taskbar details, so its icon never depends on a shortcut. */
function setWindowDetails(win, { appId, name, icon }) {
  if (process.platform !== "win32" || !win || win.isDestroyed()) return;
  try {
    win.setAppDetails({ appId, appIconPath: icon || process.execPath, appIconIndex: 0, relaunchCommand: `"${process.execPath}"`, relaunchDisplayName: name });
  } catch { /* older Windows */ }
}

module.exports = { needsRepair, wantedLink, isOurs, shouldRefresh, stableIcon, fixShortcuts, setWindowDetails };
