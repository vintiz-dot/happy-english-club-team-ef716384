/** The readings behind the Fix it memory line's "last days" sentence: public.ops_db_memory_samples (20261210140000). */
import { supabase } from "@/integrations/supabase/client";
import { HISTORY_DAYS, type MemorySample } from "@/lib/ops/dbMemoryHistory";

/** Empty before the migration is in, or before the first reading. */
export async function readMemoryHistory(): Promise<MemorySample[]> {
  const since = new Date(Date.now() - HISTORY_DAYS * 86400_000).toISOString();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase as any).from("ops_db_memory_samples")
    .select("at, swap_total, swap_free").gte("at", since).order("at", { ascending: true }).limit(500);
  if (error || !Array.isArray(data)) return [];
  return data.map((r: { at: string; swap_total: number; swap_free: number }) => ({ at: String(r.at), swapTotal: Number(r.swap_total), swapFree: Number(r.swap_free) }));
}
