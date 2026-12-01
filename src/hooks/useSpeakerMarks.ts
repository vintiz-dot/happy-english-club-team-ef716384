import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { NOBODY, presentChildren, stateOf, type SpeakerKind, type SpeakerState } from "@/lib/speakerMarks";

/**
 * Who's speaking: the reads and the two writes, shared by the board
 * (SpeakerTapPanel) and the strip on the recording bar (SpeakerBarStrip).
 * Extracted from the board with no change of behaviour (1 Dec 2026). The two
 * use the same query keys, so a mark made in one is read by the other.
 *
 * Each tap is one row in lesson_speaker_marks (20261121140000): who speaks
 * from that moment on; the server stamps class, maker, time, recording and
 * offset. Staff of the lesson only.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

export interface SpeakerKid { student_id: string; full_name: string; avatar_url: string | null }
export interface SpeakerMark { id: string; kind: SpeakerKind; student_ids: string[] | null; at: string; offset_ms: number | null }

export interface SpeakerMarksOptions {
  /** Where a failure is said. The board uses a toast; a bar inside a full-screen page cannot (a toast is outside it). */
  onError?: (message: string) => void;
  /** Re-read the marks this often (ms), so a mark made on another device shows. The board does not. */
  pollMs?: number;
}

export function useSpeakerMarks(sessionId: string, opts: SpeakerMarksOptions = {}) {
  const { onError, pollMs } = opts;
  const say = useCallback((m: string) => { if (onError) onError(m); else toast.error(m); }, [onError]);
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<SpeakerState>(NOBODY);
  // The marks THIS device made, newest last: Undo takes back only these (never a TA's mark from another phone).
  const own = useRef<string[]>([]);
  const [ownCount, setOwnCount] = useState(0);

  const roster = useQuery({
    queryKey: ["speaker-roster", sessionId],
    queryFn: async () => {
      const { data, error } = await db.rpc("lesson_speaker_roster", { p_session: sessionId });
      if (error) throw new Error(error.message);
      return (data ?? []) as SpeakerKid[];
    },
    retry: false,
  });
  // The register of this lesson: only the children marked present are shown.
  const register = useQuery({
    queryKey: ["speaker-register", sessionId],
    queryFn: async () => {
      const { data, error } = await db.from("attendance").select("student_id, status").eq("session_id", sessionId);
      if (error) return null;
      return (data ?? []) as { student_id: string; status: string }[];
    },
    refetchInterval: 60_000,
    retry: false,
  });
  const marks = useQuery({
    queryKey: ["speaker-marks", sessionId],
    queryFn: async () => {
      const { data, error } = await db.from("lesson_speaker_marks").select("id, kind, student_ids, at, offset_ms")
        .eq("session_id", sessionId).order("at", { ascending: false }).order("created_at", { ascending: false }).limit(8);
      if (error) throw new Error(error.message);
      return (data ?? []) as SpeakerMark[];
    },
    refetchInterval: pollMs,
    retry: false,
  });

  const latest = marks.data?.[0];
  useEffect(() => { if (!busy) setState(stateOf(latest)); }, [latest?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const nameOf = useMemo(() => new Map((roster.data ?? []).map((k) => [k.student_id, k.full_name])), [roster.data]);
  const name = useCallback((id: string) => nameOf.get(id) ?? "a child", [nameOf]);
  const kids = useMemo(() => {
    const here = presentChildren(roster.data ?? [], register.data);
    // A child already marked speaking stays on the board even if the register changed.
    const extra = (roster.data ?? []).filter((k) => state.studentIds.includes(k.student_id) && !here.includes(k));
    return [...here, ...extra];
  }, [roster.data, register.data, state.studentIds]);

  const send = useCallback(async (next: SpeakerState) => {
    const before = state;
    setState(next);
    setBusy(true);
    const { data, error } = await db.from("lesson_speaker_marks").insert({
      // class, maker, time, recording and offset are the server's (trigger).
      session_id: sessionId, kind: next.kind, student_ids: next.studentIds, client_at: new Date().toISOString(),
    }).select("id");
    setBusy(false);
    if (error) { setState(before); say(`Not saved: ${error.message}`); return; }
    const id = (data as { id: string }[] | null)?.[0]?.id;
    if (id) { own.current.push(id); setOwnCount(own.current.length); }
    if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate?.(30);
    void marks.refetch();
  }, [state, sessionId, marks, say]);

  /** Takes back the last mark THIS device made (a mark from another device is never undone from here). */
  const undo = useCallback(async () => {
    const id = own.current[own.current.length - 1];
    if (!id) return;
    setBusy(true);
    const { error } = await db.from("lesson_speaker_marks").delete().eq("id", id);
    setBusy(false);
    if (error) { say(`Undo failed: ${error.message}`); return; }
    own.current.pop(); setOwnCount(own.current.length);
    await marks.refetch();
  }, [marks, say]);

  return { roster, register, marks, latest, state, busy, kids, name, send, undo, canUndo: ownCount > 0 };
}
