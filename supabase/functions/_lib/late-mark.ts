/**
 * An attendance tap that was kept on a device while the server did not answer, and comes in late (bug audit B6,
 * 2 Jan 2027). It used to overwrite a mark somebody made after it.
 *
 * The device sends how LONG AGO the tap was made, never a time of day: a device whose clock is wrong still counts
 * the minutes right. Imports nothing, so scripts/pgtest/points-and-register-races.test.mjs runs it as it is.
 */

/** Taps nearer together than this are as good as simultaneous: the one that comes in counts, as always. */
export const SAME_MOMENT_MS = 30_000;

/** When the tap was made, by the server's clock. No age, an unreadable one or one from the future: now. */
export function madeAt(agoMs: number | null | undefined, now: number): number {
  return typeof agoMs === 'number' && Number.isFinite(agoMs) && agoMs > 0 ? now - agoMs : now;
}

/** The children whose mark a person saved after this tap was made: for them the late tap is left out. */
export function markedSince(
  stored: Array<{ student_id: string; marked_by: string | null; marked_at: string | null }>,
  made: number,
): Set<string> {
  const out = new Set<string>();
  for (const a of stored) {
    const at = a.marked_by && a.marked_at ? Date.parse(a.marked_at) : NaN;
    if (Number.isFinite(at) && at > made + SAME_MOMENT_MS) out.add(a.student_id);
  }
  return out;
}
