/**
 * Class highlights: the ONE background queue of this tab, wired to the app (queue.ts is the logic; the tests
 * run it with stand-ins). Imported by the Class highlights page, which adds clips and shows the list, and by
 * HighlightUploadsBoot, which keeps it running on every page.
 *
 * `prepare` makes the clip ready for the reception TV (src/lib/video/shrinkForTv.ts, loaded only when a clip
 * is prepared). Where the browser cannot shrink it, or the shrink fails, the original is sent as it is and the
 * card says so: a clip is never lost to the shrink.
 */
import { useSyncExternalStore } from "react";
import { supabase } from "@/integrations/supabase/client";
import { files } from "@/lib/files";
import { shrinkForTv } from "@/lib/video/shrinkForTv";
import { videoExt } from "@/lib/receptionMedia";
import { timeoutSignal } from "@/lib/classroomOutboxLive";
import { makeTabLock, type LockManagerLike } from "@/lib/larkImports/tabLock";
import { makeHighlightQueue, MAX_CLIP_BYTES, type PreparedClip } from "./queue";
import { indexedDbClipStore, memoryClipStore, type ClipStore } from "./store";

export const HIGHLIGHT_BUCKET = "class-highlights";

const mb = (n: number) => (n / 1048576).toFixed(n >= 10485760 ? 0 : 1);

async function prepare(blob: Blob, name: string, onProgress: (f: number) => void): Promise<PreparedClip> {
  const file = blob instanceof File ? blob : new File([blob], name, { type: blob.type });
  const ext = videoExt(file) ?? "mp4";
  try {
    const r = await shrinkForTv(file, onProgress, { maxBytes: MAX_CLIP_BYTES });
    if (r.kind === "shrunk") {
      return { blob: r.file, ext: "mp4", note: { key: "note.shrunk", vars: { w: r.to.width, h: r.to.height, from: mb(r.from.bytes), to: mb(r.to.bytes) } } };
    }
    if (r.kind === "unsupported") {
      return { blob: file, ext, note: { key: "note.unsupported" } };
    }
    if (r.kind === "broken") {
      // the shrunk copy's picture stopped early twice: the original goes, never a copy that freezes
      return { blob: file, ext, note: { key: "note.shrinkBroken", vars: { at: Math.round(r.stopsAt) } } };
    }
    return { blob: file, ext, note: null };
  } catch (e) {
    console.warn("highlight shrink failed", e);
    return { blob: file, ext, note: { key: "note.shrinkFailed" } };
  }
}

/** One queue per person per browser: a second tab does not resume the clips the first one is already uploading. */
const tryLock = makeTabLock(
  () => (typeof navigator !== "undefined" ? (navigator as Navigator & { locks?: LockManager }).locks as unknown as LockManagerLike | undefined : undefined),
  (userId) => `hec-highlight-uploads:${userId}`,
);

/** The size of a file that is already stored, or null when it cannot be told. */
async function sizeAt(path: string): Promise<number | null> {
  const url = await files.signedUrl(HIGHLIGHT_BUCKET, path, 300);
  if (!url) return null;
  // One byte is asked for; "Content-Range: bytes 0-0/<size>" says how big the whole file is.
  const r = await fetch(url, { headers: { Range: "bytes=0-0" }, cache: "no-store", signal: timeoutSignal(15_000) });
  void r.body?.cancel().catch(() => undefined);
  const n = Number(/\/(\d+)$/.exec(r.headers.get("Content-Range") ?? "")?.[1]);
  return r.status === 206 && n > 0 ? n : null;
}

/** IndexedDB where there is one; otherwise the queue carries on from memory (a reload then loses what is not yet sent). */
function pickStore(): ClipStore {
  const idb = indexedDbClipStore();
  const mem = memoryClipStore();
  const unavailable = typeof indexedDB === "undefined";
  return unavailable ? mem : idb;
}

export const highlightQueue = makeHighlightQueue({
  store: pickStore(),
  prepare,
  upload: (path, blob, type) => files.upload(HIGHLIGHT_BUCKET, path, blob, type),
  removeFile: (path) => files.remove(HIGHLIGHT_BUCKET, [path]),
  insertRow: async (row) => {
    const { error } = await supabase.from("class_highlights" as any).insert(row as any);
    return error ? { code: (error as { code?: string }).code ?? null, message: error.message } : null;
  },
  deleteRow: async (id) => {
    const { error } = await supabase.from("class_highlights" as any).delete().eq("id", id);
    if (error) throw new Error(error.message);
  },
  tryLock,
  unlock: tryLock.release,
  sizeAt,
});

/** The signed-in person's clips on their way (a re-render on every change). */
export function useHighlightUploads() {
  return useSyncExternalStore(highlightQueue.subscribe, highlightQueue.snapshot, highlightQueue.snapshot);
}
