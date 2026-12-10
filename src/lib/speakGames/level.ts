/**
 * Speaking games: how big a class's tasks are (bank.ts sizeFor), on the review quiz's 0-8 scale: 0 first words ...
 * 2 short sentences (Oxford Discover 1) ... 4 linked sentences (Oxford Discover 3, Reach Higher 3) ... 6 paragraphs
 * (IELTS Year 1). The games then find each CHILD's own level inside it (ladder.ts).
 *
 * `classLevel` is supabase/functions/_lib/quiz-level.ts `baseLevel`, copied (the browser cannot import that file):
 * the class's book label first, bounded by its ages. speak-games.test.mjs runs both on every class shape and fails
 * if they ever differ, so a change to one is a change to both.
 * Pure; imports nothing.
 */
export const DEFAULT_CLASS_LEVEL = 3;
const TOP = 8;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

function ageRange(v: unknown): [number, number] | null {
  const m = str(v).match(/(\d{1,2})\s*(?:-|–|to)\s*(\d{1,2})/);
  if (m) { const a = Number(m[1]), b = Number(m[2]); return a <= b ? [a, b] : [b, a]; }
  const one = str(v).match(/^(\d{1,2})\b/);
  return one ? [Number(one[1]), Number(one[1])] : null;
}

export function classLevel(curriculum: unknown, ages?: unknown): number {
  const book = str(curriculum);
  const n = Number(book.match(/(?:level|year)\s*(\d)/i)?.[1] ?? book.match(/\b(\d)\s*[AB]?\s*$/)?.[1] ?? NaN);
  const range = ageRange(ages);
  let level: number | null = null;
  if (/phonics/i.test(book)) level = 0;
  else if (/\blook\b/i.test(book) && Number.isFinite(n)) level = clamp(n, 0, TOP);
  else if (/oxford discover/i.test(book) && Number.isFinite(n)) level = clamp(n + 1, 0, TOP);
  else if (/reach higher/i.test(book) && Number.isFinite(n)) level = clamp(n + 1, 0, TOP);
  else if (/ielts/i.test(book)) level = 6;
  if (level === null && range) {
    const [lo] = range;
    level = lo <= 6 ? 0 : lo <= 8 ? 2 : lo <= 10 ? 3 : lo <= 13 ? 4 : 6;
  }
  if (level === null) return DEFAULT_CLASS_LEVEL;
  if (range) {
    const [lo, hi] = range;
    const cap = hi <= 6 ? 1 : hi <= 7 ? 2 : TOP;
    const floor = lo >= 14 ? 5 : lo >= 11 ? 3 : 0;
    level = clamp(level, floor, cap);
  }
  return level;
}

/** Classes still learning to read: the screen says every task aloud for them. */
export const readsAloud = (level: number) => level <= 2;
