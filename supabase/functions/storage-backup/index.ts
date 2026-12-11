/**
 * storage-backup: copy the files kept in Supabase Storage to the private backup bucket (outside review, 11 Dec 2026).
 *
 * The nightly database backup holds only the files' names; the files themselves (~414 MB in 139 files on 11 Dec 2026:
 * old class recordings, reception videos, homework videos, photos, avatars, resources) had no copy anywhere. Every
 * hour (pg_cron 'storage-backup', :41, migration 20261211193000) this copies the files not yet copied, or changed
 * since, oldest first, at most BUDGET_BYTES and BUDGET_MS a run, to R2 hec-backups under storage/<bucket>/<path>
 * through the hec-files Worker (PUT /v1/storage-backup, service key only). Nothing is ever deleted from the backup:
 * a file deleted here by mistake can be found there.
 *
 * It does nothing while a lesson is recording or a Lark upload is moving (the database server is small), and writes
 * one ops_storage_backup_runs row per run (Admin > Fix it, the backup line).
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.75.0";
import { runnerSecretMatches } from "../_lib/runner-secret.ts";
import { DEFAULT_FILES_WORKER } from "../_lib/file-store.ts";
import { planBatch, storageBackupKey } from "../_lib/storage-backup.ts";

/** A run copies at most this much (the first night: ~414 MB in about ten runs) and stops starting files after BUDGET_MS. */
const BUDGET_BYTES = 45 * 1024 * 1024;
const BUDGET_MS = 90_000;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  const url = Deno.env.get("SUPABASE_URL")!;
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const sb = createClient(url, key);
  if (!(await runnerSecretMatches(req, sb))) return json({ error: "Unauthorized" }, 401);
  const worker = Deno.env.get("HEC_FILES_URL") ?? DEFAULT_FILES_WORKER;
  const run = async (row: Record<string, unknown>) => {
    await sb.from("ops_storage_backup_runs").insert(row);
    return json(row);
  };

  const twoHoursAgo = new Date(Date.now() - 2 * 3600_000).toISOString();
  const halfHourAgo = new Date(Date.now() - 30 * 60_000).toISOString();
  const rec = await sb.from("class_recordings").select("id", { count: "exact", head: true })
    .in("status", ["recording", "uploading"]).gt("updated_at", twoHoursAgo);
  const lark = await sb.from("lark_raw_uploads").select("id", { count: "exact", head: true })
    .in("state", ["uploading", "processing"]).gt("updated_at", halfHourAgo);
  if ((rec.count ?? 0) > 0 || (lark.count ?? 0) > 0) {
    return await run({ copied: 0, bytes: 0, skipped: "A lesson was recording or a Lark upload was moving" });
  }

  const todo = await sb.rpc("ops_storage_backup_todo", { p_limit: 200 });
  if (todo.error) return await run({ copied: 0, bytes: 0, error: `Could not list the files: ${todo.error.message}`.slice(0, 500) });
  const all = (todo.data ?? []) as { bucket_id: string; name: string; bytes: number | null; updated_at: string }[];
  const batch = planBatch(all, BUDGET_BYTES);
  const t0 = Date.now();
  let copied = 0, bytes = 0;
  let error: string | null = null;
  for (const f of batch) {
    if (Date.now() - t0 > BUDGET_MS) break;
    try {
      const path = f.name.split("/").map(encodeURIComponent).join("/");
      const src = await fetch(`${url}/storage/v1/object/authenticated/${encodeURIComponent(f.bucket_id)}/${path}`, {
        headers: { Authorization: `Bearer ${key}`, apikey: key },
      });
      if (!src.ok || !src.body) throw new Error(`reading ${f.bucket_id}/${f.name}: ${src.status}`);
      const size = Number(src.headers.get("Content-Length") ?? f.bytes ?? NaN);
      if (!Number.isInteger(size) || size < 0) throw new Error(`reading ${f.bucket_id}/${f.name}: no size`);
      const put = await fetch(`${worker}/v1/storage-backup?key=${encodeURIComponent(storageBackupKey(f.bucket_id, f.name))}`, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${key}`, "x-hec-as": "service", "Content-Length": String(size),
          "Content-Type": src.headers.get("Content-Type") ?? "application/octet-stream",
        },
        body: src.body,
        // @ts-ignore: Deno needs this to send a stream
        duplex: "half",
      });
      if (!put.ok) throw new Error(`storing ${f.bucket_id}/${f.name}: ${put.status} ${(await put.text()).slice(0, 120)}`);
      const up = await sb.from("ops_storage_backups").upsert({
        bucket_id: f.bucket_id, name: f.name, bytes: size, object_updated_at: f.updated_at, copied_at: new Date().toISOString(),
      }, { onConflict: "bucket_id,name" });
      if (up.error) throw new Error(`noting ${f.bucket_id}/${f.name}: ${up.error.message}`);
      copied++;
      bytes += size;
    } catch (e) {
      error = String((e as Error)?.message ?? e).slice(0, 500);
      break; // tried again next hour, from the same file
    }
  }
  return await run({ copied, bytes, left_to_copy: Math.max(0, all.length - copied), error });
});
