// Lark transmitters plugged into this computer, found by the app itself (no page, no picker).
//
// A transmitter carries the number file the website wrote on it once ("Add a transmitter to this computer",
// src/lib/larkImports/drives.ts): HEC-LARK-MIC.json at the top of its drive. Every few seconds this looks at every
// mounted drive for that file and counts the WAV files under it (three folders deep, like the website). The website,
// running in the app's window (shown or hidden), gets the list and does the upload with its own code.
//
// Pure where it can be (parseTag, the walk takes an fs), so node tests it: test/drives.test.mjs.
const path = require("node:path");

const TAG_FILE = "HEC-LARK-MIC.json";
const TAG_KIND = "hec-lark-transmitter";
const WAV = /\.(wav|wave|bwf)$/i;
const SKIP_DIR = /^(\.|System Volume Information$|\$RECYCLE\.BIN$|LOST\.DIR$|\.Trashes$|\.Spotlight)/i;
// A LARK MAX 2 recording's own name: 20261207_1746_0047_32Float_5V44.wav (date_time_count_format_serial).
const LARK_NAME = /^\d{8}_\d{4}_\d{4}_.*\.wav$/i;

/** The same rule as the website's parseTag: null when it is not ours or not whole. */
function parseTag(text) {
  try {
    const j = JSON.parse(text);
    if (!j || j.kind !== TAG_KIND || typeof j.id !== "string" || !j.id) return null;
    const n = Number(j.transmitter);
    return Number.isInteger(n) && n >= 1 && n <= 4 ? { id: j.id, transmitter: n } : null;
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
 * Number a transmitter the teacher named: write its number file, never over one that is there. Only a drive the
 * last look found unnumbered with Lark recordings, and only a number no other plugged-in transmitter has.
 * Returns { ok, error? }.
 */
async function numberDrive(fs, drives, root, transmitter, id, now = Date.now()) {
  const n = Number(transmitter);
  if (!Number.isInteger(n) || n < 1 || n > 4) return { ok: false, error: "A transmitter number is 1 to 4" };
  const d = drives.find((x) => x.root === root);
  if (!d || d.tag || !d.unnumbered) return { ok: false, error: "That drive is not an unnumbered transmitter" };
  if (drives.some((x) => x.tag && x.tag.transmitter === n && x.wavs > 0)) {
    return { ok: false, error: `Transmitter ${n} is already plugged in. Check the sticker on this one.` };
  }
  try {
    await fs.promises.writeFile(path.join(root, TAG_FILE), tagText(n, id, now), { encoding: "utf8", flag: "wx" });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e && e.code === "EEXIST" ? "It has a number already" : `Could not write on it (${(e && e.code) || "error"})` };
  }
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

module.exports = { TAG_FILE, LARK_NAME, parseTag, tagText, mountRoots, countWavs, findTransmitters, numberDrive, drivesKey, newlyPlugged, newlyUnnumbered };
