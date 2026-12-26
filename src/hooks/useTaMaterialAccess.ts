import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { useStaffProfile } from "@/hooks/useStaffProfile";
import { readDays } from "@/lib/lessonPack/api";
import type { DayLesson, PackDays } from "@/lib/lessonPack/autopilot";
import {
  hanoiStampToUtcMs,
  nowHanoiDateKey,
  shiftIsoDays,
  taLessonWindow,
  wipeExpiredTaMaterialCache,
  type TaWindowStatus,
} from "@/lib/taLessonWindow";

export interface ActiveTaLesson extends DayLesson {
  window: TaWindowStatus;
}

export const TA_ACTIVE_PACKS_KEY = "ta-active-lesson-packs";

/**
 * Resolves whether the current user is a TA-only account (not an admin and not a registered teacher), loads only
 * their active 48-hour lessons (opens 00:00 on lesson day, wiped 48 hours after end_time), and automatically wipes
 * browser storage & React Query caches as soon as any lesson passes its 48-hour mark.
 */
export function useTaMaterialAccess() {
  const { user, role, loading: authLoading } = useAuth();
  const staff = useStaffProfile();
  const qc = useQueryClient();

  const checkingStaff = authLoading || (role === "teacher" && staff.isLoading);
  const isTaOnly = !!user && role === "teacher" && !staff.isLoading && staff.data?.staffType === "teaching_assistant";

  // Calm 30-second clock + tab-focus refresh so 48h expiry happens live even in a tab left open overnight.
  const [clientNowMs, setClientNowMs] = useState(() => Date.now());
  useEffect(() => {
    if (!isTaOnly) return;
    const tick = () => setClientNowMs(Date.now());
    const id = window.setInterval(tick, 30_000);
    const onVis = () => {
      if (document.visibilityState === "visible") {
        setClientNowMs(Date.now());
        void qc.invalidateQueries({ queryKey: [TA_ACTIVE_PACKS_KEY] });
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [isTaOnly, qc]);

  const daysQuery = useQuery({
    queryKey: [TA_ACTIVE_PACKS_KEY, user?.id],
    enabled: isTaOnly,
    retry: false,
    staleTime: 30_000,
    refetchInterval: isTaOnly ? 60_000 : false,
    queryFn: async (): Promise<{ packDays: PackDays; fetchedAtClientMs: number }> => {
      const todayGuess = nowHanoiDateKey();
      const packDays = await readDays(shiftIsoDays(todayGuess, -3), todayGuess);
      return { packDays, fetchedAtClientMs: Date.now() };
    },
  });

  // Anchor clock to server's Hanoi clock when available so a skewed laptop/phone clock cannot extend the 48h window.
  const nowUtcMs = useMemo(() => {
    const payload = daysQuery.data;
    if (!payload) return clientNowMs;
    const serverUtc = hanoiStampToUtcMs(payload.packDays.now);
    if (serverUtc === null) return clientNowMs;
    const elapsed = Math.max(0, clientNowMs - payload.fetchedAtClientMs);
    return serverUtc + elapsed;
  }, [daysQuery.data, clientNowMs]);

  const today = useMemo(() => daysQuery.data?.packDays.today ?? nowHanoiDateKey(nowUtcMs), [daysQuery.data, nowUtcMs]);

  const activeLessons = useMemo<ActiveTaLesson[]>(() => {
    if (!isTaOnly) return [];
    const raw = daysQuery.data?.packDays.lessons ?? [];
    const out: ActiveTaLesson[] = [];
    for (const l of raw) {
      const win = taLessonWindow(l, nowUtcMs);
      if (win?.open) out.push({ ...l, window: win });
    }
    // Today's lessons first (in start order), then recent lessons still within their 48h window (newest first).
    return out.sort((a, b) => {
      const aToday = a.date === today ? 0 : 1;
      const bToday = b.date === today ? 0 : 1;
      if (aToday !== bToday) return aToday - bToday;
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return a.start_time.localeCompare(b.start_time);
    });
  }, [isTaOnly, daysQuery.data, nowUtcMs, today]);

  const activeClassIds = useMemo(() => [...new Set(activeLessons.map((l) => l.class_id))], [activeLessons]);

  useEffect(() => {
    if (!isTaOnly || !user?.id || !daysQuery.isSuccess) return;
    const storage = typeof window !== "undefined" ? window.localStorage : null;
    const { wipedSessionIds, wipedClassIds } = wipeExpiredTaMaterialCache(storage, user.id, activeLessons, nowUtcMs);
    if (wipedSessionIds.length > 0 || wipedClassIds.length > 0) {
      for (const sid of wipedSessionIds) {
        qc.removeQueries({ queryKey: ["lesson-pack", "one", sid] });
        qc.removeQueries({ queryKey: ["ta-active-deck", sid] });
      }
      for (const cid of wipedClassIds) {
        qc.removeQueries({ queryKey: ["class-deck-state", cid] });
        qc.removeQueries({ queryKey: ["lesson-deck-class", cid] });
      }
      void qc.invalidateQueries({ queryKey: ["lesson-pack", "days"] });
      void qc.invalidateQueries({ queryKey: ["teacher-resources"] });
    }
  }, [isTaOnly, user?.id, daysQuery.isSuccess, activeLessons, nowUtcMs, qc]);

  // Schedule an exact timeout for the soonest expiring lesson so it disappears right on the 48-hour boundary.
  useEffect(() => {
    if (!isTaOnly || activeLessons.length === 0) return;
    const soonestMs = Math.min(...activeLessons.map((l) => l.window.expiresAtUtcMs));
    const waitMs = Math.max(250, soonestMs - nowUtcMs + 250);
    if (waitMs > 2_147_483_000) return;
    const timer = window.setTimeout(() => {
      setClientNowMs(Date.now());
      void qc.invalidateQueries({ queryKey: [TA_ACTIVE_PACKS_KEY] });
      void qc.invalidateQueries({ queryKey: ["lesson-pack"] });
      void qc.invalidateQueries({ queryKey: ["teacher-resources"] });
    }, waitMs);
    return () => window.clearTimeout(timer);
  }, [isTaOnly, activeLessons, nowUtcMs, qc]);

  return {
    checkingStaff,
    isTaOnly,
    nowUtcMs,
    today,
    packDays: daysQuery.data?.packDays ?? null,
    activeLessons,
    activeClassIds,
    isLoading: checkingStaff || (isTaOnly && daysQuery.isLoading),
    isError: isTaOnly && daysQuery.isError,
    error: daysQuery.error,
    refetch: daysQuery.refetch,
    isFetching: daysQuery.isFetching,
  };
}
