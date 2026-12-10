/**
 * Lark transmitters that announce themselves (owner, 5 Dec 2026: "a plugged-in transmitter is recognised and its files
 * upload with no picking").
 *
 * Why a tag file: a LARK MAX 2 transmitter's WAV files carry no serial, no transmitter number and (with the clock
 * unset) no usable date, and a browser cannot read a USB stick's serial number. So the app gives each transmitter
 * its own identity ONCE: a small file `HEC-LARK-MIC.json` at the top of the transmitter's drive, holding a random id
 * and its sticker number. From then on, whatever port or drive letter it comes in on, the app reads that file and
 * knows which mic it is.
 *
 * How a plugged-in transmitter is found without a picker: the first time a drive is chosen (one tap, "Add a
 * transmitter to this computer"), the browser's handle to that drive is kept in IndexedDB (`hec-lark-drives`). A
 * handle names a place (E:\ on Windows, /Volumes/LARK on a Mac), not a device: whichever transmitter is mounted
 * there later is read through it, and its tag says which one it is. Chrome and Edge may want one "Allow" tap per
 * visit to read the drives again, unless the teacher chose "Allow on every visit".
 *
 * The decisions (which transmitters may go, which wait, which are refused) are `decideDrives`, pure and tested
 * (scripts/pgtest/lark-drives.test.mjs). Nothing here talks to the server; the panel (LarkAutoImport.tsx) does.
 */

export const LARK_TAG_FILE = "HEC-LARK-MIC.json";
const TAG_KIND = "hec-lark-transmitter";

export const MAX_TRANSMITTER = 8;
export interface LarkTag { id: string; transmitter: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 }

/** The tag file's text. */
export function makeTag(transmitter: number, id: string, now = Date.now()): string {
  if (!(Number.isInteger(transmitter) && transmitter >= 1 && transmitter <= MAX_TRANSMITTER)) throw new Error(`A transmitter number is 1 to ${MAX_TRANSMITTER}`);
  return JSON.stringify({ kind: TAG_KIND, v: 1, id, transmitter, tagged_at: new Date(now).toISOString(),
    note: "Written by the HEC app so it knows which Lark mic this is. Leave it here; deleting it only means choosing the number again." }, null, 2);
}

/** A tag file's text read back; null when it is not ours or not whole. */
export function parseTag(text: string): LarkTag | null {
  try {
    const j = JSON.parse(text);
    if (j?.kind !== TAG_KIND || typeof j.id !== "string" || !j.id) return null;
    const n = Number(j.transmitter);
    return n >= 1 && n <= MAX_TRANSMITTER && Number.isInteger(n) ? { id: j.id, transmitter: n as LarkTag["transmitter"] } : null;
  } catch { return null; }
}

// ---- reading a drive through the File System Access API (duck-typed, so the test hands in fakes) ----

export interface FileEntry { kind: "file"; name: string; getFile(): Promise<File | Blob & { name: string; lastModified?: number }> }
export interface DirEntry {
  kind: "directory"; name: string;
  values(): AsyncIterable<FileEntry | DirEntry>;
  getFileHandle?(name: string, o?: { create?: boolean }): Promise<FileEntry & { createWritable?(): Promise<{ write(d: string): Promise<void>; close(): Promise<void> }> }>;
  queryPermission?(o: { mode: "read" | "readwrite" }): Promise<PermissionState>;
  requestPermission?(o: { mode: "read" | "readwrite" }): Promise<PermissionState>;
  isSameEntry?(other: unknown): Promise<boolean>;
  removeEntry?(name: string): Promise<void>;
}

/** `dir`: the folder holding the file, so it can be removed from the transmitter once the server holds it. */
export interface DriveWav { file: File; relativePath: string; handle: FileEntry; dir: DirEntry }
export interface DriveRead { name: string; tag: LarkTag | null; wavs: DriveWav[] }

const WAV = /\.(wav|wave|bwf)$/i;
/** Folders a card or an OS puts on a drive that never hold the recordings. */
const SKIP_DIR = /^(\.|System Volume Information$|\$RECYCLE\.BIN$|LOST\.DIR$|\.Trashes$|\.Spotlight)/i;

/** Everything a drive holds for the import: its tag and its WAV files (three folders deep at most). */
export async function readDrive(dir: DirEntry, maxDepth = 3): Promise<DriveRead> {
  let tag: LarkTag | null = null;
  const wavs: DriveWav[] = [];
  const walk = async (d: DirEntry, prefix: string, depth: number) => {
    for await (const e of d.values()) {
      if (e.kind === "directory") {
        if (depth < maxDepth && !SKIP_DIR.test(e.name)) await walk(e, `${prefix}/${e.name}`, depth + 1);
        continue;
      }
      if (e.name.startsWith(".")) continue;                    // macOS ._ files
      if (depth === 0 && e.name === LARK_TAG_FILE) { tag = parseTag(await (await e.getFile()).text()); continue; }
      if (WAV.test(e.name)) wavs.push({ file: (await e.getFile()) as File, relativePath: `${prefix}/${e.name}`, handle: e, dir: d });
    }
  };
  await walk(dir, dir.name, 0);
  wavs.sort((a, b) => a.relativePath.localeCompare(b.relativePath));
  return { name: dir.name, tag, wavs };
}

/** Write (or overwrite) the drive's tag. Asks for write access first: call it inside the teacher's tap. */
export async function writeTag(dir: DirEntry, transmitter: number, id: string): Promise<LarkTag> {
  if (dir.requestPermission && (await dir.requestPermission({ mode: "readwrite" })) !== "granted") {
    throw new Error("The browser was not allowed to write on the transmitter");
  }
  if (!dir.getFileHandle) throw new Error("This browser cannot write on the transmitter");
  const fh = await dir.getFileHandle(LARK_TAG_FILE, { create: true });
  if (!fh.createWritable) throw new Error("This browser cannot write on the transmitter");
  const w = await fh.createWritable();
  await w.write(makeTag(transmitter, id));
  await w.close();
  const back = parseTag(await (await fh.getFile()).text());
  if (!back || back.id !== id || back.transmitter !== transmitter) throw new Error("The number did not stay on the transmitter (is it full or write-protected?)");
  return back;
}

export type Probe =
  | { kind: "absent" }                          // nothing is mounted there now
  | { kind: "needs_allow" }                     // the browser wants a tap before reading it again
  | { kind: "found"; drive: DriveRead };

/** What is at a remembered place now. Never prompts (permission is only asked for in `allowDrives`). */
export async function probeDrive(dir: DirEntry): Promise<Probe> {
  try {
    const p = dir.queryPermission ? await dir.queryPermission({ mode: "read" }) : "granted";
    if (p !== "granted") return { kind: "needs_allow" };
    return { kind: "found", drive: await readDrive(dir) };
  } catch {
    return { kind: "absent" };                  // NotFoundError / NotReadableError: unplugged
  }
}

/** Inside the teacher's tap: may the page read every remembered place again? */
export async function allowDrives(dirs: DirEntry[]): Promise<boolean> {
  const got = await Promise.all(dirs.map((d) => (d.requestPermission ? d.requestPermission({ mode: "read" }) : Promise.resolve("granted" as PermissionState)).catch(() => "denied" as PermissionState)));
  return got.every((g) => g === "granted");
}

// ---- a file the transmitter began and never wrote ----

/**
 * 10 Dec 2026, transmitter 3: one file, `20261210_1736_0066_32Float_5T79.wav`, was too small to hold even a WAV header
 * (the transmitter was switched off as it opened the file). The panel read that as a problem with the TRANSMITTER, so
 * none of its recordings were sent, for Venus or for Jupiter, and nothing the teacher could press would change it.
 *
 * Such a file holds no recording: under NO_SOUND_BYTES there is room for at most 20 ms of a Lark's sound (48 kHz,
 * 32-bit float, 192 KB a second), and it is either no WAV at all or a WAV with no audio in it. It is left out, and the
 * transmitter's real recordings go. A bigger file that cannot be read still refuses the transmitter: that one may be
 * a real recording, and the teacher has to know.
 */
export const NO_SOUND_BYTES = 4096;
export function holdsNoSound(bytes: number, code: string | null | undefined): boolean {
  return Number.isFinite(bytes) && bytes < NO_SOUND_BYTES && (code === "not_wav" || code === "truncated");
}

// ---- freeing the transmitter (owner, 5 Dec 2026: "delete lark files after upload to save space") ----

/**
 * A file as the server's `source` lists it, strict enough to delete by: name, size AND last-modified time. (Name and
 * size alone can repeat: with the transmitter's clock unset, two lessons' full-length split parts may share both.)
 */
export const clearSig = (f: { name: string; bytes: number; lastModified: number | string | null | undefined }) => {
  const t = f.lastModified == null ? "" : typeof f.lastModified === "number" ? new Date(f.lastModified).toISOString() : f.lastModified;
  return `${f.name}|${f.bytes}|${t}`;
};

/**
 * The WAVs on a drive that may be deleted: only those whose name, size and time the server lists in a track it has
 * CHECKED COMPLETE (recorder_lark_finish verified every part's bytes). `clearable` holds their clearSig. Anything
 * else on the transmitter, the number file included, is never touched.
 */
export function filesToClear<T extends { file: { name: string; size: number; lastModified: number } }>(wavs: T[], clearable: Set<string>): T[] {
  return wavs.filter((w) => w.file.lastModified != null && clearable.has(clearSig({ name: w.file.name, bytes: w.file.size, lastModified: w.file.lastModified })));
}

/** The clearSigs a complete track's `source` lists (sourceForServer's `files`); a file without its time is left out. */
export function sourceSigs(source: unknown): string[] {
  const files = (source as { files?: unknown } | null)?.files;
  if (!Array.isArray(files)) return [];
  return files.flatMap((f) => (f && typeof f.name === "string" && Number.isFinite(f.bytes) && typeof f.last_modified === "string"
    ? [clearSig({ name: f.name, bytes: Number(f.bytes), lastModified: f.last_modified })] : []));
}

/** May the page delete on this drive without asking? (Never prompts.) */
export async function canWrite(dir: DirEntry): Promise<boolean> {
  try { return dir.queryPermission ? (await dir.queryPermission({ mode: "readwrite" })) === "granted" : true; } catch { return false; }
}

/** Inside the teacher's tap: ask to delete on every remembered place. */
export async function allowWriting(dirs: DirEntry[]): Promise<boolean> {
  const got = await Promise.all(dirs.map((d) => (d.requestPermission ? d.requestPermission({ mode: "readwrite" }) : Promise.resolve("granted" as PermissionState)).catch(() => "denied" as PermissionState)));
  return got.every((g) => g === "granted");
}

/** Delete these files from the transmitter. Returns how many went and what failed (a file already gone counts as gone). */
export async function clearFiles(wavs: DriveWav[]): Promise<{ cleared: number; bytes: number; failed: string[] }> {
  let cleared = 0, bytes = 0;
  const failed: string[] = [];
  for (const w of wavs) {
    if (w.file.name === LARK_TAG_FILE) continue;            // belt and braces: the number file stays
    try {
      if (!w.dir.removeEntry) throw new Error("this browser cannot delete files");
      await w.dir.removeEntry(w.file.name);
      cleared++; bytes += w.file.size;
    } catch (e) {
      if ((e as { name?: string } | null)?.name === "NotFoundError") { cleared++; continue; }
      failed.push(w.relativePath);
    }
  }
  return { cleared, bytes, failed };
}

// ---- the decisions ----

/** A drive as the panel saw it, after reading its files' headers. */
export interface SeenDrive {
  slot: string;                                  // which remembered place (stable key)
  name: string;                                  // the drive's folder name, for the teacher
  tag: LarkTag | null;
  files: { key: string; name: string; bytes: number }[];
  /** Why this transmitter's files cannot be this lesson (layout / length checks), if they cannot. */
  problems: string[];
}

export type DriveVerdict =
  | { kind: "ready"; transmitter: number; keys: string[] }
  | { kind: "needs_number" }                     // WAVs and no tag: the teacher says which sticker, once
  | { kind: "empty"; transmitter: number | null }
  | { kind: "already"; transmitter: number }     // this lesson already holds it
  | { kind: "uploading"; transmitter: number }   // in the import running now
  | { kind: "old_files"; transmitter: number }   // every file went to another lesson: wipe it
  | { kind: "clash"; transmitter: number }       // two drives say the same number
  | { kind: "refused"; transmitter: number; problems: string[] };

/** `name|bytes` of a file: how a file already sent to another lesson is recognised. */
export const fileSig = (f: { name: string; bytes: number }) => `${f.name}|${f.bytes}`;

/**
 * Per drive, what happens. `doneOnServer`: transmitters this lesson already holds; `inFlight`: transmitters the
 * running import is sending; `usedElsewhere`: fileSig of files the server holds for ANOTHER lesson. Files sent to
 * another lesson are dropped (a transmitter that was not wiped), so last week's class is never added to today's.
 */
export function decideDrives(drives: SeenDrive[], doneOnServer: Set<number>, inFlight: Set<number>, usedElsewhere: Set<string>): Map<string, DriveVerdict> {
  const out = new Map<string, DriveVerdict>();
  const byNumber = new Map<number, number>();
  for (const d of drives) if (d.tag && d.files.length) byNumber.set(d.tag.transmitter, (byNumber.get(d.tag.transmitter) ?? 0) + 1);
  for (const d of drives) {
    if (!d.tag) { out.set(d.slot, d.files.length ? { kind: "needs_number" } : { kind: "empty", transmitter: null }); continue; }
    const tx = d.tag.transmitter;
    if (!d.files.length) { out.set(d.slot, { kind: "empty", transmitter: tx }); continue; }
    if ((byNumber.get(tx) ?? 0) > 1) { out.set(d.slot, { kind: "clash", transmitter: tx }); continue; }
    if (doneOnServer.has(tx)) { out.set(d.slot, { kind: "already", transmitter: tx }); continue; }
    if (inFlight.has(tx)) { out.set(d.slot, { kind: "uploading", transmitter: tx }); continue; }
    const fresh = d.files.filter((f) => !usedElsewhere.has(fileSig(f)));
    if (!fresh.length) { out.set(d.slot, { kind: "old_files", transmitter: tx }); continue; }
    if (d.problems.length) { out.set(d.slot, { kind: "refused", transmitter: tx, problems: d.problems }); continue; }
    out.set(d.slot, { kind: "ready", transmitter: tx, keys: fresh.map((f) => f.key) });
  }
  return out;
}

/** The ready set as one string: the panel starts an upload only once two scans in a row agree (all plugged in). */
export function readySignature(v: Map<string, DriveVerdict>): string {
  return [...v.values()].filter((x): x is Extract<DriveVerdict, { kind: "ready" }> => x.kind === "ready")
    .map((x) => `${x.transmitter}:${x.keys.join(",")}`).sort().join(";");
}

/** The teacher's line for one drive. */
export function verdictLine(v: DriveVerdict): string {
  switch (v.kind) {
    case "ready": return `Transmitter ${v.transmitter}: found, uploading starts by itself. Keep it plugged in.`;
    case "needs_number": return "A transmitter the app does not know yet: which sticker number is on it?";
    case "empty": return v.transmitter ? `Transmitter ${v.transmitter}: no recordings on it.` : "A drive with no recordings on it.";
    case "already": return `Transmitter ${v.transmitter}: this lesson already has a mic ${v.transmitter}, so nothing was taken and its files were kept. If its sticker shows another number, press "Wrong number?".`;
    case "uploading": return `Transmitter ${v.transmitter}: uploading. Keep it plugged in until it says you can wipe it.`;
    case "old_files": return `Transmitter ${v.transmitter}: its recordings were already added to another lesson, so nothing was taken. Wipe it before the next class.`;
    case "clash": return `Two plugged-in transmitters both say they are number ${v.transmitter}. Unplug one, or give it its right number.`;
    case "refused": return `Transmitter ${v.transmitter}: not uploaded: ${v.problems.join("; ")}`;
  }
}

// ---- the remembered places (IndexedDB `hec-lark-drives`) ----

const DB = "hec-lark-drives";
const STORE = "drives";
const MAX_PLACES = 8;
export interface Place { slot: string; handle: DirEntry; addedAt: number }

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore(STORE, { keyPath: "slot" }); };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
const req = <T,>(r: IDBRequest<T>) => new Promise<T>((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

export async function listPlaces(): Promise<Place[]> {
  if (typeof indexedDB === "undefined") return [];
  const db = await open();
  try { return ((await req(db.transaction(STORE).objectStore(STORE).getAll())) as Place[]).sort((a, b) => a.addedAt - b.addedAt); }
  finally { db.close(); }
}

/** Remember a chosen drive (the same place twice is kept once; the oldest goes past MAX_PLACES). Returns its slot. */
export async function rememberPlace(handle: DirEntry): Promise<string> {
  const places = await listPlaces();
  for (const p of places) if (p.handle.isSameEntry && (await p.handle.isSameEntry(handle).catch(() => false))) return p.slot;
  const slot = typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
  const db = await open();
  try {
    const st = db.transaction(STORE, "readwrite").objectStore(STORE);
    for (const old of places.slice(0, Math.max(0, places.length - MAX_PLACES + 1))) st.delete(old.slot);
    await req(st.put({ slot, handle, addedAt: Date.now() }));
  } finally { db.close(); }
  return slot;
}

export async function forgetPlace(slot: string): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  const db = await open();
  try { await req(db.transaction(STORE, "readwrite").objectStore(STORE).delete(slot)); } finally { db.close(); }
}

// ---- which lesson a file belongs to, by when it was recorded (owner, 7 Dec 2026) ----
//
// Venus and Mars, 7 Dec 2026: the transmitters recorded BOTH lessons in one go (17:46-19:04 and 19:56-21:06), and
// every file went to one lesson. A file now goes only to the lesson it was recorded in: its middle (from the time
// the file was last written, which is when the transmitter closed it, minus its length) must fall inside the
// lesson's time, give or take LESSON_SLACK_MS. A file with no usable time is kept, as before.

export const LESSON_SLACK_MS = 15 * 60_000;

/** When a file was recorded (ms since 1970), from its last-written time and its length; null if unknown. */
export function fileSpanMs(f: { lastModified?: number; startMs?: number; info: { frames: number; sampleRate: number } }): { start: number; end: number } | null {
  if (!(f.info.sampleRate > 0) || !(f.info.frames >= 0)) return null;
  // A file cut 15 min after the lesson (lessonCut.ts) keeps its start; lastModified is still the whole file's end.
  if (f.startMs != null && Number.isFinite(f.startMs)) return { start: f.startMs, end: f.startMs + (f.info.frames / f.info.sampleRate) * 1000 };
  if (!f.lastModified) return null;
  const end = f.lastModified;
  return { start: end - (f.info.frames / f.info.sampleRate) * 1000, end };
}

/** The lesson's time: the earlier of its planned and actual start, to the later of its planned and actual end. */
export function lessonWindow(r: { scheduled_start?: string | null; scheduled_end?: string | null; started_at?: string | null; ended_at?: string | null }): { start: number; end: number } | null {
  const t = (s?: string | null) => (s ? Date.parse(s) : NaN);
  const starts = [t(r.scheduled_start), t(r.started_at)].filter(Number.isFinite);
  const ends = [t(r.scheduled_end), t(r.ended_at)].filter(Number.isFinite);
  if (!starts.length || !ends.length) return null;
  return { start: Math.min(...starts), end: Math.max(...ends) };
}

/** Was this file recorded during the lesson? (No lesson time, or no file time: yes.) */
export function recordedInLesson(f: { lastModified?: number; startMs?: number; info: { frames: number; sampleRate: number } }, win: { start: number; end: number } | null): boolean {
  if (!win) return true;
  const s = fileSpanMs(f);
  if (!s) return true;
  const mid = (s.start + s.end) / 2;
  return mid >= win.start - LESSON_SLACK_MS && mid <= win.end + LESSON_SLACK_MS;
}
