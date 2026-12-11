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
  /** The nightly restore test (11 Dec 2026, ops_backups.restore); absent before it ran. */
  restore?: RestoreResult | null;
}
export interface RestoreResult {
  ok?: boolean; tables?: number; rows?: number; auth_users?: number; problems?: string[]; strict_ok?: boolean;
  objects?: Record<string, unknown>;
}
export interface LineWords { level: BackupLevel; title: string; why: string; fix: string | null }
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

/**
 * The restore test line (outside review, 11 Dec 2026: "a backup that has never been restored is an unproven backup").
 * rows: newest first. Reads the newest row that carries a test.
 */
export function restoreWords(rows: BackupRow[], now: number): LineWords | null {
  const tested = rows.find((r) => r.restore && typeof r.restore === "object");
  if (!tested || !tested.restore) {
    return rows.length === 0 ? null : {
      level: "unknown", title: "Restore test not run yet",
      why: "Each night, right after the backup, the lesson server restores it into a test database and checks every table against the live one. The first test runs after the server is updated.",
      fix: null,
    };
  }
  const r = tested.restore;
  const when = whenWords(tested.at, now);
  const stale = (now - Date.parse(tested.at)) / 3.6e6 > 50;
  if (!r.ok) {
    return {
      level: "act", title: "The backup did not restore completely",
      why: `Tested ${when}: ${(r.problems ?? []).slice(0, 2).join("; ") || "it could not be checked"}.`,
      fix: "Nothing is lost on the live database. Ask Claude to look at the restore test before relying on this backup.",
    };
  }
  const n = (x: number | undefined) => (x == null ? "?" : x.toLocaleString("en-GB"));
  const caveat = r.strict_ok === false ? " The documented steps stopped once on the way; the data still all came back." : "";
  return {
    level: stale ? "act" : "ok",
    title: stale ? "The restore test has not run for two nights" : "Backup restored and checked",
    why: `Tested ${when}: all ${n(r.tables)} tables (${n(r.rows)} rows, ${n(r.auth_users)} sign-in accounts), the access rules, functions and scheduled jobs matched the live database.${caveat}`,
    fix: stale ? "Check that the lesson server is running and up to date further down this page." : null,
  };
}

/** ops_storage_backup_status(): the stored files' copies in Cloudflare (11 Dec 2026). */
export interface FilesBackup {
  files: number; bytes: number; copied: number; copied_bytes: number; left: number;
  last_run?: { at: string; copied: number; bytes: number; skipped?: string | null; error?: string | null } | null;
}

export function filesWords(f: FilesBackup, now: number): LineWords {
  const mb = (b: number) => `${Math.round(b / 1e6)} MB`;
  const run = f.last_run;
  if (!run) {
    return { level: "unknown", title: "Files not backed up yet", why: `${f.files} stored files (${mb(f.bytes)}): the hourly copy to Cloudflare starts after this update.`, fix: null };
  }
  const ageH = (now - Date.parse(run.at)) / 3.6e6;
  if (run.error && f.left > 0) {
    return { level: "act", title: "The stored files' backup stopped", why: `${f.copied} of ${f.files} files copied. Last try ${whenWords(run.at, now)}: ${run.error}`, fix: "It tries again every hour by itself. If this stays for a day, ask Claude to look." };
  }
  if (ageH > 6) {
    return { level: "act", title: "The stored files' backup has not run for hours", why: `Last run ${whenWords(run.at, now)}; ${f.left} files waiting.`, fix: "It runs every hour from the database's own timer. If this stays, ask Claude to look." };
  }
  if (f.left > 0) {
    return { level: "unknown", title: "Backing up the stored files", why: `${f.copied} of ${f.files} files copied so far (${mb(f.copied_bytes)}); the rest go in the next hours.`, fix: null };
  }
  return { level: "ok", title: "Stored files backed up", why: `All ${f.files} files (photos, videos, documents; ${mb(f.bytes)}) have a copy in Cloudflare, checked ${whenWords(run.at, now)}. A file deleted here stays in the backup.`, fix: null };
}
