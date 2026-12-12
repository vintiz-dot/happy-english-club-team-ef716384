import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { EmptyState, ErrorState, Section, SkeletonRows } from "@/components/aurelia";
import { PeriodPicker } from "@/components/speakingJourney/PeriodPicker";
import { JourneyDetail } from "@/components/speakingJourney/JourneyDetail";
import { HowCounted } from "@/components/speakingJourney/HowCounted";
import { supabase } from "@/integrations/supabase/client";
import {
  hanoiToday, inRange, periodRange, previousRange, type JourneyRow, type PeriodKey, type Range,
} from "@/lib/speakingJourney";

/**
 * A child's own speaking journey, for the child and their family (owner, 5 Dec 2026). Read through
 * `speaking_journey_for_student`, which asks can_view_student and returns ONLY the figures a person confirmed (never
 * the voice engine's guess) and only this child's lessons. The child is compared with their own past, never with
 * classmates.
 */
const db = supabase as any;

export function MySpeakingJourney({ studentId, viFirst = false }: { studentId: string; viFirst?: boolean }) {
  const [period, setPeriod] = useState<PeriodKey>("2m");
  const [custom, setCustom] = useState<Range | undefined>(undefined);
  const today = hanoiToday();
  const range = periodRange(period, today, custom);
  const before = previousRange(range);
  const q = useQuery({
    queryKey: ["my-speaking-journey", studentId, before.from, range.to],
    queryFn: async () => {
      const r = await db.rpc("speaking_journey_for_student", { p_student: studentId, p_from: before.from, p_to: range.to });
      if (r.error) throw r.error;
      return (r.data ?? []) as JourneyRow[];
    },
  });
  const notOnYet = q.error && /speaking_journey_for_student|schema cache|does not exist/i.test(String((q.error as any)?.message ?? ""));
  if (notOnYet) return null; // the database change is not applied yet: say nothing to a family
  const rows = q.data ?? [];

  return (
    <Section
      as="h2"
      title={viFirst ? "Hành trình nói · Speaking journey" : "Speaking journey · Hành trình nói"}
      description={
        viFirst
          ? "Thời gian con nói trong các buổi học được ghi âm, chỉ tính khi giáo viên xác nhận đó là con. · How much your child spoke in recorded lessons, counted only when the teacher tied the speech to them."
          : "How much your child spoke in recorded lessons, counted only when the teacher tied the speech to them. · Thời gian con nói trong các buổi học được ghi âm, chỉ tính khi giáo viên xác nhận đó là con."
      }
    >
      <div className="space-y-6">
        <PeriodPicker bilingual viFirst={viFirst} value={period} range={range}
          onChange={(k) => { setPeriod(k); if (k === "custom") setCustom(range); }}
          onCustom={(r) => setCustom(r)} />
        {q.isLoading ? (
          <SkeletonRows rows={3} label={viFirst ? "Đang tải hành trình nói · Loading the speaking journey" : "Loading the speaking journey"} />
        ) : q.error ? (
          <ErrorState title="The speaking journey could not be loaded" body="Nothing was changed." onRetry={() => void q.refetch()} retrying={q.isFetching} />
        ) : !rows.some((r) => inRange(r, range)) ? (
          <EmptyState
            kind="none"
            compact
            title={viFirst ? "Chưa có buổi học được ghi âm · No recorded lessons in this period" : "No recorded lessons in this period · Chưa có buổi học được ghi âm"}
            body={
              viFirst
                ? "Buổi học sẽ hiện ở đây sau khi lớp được ghi âm và giáo viên đã kiểm tra ai nói. · Lessons appear here after the class is recorded and the teacher has checked who spoke."
                : "Lessons appear here after the class is recorded and the teacher has checked who spoke. · Buổi học sẽ hiện ở đây sau khi lớp được ghi âm và giáo viên đã kiểm tra ai nói."
            }
          />
        ) : (
          <JourneyDetail audience="family" viFirst={viFirst} range={range}
            rows={rows.filter((r) => inRange(r, range))} beforeRows={rows.filter((r) => inRange(r, before))} />
        )}
        <HowCounted title={viFirst ? "Cách tính · How this is counted" : "How this is counted · Cách tính"} />
      </div>
    </Section>
  );
}
