import { useEffect, useRef, useState, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { nowBangkok, todayKey } from "@/lib/date";
import { toast } from "sonner";
import { soundManager } from "@/lib/soundManager";
import { studentCopy } from "@/lib/copy/student";
import { useAgeBand } from "@/hooks/useAgeBand";

interface LoginStreakData {
  currentStreak: number;
  longestStreak: number;
  weekActivity: boolean[];
  hasCheckedHomeworkToday: boolean;
  canClaimReward: boolean;
  /** Additive (Aurelia STU-HOME r4): true when any of the three reads below returned an error. The figures above are
   *  then the same zeros as before; this only lets a screen say "could not be loaded" instead of "0" / "not earned". */
  readFailed?: boolean;
}

/** The check-in's sound and line: one toast system for the homework journey (sonner), the student copy, no emoji, nothing about points. */
function announceCheckIn(viBeneath: boolean) {
  soundManager.play("checkin", { classroom: true });
  toast.success(studentCopy["checkin.done"].en, viBeneath ? { description: studentCopy["checkin.done"].vi } : undefined);
}

/** On one of the child's own pages now (a line said after a sign-out or on a staff page would make no sense). */
function onStudentPage(): boolean {
  return typeof window !== "undefined" && window.location.pathname.startsWith("/student");
}

export function useLoginChallenge(studentId: string | undefined) {
  const queryClient = useQueryClient();
  // C3 STU (R6 N3): the check-in's line is no longer said the moment the writes answer. On the day's first visit the
  // homework sheet is usually open by then (Home links straight to it), and a toast at the foot of a phone covered the
  // sheet's one primary for about 4 s. The writes keep their order and their rule; the success is HELD here and the
  // page says it (`sayCheckIn`) when nothing covers it. The Vietnamese line only for the bands that read it.
  const { viBeneath } = useAgeBand();
  const [checkInUnsaid, setCheckInUnsaid] = useState(false);
  const sayCheckIn = useCallback(() => {
    setCheckInUnsaid(false);
    announceCheckIn(viBeneath);
  }, [viBeneath]);
  // The writes may answer after the page has gone (the child left for Home while they ran): then there is no page to
  // hold the line, so it is said at once, on a student page only (code review of R6 N3).
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  // The school's day (Hanoi, src/lib/date.ts), not the device's: a phone set to another time zone, or the hours
  // around midnight, no longer file the check-in under the wrong day (R4-STUDENT-HOME finding 1). The same columns
  // and the same YYYY-MM-DD shape are written.
  const today = todayKey();

  // Fetch streak data
  const {
    data: streakData,
    isLoading,
    isError: streakQueryError,
    isFetching: streakFetching,
    refetch: refetchStreak,
  } = useQuery({
    queryKey: ["login-streak", studentId],
    queryFn: async (): Promise<LoginStreakData> => {
      if (!studentId) {
        return { 
          currentStreak: 0, 
          longestStreak: 0, 
          weekActivity: [false, false, false, false, false, false, false],
          hasCheckedHomeworkToday: false,
          canClaimReward: false
        };
      }

      // Get streak record
      const { data: streak, error: streakReadError } = await supabase
        .from("student_login_streaks")
        .select("*")
        .eq("student_id", studentId)
        .maybeSingle();

      // Check if reward already claimed today
      const { data: todayReward, error: todayReadError } = await supabase
        .from("daily_login_rewards")
        .select("id")
        .eq("student_id", studentId)
        .eq("reward_date", today)
        .maybeSingle();

      // Get week activity (last 7 days of rewards)
      // Monday of THIS week. (startOf("week") is Sunday, so the old "+1 day" showed next week every Sunday.)
      // C1 STU-HW: the week of the same Hanoi "today", so today's sticker is always inside the week that is read
      const weekStart = nowBangkok().startOf("isoWeek");
      const weekDates = Array.from({ length: 7 }, (_, i) => 
        weekStart.add(i, "day").format("YYYY-MM-DD")
      );

      const { data: weekRewards, error: weekReadError } = await supabase
        .from("daily_login_rewards")
        .select("reward_date")
        .eq("student_id", studentId)
        .in("reward_date", weekDates);

      const rewardDatesSet = new Set(weekRewards?.map(r => r.reward_date) || []);
      const weekActivity = weekDates.map(date => rewardDatesSet.has(date));

      const hasCheckedHomeworkToday = streak?.last_homework_check === today;
      const hasClaimedToday = !!todayReward;

      return {
        currentStreak: streak?.current_streak || 0,
        longestStreak: streak?.longest_streak || 0,
        weekActivity,
        hasCheckedHomeworkToday,
        canClaimReward: !hasClaimedToday && hasCheckedHomeworkToday,
        readFailed: !!(streakReadError || todayReadError || weekReadError),
      };
    },
    enabled: !!studentId,
    staleTime: 30000, // 30 seconds
  });

  // Record homework page visit AND auto-award daily XP
  const recordHomeworkVisit = useMutation({
    mutationFn: async () => {
      if (!studentId) throw new Error("No student ID");

      // Check if already claimed today
      const { data: todayReward } = await supabase
        .from("daily_login_rewards")
        .select("id")
        .eq("student_id", studentId)
        .eq("reward_date", today)
        .maybeSingle();

      if (todayReward) {
        // Already claimed, just update homework check timestamp
        await supabase
          .from("student_login_streaks")
          .upsert({
            student_id: studentId,
            last_homework_check: today,
            updated_at: new Date().toISOString()
          }, { onConflict: "student_id" });
        return { alreadyClaimed: true };
      }

      // Award reward automatically
      const { error: rewardError } = await supabase
        .from("daily_login_rewards")
        .insert({
          student_id: studentId,
          reward_date: today,
          xp_awarded: 1
        });

      // The +1 point row is written by a database trigger on the reward insert above (migration 20261130090000),
      // and only for the child's own login: a student's login may not write points itself.

      // Update streak
      const { data: streak } = await supabase
        .from("student_login_streaks")
        .select("*")
        .eq("student_id", studentId)
        .maybeSingle();

      // the day before the same Hanoi "today" (the streak compares the two, so both are the school's day)
      const yesterday = nowBangkok().subtract(1, "day").format("YYYY-MM-DD");
      let newStreak = 1;
      
      if (streak?.last_login_date === yesterday) {
        newStreak = (streak.current_streak || 0) + 1;
      }

      const newLongest = Math.max(newStreak, streak?.longest_streak || 0);

      const { error: streakError } = await supabase
        .from("student_login_streaks")
        .upsert({
          student_id: studentId,
          current_streak: newStreak,
          longest_streak: newLongest,
          last_login_date: today,
          last_homework_check: today,
          updated_at: new Date().toISOString()
        }, { onConflict: "student_id" });

      // C2 STU (R5 m6): the client answers a refusal with { error } (it does not throw). Both writes above run exactly
      // as before, in the same order; only then is either error raised, so the check-in is celebrated only when the
      // server kept the sticker AND the streak.
      if (rewardError) throw rewardError;
      if (streakError) throw streakError;

      return { xpAwarded: 1, newStreak, alreadyClaimed: false };
    },
    onSuccess: (data) => {
      // Celebrated only when both writes were kept (C2 STU, R5 m6); said by the page when nothing covers it (R6 N3).
      if (data && !data.alreadyClaimed) {
        if (mounted.current) setCheckInUnsaid(true);
        else if (onStudentPage()) announceCheckIn(viBeneath);
      }
      queryClient.invalidateQueries({ queryKey: ["login-streak", studentId] });
      queryClient.invalidateQueries({ queryKey: ["student-total-points", studentId] });
    },
    onError: (error: unknown) => {
      // nothing is said to the child: the week strip reads what the server holds
      console.error("Daily check-in not recorded:", error);
      queryClient.invalidateQueries({ queryKey: ["login-streak", studentId] });
    },
  });


  return {
    streakData: streakData || {
      currentStreak: 0,
      longestStreak: 0,
      weekActivity: [false, false, false, false, false, false, false],
      hasCheckedHomeworkToday: false,
      canClaimReward: false
    },
    isLoading,
    // Additive (Aurelia STU-HOME r4): the streak read's state, so a screen can wait for it and say when it failed.
    // Every field above is unchanged; nothing here changes a query, a write or when anything runs.
    /** not answered yet (pending, or paused offline) */
    streakLoading: !!studentId && streakData === undefined && !streakQueryError,
    /** answered with an error in any of its three requests (the figures above are then zeros, not real) */
    streakFailed: streakQueryError || !!streakData?.readFailed,
    streakRetrying: streakFetching,
    refetchStreak,
    recordHomeworkVisit: recordHomeworkVisit.mutate,
    isRecordingVisit: recordHomeworkVisit.isPending,
    /** C3 STU (R6 N3): today's check-in was kept by the server on this visit and has not been said yet */
    checkInUnsaid,
    /** says it (the sound and the toast) and marks it said; the page calls it when no sheet covers the page */
    sayCheckIn,
  };
}
