/**
 * Pure helpers and defaults for `school-wifi` (Admin bar School Wi-Fi filter switch).
 * No Deno or network calls here so `scripts/schoolWifi.test.ts` can test everything directly.
 */

export const DEFAULT_CF_ACCOUNT_ID = "f677f0174394a2cc2bdd5db598551083";
export const DEFAULT_LOCATION_ID = "32151cf32e184fc8ae3b5f5f55ed5ce0";
export const DEFAULT_ALLOW_RULE_ID = "fd0802b1-43c5-431f-b91f-395ebd8f8e01";
export const DEFAULT_BLOCK_RULE_ID = "78c93f9c-4401-44a8-a2c8-6c7f480866b0";
export const DEFAULT_SCHOOL_IPV4 = "116.96.46.179";

export const WIFI_DNS_ENDPOINTS = {
  ipv4Primary: "172.64.36.1",
  ipv4Secondary: "172.64.36.2",
  ipv6: "2a06:98c1:54::83:80b6",
  dotHost: "hwrf7y1hwt.cloudflare-gateway.com",
  dohUrl: "https://hwrf7y1hwt.cloudflare-gateway.com/dns-query",
} as const;

export interface WifiAction {
  action: "status" | "toggle" | "save_token" | "sync_ip";
  enabled?: boolean;
  token?: string;
}

export interface ParsedWifiRequest {
  ok: boolean;
  value?: WifiAction;
  error?: string;
}

/** Checks whether an IPv4 address is a globally routable unicast public IPv4. */
export function isPublicIpv4(ip: string): boolean {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip.trim());
  if (!m) return false;
  const parts = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
  if (parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return false;
  const [a, b, c] = parts;
  if (a === 0 || a === 10 || a === 127) return false;
  if (a === 100 && b >= 64 && b <= 127) return false; // CGNAT RFC 6598
  if (a === 169 && b === 254) return false; // Link-local
  if (a === 172 && b >= 16 && b <= 31) return false; // RFC 1918
  if (a === 192 && b === 168) return false; // RFC 1918
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return false; // IETF / TEST-NET-1
  if (a === 198 && (b === 18 || b === 19)) return false; // Benchmarking
  if (a === 198 && b === 51 && c === 100) return false; // TEST-NET-2
  if (a === 203 && b === 0 && c === 113) return false; // TEST-NET-3
  if (a >= 224) return false; // Multicast & reserved
  return true;
}

/** Extracts the caller's public IPv4 from proxy headers, returning null if IPv6-only or private. */
export function extractPublicIpv4(headers: { get(name: string): string | null }): string | null {
  const candidates: string[] = [];
  const cfIp = headers.get("cf-connecting-ip");
  if (cfIp) candidates.push(cfIp);
  const xff = headers.get("x-forwarded-for");
  if (xff) {
    for (const part of xff.split(",")) candidates.push(part);
  }
  const realIp = headers.get("x-real-ip");
  if (realIp) candidates.push(realIp);

  for (const raw of candidates) {
    const cleaned = raw.trim().replace(/^::ffff:/i, "");
    if (isPublicIpv4(cleaned)) return cleaned;
  }
  return null;
}

/** Cleans and validates a Cloudflare API token string (never logged or echoed). */
export function sanitizeCfToken(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw.trim().replace(/^Bearer\s+/i, "").trim();
  if (!/^[A-Za-z0-9_-]{20,256}$/.test(cleaned)) return null;
  return cleaned;
}

/** Parses and validates the JSON request body for `school-wifi`. */
export function parseWifiRequest(body: unknown): ParsedWifiRequest {
  if (!body || typeof body !== "object") {
    return { ok: true, value: { action: "status" } };
  }
  const b = body as Record<string, unknown>;
  const act = typeof b.action === "string" ? b.action.trim() : "status";
  if (act === "status") {
    return { ok: true, value: { action: "status" } };
  }
  if (act === "toggle") {
    if (typeof b.enabled !== "boolean") {
      return { ok: false, error: "Expected boolean `enabled` for toggle." };
    }
    return { ok: true, value: { action: "toggle", enabled: b.enabled } };
  }
  if (act === "save_token") {
    const token = sanitizeCfToken(b.token);
    if (!token) {
      return { ok: false, error: "Please paste a valid Cloudflare API token." };
    }
    return { ok: true, value: { action: "save_token", token } };
  }
  if (act === "sync_ip") {
    return { ok: true, value: { action: "sync_ip" } };
  }
  return { ok: false, error: `Unknown action: ${act}` };
}

/** Reads the first configured `/32` IPv4 from a Cloudflare Gateway Location object. */
export function locationPrimaryIpv4(location: unknown): string | null {
  if (!location || typeof location !== "object") return null;
  const nets = (location as { networks?: unknown }).networks;
  if (!Array.isArray(nets)) return null;
  for (const item of nets) {
    const cidr = typeof (item as { network?: unknown })?.network === "string"
      ? (item as { network: string }).network.trim()
      : "";
    const ip = cidr.replace(/\/\d+$/, "");
    if (isPublicIpv4(ip)) return ip;
  }
  return null;
}

/**
 * Builds a safe `PUT /gateway/locations/{id}` payload that updates the school's IPv4 `/32`
 * while preserving `max_ttl` (60 s for fast switch toggles) and all active DNS endpoints.
 */
export function buildLocationUpdateBody(existing: Record<string, unknown> | null | undefined, ipv4: string) {
  const src = existing ?? {};
  const existingEndpoints = (src.endpoints && typeof src.endpoints === "object")
    ? (src.endpoints as Record<string, unknown>)
    : null;
  const existingMaxTtl = (src.max_ttl && typeof src.max_ttl === "object")
    ? (src.max_ttl as Record<string, unknown>)
    : { mode: "override", ttl_secs: 60 };

  return {
    name: typeof src.name === "string" && src.name.trim() ? src.name : "HEC School Wi-Fi",
    client_default: typeof src.client_default === "boolean" ? src.client_default : true,
    ecs_support: typeof src.ecs_support === "boolean" ? src.ecs_support : false,
    dns64_enabled: typeof src.dns64_enabled === "boolean" ? src.dns64_enabled : false,
    max_ttl: existingMaxTtl,
    networks: [{ network: `${ipv4}/32` }],
    endpoints: existingEndpoints ?? {
      ipv4: { enabled: true },
      ipv6: { enabled: true },
      doh: { enabled: true, require_token: false },
      dot: { enabled: true },
    },
  };
}
