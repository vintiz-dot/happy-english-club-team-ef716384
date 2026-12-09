/**
 * Admin > Fix it, the backup line (owner, 8 Dec 2026: "build the nightly backup"). Pure: the newest rows of
 * public.ops_backups (written by .github/workflows/db-backup.yml) in, plain words out.
 */
export interface BackupRow { at: string; ok: boolean; bytes: number | null; error: string | null; runUrl: string | null }
export type BackupLevel = "ok" | "act" | "unknown";
export interface BackupWords { level: BackupLevel; title: string; why: string; fix: string | null; runUrl: string | null }

/** A copy is made every night at 03:23 Hanoi: older than this and last night's copy is missing (seen by morning). */
export const BACKUP_STALE_H = 26;

const sizeMb = (b: number | null) => (b == null ? "" : `, ${Math.max(0.1, Math.round(b / 1e5) / 10)} MB`);

export function whenWords(iso: string, now: number): string {
  const h = (now - Date.parse(iso)) / 3.6e6;
  if (!Number.isFinite(h)) return "at an unknown time";
  if (h < 1) return "less than an hour ago";
  if (h < 48) return `${Math.round(h)} hours ago`;
  return `${Math.round(h / 24)} days ago`;
}

/** rows: newest first. */
export function backupWords(rows: BackupRow[], now: number): BackupWords {
  const last = rows[0];
  if (!last) {
    return { level: "unknown", title: "No database backup yet", why: "The first copy is made tonight at 03:23.", fix: null, runUrl: null };
  }
  const good = rows.find((r) => r.ok);
  const goodWords = good ? `The last good copy was made ${whenWords(good.at, now)}${sizeMb(good.bytes)}.` : "No good copy has been made yet.";
  if (!last.ok) {
    return {
      level: "act",
      title: "The last database backup failed",
      why: `${last.error ?? "It stopped before it finished."} ${goodWords}`,
      fix: "It tries again tonight by itself. If it fails two nights running, ask Claude to look at the backup run.",
      runUrl: last.runUrl,
    };
  }
  const ageH = (now - Date.parse(last.at)) / 3.6e6;
  if (ageH > BACKUP_STALE_H) {
    return {
      level: "act",
      title: "No database backup for more than a day",
      why: goodWords,
      fix: "GitHub may have paused the nightly run. Ask Claude to look at the backup run.",
      runUrl: last.runUrl,
    };
  }
  return { level: "ok", title: "Database backed up", why: goodWords, fix: null, runUrl: last.runUrl };
}
