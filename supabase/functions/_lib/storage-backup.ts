/** Pure parts of storage-backup (11 Dec 2026), shared with the Worker's check of the name. */

/** Where a Supabase Storage file is kept in the backup bucket. */
export function storageBackupKey(bucket: string, name: string): string {
  return `storage/${bucket}/${name}`;
}

/**
 * The files to copy this run, oldest first: as many as fit in `budget` bytes, and always at least the first one (a
 * file bigger than the budget is copied alone, or it would wait for ever).
 */
export function planBatch<T extends { bytes: number | null }>(files: T[], budget: number): T[] {
  const out: T[] = [];
  let used = 0;
  for (const f of files) {
    const b = Math.max(0, Number(f.bytes ?? 0));
    if (out.length > 0 && used + b > budget) break;
    out.push(f);
    used += b;
  }
  return out;
}
