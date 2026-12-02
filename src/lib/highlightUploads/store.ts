/**
 * Class highlights: where a queued clip is kept on THIS device until the server has it.
 *
 * Why: a teacher films several clips in a row and the app uploads them in the background. A reload, a
 * crashed tab or a closed browser must not lose a clip that was recorded in the app (it exists nowhere else),
 * so each clip's record and its video are saved here as soon as it is added, and the queue (queue.ts)
 * picks them up again the next time the teacher is signed in.
 *
 * One rule: a clip's video is dropped from here only when the upload is done (or the clip is removed).
 * IndexedDB database `hec-highlight-uploads`. Where IndexedDB is not there (a private window, a very old
 * browser) every call throws and the queue carries on from memory, as the lesson recorder does.
 */
import type { ClipRecord } from "./queue";

export interface ClipStore {
  /** The saved records of one signed-in person, oldest first. */
  list(userId: string): Promise<ClipRecord[]>;
  /** The video kept for a clip, if any. */
  getBlob(id: string): Promise<Blob | undefined>;
  /** Save a record. `blob`: a Blob replaces the video kept, null removes it, undefined leaves it as it is. */
  put(record: ClipRecord, blob?: Blob | null): Promise<void>;
  /** Forget a clip: its record and its video. */
  delete(id: string): Promise<void>;
}

/** Same contract in memory (the tests, and the fallback when IndexedDB is unavailable). */
export function memoryClipStore(): ClipStore & { records: Map<string, ClipRecord>; blobs: Map<string, Blob> } {
  const records = new Map<string, ClipRecord>();
  const blobs = new Map<string, Blob>();
  return {
    records,
    blobs,
    async list(userId) {
      return [...records.values()].filter((r) => r.userId === userId).sort((a, b) => a.addedAt - b.addedAt).map((r) => structuredClone(r));
    },
    async getBlob(id) { return blobs.get(id); },
    async put(record, blob) {
      records.set(record.id, structuredClone(record));
      if (blob === null) blobs.delete(record.id);
      else if (blob) blobs.set(record.id, blob);
    },
    async delete(id) { records.delete(id); blobs.delete(id); },
  };
}

const DB_NAME = "hec-highlight-uploads";
const ITEMS = "items";
const BLOBS = "blobs";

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

export function indexedDbClipStore(): ClipStore {
  let opened: Promise<IDBDatabase> | null = null;
  const open = () => {
    if (!opened) {
      opened = new Promise<IDBDatabase>((resolve, reject) => {
        if (typeof indexedDB === "undefined") return reject(new Error("IndexedDB is not available"));
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(ITEMS)) db.createObjectStore(ITEMS, { keyPath: "id" }).createIndex("userId", "userId");
          if (!db.objectStoreNames.contains(BLOBS)) db.createObjectStore(BLOBS);
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error ?? new Error("IndexedDB could not open"));
      }).catch((e) => { opened = null; throw e; }); // try again next time
    }
    return opened;
  };
  return {
    async list(userId) {
      const db = await open();
      const rows = (await wrap(db.transaction(ITEMS).objectStore(ITEMS).index("userId").getAll(userId))) as ClipRecord[];
      return rows.sort((a, b) => a.addedAt - b.addedAt);
    },
    async getBlob(id) {
      const db = await open();
      const b = await wrap(db.transaction(BLOBS).objectStore(BLOBS).get(id));
      return b instanceof Blob ? b : undefined;
    },
    async put(record, blob) {
      const db = await open();
      const tx = db.transaction([ITEMS, BLOBS], "readwrite");
      tx.objectStore(ITEMS).put(record);
      if (blob === null) tx.objectStore(BLOBS).delete(record.id);
      else if (blob) tx.objectStore(BLOBS).put(blob, record.id);
      await finished(tx);
    },
    async delete(id) {
      const db = await open();
      const tx = db.transaction([ITEMS, BLOBS], "readwrite");
      tx.objectStore(ITEMS).delete(id);
      tx.objectStore(BLOBS).delete(id);
      await finished(tx);
    },
  };
}
