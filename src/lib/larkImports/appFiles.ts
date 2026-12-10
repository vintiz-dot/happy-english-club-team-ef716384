/**
 * A transmitter's recordings as ordinary Files, handed over by the HEC Classroom app with no folder dialog (owner,
 * 10 Dec 2026; classroom-laptop/lib/pageFiles.cjs says how and why).
 *
 * The page puts a hidden file input on itself, names the recordings it wants, and the app sets them on it. What
 * comes back is exactly what a file picker gives: Files read straight from the transmitter, nothing copied, so the
 * upload queue, rclone's fallback and the lesson cut work on them unchanged.
 *
 * `AppFileRef` is how the queue remembers such a file for a reload (store.ts keeps it instead of a handle): the
 * transmitter's own id and number and the file's place, size and time. Never a drive letter, which changes.
 */
import { desktop, desktopLark, type DesktopDrive, type DesktopLarkBridge } from "@/lib/desktop";
import { WAV_HEAD_BYTES, parseTrailingChunks, parseWavHeader, type WavInfo } from "@/lib/recorder/larkImport";

/** A recording's header, read from its first bytes (and the chunks after the audio when the times are there). */
export async function headerOf(file: Blob): Promise<WavInfo> {
  const head = new Uint8Array(await file.slice(0, Math.min(file.size, WAV_HEAD_BYTES)).arrayBuffer());
  const info = parseWavHeader(head, file.size);
  if (info.afterDataOffset != null && !info.meta.timeReferenceSamples && !info.meta.ixml) {
    parseTrailingChunks(info, new Uint8Array(await file.slice(info.afterDataOffset, Math.min(file.size, info.afterDataOffset + (256 << 10))).arrayBuffer()));
  }
  return info;
}

export interface AppFileRef { hecApp: true; tagId: string; transmitter: number; rel: string; bytes: number; lastModified: number }
export const isAppFileRef = (h: unknown): h is AppFileRef =>
  !!h && (h as AppFileRef).hecApp === true && typeof (h as AppFileRef).rel === "string" && Number.isFinite((h as AppFileRef).bytes);

const MAX_AT_ONCE = 100;
const token = () => (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}-files`);

/**
 * These recordings of the drive at `root`, in the same order; null where the file that came back is not the one
 * asked for (another size: it changed on the transmitter). Throws with the app's words when it could not hand them over.
 */
export async function openDriveFiles(bridge: DesktopLarkBridge, root: string, files: { rel: string; name: string; bytes: number }[]): Promise<(File | null)[]> {
  const out: (File | null)[] = [];
  for (let i = 0; i < files.length; i += MAX_AT_ONCE) {
    const part = files.slice(i, i + MAX_AT_ONCE);
    const input = document.createElement("input");
    const t = token();
    input.type = "file";
    input.multiple = true;
    input.hidden = true;
    input.tabIndex = -1;
    input.setAttribute("aria-hidden", "true");
    input.setAttribute("data-hec-lark-files", t);
    document.body.appendChild(input);
    try {
      const r = await bridge.files(t, root, part.map((f) => f.rel));
      if (!r.ok) throw new Error(r.error || "The app could not open the recordings");
      const got = Array.from(input.files ?? []);
      if (got.length !== part.length) throw new Error(`The app opened ${got.length} of ${part.length} recordings on ${root}`);
      part.forEach((want, k) => out.push(got[k].name === want.name && got[k].size === want.bytes ? got[k] : null));
    } finally {
      input.remove();
    }
  }
  return out;
}

/** The drives the app sees now (its last look, at most a few seconds old). */
export function currentDrives(timeoutMs = 4000): Promise<DesktopDrive[]> {
  const app = desktop();
  if (!app) return Promise.resolve([]);
  return new Promise((resolve) => {
    let done = false;
    let off: (() => void) | null = null;
    const end = (d: DesktopDrive[]) => { if (done) return; done = true; try { off?.(); } catch { /* older app */ } resolve(d); };
    const timer = setTimeout(() => end([]), timeoutMs);
    try { off = app.onDrives((d) => { clearTimeout(timer); end(d); }); } catch { clearTimeout(timer); end([]); }
    if (done) { try { off?.(); } catch { /* older app */ } }
  });
}

/**
 * The file a saved upload names, found again after a reload: on the transmitter with that id (or, failing that,
 * that number), wherever it is plugged in now. Null when it is not plugged in or the file is no longer the same.
 */
export async function reopenAppFile(ref: AppFileRef): Promise<File | null> {
  const bridge = desktopLark();
  if (!bridge) return null;
  const drives = (await currentDrives()).filter((d) => d.tag && d.wavs > 0);
  const drive = drives.find((d) => d.tag!.id === ref.tagId) ?? drives.find((d) => d.tag!.transmitter === ref.transmitter);
  if (!drive) return null;
  try {
    const name = ref.rel.split("/").pop() ?? ref.rel;
    const [f] = await openDriveFiles(bridge, drive.root, [{ rel: ref.rel, name, bytes: ref.bytes }]);
    return f ?? null;
  } catch { return null; }
}
