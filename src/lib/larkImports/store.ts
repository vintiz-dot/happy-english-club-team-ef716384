/**
 * Lark mic imports: what is kept on THIS device so a reload carries on (queue.ts says why).
 *
 * IndexedDB database `hec-lark-imports`:
 *   jobs   one record per import (which transmitters, which files by name and size, how far each got);
 *   files  per job and file, how to read it again:
 *            a FileSystemFileHandle where the file was chosen with Chrome's or Edge's file picker (nothing copied;
 *            after a reload the browser may want ONE tap to allow reading it again);
 *            else a copy of the file, only while the whole import is small (KEEP_COPIES_BELOW) and the device has
 *            room: a lesson's Lark files are usually far bigger, and copying them would fill the disk;
 *            else nothing: the panel then names the files to choose again.
 * The files are forgotten as soon as every transmitter is done. Where IndexedDB is not there (a private window) every
 * call fails and the queue carries on from memory: a reload then asks for the files again.
 */
import type { KeptAs, LarkFileKeeper, LarkJobRecord, LarkJobStore } from "./queue";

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

interface FileRow { jobId: string; key: string; handle?: Handle; blob?: Blob; bytes: number }

async function roomFor(bytes: number): Promise<boolean> {
  try {
    const est = await (navigator as Navigator & { storage?: StorageManager }).storage?.estimate?.();
    if (!est?.quota) return false;
    return est.quota - (est.usage ?? 0) > bytes * 1.5;
  } catch { return false; }
}

export function indexedDbLarkKeeper(): LarkFileKeeper {
  return {
    async keep(jobId, key, file, handle, totalBytes): Promise<KeptAs> {
      const db = await open();
      let row: FileRow | null = null;
      if (isHandle(handle)) row = { jobId, key, handle, bytes: file.size };
      else if (totalBytes <= KEEP_COPIES_BELOW && (await roomFor(totalBytes))) row = { jobId, key, blob: file, bytes: file.size };
      if (!row) return "none";
      const tx = db.transaction(FILES, "readwrite");
      tx.objectStore(FILES).put(row);
      await finished(tx);
      return row.handle ? "handle" : "blob";
    },
    async open(jobId, key) {
      const db = await open();
      const row = (await wrap(db.transaction(FILES).objectStore(FILES).get([jobId, key]))) as FileRow | undefined;
      if (!row) return null;
      if (row.blob) return row.blob;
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
