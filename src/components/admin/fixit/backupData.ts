/** The read behind the Fix it backup line (BackupCheck.tsx): the newest public.ops_backups rows, or null before the table is in. */
import { supabase } from "@/integrations/supabase/client";
import type { BackupRow } from "@/lib/ops/backupCheck";
import { isMissingFunction } from "./data";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

export async function readBackups(): Promise<BackupRow[] | null> {
  const { data, error } = await db.from("ops_backups").select("at, ok, bytes, error, run_url").order("at", { ascending: false }).limit(14);
  if (error) {
    if (isMissingFunction(error)) return null;
    throw new Error(String(error.message ?? error));
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (data ?? []).map((r: any) => ({ at: String(r.at), ok: !!r.ok, bytes: r.bytes == null ? null : Number(r.bytes), error: r.error ?? null, runUrl: r.run_url ?? null }));
}
