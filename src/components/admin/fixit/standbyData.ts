/** The read behind the Fix it backup database line (StandbyCheck.tsx): the one public.ops_standby row, or undefined before the table is in. */
import { supabase } from "@/integrations/supabase/client";
import type { StandbyRow } from "@/lib/ops/standbyCheck";
import { isMissingFunction } from "./data";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

export async function readStandby(): Promise<{ row: StandbyRow | null } | undefined> {
  const { data, error } = await db.from("ops_standby").select("state, behind_bytes, caught_up_at, copied_at, note, updated_at").maybeSingle();
  if (error) {
    if (isMissingFunction(error)) return undefined;
    throw new Error(String(error.message ?? error));
  }
  if (!data) return { row: null };
  return {
    row: {
      state: data.state,
      behindBytes: data.behind_bytes == null ? null : Number(data.behind_bytes),
      caughtUpAt: data.caught_up_at ?? null,
      copiedAt: data.copied_at ?? null,
      note: data.note ?? null,
      updatedAt: String(data.updated_at),
    },
  };
}
