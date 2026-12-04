/**
 * Fills {name} style placeholders. Its own module (C15 lead, A41): sign-in's BiLine needs only this, and importing it
 * from `copy/student.ts` put the whole student copy (46 kB) on the sign-in path. `copy/student.ts` re-exports it.
 */
export function fill(text: string, vars?: Record<string, string | number>): string {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (whole, k) => (k in vars ? String(vars[k]) : whole));
}
