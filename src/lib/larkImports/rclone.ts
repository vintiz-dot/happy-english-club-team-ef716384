/**
 * The Lark transmitters' files sent by rclone inside the HEC Classroom app (owner, 7 Dec 2026: "Use rclone inside
 * the app"), in place of the page's own 16 MB parts through the Worker. classroom-laptop/lib/rclone.cjs runs rclone;
 * this decides, per file, whether it goes that way, and turns rclone's progress into the parts the panel counts.
 *
 * Per file: the Worker gives keys that open only that object for 12 hours (op "s3-keys", which also adds the
 * file_objects row lark_raw_uploaded checks), the app finds the file on the transmitter and runs rclone, straight
 * from the drive (owner, 7 Dec: "the laptop has no space!"). The page's own upload is used instead when:
 *   - the app is from before this (no `rclone` in the bridge), or the Worker is not set up for it (501);
 *   - the file is not on a plugged-in transmitter (the two-channel kit's students' mic, kept in the browser);
 *   - the Worker could not give keys (SKY 1, 8 Dec 2026: Cloudflare refused them and the page PAUSED at 0 of 56
 *     parts instead of uploading; now any refusal sends the file the page's own way);
 *   - rclone could not start, or failed (after its own retries) on this file.
 * After the Worker refuses keys, or rclone fails on a file, the rest of this page's uploads skip rclone, so a broken
 * fast way costs one file's retries at most, never every file's.
 * Pure: no browser, no network (scripts/pgtest/lark-rclone.test.mjs runs it with stand-ins).
 */
import type { PartsOptions } from "../fileStore";

export interface RcloneKeys {
  endpoint: string; bucket: string; key: string;
  accessKeyId: string; secretAccessKey: string; sessionToken: string;
}

export interface RcloneBridge {
  upload(req: { id: string; relativePath: string; transmitter: number; bytes: number; keys: RcloneKeys; concurrency?: number }): Promise<{ ok: boolean; error?: string }>;
  stop(id: string): void;
  onProgress(cb: (p: { id: string; bytes: number; total: number; speed: number }) => void): () => void;
}

/** Per-file rclone part concurrency when `transmitters` upload together (1 -> 4, 2 -> 3, 3+ -> 2). */
export function rcloneConcurrency(transmitters: number): number {
  const n = Math.max(1, Math.floor(Number(transmitters) || 1));
  return n <= 1 ? 4 : n === 2 ? 3 : 2;
}

/** Where the file lies on its transmitter, as the page read it. */
export interface LocalFile { relativePath: string; transmitter: number; bytes: number }

export interface RcloneUploaderOptions {
  bridge: RcloneBridge | null;
  /** The Worker's op "s3-keys" for this path. */
  keys(path: string, bytes: number): Promise<RcloneKeys | { there: true; size?: number }>;
  /** The page's own upload of this file. */
  fallback(path: string, file: Blob, o: PartsOptions): Promise<void>;
  partBytes: number;
  /** How often shouldStop is looked at while rclone runs. */
  pollMs?: number;
  log?(msg: string): void;
  onMoved?(bytes: number): void;
  onSent?(bytes: number, how: { ms: number; proto: string | null; colo: string | null; live?: boolean }): void;
  now?(): number;
}

const NOT_SET_UP = /direct upload not set up/i;
/** Errors the page's own upload would hit too: pass them on (the panel pauses and says them). */
const NOT_PLUGGED = /not plugged in/i;
const PASS_ON = /^paused$|sign in again/i;

export function makeRcloneUploader(opt: RcloneUploaderOptions) {
  let workerReady = true;
  const log = opt.log ?? (() => {});
  const now = opt.now ?? (() => Date.now());
  const off = (why: string) => { workerReady = false; log(`rclone: ${why}; the page's own upload from now on`); };
  return async function uploadParts(path: string, file: Blob, o: PartsOptions, local: LocalFile | null, concurrency?: number): Promise<void> {
    if (!opt.bridge || !workerReady || !local) return opt.fallback(path, file, o);
    if (o.shouldStop?.()) throw new Error("paused");
    let keys: Awaited<ReturnType<RcloneUploaderOptions["keys"]>>;
    try { keys = await opt.keys(path, local.bytes); }
    catch (e) {
      const msg = String((e as Error)?.message ?? e);
      if (PASS_ON.test(msg) || o.shouldStop?.()) throw e;
      off(NOT_SET_UP.test(msg) ? "the Worker is not set up for it" : `no keys (${msg})`);
      return opt.fallback(path, file, o);
    }
    const of = Math.max(1, Math.ceil(local.bytes / opt.partBytes));
    if ("there" in keys) { o.onPart?.(1, 1); return; }

    let landed = 0;
    let movedBytes = 0;
    const startedAt = now();
    // (++landed outside the call: `o.onPart?.(++landed)` skips the ++ when there is no onPart, and never ends.)
    const upTo = (n: number) => { while (landed < Math.min(n, of)) { landed++; o.onPart?.(landed, of); } };
    const unsub = opt.bridge.onProgress((p) => {
      if (p.id !== path) return;
      upTo(Math.floor(p.bytes / opt.partBytes));
      const seen = Math.min(local.bytes, Math.max(0, Math.floor(Number(p.bytes) || 0)));
      const delta = seen - movedBytes;
      if (delta > 0) {
        movedBytes = seen;
        try { opt.onMoved?.(delta); } catch { /* meter never stops an upload */ }
      }
    });
    let stopped = false;
    const poll = setInterval(() => { if (!stopped && o.shouldStop?.()) { stopped = true; opt.bridge!.stop(path); } }, opt.pollMs ?? 1000);
    try {
      const r = await opt.bridge.upload({
        id: path, relativePath: local.relativePath, transmitter: local.transmitter, bytes: local.bytes, keys,
        ...(concurrency ? { concurrency } : {}),
      });
      if (r.ok) {
        const rem = local.bytes - movedBytes;
        if (rem > 0) {
          movedBytes = local.bytes;
          try { opt.onMoved?.(rem); } catch { /* meter never stops an upload */ }
        }
        try { opt.onSent?.(local.bytes, { ms: Math.max(0, now() - startedAt), proto: "rclone", colo: null, live: true }); } catch { /* meter never stops an upload */ }
        upTo(of);
        return;
      }
      const why = r.error || "rclone stopped";
      if (stopped || why === "paused") throw new Error("paused");
      // Any other failure (keys refused, rclone gave up after its own retries): this file goes the page's own way
      // now, so a Lark upload is never worse than before rclone.
      // A file whose transmitter was unplugged says nothing about rclone: only that file goes the other way.
      if (NOT_PLUGGED.test(why)) log(`rclone: ${why}; the page's own upload for this file`);
      else off(why);
      return opt.fallback(path, file, o);
    } finally {
      clearInterval(poll);
      unsub();
    }
  };
}
