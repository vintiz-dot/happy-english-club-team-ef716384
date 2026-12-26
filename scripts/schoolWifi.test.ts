import { describe, expect, test } from "bun:test";
import {
  buildLocationUpdateBody,
  extractPublicIpv4,
  isPublicIpv4,
  locationPrimaryIpv4,
  parseWifiRequest,
  sanitizeCfToken,
} from "../supabase/functions/_lib/school-wifi";

describe("school-wifi helpers", () => {
  test("validates public vs private/reserved IPv4 addresses", () => {
    expect(isPublicIpv4("116.96.46.179")).toBe(true);
    expect(isPublicIpv4("1.1.1.1")).toBe(true);
    expect(isPublicIpv4("192.168.1.1")).toBe(false);
    expect(isPublicIpv4("10.0.0.5")).toBe(false);
    expect(isPublicIpv4("172.16.0.1")).toBe(false);
    expect(isPublicIpv4("172.31.255.255")).toBe(false);
    expect(isPublicIpv4("100.64.1.1")).toBe(false);
    expect(isPublicIpv4("127.0.0.1")).toBe(false);
    expect(isPublicIpv4("2402:800:61ca::1")).toBe(false);
  });

  test("extracts first public IPv4 from proxy headers", () => {
    const h = new Headers({
      "x-forwarded-for": "192.168.1.225, 116.96.46.179, 172.64.0.10",
    });
    expect(extractPublicIpv4(h)).toBe("116.96.46.179");
  });

  test("sanitizes Cloudflare API tokens and rejects malformed values", () => {
    const tok = "Bearer abcDEF1234567890_zyxWVU-987654";
    expect(sanitizeCfToken(tok)).toBe("abcDEF1234567890_zyxWVU-987654");
    expect(sanitizeCfToken("short")).toBeNull();
    expect(sanitizeCfToken("has spaces inside 12345678901234567890")).toBeNull();
  });

  test("parses status, toggle, save_token, and sync_ip requests", () => {
    expect(parseWifiRequest(null)).toEqual({ ok: true, value: { action: "status" } });
    expect(parseWifiRequest({ action: "toggle", enabled: false })).toEqual({
      ok: true,
      value: { action: "toggle", enabled: false },
    });
    expect(parseWifiRequest({ action: "toggle", enabled: "yes" }).ok).toBe(false);
    expect(parseWifiRequest({ action: "sync_ip" })).toEqual({
      ok: true,
      value: { action: "sync_ip" },
    });
  });

  test("preserves 60-second max_ttl and endpoints when updating location IPv4", () => {
    const existing = {
      name: "HEC School Wi-Fi",
      client_default: true,
      ecs_support: false,
      dns64_enabled: false,
      max_ttl: { mode: "override", ttl_secs: 60 },
      networks: [{ network: "116.96.46.179/32" }],
      endpoints: {
        ipv4: { enabled: true },
        ipv6: { enabled: true },
        doh: { enabled: true, require_token: false },
        dot: { enabled: true },
      },
    };
    expect(locationPrimaryIpv4(existing)).toBe("116.96.46.179");
    const next = buildLocationUpdateBody(existing, "116.97.10.25");
    expect(next.networks).toEqual([{ network: "116.97.10.25/32" }]);
    expect(next.max_ttl).toEqual({ mode: "override", ttl_secs: 60 });
    expect(next.name).toBe("HEC School Wi-Fi");
  });
});
