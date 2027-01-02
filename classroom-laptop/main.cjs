// HEC Classroom: the classroom laptop's desktop app (owner, 5 Dec 2026). See README.md.
//
// A window onto the HEC website (the same pages teachers use in Chrome), plus what a web page cannot do on its own:
//   1. keep Windows awake while a lesson is recorded or saved and while Lark mics upload (lib/power.cjs);
//   2. keep running in the tray when the window is closed, so uploads carry on (the page stays loaded, hidden);
//   3. find Lark transmitters the moment they are plugged in (lib/drives.cjs) and list them for the website, which
//      shows a tick box per drive. NOTHING uploads because a drive was plugged in (owner, 10 Dec 2026: "remove
//      automatic upload"): the teacher ticks the drives and presses Upload, and the app then reads those drives and
//      hands the website their recordings with no folder dialog (lib/pageFiles.cjs) for the website's own upload
//      (src/components/recorder/DesktopLarkMics.tsx);
//   4. run the reception TV helper (lib/tvHelper.cjs);
//   5. send the transmitters' files with rclone (lib/rclone.cjs), straight from the drive, on until done even when
//      the page reloads (owner, 7 Dec 2026: "Use rclone inside the app");
//   6. print a lesson's papers on a printer chosen by name, with nobody at the print dialog (lib/printing.cjs;
//      owner, 10 Dec 2026). The website makes the pages and decides when; the app only prints them.
//   7. hear the voice points talk key from any window on the laptop (lib/talkKey.cjs; 11 Dec 2026): while voice
//      points listens, the key the teacher chose (or a clicker's button) reaches the page whatever is in front.
// Teachers, students and families keep using the website everywhere else; nothing here changes it for them.
const { app, BrowserWindow, Tray, Menu, Notification, dialog, globalShortcut, ipcMain, nativeImage, powerMonitor, powerSaveBlocker, session, shell } = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const { loadSettings, saveSettings, sameSite, externalOk } = require("./lib/settings.cjs");
const { makePower } = require("./lib/power.cjs");
const { mountRoots, findTransmitters, drivesKey, newlyPlugged, newlyUnnumbered } = require("./lib/drives.cjs");
const { registerLark } = require("./lib/larkIpc.cjs");
const { makeTvHelper, hasConfig, LOG: TV_LOG } = require("./lib/tvHelper.cjs");
const { startUpdater } = require("./lib/updater.cjs");
const { fixShortcuts, setWindowDetails } = require("./lib/shortcuts.cjs");
const { makeRclone } = require("./lib/rclone.cjs");
const { makePrinting, windowsQueue } = require("./lib/printing.cjs");
const { makeTalkKey } = require("./lib/talkKey.cjs");
const APP_ID = "club.happyenglish.classroom";

const SCAN_MS = 4000;
const WORDS = {
  recorder: "a lesson is being recorded or saved",
  "recorder-saving": "the recording's last pieces are being sent",
  "lark-import": "Lark mics are uploading",
  "lark-rclone": "Lark mics are uploading",
  printing: "a lesson's papers are printing",
};

if (!app.requestSingleInstanceLock()) { app.quit(); return; }

const userData = app.getPath("userData");
const SETTINGS = path.join(userData, "settings.json");
const LOGFILE = path.join(userData, "app.log");
let settings = loadSettings(SETTINGS);
const save = () => saveSettings(SETTINGS, settings);

function log(msg) {
  const line = `${new Date().toISOString()} ${msg}\n`;
  try {
    if (fs.existsSync(LOGFILE) && fs.statSync(LOGFILE).size > 2_000_000) fs.renameSync(LOGFILE, `${LOGFILE}.old`);
    fs.appendFileSync(LOGFILE, line);
  } catch { /* nowhere to write */ }
}

let win = null;
let tray = null;
let quitting = false;
let lark = { lesson: null, lines: [] };
let drives = [];
let lastDrivesKey = "";
let updater = { state: () => "off" };

const power = makePower({ powerSaveBlocker, restoreFile: path.join(userData, "lid-restore.json"), log });
power.setLidWanted(settings.keepRunningLidClosed);

const tvScript = app.isPackaged
  ? path.join(process.resourcesPath, "tv", "scripts", "reception-tv.mjs")
  : path.join(__dirname, "..", "scripts", "reception-tv.mjs");
const tv = makeTvHelper({ script: tvScript, log, onState: () => refreshTray() });
const tvWanted = () => (settings.tvHelper == null ? hasConfig() : settings.tvHelper);

const icon = () => nativeImage.createFromPath(path.join(__dirname, "assets", process.platform === "win32" ? "icon.ico" : "icon.png"));

function notify(title, body) {
  try { if (Notification.isSupported()) new Notification({ title, body, icon: icon() }).show(); } catch { /* no notifications */ }
}

function show() {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

// ---------------------------------------------------------------- the window

function createWindow(hidden) {
  win = new BrowserWindow({
    width: 1400, height: 900, minWidth: 900, minHeight: 600,
    show: !hidden,
    backgroundColor: "#F7F2E9",
    title: "HEC Classroom",
    icon: icon(),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      sandbox: true,
      // The page keeps working at full speed while hidden in the tray: recording, uploading, scanning drives.
      backgroundThrottling: false,
      spellcheck: false,
    },
  });

  win.loadURL(settings.site);

  // Pages of the website open in the app (a pop-up such as the board window gets its own window, without the
  // desktop bridge); anything else opens in the normal browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (sameSite(url, settings.site)) {
      return {
        action: "allow",
        overrideBrowserWindowOptions: {
          autoHideMenuBar: true,
          icon: icon(),
          webPreferences: { preload: path.join(__dirname, "preload.cjs"), contextIsolation: true, sandbox: true },
        },
      };
    }
    if (externalOk(url)) void shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (e, url) => {
    if (!sameSite(url, settings.site)) { e.preventDefault(); if (externalOk(url)) void shell.openExternal(url); }
  });

  // A full page load starts the page's state again; it says again what it is doing once loaded.
  win.webContents.on("did-start-navigation", (details) => {
    if (details.isMainFrame && !details.isSameDocument) { power.clear("page"); talkKey.clear(); lark = { lesson: null, lines: [] }; refreshTray(); }
  });
  // The page crashed or hung: load it again (the website's queues carry on from what they saved).
  win.webContents.on("render-process-gone", (_e, d) => {
    log(`page process gone (${d.reason}); loading the page again`);
    power.clear("page");
    talkKey.clear();
    if (!quitting) setTimeout(() => win && !win.isDestroyed() && win.loadURL(settings.site), 3000);
  });
  win.webContents.on("did-fail-load", (_e, code, desc, url, isMainFrame) => {
    if (!isMainFrame || code === -3) return;               // -3: aborted by a newer navigation
    log(`page did not load (${desc}); trying again in 30 s`);
    setTimeout(() => { if (win && !win.isDestroyed() && !quitting) void win.loadURL(sameSite(url, settings.site) ? url : settings.site); }, 30_000);
  });

  // Closing the window hides it: the app keeps running in the tray (uploads, transmitters, the TV helper).
  win.on("close", (e) => {
    if (quitting) return;
    e.preventDefault();
    win.hide();
    if (!settings.trayHintShown) {
      settings.trayHintShown = true; save();
      notify("HEC Classroom keeps running", "It stays in the tray (bottom right) so uploads and the Lark mics carry on. Right-click its icon to quit.");
    }
  });
}

// ---------------------------------------------------------------- permissions: the website only

const ALLOWED = new Set(["media", "notifications", "fileSystem", "fullscreen", "clipboard-sanitized-write", "clipboard-read", "speaker-selection", "window-management", "idle-detection", "screen-wake-lock", "wakeLock"]);

function setPermissions() {
  const ses = session.defaultSession;
  ses.setPermissionRequestHandler((_wc, permission, callback, details) => {
    callback(ALLOWED.has(permission) && sameSite(details.requestingUrl || "", settings.site));
  });
  // "fileSystem" here is what makes a Lark drive the teacher chose once readable (and its uploaded files
  // deletable) on every later visit with no "Allow" tap (Electron 39+).
  ses.setPermissionCheckHandler((_wc, permission, origin) => ALLOWED.has(permission) && sameSite(origin || "", settings.site));
}

// ---------------------------------------------------------------- rclone: the transmitters' files to R2

// Shipped inside the installer (scripts/get-rclone.mjs puts it in build/rclone); in development, HEC_RCLONE or the PATH.
const rcloneBin = app.isPackaged
  ? path.join(process.resourcesPath, "rclone", process.platform === "win32" ? "rclone.exe" : "rclone")
  : process.env.HEC_RCLONE || "rclone";
const rcloneHere = () => !app.isPackaged || fs.existsSync(rcloneBin);
const rclone = makeRclone({
  bin: rcloneBin, spawn: require("node:child_process").spawn, fs, log,
  // An empty config of its own: never read or write a config another program keeps on this PC.
  configFile: path.join(userData, "rclone.conf"),
  onProgress: (p) => { if (win && !win.isDestroyed()) win.webContents.send("hec:rclone-progress", p); },
  onBusy: (on) => power.set("lark-rclone", on, "app"),
});

ipcMain.on("hec:rclone-here", (e) => { e.returnValue = !!win && e.sender === win.webContents && rcloneHere(); });
ipcMain.handle("hec:rclone-upload", async (e, req) => {
  if (!win || e.sender !== win.webContents) return { ok: false, error: "Not the app's window" };
  const k = req && req.keys;
  if (!k || ![k.endpoint, k.bucket, k.key, k.accessKeyId, k.secretAccessKey, k.sessionToken].every((x) => typeof x === "string" && x)) {
    return { ok: false, error: "No upload keys" };
  }
  if (!/^https:\/\/[a-z0-9]+\.r2\.cloudflarestorage\.com$/.test(k.endpoint)) return { ok: false, error: "Not an R2 address" };
  return rclone.upload({
    id: String(req.id), relativePath: String(req.relativePath || ""), transmitter: Number(req.transmitter), bytes: Number(req.bytes), keys: k,
  }, drives);
});
ipcMain.on("hec:rclone-stop", (e, id) => { if (win && e.sender === win.webContents) rclone.stop(String(id)); });

// ---------------------------------------------------------------- printing a lesson's papers

// One document: a hidden window of its own (its own empty session, which may fetch from the website only: the
// documents' fonts, styles and logo) opens the site's blank document page, takes the HTML, waits for the fonts, prints.
const PRINT_PARTITION = "hec-print";
let printSessionReady = false;
function printSession() {
  const ses = session.fromPartition(PRINT_PARTITION);
  if (!printSessionReady) {
    printSessionReady = true;
    ses.webRequest.onBeforeRequest((details, cb) => {
      const u = details.url || "";
      cb({ cancel: !(sameSite(u, settings.site) || u.startsWith("data:") || u.startsWith("blob:") || u.startsWith("about:")) });
    });
    ses.setPermissionRequestHandler((_wc, _permission, cb) => cb(false));
  }
  return ses;
}
async function printHtml({ html, title, options }) {
  const w = new BrowserWindow({
    show: false, width: 900, height: 1200,
    webPreferences: { session: printSession(), sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  w.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  const timeout = new Promise((resolve) => setTimeout(() => resolve({ ok: false, error: "The page took too long to get ready" }), 45_000));
  const work = (async () => {
    await w.loadURL(new URL("/hec-docs/blank", settings.site).href);
    await w.webContents.executeJavaScript(`(async () => {
      document.open(); document.write(${JSON.stringify(html)}); document.close();
      if (document.readyState !== "complete") await new Promise((r) => window.addEventListener("load", r, { once: true }));
      await document.fonts.ready;
      document.title = ${JSON.stringify(title)};
      return true;
    })()`, true);
    return new Promise((resolve) => w.webContents.print(options, (ok, reason) => resolve({ ok: !!ok, error: ok ? null : String(reason || "Print job failed") })));
  })().catch((e) => ({ ok: false, error: String((e && e.message) || e) }));
  try { return await Promise.race([work, timeout]); } finally { if (!w.isDestroyed()) w.destroy(); }
}
const printing = makePrinting({
  listPrinters: () => (win && !win.isDestroyed() ? win.webContents.getPrintersAsync() : Promise.resolve([])),
  printHtml, queue: windowsQueue(), log,
  getChosen: () => settings.printer || null,
  setChosen: (name) => { settings.printer = name; save(); refreshTray(); },
  onBusy: (on) => power.set("printing", on, "app"),
});
const fromPage = (e) => !!win && e.sender === win.webContents;
ipcMain.handle("hec:print-list", async (e) => {
  if (!fromPage(e)) return { printers: [], chosen: null, ready: null, why: null, missing: null };
  const r = await printing.list();
  refreshTray();
  return r;
});
ipcMain.handle("hec:print-choose", async (e, name) => (fromPage(e) ? printing.choose(String(name)) : { ok: false, error: "Not the app's window" }));
ipcMain.handle("hec:print-run", async (e, job) => (fromPage(e) ? printing.run(job) : { ok: false, error: "Not the app's window" }));

// ---------------------------------------------------------------- the page <-> the app

ipcMain.on("hec:is-main", (e) => { e.returnValue = !!win && e.sender === win.webContents; });
ipcMain.on("hec:version", (e) => { e.returnValue = app.getVersion(); });
ipcMain.on("hec:busy", (e, reason, on) => {
  if (!win || e.sender !== win.webContents) return;
  power.set(String(reason).slice(0, 40), !!on, "page");
});
let lastLarkSaid = "";
ipcMain.on("hec:lark", (e, r) => {
  if (!win || e.sender !== win.webContents || !r) return;
  lark = { lesson: typeof r.lesson === "string" ? r.lesson.slice(0, 120) : null, lines: Array.isArray(r.lines) ? r.lines.slice(0, 8).map((x) => String(x).slice(0, 200)) : [] };
  // What the Lark panel says goes in the log too, when it changes (8 Dec 2026: an upload sat for hours and the log
  // had no word of it).
  const said = lark.lines.join(" | ");
  if (said !== lastLarkSaid) { lastLarkSaid = said; if (said) log(`lark: ${said}`.slice(0, 1200)); }
  refreshTray();
});
ipcMain.on("hec:show", (e) => { if (win && e.sender === win.webContents) show(); });

// Voice points: the talk key from any window (lib/talkKey.cjs). The page names the key while it listens and takes it
// back when it stops; the app never opens the microphone, shows a window or takes the focus for it.
const talkKey = makeTalkKey({
  globalShortcut,
  send: (code, where) => { if (win && !win.isDestroyed()) win.webContents.send("hec:talk-key", { code, where }); },
  log,
});
ipcMain.handle("hec:talk-key-set", async (e, code) => {
  if (!win || e.sender !== win.webContents) return { ok: false, anyWindow: false, why: "window" };
  return talkKey.set(typeof code === "string" ? code : "");
});
ipcMain.on("hec:talk-typing", (e, on) => {
  if (win && !win.isDestroyed() && e.sender === win.webContents) return;
  talkKey.setTyping(!!on, e.sender.id);
});
// The app's other windows (the board window): a press of the talk key there goes to the page that listens.
app.on("browser-window-created", (_e, w) => {
  const id = w.webContents.id;
  const clearTyping = () => talkKey.setTyping(false, id);
  w.webContents.on("did-start-navigation", (d) => { if (d.isMainFrame && !d.isSameDocument) clearTyping(); });
  w.webContents.on("render-process-gone", clearTyping);
  w.on("blur", clearTyping);
  w.on("closed", clearTyping);
  w.webContents.on("before-input-event", (ev, input) => {
    if (win && !win.isDestroyed() && w === win) return;        // the main window's page hears its own keys
    talkKey.atWindow(id);
    if (talkKey.fromWindow(input)) ev.preventDefault();
  });
});
ipcMain.on("hec:drives-now", (e) => { if (win && e.sender === win.webContents) e.sender.send("hec:drives", drives); });
// Lark transmitters: number, read, files, clear (lib/larkIpc.cjs). The page asks; nothing there starts by itself.
registerLark({
  ipcMain, fs,
  fromPage: (e) => !!win && e.sender === win.webContents,
  drives: () => drives,
  look: async (force) => { if (force) lastDrivesKey = ""; await lookAtDrives(); },
  pageDebugger: () => win.webContents.debugger,
  log,
});

let lastReasons = "";
power.onChange((r) => {
  const k = r.slice().sort().join(", ");
  if (k !== lastReasons) { lastReasons = k; log(k ? `busy: ${k} (Windows kept awake)` : "busy: nothing (Windows may sleep)"); }
  refreshTray();
});

// ---------------------------------------------------------------- transmitters

async function lookAtDrives() {
  try {
    const now = await findTransmitters(fs, await mountRoots(fs));
    const key = drivesKey(now);
    if (key !== lastDrivesKey) {
      for (const d of newlyPlugged(drives, now)) {
        log(`transmitter ${d.tag.transmitter} plugged in at ${d.root} (${d.wavs} recordings)`);
        notify(`Lark transmitter ${d.tag.transmitter} plugged in`, "Nothing uploads by itself. Open HEC Classroom, tick the transmitters and press Upload.");
      }
      for (const d of newlyUnnumbered(drives, now)) {
        log(`a transmitter with no number at ${d.root} (${d.wavs} recordings)`);
        notify("Which Lark mic is this?", `A transmitter at ${d.root} has recordings but no number yet. Open HEC Classroom and choose the number on its sticker.`);
      }
      drives = now;
      lastDrivesKey = key;
      if (win && !win.isDestroyed()) win.webContents.send("hec:drives", drives);
      refreshTray();
    }
  } catch (e) { log(`drive scan: ${e && e.message}`); }
}

async function scanDrives() {
  await lookAtDrives();
  setTimeout(scanDrives, SCAN_MS);
}

// ---------------------------------------------------------------- the tray

function statusLine() {
  const r = power.reasons();
  if (!r.length) return "Nothing to finish: the laptop may sleep or be shut down.";
  return `Keep the laptop on and plugged in: ${[...new Set(r.map((x) => WORDS[x] || x))].join("; ")}.`;
}

const TV_WORDS = {
  off: "Reception TV helper: off",
  running: "Reception TV helper: running",
  restarting: "Reception TV helper: starting again",
  no_settings: "Reception TV helper: needs its settings (import them below)",
  missing: "Reception TV helper: missing from this app",
  outside: "Reception TV helper: already running outside the app",
};

function refreshTray() {
  if (!tray) return;
  const busy = power.busy();
  tray.setToolTip(`HEC Classroom\n${statusLine()}`.slice(0, 127));
  const larkItems = [];
  if (lark.lesson) larkItems.push({ label: `Lark mics: ${lark.lesson}`, enabled: false });
  for (const l of lark.lines) larkItems.push({ label: `  ${l}`.slice(0, 120), enabled: false });
  if (!larkItems.length && drives.some((d) => d.tag && d.wavs)) larkItems.push({ label: `Transmitters plugged in: ${drives.filter((d) => d.tag && d.wavs).map((d) => d.tag.transmitter).join(", ")}`, enabled: false });
  const tvState = tv.state();
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: "Open HEC", click: show },
    { type: "separator" },
    { label: statusLine().slice(0, 120), enabled: false },
    ...larkItems,
    { type: "separator" },
    { label: TV_WORDS[tvState] || `Reception TV helper: ${tvState}`, enabled: false },
    {
      label: "Run the reception TV helper on this laptop", type: "checkbox", checked: !!tvWanted(),
      click: (item) => { settings.tvHelper = item.checked; save(); if (item.checked) void tv.start(); else tv.stop(); refreshTray(); },
    },
    ...(tvState === "outside" ? [{ label: "Let this app run the TV helper (stop the old one)", click: () => void tv.takeOver().then(refreshTray) }] : []),
    { label: "Import TV helper settings...", click: importTvSettings },
    { label: "Open the TV helper's log", click: () => void shell.openPath(TV_LOG) },
    { type: "separator" },
    {
      // The queues Windows knows, as last read (the Lesson packs page reads them too). Never "the default".
      label: `Printer for lesson papers: ${settings.printer || "not chosen"}`.slice(0, 120),
      submenu: printing.known().length
        ? printing.known().map((p) => ({
          label: p.label.slice(0, 100), type: "radio", checked: p.name === settings.printer,
          click: () => void printing.choose(p.name).then(refreshTray),
        }))
        : [{ label: "Open HEC first: the list is read when the page loads", enabled: false }],
    },
    {
      label: "Start with Windows", type: "checkbox", checked: settings.startWithWindows,
      click: (item) => { settings.startWithWindows = item.checked; save(); applyLogin(); },
    },
    {
      label: "While uploading, closing the lid on power does not sleep", type: "checkbox", checked: settings.keepRunningLidClosed,
      click: (item) => { settings.keepRunningLidClosed = item.checked; save(); power.setLidWanted(item.checked); },
    },
    { label: `Version ${app.getVersion()}${updater.state() === "off" || updater.state() === "dev" ? "" : ` (updates: ${updater.state()})`}`, enabled: false },
    ...(updater.ready && updater.ready()
      ? [{ label: `Restart to update to ${updater.ready()}`, click: () => void updateAsked() }]
      : updater.check ? [{ label: "Check for a new version", click: () => updater.check() }] : []),
    { label: "Open the app's log", click: () => void shell.openPath(LOGFILE) },
    ...(process.platform === "win32" ? [{ label: "Fix the taskbar icon", click: fixTaskbarIcon }] : []),
    { label: "Reload the page", click: () => win && win.webContents.reload() },
    { type: "separator" },
    { label: busy ? "Quit (work is still going)..." : "Quit", click: () => void quitAsked() },
  ]));
}

async function importTvSettings() {
  const r = await dialog.showOpenDialog({ title: "Choose the TV helper's config.json", properties: ["openFile"], filters: [{ name: "config.json", extensions: ["json"] }] });
  if (r.canceled || !r.filePaths[0]) return;
  try {
    tv.importConfig(r.filePaths[0]);
    if (settings.tvHelper !== false) { tv.stop(); await tv.start(); }
    dialog.showMessageBox({ type: "info", message: "TV helper settings imported.", detail: "The reception TV helper runs on this laptop from now on." });
  } catch (e) {
    dialog.showMessageBox({ type: "error", message: "Those settings were not imported.", detail: String(e && e.message) });
  }
  refreshTray();
}

async function updateAsked() {
  if (power.busy()) {
    const r = await dialog.showMessageBox({
      type: "warning", buttons: ["Later", "Restart anyway"], defaultId: 0, cancelId: 0,
      message: "HEC Classroom is still working.",
      detail: `${statusLine()}\n\nRestarting pauses it for a minute; nothing is lost, and it carries on when the app comes back. Otherwise the update installs by itself once the work is done.`,
    });
    if (r.response !== 1) return;
  }
  quitting = true;
  updater.installNow();
}

async function quitAsked() {
  if (power.busy()) {
    const r = await dialog.showMessageBox({
      type: "warning", buttons: ["Keep running", "Quit anyway"], defaultId: 0, cancelId: 0,
      message: "HEC Classroom is still working.",
      detail: `${statusLine()}\n\nQuitting pauses it; nothing is lost, and it carries on the next time the app opens.`,
    });
    if (r.response !== 1) return;
  }
  quitting = true;
  app.quit();
}

function applyLogin() {
  if (process.platform !== "win32" && process.platform !== "darwin") return;
  app.setLoginItemSettings({ openAtLogin: !!settings.startWithWindows, args: ["--hidden"] });
}

// ---------------------------------------------------------------- start and stop

app.on("second-instance", () => show());

let taskbarIcon = null;
// Tray > "Fix the taskbar icon": rewrite the shortcuts (the pinned one too) and refresh Windows' icon cache now.
function fixTaskbarIcon() {
  const r = fixShortcuts({ app, shell, log, appId: APP_ID, name: "HEC Classroom", spawn: require("node:child_process").spawn, force: true });
  taskbarIcon = r.icon || taskbarIcon;
  setWindowDetails(win, { appId: APP_ID, name: "HEC Classroom", icon: taskbarIcon });
  notify("Taskbar icon fixed", "If it is still blank in a few seconds, right-click the blank icon, choose Unpin, then open HEC Classroom from Start and pin it again.");
}

app.whenReady().then(async () => {
  app.setAppUserModelId(APP_ID);
  taskbarIcon = fixShortcuts({ app, shell, log, appId: APP_ID, name: "HEC Classroom", spawn: require("node:child_process").spawn }).icon;
  log(`app ${app.getVersion()} started (Electron ${process.versions.electron})`);
  await power.recover();
  setPermissions();
  applyLogin();
  Menu.setApplicationMenu(null);
  createWindow(process.argv.includes("--hidden"));
  setWindowDetails(win, { appId: APP_ID, name: "HEC Classroom", icon: taskbarIcon });
  tray = new Tray(icon());
  tray.on("click", show);
  refreshTray();
  if (tvWanted()) void tv.start();
  void scanDrives();
  updater = startUpdater({ app, log, isBusy: () => power.busy(), windowVisible: () => !!win && !win.isDestroyed() && win.isVisible(),
    idleSeconds: () => powerMonitor.getSystemIdleTime(),
    onState: () => refreshTray(),
    onReady: (v) => notify(`HEC Classroom ${v} is ready`, "It installs by itself when no lesson or upload is going. To install now, right-click the tray icon and choose Restart to update."),
  });
  refreshTray();
});

// Never quit because the window closed: the tray's Quit (or Windows shutting down) ends the app.
app.on("window-all-closed", () => {});

let cleaned = false;
app.on("before-quit", (e) => {
  quitting = true;
  if (cleaned) return;
  e.preventDefault();
  tv.stop();
  rclone.stopAll();
  talkKey.clear();
  void power.shutdown().finally(() => { cleaned = true; log("app quit"); app.quit(); });
});
