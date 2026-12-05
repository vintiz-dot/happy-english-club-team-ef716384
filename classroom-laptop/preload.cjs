// The bridge the website sees as `window.hecDesktop` (src/lib/desktop.ts), in the app's main window only: a pop-up
// (the board window) gets nothing, so only one page runs the background Lark import.
const { contextBridge, ipcRenderer } = require("electron");

if (ipcRenderer.sendSync("hec:is-main")) {
  contextBridge.exposeInMainWorld("hecDesktop", {
    version: ipcRenderer.sendSync("hec:version"),
    setBusy: (reason, on) => ipcRenderer.send("hec:busy", String(reason), !!on),
    reportLark: (r) => ipcRenderer.send("hec:lark", {
      lesson: r && typeof r.lesson === "string" ? r.lesson : null,
      lines: r && Array.isArray(r.lines) ? r.lines.map(String) : [],
    }),
    show: () => ipcRenderer.send("hec:show"),
    onDrives: (cb) => {
      const f = (_e, drives) => { try { cb(drives); } catch { /* the page's problem */ } };
      ipcRenderer.on("hec:drives", f);
      ipcRenderer.send("hec:drives-now");
      return () => ipcRenderer.removeListener("hec:drives", f);
    },
  });
}
