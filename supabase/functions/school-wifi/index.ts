/**
 * school-wifi: Admin bar control for the school Wi-Fi social media & YouTube DNS filter
 * powered by Cloudflare Zero Trust Gateway ("HEC Wi-Fi: Block YouTube & Social Media",
 * while keeping Zalo and Happy English Club allowed).
 *
 * Security:
 *   - `verify_jwt = true` in `supabase/config.toml` + `requireRole(req, sb, ["admin"], ..., { allowServiceRole: false })`.
 *   - Only signed-in HEC admins may read status, toggle blocking, sync the school's public IPv4,
 *     or save the one-time Cloudflare Zero Trust API token.
 *   - The Cloudflare token is stored only in `public.school_wifi_settings` (service_role only) or
 *     the `HEC_CLOUDFLARE_ZT_TOKEN` function secret, and is NEVER returned to the browser.
 */
import { requireRole, serviceClient } from "../_lib/auth.ts";
import {
  buildLocationUpdateBody,
  DEFAULT_ALLOW_RULE_ID,
  DEFAULT_BLOCK_RULE_ID,
  DEFAULT_CF_ACCOUNT_ID,
  DEFAULT_LOCATION_ID,
  DEFAULT_SCHOOL_IPV4,
  extractPublicIpv4,
  locationPrimaryIpv4,
  parseWifiRequest,
   sanitizeCfToken,
  WIFI_DNS_ENDPOINTS,
} from "../_lib/school-wifi.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const CF_API = "https://api.cloudflare.com/client/v4";
const CF_TIMEOUT_MS = 9_000;

interface SettingsRow {
  cf_api_token: string | null;
  account_id: string;
  location_id: string;
  allow_rule_id: string;
  block_rule_id: string;
  blocking_enabled: boolean;
  school_ipv4: string | null;
  updated_at: string | null;
}

const DEFAULT_ROW: SettingsRow = {
  cf_api_token: null,
  account_id: DEFAULT_CF_ACCOUNT_ID,
  location_id: DEFAULT_LOCATION_ID,
  allow_rule_id: DEFAULT_ALLOW_RULE_ID,
  block_rule_id: DEFAULT_BLOCK_RULE_ID,
  blocking_enabled: true,
  school_ipv4: DEFAULT_SCHOOL_IPV4,
  updated_at: null,
};

async function readSettings(sb: ReturnType<typeof serviceClient>): Promise<{ row: SettingsRow; tableReady: boolean }> {
  const { data, error } = await sb
    .from("school_wifi_settings")
    .select("*")
    .eq("id", true)
    .maybeSingle();

  if (error) {
    // Graceful fallback if deployed moments before apply-migrations finishes on merge.
    return { row: { ...DEFAULT_ROW }, tableReady: false };
  }
  if (!data) {
    return { row: { ...DEFAULT_ROW }, tableReady: true };
  }
  return {
    tableReady: true,
    row: {
      cf_api_token: typeof data.cf_api_token === "string" ? data.cf_api_token : null,
      account_id: data.account_id || DEFAULT_CF_ACCOUNT_ID,
      location_id: data.location_id || DEFAULT_LOCATION_ID,
      allow_rule_id: data.allow_rule_id || DEFAULT_ALLOW_RULE_ID,
      block_rule_id: data.block_rule_id || DEFAULT_BLOCK_RULE_ID,
      blocking_enabled: typeof data.blocking_enabled === "boolean" ? data.blocking_enabled : true,
      school_ipv4: data.school_ipv4 || DEFAULT_SCHOOL_IPV4,
      updated_at: data.updated_at || null,
    },
  };
}

function activeToken(row: SettingsRow): { token: string | null; source: "env" | "db" | "none" } {
  const envTok = sanitizeCfToken(
    Deno.env.get("HEC_CLOUDFLARE_ZT_TOKEN") ?? Deno.env.get("CLOUDFLARE_ZERO_TRUST_TOKEN") ?? "",
  );
  if (envTok) return { token: envTok, source: "env" };
  const dbTok = sanitizeCfToken(row.cf_api_token ?? "");
  if (dbTok) return { token: dbTok, source: "db" };
  return { token: null, source: "none" };
}

async function cfRequest(
  token: string,
  method: "GET" | "POST" | "PUT" | "PATCH",
  path: string,
  body?: unknown,
): Promise<{ ok: boolean; status: number; result: any; errorMessage: string | null }> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), CF_TIMEOUT_MS);
  try {
    const res = await fetch(`${CF_API}${path}`, {
      method,
      signal: ctl.signal,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let parsed: any = null;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = null;
    }
    if (!res.ok || !parsed?.success) {
      const msg = Array.isArray(parsed?.errors) && parsed.errors[0]?.message
        ? String(parsed.errors[0].message)
        : `Cloudflare returned HTTP ${res.status}`;
      return { ok: false, status: res.status, result: null, errorMessage: msg };
    }
    return { ok: true, status: res.status, result: parsed.result, errorMessage: null };
  } catch (err) {
    const msg = err instanceof Error && err.name === "AbortError"
      ? "Cloudflare did not respond in time."
      : "Could not reach Cloudflare Gateway API.";
    return { ok: false, status: 504, result: null, errorMessage: msg };
  } finally {
    clearTimeout(timer);
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const sb = serviceClient();
  const gate = await requireRole(req, sb, ["admin"], corsHeaders, { allowServiceRole: false });
  if (gate instanceof Response) return gate;

  let rawBody: unknown = null;
  if (req.method !== "GET") {
    try {
      const text = await req.text();
      rawBody = text ? JSON.parse(text) : null;
    } catch {
      return json({ error: "Invalid JSON request body." }, 400);
    }
  }

  const parsed = parseWifiRequest(rawBody);
  if (!parsed.ok || !parsed.value) {
    return json({ error: parsed.error ?? "Invalid request." }, 400);
  }

  const callerIpv4 = extractPublicIpv4(req.headers);
  const { row, tableReady } = await readSettings(sb);
  const { token, source: tokenSource } = activeToken(row);

  const buildPayload = (overrides: {
    connected: boolean;
    blocking: boolean;
    schoolIpv4: string | null;
    liveVerified?: boolean;
    warning?: string | null;
  }) => ({
    connected: overrides.connected,
    tokenSource: overrides.connected ? tokenSource : "none",
    liveVerified: overrides.liveVerified ?? false,
    blocking: overrides.blocking,
    schoolIpv4: overrides.schoolIpv4 ?? row.school_ipv4 ?? DEFAULT_SCHOOL_IPV4,
    callerIpv4,
    ipMatchesCaller: Boolean(
      callerIpv4 && (overrides.schoolIpv4 ?? row.school_ipv4) && callerIpv4 === (overrides.schoolIpv4 ?? row.school_ipv4),
    ),
    dns: WIFI_DNS_ENDPOINTS,
    updatedAt: row.updated_at,
    warning: overrides.warning ?? null,
  });

  const cmd = parsed.value;

  if (cmd.action === "status") {
    if (!token) {
      return json(
        buildPayload({
          connected: false,
          blocking: row.blocking_enabled,
          schoolIpv4: row.school_ipv4,
          liveVerified: false,
        }),
      );
    }

    const [ruleRes, locRes] = await Promise.all([
      cfRequest(token, "GET", `/accounts/${row.account_id}/gateway/rules/${row.block_rule_id}`),
      cfRequest(token, "GET", `/accounts/${row.account_id}/gateway/locations/${row.location_id}`),
    ]);

    if (!ruleRes.ok) {
      return json(
        buildPayload({
          connected: false,
          blocking: row.blocking_enabled,
          schoolIpv4: row.school_ipv4,
          liveVerified: false,
          warning: `Cloudflare token check failed: ${ruleRes.errorMessage}`,
        }),
      );
    }

    const liveBlocking = Boolean(ruleRes.result?.enabled);
    const liveIp = locRes.ok ? (locationPrimaryIpv4(locRes.result) ?? row.school_ipv4) : row.school_ipv4;

    if (tableReady && (liveBlocking !== row.blocking_enabled || liveIp !== row.school_ipv4)) {
      await sb.from("school_wifi_settings").upsert({
        id: true,
        blocking_enabled: liveBlocking,
        school_ipv4: liveIp,
        updated_at: new Date().toISOString(),
      });
    }

    return json(
      buildPayload({
        connected: true,
        blocking: liveBlocking,
        schoolIpv4: liveIp,
        liveVerified: true,
      }),
    );
  }

  if (cmd.action === "save_token") {
    if (!tableReady) {
      return json(
        { error: "The database update for school_wifi_settings is still deploying. Please try again in a minute." },
        503,
      );
    }

    const checkGet = await cfRequest(
      cmd.token ?? "",
      "GET",
      `/accounts/${row.account_id}/gateway/rules/${row.block_rule_id}`,
    );
    if (!checkGet.ok) {
      return json(
        {
          error:
            `Cloudflare rejected this token (${checkGet.errorMessage}). Create an Account API Token with "Zero Trust: Edit" permission.`,
        },
        400,
      );
    }

    const currentEnabled = Boolean(checkGet.result?.enabled);
    // Verify write permission with an idempotent PATCH that keeps the current enabled state.
    const checkWrite = await cfRequest(
      cmd.token,
      "PATCH",
      `/accounts/${row.account_id}/gateway/rules/${row.block_rule_id}`,
      { enabled: currentEnabled },
    );
    if (!checkWrite.ok) {
      return json(
        {
          error:
            `This token can read Zero Trust, but cannot edit rules (${checkWrite.errorMessage}). Grant "Account → Zero Trust → Edit".`,
        },
        400,
      );
    }

    const locRes = await cfRequest(
      cmd.token,
      "GET",
      `/accounts/${row.account_id}/gateway/locations/${row.location_id}`,
    );
    const liveIp = locRes.ok ? (locationPrimaryIpv4(locRes.result) ?? row.school_ipv4) : row.school_ipv4;
    const nowIso = new Date().toISOString();

    const { error: saveErr } = await sb.from("school_wifi_settings").upsert({
      id: true,
      cf_api_token: cmd.token ?? "",
      blocking_enabled: currentEnabled,
      school_ipv4: liveIp,
      updated_by: gate.userId,
      updated_at: nowIso,
    });
    if (saveErr) {
      return json({ error: `Could not save token: ${saveErr.message}` }, 500);
    }

    row.updated_at = nowIso;
    return json({
      ...buildPayload({
        connected: true,
        blocking: currentEnabled,
        schoolIpv4: liveIp,
        liveVerified: true,
      }),
      tokenSource: "db",
    });
  }

  if (cmd.action === "toggle") {
    if (!token) {
      return json(
        {
          error: "Paste a one-time Cloudflare Zero Trust Edit token to control the Wi-Fi filter from the Admin bar.",
          code: "token_needed",
        },
        428,
      );
    }

    const patchRes = await cfRequest(
      token,
      "PATCH",
      `/accounts/${row.account_id}/gateway/rules/${row.block_rule_id}`,
      { enabled: Boolean(cmd.enabled) },
    );
    if (!patchRes.ok) {
      return json(
        { error: `Cloudflare Gateway could not update the rule: ${patchRes.errorMessage}` },
        502,
      );
    }

    const liveBlocking = Boolean(patchRes.result?.enabled ?? cmd.enabled);
    const nowIso = new Date().toISOString();
    if (tableReady) {
      await sb.from("school_wifi_settings").upsert({
        id: true,
        blocking_enabled: liveBlocking,
        updated_by: gate.userId,
        updated_at: nowIso,
      });
    }
    row.updated_at = nowIso;

    return json(
      buildPayload({
        connected: true,
        blocking: liveBlocking,
        schoolIpv4: row.school_ipv4,
        liveVerified: true,
      }),
    );
  }

  // cmd.action === "sync_ip"
  if (!token) {
    return json(
      {
        error: "Connect a Cloudflare Zero Trust Edit token first.",
        code: "token_needed",
      },
      428,
    );
  }
  if (!callerIpv4) {
    return json(
      { error: "Could not detect a public IPv4 address from your current connection." },
      400,
    );
  }

  const existingLoc = await cfRequest(
    token,
    "GET",
    `/accounts/${row.account_id}/gateway/locations/${row.location_id}`,
  );
  if (!existingLoc.ok) {
    return json(
      { error: `Could not read Cloudflare Gateway location: ${existingLoc.errorMessage}` },
      502,
    );
  }

  const updateBody = buildLocationUpdateBody(existingLoc.result, callerIpv4);
  const putLoc = await cfRequest(
    token,
    "PUT",
    `/accounts/${row.account_id}/gateway/locations/${row.location_id}`,
    updateBody,
  );
  if (!putLoc.ok) {
    return json(
      { error: `Could not update school Wi-Fi IP on Cloudflare: ${putLoc.errorMessage}` },
      502,
    );
  }

  const nowIso = new Date().toISOString();
  if (tableReady) {
    await sb.from("school_wifi_settings").upsert({
      id: true,
      school_ipv4: callerIpv4,
      updated_by: gate.userId,
      updated_at: nowIso,
    });
  }
  row.updated_at = nowIso;

  return json(
    buildPayload({
      connected: true,
      blocking: row.blocking_enabled,
      schoolIpv4: callerIpv4,
      liveVerified: true,
    }),
  );
});
