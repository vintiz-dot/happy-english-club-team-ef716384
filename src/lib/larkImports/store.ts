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
import { plainData, type KeptAs, type LarkFileKeeper, type LarkJobRecord, type LarkJobStore } from "./queue";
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

let opened: Promise<IDBDatabase> | null = null;
function open(): Promise<IDBDatabase> {
  if (!opened) {
    opened = new Promise<IDBDatabase>((resolve, reject) => {
      if (typeof indexedDB === "undefined") return reject(new Error("IndexedDB is not available"));
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(JOBS)) db.createObjectStore(JOBS, { keyPath: "id" }).createIndex("userId", "userId");
        if (!db.objectStoreNames.contains(FILES)) db.createObjectStore(FILES, { keyPath: ["jobId", "key"] }).createIndex("jobId", "jobId");
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error("IndexedDB could not open"));
    }).catch((e) => { opened = null; throw e; });
  }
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
 * never read them), which lets the browser delete the copies, and removes kept files whose import is gone. It does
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
  await new Promise<void>((resolve, reject) => {
    const req = jobs.openCursor();
    req.onerror = () => reject(req.error ?? new Error("IndexedDB cursor failed"));
    req.onsuccess = () => {
      const c = req.result;
      if (!c) return resolve();
      const rec = c.value as LarkJobRecord;
      ids.add(rec.id);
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
      if (!ids.has(row.jobId)) { out.orphans++; if (row.blob) out.bytes += row.blob.size; c.delete(); }
      c.continue();
    };
  });
  await finished(tx);
  return out;
}
