/**
 * Who can read a lesson report in the app (UX audit, 12 Dec 2026). "Approve and share with families" makes the report
 * appear on each child's report page (/r/<token>), but a family sees it there only once the school has sent that page
 * and the family has opened it: on 11 Dec 2026 that was 3 children of 59. This says, for the lesson's class, how many
 * families have opened their child's page, so the approver knows before approving who will see it, and how many get a
 * phone alert.
 *
 * Pure. The rows are `parent_links_overview`'s (admin only; src/lib/parentLinkGroups.ts LinkRow): a child is in the class
 * when the row's `classes` holds it (the older answer, without `classes`, matches nothing, so nothing is said).
 * A family is the row's family id, else its family name, else the child alone. A family with two children in the
 * class counts as opened only when both pages were opened: each child's report is on that child's page.
 */

export interface ReachRow {
  student_id: string;
  family_id?: string | null;
  family_name?: string | null;
  classes?: { id: string; name: string }[] | null;
  last_seen_at?: string | null;
  phones?: number | null;
}

export interface ClassReach {
  /** families with a child in the class */
  families: number;
  /** of them, those who opened every one of their children's pages */
  opened: number;
  /** of them, those whose every child's page sends a phone alert */
  alerted: number;
}

function familyKey(r: ReachRow): string {
  if (r.family_id) return `f:${r.family_id}`;
  const name = (r.family_name ?? "").trim().toLowerCase();
  return name ? `n:${name}` : `s:${r.student_id}`;
}

/** The class's families and how many can see a report in the app; null when no child of the class is in the rows. */
export function classReach(rows: readonly ReachRow[] | null | undefined, classId: string | null | undefined): ClassReach | null {
  if (!classId) return null;
  const families = new Map<string, { opened: boolean; alerted: boolean }>();
  const seen = new Set<string>();
  for (const r of rows ?? []) {
    if (!r || !r.student_id || seen.has(r.student_id)) continue;
    if (!Array.isArray(r.classes) || !r.classes.some((c) => c && c.id === classId)) continue;
    seen.add(r.student_id);
    const key = familyKey(r);
    const f = families.get(key) ?? { opened: true, alerted: true };
    f.opened &&= !!r.last_seen_at;
    f.alerted &&= (Number(r.phones) || 0) > 0;
    families.set(key, f);
  }
  if (families.size === 0) return null;
  const all = [...families.values()];
  return { families: all.length, opened: all.filter((f) => f.opened).length, alerted: all.filter((f) => f.alerted).length };
}

/** The approver's line, and the words of the way to send the pages (null when every family has opened theirs). */
export function reachWords(r: ClassReach): { line: string; send: string | null } {
  const lead = "Families read reports on their child's report page.";
  const alerts = r.alerted === 0 ? "" : r.families === 1 ? ", and gets a phone alert" : `, and ${r.alerted} ${r.alerted === 1 ? "gets" : "get"} a phone alert`;
  if (r.opened === 0) {
    const none = r.families === 1 ? "The family in this class has not opened theirs yet." : "No family in this class has opened theirs yet.";
    return { line: `${lead} ${none}`, send: r.families === 1 ? "Send the family their page" : "Send families their page" };
  }
  if (r.opened === r.families) {
    const all = r.families === 1 ? "The family in this class has opened theirs" : `All ${r.families} families in this class have opened theirs`;
    return { line: `${lead} ${all}${alerts}.`, send: null };
  }
  return { line: `${lead} ${r.opened} of ${r.families} families in this class ${r.opened === 1 ? "has" : "have"} opened theirs${alerts}.`, send: "Send the others their page" };
}
