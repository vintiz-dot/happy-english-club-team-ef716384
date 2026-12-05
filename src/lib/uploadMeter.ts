/**
 * How fast this computer is uploading files now (owner, 5 Dec 2026: "show upload speed on the lark uploads").
 * The file helper reports the bytes of every upload as they leave (`moved`, the browser's sender) and every upload
 * or part that LANDED (`sent`); the speed is what moved in the last few minutes. A part whose bytes were already
 * reported as they left (`how.live`) is not counted again when it lands. Pure (no browser), upload-meter.test.mjs.
 */
export const METER_WINDOW_MS = 5 * 60_000;

export function makeUploadMeter(now: () => number = () => Date.now()) {
  let events: { at: number; bytes: number }[] = [];
  const startedAt = now();
  let any = false;
  let last: { ms: number; proto: string | null; colo: string | null; bytes: number } | null = null;
  const trim = () => { const from = now() - METER_WINDOW_MS; events = events.filter((e) => e.at >= from); };
  return {
    sent(bytes: number, how?: { ms: number; proto: string | null; colo: string | null; live?: boolean }) {
      if (!(bytes > 0)) return;
      any = true;
      if (how) last = { ms: how.ms, proto: how.proto, colo: how.colo, bytes };
      if (!how?.live) events.push({ at: now(), bytes });
      trim();
    },
    /** Bytes that have just left on an upload still on its way. */
    moved(bytes: number) {
      if (!(bytes > 0)) return;
      any = true;
      events.push({ at: now(), bytes });
      trim();
    },
    /** The last upload that landed: how long it took and how it reached the file service (protocol, Cloudflare site). */
    last: () => last,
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

/** " · last part: 3.6 MB in 9 min 10 s by HTTP/3 through TPE" (what is known of it); "" before any. */
export function lastPartText(l: { ms: number; proto: string | null; colo: string | null; bytes: number } | null): string {
  if (!l) return "";
  const s = Math.max(1, Math.round(l.ms / 1000));
  const took = s < 90 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`;
  const by = l.proto ? ` by ${l.proto}` : "";
  const through = l.colo ? ` through ${l.colo}` : "";
  return ` · last part: ${(l.bytes / 1e6).toFixed(1)} MB in ${took}${by}${through}`;
}

export const uploadMeter = makeUploadMeter();
