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
  level: "ok" | "act" | "info";
  title: string;
  why: string;
  fix?: string;
}

/** The headline for the database line. */
/**
 * The line's words. `auto`: the automatic deploy applies database updates (its record, ops_migration_ledger, is
 * there; 8 Dec 2026), so a missing file is on its way rather than for the owner to paste.
 */
export function dbCheckWords(check: DbCheck, auto = false): DbWords {
  const n = check.missing.length;
  const parts = [`${check.recorded + check.found} files found in the database`];
  if (check.replaced) parts.push(`${check.replaced} replaced by later ones`);
  if (check.unchecked.length) parts.push(`${check.unchecked.length} change only data or permissions`);
  const checked = parts.join(", ");
  if (n && auto) {
    return {
      level: "act",
      title: n === 1 ? "1 database update from main is not in yet" : `${n} database updates from main are not in yet`,
      why: "Database updates are applied automatically once main's checks pass, about 10 minutes after a merge. Until then the parts of the app that need them may fail.",
      fix: "Press Check again in a few minutes. If it is still missing after that, the Automatic deploys line below says why. Do not paste it by hand unless that line says to: the deploy would then try to apply it again.",
    };
  }
  if (n) {
    return {
      level: "act",
      title: n === 1 ? "1 database update from main is not pasted yet" : `${n} database updates from main are not pasted yet`,
      why: n === 1
        ? "It was merged, but what it adds is not in the database, so the parts of the app that need it fail."
        : "They were merged, but what they add is not in the database, so the parts of the app that need them fail.",
      fix: n === 1
        ? "Copy it, open the SQL editor, paste and press Run. Then press Check again."
        : "Copy each in this order (oldest first), paste it in the SQL editor and press Run. Then press Check again.",
    };
  }
  if (check.partly.length) {
    return {
      level: "info",
      title: "Every update from main is in the database, but some only partly",
      why: `${checked}. The list below says what is not there.`,
    };
  }
  return { level: "ok", title: "Every database update from main is in", why: `${checked}.` };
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
