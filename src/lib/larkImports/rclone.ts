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
 * After the Worker refuses keys, or storage refuses them, the rest of this page's uploads skip rclone, so a broken
 * fast way costs one file's retries at most, never every file's.
 *
 * A request for keys that got NO answer (the line dropped, a time-out, a 5xx) says nothing about rclone. 30 and 31 Dec
 * 2026: the four first files filled the school's line, the next file's request for keys got no answer in 30 seconds,
 * and that one time-out sent every later file of every transmitter the slow way until the app was started again (77
 * minutes to 18 hours for one lesson). So now such a request is asked again (KEY_TRIES), only that file goes the slow
 * way if it never answers, and `soon` asks for a transmitter's later keys before the line is full.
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
  sleep?(ms: number): Promise<void>;
}

/** How often a request for keys that got no answer is made, and the waits between. */
export const KEY_TRIES = 5;
/** Keys last 12 hours; ones asked early and left (a pause overnight) are not used after 6. */
const EARLY_KEEP_MS = 6 * 3600_000;
const KEY_WAITS_MS = [1000, 2000, 5000, 10000];
/** Files rclone may fail on in a row, for reasons other than a refusal, before the page stops trying it. */
export const FAILS_IN_A_ROW = 3;

/** No answer, or a server's passing trouble: worth asking again. Anything else is an answer. */
const NO_ANSWER = /timed out|failed to fetch|networkerror|network error|load failed|connection|file service error \((?:429|5\d\d)/i;
/** Storage or Windows said no to rclone itself: the next file would hear the same. */
const REFUSED = /accessdenied|access denied|forbidden|invalidaccesskey|signaturedoesnotmatch|expiredtoken|unauthorized|status ?code: 40[13]|did not start/i;

const NOT_SET_UP = /direct upload not set up/i;
/** Errors the page's own upload would hit too: pass them on (the panel pauses and says them). */
const NOT_PLUGGED = /not plugged in/i;
const PASS_ON = /^paused$|sign in again/i;

export function makeRcloneUploader(opt: RcloneUploaderOptions) {
  type Keys = Awaited<ReturnType<RcloneUploaderOptions["keys"]>>;
  let workerReady = true;
  let failsInARow = 0;
  const early = new Map<string, { at: number; keys: Promise<Keys> }>();
  const sleep = opt.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const log = opt.log ?? (() => {});
  const off = (why: string) => { workerReady = false; log(`rclone: ${why}; the page's own upload from now on`); };
  async function askKeys(path: string, bytes: number, shouldStop?: () => boolean): Promise<Keys> {
    const asked = early.get(path);
    if (asked) {
      early.delete(path); // used once: a file sent again asks again
      if (Date.now() - asked.at < EARLY_KEEP_MS) try { return await asked.keys; } catch { /* asked too early, or no answer then: ask now */ }
    }
    for (let attempt = 0; ; attempt++) {
      try { return await opt.keys(path, bytes); }
      catch (e) {
        if (attempt + 1 >= KEY_TRIES || shouldStop?.() || !NO_ANSWER.test(String((e as Error)?.message ?? e))) throw e;
        await sleep(KEY_WAITS_MS[attempt] ?? 10000);
        if (shouldStop?.()) throw e;
      }
    }
  }
  /** Ask now for the keys of files that go up later (they last 12 hours), while the line is still free. */
  function soon(files: { path: string; bytes: number }[]) {
    if (!opt.bridge || !workerReady) return;
    for (const f of files) {
      if (early.has(f.path)) continue;
      const p = opt.keys(f.path, f.bytes);
      p.catch(() => {}); // asked again when the file's turn comes
      early.set(f.path, { at: Date.now(), keys: p });
    }
  }
  async function uploadParts(path: string, file: Blob, o: PartsOptions, local: LocalFile | null): Promise<void> {
    if (!opt.bridge || !workerReady || !local) return opt.fallback(path, file, o);
    if (o.shouldStop?.()) throw new Error("paused");
    let keys: Awaited<ReturnType<RcloneUploaderOptions["keys"]>>;
    try { keys = await askKeys(path, local.bytes, o.shouldStop); }
    catch (e) {
      const msg = String((e as Error)?.message ?? e);
      if (PASS_ON.test(msg) || o.shouldStop?.()) throw e;
      if (NO_ANSWER.test(msg)) log(`rclone: no keys for this file (${msg}); the page's own upload for this file`);
      else off(NOT_SET_UP.test(msg) ? "the Worker is not set up for it" : `no keys (${msg})`);
      return opt.fallback(path, file, o);
    }
    const of = Math.max(1, Math.ceil(local.bytes / opt.partBytes));
    if ("there" in keys) { o.onPart?.(1, 1); return; }

    let landed = 0;
    // (++landed outside the call: `o.onPart?.(++landed)` skips the ++ when there is no onPart, and never ends.)
    const upTo = (n: number) => { while (landed < Math.min(n, of)) { landed++; o.onPart?.(landed, of); } };
    const unsub = opt.bridge.onProgress((p) => { if (p.id === path) upTo(Math.floor(p.bytes / opt.partBytes)); });
    let stopped = false;
    const poll = setInterval(() => { if (!stopped && o.shouldStop?.()) { stopped = true; opt.bridge!.stop(path); } }, opt.pollMs ?? 1000);
    try {
      const r = await opt.bridge.upload({ id: path, relativePath: local.relativePath, transmitter: local.transmitter, bytes: local.bytes, keys });
      if (r.ok) { failsInARow = 0; upTo(of); return; }
      const why = r.error || "rclone stopped";
      if (stopped || why === "paused") throw new Error("paused");
      // Any other failure (keys refused, rclone gave up after its own retries): this file goes the page's own way
      // now, so a Lark upload is never worse than before rclone.
      // A file whose transmitter was unplugged says nothing about rclone: only that file goes the other way.
      if (NOT_PLUGGED.test(why)) log(`rclone: ${why}; the page's own upload for this file`);
      else if (REFUSED.test(why) || ++failsInARow >= FAILS_IN_A_ROW) off(why);
      else log(`rclone: ${why}; the page's own upload for this file`);
      return opt.fallback(path, file, o);
    } finally {
      clearInterval(poll);
      unsub();
    }
  }
  return Object.assign(uploadParts, { soon });
}
