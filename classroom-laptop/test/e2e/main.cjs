// The real-window test's own small app (test/e2e/run.mjs starts it). NOT the app teachers run.
//
// It opens one window with the app's real preload (preload.cjs), looks at the drives with the app's real code
// (lib/drives.cjs) and answers the page's Lark calls with the app's real handlers (lib/larkIpc.cjs, which hands
// recordings to the page through lib/pageFiles.cjs). Everything else the real app does at start-up is left out on
// purpose, so this can run on the classroom laptop beside the installed app without touching it: no "Start with
// Windows", no shortcuts, no tray, no TV helper, no updates, no power settings, and its own user-data folder.
const { app, BrowserWindow, ipcMain } = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const { mountRoots, findTransmitters, drivesKey } = require("../../lib/drives.cjs");
const { registerLark } = require("../../lib/larkIpc.cjs");

const cfg = JSON.parse(fs.readFileSync(process.env.HEC_E2E_CONFIG, "utf8"));
app.setName("HEC Classroom test");
app.setPath("userData", cfg.userData);
const LOG = path.join(cfg.userData, "app.log");
const log = (line) => { try { fs.appendFileSync(LOG, `${new Date().toISOString()} ${line}\n`); } catch { /* no log */ } };

let win = null, drives = [], lastKey = "";
async function look(force) {
  try {
    // cfg.rootsUnder: a folder whose sub-folders stand for drives (the pretend run); absent: this computer's real drive letters.
    const roots = cfg.rootsUnder ? fs.readdirSync(cfg.rootsUnder).sort().map((n) => path.join(cfg.rootsUnder, n)) : await mountRoots(fs);
    const now = await findTransmitters(fs, roots);
    const key = drivesKey(now);
    if (force || key !== lastKey) {
      drives = now; lastKey = key;
      if (win && !win.isDestroyed()) win.webContents.send("hec:drives", drives);
    }
  } catch (e) { log(`drive scan: ${e && e.message}`); }
}

// cfg.readOnly (this computer's REAL transmitters): the Lark handlers get a file system that refuses every change, so
// no mistake in a test can delete a recording from a transmitter or write a number file on one.
const CHANGES = /^(unlink|rm|rmdir|writeFile|appendFile|rename|truncate|copyFile|mkdir|utimes|chmod|symlink|link)(Sync)?$/;
const refuse = (name) => () => { log(`read only: refused ${name}`); const e = new Error("This test only reads the transmitters"); e.code = "EROFS"; throw e; };
const readOnly = (o) => new Proxy(o, { get: (t, k) => (CHANGES.test(String(k)) ? refuse(String(k)) : k === "promises" ? readOnly(t.promises) : t[k]) });
const larkFs = cfg.readOnly ? readOnly(fs) : fs;

const fromPage = (e) => !!win && e.sender === win.webContents;
ipcMain.on("hec:is-main", (e) => { e.returnValue = fromPage(e); });
ipcMain.on("hec:version", (e) => { e.returnValue = "e2e"; });
ipcMain.on("hec:rclone-here", (e) => { e.returnValue = false; });   // the test page's own sender takes the bytes
ipcMain.on("hec:busy", (_e, reason, on) => log(`busy: ${reason} ${on ? "on" : "off"}`));
ipcMain.on("hec:lark", (_e, r) => { const said = (r && Array.isArray(r.lines) ? r.lines : []).join(" | "); if (said) log(`lark: ${said}`.slice(0, 1200)); });
ipcMain.on("hec:show", () => log("the page asked for the window to come to the front"));
ipcMain.on("hec:drives-now", (e) => { if (fromPage(e)) e.sender.send("hec:drives", drives); });
registerLark({ ipcMain, fs: larkFs, fromPage, drives: () => drives, look, pageDebugger: () => win.webContents.debugger, log });

app.whenReady().then(async () => {
  log(`test app started (Electron ${process.versions.electron}, ${process.platform})`);
  win = new BrowserWindow({
    width: 1280, height: 1500, show: cfg.show !== false, title: "HEC Classroom test",
    webPreferences: { preload: path.join(__dirname, "..", "..", "preload.cjs"), contextIsolation: true, sandbox: true, backgroundThrottling: false },
  });
  win.webContents.on("console-message", (_e, _level, message) => { if (cfg.debug || /^\[lark|^lark import|^Lark mics/.test(String(message))) log(`page: ${String(message).slice(0, 500)}`); });
  const scan = async () => { await look(false); setTimeout(scan, 2000); };
  void scan();
  // A picture of the window when the page asks for one by its title ("shot:name"): the page cannot take its own.
  win.webContents.on("page-title-updated", async (_e, title) => {
    if (title === "quit:now") { log("the page is done: closing"); app.quit(); return; }
    const m = /^shot:([a-z0-9-]+)$/i.exec(String(title));
    if (!m || !cfg.screenshotTo) return;
    try { fs.writeFileSync(path.join(cfg.screenshotTo, `${m[1]}.png`), (await win.webContents.capturePage()).toPNG()); } catch (e) { log(`screenshot: ${e && e.message}`); }
  });
  await win.loadURL(cfg.url);
});
app.on("window-all-closed", () => app.quit());
