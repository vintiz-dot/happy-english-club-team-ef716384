// A transmitter's recordings handed to the website with nobody at a file dialog (owner, 10 Dec 2026).
//
// Why: the website's upload (src/lib/larkImports) works on the browser's own File objects, and until now it got them
// through a drive the teacher had once chosen in Windows' folder dialog, per drive letter. A transmitter that came up
// at another letter was "a drive this computer has not been shown yet", the upload waited for a tap, and after a
// reload the page had lost its files (8 and 10 Dec 2026).
//
// Now the page puts a hidden <input type="file" data-hec-lark-files="TOKEN"> on itself and names the recordings it
// wants; the app sets them on that input through Chromium's own automation call (DOM.setFileInputFiles, what browser
// test tools use to "choose" files). The page then holds ordinary Files, read straight from the transmitter, nothing
// copied: every later step is the website's existing code.
//
// Only paths the app itself resolved under a transmitter's drive are ever given (lib/drives.cjs resolveFile).
// Pure but for the debugger it is handed, so node tests it with a stand-in: test/classroom-laptop.test.mjs.

const TOKEN = /^[A-Za-z0-9-]{8,64}$/;

/**
 * Set `paths` (absolute, already checked) as the chosen files of the page's input with this token.
 * `dbg` is Electron's webContents.debugger. Returns { ok, error? }.
 */
async function giveFiles(dbg, token, paths) {
  if (!TOKEN.test(String(token))) return { ok: false, error: "Not a files request of this page" };
  if (!Array.isArray(paths) || !paths.length) return { ok: false, error: "No files to open" };
  let attachedHere = false;
  try {
    if (!dbg.isAttached()) { dbg.attach("1.3"); attachedHere = true; }
    const doc = await dbg.sendCommand("DOM.getDocument", { depth: 0 });
    const q = await dbg.sendCommand("DOM.querySelector", { nodeId: doc.root.nodeId, selector: `input[type="file"][data-hec-lark-files="${token}"]` });
    if (!q || !q.nodeId) return { ok: false, error: "The page is not waiting for these files" };
    await dbg.sendCommand("DOM.setFileInputFiles", { files: paths, nodeId: q.nodeId });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: `The app could not open the recordings (${String((e && e.message) || e).slice(0, 200)})` };
  } finally {
    if (attachedHere) { try { dbg.detach(); } catch { /* the page went */ } }
  }
}

/** One request at a time: two would share the page's document handle. */
function makePageFiles() {
  let chain = Promise.resolve();
  return {
    give(dbg, token, paths) {
      const run = chain.then(() => giveFiles(dbg, token, paths));
      chain = run.catch(() => {});
      return run;
    },
  };
}

module.exports = { TOKEN, giveFiles, makePageFiles };
