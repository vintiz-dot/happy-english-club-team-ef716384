/**
 * Reception TV background music (owner, 30 Nov 2026): kids' music plays in
 * reception whenever no lesson is running, and stops for lessons.
 *
 * Pure and import-free, so `scripts/pgtest/reception-music.test.mjs` runs it.
 *
 * A song is a file in the public `reception-video` bucket under `music/`. Its
 * name carries what the screen credits, so no table is needed:
 *   "<title> -- <artist> -- <licence>.<m4a|mp4|mp3|aac>"
 * artist and licence are optional. A free-licence song (CC BY) must keep its
 * credit: the screen shows title, artist and licence while it plays.
 */

export const MUSIC_FOLDER = "music";
const AUDIO_EXT = /\.(m4a|mp4|mp3|aac)$/i;

/**
 * The TV's copy of each song (10 Dec 2026, "closing this app to free up memory"): the same song at the rate the TV
 * plays it anyway (24 kHz, one channel, AAC), made by `scripts/reception-tv-songs.mjs` into `music-tv/`. Unpacking a
 * 4-minute song at 44.1 kHz stereo needs about 190 MB on the TV for a moment; its copy about 46 MB. The copy's name
 * carries the size of the file it was made from, so a song replaced under the same name never plays an old copy.
 * The same rule is in scripts/reception-tv-songs.mjs (Node cannot import this file); a test keeps them equal.
 */
export const TV_FOLDER = "music-tv";
export function tvCopyName(name: string, bytes: unknown): string | null {
  if (!name || !AUDIO_EXT.test(name) || typeof bytes !== "number" || !Number.isInteger(bytes) || bytes <= 0) return null;
  return `${name.replace(AUDIO_EXT, "")}.${bytes}.m4a`;
}

export type MusicTrack = { name: string; title: string; artist: string | null; licence: string | null };

/** What a file in music/ is, or null when it is not a song (a folder placeholder, a picture...). */
export function parseTrackName(name: string): MusicTrack | null {
  if (!name || !AUDIO_EXT.test(name) || name.startsWith(".")) return null;
  const parts = name.replace(AUDIO_EXT, "").split(" -- ").map((p) => p.trim());
  const title = parts[0];
  if (!title) return null;
  return { name, title, artist: parts[1] || null, licence: parts[2] || null };
}

/** Today's lessons as Hanoi "HH:MM" start and end, for every class still running. */
export function lessonTimes(rows: Array<{ start_time: unknown; end_time: unknown }>): Array<{ start: string; end: string }> {
  const hm = (v: unknown) => {
    const m = /^(\d{1,2}):(\d{2})/.exec(String(v ?? ""));
    return m ? `${m[1].padStart(2, "0")}:${m[2]}` : null;
  };
  const out: Array<{ start: string; end: string }> = [];
  for (const r of rows) {
    const start = hm(r.start_time), end = hm(r.end_time);
    if (start && end) out.push({ start, end });
  }
  return out.sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
}

/** The admin's volume (0-100), 35 when unset or nonsense. */
export function musicVolume(v: unknown): number {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && v !== null && v !== "" ? Math.min(100, Math.max(0, n)) : 35;
}
