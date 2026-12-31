import { supabase } from "@/integrations/supabase/client";
import { makeFileStore, type StorageLike } from "./fileStore";
import { uploadMeter } from "./uploadMeter";
import { makeWorkerPicker, PROBE_BYTES, type WorkerPicker } from "./fileHost";

/**
 * The buckets whose files live in Cloudflare R2. Add a bucket here only
 * after its files are copied (scripts/copy-bucket-to-r2.mjs); remove it to
 * move back. Files not copied yet are still read from Supabase.
 *   homework   18 Nov 2026 (access rule checked against the live policies:
 *              1,313 reads and 1,248 uploads by real accounts, no difference)
 *   student-work  18 Nov 2026 (2,541 reads and 286 uploads, uploader rules
 *              included, no difference; the OCR functions read and move
 *              files through supabase/functions/_lib/file-store.ts)
 *   course-media  22 Nov 2026: the course books' videos and audio, uploaded
 *              straight to R2 (scripts/upload-course-media.mjs); Supabase never
 *              had them, and a slide falls back to the Google Drive copy.
 *   class-recorder-audio  27 Nov 2026: lesson audio (the recorder, the phone
 *              mic, the lesson monitor). Needs 20261127090000 live (it is):
 *              the recorder's SQL looks for a chunk in file_objects as well as
 *              storage.objects. Supabase had no recorder audio left to copy.
 *   class-highlights  30 Nov 2026: teachers' lesson clips (no clips existed yet,
 *              so nothing to copy). The reception TV reads them through
 *              reception-feed, which asks the Worker for 12-hour links.
 *   class-recordings  1 Dec 2026: only for what goes through `files`, which is
 *              a phone recording over Whisper's 25 MB cap (Record & transcripts,
 *              src/lib/phoneRecording.ts; the lesson monitor reads it). Smaller
 *              uploads and transcribe-lesson-audio still use Supabase Storage
 *              directly, so nothing stored there moves.
 */
// Paused for a few hours on 18 Nov 2026: uploads failed with "No bucket
// called ..." until migration 20261118110000; re-enabled after it, with 121
// real upload records by 10 accounts checked (all recorded, then undone).
export const R2_BUCKETS: ReadonlySet<string> = new Set<string>(["homework", "student-work", "course-media", "class-recorder-audio", "class-highlights", "class-recordings", "lark-raw"]);

const DEFAULT_WORKER = "https://hec-files.vintizfjes.workers.dev";
const SET_WORKER = import.meta.env.VITE_HEC_FILES_URL as string | undefined;

const MAX_RANDOM_BYTES = 65_536;

/**
 * Random bytes for the upload probe, built from slices of at most 65,536 bytes each (crypto.getRandomValues throws
 * QuotaExceededError in browsers when asked for more than 64 KB in one call).
 */
export function makeProbeBody(
  bytes = PROBE_BYTES,
  fill: (a: Uint8Array) => Uint8Array = (a) => crypto.getRandomValues(a),
): Blob {
  const parts: BlobPart[] = [];
  for (let left = bytes; left > 0; ) {
    const n = Math.min(left, MAX_RANDOM_BYTES);
    parts.push(fill(new Uint8Array(n)) as BlobPart);
    left -= n;
  }
  return new Blob(parts);
}

/**
 * How long the Worker at `base` takes to take a small test upload (fileHost.ts), or null when what answers there is
 * not the Worker (or nothing does in 8 s). By POST: the site's service worker only looks at GETs.
 */
async function timeWorker(base: string): Promise<number | null> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 8_000);
  try {
    const body = makeProbeBody();
    const began = performance.now();
    const r = await fetch(`${base}/healthz`, { method: "POST", body, signal: ctl.signal, cache: "no-store", headers: { "Content-Type": "application/octet-stream" } });
    if (!r.ok) return null;
    const j = await r.json().catch(() => null);
    return j?.ok === true ? performance.now() - began : null;
  } finally {
    clearTimeout(timer);
  }
}

// On the school site the page uses the file service's own address unless one of its other two is clearly quicker
// from where it is (fileHost.ts: 15 to 60 times apart on the school laptop's connection, 5 Dec 2026). A build with
// VITE_HEC_FILES_URL keeps that address.
const WORKER: string | WorkerPicker = SET_WORKER ?? makeWorkerPicker({
  origin: typeof location !== "undefined" ? location.origin : "",
  hostname: typeof location !== "undefined" ? location.hostname : "",
  direct: DEFAULT_WORKER,
  probe: timeWorker,
  onPick: (base, ms) => console.info("[files] using", base, ms),
});

export const files = makeFileStore({
  supabase: supabase as unknown as StorageLike,
  workerUrl: WORKER,
  r2Buckets: R2_BUCKETS,
  onSent: (n, how) => uploadMeter.sent(n, how),
  onMoved: (n) => uploadMeter.moved(n),
  onWorkerFailure: typeof WORKER === "function" && "reportFailure" in WORKER ? (u) => WORKER.reportFailure(u) : undefined,
});
