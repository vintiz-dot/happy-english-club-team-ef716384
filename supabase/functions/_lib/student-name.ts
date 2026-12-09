/**
 * How AI-written text names a child (owner, 9 Dec 2026: "use the students full names ... nicknames used in
 * class ... doesn't replace the official admin created names").
 *
 * The model never writes the child's name itself. It writes NAME_TOKEN wherever it addresses the child, and
 * the official name (students.full_name, whole, as the admin typed it) goes in afterwards. The old rule took
 * the last word of the name, so "Cinamorol (Little Baby)" was greeted as "Baby".
 *
 * Class nicknames (public.student_nicknames, 20261210030000) are only for RECOGNISING a child in a
 * transcript, on a page or in a spoken command. They never replace the official name in anything a child or
 * family reads.
 */

export const NAME_TOKEN = "{{NAME}}";

/** The official name as shown: spaces tidied, nothing else changed. */
export function officialName(fullName: unknown): string {
  return String(fullName ?? "").replace(/\s+/g, " ").trim();
}

/** Put the official name where the model wrote the token (also the forms models drift to: {NAME}, [NAME]). */
export function withOfficialName(text: string, fullName: unknown): string {
  const name = officialName(fullName);
  return String(text ?? "").replace(/\{\{\s*NAME\s*\}\}|\{\s*NAME\s*\}|\[\s*NAME\s*\]/g, name);
}

/** Nicknames as stored: trimmed, no blanks, no repeats (case-insensitive), never the official name itself. */
export function cleanNicknames(rows: unknown, fullName: unknown): string[] {
  const official = officialName(fullName).toLowerCase();
  const seen = new Set<string>();
  const out: string[] = [];
  for (const r of Array.isArray(rows) ? rows : []) {
    const n = officialName(typeof r === "string" ? r : (r as { nickname?: unknown })?.nickname);
    const k = n.toLowerCase();
    if (!n || k === official || seen.has(k)) continue;
    seen.add(k);
    out.push(n);
  }
  return out;
}
