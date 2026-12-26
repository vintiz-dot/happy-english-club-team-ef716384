/**
 * Resolves the Supabase base URL for browser requests.
 *
 * On Cloudflare Pages hosts (user.hanoienglish.com, user.hanoienglish.vip, *.happy-class-mate.pages.dev),
 * traffic routes through the same-origin Cloudflare Pages Function at /sb (functions/sb/[[path]].js)
 * to avoid Vietnam ISP TLS handshake stalls to *.supabase.co while preserving the exact same auth
 * localStorage key (so signed-in users are never logged out).
 *
 * Locally and in non-browser runtimes, falls back directly to VITE_SUPABASE_URL.
 */
export const PROXY_MOUNT = "/sb";

export const DIRECT_SUPABASE_URL: string =
  (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? "";

export function isCloudflareProxyHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return (
    h === "user.hanoienglish.com" ||
    h === "user.hanoienglish.vip" ||
    h.endsWith(".happy-class-mate.pages.dev")
  );
}

export function resolveSupabaseBaseUrl(
  directUrl: string,
  loc?: { origin: string; hostname: string } | null,
): string {
  if (loc && isCloudflareProxyHost(loc.hostname)) {
    return `${loc.origin}${PROXY_MOUNT}`;
  }
  return directUrl;
}

export function getSupabaseBaseUrl(): string {
  const loc = typeof window !== "undefined" ? window.location : null;
  return resolveSupabaseBaseUrl(DIRECT_SUPABASE_URL, loc);
}

/**
 * Closest Supabase Edge Function & Postgres region to Hanoi (AWS Singapore, ~38 ms from Vietnam,
 * co-located in the same data center as `aswgmbefikhsnhogtryv` Postgres).
 */
export const CLOSEST_EDGE_REGION = "ap-southeast-1";

/**
 * Appends `forceFunctionRegion=ap-southeast-1` to `/functions/v1/*` URLs when no region is specified.
 * Uses the query parameter supported natively by Supabase's Edge gateway so cross-origin local/preview
 * calls never trigger extra CORS header preflight failures on legacy functions.
 */
export function pinEdgeFunctionRegionUrl(
  rawUrl: string,
  region: string = CLOSEST_EDGE_REGION,
): string {
  if (!rawUrl || !rawUrl.includes("/functions/v1/")) return rawUrl;
  try {
    const base = typeof window !== "undefined" ? window.location.origin : "https://user.hanoienglish.com";
    const parsed = new URL(rawUrl, base);
    if (!parsed.pathname.includes("/functions/v1/")) return rawUrl;
    if (!parsed.searchParams.has("forceFunctionRegion")) {
      parsed.searchParams.set("forceFunctionRegion", region);
    }
    if (rawUrl.startsWith("/")) {
      return `${parsed.pathname}${parsed.search}${parsed.hash}`;
    }
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

export const withClosestEdgeRegion: typeof fetch = (input, init) => {
  if (typeof input === "string") {
    return fetch(pinEdgeFunctionRegionUrl(input), init);
  }
  if (typeof URL !== "undefined" && input instanceof URL) {
    return fetch(pinEdgeFunctionRegionUrl(input.toString()), init);
  }
  if (typeof Request !== "undefined" && input instanceof Request && input.url.includes("/functions/v1/")) {
    const pinned = pinEdgeFunctionRegionUrl(input.url);
    if (pinned !== input.url) {
      return fetch(new Request(pinned, input), init);
    }
  }
  return fetch(input as RequestInfo, init);
};

/**
 * Keeps Supabase Auth's storageKey tied to the direct project ref (e.g. sb-aswgmbefikhsnhogtryv-auth-token)
 * even when the client URL is the same-origin Cloudflare proxy, so existing sessions stay signed in.
 */
export function supabaseStorageKey(directUrl: string = DIRECT_SUPABASE_URL): string | undefined {
  try {
    const ref = new URL(directUrl).hostname.split(".")[0];
    return ref ? `sb-${ref}-auth-token` : undefined;
  } catch {
    return undefined;
  }
}
