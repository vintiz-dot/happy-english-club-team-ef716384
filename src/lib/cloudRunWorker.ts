/**
 * Client router for the HEC Google Cloud Run Worker (`VITE_CLOUD_RUN_WORKER_URL`).
 *
 * When configured, offloads heavy TTS audio generation, long-running AI tasks, and
 * PDF generation directly to Google Cloud Run (free tier: 2M requests/month) using
 * the signed-in user's Supabase JWT.
 *
 * When unset or temporarily unreachable, callers automatically fall back to the
 * existing Supabase Edge Function so the app never breaks before Cloud Run is wired up.
 */
import { supabase } from "@/integrations/supabase/client";

const RAW_WORKER_URL =
  typeof import.meta !== "undefined" && import.meta.env
    ? String((import.meta.env as Record<string, string | undefined>).VITE_CLOUD_RUN_WORKER_URL || "").trim()
    : "";

export function normalizeCloudRunUrl(raw: string): string | null {
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!trimmed) return null;
  if (!/^https:\/\/[a-z0-9.-]+$/i.test(trimmed)) return null;
  return trimmed;
}

export const CLOUD_RUN_WORKER_URL = normalizeCloudRunUrl(RAW_WORKER_URL);

export function isCloudRunWorkerEnabled(): boolean {
  return CLOUD_RUN_WORKER_URL !== null;
}

/** Sends an authenticated JSON POST to the Google Cloud Run worker. Returns null on failure so callers can fall back. */
export async function callCloudRunJson<T = unknown>(
  endpointPath: string,
  body: Record<string, unknown>,
  opts: { timeoutMs?: number; baseUrl?: string | null } = {},
): Promise<T | null> {
  const base = opts.baseUrl ?? CLOUD_RUN_WORKER_URL;
  if (!base) return null;
  try {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return null;
    const cleanPath = endpointPath.startsWith("/") ? endpointPath : `/${endpointPath}`;
    const res = await fetch(`${base}${cleanPath}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(opts.timeoutMs ?? 25_000),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

/** Downloads a generated PDF Blob directly from the Google Cloud Run worker. */
export async function generateCloudRunPdf(
  doc: {
    title: string;
    subtitle?: string;
    filename?: string;
    sections: Array<{ heading?: string; paragraphs?: string[]; bullets?: string[] }>;
  },
  opts: { timeoutMs?: number; baseUrl?: string | null } = {},
): Promise<Blob | null> {
  const base = opts.baseUrl ?? CLOUD_RUN_WORKER_URL;
  if (!base) return null;
  try {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return null;
    const res = await fetch(`${base}/v1/pdf`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(doc),
      signal: AbortSignal.timeout(opts.timeoutMs ?? 30_000),
    });
    if (!res.ok) return null;
    return await res.blob();
  } catch {
    return null;
  }
}
