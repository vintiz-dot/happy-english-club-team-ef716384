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
 *   - rclone could not start.
 * Pure: no browser, no network (scripts/pgtest/lark-rclone.test.mjs runs it with stand-ins).
 */
import type { PartsOptions } from "../fileStore";

export interface RcloneKeys {
  endpoint: string; bucket: string; key: string;
  accessKeyId: string; secretAccessKey: string; sessionToken: string;
}

export interface RcloneBridge {
  upload(req: { id: string; relativePath: string; transmitter: number; bytes: number; keys: RcloneKeys }): Promise<{ ok: boolean; error?: string }>;
  stop(id: string): void;
  onProgress(cb: (p: { id: string; bytes: number; total: number; speed: number }) => void): () => void;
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
}

const NOT_SET_UP = /direct upload not set up/i;
/** rclone never began on this file: the page's own upload sends it, nothing is lost. */
const NOT_STARTED = /not plugged in|rclone did not start|no upload keys|not an r2 address|not the app's window/i;

export function makeRcloneUploader(opt: RcloneUploaderOptions) {
  let workerReady = true;
  const log = opt.log ?? (() => {});
  return async function uploadParts(path: string, file: Blob, o: PartsOptions, local: LocalFile | null): Promise<void> {
    if (!opt.bridge || !workerReady || !local) return opt.fallback(path, file, o);
    if (o.shouldStop?.()) throw new Error("paused");
    let keys: Awaited<ReturnType<RcloneUploaderOptions["keys"]>>;
    try { keys = await opt.keys(path, local.bytes); }
    catch (e) {
      if (NOT_SET_UP.test(String((e as Error)?.message ?? e))) { workerReady = false; log("rclone: the Worker is not set up for it; the page's own upload"); return opt.fallback(path, file, o); }
      throw e;
    }
    const of = Math.max(1, Math.ceil(local.bytes / opt.partBytes));
    if ("there" in keys) { o.onPart?.(1, 1); return; }

    let landed = 0;
    // (++landed outside the call: `o.onPart?.(++landed)` skips the ++ when there is no onPart, and never ends.)
    const upTo = (n: number) => { while (landed < Math.min(n, of)) { landed++; o.onPart?.(landed, of); } };
    const off = opt.bridge.onProgress((p) => { if (p.id === path) upTo(Math.floor(p.bytes / opt.partBytes)); });
    let stopped = false;
    const poll = setInterval(() => { if (!stopped && o.shouldStop?.()) { stopped = true; opt.bridge!.stop(path); } }, opt.pollMs ?? 1000);
    try {
      const r = await opt.bridge.upload({ id: path, relativePath: local.relativePath, transmitter: local.transmitter, bytes: local.bytes, keys });
      if (r.ok) { upTo(of); return; }
      const why = r.error || "rclone stopped";
      if (stopped || why === "paused") throw new Error("paused");
      if (NOT_STARTED.test(why)) { log(`rclone: ${why}; the page's own upload`); return opt.fallback(path, file, o); }
      throw new Error(why);
    } finally {
      clearInterval(poll);
      off();
    }
  };
}
