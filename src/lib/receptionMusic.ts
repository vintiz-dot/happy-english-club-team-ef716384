/**
 * Admin > Reception > The screen > Background music: naming and uploading a
 * song for the reception TV. The TV and the admin read the list through the
 * reception-music edge function, which parses these names
 * (supabase/functions/_lib/reception-music.ts, `parseTrackName`);
 * `scripts/pgtest/reception-music.test.mjs` checks the two agree.
 */

export const MUSIC_BUCKET = "reception-video";
export const MUSIC_FOLDER = "music";
export const MAX_SONG_BYTES = 30 * 1024 * 1024;

/**
 * The file name for a song: "<title> -- <artist> -- <licence>.<ext>".
 * Characters Storage refuses or a URL mangles become spaces, and Vietnamese
 * marks are dropped (the screen shows the name as written here).
 */
export function trackFileName(title: string, artist: string | null, licence: string | null, ext: string): string {
  const clean = (s: string | null) =>
    String(s ?? "")
      .normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D")
      .replace(/[^A-Za-z0-9 ()'.,&!+_-]/g, " ")
      .replace(/-{2,}/g, "-").replace(/\s+/g, " ").trim().slice(0, 80);
  const parts = [clean(title) || "Song"];
  if (clean(artist) || clean(licence)) parts.push(clean(artist));
  if (clean(licence)) parts.push(clean(licence));
  return `${parts.join(" -- ")}.${ext.toLowerCase()}`;
}

/**
 * The extension and upload type for a song file, or null when the TV cannot
 * play it. M4A/MP4 go up as video/mp4, which the bucket accepts even before
 * 20261130220000_reception_music.sql; MP3 needs that migration.
 */
export function songUpload(file: { name: string; type: string }): { ext: string; contentType: string } | null {
  const name = file.name.toLowerCase(), type = (file.type || "").toLowerCase();
  if (/\.(m4a|mp4)$/.test(name) || /^audio\/(mp4|x-m4a)$/.test(type)) return { ext: name.endsWith(".mp4") ? "mp4" : "m4a", contentType: "video/mp4" };
  if (/\.mp3$/.test(name) || /^audio\/(mpeg|mp3)$/.test(type)) return { ext: "mp3", contentType: "audio/mpeg" };
  return null;
}

/** A title from a file name: "01 - Happy_Song.mp3" -> "Happy Song". */
export function titleFromFile(name: string): string {
  return name.replace(/\.[a-z0-9]+$/i, "").replace(/^\d+\s*[-_.]\s*/, "").replace(/[_]+/g, " ").replace(/\s+/g, " ").trim();
}
