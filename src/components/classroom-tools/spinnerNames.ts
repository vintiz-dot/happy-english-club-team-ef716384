/**
 * The Spinner's names, from a class (owner, 10 Dec 2026: "use the students' names in the spinner; if I open it
 * during a live lesson, pull the students present in the class").
 *
 * Pure: no React, no Supabase, so scripts/spinnerNames.test.ts checks it.
 *
 * Names (owner, 9 Dec 2026, class nicknames): the child picked is always shown by the full official name the
 * admin typed. A wedge has room for about twelve letters, so it carries the short name the class knows the
 * child by: a class nickname a teacher saved, else the nickname the admin put in brackets
 * ("Vũ Bảo Yến (Sushi)" -> "Sushi"), else the official name itself.
 */

export interface SpinnerStudent {
  id: string;
  /** The official name (students.full_name), shown when the child is picked. */
  name: string;
  /** What the wedge shows. */
  label: string;
  /** Optional profile picture / chosen preset URL from students.avatar_url. */
  avatarUrl?: string | null;
}

/** Where the names came from. */
export type SpinnerSource = "present" | "roster";

/** The short name for a wedge. */
export function wedgeLabel(fullName: string, classNicknames: string[] = []): string {
  const nick = classNicknames.map((n) => n.replace(/\s+/g, " ").trim()).find(Boolean);
  if (nick) return nick;
  const name = fullName.replace(/\s+/g, " ").trim();
  const bracket = name.match(/\(([^()]+)\)\s*$/);
  if (bracket && bracket[1].trim()) return bracket[1].trim();
  return name;
}

/** One entry per child, by official name, ready for the wheel. */
export function toSpinnerStudents(
  rows: { id: string; name: string | null | undefined; avatarUrl?: string | null }[],
  nicknames: Map<string, string[]> = new Map(),
): SpinnerStudent[] {
  const byId = new Map<string, SpinnerStudent>();
  for (const r of rows) {
    const name = (r.name ?? "").replace(/\s+/g, " ").trim();
    if (!r.id || !name || byId.has(r.id)) continue;
    byId.set(r.id, {
      id: r.id,
      name,
      label: wedgeLabel(name, nicknames.get(r.id) ?? []),
      ...(r.avatarUrl !== undefined ? { avatarUrl: r.avatarUrl } : {}),
    });
  }
  return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name, "vi"));
}

/** A mark that puts the child in the room. The register stores "Present" and "Late" (capitalised). */
export function inTheRoom(status: string | null | undefined): boolean {
  const s = String(status ?? "").toLowerCase();
  return s === "present" || s === "late";
}

/**
 * The children on the wheel now: the class's list less the ones the teacher took off. Taking a child off
 * holds even when the list is read again (a register marked mid-lesson must not put a picked child back).
 */
export function onTheWheel(students: SpinnerStudent[], takenOff: ReadonlySet<string>): SpinnerStudent[] {
  return students.filter((s) => !takenOff.has(s.id));
}

/** The line under the wheel that says whose names these are. */
export function sourceLine(source: SpinnerSource, live: boolean, count: number): string {
  const kids = `${count} ${count === 1 ? "child" : "children"}`;
  if (source === "present") return live ? `${kids} marked present in this lesson` : `${kids} marked present today`;
  return live
    ? `Register not marked yet: all ${kids} in the class. It switches to who is present once you mark it.`
    : `All ${kids} in the class`;
}
