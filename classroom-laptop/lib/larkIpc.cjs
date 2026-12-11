// What the website may ask the app about Lark transmitters (owner, 10 Dec 2026: tick the drives, Read, Upload).
// The page asks; nothing here starts by itself.
//   number: the teacher says which mic a transmitter is (lib/drives.cjs numberDrive): its number file is written,
//           and the next look finds it as that transmitter. `replace` corrects a number it already has.
//   read:   the ticked drives' numbers and recordings (name, size, time), read now;
//   files:  these recordings of one drive, set on the page's own hidden file input (lib/pageFiles.cjs): only from a
//           drive the app's last look listed, only a path the app resolved itself under that drive;
//   clear:  delete from a transmitter the recordings the server has checked (name, size and time must still match).
// One place for these, so the app (main.cjs) and the real-window test (test/e2e/main.cjs) answer with the same code.
const crypto = require("node:crypto");
const { numberDrive, readDrives, resolveFile, clearFiles } = require("./drives.cjs");
const { makePageFiles } = require("./pageFiles.cjs");

/**
 * @param o.ipcMain      Electron's ipcMain
 * @param o.fs           node:fs
 * @param o.fromPage     (event) => is this the app's own main window asking?
 * @param o.drives       () => the drives of the last look
 * @param o.look         (force) => look at the drives again now (force: tell the page even if nothing seems changed)
 * @param o.pageDebugger () => the main window's webContents.debugger
 * @param o.log          (line) => void
 */
function registerLark(o) {
  const { ipcMain, fs, fromPage, drives, look, pageDebugger, log } = o;
  const pageFiles = makePageFiles();

  ipcMain.handle("hec:lark-number", async (e, root, transmitter, replace) => {
    if (!fromPage(e)) return { ok: false, error: "Not the app's window" };
    const r = await numberDrive(fs, drives(), String(root), Number(transmitter), crypto.randomUUID(), Date.now(), replace === true);
    log(r.ok ? `transmitter at ${root} numbered ${transmitter}${replace === true ? " (number corrected)" : ""}` : `numbering ${root} as ${transmitter} refused: ${r.error}`);
    if (r.ok) await look(true);
    return r;
  });

  ipcMain.handle("hec:lark-read", async (e, roots) => {
    if (!fromPage(e)) return [];
    await look(false);
    const r = await readDrives(fs, drives(), Array.isArray(roots) ? roots : []);
    log(`lark read: ${r.map((d) => `${d.root} ${d.gone ? "gone" : `${d.tag ? `transmitter ${d.tag.transmitter}` : "no number"}, ${d.files.length} recordings`}`).join("; ") || "no drives"}`);
    return r;
  });

  ipcMain.handle("hec:lark-files", async (e, token, root, rels) => {
    if (!fromPage(e)) return { ok: false, error: "Not the app's window" };
    const d = drives().find((x) => x.root === String(root));
    if (!d) return { ok: false, error: `The transmitter at ${root} is not plugged in` };
    const paths = [];
    for (const rel of (Array.isArray(rels) ? rels : []).slice(0, 200)) {
      const p = resolveFile(d.root, rel);
      if (!p) return { ok: false, error: `Not a recording: ${String(rel).slice(0, 120)}` };
      try { if (!(await fs.promises.stat(p)).isFile()) throw new Error("not a file"); } catch { return { ok: false, error: `${rel} is no longer on the transmitter at ${d.root}` }; }
      paths.push(p);
    }
    const r = await pageFiles.give(pageDebugger(), String(token), paths);
    log(r.ok ? `lark files: ${paths.length} of ${d.root} handed to the page` : `lark files: ${d.root} not handed to the page: ${r.error}`);
    return r;
  });

  ipcMain.handle("hec:lark-clear", async (e, root, files) => {
    if (!fromPage(e)) return { cleared: 0, bytes: 0, failed: [] };
    const r = await clearFiles(fs, drives(), String(root), files);
    log(`lark clear: ${root}: ${r.cleared} recordings (${Math.round(r.bytes / 1048576)} MB) deleted from the transmitter${r.failed.length ? `, ${r.failed.length} not deleted` : ""}`);
    if (r.cleared) void look(true);
    return r;
  });
}

module.exports = { registerLark };
