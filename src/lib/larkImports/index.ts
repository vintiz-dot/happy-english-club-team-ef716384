/**
 * Lark mic imports: the ONE queue of this tab, wired to the app (queue.ts is the logic; the test runs it with
 * stand-ins). Imported by the "Add Lark mics" panel (LarkImport.tsx), which adds imports and shows them, and by
 * LarkImportsBoot, which keeps the queue running on every page.
 *
 * The server calls are the ones the panel made before (2 Dec 2026), unchanged: recorder_lark_begin / _chunk /
 * _confirm / _finish, the one file store, and the encode Workers (larkWorker.ts).
 */
import { useSyncExternalStore } from "react";
import { supabase } from "@/integrations/supabase/client";
import { files as fileStore } from "@/lib/files";
import { setLarkImportBusy } from "@/lib/chunkReload";
import { sha256Hex } from "@/lib/recorder/hash";
import { chunkPlan, rememberDevice, sourceForServer, type DeviceMemory } from "@/lib/recorder/larkImport";
import { encodePlan, type EncodePlan } from "@/lib/recorder/larkEncode";
import { PAUSED_BY_TEACHER, larkConcurrency, runLarkPipeline } from "@/lib/recorder/larkPipeline";
import { FairGate, LARK_RAW_BUCKET, LARK_RAW_PART_BYTES, LARK_RAW_PARTS_AT_ONCE, rawLayout, runLarkRaw } from "@/lib/recorder/larkRaw";
import { LarkWorkerPool } from "@/lib/recorder/larkWorkerPool";
import { makeLarkQueue } from "./queue";
import { makeTabLock, type LockManagerLike } from "./tabLock";
import { makeRcloneUploader } from "./rclone";
import { desktop } from "@/lib/desktop";
import { indexedDbLarkKeeper, indexedDbLarkStore, memoryLarkKeeper, memoryLarkStore, indexedDbBytes, rebuildLarkStore, scrubLarkCopies } from "./store";
import { reopenAppFile } from "./appFiles";

export const LARK_BUCKET = "class-recorder-audio";

// Which device identity was which sticker number, in this browser (identities and numbers only, never a name).
export const LARK_MEMORY_KEY = "hec.lark.deviceTransmitters";
export const loadLarkMemory = (): DeviceMemory => { try { return JSON.parse(localStorage.getItem(LARK_MEMORY_KEY) || "{}") || {}; } catch { return {}; } };
const saveMemory = (m: DeviceMemory) => { try { localStorage.setItem(LARK_MEMORY_KEY, JSON.stringify(m)); } catch { /* private mode */ } };

async function rpc<T = any>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await (supabase as any).rpc(fn, args);
  if (error) throw new Error(String(error.message ?? error));
  return data as T;
}

/**
 * One queue per person per browser: a second tab shows the imports but does not run them. The page that holds the
 * lock keeps it when its queue starts again (tabLock.ts: asked twice, the browser would refuse the holder itself).
 */
const tryLock = makeTabLock(
  () => (typeof navigator !== "undefined" ? (navigator as Navigator & { locks?: LockManager }).locks as unknown as LockManagerLike | undefined : undefined),
  (userId) => `hec-lark-imports:${userId}`,
);

const idb = typeof indexedDB !== "undefined";

// One gate for the whole app: a transmitter that joins a running upload gets its own run on this same gate, so
// the line never carries more than LARK_RAW_PARTS_AT_ONCE parts at once.
const gate = new FairGate(LARK_RAW_PARTS_AT_ONCE);

// In the HEC Classroom app, rclone sends each file straight from the transmitter (owner, 7 Dec 2026); anywhere
// else, or when it cannot, the page's own parts as before.
const rcloneUpload = makeRcloneUploader({
  bridge: (() => { try { return desktop()?.rclone ?? null; } catch { return null; } })(),
  keys: (path, bytes) => fileStore.s3Keys(LARK_RAW_BUCKET, path, bytes),
  fallback: (path, file, po) => fileStore.uploadParts(LARK_RAW_BUCKET, path, file, "audio/wav", po),
  partBytes: LARK_RAW_PART_BYTES,
  log: (m) => {
    console.info(m);
    // Also in the HEC Classroom app's log: why a file did not go the fast way was nowhere to be read (31 Dec 2026).
    try { desktop()?.reportLark({ lesson: null, seenTags: [], lines: [m] }); } catch { /* older app */ }
  },
});

export const larkImports = makeLarkQueue({
  // 5 Dec 2026 (owner: "upload everything immediately to cloud ... then do the checks remotely"): each transmitter's
  // WAVs go up whole; the lesson monitor makes the mic track. Falls back to the parts below until the migration
  // 20261205170000 is pasted and the Worker is deployed.
  raw: {
    run: async (job, layouts, blobs, o) => {
      // Never switch an import that already has 4-minute parts on the server (SKY 1, 5 Dec 2026: the switch threw
      // away 14 parts and started 1.4 GB again): a transmitter begun the old way finishes the old way.
      const { data: begun, error } = await (supabase as any).from("class_recording_tracks")
        .select("track, import_state").eq("recording_id", job.recordingId);
      if (error) throw new Error(String(error.message ?? error));
      // A track the SERVER is making from files sent whole (lark_raw_uploads has the transmitter) is not "the old
      // way": its importer is the monitor's account, so the parts path would only hear "Someone else is adding
      // transmitter N" (Venus, 7 Dec 2026: two files went missing, the monitor stopped at 11 parts, and the laptop
      // could never send them again).
      const { data: sentWhole } = await (supabase as any).from("lark_raw_uploads")
        .select("transmitter").eq("recording_id", job.recordingId);
      const whole = new Set((sentWhole ?? []).map((r: { transmitter: number }) => `mic${r.transmitter}`));
      const oldWay = new Set((begun ?? []).filter((t: { import_state: string | null; track: string }) => t.import_state === "importing" && !whole.has(t.track)).map((t: { track: string }) => t.track));
      if (layouts.some((l) => oldWay.has(`mic${l.transmitter}`))) return "unavailable";
      const jobs = layouts.map((l) => {
        const lay = rawLayout(job.recordingId, l, encodePlan(l));
        return { transmitter: l.transmitter, layout: l, lay,
          // A file cut 15 min after the lesson (lessonCut.ts): only its first `bytes` go up.
          files: lay.files.map((f) => { const b = blobs.get(f.key); return { key: f.key, path: f.path, blob: b && b.size > f.bytes ? b.slice(0, f.bytes) : b! }; }).filter((f) => f.blob) };
      });
      // Where each file lies on its transmitter, for rclone in the app (none for a file kept in the browser).
      const byKey = new Map(job.files.map((f) => [f.key, f]));
      const local = new Map<string, { relativePath: string; transmitter: number; bytes: number }>();
      for (const j of jobs) for (const f of j.files) {
        const src = byKey.get(f.key);
        // rclone copies the whole file from the transmitter, so a cut file goes the page's own way (only its first bytes).
        if (src && src.relativePath.includes("/") && f.blob.size === src.bytes) local.set(f.path, { relativePath: src.relativePath, transmitter: src.transmitter, bytes: src.bytes });
      }
      const askedSoon = new Set<number>();
      return runLarkRaw(jobs, {
        begin: (tx) => {
          const j = jobs.find((x) => x.transmitter === tx)!;
          return rpc("lark_raw_begin", { p_recording: job.recordingId, p_transmitter: tx, p_duration_ms: j.layout.durationMs, p_source: sourceForServer(j.layout), p_layout: j.lay });
        },
        uploadParts: (path, file, po) => {
          const sent = rcloneUpload(path, file, po, local.get(path) ?? null);
          // With a transmitter's first file, the keys of its later ones, before the uploads fill the line.
          const j = jobs.find((x) => x.files.some((f) => f.path === path));
          if (j && !askedSoon.has(j.transmitter)) {
            askedSoon.add(j.transmitter);
            rcloneUpload.soon(j.files.filter((f) => f.path !== path && local.has(f.path)).map((f) => ({ path: f.path, bytes: local.get(f.path)!.bytes })));
          }
          return sent;
        },
        uploaded: (id) => rpc("lark_raw_uploaded", { p_id: id }),
        online: () => navigator.onLine,
      }, { ...o, gate, pausedByTeacher: PAUSED_BY_TEACHER });
    },
  },
  // What the server already holds whole: the transmitter's files (sent whole and landed) or its finished mic track.
  alreadyThere: async (job, transmitters) => {
    const want = new Set(transmitters);
    const there = new Set<number>();
    const tracks = await (supabase as any).from("class_recording_tracks")
      .select("track, import_state").eq("recording_id", job.recordingId);
    if (tracks.error) throw new Error(String(tracks.error.message ?? tracks.error));
    for (const t of tracks.data ?? []) {
      const m = /^mic(\d+)$/.exec(String(t.track));
      if (m && t.import_state === "complete") there.add(Number(m[1]));
    }
    // No such table before migration 20261205170000: then only the finished tracks count.
    const raw = await (supabase as any).from("lark_raw_uploads")
      .select("transmitter, state").eq("recording_id", job.recordingId);
    for (const r of raw.error ? [] : raw.data ?? []) {
      if (["uploaded", "processing", "done"].includes(String(r.state))) there.add(Number(r.transmitter));
    }
    return [...there].filter((tx) => want.has(tx));
  },
  store: idb ? indexedDbLarkStore() : memoryLarkStore(),
  keeper: idb ? indexedDbLarkKeeper(reopenAppFile) : memoryLarkKeeper(),
  runPipeline: runLarkPipeline,
  concurrency: (n) => larkConcurrency(typeof navigator !== "undefined" ? (navigator as any) : undefined, n),
  plan: (l) => ({ spans: chunkPlan(l.outFrames), plan: encodePlan(l) }),
  io: (job) => ({
    begin: (tx) => {
      const l = job.layouts.find((x) => x.transmitter === tx)!;
      return rpc("recorder_lark_begin", { p_recording: job.recordingId, p_transmitter: tx, p_duration_ms: l.durationMs, p_source: sourceForServer(l) });
    },
    register: (tx, span, made) => rpc("recorder_lark_chunk", {
      p_recording: job.recordingId, p_transmitter: tx, p_seq: span.seq, p_byte_size: made.bytes.length, p_sha256: made.sha256,
      p_t_start_ms: made.tStartMs, p_t_end_ms: made.tEndMs,
    }),
    upload: (path, bytes, sha) => fileStore.upload(LARK_BUCKET, path, new Blob([bytes as BlobPart], { type: "audio/flac" }), "audio/flac", sha),
    readBack: async (path) => new Uint8Array(await (await fileStore.download(LARK_BUCKET, path)).arrayBuffer()),
    confirm: (chunkId, sha) => rpc("recorder_lark_confirm", { p_chunk: chunkId, p_readback_sha256: sha }),
    finish: (tx) => rpc("recorder_lark_finish", { p_recording: job.recordingId, p_transmitter: tx }),
    sha256: (bytes) => sha256Hex(bytes),
    online: () => navigator.onLine,
  }),
  encoders: (size) => {
    const pool = new LarkWorkerPool(size, () => new Worker(new URL("../recorder/larkWorker.ts", import.meta.url), { type: "module" }));
    return {
      encode: (_tx, plan, span, files) => pool.encode({ plan: plan as EncodePlan, span, files }),
      terminate: () => pool.terminate(),
    };
  },
  pausedByTeacher: PAUSED_BY_TEACHER,
  onTransmitterDone: (job, tx) => {
    let mem = loadLarkMemory();
    for (const f of job.files) if (f.transmitter === tx) mem = rememberDevice(mem, f.device, tx);
    saveMemory(mem);
  },
  setBusy: setLarkImportBusy,
  tryLock,
});

/** The signed-in person's Lark imports (a re-render on every change). */
export function useLarkImports() {
  return useSyncExternalStore(larkImports.subscribe, larkImports.snapshot, larkImports.snapshot);
}

let scrubbed: Promise<void> | null = null;
const REBUILT_KEY = "hec-lark-store-rebuilt";
const MB = 1048576;
/**
 * Once per page load, by the tab that runs the imports: free the copies of Lark recordings that uploads before
 * 10 Dec 2026 left in this browser's storage (store.ts scrubLarkCopies), then, when no upload is unfinished, make
 * the database again so that copies no record points to go too (store.ts rebuildLarkStore): once on every device,
 * and after that at most once a day while the browser still counts more than 300 MB there. Says what it did in the
 * console and, through the Lark card's line, in the HEC Classroom app's log.
 */
export function freeOldLarkCopies(): Promise<void> {
  if (!idb) return Promise.resolve();
  const say = (line: string) => {
    console.info(line);
    try { desktop()?.reportLark({ lesson: null, seenTags: [], lines: [line] }); } catch { /* older app */ }
  };
  scrubbed ??= (async () => {
    const r = await scrubLarkCopies();
    if (r.records || r.orphans) say(`Lark mics: freed ${Math.round(r.bytes / MB)} MB of old copies kept on this computer (${r.copies} recordings in ${r.records} saved uploads, ${r.orphans} left-over files).`);
    // Never under an upload: it would write into the database while it is being made again.
    if (larkImports.snapshot().some((j) => j.phase !== "done")) return;
    // Only the window that runs the uploads: no other one may write meanwhile.
    if (!larkImports.holds()) return;
    let last = 0;
    try { last = Number(localStorage.getItem(REBUILT_KEY)) || 0; } catch { /* private mode */ }
    const before = await indexedDbBytes();
    if (last && !(before != null && before > 300 * MB && Date.now() - last > 86_400_000)) return;
    const made = await rebuildLarkStore();
    if (!made.done) { console.info(`lark import: the saved uploads were not made again (${made.why})`); return; }
    try { localStorage.setItem(REBUILT_KEY, String(Date.now())); } catch { /* private mode */ }
    // The browser's own count is the only measure a page has, and it lags behind the disk after this, so only the
    // count from before is said.
    say(`Lark mics: left-over copies no upload pointed to were cleared from this computer (${made.jobs} saved uploads kept${before != null ? `; the site's storage counted ${Math.round(before / MB)} MB before` : ""}).`);
  })().catch((e) => { console.warn("lark import: could not free the old copies", e); scrubbed = null; });
  return scrubbed;
}
