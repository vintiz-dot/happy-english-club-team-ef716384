// Keeps Windows' shortcuts for HEC Classroom correct (owner, 7 Dec 2026: the taskbar and Start showed a blank page on
// 1.0.19 although the exe carried the gold logo). The laptop had NO Start menu shortcut, and the Desktop one had a
// broken icon path. The taskbar draws a running window that has an app id (club.happyenglish.classroom) from the
// shortcut with that same id, so a missing or broken one shows a blank page.
// So at every start: make sure the Start menu shortcut exists and points at this exe, its icon and the app id; repair
// the Desktop one if it exists (never add one); and tell the window itself where its icon is (setAppDetails). When a
// shortcut was rewritten, Windows' icon cache is refreshed once (ie4uinit -show).
const fs = require("node:fs");
const path = require("node:path");

/** Pure: does an existing shortcut (from shell.readShortcutLink, or null) differ from the one we want? */
function needsRepair(existing, want) {
  if (!existing) return true;
  const same = (a, b) => String(a || "").toLowerCase() === String(b || "").toLowerCase();
  return !same(existing.target, want.target) || !same(existing.icon, want.icon) || (existing.iconIndex || 0) !== (want.iconIndex || 0)
    || existing.appUserModelId !== want.appUserModelId;
}

function wantedLink({ exe, appId }) {
  return { target: exe, cwd: path.dirname(exe), icon: exe, iconIndex: 0, appUserModelId: appId, description: "HEC Classroom" };
}

function fixShortcuts({ app, shell, log, appId, name, spawn }) {
  if (process.platform !== "win32" || !app.isPackaged) return { rewritten: 0 };
  const exe = process.execPath;
  const want = wantedLink({ exe, appId });
  const appData = process.env.APPDATA || path.join(app.getPath("home"), "AppData", "Roaming");
  const startLink = path.join(appData, "Microsoft", "Windows", "Start Menu", "Programs", `${name}.lnk`);
  const desktops = [...new Set([app.getPath("desktop"), path.join(app.getPath("home"), "Desktop")])].map((d) => path.join(d, `${name}.lnk`));
  let rewritten = 0;
  const ensure = (file, createIfMissing) => {
    let existing = null;
    if (fs.existsSync(file)) { try { existing = shell.readShortcutLink(file); } catch { existing = { broken: true }; } }
    else if (!createIfMissing) return;
    if (!needsRepair(existing, want)) return;
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      if (shell.writeShortcutLink(file, "replace", want) || shell.writeShortcutLink(file, "create", want)) {
        rewritten++;
        log(`shortcut ${existing ? "repaired" : "created"}: ${file}`);
      } else log(`shortcut not written: ${file}`);
    } catch (e) { log(`shortcut ${file}: ${e && e.message}`); }
  };
  ensure(startLink, true);
  for (const d of desktops) ensure(d, false);
  if (rewritten && spawn) {
    try {
      const sys = process.env.SystemRoot || "C:\\Windows";
      spawn(path.join(sys, "System32", "ie4uinit.exe"), ["-show"], { detached: true, stdio: "ignore", windowsHide: true }).unref();
      log("icon cache refreshed (ie4uinit -show)");
    } catch (e) { log(`icon cache: ${e && e.message}`); }
  }
  return { rewritten };
}

/** The window's own taskbar details, so its icon never depends on a shortcut. */
function setWindowDetails(win, { appId, name }) {
  if (process.platform !== "win32" || !win || win.isDestroyed()) return;
  try {
    win.setAppDetails({ appId, appIconPath: process.execPath, appIconIndex: 0, relaunchCommand: `"${process.execPath}"`, relaunchDisplayName: name });
  } catch { /* older Windows */ }
}

module.exports = { needsRepair, wantedLink, fixShortcuts, setWindowDetails };
