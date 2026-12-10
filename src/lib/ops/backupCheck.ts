/**
 * Admin > Fix it, the backup line (owner, 8 Dec 2026: "build the nightly backup"). Pure: the newest rows of
 * public.ops_backups in, plain words out. Since 10 Dec 2026 the Oracle lesson server makes the nightly copy
 * (scripts/lesson-monitor/standby/db_backup.py, made_by 'server'): GitHub never started the workflow's schedule.
 * .github/workflows/db-backup.yml is still the by-hand way (made_by 'github' or empty, with a link to its run).
 */
export interface BackupRow {
  at: string; ok: boolean; bytes: number | null; error: string | null; runUrl: string | null;
  /** "server": the lesson server's nightly copy; "github": the workflow, run by hand; null: an older row (GitHub). */
  madeBy?: "server" | "github" | null;
}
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
      fix: "The lesson server makes the copy at 03:23 every night. Further down this page, check that the lesson server is running and up to date, and press Update the server if it offers it. If the next night is missed too, ask Claude to look.",
      runUrl: last.runUrl,
    };
  }
  return { level: "ok", title: "Database backed up", why: goodWords, fix: null, runUrl: last.runUrl };
}
