/**
 * How fast this computer is uploading files now (owner, 5 Dec 2026: "show upload speed on the lark uploads").
 * The file helper reports every upload or part that LANDED (bytes and when); the speed is what landed in the last
 * few minutes. A browser cannot see the bytes of a request still on its way, so a part counts when it is done:
 * with parts of a few MB the figure moves in steps. Pure (no browser), tested by upload-meter.test.mjs.
 */
export const METER_WINDOW_MS = 5 * 60_000;

export function makeUploadMeter(now: () => number = () => Date.now()) {
  let events: { at: number; bytes: number }[] = [];
  const startedAt = now();
  let any = false;
  const trim = () => { const from = now() - METER_WINDOW_MS; events = events.filter((e) => e.at >= from); };
  return {
    sent(bytes: number) {
      if (!(bytes > 0)) return;
      any = true;
      events.push({ at: now(), bytes });
      trim();
    },
    /** Bytes a second over the last few minutes (or since the page loaded, if that is sooner); null before any. */
    rate(): number | null {
      trim();
      if (!any) return null;
      const span = Math.max(30_000, Math.min(METER_WINDOW_MS, now() - startedAt));
      const sum = events.reduce((n, e) => n + e.bytes, 0);
      return sum / (span / 1000);
    },
  };
}

/** "0.42 Mbit/s" (one decimal from 1 up). */
export function mbitText(bytesPerSec: number): string {
  const m = (bytesPerSec * 8) / 1e6;
  return `${m >= 1 ? m.toFixed(1) : m.toFixed(2)} Mbit/s`;
}

/** "about 35 min left" / "about 2 h 10 min left"; null when the speed is 0 or unknown. */
export function timeLeftText(bytesLeft: number, bytesPerSec: number | null): string | null {
  if (!bytesPerSec || bytesPerSec <= 0 || !(bytesLeft > 0)) return null;
  const min = Math.max(1, Math.round(bytesLeft / bytesPerSec / 60));
  return min < 60 ? `about ${min} min left` : `about ${Math.floor(min / 60)} h ${min % 60} min left`;
}

export const uploadMeter = makeUploadMeter();
