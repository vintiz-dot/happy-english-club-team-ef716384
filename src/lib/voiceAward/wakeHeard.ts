/**
 * "HEC" heard (owner, 5 Dec 2026): the moment the on-device listener matches the
 * wake word, before the command is finished or checked. The provider announces
 * it; HecHeardBurst plays the animation on the teacher's own screen.
 *
 * In-memory, this browser only (never sent anywhere, never on the projector).
 * Pure: no imports.
 */
type Listener = (at: number) => void;

const listeners = new Set<Listener>();
let last = 0;

/** Ignore a second "HEC" inside this window, so one sentence plays one animation. */
export const WAKE_HEARD_GAP_MS = 1500;

/** Returns true when the animation should play (not a repeat inside the gap). */
export function announceWakeHeard(now: number = Date.now()): boolean {
  if (now - last < WAKE_HEARD_GAP_MS) return false;
  last = now;
  for (const l of [...listeners]) {
    try { l(now); } catch { /* one bad listener must not stop the others */ }
  }
  return true;
}

export function onWakeHeard(cb: Listener): () => void {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
}

/** Test helper. */
export function resetWakeHeard(): void {
  listeners.clear();
  last = 0;
}
