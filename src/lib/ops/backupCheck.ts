/**
 * Admin > Fix it, the backup line (owner, 8 Dec 2026: "build the nightly backup"). Pure: the newest rows of
 * public.ops_backups in, plain words out. Since 10 Dec 2026 the Oracle lesson server makes the nightly copy
 * (scripts/lesson-monitor/standby/db_backup.py, made_by 'server'): GitHub never started the workflow's schedule.
 * .github/workflows/db-backup.yml is still the by-hand way (made_by 'github' or empty, with a link to its run).
 *
 * 12 Dec 2026 (owner: "how can i test to see that i can run the site safely if superbase goes down or locks me out?"):
 *   - the restore test's result also carries the rebuild drill (rebuildWords): the school started from the restored
 *     copy with no Supabase, and what an admin, a teacher and a student account saw there;
 *   - "Test it now" runs both again on the copy the lesson server holds (restore.retest, restore.tested_at);
 *   - the settings a database copy leaves out are saved every night (kitWords);
 *   - a missed night also names the stand-in: the copy made by hand on GitHub.
 */
import { onOwnServer } from "../../../supabase/functions/_lib/app-host";
export interface GdriveStatus {
  ok?: boolean; configured?: boolean; encrypted?: boolean; mode?: string | null;
  day?: string | null; key?: string | null;
  cipher_bytes?: number | null; plain_bytes?: number | null;
  sha256?: string | null; sha_ok?: boolean | null;
  decrypt_ok?: boolean | null; restore_ok?: boolean | null;
  restore_tables?: number | null; restore_rows?: number | null;
  uploaded_at?: string | null; verified_at?: string | null; error?: string | null;
}

/** ops_gdrive_backup_status() (17 Dec 2026): redacted status of Google Drive credentials saved from the Admin UI. */
export interface GdriveConfigStatus {
  configured: boolean;
  mode: "off" | "oauth" | "sa";
  age_recipient: string | null;
  has_age_key: boolean;
  verify_on_backup: boolean;
  client_id: string | null;
  has_client_secret: boolean;
  has_refresh_token: boolean;
  folder_id: string | null;
  shared_drive_id: string | null;
  has_sa_json: boolean;
  sa_client_email: string | null;
  updated_at: string | null;
}

export interface BackupRow {
  at: string; ok: boolean; bytes: number | null; error: string | null; runUrl: string | null;
  /** "server": the lesson server's nightly copy; "github": the workflow, run by hand; null: an older row (GitHub). */
  madeBy?: "server" | "github" | null;
  /** The nightly restore test (11 Dec 2026, ops_backups.restore); absent before it ran. */
  restore?: RestoreResult | null;
  /** Encrypted Google Drive secondary backup & restore verification (12 Dec 2026, ops_backups.gdrive). */
  gdrive?: GdriveStatus | null;
}
/** One check of the rebuild drill (rebuild_drill.py). n / of: what it counted, where it counts. */
export interface DrillStep { k: string; ok?: boolean; n?: number | null; of?: number | null; why?: string | null; skipped?: boolean }
/** restore.drill: the school rebuilt on the restored copy with no Supabase. */
export interface DrillResult {
  ok?: boolean; took_s?: number | null; skipped?: string | null; error?: string | null;
  versions?: Record<string, unknown>; steps?: DrillStep[];
}
export interface RestoreResult {
  ok?: boolean; tables?: number; rows?: number; auth_users?: number; problems?: string[]; strict_ok?: boolean;
  objects?: Record<string, unknown>;
  /** The files the tested copy holds. Without "authstorage_changes" it was made before 12 Dec 2026's update. */
  parts?: string[];
  /** When the test ran (UTC). Absent on results written before 12 Dec 2026: the night's row gives the time. */
  tested_at?: string;
  /** Asked with "Test it now" rather than run after the nightly backup. */
  retest?: boolean;
  /** false: restored, but with nothing saved to compare it with. */
  compared?: boolean;
  took_s?: number;
  drill?: DrillResult | null;
}
export interface LineWords {
  level: BackupLevel; title: string; why: string; fix: string | null;
  /** A quiet last line: what the check does not cover. */
  note?: string | null;
}
export type BackupLevel = "ok" | "act" | "unknown";
export interface WordsLink { label: string; url: string }
export interface BackupWords {
  level: BackupLevel; title: string; why: string; fix: string | null; runUrl: string | null;
  /** A place to go for the fix (shown under it as a link, never inside the sentence). */
  link?: WordsLink | null;
}

/** A copy is made every night at 03:23 Hanoi: older than this and last night's copy is missing (seen by morning). */
export const BACKUP_STALE_H = 26;
/** A test older than this has missed two nights. */
export const TEST_STALE_H = 50;
/** The by-hand copy: the workflow's page on GitHub, where "Run workflow" makes one without the lesson server. */
export const BACKUP_BY_HAND_URL = "https://github.com/vintiz-dot/happy-english-club-team-ef716384/actions/workflows/db-backup.yml";

const sizeMb = (b: number | null) => (b == null ? "" : `, ${Math.max(0.1, Math.round(b / 1e5) / 10)} MB`);
const n = (x: number | null | undefined) => (x == null || !Number.isFinite(Number(x)) ? "?" : Number(x).toLocaleString("en-GB"));

export function whenWords(iso: string, now: number): string {
  const h = (now - Date.parse(iso)) / 3.6e6;
  if (!Number.isFinite(h)) return "at an unknown time";
  if (h < 1) return "less than an hour ago";
  if (h < 48) return `${Math.round(h)} hours ago`;
  return `${Math.round(h / 24)} days ago`;
}

/** rows: newest first. */
/** `own`: on our own server the by-hand copy on GitHub would copy the hosted project we left, so it is not offered. */
export function backupWords(rows: BackupRow[], now: number, own: boolean = onOwnServer()): BackupWords {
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
      // The stand-in (12 Dec 2026): the lesson server is the only machine that makes the nightly copy, so when it is
      // gone the same copy is made by hand with the GitHub workflow.
      fix: "The lesson server makes the copy at 03:23 every night. Further down this page, check that the lesson server is running and up to date, and press Update the server if it offers it. If the next night is missed too, ask Claude to look." + (own ? "" : " If the lesson server is gone for good, the copy can be made by hand: open the link below and press Run workflow."),
      runUrl: last.runUrl,
      link: own ? null : { label: "Make the copy on GitHub", url: BACKUP_BY_HAND_URL },
    };
  }
  return { level: "ok", title: "Database backed up", why: goodWords, fix: null, runUrl: last.runUrl };
}

/** The newest row that carries a test's result. rows: newest first. */
export function newestTested(rows: BackupRow[]): BackupRow | null {
  return rows.find((r) => r.restore && typeof r.restore === "object") ?? null;
}

/** When that row's test ran: the result's own time (a "Test it now" press moves it), else the night's row. */
export function testedAt(row: BackupRow): string {
  const t = row.restore?.tested_at;
  return typeof t === "string" && Number.isFinite(Date.parse(t)) ? t : row.at;
}

/**
 * The restore test line (outside review, 11 Dec 2026: "a backup that has never been restored is an unproven backup").
 * rows: newest first. Reads the newest row that carries a test.
 */
export function restoreWords(rows: BackupRow[], now: number): LineWords | null {
  const tested = newestTested(rows);
  if (!tested || !tested.restore) {
    return rows.length === 0 ? null : {
      level: "unknown", title: "Restore test not run yet",
      why: "Each night, right after the backup, the lesson server restores it into a test database and checks every table against the live one. The first test runs after the server is updated.",
      fix: null,
    };
  }
  const r = tested.restore;
  const at = testedAt(tested);
  const when = whenWords(at, now);
  const stale = (now - Date.parse(at)) / 3.6e6 > TEST_STALE_H;
  const counted = r.tables == null ? "" : ` (${n(r.tables)} tables, ${n(r.rows)} rows)`;

  // "Test it now" on a copy made before the lesson server's update of 12 Dec 2026: that copy has no file for what the
  // app added to Supabase's own sign-in and file tables, so no test of it can pass. Said as what it is, not as a fault.
  if (Array.isArray(r.parts) && !r.parts.includes("authstorage_changes")) {
    return {
      level: "unknown", title: "This copy was made the old way",
      why: `Tested ${when}. This copy was made before the lesson server's update, so it leaves out the access rules on stored files and the step that sets up a new account. A test of it cannot pass.`,
      fix: "Nothing to do now. The next nightly copy (03:23) is made the new way and carries them. Press Test it now again after that.",
    };
  }

  // A "Test it now" with nothing saved to compare with: only the restore itself was tried.
  if (r.compared === false) {
    if (r.ok === false || r.strict_ok === false) {
      return {
        level: "act", title: "The backup did not restore cleanly",
        why: `Tested ${when}: the written restore steps stopped part-way.`,
        fix: "Nothing is lost on the live database. Press Test it now once more. If it says the same, ask Claude to look at the restore test.",
      };
    }
    return {
      level: stale ? "act" : "ok",
      title: stale ? "The restore test has not run for two nights" : "Backup restored",
      why: `Tested ${when}: the copy restored cleanly from start to finish${counted}. The nightly run at 03:23 is the one that compares it with the live database.`,
      fix: stale ? "Check that the lesson server is running and up to date further down this page." : null,
    };
  }

  if (!r.ok) {
    const problems = r.problems ?? [];
    // Since 12 Dec 2026 a test passes only when everything matched AND the written steps ran without stopping. When
    // the steps stopped, that is the first problem listed; alone, it means the data all came back.
    if (r.strict_ok === false && problems.length <= 1) {
      return {
        level: "act", title: "The backup restores, but the written steps stop part-way",
        why: `Tested ${when}: every table and row came back and matched the live database${counted}, but the written restore steps stopped at one line and had to carry on past it.`,
        fix: "Nothing is lost and the copy is complete. The written steps need a fix: ask Claude to look at the restore test.",
      };
    }
    const stopped = r.strict_ok === false && /^the documented restore stops/i.test(problems[0] ?? "");
    const shown = (stopped ? problems.slice(1) : problems).slice(0, 2);
    return {
      level: "act", title: "The backup did not restore completely",
      why: `Tested ${when}: ${shown.join("; ") || "it could not be checked"}.${stopped ? " The written restore steps also stopped part-way." : ""}`,
      fix: "Nothing is lost on the live database. Ask Claude to look at the restore test before relying on this backup.",
    };
  }
  // A result written before 12 Dec 2026 could pass with the written steps having stopped once.
  const caveat = r.strict_ok === false ? " The documented steps stopped once on the way; the data still all came back." : "";
  const fileRules = typeof r.objects?.file_rules === "number" && r.objects.file_rules > 0 ? ` (${n(r.objects.file_rules)} of them on stored files)` : "";
  return {
    level: stale ? "act" : "ok",
    title: stale ? "The restore test has not run for two nights" : "Backup restored and checked",
    why: `Tested ${when}: all ${n(r.tables)} tables (${n(r.rows)} rows, ${n(r.auth_users)} sign-in accounts), the access rules${fileRules}, functions and scheduled jobs matched the live database.${caveat}`,
    fix: stale ? "Check that the lesson server is running and up to date further down this page." : null,
  };
}

// ------------------------------------------------------------------------------------------------- the rebuild test

/** What the rebuild test leaves out, said on every state of its line. */
export const REBUILD_NOT_COVERED = "This test does not cover the app's server functions, such as AI feedback, lesson reports and Zalo, or live updates.";

/** A failed check, as the rest of "Tested 5 hours ago: ...". */
const STEP_FAILED: Record<string, string> = {
  services: "the sign-in service and the data service did not both start on the restored copy",
  new_account: "a new account could not be made, or the app's own new-account step did not run",
  sign_in: "an admin could not sign in with a password",
  wrong_password: "a wrong password was let in",
  refresh: "a signed-in session did not renew",
  admin_sees_all: "the admin account did not see every student, bill and lesson",
  teacher_own: "a teacher did not see exactly the students the rules allow",
  student_own: "a student account did not see exactly its own family",
  visitor_nothing: "someone who was not signed in could read data",
  point_saved: "a point given the classroom way was not saved exactly once",
  files: "the file service did not start on the restored tables, or its folders did not match",
};

/** A check that was left out, as an item of "Not tried this time: ...". */
const STEP_SHORT: Record<string, string> = {
  services: "starting the services",
  new_account: "making a new account",
  sign_in: "signing in with a password",
  wrong_password: "a wrong password",
  refresh: "renewing a session",
  admin_sees_all: "the admin account's lists",
  teacher_own: "a teacher's lists",
  student_own: "a student account's lists",
  visitor_nothing: "a visitor",
  point_saved: "saving a point",
  files: "the file service",
};

/** The drill's reasons for not running, each in its own words. */
const DRILL_SKIPPED: Record<string, { why: string; fix: string }> = {
  no_closed_network: {
    why: "the lesson server could not set up the closed network the rebuilt school runs in, so nothing was started",
    fix: "Press Test it now once more. If it says the same, ask Claude to look.",
  },
  no_images: {
    why: "the lesson server could not download Supabase's sign-in and data services, which it needs once, so nothing was started",
    fix: "Press Test it now once more: it tries the download again. If it says the same twice, ask Claude to look.",
  },
  restore_failed: {
    why: "the copy did not restore cleanly, so the school was not rebuilt from it",
    fix: "See the restore test line above first.",
  },
};

const list = (items: string[]): string =>
  items.length <= 1 ? items.join("") : items.length === 2 ? items.join(" and ") : `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`;
const capital = (s: string) => s.replace(/^./, (c) => c.toUpperCase());
const tookWords = (s: number | null | undefined): string => {
  const v = Number(s);
  if (s == null || !Number.isFinite(v) || v <= 0) return "";
  return v < 90 ? `${Math.round(v)} seconds` : `${Math.round(v / 60)} minutes`;
};

/** What a failed check counted, for the brackets after it. */
function stepCount(s: DrillStep): string {
  const has = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
  if (s.k === "services") return has(s.n) && has(s.of) ? `${n(s.n)} of ${n(s.of)} started` : "";
  if (s.k === "admin_sees_all" || s.k === "teacher_own" || s.k === "student_own") {
    return has(s.n) && has(s.of) ? `it saw ${n(s.n)} of ${n(s.of)} students` : has(s.n) ? `it saw ${n(s.n)} students` : "";
  }
  if (s.k === "visitor_nothing") return has(s.n) ? `${n(s.n)} rows could be read` : "";
  if (s.k === "point_saved") return has(s.n) ? `it was saved ${n(s.n)} times` : "";
  if (s.k === "files") return has(s.n) && has(s.of) ? `${n(s.n)} of ${n(s.of)} folders` : "";
  return has(s.n) && has(s.of) ? `${n(s.n)} of ${n(s.of)}` : "";
}

/** The passed drill, one short sentence per thing a school owner cares about. */
function passedSentences(steps: DrillStep[]): string[] {
  const by = new Map(steps.map((s) => [s.k, s] as const));
  const ran = (k: string): DrillStep | null => {
    const s = by.get(k);
    return s && s.ok === true && !s.skipped ? s : null;
  };
  const has = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
  const out: string[] = [];
  const signIn = ran("sign_in"), made = ran("new_account");
  if (signIn && made) out.push("Sign-in worked, and a new account could be made.");
  else if (signIn) out.push("Sign-in worked.");
  else if (made) out.push("A new account could be made.");

  // [who, what they saw]: the first carries the verb, the rest lean on it ("a teacher only their own 23").
  const saw: [string, string][] = [];
  const admin = ran("admin_sees_all"), teacher = ran("teacher_own"), student = ran("student_own"), visitor = ran("visitor_nothing");
  if (admin) saw.push(["the admin account", has(admin.of) ? `all ${n(admin.of)} students` : "every student"]);
  if (teacher) {
    saw.push(["a teacher", has(teacher.n) && has(teacher.of) && teacher.n < teacher.of ? `only their own ${n(teacher.n)}`
      : has(teacher.n) ? `the ${n(teacher.n)} the rules allow` : "only what the rules allow"]);
  }
  if (student) saw.push(["a student account", "only its own family"]);
  if (visitor) saw.push(["a visitor", "nothing"]);
  if (saw.length) out.push(`${capital(list(saw.map(([who, what], i) => (i === 0 ? `${who} saw ${what}` : `${who} ${what}`))))}.`);

  if (ran("point_saved")) out.push("A point given the classroom way was saved.");
  const files = ran("files");
  if (files) out.push(has(files.of) ? `The file service started and showed all ${n(files.of)} file folders.` : "The file service started on the copy.");

  const skipped = steps.filter((s) => s.skipped).map((s) => s.k);
  if (skipped.includes("files")) out.push("The file service was not tested this time.");
  const others = skipped.filter((k) => k !== "files").map((k) => STEP_SHORT[k] ?? k);
  if (others.length) out.push(`Not tried this time: ${list(others)}.`);
  return out;
}

/**
 * The rebuild test line (12 Dec 2026): after the restore test, the lesson server starts Supabase's own sign-in and data
 * services on the restored copy, on a closed network with no way to Supabase, and looks at it as an admin, a teacher, a
 * student account and a visitor would (rebuild_drill.py; restore.drill). rows: newest first. Reads the row the restore
 * line reads.
 */
export function rebuildWords(rows: BackupRow[], now: number): LineWords | null {
  if (rows.length === 0) return null;
  const tested = newestTested(rows);
  const d = tested?.restore?.drill;
  if (!tested || !d || typeof d !== "object") {
    return {
      level: "unknown", title: "Rebuild test not run yet",
      why: "After each night's restore test, the lesson server starts sign-in and the data service on the restored copy, with no link to Supabase, and checks what an admin, a teacher and a student account can see. It starts once the lesson server has the newest version.",
      fix: "Press Update the server (further down this page), between lessons. Then press Test it now.",
      note: REBUILD_NOT_COVERED,
    };
  }
  const at = testedAt(tested);
  const when = whenWords(at, now);
  const steps = Array.isArray(d.steps) ? d.steps.filter((s) => s && typeof s === "object" && typeof s.k === "string") : [];

  if (d.skipped) {
    const w = DRILL_SKIPPED[d.skipped];
    return {
      level: "unknown", title: "The rebuild test did not run",
      why: `Tested ${when}: ${w ? w.why : `it was left out (${d.skipped})`}.`,
      fix: w ? w.fix : "Press Test it now once more. If it says the same, ask Claude to look.",
      note: REBUILD_NOT_COVERED,
    };
  }
  if (!d.ok) {
    const again = "Press Test it now once more. If it fails twice, ask Claude to look.";
    const failed = steps.find((s) => !s.skipped && s.ok !== true);
    if (!failed) {
      return {
        level: "act", title: "The rebuild test could not run",
        why: `Tested ${when}: ${d.error ? String(d.error).slice(0, 200) : "it stopped before its first check"}.`,
        fix: again, note: REBUILD_NOT_COVERED,
      };
    }
    const counted = stepCount(failed);
    const inBrackets = [counted, failed.why ? `code ${failed.why}` : ""].filter(Boolean).join("; ");
    const ran = steps.filter((s) => !s.skipped);
    const passed = ran.filter((s) => s.ok === true).length;
    return {
      level: "act", title: "The rebuild test failed",
      why: `Tested ${when}: ${STEP_FAILED[failed.k] ?? `the check "${failed.k}" failed`}${inBrackets ? ` (${inBrackets})` : ""}. ${n(passed)} of the ${n(ran.length)} checks passed.`,
      fix: again, note: REBUILD_NOT_COVERED,
    };
  }
  const stale = (now - Date.parse(at)) / 3.6e6 > TEST_STALE_H;
  const took = tookWords(d.took_s);
  const lead = `Tested ${when}: the school was rebuilt from last night's copy with no Supabase${took ? ` in ${took}` : ""}.`;
  return {
    level: stale ? "act" : "ok",
    title: stale ? "The rebuild test has not run for two nights" : "School rebuilt without Supabase",
    why: [lead, ...passedSentences(steps)].join(" "),
    fix: stale ? "Check that the lesson server is running and up to date further down this page." : null,
    note: REBUILD_NOT_COVERED,
  };
}

// ------------------------------------------------------------------------------------------------- the settings copy

/** ops_rebuild_kit_status() (12 Dec 2026): what a database copy leaves out, saved every night at 02:50. */
export interface KitStatus {
  at: string;
  auth_settings?: number | null; secrets?: number | null; functions?: number | null;
  versions?: Record<string, unknown> | null;
  problems?: string[] | null;
}

/** The settings copy's line. `k` null: it has not run yet. */
export function kitWords(k: KitStatus | null, now: number): LineWords {
  if (!k) {
    return {
      level: "unknown", title: "Settings copy not made yet",
      why: "Every night at 02:50 the app saves what a database copy leaves out: the sign-in settings, the names of the server functions and the names of the secret keys. The first copy is made tonight.",
      fix: null,
    };
  }
  const when = whenWords(k.at, now);
  const held = `${n(k.auth_settings)} sign-in settings, the names of ${n(k.functions)} server functions and the names of ${n(k.secrets)} secret keys`;
  const problems = (k.problems ?? []).filter((p) => typeof p === "string" && p.trim());
  if (problems.length) {
    return {
      level: "act", title: "The settings copy is incomplete",
      why: `Saved ${when} with ${held}, but ${problems.length === 1 ? "one part" : `${problems.length} parts`} could not be read: ${problems.slice(0, 3).join("; ")}.`,
      fix: "It tries again tonight by itself. If it says the same tomorrow, ask Claude to look.",
    };
  }
  const ageH = (now - Date.parse(k.at)) / 3.6e6;
  if (!(ageH <= TEST_STALE_H)) {
    return {
      level: "act", title: "The settings copy has not run for two nights",
      why: `Last saved ${when}: ${held}.`,
      fix: "It runs from the database's own timer at 02:50. If this stays, ask Claude to look.",
    };
  }
  return {
    level: "ok", title: "Settings copy saved",
    why: `Saved ${when}: ${held}. The nightly backup carries it. The keys' values are never copied, only their names.`,
    fix: null,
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

/**
 * The encrypted Google Drive secondary copy (12 Dec 2026, Admin UI controls added 17 Dec 2026):
 * null before any backup row carries `gdrive` unless `config` (`ops_gdrive_backup_status`) is present.
 */
export function gdriveWords(rows: BackupRow[], now: number, config?: GdriveConfigStatus | null): LineWords | null {
  const row = rows.find((r) => r.gdrive && typeof r.gdrive === "object");
  if (!row?.gdrive) {
    if (!config) return null;
    if (config.configured) {
      return {
        level: "unknown",
        title: "Google Drive credentials saved",
        why: "Ready to encrypt and upload a backup copy from the lesson server.",
        fix: "Press Upload to Drive now below, or wait for tonight's 03:23 backup.",
      };
    }
    return {
      level: "unknown",
      title: "Google Drive backup not set up yet",
      why: "Keeps an encrypted daily copy in your Google Drive in case both the server and Cloudflare cannot be reached.",
      fix: "Press Set up Google Drive below to save your Drive folder and encryption key.",
    };
  }
  const g = row.gdrive;
  if (g.configured === false) {
    if (config?.configured) {
      return {
        level: "unknown",
        title: "Google Drive credentials saved",
        why: "Credentials were added after the last check and are ready on the lesson server.",
        fix: "Press Upload to Drive now below to send an encrypted copy immediately.",
      };
    }
    return {
      level: "unknown",
      title: "Google Drive backup not set up yet",
      why: config
        ? "No Google Drive credentials are saved for the lesson server yet."
        : "Add BACKUP_AGE_RECIPIENT and the Google Drive credentials on the server or GitHub Secrets to keep an encrypted copy in Drive.",
      fix: config ? "Press Set up Google Drive below to add your Drive credentials and encryption key." : null,
    };
  }
  const when = whenWords(g.verified_at ?? g.uploaded_at ?? row.at, now);
  if (!g.ok) {
    return {
      level: "act",
      title: "Google Drive backup failed",
      why: `${g.error ?? "The encrypted upload or restore check stopped before it finished."} (${when}).`,
      fix: config !== undefined
        ? "Cloudflare R2 still holds the primary copy. Open Drive settings below to check the token and encryption key, then press Upload to Drive now."
        : "Cloudflare R2 still holds the primary copy. Check the Drive token and age key, then run a backup or test again.",
    };
  }
  const ageH = (now - Date.parse(g.uploaded_at ?? row.at)) / 3.6e6;
  if (!(ageH <= TEST_STALE_H)) {
    const serverSkipped = config && !config.configured && rows[0]?.madeBy === "server" && !rows[0]?.gdrive;
    return {
      level: "act",
      title: "Google Drive copy is more than two days old",
      why: `Last encrypted copy uploaded ${when}${sizeMb(g.cipher_bytes ?? g.plain_bytes ?? null)}.${serverSkipped ? " The lesson server does not have Google Drive credentials saved yet, so its nightly runs skipped Drive." : ""}`,
      fix: config === undefined
        ? "Check the lesson server's Drive credentials or run Database backup by hand."
        : config?.configured
          ? "Press Upload to Drive now below to send the newest backup from the lesson server, or open Drive settings to update credentials."
          : "Press Set up Google Drive below to save the lesson server's Drive credentials, then press Upload to Drive now (or press Run on GitHub).",
    };
  }
  const verified = g.restore_ok === true && g.decrypt_ok === true
    ? `, decrypted and restore-checked (${n(g.restore_tables)} tables, ${n(g.restore_rows)} rows)`
    : "";
  return {
    level: "ok",
    title: "Encrypted copy in Google Drive",
    why: `Uploaded ${when}${sizeMb(g.cipher_bytes ?? g.plain_bytes ?? null)}${verified}.`,
    fix: null,
  };
}
