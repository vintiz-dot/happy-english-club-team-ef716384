/**
 * Admin > Fix it, the database check (owner, 8 Dec 2026): which migration files on main are not in the database.
 *
 * Pure. The markers come from the migration files at each site build (scripts/vite/migration-check.mjs, through
 * `virtual:hec-migration-check`), the answers from ops_schema_check (20261208180000): 1 there, 0 not there, 2 a
 * function with another body, null a kind the database does not know. A file Supabase's own list records counts as
 * in without asking. A file whose markers all answer 0 or 2 was never pasted; one with some of each is partly there.
 * A file with no markers either had everything it made replaced by later files (those decide), or changes only data
 * or permissions, which cannot be checked; recent ones of those are listed so the owner knows.
 */

export type Marker = string[];
export interface ManifestFile {
  file: string;
  version: string;
  markers: Marker[];
  /** The functions, tables and views it adds, for the page's words. */
  makes: string[];
  /** How many schema changes it makes; with no markers left, later files replaced them all. */
  changes?: number;
}
export type FileState = "recorded" | "in" | "missing" | "partly" | "replaced" | "unchecked";
export interface FileCheck {
  file: string;
  version: string;
  state: FileState;
  makes: string[];
  /** Markers that answered 0, in words. */
  absent: string[];
  /** Functions that answered 2 (there, another body). */
  differs: string[];
}
export interface DbCheck {
  files: FileCheck[];
  /** Never pasted, oldest first: paste in this order. */
  missing: FileCheck[];
  partly: FileCheck[];
  /** Change only data or permissions, so cannot be checked; newest first. */
  unchecked: FileCheck[];
  /** Everything they made was replaced by later files (so those decide). */
  replaced: number;
  /** Files found in by what they make (not in Supabase's own list). */
  found: number;
  recorded: number;
}

/** Every marker of every file Supabase's own list does not have, and which file each belongs to. */
export function markersToAsk(files: ManifestFile[], recorded: ReadonlySet<string>): { ask: Marker[]; owner: number[] } {
  const ask: Marker[] = [];
  const owner: number[] = [];
  files.forEach((f, i) => {
    if (recorded.has(f.version)) return;
    for (const m of f.markers) { ask.push(m); owner.push(i); }
  });
  return { ask, owner };
}

const where = (schema: string, name: string) => (schema === "public" ? name : `${schema}.${name}`);

/** One marker in words: "function ops_server_checkin", "column lessons.mic", "access rule "Admins read" on x". */
export function markerWords(m: Marker): string {
  const [k, s, a, b] = m;
  switch (k) {
    case "f": case "fx": return `function ${where(s, a)}`;
    case "fc": return `the change to function ${where(s, a)}`;
    case "t": return `table ${where(s, a)}`;
    case "v": return `view ${where(s, a)}`;
    case "i": return `index ${where(s, a)}`;
    case "c": return `column ${where(s, a)}.${b}`;
    case "tr": return `trigger ${b} on ${where(s, a)}`;
    case "p": return `access rule "${b}" on ${where(s, a)}`;
    case "ty": return `type ${where(s, a)}`;
    case "e": return `value '${b}' of ${where(s, a)}`;
    default: return m.join(" ");
  }
}

/** The check, from the manifest, Supabase's own list and ops_schema_check's answers to markersToAsk(...).ask. */
export function assessDb(files: ManifestFile[], recorded: ReadonlySet<string>, answers: (number | null)[]): DbCheck {
  const { owner } = markersToAsk(files, recorded);
  const got: (number | null)[][] = files.map(() => []);
  owner.forEach((i, j) => got[i].push(answers[j] ?? null));
  const checks: FileCheck[] = files.map((f, i) => {
    const base = { file: f.file, version: f.version, makes: f.makes, absent: [] as string[], differs: [] as string[] };
    if (recorded.has(f.version)) return { ...base, state: "recorded" };
    if (!f.markers.length && (f.changes ?? 0) > 0) return { ...base, state: "replaced" };
    const known = f.markers.map((m, j) => ({ m, a: got[i][j] })).filter((x) => x.a === 0 || x.a === 1 || x.a === 2);
    if (!known.length) return { ...base, state: "unchecked" };
    const there = known.filter((x) => x.a === 1).length;
    const absent = known.filter((x) => x.a === 0).map((x) => markerWords(x.m));
    const differs = known.filter((x) => x.a === 2).map((x) => markerWords(x.m));
    const state: FileState = there === known.length ? "in" : there === 0 ? "missing" : "partly";
    return { ...base, state, absent, differs };
  });
  const by = (s: FileState) => checks.filter((c) => c.state === s);
  return {
    files: checks,
    missing: by("missing").sort((a, b) => a.file.localeCompare(b.file)),
    partly: by("partly").sort((a, b) => a.file.localeCompare(b.file)),
    unchecked: by("unchecked").sort((a, b) => b.file.localeCompare(a.file)),
    replaced: by("replaced").length,
    found: by("in").length,
    recorded: by("recorded").length,
  };
}

/** What a file adds, short: "ops_server_checkin, ops_lark_hand_to_server and 1 more". */
export function makesWords(makes: string[], max = 3): string {
  if (!makes.length) return "";
  if (makes.length <= max) return makes.length === 1 ? makes[0] : `${makes.slice(0, -1).join(", ")} and ${makes[makes.length - 1]}`;
  return `${makes.slice(0, max).join(", ")} and ${makes.length - max} more`;
}

/** A file's date from its name (UTC timestamp), e.g. "8 Dec". */
export function fileDay(version: string): string {
  const m = /^(\d{4})(\d{2})(\d{2})/.exec(version);
  if (!m) return "";
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${Number(m[3])} ${months[Number(m[2]) - 1] ?? ""}`;
}

/** Files that cannot be checked are listed only when recent: older ones were long since pasted or not needed. */
export const UNCHECKED_DAYS = 14;
export function recentUnchecked(check: DbCheck, now: number): FileCheck[] {
  const from = new Date(now - UNCHECKED_DAYS * 86400_000).toISOString().slice(0, 10).replace(/-/g, "");
  return check.unchecked.filter((f) => f.version.slice(0, 8) >= from);
}

export interface DbWords {
  level: "ok" | "act" | "wait" | "info";
  title: string;
  why: string;
  fix?: string;
}

/**
 * The line's words, for the owner (8 Dec 2026: no file names or counts in the headline). `auto`: the automatic update
 * applies database changes (its record, ops_migration_ledger, is there), so a missing file is on its way by itself
 * rather than for the owner to paste.
 */
export function dbCheckWords(check: DbCheck, auto = false, heldBack = false): DbWords {
  const n = check.missing.length;
  if (n && auto && heldBack) {
    return {
      level: "act",
      title: n === 1 ? "Database: 1 new change is held back" : `Database: ${n} new changes are held back`,
      why: "Automatic updates are held back, so new database changes have not gone in yet and the parts of the app that need them may fail. Please still don't paste anything by hand.",
      fix: "See the red Automatic updates warning to get updates moving again.",
    };
  }
  if (n && auto) {
    return {
      level: "wait",
      title: n === 1 ? "Database: a new change is going in by itself" : `Database: ${n} new changes are going in by themselves`,
      why: "Database changes go in automatically about 10 minutes after they are made; until then the parts of the app that need them may not work. If this is still here in an hour, the Automatic updates line below says why. Please don't paste anything by hand.",
    };
  }
  if (n) {
    return {
      level: "act",
      title: n === 1 ? "Database: 1 change needs pasting" : `Database: ${n} changes need pasting`,
      why: n === 1
        ? "It was made, but it is not in the database, so the parts of the app that need it fail."
        : "They were made, but they are not in the database, so the parts of the app that need them fail.",
      fix: n === 1
        ? "Copy it, open the SQL editor, paste and press Run. Then press Check again."
        : "Copy each in this order (oldest first), paste it in the SQL editor and press Run. Then press Check again.",
    };
  }
  if (check.partly.length) {
    return {
      level: "ok",
      title: "Database: up to date",
      why: "A few parts were changed by hand later (the details are below, for a developer). Nothing to do unless something misbehaves.",
    };
  }
  return { level: "ok", title: "Database: up to date", why: "Every change is in." };
}

/** One partly-there file in words. */
export function partlyWords(f: FileCheck): string {
  const parts: string[] = [];
  if (f.absent.length) parts.push(`not there: ${makesWords(f.absent, 4)}`);
  if (f.differs.length) parts.push(`another version in the database: ${makesWords(f.differs, 4)}`);
  const what = parts.join("; ");
  return f.absent.length
    ? `Most of it is in, but ${what}. Pasting it again runs the whole file again.`
    : `It is in, but ${what}. It was probably changed by hand or by a later fix, so nothing needs doing unless that part misbehaves.`;
}
