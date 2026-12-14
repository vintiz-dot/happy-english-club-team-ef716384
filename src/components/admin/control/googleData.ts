/**
 * Live readers and interactive test/control calls for Google Cloud Run, Firebase Realtime Database,
 * and Cloudflare R2 (hec-files) inside Admin > System > Control center.
 *
 * Every read is time-bounded and works directly against Google Cloud / Firebase / Cloudflare,
 * so these cards keep reporting live status even if Supabase is temporarily slow or restarting.
 */
import { CLOUD_RUN_WORKER_URL, callCloudRunJson, generateCloudRunPdf } from "@/lib/cloudRunWorker";
import { FIREBASE_DB_URL, firebaseLiveRestUrl } from "@/lib/firebaseLive";
import { supabase } from "@/integrations/supabase/client";
import {
  WORKER_CAPABILITY_ORDER,
  type CloudRunHealth,
  type FilesWorkerHealth,
  type FirebaseLiveHealth,
  type WatchdogAnswer,
  type WorkerCapabilityKey,
} from "@/lib/ops/googleRelief";
import type { ParentEngagementRow } from "@/lib/ops/parentEngagement";

const HEC_FILES_HEALTH_URL = "https://hec-files.vintizfjes.workers.dev/healthz";

const emptyCapabilities = (): Record<WorkerCapabilityKey, boolean> => ({
  tts: false,
  r2_cache: false,
  ai_openai: false,
  ai_gemini: false,
  pdf: false,
  db_watchdog: false,
  firebase_rtdb: false,
});

/** Probes Google Cloud Run `/v1/health` directly (works even while Supabase is offline). */
export async function readCloudRunHealth(): Promise<CloudRunHealth> {
  if (!CLOUD_RUN_WORKER_URL) {
    return {
      configured: false,
      url: null,
      reachable: false,
      ms: null,
      checkedAt: new Date().toISOString(),
      service: null,
      capabilities: emptyCapabilities(),
      error: null,
    };
  }
  const t0 = performance.now();
  try {
    const res = await fetch(`${CLOUD_RUN_WORKER_URL}/v1/health`, {
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
    const ms = Math.round(performance.now() - t0);
    if (!res.ok) {
      return {
        configured: true,
        url: CLOUD_RUN_WORKER_URL,
        reachable: false,
        ms,
        checkedAt: new Date().toISOString(),
        service: null,
        capabilities: emptyCapabilities(),
        error: `Worker answered HTTP ${res.status}`,
      };
    }
    const body = (await res.json()) as {
      ok?: boolean;
      service?: string;
      capabilities?: Record<string, unknown>;
      tts_providers?: {
        primary?: string;
        fallback?: string | null;
        default_voice?: string;
        vietnamese_voice?: string;
      };
      now?: string;
    };
    const caps = emptyCapabilities();
    for (const k of WORKER_CAPABILITY_ORDER) {
      caps[k] = body?.capabilities?.[k] === true;
    }
    return {
      configured: true,
      url: CLOUD_RUN_WORKER_URL,
      reachable: body?.ok === true,
      ms,
      checkedAt: body?.now || new Date().toISOString(),
      service: body?.service || "hec-cloud-run-worker",
      capabilities: caps,
      ttsProviders: body?.tts_providers
        ? {
            primary: String(body.tts_providers.primary || "google-cloud-tts"),
            fallback: body.tts_providers.fallback ? String(body.tts_providers.fallback) : null,
            defaultVoice: body.tts_providers.default_voice,
            vietnameseVoice: body.tts_providers.vietnamese_voice,
          }
        : null,
      error: body?.ok === true ? null : "Unexpected worker response",
    };
  } catch (e) {
    return {
      configured: true,
      url: CLOUD_RUN_WORKER_URL,
      reachable: false,
      ms: null,
      checkedAt: new Date().toISOString(),
      service: null,
      capabilities: emptyCapabilities(),
      error: e instanceof Error ? e.message : "Request timed out",
    };
  }
}

/** Probes Firebase Realtime Database channels and verifies the root privacy lock (`401`). */
export async function readFirebaseLiveHealth(): Promise<FirebaseLiveHealth> {
  if (!FIREBASE_DB_URL) {
    return {
      configured: false,
      url: null,
      reachable: false,
      ms: null,
      checkedAt: new Date().toISOString(),
      rootLocked: null,
      defensePulse: null,
      tvNow: null,
      lastTestPing: null,
      error: null,
    };
  }
  const t0 = performance.now();
  const rootUrl = firebaseLiveRestUrl("hec_live");
  const defenseUrl = firebaseLiveRestUrl("hec_live/defense_monitor/pulse");
  const tvUrl = firebaseLiveRestUrl("hec_live/reception/tv_now");
  const pingUrl = firebaseLiveRestUrl("hec_live/arcade/control_center_ping");

  try {
    const [rootRes, defRes, tvRes, pingRes] = await Promise.all([
      fetch(rootUrl!, { cache: "no-store", signal: AbortSignal.timeout(7_000) }),
      fetch(defenseUrl!, { cache: "no-store", signal: AbortSignal.timeout(7_000) }),
      fetch(tvUrl!, { cache: "no-store", signal: AbortSignal.timeout(7_000) }),
      fetch(pingUrl!, { cache: "no-store", signal: AbortSignal.timeout(7_000) }),
    ]);
    const ms = Math.round(performance.now() - t0);
    const reachable = defRes.ok && tvRes.ok;
    const rootLocked = rootRes.status === 401 || rootRes.status === 403;

    const defData = defRes.ok ? ((await defRes.json().catch(() => null)) as Record<string, unknown> | null) : null;
    const tvData = tvRes.ok ? ((await tvRes.json().catch(() => null)) as Record<string, unknown> | null) : null;
    const pingData = pingRes.ok ? ((await pingRes.json().catch(() => null)) as Record<string, unknown> | null) : null;

    const tvInner = tvData?.tv_now && typeof tvData.tv_now === "object" ? (tvData.tv_now as Record<string, unknown>) : null;
    const tvTitlePair = Array.isArray(tvInner?.t) ? tvInner.t : null;
    const tvTitle = tvTitlePair ? String(tvTitlePair[0] || tvTitlePair[1] || "") || null : null;

    return {
      configured: true,
      url: FIREBASE_DB_URL,
      reachable,
      ms,
      checkedAt: new Date().toISOString(),
      rootLocked,
      defensePulse: defData
        ? {
            updatedAt: typeof defData.updated_at === "string" ? defData.updated_at : null,
            eventType: typeof defData.event_type === "string" ? defData.event_type : null,
            focused: typeof defData.focused === "boolean" ? defData.focused : null,
          }
        : null,
      tvNow: tvData
        ? {
            title: tvTitle,
            updatedAt: typeof tvData.tv_now_at === "string"
              ? tvData.tv_now_at
              : typeof tvData.last_seen_at === "string"
                ? tvData.last_seen_at
                : null,
          }
        : null,
      lastTestPing: pingData
        ? {
            pingId: typeof pingData.ping_id === "string" ? pingData.ping_id : null,
            updatedAt: typeof pingData.updated_at === "string" ? pingData.updated_at : null,
          }
        : null,
      error: reachable ? null : `Firebase answered HTTP ${defRes.status}`,
    };
  } catch (e) {
    return {
      configured: true,
      url: FIREBASE_DB_URL,
      reachable: false,
      ms: null,
      checkedAt: new Date().toISOString(),
      rootLocked: null,
      defensePulse: null,
      tvNow: null,
      lastTestPing: null,
      error: e instanceof Error ? e.message : "Could not reach Firebase",
    };
  }
}

/** Probes Cloudflare R2 file service (`hec-files/healthz`). */
export async function readFilesWorkerHealth(): Promise<FilesWorkerHealth> {
  const t0 = performance.now();
  try {
    const res = await fetch(HEC_FILES_HEALTH_URL, {
      cache: "no-store",
      signal: AbortSignal.timeout(7_000),
    });
    const ms = Math.round(performance.now() - t0);
    if (!res.ok) return { reachable: false, ms, versionAt: null, error: `HTTP ${res.status}` };
    const body = (await res.json().catch(() => null)) as { ok?: boolean; version?: { at?: string } } | null;
    return {
      reachable: body?.ok === true,
      ms,
      versionAt: body?.version?.at ?? null,
      error: body?.ok === true ? null : "Unexpected response",
    };
  } catch (e) {
    return {
      reachable: false,
      ms: null,
      versionAt: null,
      error: e instanceof Error ? e.message : "Unreachable",
    };
  }
}

/** Runs the external Google Cloud database watchdog on demand (safe daytime check; rescues only if DB is frozen). */
export async function runCloudRunWatchdog(): Promise<WatchdogAnswer> {
  const res = await callCloudRunJson<WatchdogAnswer>("/v1/cron/nightly-db-health", {}, { timeoutMs: 25_000 });
  if (!res) return { ok: false, error: "Could not reach the Google Cloud worker (check sign-in or worker status)." };
  return res;
}

/** Tests live neural TTS + Cloudflare R2 cache through Google Cloud Run. */
export async function testCloudRunVoice(): Promise<{
  ok: boolean;
  ms: number;
  cached?: boolean;
  provider?: string;
  url?: string;
  error?: string;
}> {
  const t0 = performance.now();
  const res = await callCloudRunJson<{ url?: string; cached?: boolean; provider?: string }>(
    "/v1/tts",
    { text: "Hello from Happy English Club. Everything is running smoothly.", pace: "normal" },
    { timeoutMs: 25_000 },
  );
  const ms = Math.round(performance.now() - t0);
  if (!res?.url) {
    return { ok: false, ms, error: "Voice test did not return an audio clip." };
  }
  return { ok: true, ms, cached: res.cached === true, provider: res.provider, url: res.url };
}

/** Generates and opens a real 1-page HEC status PDF directly from Google Cloud Run. */
export async function testCloudRunPdf(summaryLines: string[]): Promise<{ ok: boolean; ms: number; error?: string }> {
  const t0 = performance.now();
  const blob = await generateCloudRunPdf({
    title: "Happy English Club - System Status Check",
    subtitle: `Generated by Google Cloud Run at ${new Date().toLocaleString("en-GB", { timeZone: "Asia/Ho_Chi_Minh" })} Hanoi`,
    filename: "hec-system-check.pdf",
    sections: [
      {
        heading: "Backend Infrastructure Summary",
        bullets: summaryLines.length ? summaryLines : ["All systems checked from Admin > Control center."],
      },
    ],
  });
  const ms = Math.round(performance.now() - t0);
  if (!blob || !blob.size) {
    return { ok: false, ms, error: "PDF generator did not return a file." };
  }
  const url = URL.createObjectURL(blob);
  window.open(url, "_blank", "noopener,noreferrer");
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return { ok: true, ms };
}

/** Sends a harmless test pulse through Cloud Run -> Firebase Realtime Database to verify live delivery. */
export async function sendFirebaseTestPulse(): Promise<{ ok: boolean; pingId: string; ms: number; error?: string }> {
  const pingId = `ping_${Date.now().toString(36)}`;
  const t0 = performance.now();
  const res = await callCloudRunJson<{ ok?: boolean; skipped?: string }>(
    "/v1/live/pulse",
    { path: "hec_live/arcade/control_center_ping", data: { ping_id: pingId, source: "control-center" } },
    { timeoutMs: 12_000 },
  );
  const ms = Math.round(performance.now() - t0);
  if (!res?.ok) {
    return {
      ok: false,
      pingId,
      ms,
      error: res?.skipped ? "Firebase secret is not set on Cloud Run." : "Could not send live test pulse.",
    };
  }
  return { ok: true, pingId, ms };
}

/**
 * Reads per-family parent link engagement (total check-ins, 7d/30d check-ins, alerts, app sign-ins).
 * Uses the new `parent_engagement_overview()` RPC when installed, and gracefully falls back to
 * `parent_links_overview()` before migration 20261214013000 applies on merge.
 */
export async function readParentEngagement(): Promise<{
  rows: ParentEngagementRow[];
  hasDetailedCounts: boolean;
}> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = supabase as any;
  const primary = await db.rpc("parent_engagement_overview");
  if (!primary.error && Array.isArray(primary.data)) {
    return { rows: primary.data as ParentEngagementRow[], hasDetailedCounts: true };
  }
  const msg = String(primary.error?.message ?? "");
  const missingFn = /does not exist|schema cache|PGRST20[02]|42883/i.test(msg);
  if (!missingFn && primary.error) {
    throw new Error(msg || "Could not load parent engagement");
  }
  // Fallback before migration applies
  const legacy = await db.rpc("parent_links_overview");
  if (legacy.error) throw new Error(String(legacy.error.message ?? "Could not load parent links"));
  const rows: ParentEngagementRow[] = (Array.isArray(legacy.data) ? legacy.data : []).map(
    (r: Record<string, unknown>) => ({
      student_id: String(r.student_id ?? ""),
      full_name: String(r.full_name ?? "Student"),
      family_id: r.family_id ? String(r.family_id) : null,
      family_name: r.family_name ? String(r.family_name) : null,
      class_names: r.class_names ? String(r.class_names) : null,
      has_link: Boolean(r.token),
      link_created_at: null,
      first_seen_at: r.last_seen_at ? String(r.last_seen_at) : null,
      last_seen_at: r.last_seen_at ? String(r.last_seen_at) : null,
      open_count: r.last_seen_at ? 1 : 0,
      visits_7d: 0,
      visits_30d: 0,
      alert_phones: Number(r.phones ?? 0),
      signed_phones: Number(r.signed_phones ?? 0),
      app_sign_ins: Number(r.signed_phones ?? 0),
      last_signup_at: r.last_signup_at ? String(r.last_signup_at) : null,
      has_account: Boolean(r.has_account),
    }),
  );
  return { rows, hasDetailedCounts: false };
}
