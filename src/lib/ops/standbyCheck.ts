/**
 * Admin > Fix it, the backup database line (owner, 8 Dec 2026: "i want a backup db incase this one fails again").
 * Pure: the one public.ops_standby row (written by the Oracle server's standby_sync.py, 20261209120000) in, plain
 * words out. The owner is not an engineer: no bytes, no "slot", no "replication".
 */
export interface StandbyRow {
  state: "setting_up" | "copying" | "live" | "trouble";
  behindBytes: number | null;
  caughtUpAt: string | null;
  copiedAt: string | null;
  note: string | null;
  updatedAt: string;
}
export type StandbyLevel = "ok" | "wait" | "act" | "unknown";
export interface StandbyWords { level: StandbyLevel; title: string; why: string; fix: string | null }

/** The server reports every 30 s: silent longer than this and it is not running. */
export const STANDBY_SILENT_MIN = 10;
/** Behind by more than this many seconds of changes and the copy is "catching up", not "live". */
export const STANDBY_LAG_S = 120;
/** Failing the same way for longer than this: a person should look. */
export const STANDBY_STUCK_MIN = 30;

function ago(iso: string | null, now: number): string {
  if (!iso) return "never";
  const m = (now - Date.parse(iso)) / 60_000;
  if (!Number.isFinite(m)) return "at an unknown time";
  if (m < 1) return "less than a minute ago";
  if (m < 90) return `${Math.round(m)} minutes ago`;
  const h = m / 60;
  if (h < 48) return `${Math.round(h)} hours ago`;
  return `${Math.round(h / 24)} days ago`;
}

export function standbyWords(row: StandbyRow | null, now: number): StandbyWords {
  if (!row) {
    return {
      level: "unknown",
      title: "Backup database not set up yet",
      why: "It starts on the lesson server after its next update.",
      fix: "Press \"Update the server\" below when no lesson is running.",
    };
  }
  const silentMin = (now - Date.parse(row.updatedAt)) / 60_000;
  if (silentMin > STANDBY_SILENT_MIN) {
    return {
      level: "act",
      title: "The backup database stopped",
      why: `The lesson server last said how the copy was ${ago(row.updatedAt, now)}. The copy is from then.`,
      fix: "Check the lesson server line above. If it is running and this stays red for an hour, ask Claude to look at the backup copy.",
    };
  }
  if (row.state === "copying") {
    return { level: "wait", title: "Backup database: making a fresh copy", why: "This takes a minute or two.", fix: "Updating, nothing to do." };
  }
  const stuckMin = row.caughtUpAt ? (now - Date.parse(row.caughtUpAt)) / 60_000 : Infinity;
  if (row.state === "trouble" && row.note === "error" && stuckMin > STANDBY_STUCK_MIN) {
    return {
      level: "act",
      title: "The backup database is stuck",
      why: `It keeps hitting the same problem. It last had every change ${ago(row.caughtUpAt, now)}. The main database is not affected.`,
      fix: "Ask Claude to look at the backup copy.",
    };
  }
  if (row.state === "trouble") {
    const why = row.note === "schema_changed" || row.note === "copy_waiting"
      ? "The app's database changed shape, so a fresh copy is made. It waits until no lesson is recording."
      : row.note === "slot_missing" || row.note === "slot_dropped"
        ? "The copy fell too far behind and starts again with a fresh copy."
        : "The copy hit a problem and is trying again.";
    return { level: "wait", title: "Backup database: catching up", why, fix: "Updating, nothing to do." };
  }
  const caughtS = row.caughtUpAt ? (now - Date.parse(row.caughtUpAt)) / 1000 : Infinity;
  if (caughtS > STANDBY_LAG_S) {
    return {
      level: "wait",
      title: "Backup database: catching up",
      why: `It last had every change ${ago(row.caughtUpAt, now)}.`,
      fix: "Updating, nothing to do.",
    };
  }
  return {
    level: "ok",
    title: "Backup database is live",
    why: `A copy on the lesson server, up to date ${ago(row.caughtUpAt, now)}. Fresh copy made ${ago(row.copiedAt, now)}.`,
    fix: null,
  };
}
