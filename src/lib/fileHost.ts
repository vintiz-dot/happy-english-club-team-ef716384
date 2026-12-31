/**
 * Which address the browser uses for the file service (5 Dec 2026).
 *
 * The file Worker has its own address (hec-files.<account>.workers.dev) and, since 5 Dec 2026, two more that hand
 * every request on to it inside Cloudflare (functions/hec-files): /hec-files on the school site and on the site's
 * pages.dev address. Measured from the school laptop that evening, on a Viettel mobile connection: 30 % of the
 * pings to the Worker's address were lost and one connection to it carried 0.2 to 1 Mbit/s, while the site's
 * pages.dev address and Cloudflare's speed test took 10 to 18 Mbit/s: the carrier sends each Cloudflare range by
 * its own route, and that evening the Worker's was the broken one. A Lark import that should take minutes did not
 * finish in hours.
 *
 * So on the school site the page TIMES a small upload to each address and uses the first in the list that is not
 * clearly slower than the quickest. The Worker's own address is first: where every route is fine nothing changes
 * (and a request by one of the others counts twice against the day's free allowance). The answer is kept for half
 * an hour, then measured again behind the scenes. An address that does not answer as the Worker (the function not
 * deployed yet: that path is then just the site) is never used. Anywhere else (previews, localhost) the page uses
 * the Worker's own address and measures nothing. Pure; tested by file-host.test.mjs.
 */
export const OWN_MOUNT = "/hec-files";
export const OWN_HOSTS: ReadonlySet<string> = new Set(["user.hanoienglish.com"]);
export const PAGES_ADDRESS = "https://happy-class-mate.pages.dev";
export const PROBE_BYTES = 256 * 1024;

export type WorkerPicker = (() => Promise<string>) & {
  reportFailure(badUrlOrBase?: string): void;
};

export interface PickerOptions {
  /** The page's origin and hostname (location.origin, location.hostname). */
  origin: string;
  hostname: string;
  /** The Worker's own address. */
  direct: string;
  /**
   * Milliseconds the Worker at this address took to take the test upload, or null when it did not answer as the
   * Worker in time. May throw (no network): the same as null.
   */
  probe(base: string): Promise<number | null>;
  now?(): number;
  /** How long a measurement stands. */
  keepMs?: number;
  /** How long "none answered" stands. */
  retryMs?: number;
  /** Told each choice (for the console; never shown to a teacher). */
  onPick?(base: string, ms: Record<string, number | null>): void;
}

/**
 * The addresses in order of preference: the Worker's own, the site's pages.dev address, the site's own. pages.dev
 * before the site: that evening it was clean on both kinds of internet address (IPv4 and IPv6, 10 to 15 Mbit/s,
 * no ping lost), while the site's own was clean only on IPv6 (12 Mbit/s; 0.7 and a quarter of the pings lost on
 * IPv4), and a browser picks the kind anew for every connection.
 */
export function addresses(origin: string, direct: string): string[] {
  return [...new Set([direct, `${PAGES_ADDRESS}${OWN_MOUNT}`, `${origin}${OWN_MOUNT}`])];
}

/**
 * The index of the address to use: the first that answered within one and a half times the quickest (plus a fifth
 * of a second, so that two good routes never swap on noise). None answered: the first.
 */
export function choose(ms: (number | null)[]): number {
  const got = ms.filter((v): v is number => typeof v === "number");
  if (got.length === 0) return 0;
  const limit = Math.min(...got) * 1.5 + 200;
  return ms.findIndex((v) => typeof v === "number" && v <= limit);
}

export function makeWorkerPicker({ origin, hostname, direct, probe, now = () => Date.now(), keepMs = 30 * 60_000, retryMs = 60_000, onPick }: PickerOptions): WorkerPicker {
  const list = addresses(origin, direct);
  const byLen = [...list].sort((a, b) => b.length - a.length);
  let chosen: string | null = null;
  let lastMs: (number | null)[] | null = null;
  const penalized = new Set<string>();
  let until = 0;
  let asking: Promise<string> | null = null;
  const ask = (base: string) => probe(base).then((ms) => (typeof ms === "number" && ms >= 0 ? ms : null), () => null);
  const measure = () => {
    if (asking) return asking;
    const run = (async () => {
      const ms = await Promise.all(list.map(ask));
      const next = list[choose(ms)];
      if (asking === run) {
        lastMs = ms;
        penalized.clear();
        chosen = next;
        until = now() + (ms.every((v) => v === null) ? retryMs : keepMs);
        try { onPick?.(chosen, Object.fromEntries(list.map((b, i) => [b, ms[i]]))); } catch { /* a note */ }
      }
      return chosen ?? next;
    })().finally(() => { if (asking === run) asking = null; });
    asking = run;
    return run;
  };
  const pick = function pick(): Promise<string> {
    if (!OWN_HOSTS.has(hostname)) return Promise.resolve(direct);
    if (chosen === null) return measure();
    if (now() >= until) void measure(); // measured again behind the scenes; this request goes by the last answer
    return Promise.resolve(chosen);
  } as WorkerPicker;
  pick.reportFailure = (badUrlOrBase?: string): void => {
    if (!OWN_HOSTS.has(hostname)) return;
    const bad = byLen.find((b) => typeof badUrlOrBase === "string" && badUrlOrBase.startsWith(b)) ?? chosen;
    if (!bad) return;
    penalized.add(bad);
    asking = null;
    const remaining = lastMs ? lastMs.map((v, i) => (penalized.has(list[i]) ? null : v)) : null;
    if (remaining && remaining.some((v) => v !== null)) {
      chosen = list[choose(remaining)];
      until = 0;
    } else {
      chosen = null;
      until = 0;
    }
  };
  return pick;
}
