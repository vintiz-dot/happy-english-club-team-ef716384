/** The reads behind the Fix it memory line (DbMemoryCheck.tsx): edge function ops-db-memory, and the newest nightly restart. */
import { supabase } from "@/integrations/supabase/client";
import type { DbMemory, RestartRow } from "@/lib/ops/dbMemoryCheck";

export async function readDbMemory(): Promise<DbMemory | null> {
  const { data, error } = await supabase.functions.invoke("ops-db-memory", { method: "POST", body: {} });
  if (error || !data?.memory) return null;
  return data.memory as DbMemory;
}

/** Null before migration 20261210090000 is in, or before the first night. */
export async function readLastRestart(): Promise<RestartRow | null> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase as any).from("ops_db_restarts").select("at, outcome, detail").order("at", { ascending: false }).limit(1);
  if (error || !data?.length) return null;
  return { at: String(data[0].at), outcome: data[0].outcome, detail: data[0].detail ?? null };
}
