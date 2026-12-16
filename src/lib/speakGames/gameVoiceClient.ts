import { useCallback, useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { GameVoiceLog, type GameVoiceStep } from "./gameVoiceLog";

function isMissingTable(err: { code?: string; message?: string } | null | undefined): boolean {
  const code = err?.code ?? "";
  const msg = err?.message ?? "";
  return code === "42P01" || code === "PGRST205" || /game_voice_tries/i.test(msg);
}

/**
 * React hook owning a batched `GameVoiceLog` writer for `public.game_voice_tries`.
 * Flushes automatically on tab hide / pagehide / unmount and stays silent if the table is not yet applied.
 */
export function useGameVoiceLog(userId: string | null | undefined) {
  const logRef = useRef<GameVoiceLog | null>(null);
  const tableMissingRef = useRef(false);

  useEffect(() => {
    tableMissingRef.current = false;
    if (!userId) {
      logRef.current = null;
      return;
    }
    const log = new GameVoiceLog({
      send: async (rows) => {
        if (tableMissingRef.current) return true;
        const { error } = await (supabase as any)
          .from("game_voice_tries")
          .insert(rows.map((r) => ({ ...r, user_id: userId })));
        if (error) {
          if (isMissingTable(error)) {
            tableMissingRef.current = true;
            return true;
          }
          return false;
        }
        return true;
      },
    });
    logRef.current = log;
    const onVis = () => {
      if (document.visibilityState === "hidden") void log.flush();
    };
    const onHide = () => {
      void log.flush();
    };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("pagehide", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pagehide", onHide);
      log.stop();
      if (logRef.current === log) logRef.current = null;
    };
  }, [userId]);

  const add = useCallback(
    (entry: {
      runId: string;
      step: GameVoiceStep;
      game: string;
      classId?: string | null;
      sessionId?: string | null;
      detail?: Record<string, unknown>;
    }) => {
      logRef.current?.add(entry);
    },
    [],
  );

  const flush = useCallback(() => {
    void logRef.current?.flush();
  }, []);

  return { add, flush };
}
