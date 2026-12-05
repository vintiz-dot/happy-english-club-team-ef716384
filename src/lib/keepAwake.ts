/**
 * Keep the computer awake while work that nobody needs to watch is still going (owner, 5 Dec 2026: "the teacher has
 * to go after 20 mins max of the class"). The teacher may leave while the Lark mics upload and the recording's last
 * pieces are sent; this holds a Screen Wake Lock so the laptop does not fall asleep (and pause the upload) on its
 * own. It cannot stop a closed lid, a shut-down or a closed browser: the words on screen say so.
 *
 * Several reasons can hold it at once ("lark-import", "recorder-saving"); it is let go when none is left. The browser
 * drops a wake lock when the page is hidden; it is asked for again when the page is visible. Chrome and Edge only
 * (Safari 16.4+ too); elsewhere this does nothing.
 *
 * On the classroom laptop's desktop app (classroom-laptop/, src/lib/desktop.ts) every reason is also handed to the
 * app, which keeps Windows itself awake (and running in the tray with the window closed) until it is let go.
 */
import { desktopBusy } from "./desktop";

type Sentinel = { release(): Promise<void>; addEventListener?(t: "release", f: () => void): void };
type WakeLockApi = { request(type: "screen"): Promise<Sentinel> };

const reasons = new Set<string>();
let lock: Sentinel | null = null;
let asking = false;
let hooked = false;

const api = (): WakeLockApi | null =>
  typeof navigator !== "undefined" ? ((navigator as unknown as { wakeLock?: WakeLockApi }).wakeLock ?? null) : null;
const visible = () => typeof document === "undefined" || document.visibilityState === "visible";

async function sync() {
  if (reasons.size === 0) {
    const l = lock;
    lock = null;
    if (l) await l.release().catch(() => {});
    return;
  }
  const wl = api();
  if (!wl || lock || asking || !visible()) return;
  asking = true;
  try {
    const l = await wl.request("screen");
    l.addEventListener?.("release", () => { if (lock === l) lock = null; });
    lock = l;
    if (reasons.size === 0) void sync();
  } catch { /* refused (battery saver, hidden page): asked again on the next change or when visible */ }
  finally { asking = false; }
}

/** Hold (on = true) or let go of the wake lock for one reason. */
export function keepAwake(reason: string, on: boolean): void {
  if (on) reasons.add(reason); else reasons.delete(reason);
  desktopBusy(reason, on);
  if (!hooked && typeof document !== "undefined") {
    hooked = true;
    document.addEventListener("visibilitychange", () => { if (visible()) void sync(); });
  }
  void sync();
}

/** For the words on screen: is the computer being kept awake now? */
export const keptAwake = () => lock != null;
