/** undo.ts bound to this browser: the signed-in person's own rows, and the taps this device still has to send. */
import { supabase } from "@/integrations/supabase/client";
import { readOutbox, waitingTaps } from "@/lib/classroomOutbox";
import { gotNoAnswer, outboxStorage, waitSignal } from "@/lib/classroomOutboxLive";
import type { UndoDeps } from "./undo";

export function undoDeps(userId: string): UndoDeps {
  return {
    async remove(ids) {
      const { data, error } = await supabase.from("point_transactions").delete().in("id", ids).eq("created_by", userId).select("id");
      return { ids: error ? [] : (data ?? []).map((r) => r.id), answered: !error || !gotNoAnswer(error) };
    },
    async stored(ids) {
      const { data, error } = await supabase.from("point_transactions").select("id").in("id", ids).abortSignal(waitSignal(8_000));
      return error ? null : (data ?? []).map((r) => r.id);
    },
    waitingHere(ids) {
      const waiting = new Set(waitingTaps(readOutbox(outboxStorage(), userId)).flatMap((t) => (t.kind === "points" ? t.pointRows.map((r) => r.id) : [])));
      return ids.filter((id) => waiting.has(id));
    },
  };
}
