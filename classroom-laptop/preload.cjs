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
    // rclone in the app (lib/rclone.cjs): absent in an app from before 7 Dec 2026, so the page uses its own upload.
    rclone: ipcRenderer.sendSync("hec:rclone-here") ? {
      upload: (req) => ipcRenderer.invoke("hec:rclone-upload", req),
      stop: (id) => ipcRenderer.send("hec:rclone-stop", String(id)),
      onProgress: (cb) => {
        const f = (_e, p) => { try { cb(p); } catch { /* the page's problem */ } };
        ipcRenderer.on("hec:rclone-progress", f);
        return () => ipcRenderer.removeListener("hec:rclone-progress", f);
      },
    } : null,
    // Printing a lesson's papers (lib/printing.cjs). Absent in an app from before 10 Dec 2026: the page then offers
    // its PDF buttons only.
    print: {
      list: () => ipcRenderer.invoke("hec:print-list"),
      choose: (name) => ipcRenderer.invoke("hec:print-choose", String(name)),
      run: (job) => ipcRenderer.invoke("hec:print-run", job),
    },
    // Absent in an app from before 8 Dec 2026: the page then never asks which mic an unnumbered transmitter is.
    // `replace` (from 10 Dec 2026): the teacher pressed "Wrong number?" on a transmitter that has a number.
    numberDrive: (root, transmitter, replace) => ipcRenderer.invoke("hec:lark-number", String(root), Number(transmitter), replace === true),
    // Select and upload (owner, 10 Dec 2026; main.cjs "hec:lark-read"). Absent in an older app: the page then says
    // the app needs its update, and nothing is read.
    lark: {
      read: (roots) => ipcRenderer.invoke("hec:lark-read", Array.isArray(roots) ? roots.map(String) : []),
      files: (token, root, rels) => ipcRenderer.invoke("hec:lark-files", String(token), String(root), Array.isArray(rels) ? rels.map(String) : []),
      clear: (root, files) => ipcRenderer.invoke("hec:lark-clear", String(root), Array.isArray(files) ? files.map((f) => ({ rel: String(f.rel), bytes: Number(f.bytes), lastModified: Number(f.lastModified) })) : []),
    },
    // Voice points: the talk key from any window (lib/talkKey.cjs). Absent in an app from before 11 Dec 2026: the
    // key then works only while the app's window is in front, as before.
    talkKey: {
      set: (code) => ipcRenderer.invoke("hec:talk-key-set", typeof code === "string" ? code : ""),
      onPress: (cb) => {
        const f = (_e, p) => { try { cb(p && typeof p.code === "string" ? p.code : "", p && p.where === "window" ? "window" : "anywhere"); } catch { /* the page's problem */ } };
        ipcRenderer.on("hec:talk-key", f);
        return () => ipcRenderer.removeListener("hec:talk-key", f);
      },
    },
    onDrives: (cb) => {
      const f = (_e, drives) => { try { cb(drives); } catch { /* the page's problem */ } };
      ipcRenderer.on("hec:drives", f);
      ipcRenderer.send("hec:drives-now");
      return () => ipcRenderer.removeListener("hec:drives", f);
    },
  });
} else {
  // Another window of the app (such as the board window) gets nothing on `window`, and tells the app when a text
  // field is active so typing is not taken as the talk key.
  const nonText = new Set(["button", "checkbox", "color", "file", "hidden", "image", "radio", "range", "reset", "submit"]);
  const roles = new Set(["textbox", "searchbox", "combobox", "spinbutton"]);
  const isTextField = (el) => {
    let cur = el;
    try {
      while (cur && typeof cur === "object") {
        if (cur.shadowRoot && cur.shadowRoot.activeElement) { cur = cur.shadowRoot.activeElement; continue; }
        if (typeof cur.tagName === "string" && cur.tagName.toUpperCase() === "IFRAME" && cur.contentDocument && cur.contentDocument.activeElement) {
          cur = cur.contentDocument.activeElement;
          continue;
        }
        break;
      }
    } catch { /* cross-origin frame */ }
    if (!cur || typeof cur !== "object" || cur.disabled) return false;
    if (cur.isContentEditable === true) return true;
    if (typeof cur.contentEditable === "string") {
      const ce = cur.contentEditable.toLowerCase();
      if (ce === "true" || ce === "plaintext-only" || (ce === "" && Object.prototype.hasOwnProperty.call(cur, "contentEditable"))) return true;
    }
    const tag = typeof cur.tagName === "string" ? cur.tagName.toUpperCase() : "";
    if (tag === "TEXTAREA") return !cur.readOnly;
    if (tag === "SELECT") return true;
    if (tag === "INPUT") {
      if (cur.readOnly) return false;
      const type = typeof cur.type === "string" && cur.type ? cur.type.toLowerCase() : "text";
      return !nonText.has(type);
    }
    const role = String((typeof cur.getAttribute === "function" ? cur.getAttribute("role") : cur.role) || "").toLowerCase();
    return roles.has(role);
  };
  let last = false;
  let observer = null;
  const sync = () => {
    const active = typeof document.hasFocus === "function" ? document.hasFocus() : true;
    const now = active && isTextField(document.activeElement);
    if (now && !observer && typeof MutationObserver === "function" && document.documentElement) {
      observer = new MutationObserver(() => sync());
      observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["disabled", "readonly", "contenteditable", "type", "role"] });
    } else if (!now && observer) {
      observer.disconnect();
      observer = null;
    }
    if (now === last) return;
    last = now;
    ipcRenderer.send("hec:talk-typing", now);
  };
  const soon = () => { sync(); if (typeof queueMicrotask === "function") queueMicrotask(sync); };
  window.addEventListener("focusin", sync, true);
  window.addEventListener("focusout", soon, true);
  window.addEventListener("focus", sync);
  window.addEventListener("blur", () => {
    if (observer) { observer.disconnect(); observer = null; }
    if (!last) return;
    last = false;
    ipcRenderer.send("hec:talk-typing", false);
  });
  document.addEventListener("DOMContentLoaded", sync);
}
