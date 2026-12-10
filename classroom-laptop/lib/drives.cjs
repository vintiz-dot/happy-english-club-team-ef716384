// Lark transmitters plugged into this computer, found and read by the app itself (no page, no folder dialog).
//
// A transmitter carries a number file, HEC-LARK-MIC.json, at the top of its drive (written once, when the teacher
// says which sticker number it is: numberDrive below). Every few seconds this looks at every mounted drive for that
// file and counts the WAV files under it (three folders deep). The website, running in the app's window, gets the
// list and shows it with a tick box per drive.
//
// Nothing is uploaded because a drive was plugged in (owner, 10 Dec 2026: "remove automatic upload. i plug the drives,
// then select all the drives"). When the teacher has ticked the drives and pressed Read, the page asks for each
// drive's recordings by name, size and time (readDrives), decides which belong to which lesson, and after the
// teacher's Upload the app hands it those files (pageFiles.cjs) for the website's own upload. Once the server has
// checked a transmitter's track, the page names the files to delete from it (clearFiles: only a file whose name, size
// and time still match).
//
// Pure where it can be (parseTag, the walks take an fs), so node tests it: test/classroom-laptop.test.mjs.
const path = require("node:path");

const TAG_FILE = "HEC-LARK-MIC.json";
const TAG_KIND = "hec-lark-transmitter";
const WAV = /\.(wav|wave|bwf)$/i;
const SKIP_DIR = /^(\.|System Volume Information$|\$RECYCLE\.BIN$|LOST\.DIR$|\.Trashes$|\.Spotlight)/i;
// A LARK MAX 2 recording's own name: 20261207_1746_0047_32Float_5V44.wav (date_time_count_format_serial).
const LARK_NAME = /^\d{8}_\d{4}_\d{4}_.*\.wav$/i;

/** Mic numbers the server takes (20261209010000: 1 to 8), as the website's MAX_TRANSMITTER. */
const MAX_TRANSMITTER = 8;

/** The same rule as the website's parseTag: null when it is not ours or not whole. */
function parseTag(text) {
  try {
    const j = JSON.parse(text);
    if (!j || j.kind !== TAG_KIND || typeof j.id !== "string" || !j.id) return null;
    const n = Number(j.transmitter);
    return Number.isInteger(n) && n >= 1 && n <= MAX_TRANSMITTER ? { id: j.id, transmitter: n } : null;
  } catch { return null; }
}

/** The places a USB drive can be mounted at, now. */
async function mountRoots(fs, platform = process.platform, env = process.env) {
  if (platform === "win32") {
    const out = [];
    // A: and B: are floppy letters (slow, and may ask for a disk); C: is Windows itself.
    for (const L of "DEFGHIJKLMNOPQRSTUVWXYZ") {
      const root = `${L}:\\`;
      try { await fs.promises.access(root); out.push(root); } catch { /* no drive there */ }
    }
    return out;
  }
  const bases = platform === "darwin" ? ["/Volumes"] : [`/media/${env.USER ?? ""}`, `/run/media/${env.USER ?? ""}`, "/media"];
  const out = [];
  for (const b of bases) {
    try { for (const e of await fs.promises.readdir(b, { withFileTypes: true })) if (e.isDirectory()) out.push(path.join(b, e.name)); } catch { /* none */ }
  }
  return out;
}

async function countWavs(fs, dir, depth = 0, maxDepth = 3, name = WAV) {
  let n = 0;
  let entries;
  try { entries = await fs.promises.readdir(dir, { withFileTypes: true }); } catch { return 0; }
  for (const e of entries) {
    if (e.isDirectory()) { if (depth < maxDepth && !SKIP_DIR.test(e.name)) n += await countWavs(fs, path.join(dir, e.name), depth + 1, maxDepth, name); continue; }
    if (!e.name.startsWith(".") && name.test(e.name)) n++;
  }
  return n;
}

/**
 * Every mounted drive that holds a transmitter's number file: { root, tag, wavs }. Also a drive with NO number file
 * whose recordings are named the Lark way: { root, tag: null, wavs, unnumbered: true }, so the teacher is asked
 * which mic it is (7 Dec 2026: transmitter 4 had never been numbered, so the app did not see it at all).
 */
async function findTransmitters(fs, roots) {
  const out = [];
  for (const root of roots) {
    let text;
    try { text = await fs.promises.readFile(path.join(root, TAG_FILE), "utf8"); } catch {
      const lark = await countWavs(fs, root, 0, 1, LARK_NAME);
      if (lark > 0) out.push({ root, tag: null, wavs: lark, unnumbered: true });
      continue;
    }
    out.push({ root, tag: parseTag(text), wavs: await countWavs(fs, root) });
  }
  return out;
}

/** The number file's text: the same as the website's makeTag (src/lib/larkImports/drives.ts). */
function tagText(transmitter, id, now = Date.now()) {
  return JSON.stringify({ kind: TAG_KIND, v: 1, id, transmitter, tagged_at: new Date(now).toISOString(),
    note: "Written by the HEC app so it knows which Lark mic this is. Leave it here; deleting it only means choosing the number again." }, null, 2);
}

/**
 * Number a transmitter the teacher named: write its number file. Only a drive the last look found with Lark
 * recordings, and only a number no other plugged-in transmitter has. A drive that has a number keeps it unless
 * `replace` is true (the teacher pressed "Wrong number?": the sticker says another number than the file).
 * Returns { ok, error? }.
 */
async function numberDrive(fs, drives, root, transmitter, id, now = Date.now(), replace = false) {
  const n = Number(transmitter);
  if (!Number.isInteger(n) || n < 1 || n > MAX_TRANSMITTER) return { ok: false, error: `A transmitter number is 1 to ${MAX_TRANSMITTER}` };
  const d = drives.find((x) => x.root === root);
  if (!d || !(d.unnumbered || (replace && d.wavs > 0))) return { ok: false, error: d && d.tag ? "It has a number already" : "That drive is not an unnumbered transmitter" };
  if (d.tag && !replace) return { ok: false, error: "It has a number already" };
  if (drives.some((x) => x !== d && x.tag && x.tag.transmitter === n && x.wavs > 0)) {
    return { ok: false, error: `Transmitter ${n} is already plugged in. Check the sticker on this one.` };
  }
  try {
    await fs.promises.writeFile(path.join(root, TAG_FILE), tagText(n, id, now), { encoding: "utf8", flag: replace ? "w" : "wx" });
    const back = parseTag(await fs.promises.readFile(path.join(root, TAG_FILE), "utf8"));
    if (!back || back.transmitter !== n) return { ok: false, error: "The number did not stay on the transmitter (is it full or write-protected?)" };
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e && e.code === "EEXIST" ? "It has a number already" : `Could not write on it (${(e && e.code) || "error"})` };
  }
}

// ---------------------------------------------------------------- reading a ticked drive, for the page

/** "REC/a.wav": forward slashes, no climbing, no empty part, a WAV at the end. Null when it is not such a path. */
function safeRel(rel) {
  const parts = String(rel || "").split("/");
  if (!parts.length || parts.length > 5 || parts.some((p) => !p || p === "." || p === ".." || /[\\:\0]/.test(p))) return null;
  if (!WAV.test(parts[parts.length - 1]) || parts[parts.length - 1].startsWith(".")) return null;
  if (parts.slice(0, -1).some((p) => SKIP_DIR.test(p))) return null;
  return parts;
}

/** Where a recording the page named lies on this computer, or null when the name is not a recording's path. */
function resolveFile(root, rel) {
  const parts = safeRel(rel);
  return parts ? path.join(root, ...parts) : null;
}

/** Every recording on a drive: { rel, name, bytes, lastModified } (ms, whole, as a web page reads a file's time). */
async function listWavs(fs, root, maxDepth = 3) {
  const out = [];
  const walk = async (dir, prefix, depth) => {
    let entries;
    try { entries = await fs.promises.readdir(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (e.isDirectory()) { if (depth < maxDepth && !SKIP_DIR.test(e.name)) await walk(path.join(dir, e.name), `${prefix}${e.name}/`, depth + 1); continue; }
      if (e.name.startsWith(".") || !WAV.test(e.name)) continue;
      try {
        const st = await fs.promises.stat(path.join(dir, e.name));
        if (st.isFile()) out.push({ rel: `${prefix}${e.name}`, name: e.name, bytes: st.size, lastModified: Math.trunc(st.mtimeMs) });
      } catch { /* gone between the listing and the look */ }
    }
  };
  await walk(root, "", 0);
  return out.sort((a, b) => a.rel.localeCompare(b.rel));
}

/**
 * What the page asked to read: for each of these drives (only ones the last look listed), its number and its
 * recordings, read now. A drive that went away answers { root, gone: true }.
 */
async function readDrives(fs, drives, roots) {
  const out = [];
  for (const root of [...new Set((roots || []).map(String))].slice(0, 16)) {
    if (!drives.some((d) => d.root === root)) { out.push({ root, gone: true, tag: null, files: [] }); continue; }
    try { await fs.promises.access(root); } catch { out.push({ root, gone: true, tag: null, files: [] }); continue; }
    let tag = null;
    try { tag = parseTag(await fs.promises.readFile(path.join(root, TAG_FILE), "utf8")); } catch { /* no number file */ }
    out.push({ root, tag, files: await listWavs(fs, root) });
  }
  return out;
}

/**
 * Delete from a transmitter exactly the recordings the page names (the ones a track the server CHECKED COMPLETE
 * lists): each must still be there with the same size and time, on a drive that carries a number file. The number
 * file and everything else stay. A file already gone counts as cleared. Returns { cleared, bytes, failed: [rel] }.
 */
async function clearFiles(fs, drives, root, files) {
  const failed = [];
  let cleared = 0, bytes = 0;
  const d = drives.find((x) => x.root === root);
  const list = Array.isArray(files) ? files.slice(0, 500) : [];
  if (!d || !d.tag) return { cleared, bytes, failed: list.map((f) => String(f && f.rel)) };
  for (const f of list) {
    const p = resolveFile(root, f && f.rel);
    if (!p || path.basename(p) === TAG_FILE) { failed.push(String(f && f.rel)); continue; }
    try {
      const st = await fs.promises.stat(p);
      if (!st.isFile() || st.size !== Number(f.bytes) || Math.trunc(st.mtimeMs) !== Number(f.lastModified)) { failed.push(f.rel); continue; }
      await fs.promises.unlink(p);
      cleared++; bytes += st.size;
    } catch (e) {
      if (e && e.code === "ENOENT") cleared++; else failed.push(f.rel);
    }
  }
  return { cleared, bytes, failed };
}

/** A key that changes when anything the page cares about changes. */
const drivesKey = (drives) => drives.map((d) => `${d.root}|${d.tag ? d.tag.id : "-"}|${d.wavs}`).sort().join(";");

/** Unnumbered transmitters that were not there in the previous look: for the "which mic?" notice. */
function newlyUnnumbered(before, now) {
  const had = new Set(before.filter((d) => d.unnumbered).map((d) => d.root));
  return now.filter((d) => d.unnumbered && !had.has(d.root));
}

/** Transmitters that were not there (with recordings) in the previous look: for the "plugged in" notice. */
function newlyPlugged(before, now) {
  const had = new Set(before.filter((d) => d.tag && d.wavs > 0).map((d) => d.tag.id));
  return now.filter((d) => d.tag && d.wavs > 0 && !had.has(d.tag.id));
}

module.exports = { TAG_FILE, LARK_NAME, MAX_TRANSMITTER, parseTag, tagText, mountRoots, countWavs, findTransmitters, numberDrive, drivesKey, newlyPlugged, newlyUnnumbered, safeRel, resolveFile, listWavs, readDrives, clearFiles };
