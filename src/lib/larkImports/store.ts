/**
 * Lark mic imports: what is kept on THIS device so a reload carries on (queue.ts says why).
 *
 * IndexedDB database `hec-lark-imports`:
 *   jobs   one record per import (which transmitters, which files by name and size, how far each got);
 *   files  per job and file, how to read it again:
 *            a FileSystemFileHandle where the file was chosen with Chrome's or Edge's file picker (nothing copied;
 *            after a reload the browser may want ONE tap to allow reading it again);
 *            in the HEC Classroom app, for a recording the app read off a transmitter: which transmitter and where
 *            on it (`app`, appFiles.ts AppFileRef). The app opens it again from wherever the transmitter is plugged
 *            in now, with no tap;
 *            else a copy of the file, only while the whole import is small (KEEP_COPIES_BELOW) and the device has
 *            room: a lesson's Lark files are usually far bigger, and copying them would fill the disk;
 *            else nothing: the panel then names the files to choose again.
 * The files are forgotten as soon as every transmitter is done. Where IndexedDB is not there (a private window) every
 * call fails and the queue carries on from memory: a reload then asks for the files again.
 */
import { plainData, txEnded, type KeptAs, type LarkFileKeeper, type LarkJobRecord, type LarkJobStore } from "./queue";
import type { AppFileRef } from "./appFiles";

const isAppRef = (h: unknown): h is AppFileRef =>
  !!h && (h as AppFileRef).hecApp === true && typeof (h as AppFileRef).rel === "string" && Number.isFinite((h as AppFileRef).bytes);

/** A whole import at most this big is copied onto the device where no file handle is available. */
export const KEEP_COPIES_BELOW = 400 * 1024 * 1024;

type Handle = {
  kind?: string;
  getFile(): Promise<File>;
  queryPermission?(o: { mode: "read" }): Promise<PermissionState>;
  requestPermission?(o: { mode: "read" }): Promise<PermissionState>;
};
const isHandle = (h: unknown): h is Handle => !!h && typeof (h as Handle).getFile === "function";

/** Same contracts in memory: the fallback without IndexedDB (and handy in tests). */
export function memoryLarkStore(): LarkJobStore & { records: Map<string, LarkJobRecord> } {
  const records = new Map<string, LarkJobRecord>();
  return {
    records,
    async list(userId) { return [...records.values()].filter((r) => r.userId === userId).sort((a, b) => a.addedAt - b.addedAt).map((r) => structuredClone(r)); },
    async put(r) { records.set(r.id, structuredClone(r)); },
    async delete(id) { records.delete(id); },
  };
}

export function memoryLarkKeeper(): LarkFileKeeper {
  const kept = new Map<string, Blob>();
  return {
    async keep(jobId, key, file) { kept.set(`${jobId}|${key}`, file); return "blob"; },
    async open(jobId, key) { return kept.get(`${jobId}|${key}`) ?? null; },
    async allow() { return true; },
    async forget(jobId) { for (const k of [...kept.keys()]) if (k.startsWith(`${jobId}|`)) kept.delete(k); },
  };
}

const DB_NAME = "hec-lark-imports";
const JOBS = "jobs";
const FILES = "files";

function wrap<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB request failed"));
  });
}
function finished(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction failed"));
    tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted"));
  });
}

function openNow(): Promise<IDBDatabase> {
  return new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === "undefined") return reject(new Error("IndexedDB is not available"));
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(JOBS)) db.createObjectStore(JOBS, { keyPath: "id" }).createIndex("userId", "userId");
      if (!db.objectStoreNames.contains(FILES)) db.createObjectStore(FILES, { keyPath: ["jobId", "key"] }).createIndex("jobId", "jobId");
    };
    req.onsuccess = () => {
      const db = req.result;
      // Another window makes the database again: let go at once (its next use here opens the new one).
      db.onversionchange = () => { opened = null; db.close(); };
      resolve(db);
    };
    req.onerror = () => reject(req.error ?? new Error("IndexedDB could not open"));
  });
}

let opened: Promise<IDBDatabase> | null = null;
/** Set while the database is being made again (rebuildLarkStore): every other call waits for it. */
let rebuilding: Promise<unknown> | null = null;
async function open(): Promise<IDBDatabase> {
  if (rebuilding) await rebuilding.catch(() => {});
  if (!opened) opened = openNow().catch((e) => { opened = null; throw e; });
  return opened;
}

export function indexedDbLarkStore(): LarkJobStore {
  return {
    async list(userId) {
      const db = await open();
      const rows = (await wrap(db.transaction(JOBS).objectStore(JOBS).index("userId").getAll(userId))) as LarkJobRecord[];
      return rows.sort((a, b) => a.addedAt - b.addedAt);
    },
    async put(r) {
      const db = await open();
      const tx = db.transaction(JOBS, "readwrite");
      tx.objectStore(JOBS).put(r);
      await finished(tx);
    },
    async delete(id) {
      const db = await open();
      const tx = db.transaction(JOBS, "readwrite");
      tx.objectStore(JOBS).delete(id);
      await finished(tx);
    },
  };
}

interface FileRow { jobId: string; key: string; handle?: Handle; blob?: Blob; app?: AppFileRef; bytes: number }

async function roomFor(bytes: number): Promise<boolean> {
  try {
    const est = await (navigator as Navigator & { storage?: StorageManager }).storage?.estimate?.();
    if (!est?.quota) return false;
    return est.quota - (est.usage ?? 0) > bytes * 1.5;
  } catch { return false; }
}

/** `reopen`: in the HEC Classroom app, how a transmitter's recording is opened again by its place (appFiles.ts). */
export function indexedDbLarkKeeper(reopen?: (ref: AppFileRef) => Promise<Blob | null>): LarkFileKeeper {
  return {
    async keep(jobId, key, file, handle, totalBytes): Promise<KeptAs> {
      const db = await open();
      let row: FileRow | null = null;
      // A transmitter's recording in the app: only where it lies is kept. Never a copy (owner: "the laptop has no space!").
      if (isAppRef(handle)) row = { jobId, key, app: { hecApp: true, tagId: String(handle.tagId), transmitter: Number(handle.transmitter), rel: handle.rel, bytes: Number(handle.bytes), lastModified: Number(handle.lastModified) }, bytes: file.size };
      else if (isHandle(handle)) row = { jobId, key, handle, bytes: file.size };
      else if (totalBytes <= KEEP_COPIES_BELOW && (await roomFor(totalBytes))) row = { jobId, key, blob: file, bytes: file.size };
      if (!row) return "none";
      const tx = db.transaction(FILES, "readwrite");
      tx.objectStore(FILES).put(row);
      await finished(tx);
      return row.handle || row.app ? "handle" : "blob";
    },
    async open(jobId, key) {
      const db = await open();
      const row = (await wrap(db.transaction(FILES).objectStore(FILES).get([jobId, key]))) as FileRow | undefined;
      if (!row) return null;
      if (row.blob) return row.blob;
      if (row.app) {
        const f = reopen ? await reopen(row.app).catch(() => null) : null;
        return f && f.size === row.bytes ? f : null; // unplugged, or changed on the transmitter
      }
      if (!row.handle) return null;
      const state = row.handle.queryPermission ? await row.handle.queryPermission({ mode: "read" }) : "granted";
      if (state !== "granted") return "permission";
      const f = await row.handle.getFile();
      return f.size === row.bytes ? f : null; // changed or gone on the card: choose it again
    },
    async allow(jobId) {
      const db = await open();
      const rows = (await wrap(db.transaction(FILES).objectStore(FILES).index("jobId").getAll(jobId))) as FileRow[];
      const handles = rows.map((r) => r.handle).filter(isHandle);
      // All asked at once, inside the teacher's tap (Chrome restores every file's permission from one prompt).
      const got = await Promise.all(handles.map((h) => (h.requestPermission ? h.requestPermission({ mode: "read" }) : Promise.resolve("granted" as PermissionState)).catch(() => "denied" as PermissionState)));
      return got.every((s) => s === "granted");
    },
    async forget(jobId) {
      const db = await open();
      const keys = (await wrap(db.transaction(FILES).objectStore(FILES).index("jobId").getAllKeys(jobId))) as IDBValidKey[];
      if (!keys.length) return;
      const tx = db.transaction(FILES, "readwrite");
      for (const k of keys) tx.objectStore(FILES).delete(k);
      await finished(tx);
    },
  };
}

/**
 * One-time repair (10 Dec 2026): until then an upload started by "Plug in, and it uploads" saved every recording
 * INSIDE its job record. The panel's file objects reached `layouts` (layoutTransmitter copies each file object, and
 * the panel's carried the File itself), and IndexedDB stores a File by copying its bytes into the browser's own
 * storage. So each transmitter's 1 GB of recordings was copied onto the laptop's drive C every time the record was
 * saved, and a finished record was kept, with its copies, for a week: 25 GB on 10 Dec 2026.
 *
 * This rewrites every saved record that still holds a File as plain data (the same record without them; the queue
 * never read them), which lets the browser delete the copies, and removes kept files whose import is gone, and kept
 * COPIES of files whose import has ended or has not moved for three days (it then names the files to choose). It does
 * NOT touch a record that holds no File, so a running import's newer save is never overwritten by an older one.
 * Returns what it found, for the log. Safe to run at every start; after the first it finds nothing.
 */
export async function scrubLarkCopies(): Promise<{ records: number; copies: number; bytes: number; orphans: number }> {
  const out = { records: 0, copies: 0, bytes: 0, orphans: 0 };
  if (typeof indexedDB === "undefined") return out;
  const db = await open();
  const tx = db.transaction([JOBS, FILES], "readwrite");
  const jobs = tx.objectStore(JOBS);
  const ids = new Set<string>();
  /** Uploads that need no kept copy any more: every transmitter ended, or untouched for three days. */
  const over = new Set<string>();
  const old = Date.now() - 3 * 86_400_000;
  await new Promise<void>((resolve, reject) => {
    const req = jobs.openCursor();
    req.onerror = () => reject(req.error ?? new Error("IndexedDB cursor failed"));
    req.onsuccess = () => {
      const c = req.result;
      if (!c) return resolve();
      const rec = c.value as LarkJobRecord;
      ids.add(rec.id);
      const ended = Array.isArray(rec.layouts) && rec.layouts.every((l) => txEnded(rec.states?.[l.transmitter]));
      if (ended || !(rec.updatedAt > old)) over.add(rec.id);
      const found = { copies: 0, bytes: 0 };
      const clean = plainData(rec, found);
      if (found.copies) { out.records++; out.copies += found.copies; out.bytes += found.bytes; c.update(clean); }
      c.continue();
    };
  });
  const files = tx.objectStore(FILES);
  await new Promise<void>((resolve, reject) => {
    const req = files.openCursor();
    req.onerror = () => reject(req.error ?? new Error("IndexedDB cursor failed"));
    req.onsuccess = () => {
      const c = req.result;
      if (!c) return resolve();
      const row = c.value as FileRow;
      if (!ids.has(row.jobId) || (row.blob && over.has(row.jobId))) { out.orphans++; if (row.blob) out.bytes += row.blob.size; c.delete(); }
      c.continue();
    };
  });
  await finished(tx);
  return out;
}

/** How much of this device's storage the site's IndexedDB takes, as the browser counts it; null where it does not say. */
export async function indexedDbBytes(): Promise<number | null> {
  try {
    const est = (await navigator.storage?.estimate?.()) as (StorageEstimate & { usageDetails?: { indexedDB?: number } }) | undefined;
    const n = est?.usageDetails?.indexedDB;
    return typeof n === "number" && Number.isFinite(n) ? n : null;
  } catch { return null; }
}

/**
 * Make the database again from its own records (11 Dec 2026). Why: on the classroom laptop the repair above freed
 * 10.8 GB, and 7.5 GB stayed: 25 copies of recordings from 7 and 8 Dec that NO record points to any more. The
 * browser writes a File's bytes to its own folder before it writes the record, so an app closed or restarted in the
 * middle of a save (those nights had several) leaves the bytes behind for good; nothing a page can do reaches them,
 * except deleting the whole database, which takes its folder of copies with it.
 *
 * So: read every record (plain data, and how each file is found again), delete the database, make it again, and put
 * the records back. Only when nothing here still needs a kept COPY of a file (a copy cannot be carried across), and
 * the caller says no upload is running. When another window (an older page) holds the database open, the
 * deletion cannot be taken back: it happens when that window lets go, and the records are put back THEN, each one
 * only where nothing newer was saved meanwhile (2 Jan 2027: until then they were lost). Only for the window that
 * runs the uploads (index.ts). Until it ends every other call of this file waits, so nothing is written into the database being deleted.
 */
export async function rebuildLarkStore(waitMs = 8000): Promise<{ done: boolean; why?: string; jobs: number; files: number }> {
  const none = { done: false, jobs: 0, files: 0 };
  if (typeof indexedDB === "undefined") return { ...none, why: "no IndexedDB" };
  if (rebuilding) return { ...none, why: "already under way" };
  const db = await open();
  const tx = db.transaction([JOBS, FILES]);
  const jobs = ((await wrap(tx.objectStore(JOBS).getAll())) as LarkJobRecord[]).map((r) => plainData(r));
  const rows = (await wrap(tx.objectStore(FILES).getAll())) as FileRow[];
  if (rows.some((r) => r.blob)) return { ...none, why: "an unfinished upload still needs its kept copies" };
  const putBack = async () => {
    const fresh = await openNow();
    try {
      const w = fresh.transaction([JOBS, FILES], "readwrite");
      const keep = async (store: string, key: IDBValidKey, row: unknown) => {
        const s = w.objectStore(store);
        if ((await wrap(s.getKey(key))) === undefined) s.put(row);
      };
      for (const j of jobs) await keep(JOBS, j.id, j);
      for (const r of rows) await keep(FILES, [r.jobId, r.key], r);
      await finished(w);
    } finally { fresh.close(); }
  };
  const run = (async () => {
    db.close();
    opened = null;
    let late = false;
    const gone = new Promise<void>((resolve, reject) => {
      const req = indexedDB.deleteDatabase(DB_NAME);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error ?? new Error("the database could not be deleted"));
    });
    const back = gone.then(putBack);
    back.catch((e) => { if (late) console.warn("lark import: the saved uploads could not be put back", e); });
    await Promise.race([
      back,
      new Promise<void>((_, reject) => setTimeout(() => { late = true; reject(new Error("another window has the Lark uploads open")); }, waitMs)),
    ]);
  })();
  rebuilding = run;
  try { await run; return { done: true, jobs: jobs.length, files: rows.length }; }
  catch (e) { return { ...none, why: String((e as { message?: string } | null)?.message ?? e) }; }
  finally { rebuilding = null; }
}
