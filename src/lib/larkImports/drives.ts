/**
 * Lark transmitters: the number file and the rules about one recording (owner, 5 Dec 2026; the plug-and-go upload
 * that first used them was removed 10 Dec 2026 for tick, Read, Upload: selectUpload.ts).
 *
 * Why a tag file: a LARK MAX 2 transmitter's WAV files carry no serial, no transmitter number and (with the clock
 * unset) no usable date. So each transmitter gets its own identity ONCE: a small file `HEC-LARK-MIC.json` at the top
 * of its drive, holding a random id and its sticker number. From then on, whatever port or drive letter it comes in
 * on, the HEC Classroom app reads that file (classroom-laptop/lib/drives.cjs, the same format) and knows which mic
 * it is. The page itself no longer opens drives: the app lists them and hands over their recordings
 * (src/lib/desktop.ts `lark`), so there is no folder dialog and no remembered folder.
 *
 * Here: the tag's format, the file that holds no sound, how a recording is recognised on the server (fileSig,
 * clearSig, sourceSigs), and which lesson a recording belongs to by when it was made. Pure and tested
 * (scripts/pgtest/lark-drives.test.mjs). Nothing here talks to the server.
 */

export const LARK_TAG_FILE = "HEC-LARK-MIC.json";
const TAG_KIND = "hec-lark-transmitter";

export const MAX_TRANSMITTER = 8;
export interface LarkTag { id: string; transmitter: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 }

/** The tag file's text. */
export function makeTag(transmitter: number, id: string, now = Date.now()): string {
  if (!(Number.isInteger(transmitter) && transmitter >= 1 && transmitter <= MAX_TRANSMITTER)) throw new Error(`A transmitter number is 1 to ${MAX_TRANSMITTER}`);
  return JSON.stringify({ kind: TAG_KIND, v: 1, id, transmitter, tagged_at: new Date(now).toISOString(),
    note: "Written by the HEC app so it knows which Lark mic this is. Leave it here; deleting it only means choosing the number again." }, null, 2);
}

/** A tag file's text read back; null when it is not ours or not whole. */
export function parseTag(text: string): LarkTag | null {
  try {
    const j = JSON.parse(text);
    if (j?.kind !== TAG_KIND || typeof j.id !== "string" || !j.id) return null;
    const n = Number(j.transmitter);
    return n >= 1 && n <= MAX_TRANSMITTER && Number.isInteger(n) ? { id: j.id, transmitter: n as LarkTag["transmitter"] } : null;
  } catch { return null; }
}

// ---- a file the transmitter began and never wrote ----

/**
 * 10 Dec 2026, transmitter 3: one file, `20261210_1736_0066_32Float_5T79.wav`, was too small to hold even a WAV header
 * (the transmitter was switched off as it opened the file). The panel read that as a problem with the TRANSMITTER, so
 * none of its recordings were sent, for Venus or for Jupiter, and nothing the teacher could press would change it.
 *
 * Such a file holds no recording: under NO_SOUND_BYTES there is room for at most 20 ms of a Lark's sound (48 kHz,
 * 32-bit float, 192 KB a second), and it is either no WAV at all or a WAV with no audio in it. It is left out, and the
 * transmitter's real recordings go. A bigger file that cannot be read still refuses the transmitter: that one may be
 * a real recording, and the teacher has to know.
 */
export const NO_SOUND_BYTES = 4096;
export function holdsNoSound(bytes: number, code: string | null | undefined): boolean {
  return Number.isFinite(bytes) && bytes < NO_SOUND_BYTES && (code === "not_wav" || code === "truncated");
}

// ---- recognising a recording on the server (the app deletes from a transmitter only what a checked track lists) ----

/**
 * A file as the server's `source` lists it, strict enough to delete by: name, size AND last-modified time. (Name and
 * size alone can repeat: with the transmitter's clock unset, two lessons' full-length split parts may share both.)
 */
export const clearSig = (f: { name: string; bytes: number; lastModified: number | string | null | undefined }) => {
  const t = f.lastModified == null ? "" : typeof f.lastModified === "number" ? new Date(f.lastModified).toISOString() : f.lastModified;
  return `${f.name}|${f.bytes}|${t}`;
};

/** The clearSigs a complete track's `source` lists (sourceForServer's `files`); a file without its time is left out. */
export function sourceSigs(source: unknown): string[] {
  const files = (source as { files?: unknown } | null)?.files;
  if (!Array.isArray(files)) return [];
  return files.flatMap((f) => (f && typeof f.name === "string" && Number.isFinite(f.bytes) && typeof f.last_modified === "string"
    ? [clearSig({ name: f.name, bytes: Number(f.bytes), lastModified: f.last_modified })] : []));
}

/** `name|bytes` of a file: how a file already sent to another lesson is recognised. */
export const fileSig = (f: { name: string; bytes: number }) => `${f.name}|${f.bytes}`;

// ---- which lesson a file belongs to, by when it was recorded (owner, 7 Dec 2026) ----
//
// Venus and Mars, 7 Dec 2026: the transmitters recorded BOTH lessons in one go (17:46-19:04 and 19:56-21:06), and
// every file went to one lesson. A file now goes only to the lesson it was recorded in: its middle (from the time
// the file was last written, which is when the transmitter closed it, minus its length) must fall inside the
// lesson's time, give or take LESSON_SLACK_MS. A file with no usable time is kept, as before.

export const LESSON_SLACK_MS = 15 * 60_000;

/** When a file was recorded (ms since 1970), from its last-written time and its length; null if unknown. */
export function fileSpanMs(f: { lastModified?: number; startMs?: number; info: { frames: number; sampleRate: number } }): { start: number; end: number } | null {
  if (!(f.info.sampleRate > 0) || !(f.info.frames >= 0)) return null;
  // A file cut 15 min after the lesson (lessonCut.ts) keeps its start; lastModified is still the whole file's end.
  if (f.startMs != null && Number.isFinite(f.startMs)) return { start: f.startMs, end: f.startMs + (f.info.frames / f.info.sampleRate) * 1000 };
  if (!f.lastModified) return null;
  const end = f.lastModified;
  return { start: end - (f.info.frames / f.info.sampleRate) * 1000, end };
}

/** The lesson's time: the earlier of its planned and actual start, to the later of its planned and actual end. */
export function lessonWindow(r: { scheduled_start?: string | null; scheduled_end?: string | null; started_at?: string | null; ended_at?: string | null }): { start: number; end: number } | null {
  const t = (s?: string | null) => (s ? Date.parse(s) : NaN);
  const starts = [t(r.scheduled_start), t(r.started_at)].filter(Number.isFinite);
  const ends = [t(r.scheduled_end), t(r.ended_at)].filter(Number.isFinite);
  if (!starts.length || !ends.length) return null;
  return { start: Math.min(...starts), end: Math.max(...ends) };
}

/** Was this file recorded during the lesson? (No lesson time, or no file time: yes.) */
export function recordedInLesson(f: { lastModified?: number; startMs?: number; info: { frames: number; sampleRate: number } }, win: { start: number; end: number } | null): boolean {
  if (!win) return true;
  const s = fileSpanMs(f);
  if (!s) return true;
  const mid = (s.start + s.end) / 2;
  return mid >= win.start - LESSON_SLACK_MS && mid <= win.end + LESSON_SLACK_MS;
}
