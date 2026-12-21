/** The read behind the Fix it backup line (BackupCheck.tsx): the newest public.ops_backups rows, or null before the table is in. */
import { supabase } from "@/integrations/supabase/client";
import type { BackupRow, FilesBackup, GdriveConfigStatus } from "@/lib/ops/backupCheck";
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

/** Redacted Google Drive backup credential status (ops_gdrive_backup_status, 20261221044000), or null before migrated. */
export async function readGdriveConfig(): Promise<GdriveConfigStatus | null> {
  const { data, error } = await db.rpc("ops_gdrive_backup_status");
  if (error) {
    if (isMissingFunction(error)) return null;
    throw new Error(String(error.message ?? error));
  }
  return (data ?? null) as GdriveConfigStatus | null;
}

export interface SaveGdriveConfigInput {
  mode: "off" | "oauth" | "sa";
  ageRecipient?: string | null;
  ageKey?: string | null;
  clearAgeKey?: boolean;
  verifyOnBackup?: boolean;
  clientId?: string | null;
  clientSecret?: string | null;
  refreshToken?: string | null;
  folderId?: string | null;
  saJson?: string | null;
  sharedDriveId?: string | null;
}

export async function saveGdriveConfig(input: SaveGdriveConfigInput): Promise<GdriveConfigStatus> {
  const { data, error } = await db.rpc("ops_gdrive_backup_save", {
    p_mode: input.mode,
    p_age_recipient: input.ageRecipient ?? null,
    p_age_key: input.ageKey ?? null,
    p_clear_age_key: input.clearAgeKey ?? false,
    p_verify_on_backup: input.verifyOnBackup ?? false,
    p_client_id: input.clientId ?? null,
    p_client_secret: input.clientSecret ?? null,
    p_refresh_token: input.refreshToken ?? null,
    p_folder_id: input.folderId ?? null,
    p_sa_json: input.saJson ?? null,
    p_shared_drive_id: input.sharedDriveId ?? null,
  });
  if (error) {
    if (isMissingFunction(error)) {
      throw new Error("The Google Drive settings database update is still going in; try again in a few minutes.");
    }
    throw new Error(String(error.message ?? error));
  }
  return data as GdriveConfigStatus;
}
