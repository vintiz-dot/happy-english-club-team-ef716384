import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { isLocked, lockReason, parseProofRows, type ProofMap } from "@/lib/attendanceProof";

const EMPTY: ProofMap = new Map();

/**
 * Who has proof of being in this lesson (attendance_proof_for_session).
 *
 * A read that fails is an ERROR to react-query, not an empty answer (C8 lead, from C8-TCH's report): react-query then
 * keeps the last answer it had, so a dropped connection mid-lesson no longer drew a locked child as unlocked until a
 * read came back (the server refused the mark anyway; the screen said the opposite). With no answer yet at all,
 * including a database that does not have the function, nobody is locked and the screen behaves as it did before.
 */
export function useAttendanceProof(sessionId: string | null | undefined) {
  const q = useQuery({
    queryKey: ["attendance-proof", sessionId],
    enabled: !!sessionId,
    staleTime: 30_000,
    retry: false,
    queryFn: async (): Promise<ProofMap> => {
      const { data, error } = await (supabase as any).rpc("attendance_proof_for_session", { p_session_id: sessionId });
      if (error) throw error;
      return parseProofRows(data);
    },
  });
  const map = q.data ?? EMPTY;
  return {
    map,
    locked: (studentId: string) => isLocked(map, studentId),
    reason: (studentId: string) => lockReason(map, studentId),
  };
}
