/** The read behind the Fix it backup line (BackupCheck.tsx): the newest public.ops_backups rows, or null before the table is in. */
import { supabase } from "@/integrations/supabase/client";
import type { BackupRow, FilesBackup } from "@/lib/ops/backupCheck";
import { isMissingFunction } from "./data";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

export async function readBackups(): Promise<BackupRow[] | null> {
  // "*": made_by (20261210130000) may not be in yet when the site is; an older database simply has no such column.
  const { data, error } = await db.from("ops_backups").select("*").order("at", { ascending: false }).limit(14);
  if (error) {
    if (isMissingFunction(error)) return null;
    throw new Error(String(error.message ?? error));
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (data ?? []).map((r: any) => ({
    at: String(r.at), ok: !!r.ok, bytes: r.bytes == null ? null : Number(r.bytes), error: r.error ?? null, runUrl: r.run_url ?? null,
    madeBy: r.made_by === "server" || r.made_by === "github" ? r.made_by : null,
    restore: r.restore && typeof r.restore === "object" ? r.restore : null,
    gdrive: r.gdrive && typeof r.gdrive === "object" ? r.gdrive : null,
  }));
}

/** The stored files' backup (ops_storage_backup_status, 20261211193000), or null before it is in. */
export async function readFilesBackup(): Promise<FilesBackup | null> {
  const { data, error } = await db.rpc("ops_storage_backup_status");
  if (error) {
    if (isMissingFunction(error)) return null;
    throw new Error(String(error.message ?? error));
  }
  return data ?? null;
}
