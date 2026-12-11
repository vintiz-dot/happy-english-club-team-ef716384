import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { recordingHealth, type HealthRecording, type RecordingHealth } from "@/lib/recordingHealth";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

interface Facts {
  recording: HealthRecording | null;
  tracks: { track: string; importState: string | null }[] | null;
  seatedMics: string[] | null;
}

/**
 * The recording check of one lesson (src/lib/recordingHealth.ts): three small reads as the caller (the recording's
 * times, its tracks, the mic board's seats), judged with the report body the page already has. A read that is
 * refused or fails makes its check say "could not be checked"; it never fails the page.
 */
export function useRecordingHealth(sessionId: string | undefined, recordingId: string | null | undefined, body: unknown): {
  health: RecordingHealth | null;
  loading: boolean;
} {
  const enabled = !!sessionId && !!recordingId && !!body;
  const q = useQuery({
    queryKey: ["recording-health", sessionId, recordingId],
    enabled, retry: false, staleTime: 60_000,
    queryFn: async (): Promise<Facts> => {
      const [rec, trk, seats] = await Promise.all([
        db.from("class_recordings").select("scheduled_start, scheduled_end, started_at").eq("id", recordingId).maybeSingle(),
        db.from("class_recording_tracks").select("track, import_state").eq("recording_id", recordingId),
        db.from("lesson_mic_seats").select("mic").eq("session_id", sessionId),
      ]);
      return {
        recording: rec.error || !rec.data ? null
          : { scheduledStart: rec.data.scheduled_start ?? null, scheduledEnd: rec.data.scheduled_end ?? null, startedAt: rec.data.started_at ?? null },
        tracks: trk.error ? null
          : ((trk.data ?? []) as { track: string; import_state: string | null }[]).map((t) => ({ track: t.track, importState: t.import_state })),
        seatedMics: seats.error ? null
          : [...new Set(((seats.data ?? []) as { mic: number }[]).map((s) => `mic${s.mic}`))].sort(),
      };
    },
  });
  const health = useMemo(
    () => (enabled && q.data ? recordingHealth({ body, recording: q.data.recording, tracks: q.data.tracks, seatedMics: q.data.seatedMics }) : null),
    [enabled, q.data, body],
  );
  return { health, loading: enabled && q.isLoading };
}
