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
