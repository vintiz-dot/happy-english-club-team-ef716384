/**
 * Which address the browser uses for the file service (5 Dec 2026).
 *
 * The file Worker has two addresses: its own (hec-files.<account>.workers.dev) and, since 5 Dec 2026, a path on the
 * school site (user.hanoienglish.com/hec-files). Measured from the school laptop that evening: one connection to
 * workers.dev carried 0.2 to 1 Mbit/s (a fifth of the pings to it were lost), one to the site's own address or to
 * Cloudflare's speed test 14 Mbit/s. The school's router shares its traffic between two internet lines by
 * destination, and that evening every connection to the Worker's address went out by the bad one: a Lark import
 * that should take minutes did not finish in hours.
 *
 * So on the school site the page TIMES a small upload (128 kB) to each address and uses the quicker one, the site's
 * own address when they are close (same origin: no extra permission request before each upload). The answer is kept
 * for ten minutes, then measured again behind the scenes. An address that does not answer as the Worker (the route
 * not deployed yet: that path is then just the site) is never used. Anywhere else (previews, localhost) the page
 * uses workers.dev. Pure; tested by file-host.test.mjs.
 */
export const OWN_MOUNT = "/hec-files";
export const OWN_HOSTS: ReadonlySet<string> = new Set(["user.hanoienglish.com"]);
export const PROBE_BYTES = 128 * 1024;

export interface PickerOptions {
  /** The page's origin and hostname (location.origin, location.hostname). */
  origin: string;
  hostname: string;
  /** The Worker's own address. */
  fallback: string;
  /**
   * Milliseconds the Worker at this address took to take the test upload, or null when it did not answer as the
   * Worker in time. May throw (no network): the same as null.
   */
  probe(base: string): Promise<number | null>;
  now?(): number;
  /** How long a measurement stands. */
  keepMs?: number;
  /** How long "neither answered" stands. */
  retryMs?: number;
  /** Told each choice (for the console; never shown to a teacher). */
  onPick?(base: string, ms: { own: number | null; fallback: number | null }): void;
}

/** The site's own address unless the Worker's is clearly quicker (under two thirds of the time) or the only one there. */
export function quicker(own: number | null, fallback: number | null): "own" | "fallback" {
  if (own === null) return "fallback";
  if (fallback === null) return "own";
  return fallback < own * (2 / 3) ? "fallback" : "own";
}

export function makeWorkerPicker({ origin, hostname, fallback, probe, now = () => Date.now(), keepMs = 10 * 60_000, retryMs = 60_000, onPick }: PickerOptions) {
  const own = `${origin}${OWN_MOUNT}`;
  let chosen: string | null = null;
  let until = 0;
  let asking: Promise<string> | null = null;
  const ask = (base: string) => probe(base).then((ms) => (typeof ms === "number" && ms >= 0 ? ms : null), () => null);
  const measure = () => (asking ??= (async () => {
    const [o, f] = await Promise.all([ask(own), ask(fallback)]);
    chosen = quicker(o, f) === "own" ? own : fallback;
    until = now() + (o === null && f === null ? retryMs : keepMs);
    try { onPick?.(chosen, { own: o, fallback: f }); } catch { /* a note */ }
    return chosen;
  })().finally(() => { asking = null; }));
  return function pick(): Promise<string> {
    if (!OWN_HOSTS.has(hostname)) return Promise.resolve(fallback);
    if (chosen === null) return measure();
    if (now() >= until) void measure(); // measured again behind the scenes; this request goes by the last answer
    return Promise.resolve(chosen);
  };
}
