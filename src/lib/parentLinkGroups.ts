/**
 * Admin > Fix it, "Parent report pages": the list grouped by family and by class, and what a bulk send sends (owner,
 * 10 Dec 2026: "group the parent report page by family and class, and add a bulk send for family and class"). Pure;
 * scripts/parentSignup.test.ts holds it. The rows are parent_links_overview's (20261210170000; the older answer of
 * 20261209230000 has no family id and no class list, and is grouped by the names it does carry).
 *
 * A bulk send is still one Zalo message per family, sent by the owner's own hand (the phone's share sheet): nothing
 * here sends by itself. Brothers and sisters go in ONE message, so a family is never written to twice.
 */

export interface LinkRow {
  student_id: string;
  full_name: string;
  family_id?: string | null;
  family_name: string | null;
  classes?: { id: string; name: string }[] | null;
  class_names: string | null;
  token: string | null;
  last_seen_at: string | null;
  phones: number;
  last_alert_at: string | null;
  has_account?: boolean | null;
  signed_phones?: number | null;
  last_signup_at?: string | null;
  link_full?: boolean | null;
  pin_set?: boolean | null;
  pin_locked?: boolean | null;
}

export interface LinkGroup {
  key: string;
  title: string;
  rows: LinkRow[];
  /** A real family or class (not the "no family" / "no class" remainder). */
  named: boolean;
}

const byName = (a: string, b: string) => a.localeCompare(b, "vi", { sensitivity: "base", numeric: true });

function familyKey(r: LinkRow): string | null {
  if (r.family_id) return `f:${r.family_id}`;
  const n = (r.family_name ?? "").trim();
  return n ? `n:${n.toLowerCase()}` : null;
}

/** Families by name, their children by name; children with no family on record last, as one group. */
export function byFamily(rows: LinkRow[]): LinkGroup[] {
  const groups = new Map<string, LinkGroup>();
  const none: LinkRow[] = [];
  for (const r of rows) {
    const key = familyKey(r);
    if (!key) { none.push(r); continue; }
    const g = groups.get(key) ?? { key, title: (r.family_name ?? "").trim() || "Family", rows: [], named: true };
    g.rows.push(r);
    groups.set(key, g);
  }
  const out = [...groups.values()].sort((a, b) => byName(a.title, b.title));
  for (const g of out) g.rows.sort((a, b) => byName(a.full_name, b.full_name));
  if (none.length) out.push({ key: "none", title: "No family on record", rows: none.sort((a, b) => byName(a.full_name, b.full_name)), named: false });
  return out;
}

function classesOf(r: LinkRow): { id: string; name: string }[] {
  if (Array.isArray(r.classes)) {
    return r.classes.filter((c) => c && typeof c.id === "string" && typeof c.name === "string" && c.name.trim());
  }
  // The older answer: the names only, joined with ", ".
  return (r.class_names ?? "").split(", ").map((n) => n.trim()).filter(Boolean).map((n) => ({ id: `n:${n.toLowerCase()}`, name: n }));
}

/** Classes by name; a child in two classes is listed under both; children in no class now last. */
export function byClass(rows: LinkRow[]): LinkGroup[] {
  const groups = new Map<string, LinkGroup>();
  const none: LinkRow[] = [];
  for (const r of rows) {
    const cs = classesOf(r);
    if (!cs.length) { none.push(r); continue; }
    for (const c of cs) {
      const g = groups.get(c.id) ?? { key: `c:${c.id}`, title: c.name.trim(), rows: [], named: true };
      g.rows.push(r);
      groups.set(c.id, g);
    }
  }
  const out = [...groups.values()].sort((a, b) => byName(a.title, b.title));
  for (const g of out) g.rows.sort((a, b) => byName(a.full_name, b.full_name));
  if (none.length) out.push({ key: "none", title: "No class now", rows: none.sort((a, b) => byName(a.full_name, b.full_name)), named: false });
  return out;
}

/**
 * The messages a bulk send makes: one per family, brothers and sisters together (in the order the rows came); a child
 * with no family on record is a message of their own.
 */
export function sendBatches(rows: LinkRow[]): LinkRow[][] {
  const at = new Map<string, number>();
  const out: LinkRow[][] = [];
  const seen = new Set<string>();
  for (const r of rows) {
    if (seen.has(r.student_id)) continue;
    seen.add(r.student_id);
    const key = familyKey(r);
    if (key && at.has(key)) { out[at.get(key)!].push(r); continue; }
    if (key) at.set(key, out.length);
    out.push([r]);
  }
  return out;
}

/** A family's message counts as opened only when every child in it has had their page opened. */
export function batchOpened(batch: LinkRow[]): boolean {
  return batch.length > 0 && batch.every((r) => !!r.last_seen_at);
}

/** "Anna", "Anna and Ben", "Anna, Ben and Chi". */
export function namesList(names: string[]): string {
  const n = names.map((x) => x.trim()).filter(Boolean);
  if (n.length <= 1) return n[0] ?? "";
  return `${n.slice(0, -1).join(", ")} and ${n[n.length - 1]}`;
}
