/**
 * "One tab per person runs the Lark uploads": the Web Lock behind it, for the page that asks.
 *
 * Why this is its own file (10 Dec 2026, Jupiter): the lock is held until the page closes, and a Web Lock is NOT
 * re-entrant: asked again by the very page that holds it, the browser answers "not available". The queue asks again
 * each time it starts itself again (queue.ts `tick`, when an upload holds the line without moving for two minutes;
 * and after a sign-out and sign-in in the same page). So the first such restart made the only window believe
 * "another tab of this browser is adding Lark mics": every upload showed "carry on there", nothing new could be
 * added, and transmitter 3's files for Jupiter sat on the transmitter for 15 minutes until the page was reloaded.
 *
 * Now the page remembers whose lock it holds, and says yes for it without asking the browser again.
 * Pure: the browser's LockManager is passed in (scripts/pgtest/lark-imports.test.mjs runs it with a stand-in that
 * behaves as the browser does).
 */
export interface LockManagerLike {
  request(name: string, options: { ifAvailable: boolean }, callback: (lock: unknown) => Promise<void> | undefined): Promise<unknown>;
}

export function makeTabLock(locks: () => LockManagerLike | null | undefined, name: (userId: string) => string) {
  /** The people whose lock THIS page holds (until it closes). */
  const held = new Set<string>();
  return async function tryLock(userId: string): Promise<boolean> {
    if (held.has(userId)) return true;
    const mgr = locks();
    // A browser without Web Locks: this page runs the queue (as before).
    if (!mgr?.request) return true;
    return new Promise<boolean>((resolve) => {
      void mgr.request(name(userId), { ifAvailable: true }, (lock) => {
        if (lock) held.add(userId);
        resolve(!!lock);
        return lock ? new Promise<void>(() => { /* held until this tab closes */ }) : undefined;
      }).catch(() => resolve(true));
    });
  };
}
