/** The read behind the Fix it memory line (DbMemoryCheck.tsx): edge function ops-db-memory; null when it is not deployed or cannot read. */
import { supabase } from "@/integrations/supabase/client";
import type { DbMemory } from "@/lib/ops/dbMemoryCheck";

export async function readDbMemory(): Promise<DbMemory | null> {
  const { data, error } = await supabase.functions.invoke("ops-db-memory", { method: "POST", body: {} });
  if (error || !data?.memory) return null;
  return data.memory as DbMemory;
}
