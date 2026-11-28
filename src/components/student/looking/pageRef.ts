/**
 * A book-page reference as the child reads it. The teacher types `pages` freely: "42-43", "pp. 42-43", "set 4".
 * "p." goes in front only when the value starts with a digit, so "pp. 42-43" never becomes "p.pp. 42-43"
 * (R1-STUDENT-PAGES minor 19). Presentation only; the stored value is unchanged.
 */
export function pageRef(pages: unknown): string {
  const text = String(pages ?? "").trim();
  if (!text) return "";
  return /^\d/.test(text) ? `p.${text}` : text;
}
