/**
 * The Fix it memory line's reading with the time it was taken (owner, 10 Dec 2026: the line showed a reading from
 * before a restart and did not say so). Edge function ops-db-memory. Throws when there is no answer, so the line keeps
 * the last figures it had and says how old they are, instead of going blank or going stale in silence.
 */
import { supabase } from "@/integrations/supabase/client";
import type { DbMemory } from "@/lib/ops/dbMemoryCheck";

export interface DbMemoryReading { memory: DbMemory; at: string }

export async function readDbMemoryNow(): Promise<DbMemoryReading> {
  const { data, error } = await supabase.functions.invoke("ops-db-memory", { method: "POST", body: {} });
  if (error || !data?.memory) throw new Error("The database server's memory could not be read");
  const at = typeof data.at === "string" && Number.isFinite(Date.parse(data.at)) ? data.at : new Date().toISOString();
  return { memory: data.memory as DbMemory, at };
}
