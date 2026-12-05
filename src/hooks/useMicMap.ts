import { useCallback, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { seatsAt, confirmRows, type Mic, type Seating, type SeatRow } from "@/lib/micMap";
import { suggestBoard, type PastBoard, type PastVoiceHints, type SeatSuggestion } from "@/lib/micBoardSuggest";
import { presentChildren } from "@/lib/speakerMarks";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

export interface MicKid { student_id: string; full_name: string; avatar_url: string | null }

/**
 * The mic map of one lesson (lesson_mic_seats, 20261128090000). Every read is
 * optional: before the migration is applied, or on a refused read, the board
 * simply has nothing to show and recording is never affected.
 */
export function useMicMap(sessionId: string | undefined, classId: string | undefined) {
  const qc = useQueryClient();
  const key = ["mic-map", sessionId];

  const roster = useQuery({
    queryKey: ["speaker-roster", sessionId], enabled: !!sessionId, retry: false,
    queryFn: async () => {
      const { data, error } = await db.rpc("lesson_speaker_roster", { p_session: sessionId });
      if (error) throw new Error(error.message);
      return (data ?? []) as MicKid[];
    },
  });
  const register = useQuery({
    queryKey: ["speaker-register", sessionId], enabled: !!sessionId, retry: false, refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await db.from("attendance").select("student_id, status").eq("session_id", sessionId);
      if (error) return null;
      return (data ?? []) as { student_id: string; status: string }[];
    },
  });
  const seats = useQuery({
    queryKey: key, enabled: !!sessionId, retry: false,
    queryFn: async () => {
      const { data, error } = await db.from("lesson_mic_seats").select("id, student_id, mic, at, set_by, created_at")
        .eq("session_id", sessionId).order("at", { ascending: true });
      if (error) throw new Error(error.message);
      return (data ?? []) as (SeatRow & { id: string })[];
    },
  });
  // The lesson's own date, so "earlier lessons" means earlier than THIS lesson (the after-class chart can be
  // opened days later). Unknown date: every other lesson of the class counts.
  const lessonDate = useQuery({
    queryKey: ["mic-map-lesson-date", sessionId], enabled: !!sessionId, retry: false, staleTime: Infinity,
    queryFn: async () => {
      const { data, error } = await db.from("sessions").select("date").eq("id", sessionId).maybeSingle();
      return error ? null : ((data?.date as string | undefined) ?? null);
    },
  });
  const before = lessonDate.data ?? null;
  // The class's earlier boards (up to 6 lessons) and the latest earlier report's voice hints. Both optional.
  const previous = useQuery({
    queryKey: ["mic-map-previous", sessionId, classId, before], enabled: !!sessionId && !!classId && !lessonDate.isLoading, retry: false, staleTime: 5 * 60_000,
    queryFn: async () => {
      let rows: (SeatRow & { session_id: string; date: string })[] = [];
      const withDate = await db.from("lesson_mic_seats").select("session_id, student_id, mic, at, sessions(date)")
        .eq("class_id", classId).neq("session_id", sessionId).order("at", { ascending: false }).limit(400);
      if (!withDate.error) {
        rows = (withDate.data ?? []).map((r: any) => ({ ...r, date: r.sessions?.date ?? String(r.at).slice(0, 10) })); // eslint-disable-line @typescript-eslint/no-explicit-any
      } else {
        const plain = await db.from("lesson_mic_seats").select("session_id, student_id, mic, at")
          .eq("class_id", classId).neq("session_id", sessionId).order("at", { ascending: false }).limit(400);
        if (plain.error) return [] as PastBoard[];
        rows = (plain.data ?? []).map((r: SeatRow & { session_id: string }) => ({ ...r, date: String(r.at).slice(0, 10) }));
      }
      const boards = new Map<string, PastBoard>();
      for (const r of rows) {
        if (before && r.date >= before) continue;
        const b = boards.get(r.session_id) ?? { sessionId: r.session_id, date: r.date, rows: [] };
        b.rows.push({ student_id: r.student_id, mic: r.mic, at: r.at });
        boards.set(r.session_id, b);
      }
      return [...boards.values()].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 6);
    },
  });
  const voices = useQuery({
    queryKey: ["mic-map-voices", sessionId, classId, before], enabled: !!sessionId && !!classId && !lessonDate.isLoading, retry: false, staleTime: 5 * 60_000,
    queryFn: async () => {
      // Readable only by that lesson's own teacher (RLS): another teacher's lesson simply gives no hints.
      let q = db.from("lesson_monitor_reports").select("session_id, session_date, hints:body->mics->map_suggestions")
        .eq("class_id", classId).neq("session_id", sessionId);
      if (before) q = q.lt("session_date", before);
      const { data, error } = await q.order("session_date", { ascending: false }).limit(1);
      if (error || !data?.length) return [] as PastVoiceHints[];
      return data.map((r: { session_id: string; session_date: string; hints: unknown }) => ({ sessionId: r.session_id, date: r.session_date, hints: r.hints }));
    },
  });

  const kids = useMemo(() => presentChildren(roster.data ?? [], register.data) as MicKid[], [roster.data, register.data]);
  const current: Seating = useMemo(() => seatsAt(seats.data), [seats.data]);
  /** Where each child's suggested mic comes from (last lesson, voice heard, an earlier lesson), for the board's labels. */
  const suggestions: Record<string, SeatSuggestion> = useMemo(
    () => suggestBoard(kids.map((k) => k.student_id), previous.data ?? [], voices.data ?? []), [kids, previous.data, voices.data]);
  const suggested: Seating = useMemo(() => Object.fromEntries(Object.entries(suggestions).map(([id, s]) => [id, s.mic])), [suggestions]);
  const confirmed = (seats.data?.length ?? 0) > 0;

  const save = useCallback(async (rows: { student_id: string; mic: Mic }[]) => {
    if (!sessionId || !rows.length) return null;
    const { error } = await db.from("lesson_mic_seats").insert(rows.map((r) => ({ session_id: sessionId, ...r })));
    if (!error) await qc.invalidateQueries({ queryKey: key });
    return error ? (error.message as string) : null;
  }, [sessionId]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Confirm the whole board: one row per seated child, at now. */
  const confirm = useCallback((seating: Seating) => save(confirmRows(sessionId ?? "", seating).map(({ student_id, mic }) => ({ student_id, mic }))), [save, sessionId]);
  /** One child moved to a mic. */
  const moveTo = useCallback((studentId: string, mic: Mic) => save([{ student_id: studentId, mic }]), [save]);

  return { kids, current, suggested, suggestions, confirmed, loading: roster.isLoading || seats.isLoading, unavailable: !!seats.error || !!roster.error, confirm, moveTo };
}
