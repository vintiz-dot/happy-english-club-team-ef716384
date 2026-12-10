// A class highlight's backup for the reception TV (owner, 10 Dec 2026): when the
// clip will not play, the TV holds its best still, plays its cleaned sound with
// sound bars that follow it, and shows what is said. Made on the lesson monitor
// server (scripts/lesson-monitor/highlight_backup.py) into class_highlights.backup.

type Row = { backup_state?: string | null; backup?: Record<string, unknown> | null };

const str = (v: unknown, n: number) => (typeof v === "string" && v.length <= n ? v : null);

/** The stored files a ready backup needs signed links for. */
export function backupPaths(h: Row): string[] {
  if (h.backup_state !== "ready" || !h.backup) return [];
  return [str(h.backup.poster, 300), str(h.backup.audio, 300)].filter((p): p is string => !!p);
}

/** What the TV gets: links, the small backdrop, the loudness and the subtitles; null when there is nothing to play. */
export function tvBackup(h: Row, urlOf: Map<string, string>) {
  if (h.backup_state !== "ready" || !h.backup) return null;
  const b = h.backup;
  const audio = str(b.audio, 300), poster = str(b.poster, 300);
  const audio_url = audio ? urlOf.get(audio) ?? null : null;
  if (!audio_url) return null; // a still without sound is not worth a scene
  const lines = Array.isArray(b.lines) ? (b.lines as any[]).slice(0, 400).filter((l) =>
    l && typeof l.s === "number" && typeof l.e === "number" && typeof l.t === "string").map((l) => ({
      s: l.s, e: l.e, t: String(l.t).slice(0, 160),
      w: Array.isArray(l.w) ? l.w.slice(0, 40).filter((w: any) => Array.isArray(w) && w.length === 3) : [],
    })) : [];
  return {
    audio_url,
    poster_url: poster ? urlOf.get(poster) ?? null : null,
    bg: str(b.bg, 8000) && String(b.bg).startsWith("data:image/jpeg;base64,") ? b.bg : null,
    level: str(b.level, 12000) && /^[0-9]*$/.test(String(b.level)) ? b.level : "",
    portrait: b.portrait === true,
    secs: typeof b.secs === "number" ? b.secs : null,
    // where the clip's own picture stops (a browser shrink that stopped making frames): the TV plays it to here
    picture_end: typeof b.picture_end === "number" && b.picture_end > 0 ? b.picture_end : null,
    lines,
  };
}
