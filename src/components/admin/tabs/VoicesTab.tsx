/**
 * Admin > Voices: how far the lesson monitor's voice recognition has got and how often each model is right.
 * Read only. This page sees counts, rates and each child's seconds of voice (see src/lib/voiceAdmin.ts and
 * 20261126090000), never a voiceprint. Admin only.
 *
 * Aurelia VOICE (29 Nov 2026): the page is drawn by src/components/admin/voice/VoiceObservatory.tsx. This file
 * keeps the one read, unchanged, and mounts it.
 */
import { useQuery } from "@tanstack/react-query";
import { TextLink } from "@/components/aurelia";
import { supabase } from "@/integrations/supabase/client";
import { VoiceObservatory } from "@/components/admin/voice/VoiceObservatory";
import type { Overview } from "@/lib/voiceAdmin";

const db = supabase as any;
const KEY = ["voice-admin", "overview"] as const;

function useOverview() {
  return useQuery({
    queryKey: KEY,
    retry: false,
    staleTime: 60_000,
    queryFn: async (): Promise<Overview> => {
      const { data, error } = await db.rpc("lesson_monitor_voice_overview");
      if (error) throw error;
      return data as Overview;
    },
  });
}

export default function VoicesTab() {
  const q = useOverview();
  return (
    <>
      {/* 11 Dec 2026 (the outside review): naming by voice is judged against hand-checked turns before it may name. */}
      <p className="mb-4 text-hec-small text-hec-ink-soft">
        <TextLink to="/admin/voice-test-set">Voice test set</TextLink>: answer who speaks in short moments of kept lessons.
      </p>
      <VoiceObservatory
        overview={q.data}
        isLoading={q.isLoading}
        isError={q.isError}
        error={q.error}
        isFetching={q.isFetching}
        onRefresh={() => q.refetch()}
      />
    </>
  );
}
