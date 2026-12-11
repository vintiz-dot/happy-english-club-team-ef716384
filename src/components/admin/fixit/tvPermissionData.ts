/**
 * The read and the button behind the Fix it line for the reception TV's permission (TvPermissionCheck.tsx):
 * the one row of public.reception_tv_permission (20261211161500), or null before the table is in, and "Renew now"
 * (edge function reception-tv-permission). The TV's code itself is never read here: no browser can.
 */
import { supabase } from "@/integrations/supabase/client";
import { functionErrorMessage } from "@/lib/functionError";
import type { TvPermissionRow } from "@/lib/ops/tvPermissionCheck";
import { isMissingFunction } from "./data";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

export async function readTvPermission(): Promise<TvPermissionRow | null> {
  const { data, error } = await db.from("reception_tv_permission").select("code_at, renewed_at, renewed_by, tried_at, error, refused").limit(1);
  if (error) {
    if (isMissingFunction(error)) return null;
    throw new Error(String(error.message ?? error));
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const r: any = (data ?? [])[0];
  if (!r) return null;
  return {
    codeAt: r.code_at ?? null, renewedAt: r.renewed_at ?? null,
    renewedBy: r.renewed_by === "server" || r.renewed_by === "laptop" ? r.renewed_by : null,
    triedAt: r.tried_at ?? null, error: r.error ?? null, refused: !!r.refused,
  };
}

/** Asks the server to renew at once. Resolves with what to tell the admin when it did not work. */
export async function renewTvPermission(): Promise<{ ok: boolean; why?: string }> {
  const { data, error } = await supabase.functions.invoke("reception-tv-permission", { body: { action: "renew" } });
  if (error) return { ok: false, why: await functionErrorMessage(error) };
  if (data?.ok) return { ok: true };
  if (data?.waiting) return { ok: false, why: "The server has no code from the TV yet." };
  return { ok: false, why: String(data?.why ?? data?.error ?? "The renewal did not go through.") };
}
