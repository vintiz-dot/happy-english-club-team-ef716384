/**
 * The file service, standing in the test page: it takes each recording the upload sends, reading EVERY byte of it
 * from the transmitter in 16 MB parts as the real sender does, and keeps what it saw: how many bytes, and a
 * fingerprint of the first and last megabyte, which the test's runner compares with the file on the drive.
 * Nothing leaves the computer.
 */
export interface Got { bytes: number; head: string; tail: string; parts: number; ms: number }
export const received = new Map<string, Got>();
/** Called whenever the stand-in server learns something, so the test page can keep it across a reload (a real server forgets nothing). */
export const hooks = { changed: () => {} };
const PART = 16 * 1024 * 1024;
const MB = 1024 * 1024;

async function sha(b: Blob): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", await b.arrayBuffer()));
  return [...d].map((x) => x.toString(16).padStart(2, "0")).join("");
}

interface Parts { onPart?(n: number, of: number): void; shouldStop?(): boolean; gate?: { acquire(): Promise<void>; release(): void } }

export const files = {
  s3Keys: async () => { throw new Error("direct upload not set up"); },
  uploadParts: async (_bucket: string, path: string, file: Blob, _type: string, o: Parts = {}) => {
    const t0 = performance.now();
    const of = Math.max(1, Math.ceil(file.size / PART));
    let bytes = 0;
    for (let n = 1; n <= of; n++) {
      if (o.shouldStop?.()) throw new Error("paused");
      await o.gate?.acquire();
      try { bytes += (await file.slice((n - 1) * PART, n * PART).arrayBuffer()).byteLength; }
      finally { o.gate?.release(); }
      o.onPart?.(n, of);
    }
    received.set(path, { bytes, head: await sha(file.slice(0, MB)), tail: await sha(file.slice(Math.max(0, file.size - MB))), parts: of, ms: Math.round(performance.now() - t0) });
    hooks.changed();
  },
  upload: async () => { throw new Error("the test page sends whole files only"); },
  download: async () => { throw new Error("the test page downloads nothing"); },
};
