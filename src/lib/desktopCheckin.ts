/**
 * The HEC Classroom app says which version it runs (Admin > Fix it, owner, 8 Dec 2026: "i need every fix available
 * through the app").
 *
 * Inside the app only (window.hecDesktop, src/lib/desktop.ts), while someone is signed in: on start and every 10
 * minutes the page calls ops_device_checkin (migration 20261208190000) with a random id this laptop keeps, the app's
 * version and whether the app has rclone. Fix it then shows each laptop's version beside the newest one published, and
 * when the app was last open. In an ordinary browser nothing here runs.
 *
 * A check-in never gets in the way: every error is swallowed and said once in the console. Before the migration is
 * pasted the call simply fails each time.
 */
export const CHECKIN_EVERY_MS = 10 * 60_000;
export const DEVICE_KEY = "hec-desktop-device-id";

type Store = Pick<Storage, "getItem" | "setItem">;

/** This laptop's id: made once and kept in the app's own storage; null when there is no storage to keep it in. */
export function deviceId(store: Store | null, make: () => string = () => crypto.randomUUID()): string | null {
  if (!store) return null;
  try {
    const had = store.getItem(DEVICE_KEY);
    if (had && /^[A-Za-z0-9-]{8,64}$/.test(had)) return had;
    const id = make();
    store.setItem(DEVICE_KEY, id);
    return store.getItem(DEVICE_KEY) === id ? id : null;
  } catch {
    return null;
  }
}

/** The app's version as the database takes it ("1.0.30"), else null. */
export function cleanVersion(v: unknown): string | null {
  const s = typeof v === "string" ? v.trim() : "";
  return /^[0-9A-Za-z.+-]{1,40}$/.test(s) ? s : null;
}

export interface CheckinDeps {
  device: string;
  version: string | null;
  detail: Record<string, unknown>;
  send: (device: string, version: string | null, detail: Record<string, unknown>) => PromiseLike<{ error: unknown } | null | undefined>;
  log?: (msg: string) => void;
  every?: number;
  timers?: { set: (fn: () => void, ms: number) => unknown; clear: (h: unknown) => void };
}

/** Check in now and every `every` ms; returns the stop. */
export function startCheckin(d: CheckinDeps): () => void {
  const timers = d.timers ?? { set: (fn, ms) => setInterval(fn, ms), clear: (h) => clearInterval(h as ReturnType<typeof setInterval>) };
  let said = false;
  let stopped = false;
  const once = async () => {
    if (stopped) return;
    try {
      const r = await d.send(d.device, d.version, d.detail);
      if (r && r.error) throw r.error;
      said = false;
    } catch (e) {
      if (!said) {
        said = true;
        d.log?.(`[desktop] check-in not sent: ${String((e as { message?: string } | null)?.message ?? e).slice(0, 120)} (said once)`);
      }
    }
  };
  void once();
  const h = timers.set(() => { void once(); }, d.every ?? CHECKIN_EVERY_MS);
  return () => {
    stopped = true;
    timers.clear(h);
  };
}
