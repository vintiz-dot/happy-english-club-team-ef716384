/**
 * One way for the app to keep files, whether a bucket lives in Supabase
 * Storage or in Cloudflare R2 (the hec-files Worker, hec-files/worker).
 *
 * Which buckets are in R2 is ONE list, `R2_BUCKETS` in `src/lib/files.ts`.
 * A bucket moves by adding it there once its files are copied; it moves
 * back by taking it out. Who may do what is decided by the database either
 * way (the storage policies; for R2 through public.file_access_can).
 *
 * While a bucket's files are being copied, a read of a file that has no R2
 * copy yet falls back to Supabase, so nothing goes missing mid-move.
 *
 * Pure: the Supabase client, the Worker URL and fetch are passed in, so
 * `scripts/pgtest/file-store-client.test.mjs` runs it without a browser.
 */

export interface StorageLike {
  storage: {
    from(bucket: string): {
      upload(path: string, body: Blob, opts?: Record<string, unknown>): PromiseLike<{ data: unknown; error: { message: string } | null }>;
      createSignedUrls(paths: string[], seconds: number): PromiseLike<{ data: { path: string | null; signedUrl: string; error?: string | null }[] | null; error: { message: string } | null }>;
      download(path: string): PromiseLike<{ data: Blob | null; error: { message: string } | null }>;
      remove(paths: string[]): PromiseLike<{ data: unknown; error: { message: string } | null }>;
    };
  };
  auth: { getSession(): PromiseLike<{ data: { session: { access_token: string } | null } }> };
}

export interface FileStoreOptions {
  supabase: StorageLike;
  workerUrl: string;
  r2Buckets: ReadonlySet<string>;
  fetch?: typeof fetch;
  /** How long a request may take before it is given up (and retried by the caller). Tests make these short. */
  timeouts?: Partial<Timeouts>;
  /** Told the size of every upload (or part) that landed: the upload speed shown to the teacher (uploadMeter.ts). */
  onSent?(bytes: number): void;
}

/**
 * 5 Dec 2026: no request to the file service waited for ever any more. On 5 Dec four of the five upload lanes of a
 * Lark import hung from 18:21 to 20:21 (the PUTs never answered, nothing gave up), and the whole import went through
 * the one lane left. Now a request that has not finished in time is cut and fails with "File service error (timed
 * out)", which the recorder and the Lark import already retry.
 */
export interface Timeouts {
  signMs: number;
  /**
   * An upload of this many bytes: two minutes, plus the time at a very slow 4 kB/s (a 3.5 MB Lark part: about 17
   * minutes; a 0.5 MB recorder piece: about 4). Generous on purpose: on 5 Dec five parts sharing the line took 12-13
   * minutes each and were still moving; only a request that has stopped should be cut.
   */
  uploadMs(bytes: number): number;
  downloadMs: number;
}
export const DEFAULT_TIMEOUTS: Timeouts = {
  signMs: 30_000,
  uploadMs: (bytes) => 120_000 + Math.ceil(bytes / 4),
  downloadMs: 180_000,
};

const READ_BATCH = 200; // the Worker's limit per request

/** Where a multipart upload has got to: kept on the device so a reload carries on with the same upload. */
export interface MultipartState { uploadId: string; parts: Record<number, string> }

export interface PartsOptions {
  /** Where an earlier try got to (a reload), or null. */
  saved?: MultipartState | null;
  /** Called after each part lands (to keep `saved` on the device). */
  onSaved?(s: MultipartState): void;
  /** Called with the part number as each part lands (or was already up). */
  onPart?(n: number, of: number): void;
  /** Taken before each part is sent and given back after: how many parts go at once, across every file. */
  gate?: { acquire(): Promise<void>; release(): void };
  /** Checked before each part; true stops with "paused". */
  shouldStop?(): boolean;
  /** Tries per part (default 8), waiting 2, 4, 8 ... 30 s between them. */
  tries?: number;
  sleep?(ms: number): Promise<void>;
}

export const PAUSED_PARTS = "paused";

export function makeFileStore({ supabase, workerUrl, r2Buckets, fetch: rawFetch = fetch, timeouts, onSent }: FileStoreOptions) {
  const sent = (n: number) => { try { onSent?.(n); } catch { /* a display */ } };
  const inR2 = (bucket: string) => r2Buckets.has(bucket);
  const t: Timeouts = { ...DEFAULT_TIMEOUTS, ...timeouts };

  /** fetch, cut after `ms`. The body of the answer is read inside the same time limit by the caller's `read`. */
  async function f<T>(url: string, init: RequestInit, ms: number, read: (r: Response) => Promise<T>): Promise<T> {
    const ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        ctl?.abort();
        reject(new Error(`File service error (timed out after ${Math.round(ms / 1000)} s)`));
      }, ms);
    });
    try {
      return await Promise.race([rawFetch(url, { ...init, signal: ctl?.signal }).then(read), late]);
    } finally {
      if (timer !== undefined) clearTimeout(timer);
    }
  }

  async function sign(body: Record<string, unknown>): Promise<any> {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) throw new Error("Please sign in again.");
    const { r, j } = await f(`${workerUrl}/v1/sign`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    }, t.signMs, async (r) => ({ r, j: await r.json().catch(() => ({})) }));
    if (!r.ok) throw new Error(j?.error || `File service error (${r.status})`);
    return j;
  }

  async function supabaseUrls(bucket: string, paths: string[], seconds: number): Promise<Record<string, string>> {
    if (paths.length === 0) return {};
    const { data, error } = await supabase.storage.from(bucket).createSignedUrls(paths, seconds);
    if (error) throw new Error(error.message);
    const out: Record<string, string> = {};
    for (const d of data ?? []) if (d.path && d.signedUrl && !d.error) out[d.path] = d.signedUrl;
    return out;
  }

  /** Links for the paths the caller may read; paths they may not are left out. */
  async function signedUrls(bucket: string, paths: string[], seconds = 3600): Promise<Record<string, string>> {
    const wanted = [...new Set(paths.filter(Boolean))];
    if (!inR2(bucket)) return supabaseUrls(bucket, wanted, seconds);
    const out: Record<string, string> = {};
    for (let i = 0; i < wanted.length; i += READ_BATCH) {
      const { urls } = await sign({ op: "read", bucket, paths: wanted.slice(i, i + READ_BATCH) });
      Object.assign(out, urls);
    }
    // Not in R2 yet (still being copied): Supabase may still have it.
    const missing = wanted.filter((p) => !out[p]);
    if (missing.length) Object.assign(out, await supabaseUrls(bucket, missing, seconds).catch(() => ({})));
    return out;
  }

  async function signedUrl(bucket: string, path: string, seconds = 3600): Promise<string | null> {
    return (await signedUrls(bucket, [path], seconds))[path] ?? null;
  }

  /**
   * Store a new file. Never overwrites; the path must be new.
   *
   * `sha256` (hex, optional; 5 Dec 2026): R2 is asked to check the bytes it receives against it and refuses the
   * upload when they differ. The answer is `verifiedSha256`: the checksum the store says it now holds, or null when
   * nobody checked (a Supabase bucket, or a Worker from before 5 Dec). Only a non-null answer equal to the caller's
   * own lets it skip reading the file back.
   */
  async function upload(bucket: string, path: string, file: Blob, contentType?: string, sha256?: string): Promise<{ verifiedSha256: string | null }> {
    const type = contentType || file.type || "application/octet-stream";
    if (!inR2(bucket)) {
      const { error } = await supabase.storage.from(bucket).upload(path, file, { contentType: type, upsert: false });
      if (error) throw new Error(error.message);
      sent(file.size);
      return { verifiedSha256: null };
    }
    const { url } = await sign({ op: "write", bucket, path, size: file.size, type });
    let to = url;
    if (sha256 && /^[0-9a-f]{64}$/i.test(sha256)) {
      const u = new URL(url);
      u.searchParams.set("sha256", sha256.toLowerCase());
      to = u.toString();
    }
    const { r, j } = await f(to, { method: "PUT", body: file, headers: { "Content-Type": type } }, t.uploadMs(file.size),
      async (r) => ({ r, j: await r.json().catch(() => null) }));
    if (!r.ok) throw new Error(j?.error || `Upload failed (${r.status})`);
    sent(file.size);
    const held = typeof j?.sha256 === "string" && /^[0-9a-f]{64}$/.test(j.sha256) ? j.sha256 : null;
    return { verifiedSha256: held };
  }

  /**
   * A big file (the Lark transmitters' WAVs, 5 Dec 2026) in parts through the Worker's multipart upload. Each part
   * has its own time limit and tries; a reload carries on with `saved`. Resolves when the file is whole in R2 (the
   * Worker checks the joined size), or when it was already there.
   */
  async function uploadParts(bucket: string, path: string, file: Blob, contentType: string, o: PartsOptions = {}): Promise<void> {
    const sleep = o.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
    const tries = Math.max(1, o.tries ?? 8);
    const already = (e: unknown) => /already there/i.test(String((e as Error)?.message ?? e));
    let start: { uploadId: string; partBytes: number; url: string } | null = null;
    let state: MultipartState | null = null;
    if (o.saved?.uploadId) {
      try {
        start = await sign({ op: "mpu-resume", bucket, path, uploadId: o.saved.uploadId });
        state = { uploadId: o.saved.uploadId, parts: { ...o.saved.parts } };
      } catch (e) {
        if (already(e)) { o.onPart?.(1, 1); return; }
        start = null; // the upload is gone (or not ours): a new one
      }
    }
    if (!start) {
      try { start = await sign({ op: "mpu-create", bucket, path, size: file.size, type: contentType }); }
      catch (e) { if (already(e)) { o.onPart?.(1, 1); return; } throw e; }
      state = { uploadId: start!.uploadId, parts: {} };
      o.onSaved?.(state);
    }
    const { url, partBytes } = start!;
    const count = Math.max(1, Math.ceil(file.size / partBytes));
    const st = state!;
    const todo: number[] = [];
    for (let n = 1; n <= count; n++) { if (st.parts[n]) o.onPart?.(n, count); else todo.push(n); }

    const sendPart = async (n: number) => {
      const body = file.slice((n - 1) * partBytes, Math.min(file.size, n * partBytes));
      for (let attempt = 0; ; attempt++) {
        if (o.shouldStop?.()) throw new Error(PAUSED_PARTS);
        await o.gate?.acquire();
        try {
          if (o.shouldStop?.()) throw new Error(PAUSED_PARTS);
          const { r, j } = await f(`${url}&part=${n}`, { method: "PUT", body, headers: { "Content-Type": contentType } },
            t.uploadMs(body.size), async (r) => ({ r, j: await r.json().catch(() => null) }));
          if (!r.ok || typeof j?.etag !== "string") throw new Error(j?.error || `Upload failed (${r.status})`);
          st.parts[n] = j.etag;
          sent(body.size);
          o.onSaved?.(st);
          o.onPart?.(n, count);
          return;
        } catch (e) {
          if ((e as Error)?.message === PAUSED_PARTS || attempt + 1 >= tries) throw e;
        } finally {
          o.gate?.release();
        }
        await sleep(Math.round(Math.min(30000, 2000 * 2 ** attempt) * (0.75 + 0.5 * Math.random())));
      }
    };
    // Every part is started; the gate decides how many go at once. The first failure that runs out of tries stops
    // the rest (they finish the part in hand, start no other).
    let failed: unknown = null;
    await Promise.all(todo.map((n) => sendPart(n).catch((e) => { failed ??= e; })));
    if (failed) throw failed;

    const parts = Object.entries(st.parts).map(([n, etag]) => ({ partNumber: Number(n), etag })).sort((a, b) => a.partNumber - b.partNumber);
    for (let attempt = 0; ; attempt++) {
      try {
        const { r, j } = await f(`${url}&complete=1`, { method: "POST", body: JSON.stringify({ parts }), headers: { "Content-Type": "application/json" } },
          t.signMs * 4, async (r) => ({ r, j: await r.json().catch(() => null) }));
        if (!r.ok || !j?.stored) throw new Error(j?.error || `File service error (${r.status})`);
        return;
      } catch (e) {
        if (attempt + 1 >= tries) throw e;
        await sleep(Math.round(Math.min(30000, 2000 * 2 ** attempt)));
      }
    }
  }

  async function download(bucket: string, path: string): Promise<Blob> {
    if (inR2(bucket)) {
      const url = await signedUrl(bucket, path, 300);
      if (!url) throw new Error("File not found, or not yours to open.");
      return f(url, {}, t.downloadMs, async (r) => {
        if (!r.ok) throw new Error(`Could not open the file (${r.status})`);
        return r.blob();
      });
    }
    const { data, error } = await supabase.storage.from(bucket).download(path);
    if (error || !data) throw new Error(error?.message ?? "File not found.");
    return data;
  }

  async function remove(bucket: string, paths: string[]): Promise<void> {
    if (!inR2(bucket)) {
      const { error } = await supabase.storage.from(bucket).remove(paths);
      if (error) throw new Error(error.message);
      return;
    }
    for (const path of paths) {
      try {
        await sign({ op: "delete", bucket, path });
      } catch (e) {
        // Still being copied: the file may only be in Supabase.
        const { error } = await supabase.storage.from(bucket).remove([path]);
        if (error) throw e;
      }
    }
  }

  return { inR2, signedUrls, signedUrl, upload, uploadParts, download, remove };
}

export type FileStore = ReturnType<typeof makeFileStore>;
